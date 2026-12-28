import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../src/app';
import { backUpDatabase, openDatabase } from '../src/db/database';
import { getMenu, setAvailability, updateProduct } from '../src/menu';
import * as orders from '../src/orders';

let nextRef = 0;
const ref = () => `ref-${++nextRef}`;

function setup() {
  const db = openDatabase(':memory:');
  const products = getMenu(db).categories.flatMap((category) => category.products);
  const product = (name: string) => {
    const found = products.find((candidate) => candidate.nameEn === name);
    assert.ok(found, name);
    return found;
  };
  const line = (name: string, size = 0, extra = {}) => ({
    variantId: product(name).variants[size].id, quantity: 1, ...extra,
  });
  const create = (...items: object[]) => orders.createOrder(db, { clientRef: ref(), type: 'takeout', items });
  return { db, product, line, create };
}

const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;

test('menu seed matches the brochure', () => {
  const { db, product } = setup();
  assert.equal(getMenu(db).categories.length, 21);
  assert.deepEqual(product('Chinese Style Chicken').variants.map((v) => [v.label, v.priceCents]), [
    ['¼', 3800], ['½', 7000], ['Whole', 10000],
  ]);
  assert.deepEqual(product('Fried Fish').variants.map((v) => v.label), ['']);
  for (const p of getMenu(db).categories.flatMap((c) => c.products)) {
    assert.ok(p.variants.every((v) => typeof v.label === 'string' && v.priceCents > 0), p.nameEn);
  }
});

test('totals include quantity and modifiers, and survive later menu changes', () => {
  const { db, product, line, create } = setup();
  const egg = getMenu(db).modifiers.find((m) => m.nameEn === 'Add Egg')!;
  const order = create(line('Rice/Noodles Beef', 1, { quantity: 2, modifierIds: [egg.id], choice: 'noodles', vegetableIds: [] }), line('Coca-Cola'));
  assert.equal(order.totalCents, (5500 + 700) * 2 + 1000);

  const beef = product('Rice/Noodles Beef');
  updateProduct(db, beef.id, {
    nameEn: 'Renamed', nameZh: '', variants: beef.variants.map((v) => ({ id: v.id, priceCents: 1 })),
  });
  const later = orders.getOrder(db, order.id);
  assert.equal(later.totalCents, order.totalCents);
  assert.equal(later.items[0].nameEn, 'Noodles Beef');
});

test('retrying a send does not duplicate the order', () => {
  const { db, line } = setup();
  const body = { clientRef: ref(), type: 'takeout', items: [line('Pow')] };
  const first = orders.createOrder(db, body);
  assert.equal(orders.createOrder(db, body).id, first.id);
  assert.equal(orders.listOrders(db).length, 1);
  assert.throws(() => orders.createOrder(db, { ...body, items: [line('Egg Roll')] }), code('already_sent'));

  const extra = { clientRef: ref(), items: [line('Egg Roll')] };
  orders.addItems(db, first.id, extra);
  assert.equal(orders.addItems(db, first.id, extra).items.length, 2);
});

test('order numbers restart each Trinidad day', () => {
  const { db, line } = setup();
  const at = (time: string) =>
    orders.createOrder(db, { clientRef: ref(), type: 'takeout', items: [line('Pow')] }, new Date(time));
  assert.equal(at('2026-12-27T23:00:00Z').orderNumber, 1);
  const lateEvening = at('2026-12-28T03:59:00Z');
  assert.deepEqual([lateEvening.businessDate, lateEvening.orderNumber], ['2026-12-27', 2]);
  assert.equal(at('2026-12-28T04:00:00Z').orderNumber, 1);
});

test('payment checks the total and cash, then locks the order', () => {
  const { db, line, create } = setup();
  const order = create(line('Pow'));
  const pay = (body: object) => orders.payOrder(db, order.id, body);
  assert.throws(() => pay({ method: 'cash', expectedTotalCents: 1500, tenderedCents: 1000 }), code('not_enough_cash'));
  assert.throws(() => pay({ method: 'card', expectedTotalCents: 1400 }), code('total_changed'));
  assert.equal(pay({ method: 'cash', expectedTotalCents: 1500, tenderedCents: 2000 }).payment?.changeCents, 500);
  assert.throws(() => pay({ method: 'card', expectedTotalCents: 1500 }), code('order_closed'));
  assert.throws(() => orders.voidOrder(db, order.id), code('order_closed'));
  assert.throws(() => orders.addItems(db, order.id, { clientRef: ref(), items: [line('Pow')] }), code('order_closed'));
  assert.equal(orders.getSummary(db).cashCents, 1500);
});

