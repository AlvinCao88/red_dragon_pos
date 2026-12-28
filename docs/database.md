# Database

One SQLite file, `backend/data/pos.sqlite`, opened with Node's built-in `node:sqlite` (Node 22.13+). It is created, seeded and upgraded automatically when the server starts. `DATABASE_PATH` overrides the location.

The code is in `backend/src/db/database.ts` (schema, migrations, backups) and `backend/src/db/menu-seed.ts` (the original brochure).

## Tables

```mermaid
erDiagram
    categories ||--o{ products : contains
    products ||--|{ variants : "sold in sizes"
    orders ||--|{ order_items : has
    orders ||--o| payments : "paid by"
    orders ||--|{ submissions : "sent by"
    variants ||--o{ order_items : "ordered as"
    components }o..o{ products : "combo_key"
```

| Table | Holds | Worth knowing |
| --- | --- | --- |
| `categories` | 21 menu sections | `group_key` is one of six groups. `to_kitchen = 0` for drinks, cigarettes and ice cream. `holds_combos` marks Custom Dishes. |
| `products` | Dishes | `available` = sold out or not. `archived` = removed; never deleted, because orders refer to it. `combo_key` and `base_choice` are explained below. |
| `variants` | Sizes and prices | `label` is `''` (one price), `S`/`M`/`L`, or `¼`/`½`/`Whole`. Unique per product. |
| `components` | Ingredients for building dishes | `kind`: `base`, `vegetable`, `protein`. `role` marks `rice` (Fried Rice), `noodles`, `chow_mein`. `add_price_cents` is what a vegetable adds to a rice/noodles dish; NULL means "ask the first time". |
| `modifiers` | Add-ons for any dish | Such as Add Egg +$7. |
| `orders` | One per customer order | `order_number` restarts each `business_date` (Trinidad time). `status`: `open`, `paid`, `voided`. |
| `order_items` | Lines | Names, price and add-ons are **copied in**, so menu edits never change history. `done_at` = cooked, `voided_at` = cancelled. |
| `payments` | At most one per order | Own `business_date`: takings count on the day the money came in. |
| `submissions` | One per press of Send | `client_ref` makes a retry return the same order instead of a duplicate. |

Prices are integer cents. Times are UTC ISO text. Cooking status is worked out from the items, not stored on the order.

## The menu model

"Chow mein" is a cheaper vegetable mix here. The brochure's "Noodles & Rice: Chow Mein Beef, 45 / 55 / 65" means rice **or** noodles, with chow mein vegetables and beef.

**Rice/Noodles dishes** (`base_choice = 1`, titled "Rice/Noodles Beef")
- One product and one price per size, for both rice and noodles.
- Each order line must say `choice` (`rice` or `noodles`) and `vegetableIds` (may be empty).
- Chow Mein is included (+$0) and starts ticked. Chunky Vegetable is +$15, from the brochure. The others ask for a price once.
- The saved line is named "Noodles Beef", with vegetables stored as modifiers. With none, it stores "No vegetables" so the cook does not have to guess.

**Build a dish** (`backend/src/combos.ts`) finds a dish by its ingredients in any order:

1. `combo_key` = the sorted component ids, such as `2+10`. An exact match always wins. This is how Chicken Fried Rice keeps its printed $28.
2. Otherwise, rice **or** noodles becomes a Rice/Noodles dish, with key `choice:` + the protein ids. Vegetables are left out because they are options.
3. Otherwise it is a new product in Custom Dishes.

A size never sold before returns `price_required`; the app asks and sends the price, and the dish is saved. Ordering never overwrites a saved price. `DishBuilder.tsx` repeats this lookup to show prices, so **change both together**. The same goes for `orderedName` in `base-choice.ts` and `lineName` in `i18n.tsx`.

## Migrations

`migrations` in `database.ts` is an ordered list; `PRAGMA user_version` records how many have run. A new database runs the version 1 schema and seed, then every later migration, so the seed file still says "Chow Mein" where the app says "Rice/Noodles".

| Version | Change |
| --- | --- |
| 1 | Original schema and brochure seed |
| 2 | Chow Mein base renamed Noodles; Chow Mein added as a vegetable |
| 3 | Rice/noodles choice (`role`, `base_choice`) |
| 4 | Those dishes retitled "Rice/Noodles ..." |
| 5 | Vegetable add-on prices; category groups |

To change the schema, append an entry, then test it on a copy of the real database:

```bash
cd backend && node -e "const {DatabaseSync}=require('node:sqlite'); new DatabaseSync('data/pos.sqlite',{readOnly:true}).prepare('VACUUM INTO ?').run('/tmp/pos-copy.sqlite')"
```

```bash
cd backend && PORT=3100 DATABASE_PATH=/tmp/pos-copy.sqlite npm start
```

`openDatabase(path, version)` can create an older version for upgrade tests.

## Backups

The server writes `backend/data/backups/pos-YYYY-MM-DD.sqlite` once a day and keeps 30. Files with other names are never deleted. They are on the same disk, so copy them elsewhere.

To restore: stop the server, delete `pos.sqlite-wal` and `pos.sqlite-shm`, copy the backup over `pos.sqlite`, and start again. Never copy a live `pos.sqlite` by itself; recent orders may still be in the `-wal` file.
