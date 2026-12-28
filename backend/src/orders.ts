import { BASE_CHOICES, orderedName, type BaseChoice } from './base-choice';
import { transaction, type Database } from './db/database';
import { ApiError, invalid } from './errors';
import { asArray, asBoolean, asCents, asId, asInteger, asObject, asOneOf, asText } from './validate';

type OrderRow = {
  id: number;
  business_date: string;
  order_number: number;
  type: 'takeout' | 'dine_in';
  table_name: string;
  customer_name: string;
  customer_phone: string;
  status: 'open' | 'paid' | 'voided';
  created_at: string;
};
type ItemRow = {
  id: number;
  name_en: string;
  name_zh: string;
  variant_label: string;
  quantity: number;
  unit_price_cents: number;
  modifiers_json: string;
  notes: string;
  to_kitchen: number;
  sent_at: string;
  done_at: string | null;
  voided_at: string | null;
};
type PaymentRow = { method: 'cash' | 'card'; total_cents: number; tendered_cents: number; created_at: string };
type ItemModifier = { nameEn: string; nameZh: string; priceCents: number };
type ItemInput = { choice?: BaseChoice; vegetableIds?: number[]; variantId: number; quantity: number; modifierIds: number[]; notes: string };

const businessDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Port_of_Spain',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's date in Trinidad as YYYY-MM-DD, whatever the computer's timezone. */
export function businessDate(now = new Date()): string {
  return businessDay.format(now);
}

export function getOrder(db: Database, orderId: number) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as OrderRow | undefined;
  if (!order) throw new ApiError(404, 'not_found');
  const rows = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(orderId) as ItemRow[];
  const payment = db.prepare('SELECT * FROM payments WHERE order_id = ?').get(orderId) as PaymentRow | undefined;

  const items = rows.map((row) => ({
    id: row.id,
    nameEn: row.name_en,
    nameZh: row.name_zh,
    variantLabel: row.variant_label,
    quantity: row.quantity,
    lineTotalCents: row.unit_price_cents * row.quantity,
    modifiers: JSON.parse(row.modifiers_json) as ItemModifier[],
    notes: row.notes,
    toKitchen: row.to_kitchen === 1,
    sentAt: row.sent_at,
    done: row.done_at !== null,
    voided: row.voided_at !== null,
  }));

  return {
    id: order.id,
    businessDate: order.business_date,
    orderNumber: order.order_number,
    type: order.type,
    tableName: order.table_name,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    status: order.status,
    createdAt: order.created_at,
    ready: items.every((item) => item.done || item.voided),
    totalCents: items.reduce((sum, item) => (item.voided ? sum : sum + item.lineTotalCents), 0),
    items,
    payment: payment
      ? {
          method: payment.method,
          totalCents: payment.total_cents,
          tenderedCents: payment.tendered_cents,
          changeCents: payment.tendered_cents - payment.total_cents,
        }
      : null,
  };
}

export type Order = ReturnType<typeof getOrder>;

function parseItems(value: unknown): ItemInput[] {
  return asArray(value, 1, 200).map((entry) => {
    const item = asObject(entry);
    const modifierIds = asArray(item.modifierIds ?? [], 0, 20).map(asId);
    if (new Set(modifierIds).size !== modifierIds.length) throw invalid();
    return {
      variantId: asId(item.variantId),
      quantity: asInteger(item.quantity, 1, 999),
      modifierIds,
      notes: asText(item.notes, 300),
      choice: item.choice === undefined ? undefined : asOneOf(item.choice, BASE_CHOICES),
      vegetableIds: item.vegetableIds === undefined ? undefined : asArray(item.vegetableIds, 0, 12).map(asId),
    };
  });
}

