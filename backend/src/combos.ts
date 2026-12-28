import { transaction, type Database } from './db/database';
import { CHOICE_TITLE, type BaseChoice } from './base-choice';
import { comboKey } from './combo-key';
import { ApiError, invalid } from './errors';
import { asArray, asCents, asId, asObject, asOneOf, asText } from './validate';

export const SIZES = ['', 'S', 'M', 'L'] as const;

type ComponentRow = { id: number; kind: 'base' | 'vegetable' | 'protein'; name_en: string; name_zh: string; role: 'rice' | 'noodles' | 'chow_mein' | null };
type VariantRow = { id: number; price_cents: number };

export function createComponent(db: Database, body: unknown): void {
  const input = asObject(body);
  const kind = asOneOf(input.kind, ['base', 'vegetable', 'protein'] as const);
  const nameEn = asText(input.nameEn, 60, true);
  const nameZh = asText(input.nameZh, 60) || nameEn;
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM components WHERE name_en = ? COLLATE NOCASE').get(nameEn)) {
      throw new ApiError(409, 'already_exists');
    }
    db.prepare(
      `INSERT INTO components (kind, name_en, name_zh, sort_order)
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM components))`,
    ).run(kind, nameEn, nameZh);
  });
}

/** Rice or noodles with the same protein is one dish; the base and vegetables are options on it. */
function findBaseChoice(components: ComponentRow[]): BaseChoice | undefined {
  const bases = components.filter((component) => component.kind === 'base');
  if (bases.length !== 1) return undefined;
  const { role } = bases[0];
  return role === 'rice' || role === 'noodles' ? role : undefined;
}

/** Sets what a vegetable costs when added to a rice/noodles dish. */
export function setComponentPrice(db: Database, componentId: number, body: unknown): void {
  const priceCents = asCents(asObject(body).priceCents);
  const result = db
    .prepare("UPDATE components SET add_price_cents = ? WHERE id = ? AND kind = 'vegetable'")
    .run(priceCents, componentId);
  if (result.changes === 0) throw new ApiError(404, 'not_found');
}

/**
 * Finds the dish made of these ingredients in this size. If it has never been
 * sold before, it is saved to the menu with the price supplied. A saved price is
 * never overwritten here; prices change only through the menu editor.
 */
export function saveCombo(db: Database, body: unknown) {
  const input = asObject(body);
  const componentIds = asArray(input.componentIds, 1, 12).map(asId);
  if (new Set(componentIds).size !== componentIds.length) throw invalid();
  const label = asOneOf(input.label, SIZES);
  const priceCents = input.priceCents === undefined ? undefined : asCents(input.priceCents);

  return transaction(db, () => {
    const find = db.prepare('SELECT * FROM components WHERE id = ?');
    const components = componentIds
      .map((id) => find.get(id) as ComponentRow | undefined)
      .map((component) => {
        if (!component) throw invalid();
        return component;
      });
    const bases = components.filter((component) => component.kind === 'base');
    const vegetables = components.filter((component) => component.kind === 'vegetable');
    const extras = [...vegetables, ...components.filter((c) => c.kind !== 'base' && c.kind !== 'vegetable')];
    if (components.every((component) => component.kind === 'protein')) throw new ApiError(400, 'base_required');

    // A dish saved under exactly these ingredients wins, e.g. the brochure's Chicken Fried Rice.
    const exactKey = comboKey(componentIds);
    const isExact = db.prepare('SELECT 1 FROM products WHERE combo_key = ?').get(exactKey) !== undefined;
    const choice = isExact ? undefined : findBaseChoice(components);
    const proteins = components.filter((component) => component.kind === 'protein');
    const key = choice ? `choice:${comboKey(proteins.map((protein) => protein.id))}` : exactKey;
    const product = db.prepare('SELECT id, available FROM products WHERE combo_key = ?').get(key) as
      | { id: number; available: number }
      | undefined;
    if (product && !product.available) throw new ApiError(409, 'item_unavailable');
    const variant =
      product &&
      (db
        .prepare('SELECT id, price_cents FROM variants WHERE product_id = ? AND label = ?')
        .get(product.id, label) as VariantRow | undefined);
    if (product && variant) {
      return { productId: product.id, variantId: variant.id, priceCents: variant.price_cents, choice };
    }
    if (priceCents === undefined) throw new ApiError(409, 'price_required');

    const rest = choice ? proteins : extras;
    const plain = choice && proteins.length === 0;
    const join = (rows: ComponentRow[], name: 'name_en' | 'name_zh', by: string) =>
      rows.map((row) => row[name]).join(by);
    const productId =
      product?.id ??
      Number(
        db
          .prepare(
            `INSERT INTO products (category_id, name_en, name_zh, combo_key, base_choice, sort_order)
             SELECT id, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM products)
             FROM categories
             WHERE CASE WHEN ? THEN name_en = 'Rice/Noodles' ELSE holds_combos = 1 END`,
          )
          .run(
            [choice ? CHOICE_TITLE.en : join(bases, 'name_en', ' + '), plain ? '(plain)' : join(rest, 'name_en', ' & ')].filter(Boolean).join(' '),
            [choice ? CHOICE_TITLE.zh : join(bases, 'name_zh', '+'), plain ? '(净)' : join(rest, 'name_zh', '、')]
              .filter(Boolean)
              .join(choice ? ' ' : ' · '),
            key,
            choice ? 1 : 0,
            choice ? 1 : 0,
          ).lastInsertRowid,
      );
    const variantId = Number(
      db
        .prepare('INSERT INTO variants (product_id, label, price_cents, sort_order) VALUES (?, ?, ?, ?)')
        .run(productId, label, priceCents, SIZES.indexOf(label)).lastInsertRowid,
    );
    return { productId, variantId, priceCents, choice };
  });
}
