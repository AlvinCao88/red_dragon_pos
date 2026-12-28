import { transaction, type Database } from './db/database';
import { ApiError } from './errors';
import { asArray, asBoolean, asCents, asId, asObject, asText } from './validate';

// Long enough for the name generated from a dish with every allowed ingredient.
const MAX_NAME = 1000;

type CategoryRow = { id: number; name_en: string; name_zh: string; to_kitchen: number; group_key: string; holds_combos: number };
type ProductRow = { id: number; category_id: number; name_en: string; name_zh: string; available: number; combo_key: string | null; base_choice: number };
type ComponentRow = { id: number; kind: 'base' | 'vegetable' | 'protein'; name_en: string; name_zh: string; role: string | null; add_price_cents: number | null };
type VariantRow = { id: number; product_id: number; label: string; price_cents: number };
type ModifierRow = { id: number; name_en: string; name_zh: string; price_cents: number };

export function getMenu(db: Database) {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order').all() as CategoryRow[];
  const products = db
    .prepare('SELECT * FROM products WHERE archived = 0 ORDER BY sort_order, id')
    .all() as ProductRow[];
  const variants = db.prepare('SELECT * FROM variants ORDER BY sort_order, id').all() as VariantRow[];
  const modifiers = db.prepare('SELECT * FROM modifiers ORDER BY sort_order').all() as ModifierRow[];

  const components = db.prepare('SELECT * FROM components ORDER BY sort_order').all() as ComponentRow[];

  return {
    components: components.map(({ id, kind, role, name_en, name_zh, add_price_cents }) => ({
      id, kind, role, addPriceCents: add_price_cents, nameEn: name_en, nameZh: name_zh,
    })),
    categories: categories.map((category) => ({
      id: category.id,
      nameEn: category.name_en,
      nameZh: category.name_zh,
      group: category.group_key,
      holdsCombos: category.holds_combos === 1,
      products: products
        .filter((product) => product.category_id === category.id)
        .map((product) => ({
          id: product.id,
          nameEn: product.name_en,
          nameZh: product.name_zh,
          available: product.available === 1,
          comboKey: product.combo_key,
          baseChoice: product.base_choice === 1,
          variants: variants
            .filter((variant) => variant.product_id === product.id)
            .map(({ id, label, price_cents }) => ({ id, label, priceCents: price_cents })),
        })),
    })),
    modifiers: modifiers.map((modifier) => ({
      id: modifier.id,
      nameEn: modifier.name_en,
      nameZh: modifier.name_zh,
      priceCents: modifier.price_cents,
    })),
  };
}

export function setAvailability(db: Database, productId: number, body: unknown): void {
  const available = asBoolean(asObject(body).available);
  const result = db
    .prepare('UPDATE products SET available = ? WHERE id = ? AND archived = 0')
    .run(available ? 1 : 0, productId);
  if (result.changes === 0) throw new ApiError(404, 'not_found');
}

/** Saves the names and every price of a dish together. */
export function updateProduct(db: Database, productId: number, body: unknown): void {
  const input = asObject(body);
  const nameEn = asText(input.nameEn, MAX_NAME, true);
  const nameZh = asText(input.nameZh, MAX_NAME) || nameEn;
  const variants = asArray(input.variants, 1, 10).map((value) => {
    const variant = asObject(value);
    return { id: asId(variant.id), priceCents: asCents(variant.priceCents) };
  });

  transaction(db, () => {
    const result = db
      .prepare('UPDATE products SET name_en = ?, name_zh = ? WHERE id = ? AND archived = 0')
      .run(nameEn, nameZh, productId);
    if (result.changes === 0) throw new ApiError(404, 'not_found');
    const update = db.prepare('UPDATE variants SET price_cents = ? WHERE id = ? AND product_id = ?');
    for (const variant of variants) {
      if (update.run(variant.priceCents, variant.id, productId).changes === 0) {
        throw new ApiError(404, 'not_found');
      }
    }
  });
}

export function createProduct(db: Database, body: unknown): void {
  const input = asObject(body);
  const categoryId = asId(input.categoryId);
  const nameEn = asText(input.nameEn, MAX_NAME, true);
  const nameZh = asText(input.nameZh, MAX_NAME) || nameEn;
  const variants = asArray(input.variants, 1, 10).map((value) => {
    const variant = asObject(value);
    return { label: asText(variant.label, 20), priceCents: asCents(variant.priceCents) };
  });

  transaction(db, () => {
    if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
      throw new ApiError(404, 'not_found');
    }
    const productId = db
      .prepare(
        `INSERT INTO products (category_id, name_en, name_zh, sort_order)
         VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM products WHERE category_id = ?))`,
      )
      .run(categoryId, nameEn, nameZh, categoryId).lastInsertRowid;
    const insert = db.prepare(
      'INSERT INTO variants (product_id, label, price_cents, sort_order) VALUES (?, ?, ?, ?)',
    );
    variants.forEach((variant, index) => insert.run(productId, variant.label, variant.priceCents, index));
  });
}

/** Dishes are hidden rather than deleted because past orders refer to them. */
export function archiveProduct(db: Database, productId: number): void {
  const result = db.prepare('UPDATE products SET archived = 1, combo_key = NULL WHERE id = ?').run(productId);
  if (result.changes === 0) throw new ApiError(404, 'not_found');
}

export function updateModifier(db: Database, modifierId: number, body: unknown): void {
  const priceCents = asCents(asObject(body).priceCents);
  const result = db.prepare('UPDATE modifiers SET price_cents = ? WHERE id = ?').run(priceCents, modifierId);
  if (result.changes === 0) throw new ApiError(404, 'not_found');
}
