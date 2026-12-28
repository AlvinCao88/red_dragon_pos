import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createComponent, saveCombo, setComponentPrice } from '../src/combos';
import { openDatabase } from '../src/db/database';
import { archiveProduct, getMenu, setAvailability, updateProduct } from '../src/menu';
import { createOrder, getOrder } from '../src/orders';

function setup() {
  const db = openDatabase(':memory:');
  const ids = (...names: string[]) =>
    names.map((name) => {
      const found = getMenu(db).components.find((component) => component.nameEn === name);
      assert.ok(found, name);
      return found.id;
    });
  const save = (names: string[], label: string, priceCents?: number) =>
    saveCombo(db, { componentIds: ids(...names), label, priceCents });
  const products = () => getMenu(db).categories.flatMap((category) => category.products);
  return { db, ids, save, products };
}

const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;

test('a brochure dish is recognised with its printed price', () => {
  const { save, products } = setup();
  const before = products().length;
  assert.equal(save(['Lo Mein', 'Beef'], 'M').priceCents, 5800);
  assert.equal(save(['Fried Rice', 'Chicken'], '').priceCents, 2800);
  assert.equal(save(['Jasmine Rice', 'Chicken', 'Broccoli'], 'L').priceCents, 7000);
  assert.equal(products().length, before);
});

test('a new combination needs a price once, then is reused in any order', () => {
  const { save, products } = setup();
  const before = products().length;
  assert.throws(() => save(['Lo Mein', 'Squid', 'Tofu'], 'M'), code('price_required'));
  assert.equal(products().length, before);

  const first = save(['Lo Mein', 'Squid', 'Tofu'], 'M', 6200);
  assert.equal(first.priceCents, 6200);
  const again = save(['Tofu', 'Lo Mein', 'Squid'], 'M');
  assert.deepEqual([again.variantId, again.priceCents], [first.variantId, 6200]);
  assert.equal(products().length, before + 1);
  const saved = products().find((product) => product.id === first.productId)!;
  assert.equal(saved.nameEn, 'Lo Mein Squid & Tofu');
  assert.match(saved.nameZh, /捞面/);
});

test('each size gets its own first price', () => {
  const { save, products } = setup();
  const large = save(['Lo Mein', 'Tofu'], 'L', 7000);
  assert.throws(() => save(['Lo Mein', 'Tofu'], 'S'), code('price_required'));
  const small = save(['Lo Mein', 'Tofu'], 'S', 4000);
  assert.equal(small.productId, large.productId);
  const saved = products().find((product) => product.id === large.productId)!;
  assert.deepEqual(saved.variants.map((variant) => variant.label), ['S', 'L']);
});

test('ordering never overwrites a saved price; editing the menu does', () => {
  const { db, save } = setup();
  const combo = save(['Lo Mein', 'Tofu'], 'S', 4000);
  assert.equal(save(['Lo Mein', 'Tofu'], 'S', 9900).priceCents, 4000);

  const item = [{ variantId: combo.variantId, quantity: 1 }];
  const order = createOrder(db, { clientRef: 'a', type: 'takeout', items: item });
  updateProduct(db, combo.productId, {
    nameEn: 'Lo Mein Tofu', nameZh: '', variants: [{ id: combo.variantId, priceCents: 4500 }],
  });
  assert.equal(save(['Lo Mein', 'Tofu'], 'S').priceCents, 4500);
  assert.equal(getOrder(db, order.id).totalCents, 4000);
  assert.equal(createOrder(db, { clientRef: 'b', type: 'takeout', items: item }).totalCents, 4500);
});

test('two bases can be mixed, but a dish needs at least one', () => {
  const { save } = setup();
  assert.equal(save(['Fried Rice', 'Noodles', 'Chicken'], 'M', 5000).priceCents, 5000);
  assert.throws(() => save(['Chicken', 'Beef'], 'M', 5000), code('base_required'));
});

test('new ingredients can be added once and used straight away', () => {
  const { db, save } = setup();
  createComponent(db, { kind: 'protein', nameEn: 'Lamb', nameZh: '羊肉' });
  assert.equal(save(['Lo Mein', 'Lamb'], 'M', 8000).priceCents, 8000);
  assert.throws(() => createComponent(db, { kind: 'protein', nameEn: ' lamb ' }), code('already_exists'));
});

test('sold-out combinations are refused; removed ones ask for a price again', () => {
  const { db, save } = setup();
  const combo = save(['Lo Mein', 'Tofu'], 'S', 4000);
  setAvailability(db, combo.productId, { available: false });
  assert.throws(() => save(['Lo Mein', 'Tofu'], 'S'), code('item_unavailable'));
  archiveProduct(db, combo.productId);
  assert.throws(() => save(['Lo Mein', 'Tofu'], 'S'), code('price_required'));
  assert.notEqual(save(['Lo Mein', 'Tofu'], 'S', 4100).productId, combo.productId);
});