test('kitchen sees food only, and finishing leaves later additions pending', () => {
  const { db, line, create } = setup();
  create(line('Coca-Cola'));
  const order = create(line('Pow'), line('Coca-Cola'));
  assert.deepEqual(orders.listKitchen(db).active.map((o) => o.id), [order.id]);

  const cooked = order.items.filter((item) => item.toKitchen).map((item) => item.id);
  orders.addItems(db, order.id, { clientRef: ref(), items: [line('Egg Roll')] });
  assert.equal(orders.setItemsDone(db, order.id, { itemIds: cooked, done: true }).ready, false);
  const [active] = orders.listKitchen(db).active;
  const pending = active.items.filter((item) => !item.done);
  assert.deepEqual(pending.map((item) => item.nameEn), ['Egg Roll']);
  assert.equal(orders.setItemsDone(db, order.id, { itemIds: [pending[0].id], done: true }).ready, true);
  assert.equal(orders.listKitchen(db).active.length, 0);
  assert.equal(orders.listKitchen(db).recent[0].id, order.id);
});

test('cancelled food stays on the kitchen screen until dismissed', () => {
  const { db, line, create } = setup();
  const order = create(line('Pow'), line('Egg Roll'));
  assert.equal(orders.voidItem(db, order.id, order.items[0].id).totalCents, 3500);
  assert.equal(orders.voidItem(db, order.id, order.items[1].id).status, 'voided');
  assert.equal(orders.listKitchen(db).active.length, 1);
  orders.setItemsDone(db, order.id, { itemIds: order.items.map((item) => item.id), done: true });
  assert.equal(orders.listKitchen(db).active.length, 0);
});

test('sold-out and malformed items are rejected without leaving an order behind', () => {
  const { db, product, line, create } = setup();
  setAvailability(db, product('Pow').id, { available: false });
  assert.throws(() => create(line('Egg Roll'), line('Pow')), code('item_unavailable'));
  assert.throws(() => create(line('Egg Roll', 0, { quantity: 0 })), code('invalid_request'));
  assert.throws(() => create(), code('invalid_request'));
  assert.equal(orders.listOrders(db).length, 0);
});

test('backups are one per day and readable', () => {
  const { db, line, create } = setup();
  create(line('Pow'));
  const directory = mkdtempSync(join(tmpdir(), 'pos-'));
  backUpDatabase(db, directory, '2026-12-27');
  backUpDatabase(db, directory, '2026-12-27');
  assert.deepEqual(readdirSync(directory), ['pos-2026-12-27.sqlite']);
  assert.equal(orders.listOrders(openDatabase(join(directory, 'pos-2026-12-27.sqlite'))).length, 1);
});

test('HTTP API requires the PIN, limits guesses and reports errors as JSON', async () => {
  const { db } = setup();
  const server = createApp(db, { pin: '4321' }).listen(0);
  const url = `http://localhost:${(server.address() as AddressInfo).port}/api`;
  const call = async (path: string, pin?: string, init: RequestInit = {}) => {
    const response = await fetch(url + path, {
      ...init, headers: { 'content-type': 'application/json', ...(pin ? { 'x-pos-pin': pin } : {}) },
    });
    return [response.status, await response.json()] as const;
  };
  try {
    assert.deepEqual(await call('/menu'), [401, { error: 'pin_required' }]);
    assert.equal((await call('/menu', '4321'))[0], 200);
    assert.deepEqual(await call('/orders', '4321', { method: 'POST', body: '{bad' }), [400, { error: 'invalid_request' }]);
    assert.equal((await call('/orders/999/void', '4321', { method: 'POST' }))[0], 404);
    for (let i = 0; i < 10; i++) assert.equal((await call('/menu', '0000'))[0], 401);
    assert.equal((await call('/menu', '0000'))[0], 429);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('takings follow the day the money came in, not the day of the order', () => {
  const { db, line } = setup();
  const yesterday = new Date('2026-12-26T20:00:00Z');
  const today = new Date('2026-12-27T20:00:00Z');
  const order = orders.createOrder(db, { clientRef: ref(), type: 'dine_in', items: [line('Pow')] }, yesterday);
  orders.payOrder(db, order.id, { method: 'card', expectedTotalCents: 1500 }, today);
  assert.equal(orders.getSummary(db, '2026-12-26').paidOrders, 0);
  assert.deepEqual(orders.getSummary(db, '2026-12-27'), {
    date: '2026-12-27', paidOrders: 1, cashCents: 0, cardCents: 1500,
  });
  assert.deepEqual(orders.listOrders(db, '2026-12-27').map((o) => o.id), [order.id]);
});
