import { mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { seedMenu } from './menu-seed';

/**
 * Each entry upgrades the database by one version. Never edit an entry that
 * has already run in the restaurant; append a new one.
 * All money is stored as whole cents.
 */
const migrations = [
  `
  CREATE TABLE categories (
    id         INTEGER PRIMARY KEY,
    name_en    TEXT NOT NULL,
    name_zh    TEXT NOT NULL,
    to_kitchen INTEGER NOT NULL DEFAULT 1,
    holds_combos INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL
  );
  -- The building blocks of a mix-and-match dish, e.g. Lo Mein (base) + Beef (extra).
  CREATE TABLE components (
    id         INTEGER PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('base', 'extra')),
    name_en    TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name_zh    TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  );
  CREATE TABLE products (
    id          INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    name_en     TEXT NOT NULL,
    name_zh     TEXT NOT NULL,
    available   INTEGER NOT NULL DEFAULT 1,
    archived    INTEGER NOT NULL DEFAULT 0,
    combo_key   TEXT UNIQUE, -- sorted component ids, or NULL for a fixed dish
    sort_order  INTEGER NOT NULL
  );
  CREATE TABLE variants (
    id          INTEGER PRIMARY KEY,
    product_id  INTEGER NOT NULL REFERENCES products(id),
    label       TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    sort_order  INTEGER NOT NULL,
    UNIQUE (product_id, label)
  );
  CREATE TABLE modifiers (
    id          INTEGER PRIMARY KEY,
    name_en     TEXT NOT NULL,
    name_zh     TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    sort_order  INTEGER NOT NULL
  );
  CREATE TABLE orders (
    id             INTEGER PRIMARY KEY,
    business_date  TEXT NOT NULL,
    order_number   INTEGER NOT NULL,
    type           TEXT NOT NULL CHECK (type IN ('takeout', 'dine_in')),
    table_name     TEXT NOT NULL,
    customer_name  TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'voided')),
    created_at     TEXT NOT NULL,
    UNIQUE (business_date, order_number)
  );
  -- Names and prices are copied in, so later menu edits never change history.
  CREATE TABLE order_items (
    id               INTEGER PRIMARY KEY,
    order_id         INTEGER NOT NULL REFERENCES orders(id),
    variant_id       INTEGER NOT NULL REFERENCES variants(id),
    name_en          TEXT NOT NULL,
    name_zh          TEXT NOT NULL,
    variant_label    TEXT NOT NULL,
    quantity         INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_cents INTEGER NOT NULL,
    modifiers_json   TEXT NOT NULL,
    notes            TEXT NOT NULL,
    to_kitchen       INTEGER NOT NULL,
    sent_at          TEXT NOT NULL,
    done_at          TEXT,
    voided_at        TEXT
  );
  CREATE TABLE payments (
    id             INTEGER PRIMARY KEY,
    order_id       INTEGER NOT NULL UNIQUE REFERENCES orders(id),
    method         TEXT NOT NULL CHECK (method IN ('cash', 'card')),
    total_cents    INTEGER NOT NULL,
    tendered_cents INTEGER NOT NULL,
    business_date  TEXT NOT NULL, -- the day the money came in
    created_at     TEXT NOT NULL
  );
  -- One row per "send" press, so a retry over bad Wi-Fi cannot duplicate food.
  CREATE TABLE submissions (
    client_ref TEXT PRIMARY KEY,
    order_id   INTEGER NOT NULL REFERENCES orders(id),
    payload    TEXT NOT NULL
  );
  CREATE INDEX idx_orders_date ON orders(business_date);
  CREATE INDEX idx_payments_date ON payments(business_date);
  CREATE INDEX idx_items_order ON order_items(order_id);
  CREATE INDEX idx_items_kitchen ON order_items(order_id) WHERE to_kitchen = 1 AND done_at IS NULL;
  `,
  // In Trinidad "chow mein" means a vegetable mix, not noodles. The old Chow Mein
  // base becomes Noodles, and Chow Mein becomes a vegetable that any dish can include.
  `
  CREATE TABLE new_components (
    id         INTEGER PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('base', 'vegetable', 'protein')),
    name_en    TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name_zh    TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  );
  INSERT INTO new_components
    SELECT id,
      CASE WHEN kind = 'base' THEN 'base'
           WHEN name_en IN ('Vegetable', 'Chunky Vegetable', 'Broccoli', 'Mushroom') THEN 'vegetable'
           ELSE 'protein' END,
      CASE name_en WHEN 'Chow Mein' THEN 'Noodles' ELSE name_en END, name_zh, sort_order
    FROM components;
  DROP TABLE components;
  ALTER TABLE new_components RENAME TO components;
  INSERT INTO components (kind, name_en, name_zh, sort_order) VALUES ('vegetable', 'Chow Mein', '什菜', -1);

  -- The brochure's plain Chow Mein (28 / 50) is the vegetable on its own.
  UPDATE products
    SET name_en = 'Chow Mein', name_zh = '什菜',
        combo_key = (SELECT CAST(id AS TEXT) FROM components WHERE name_en = 'Chow Mein')
    WHERE combo_key = (SELECT MIN(id) || '+' || MAX(id) FROM components WHERE name_en IN ('Noodles', 'Vegetable'));
  UPDATE products SET name_en = replace(name_en, 'Chow Mein', 'Noodles')
    WHERE combo_key IS NOT NULL AND name_en <> 'Chow Mein';
  UPDATE products SET name_zh = '什菜拼盘' WHERE name_en = 'Chow Mein Combination' AND name_zh = '炒面拼盘';
  UPDATE categories SET name_en = 'Noodles' WHERE name_en = 'Chow Mein';
  `,
  // The brochure's "Noodles & Rice" dishes are chow mein + protein, served with
  // rice or noodles at the same price. They become one product each, with
  // base_choice = 1 and the rice/noodles left out of the key.
  `
  ALTER TABLE components ADD COLUMN role TEXT CHECK (role IN ('rice', 'noodles', 'chow_mein'));
  UPDATE components SET role = 'rice' WHERE name_en = 'Fried Rice';
  UPDATE components SET role = 'noodles' WHERE name_en = 'Noodles';
  UPDATE components SET role = 'chow_mein' WHERE name_en = 'Chow Mein';

  ALTER TABLE products ADD COLUMN base_choice INTEGER NOT NULL DEFAULT 0;
  -- Chow Mein was added after every brochure ingredient, so its id sorts last.
  UPDATE products
    SET base_choice = 1,
        name_en = replace(name_en, 'Noodles ', 'Chow Mein '),
        name_zh = replace(name_zh, '炒面', '什菜'),
        combo_key = 'choice:'
          || substr(combo_key, length((SELECT id FROM components WHERE role = 'noodles')) + 2)
          || '+' || (SELECT id FROM components WHERE role = 'chow_mein')
    WHERE category_id = (SELECT id FROM categories WHERE name_en = 'Noodles')
      AND combo_key LIKE (SELECT id FROM components WHERE role = 'noodles') || '+%';
  UPDATE categories SET name_en = 'Noodles & Rice', name_zh = '面 / 饭' WHERE name_en = 'Noodles';
  `,
  // Those dishes are titled by what the customer picks first: rice or noodles.
  `
  UPDATE products
    SET name_en = replace(name_en, 'Chow Mein', 'Rice/Noodles'),
        name_zh = '饭/面 ' || replace(replace(name_zh, '什菜 · ', ''), '什菜', '')
    WHERE base_choice = 1;
  UPDATE categories SET name_en = 'Rice/Noodles', name_zh = '饭/面' WHERE name_en = 'Noodles & Rice';
  `,
  // Vegetables become options on rice/noodles dishes, so chow mein leaves their
  // keys. A vegetable with no add_price_cents asks for one when first used.
  `
  ALTER TABLE components ADD COLUMN add_price_cents INTEGER CHECK (add_price_cents >= 0);
  UPDATE components SET add_price_cents = 0 WHERE role = 'chow_mein';
  UPDATE components SET add_price_cents = 1500 WHERE name_en = 'Chunky Vegetable';
  UPDATE products
    SET combo_key = 'choice:' || trim(replace('+' || substr(combo_key, 8) || '+',
      '+' || (SELECT id FROM components WHERE role = 'chow_mein') || '+', '+'), '+')
    WHERE base_choice = 1 AND combo_key IS NOT NULL;

  CREATE TABLE category_groups (name_en TEXT PRIMARY KEY, group_key TEXT NOT NULL, position INTEGER NOT NULL);
  INSERT INTO category_groups VALUES
    ('Appetizers', 'starters', 1), ('Spring Roll', 'starters', 2), ('Soups', 'starters', 3),
    ('Rice/Noodles', 'rice_noodles', 4), ('Fried Rice', 'rice_noodles', 5), ('Lo Mein', 'rice_noodles', 6),
    ('Jasmine Rice', 'rice_noodles', 7), ('Singapore Noodles', 'rice_noodles', 8), ('Guyanese Style', 'rice_noodles', 9),
    ('Chicken', 'meat_seafood', 10), ('Beef', 'meat_seafood', 11), ('Shrimp', 'meat_seafood', 12),
    ('Fish', 'meat_seafood', 13), ('Squid', 'meat_seafood', 14),
    ('Vegetables', 'vegetables', 15), ('Chips', 'vegetables', 16),
    ('Specials', 'specials', 17), ('Custom Dishes', 'specials', 18),
    ('Drinks', 'drinks', 19), ('Ice Cream', 'drinks', 20), ('Cigarettes', 'drinks', 21);
  ALTER TABLE categories ADD COLUMN group_key TEXT NOT NULL DEFAULT 'specials';
  UPDATE categories SET (group_key, sort_order) =
    (SELECT group_key, position FROM category_groups g WHERE g.name_en = categories.name_en)
    WHERE name_en IN (SELECT name_en FROM category_groups);
  DROP TABLE category_groups;
  `,
];

export type Database = DatabaseSync;

export function transaction<T>(db: Database, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** `targetVersion` exists so tests can create a database from an older release. */
export function openDatabase(path: string, targetVersion = migrations.length): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let version = row.user_version; version < targetVersion; version++) {
    transaction(db, () => {
      db.exec(migrations[version]);
      if (version === 0) seedMenu(db);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
  return db;
}

/** Writes at most one copy per day and keeps the newest 30. */
export function backUpDatabase(db: Database, directory: string, date: string): void {
  mkdirSync(directory, { recursive: true });
  const target = join(directory, `pos-${date}.sqlite`);
  if (existsSync(target)) return;
  db.prepare('VACUUM INTO ?').run(target);

  const old = readdirSync(directory)
    .filter((name) => /^pos-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name))
    .sort()
    .slice(0, -30);
  for (const name of old) rmSync(join(directory, name));
}