test('malformed combinations are rejected', () => {
  const { db, ids } = setup();
  const [base] = ids('Lo Mein');
  assert.throws(() => saveCombo(db, { componentIds: [base, base], label: 'S', priceCents: 1 }), code('invalid_request'));
  assert.throws(() => saveCombo(db, { componentIds: [base, 99999], label: 'S', priceCents: 1 }), code('invalid_request'));
  assert.throws(() => saveCombo(db, { componentIds: [base], label: 'XXL', priceCents: 1 }), code('invalid_request'));
});

test('a dish with many ingredients can still be repriced', () => {
  const { db, save, products } = setup();
  const combo = save(
    ['Guyanese Lo Mein', 'Chicken', 'Beef', 'Shrimp', 'Sweet & Sour Chicken', 'Pepper Shrimp',
      'Chunky Vegetable', 'Chaisue Pork', 'House Special', 'Mushroom', 'Broccoli'], 'L', 9900,
  );
  const dish = products().find((product) => product.id === combo.productId)!;
  assert.ok(dish.nameEn.length > 100);
  updateProduct(db, dish.id, {
    nameEn: dish.nameEn, nameZh: dish.nameZh, variants: [{ id: combo.variantId, priceCents: 10500 }],
  });
  assert.equal(products().find((product) => product.id === dish.id)!.variants[0].priceCents, 10500);
});

test('chow mein is a vegetable, as in Trinidad, and noodles are the base', () => {
  const { db, save, products } = setup();
  const kinds = new Map(getMenu(db).components.map((component) => [component.nameEn, component.kind]));
  assert.deepEqual(
    ['Noodles', 'Fried Rice', 'Chow Mein', 'Chunky Vegetable', 'Chicken'].map((name) => kinds.get(name)),
    ['base', 'base', 'vegetable', 'vegetable', 'protein'],
  );
  assert.equal(save(['Chow Mein'], 'S').priceCents, 2800);
  assert.equal(save(['Chow Mein', 'Chicken'], 'M', 4000).priceCents, 4000);
});

test('upgrading keeps orders and dishes made before chow mein became a vegetable', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'pos-')), 'pos.sqlite');
  const old = openDatabase(path, 1);
  const id = (name: string) => (old.prepare('SELECT id FROM components WHERE name_en = ?').get(name) as { id: number }).id;
  // Written directly, as the older release did; current code expects current columns.
  const productId = old.prepare(
    `INSERT INTO products (category_id, name_en, name_zh, combo_key, sort_order)
     VALUES (1, 'Chow Mein Tofu', '炒面 · 豆腐', ?, 1)`,
  ).run(`${id('Chow Mein')}+${id('Tofu')}`).lastInsertRowid;
  const variantId = old.prepare(
    "INSERT INTO variants (product_id, label, price_cents, sort_order) VALUES (?, 'M', 5100, 2)",
  ).run(productId).lastInsertRowid;
  const combo = { productId: Number(productId), variantId: Number(variantId) };
  old.exec(`INSERT INTO orders VALUES (1, '2026-12-27', 1, 'takeout', '', '', '', 'open', '2026-12-27T20:00:00Z');
    INSERT INTO order_items (order_id, variant_id, name_en, name_zh, variant_label, quantity, unit_price_cents,
      modifiers_json, notes, to_kitchen, sent_at)
    VALUES (1, ${combo.variantId}, 'Chow Mein Tofu', '', 'M', 1, 5100, '[]', '', 1, '2026-12-27T20:00:00Z');`);
  old.close();

  const db = openDatabase(path);
  const ids = getMenu(db).components.filter((c) => ['Noodles', 'Tofu'].includes(c.nameEn)).map((c) => c.id);
  assert.equal(saveCombo(db, { componentIds: ids, label: 'M' }).variantId, combo.variantId);
  const dish = getMenu(db).categories.flatMap((c) => c.products).find((p) => p.id === combo.productId)!;
  assert.equal(dish.nameEn, 'Noodles Tofu');
  assert.equal(getOrder(db, 1).items[0].nameEn, 'Chow Mein Tofu');
});

