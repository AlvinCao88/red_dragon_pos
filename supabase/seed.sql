-- Starter menu. Run explicitly with `supabase db reset` locally or
-- `supabase db push --include-seed` when an environment should receive it.

INSERT INTO categories (cid, name, sort_order) VALUES
    (1, 'Appetizers', 10), (2, 'Soups', 20), (3, 'Noodles & Rice', 30),
    (4, 'Chicken Portions', 80), (5, 'Drinks', 90), (6, 'Cigarettes', 100),
    (7, 'Ice Cream', 110);

INSERT INTO product_items (pid, cid, name, sort_order) VALUES
    (101, 1, 'Egg Roll', 10), (102, 1, 'Potstickers', 20),
    (103, 3, 'Chow Mein Beef', 10), (104, 4, 'Sweet & Sour Chicken', 10),
    (105, 4, 'Spicy Wings', 20), (501, 5, 'Coca-Cola', 10),
    (502, 5, 'Bottled Water', 20), (601, 6, 'Marlboro Red (pack)', 10),
    (701, 7, 'Vanilla Scoop', 10), (702, 7, 'Chocolate Scoop', 20);

INSERT INTO product_variants (pvid, pid, label, price, sort_order) VALUES
    (150, 101, 'Standard', 35.00, 10), (151, 102, 'Standard', 45.00, 10),
    (152, 105, 'Standard', 40.00, 10), (550, 501, 'Standard', 10.00, 10),
    (551, 502, 'Standard', 8.00, 10), (650, 601, 'Standard', 45.00, 10),
    (750, 701, 'Standard', 12.00, 10), (751, 702, 'Standard', 12.00, 10),
    (201, 103, 'S', 45.00, 10), (202, 103, 'M', 55.00, 20),
    (203, 103, 'L', 65.00, 30), (204, 104, '¼', 45.00, 10),
    (205, 104, '½', 90.00, 20);

INSERT INTO modifiers (modid, name, price_delta, sort_order) VALUES
    (401, 'Hong Kong style', 5.00, 10), (402, 'Add Chicken', 15.00, 20),
    (403, 'Add Egg', 7.00, 30), (404, 'Add Shrimp', 20.00, 40),
    (405, 'House Special add-on', 25.00, 50),
    (406, 'Add Chunky Vegetable', 15.00, 60), (407, 'Add Pineapple', 3.00, 70);

SELECT setval(pg_get_serial_sequence('categories', 'cid'), (SELECT max(cid) FROM categories));
SELECT setval(pg_get_serial_sequence('product_items', 'pid'), (SELECT max(pid) FROM product_items));
SELECT setval(pg_get_serial_sequence('product_variants', 'pvid'), (SELECT max(pvid) FROM product_variants));
SELECT setval(pg_get_serial_sequence('modifiers', 'modid'), (SELECT max(modid) FROM modifiers));