/** Prices always come from the database, never from the tablet. */
function insertItems(db: Database, orderId: number, items: ItemInput[], now: string): void {
  const findVariant = db.prepare(`
    SELECT v.label, v.price_cents, p.name_en, p.name_zh, p.base_choice, p.available, p.archived, c.to_kitchen
    FROM variants v JOIN products p ON p.id = v.product_id JOIN categories c ON c.id = p.category_id
    WHERE v.id = ?`);
  const findModifier = db.prepare('SELECT name_en, name_zh, price_cents FROM modifiers WHERE id = ?');
  const findVegetable = db.prepare(
    "SELECT name_en, name_zh, add_price_cents FROM components WHERE id = ? AND kind = 'vegetable'",
  );
  const insert = db.prepare(`
    INSERT INTO order_items (order_id, variant_id, name_en, name_zh, variant_label, quantity,
      unit_price_cents, modifiers_json, notes, to_kitchen, sent_at, done_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  for (const item of items) {
    const variant = findVariant.get(item.variantId) as
      | { label: string; price_cents: number; name_en: string; name_zh: string; base_choice: number; available: number; archived: number; to_kitchen: number }
      | undefined;
    if (!variant || variant.archived || !variant.available) throw new ApiError(409, 'item_unavailable');
    if (variant.base_choice && (!item.choice || !item.vegetableIds)) throw new ApiError(400, 'choice_required');
    if (!variant.base_choice && (item.choice || item.vegetableIds)) throw invalid();

    const vegetables = [...new Set(item.vegetableIds)].map((id): ItemModifier => {
      const row = findVegetable.get(id) as
        | { name_en: string; name_zh: string; add_price_cents: number | null }
        | undefined;
      if (!row) throw invalid();
      if (row.add_price_cents === null) throw new ApiError(409, 'price_required');
      return { nameEn: row.name_en, nameZh: row.name_zh, priceCents: row.add_price_cents };
    });
    // Said outright, so a cook does not have to guess whether vegetables were forgotten.
    if (item.vegetableIds?.length === 0) vegetables.push({ nameEn: 'No vegetables', nameZh: '不要菜', priceCents: 0 });
    const added = item.modifierIds.map((id): ItemModifier => {
      const row = findModifier.get(id) as { name_en: string; name_zh: string; price_cents: number } | undefined;
      if (!row) throw invalid();
      return { nameEn: row.name_en, nameZh: row.name_zh, priceCents: row.price_cents };
    });
    const modifiers = [...vegetables, ...added];
    const unitPrice = variant.price_cents + modifiers.reduce((sum, modifier) => sum + modifier.priceCents, 0);
    insert.run(
      orderId, item.variantId, item.choice ? orderedName(variant.name_en, item.choice, 'en') : variant.name_en,
      item.choice ? orderedName(variant.name_zh, item.choice, 'zh') : variant.name_zh, variant.label, item.quantity, unitPrice,
      JSON.stringify(modifiers), item.notes, variant.to_kitchen, now, variant.to_kitchen ? null : now,
    );
  }
}

/** Runs `work` once per clientRef; repeating the same request returns the first result. */
function submitOnce(db: Database, clientRef: string, payload: string, work: () => number): Order {
  return transaction(db, () => {
    const earlier = db.prepare('SELECT order_id, payload FROM submissions WHERE client_ref = ?').get(clientRef) as
      | { order_id: number; payload: string }
      | undefined;
    if (earlier) {
      if (earlier.payload !== payload) throw new ApiError(409, 'already_sent');
      return getOrder(db, earlier.order_id);
    }
    const orderId = work();
    db.prepare('INSERT INTO submissions (client_ref, order_id, payload) VALUES (?, ?, ?)').run(clientRef, orderId, payload);
    return getOrder(db, orderId);
  });
}

export function createOrder(db: Database, body: unknown, now = new Date()): Order {
  const input = asObject(body);
  const clientRef = asText(input.clientRef, 100, true);
  const type = asOneOf(input.type, ['takeout', 'dine_in'] as const);
  const tableName = type === 'dine_in' ? asText(input.tableName, 30) : '';
  const customerName = asText(input.customerName, 80);
  const customerPhone = asText(input.customerPhone, 40);
  const items = parseItems(input.items);
  const payload = JSON.stringify({ type, tableName, customerName, customerPhone, items });

  return submitOnce(db, clientRef, payload, () => {
    const date = businessDate(now);
    const orderId = Number(
      db
        .prepare(
          `INSERT INTO orders (business_date, order_number, type, table_name, customer_name, customer_phone, created_at)
           VALUES (?, (SELECT COALESCE(MAX(order_number), 0) + 1 FROM orders WHERE business_date = ?), ?, ?, ?, ?, ?)`,
        )
        .run(date, date, type, tableName, customerName, customerPhone, now.toISOString()).lastInsertRowid,
    );
    insertItems(db, orderId, items, now.toISOString());
    return orderId;
  });
}

function requireOpen(db: Database, orderId: number): Order {
  const order = getOrder(db, orderId);
  if (order.status !== 'open') throw new ApiError(409, 'order_closed');
  return order;
}

export function addItems(db: Database, orderId: number, body: unknown, now = new Date()): Order {
  const input = asObject(body);
  const clientRef = asText(input.clientRef, 100, true);
  const items = parseItems(input.items);
  return submitOnce(db, clientRef, JSON.stringify({ orderId, items }), () => {
    requireOpen(db, orderId);
    insertItems(db, orderId, items, now.toISOString());
    return orderId;
  });
}

export function payOrder(db: Database, orderId: number, body: unknown, now = new Date()): Order {
  const input = asObject(body);
  const method = asOneOf(input.method, ['cash', 'card'] as const);
  const expectedTotal = asCents(input.expectedTotalCents);
  const tendered = method === 'cash' ? asCents(input.tenderedCents) : expectedTotal;

  return transaction(db, () => {
    const order = requireOpen(db, orderId);
    // Someone may have changed the order on another tablet since this screen loaded.
    if (order.totalCents !== expectedTotal) throw new ApiError(409, 'total_changed');
    if (tendered < order.totalCents) throw new ApiError(400, 'not_enough_cash');
    db.prepare(
      'INSERT INTO payments (order_id, method, total_cents, tendered_cents, business_date, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(orderId, method, order.totalCents, tendered, businessDate(now), now.toISOString());
    db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(orderId);
    return getOrder(db, orderId);
  });
}

export function voidOrder(db: Database, orderId: number, now = new Date()): Order {
  return transaction(db, () => {
    requireOpen(db, orderId);
    db.prepare('UPDATE order_items SET voided_at = ? WHERE order_id = ? AND voided_at IS NULL').run(now.toISOString(), orderId);
    db.prepare("UPDATE orders SET status = 'voided' WHERE id = ?").run(orderId);
    return getOrder(db, orderId);
  });
}

export function voidItem(db: Database, orderId: number, itemId: number, now = new Date()): Order {
  return transaction(db, () => {
    requireOpen(db, orderId);
    const result = db
      .prepare('UPDATE order_items SET voided_at = ? WHERE id = ? AND order_id = ? AND voided_at IS NULL')
      .run(now.toISOString(), itemId, orderId);
    if (result.changes === 0) throw new ApiError(404, 'not_found');
    const order = getOrder(db, orderId);
    if (order.items.every((item) => item.voided)) {
      db.prepare("UPDATE orders SET status = 'voided' WHERE id = ?").run(orderId);
    }
    return getOrder(db, orderId);
  });
}

function ordersFrom(db: Database, sql: string, ...parameters: string[]): Order[] {
  return (db.prepare(sql).all(...parameters) as { id: number }[]).map((row) => getOrder(db, row.id));
}

/** Today's orders, plus earlier ones that are still unpaid or were paid today. */
export function listOrders(db: Database, date = businessDate()): Order[] {
  return ordersFrom(
    db,
    `SELECT id FROM orders WHERE business_date = ? OR status = 'open'
       OR id IN (SELECT order_id FROM payments WHERE business_date = ?) ORDER BY id DESC`,
    date,
    date,
  );
}

/**
 * `active` includes cancelled food until a cook dismisses it, so a cancelled
 * dish never silently disappears while it is being cooked.
 */
export function listKitchen(db: Database, date = businessDate()): { active: Order[]; recent: Order[] } {
  return {
    active: ordersFrom(
      db,
      `SELECT order_id AS id FROM order_items WHERE to_kitchen = 1 AND done_at IS NULL
       GROUP BY order_id ORDER BY MIN(sent_at), order_id`,
    ),
    recent: ordersFrom(
      db,
      `SELECT i.order_id AS id FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE i.to_kitchen = 1 AND o.business_date = ? AND o.status <> 'voided'
       GROUP BY i.order_id HAVING COUNT(*) = COUNT(i.done_at)
       ORDER BY MAX(i.done_at) DESC LIMIT 8`,
      date,
    ),
  };
}

/** Item ids are explicit so finishing a ticket cannot also finish food added a moment ago. */
export function setItemsDone(db: Database, orderId: number, body: unknown, now = new Date()): Order {
  const input = asObject(body);
  const done = asBoolean(input.done);
  const itemIds = asArray(input.itemIds, 1, 500).map(asId);
  return transaction(db, () => {
    const update = db.prepare(
      'UPDATE order_items SET done_at = ? WHERE id = ? AND order_id = ? AND to_kitchen = 1',
    );
    for (const itemId of itemIds) {
      if (update.run(done ? now.toISOString() : null, itemId, orderId).changes === 0) {
        throw new ApiError(404, 'not_found');
      }
    }
    return getOrder(db, orderId);
  });
}

export function getSummary(db: Database, date = businessDate()) {
  const rows = db
    .prepare(
      `SELECT method, COUNT(*) AS count, SUM(total_cents) AS total
       FROM payments WHERE business_date = ? GROUP BY method`,
    )
    .all(date) as { method: 'cash' | 'card'; count: number; total: number }[];
  const cash = rows.find((row) => row.method === 'cash');
  const card = rows.find((row) => row.method === 'card');
  return {
    date,
    paidOrders: (cash?.count ?? 0) + (card?.count ?? 0),
    cashCents: cash?.total ?? 0,
    cardCents: card?.total ?? 0,
  };
}