test('brochure chow mein dishes come with rice or noodles at one price', () => {
  const { db, save, products } = setup();
  const dish = products().find((product) => product.nameEn === 'Rice/Noodles Beef')!;
  assert.ok(getMenu(db).categories.some((category) => category.nameEn === 'Rice/Noodles'));
  assert.deepEqual(
    products().map((product) => product.nameEn).filter((name) => name.includes('Chow Mein')),
    ['Chow Mein', 'Chow Mein Combination'],
  );
  assert.equal(dish.baseChoice, true);
  assert.equal(products().filter((product) => product.baseChoice).length, 8);

  const noodles = save(['Noodles', 'Beef', 'Chow Mein'], 'M');
  const rice = save(['Fried Rice', 'Chow Mein', 'Beef'], 'M');
  assert.deepEqual([noodles.choice, rice.choice], ['noodles', 'rice']);
  for (const found of [noodles, rice]) assert.deepEqual([found.productId, found.priceCents], [dish.id, 5500]);
  assert.equal(save(['Noodles', 'Chow Mein', 'Chicken', 'Shrimp'], 'L').priceCents, 7000);

  // Vegetables are options on the dish, so leaving them out finds the same one.
  assert.equal(save(['Noodles', 'Beef'], 'M').productId, dish.id);
  assert.equal(save(['Noodles', 'Broccoli', 'Beef'], 'M').productId, dish.id);
  // Two bases, or a different base, is another dish. Printed fried rice keeps its own price.
  assert.throws(() => save(['Noodles', 'Fried Rice', 'Chow Mein', 'Beef'], 'M'), code('price_required'));
  assert.throws(() => save(['Lo Mein', 'Chow Mein', 'Beef'], 'M'), code('price_required'));
  assert.equal(save(['Fried Rice', 'Chicken'], '').priceCents, 2800);
});

test('a new chow mein dish is priced once for rice and noodles', () => {
  const { save, products } = setup();
  const first = save(['Noodles', 'Chow Mein', 'Tofu'], 'M', 5200);
  assert.deepEqual(save(['Fried Rice', 'Chow Mein', 'Tofu'], 'M'), { ...first, choice: 'rice' });
  assert.equal(products().find((product) => product.id === first.productId)!.nameEn, 'Rice/Noodles Tofu');
});

test('rice or noodles can be ordered plain, with no protein', () => {
  const { save, products } = setup();
  assert.throws(() => save(['Noodles'], 'S'), code('price_required'));
  const plain = save(['Noodles'], 'S', 2000);
  assert.deepEqual(save(['Fried Rice'], 'S'), { ...plain, choice: 'rice' });
  const saved = products().find((product) => product.id === plain.productId)!;
  assert.deepEqual([saved.nameEn, saved.baseChoice], ['Rice/Noodles (plain)', true]);
});

test('the kitchen is told rice or noodles and which vegetables', () => {
  const { db, ids, save } = setup();
  const { variantId } = save(['Noodles', 'Beef'], 'M');
  const [chowMein, chunky, broccoli, beef] = ids('Chow Mein', 'Chunky Vegetable', 'Broccoli', 'Beef');
  const order = (item: object) =>
    createOrder(db, { clientRef: JSON.stringify(item), type: 'takeout', items: [{ variantId, quantity: 1, ...item }] });
  const summary = (item: object) => {
    const saved = order(item);
    return [saved.items[0].nameEn, saved.items[0].modifiers.map((m) => m.nameEn), saved.totalCents];
  };

  assert.deepEqual(summary({ choice: 'rice', vegetableIds: [chowMein] }), ['Rice Beef', ['Chow Mein'], 5500]);
  assert.deepEqual(summary({ choice: 'noodles', vegetableIds: [] }), ['Noodles Beef', ['No vegetables'], 5500]);
  assert.deepEqual(summary({ choice: 'noodles', vegetableIds: [chowMein, chunky] }), [
    'Noodles Beef', ['Chow Mein', 'Chunky Vegetable'], 7000,
  ]);

  assert.throws(() => order({ choice: 'noodles', vegetableIds: [broccoli] }), code('price_required'));
  setComponentPrice(db, broccoli, { priceCents: 1200 });
  assert.equal(order({ choice: 'noodles', vegetableIds: [broccoli] }).totalCents, 6700);

  assert.throws(() => order({}), code('choice_required'));
  assert.throws(() => order({ choice: 'rice' }), code('choice_required'));
  assert.throws(() => order({ choice: 'rice', vegetableIds: [beef] }), code('invalid_request'));
  const plain = save(['Lo Mein', 'Beef'], 'M').variantId;
  assert.throws(() => order({ variantId: plain, choice: 'rice', vegetableIds: [] }), code('invalid_request'));
});

test('every category belongs to a group', () => {
  const { db } = setup();
  const groups = Object.groupBy(getMenu(db).categories, (category) => category.group);
  assert.deepEqual(Object.keys(groups), ['starters', 'rice_noodles', 'meat_seafood', 'vegetables', 'specials', 'drinks']);
  assert.equal(groups.rice_noodles![0].nameEn, 'Rice/Noodles');
  assert.equal(Object.values(groups).flat().length, 21);
});
