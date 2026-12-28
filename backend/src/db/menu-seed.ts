import type { DatabaseSync } from 'node:sqlite';
import { comboKey } from '../combo-key';

// Transcribed from "Food World brochure.pdf". Used once, when the database is
// first created, as schema version 1; later migrations then adjust it (for example
// renaming Chow Mein to Noodles). After that the menu is edited in the app.
// Dish names are written out in full because the kitchen sees them without
// their category heading.

type Item = [nameEn: string, nameZh: string, ...prices: number[]];
type Category = { en: string; zh: string; labels?: string[]; toKitchen?: boolean; items: Item[] };

const SML = ['S', 'M', 'L'];
const SL = ['S', 'L'];
const PORTIONS = ['¼', '½', 'Whole'];

const menu: Category[] = [
  // Filled by the app as customers order new combinations.
  { en: 'Custom Dishes', zh: '自选搭配', items: [] },
  {
    en: 'Appetizers', zh: '小吃',
    items: [
      ['Chicken Fried Wontons (12pc)', '炸鸡肉云吞 (12个)', 30],
      ['Shrimp Fried Wontons (12pc)', '炸虾云吞 (12个)', 30],
      ['Hong Kong Wontons, Chicken (12pc)', '港式鸡肉云吞 (12个)', 33],
      ['Hong Kong Wontons, Shrimp (12pc)', '港式虾云吞 (12个)', 33],
      ['Steam Wontons, Chicken', '蒸鸡肉云吞', 38],
      ['Steam Wontons, Shrimp', '蒸虾云吞', 38],
      ['Potstickers', '锅贴', 45],
      ['Pow', '包子', 15],
      ['Egg Roll', '蛋卷', 35],
      ['Mozzarella Stick (12pc)', '芝士条 (12条)', 50],
    ],
  },
  {
    en: 'Soups', zh: '汤', labels: SL,
    items: [
      ['Kai See Mein', '鸡丝面', 25, 35],
      ['Wonton Soup', '云吞汤', 25, 35],
      ['Chicken Corn Soup', '鸡肉玉米汤', 25, 35],
      ['Foo Young Kai Nip', '芙蓉鸡粒汤', 25, 35],
      ['Wonton Mein', '云吞面', 25, 35],
      ['Vegetable Soup', '蔬菜汤', 25, 35],
      ['3 in 1 Soup', '三合一汤', 35, 45],
    ],
  },
  {
    en: 'Chow Mein', zh: '炒面', labels: SML,
    items: [
      ['Chow Mein Chicken', '鸡肉炒面', 32, 40, 50],
      ['Chow Mein Beef', '牛肉炒面', 45, 55, 65],
      ['Chow Mein Shrimp', '虾炒面', 45, 55, 65],
      ['Chow Mein Sweet & Sour Chicken', '甜酸鸡炒面', 45, 55, 65],
      ['Chow Mein Fish', '鱼炒面', 45, 55, 65],
      ['Chow Mein Squid', '鱿鱼炒面', 45, 55, 65],
      ['Chow Mein Chicken & Shrimp', '鸡肉虾炒面', 50, 60, 70],
      ['Chow Mein Chicken & Beef', '鸡肉牛肉炒面', 50, 60, 70],
    ],
  },
  {
    en: 'Spring Roll', zh: '春卷',
    items: [
      ['Spring Roll Chicken', '鸡肉春卷', 16],
      ['Spring Roll Vegetable', '蔬菜春卷', 14],
      ['Spring Roll Shrimp', '虾春卷', 20],
      ['Spring Roll Beef', '牛肉春卷', 20],
    ],
  },
  {
    en: 'Singapore Noodles', zh: '星洲米粉', labels: SML,
    items: [
      ['Singapore Noodles Vegetable', '蔬菜星洲米粉', 35, 45, 55],
      ['Singapore Noodles Chicken', '鸡肉星洲米粉', 38, 48, 58],
      ['Singapore Noodles Beef', '牛肉星洲米粉', 50, 60, 70],
      ['Singapore Noodles Shrimp', '虾星洲米粉', 50, 60, 70],
      ['Singapore Noodles House Special', '招牌星洲米粉', 55, 65, 75],
    ],
  },
  {
    en: 'Lo Mein', zh: '捞面', labels: SML,
    items: [
      ['Lo Mein Vegetable', '蔬菜捞面', 35, 45, 55],
      ['Lo Mein Chicken', '鸡肉捞面', 45, 55, 65],
      ['Lo Mein Beef', '牛肉捞面', 48, 58, 68],
      ['Lo Mein Shrimp', '虾捞面', 48, 58, 68],
      ['Lo Mein House Special', '招牌捞面', 55, 65, 75],
    ],
  },
  {
    en: 'Jasmine Rice', zh: '白饭', labels: SML,
    items: [
      ['Jasmine Rice', '白饭', 25, 35, 45],
      ['Jasmine Rice Chicken', '鸡肉白饭', 38, 48, 58],
      ['Jasmine Rice Chunky Vegetable Chicken', '大块蔬菜鸡白饭', 48, 58, 68],
      ['Jasmine Rice Broccoli Chicken', '西兰花鸡白饭', 50, 60, 70],
      ['Jasmine Rice Beef', '牛肉白饭', 50, 60, 70],
      ['Jasmine Rice Shrimp', '虾白饭', 50, 60, 70],
      ['Jasmine Rice Squid', '鱿鱼白饭', 50, 60, 70],
      ['Jasmine Rice House Special', '招牌白饭', 55, 65, 75],
    ],
  },
  {
    en: 'Vegetables', zh: '蔬菜',
    items: [
      ['Vegetable Chow Mein', '蔬菜炒面', 28, 50],
      ['Chow Mein Combination', '炒面拼盘', 25, 35, 45],
      ['Chunky Vegetable', '大块蔬菜', 40, 90],
      ['Chunky Vegetable Combination', '大块蔬菜拼盘', 35, 45, 55],
      ['Tofu', '豆腐', 45, 80],
      ['Tofu Combination', '豆腐拼盘', 45, 55, 65],
      ['Hong Kong Broccoli', '港式西兰花', 55],
      ['Mushroom', '蘑菇', 45],
    ],
  },
  {
    en: 'Fried Rice', zh: '炒饭',
    items: [
      ['Vegetable Fried Rice', '蔬菜炒饭', 20],
      ['Chicken Fried Rice', '鸡肉炒饭', 28],
      ['Shrimp Fried Rice', '虾炒饭', 35],
      ['Beef Fried Rice', '牛肉炒饭', 35],
      ['Egg Fried Rice', '蛋炒饭', 25],
      ['House Special Fried Rice', '招牌炒饭', 40],
    ],
  },
  {
    en: 'Guyanese Style', zh: '圭亚那风味', labels: SML,
    items: [
      ['Guyanese Rice Vegetable', '圭亚那蔬菜炒饭', 22, 32, 42],
      ['Guyanese Rice Chicken', '圭亚那鸡肉炒饭', 35, 45, 55],
      ['Guyanese Rice Beef', '圭亚那牛肉炒饭', 48, 58, 68],
      ['Guyanese Rice Shrimp', '圭亚那虾炒饭', 48, 58, 68],
      ['Guyanese Rice House Special', '圭亚那招牌炒饭', 50, 60, 70],
      ['Guyanese Lo Mein Vegetable', '圭亚那蔬菜捞面', 35, 45, 55],
      ['Guyanese Lo Mein Chicken', '圭亚那鸡肉捞面', 45, 55, 65],
      ['Guyanese Lo Mein Beef', '圭亚那牛肉捞面', 50, 60, 70],
      ['Guyanese Lo Mein Shrimp', '圭亚那虾捞面', 50, 60, 70],
      ['Guyanese Lo Mein House Special', '圭亚那招牌捞面', 55, 65, 75],
    ],
  },
  {
    en: 'Chips', zh: '薯条', labels: SML,
    items: [
      ['Chips', '薯条', 20, 32, 42],
      ['Spicy Chips', '辣薯条', 25],
      ['Chicken and Chips', '鸡肉薯条', 35, 45, 55],
      ['Fish and Chips', '鱼薯条', 40, 50, 60],
      ['Shrimp and Chips', '虾薯条', 45, 55, 65],
      ['Squid and Chips', '鱿鱼薯条', 45, 55, 65],
    ],
  },
  {
    en: 'Beef', zh: '牛肉', labels: PORTIONS,
    items: [
      ['Beef in Oyster Sauce', '蚝油牛肉', 55, 100],
      ['Beef in Tomato Sauce', '茄汁牛肉', 55, 100],
      ['Beef in Pepper Sauce', '辣椒牛肉', 55, 100],
      ['Beef in Garlic Sauce', '蒜蓉牛肉', 55, 100],
      ['Beef Hong Kong Style', '港式牛肉', 60, 110],
    ],
  },
  {
    en: 'Chicken', zh: '鸡肉', labels: PORTIONS,
    items: [
      ['Chinese Style Chicken', '中式鸡', 38, 70, 100],
      ['Sweet & Sour Chicken', '甜酸鸡', 45, 90],
      ['Broccoli Chicken', '西兰花鸡', 45, 90],
      ['Pepper Chicken', '辣椒鸡', 45, 90],
      ['Lemon Chicken', '柠檬鸡', 45, 90],
      ['Pineapple Chicken', '菠萝鸡', 45, 90],
      ['Crispy Strip Chicken', '香脆鸡条', 45, 90],
      ['Pop-Corn Chicken', '鸡米花', 45, 90],
      ['Butter Fried Chicken', '牛油炸鸡', 45, 90],
      ['Spicy Wings', '辣鸡翅', 40],
      ['Hong Kong Chicken', '港式鸡', 45],
      ['Boneless Hong Kong Chicken', '无骨港式鸡', 50],
    ],
  },
  {
    en: 'Fish', zh: '鱼',
    items: [
      ['Fried Fish', '炸鱼', 40],
      ['Fish in Garlic Sauce', '蒜蓉鱼', 48],
      ['Fish in Black Bean Sauce', '豉汁鱼', 48],
      ['Sweet & Sour Fish', '甜酸鱼', 48],
      ['Fish Hong Kong Style', '港式鱼', 55],
    ],
  },
  {
    en: 'Squid', zh: '鱿鱼', labels: PORTIONS,
    items: [
      ['Fried Squid', '炸鱿鱼', 55, 100],
      ['Pepper Squid', '辣椒鱿鱼', 60, 100],
      ['Squid in Black Bean Sauce', '豉汁鱿鱼', 60, 110],
      ['Squid Hong Kong Style', '港式鱿鱼', 60, 110],
    ],
  },
  {
    en: 'Shrimp', zh: '虾', labels: PORTIONS,
    items: [
      ['Shrimp in Tomato Sauce', '茄汁虾', 55, 100],
      ['Shrimp in Oyster Sauce', '蚝油虾', 55, 100],
      ['Shrimp in Black Bean Sauce', '豉汁虾', 55, 100],
      ['Pepper Shrimp', '辣椒虾', 55, 100],
      ['Fried Shrimp', '炸虾', 55, 100],
      ['Hong Kong Shrimp', '港式虾', 60, 110],
      ['Shrimp with Broccoli', '西兰花虾', 60, 110],
    ],
  },
  {
    // The brochure's shorthand is kept as printed because staff already use it.
    en: 'Specials', zh: '特餐',
    items: [
      ['Fried Pork', '炸猪肉', 40],
      ['Chaisue Pork', '叉烧', 55],
      ['HSFR CH (G.T)', '招牌炒饭 + 鸡 (G.T)', 65, 75, 85],
      ['HSFR PSH', '招牌炒饭 + 辣椒虾', 65, 75, 85],
      ['CFR CV CH', '鸡肉炒饭 + 大块蔬菜鸡', 60, 70, 80],
      ['SFR CV CH', '虾炒饭 + 大块蔬菜鸡', 67, 77, 87],
      ['EFR CV PSH', '蛋炒饭 + 大块蔬菜辣椒虾', 67, 77, 87],
      ['CV FPK', '大块蔬菜炸猪肉', 65, 95],
      ['CV PCH', '大块蔬菜辣椒鸡', 60, 100],
    ],
  },
  // Not on the brochure: carried over from the original supabase/seed.sql.
  {
    en: 'Drinks', zh: '饮料', toKitchen: false,
    items: [['Coca-Cola', '可口可乐', 10], ['Bottled Water', '瓶装水', 8]],
  },
  { en: 'Cigarettes', zh: '香烟', toKitchen: false, items: [['Marlboro Red (pack)', '红万宝路 (包)', 45]] },
  {
    en: 'Ice Cream', zh: '冰淇淋', toKitchen: false,
    items: [['Vanilla Scoop', '香草冰淇淋', 12], ['Chocolate Scoop', '巧克力冰淇淋', 12]],
  },
];

const modifiers: [string, string, number][] = [
  ['Hong Kong Style', '港式', 5],
  ['Add Chicken', '加鸡肉', 15],
  ['Add Egg', '加蛋', 7],
  ['Add Shrimp', '加虾', 20],
  ['Add House Special Fried Rice', '加招牌炒饭', 25],
  ['Add Chunky Vegetable', '加大块蔬菜', 15],
  ['Add Pineapple', '加菠萝', 3],
];

const bases: [string, string][] = [
  ['Chow Mein', '炒面'], ['Lo Mein', '捞面'], ['Singapore Noodles', '星洲米粉'], ['Fried Rice', '炒饭'],
  ['Jasmine Rice', '白饭'], ['Guyanese Rice', '圭亚那炒饭'], ['Guyanese Lo Mein', '圭亚那捞面'], ['Chips', '薯条'],
];

const extras: [string, string][] = [
  ['Chicken', '鸡肉'], ['Beef', '牛肉'], ['Shrimp', '虾'], ['Fish', '鱼'], ['Squid', '鱿鱼'],
  ['Fried Pork', '炸猪肉'], ['Chaisue Pork', '叉烧'], ['Sweet & Sour Chicken', '甜酸鸡'],
  ['Pepper Shrimp', '辣椒虾'], ['Tofu', '豆腐'], ['Egg', '蛋'], ['Vegetable', '蔬菜'],
  ['Chunky Vegetable', '大块蔬菜'], ['Broccoli', '西兰花'], ['Mushroom', '蘑菇'], ['House Special', '招牌'],
];

// Brochure dishes that are really combinations. Linking them means the dish
// builder finds the printed price instead of asking for one.
const brochureCombos: Record<string, string[]> = {
  'Jasmine Rice': ['Jasmine Rice'],
  Chips: ['Chips'],
  'Chow Mein Chicken & Shrimp': ['Chow Mein', 'Chicken', 'Shrimp'],
  'Chow Mein Chicken & Beef': ['Chow Mein', 'Chicken', 'Beef'],
  'Vegetable Chow Mein': ['Chow Mein', 'Vegetable'],
  'Jasmine Rice Chunky Vegetable Chicken': ['Jasmine Rice', 'Chunky Vegetable', 'Chicken'],
  'Jasmine Rice Broccoli Chicken': ['Jasmine Rice', 'Broccoli', 'Chicken'],
};
for (const [base] of bases) {
  for (const [extra] of extras) {
    brochureCombos[`${base} ${extra}`] = [base, extra];
    if (base === 'Fried Rice') brochureCombos[`${extra} ${base}`] = [base, extra];
    if (base === 'Chips') brochureCombos[`${extra} and ${base}`] = [base, extra];
  }
}

export function seedMenu(db: DatabaseSync): void {
  const addCategory = db.prepare(
    'INSERT INTO categories (name_en, name_zh, to_kitchen, holds_combos, sort_order) VALUES (?, ?, ?, ?, ?)',
  );
  const addProduct = db.prepare(
    'INSERT INTO products (category_id, name_en, name_zh, combo_key, sort_order) VALUES (?, ?, ?, ?, ?)',
  );
  const addVariant = db.prepare(
    'INSERT INTO variants (product_id, label, price_cents, sort_order) VALUES (?, ?, ?, ?)',
  );
  const addModifier = db.prepare(
    'INSERT INTO modifiers (name_en, name_zh, price_cents, sort_order) VALUES (?, ?, ?, ?)',
  );

  const addComponent = db.prepare(
    'INSERT INTO components (kind, name_en, name_zh, sort_order) VALUES (?, ?, ?, ?)',
  );
  const componentIds = new Map<string, number>();
  [...bases, ...extras].forEach(([en, zh], index) => {
    const kind = index < bases.length ? 'base' : 'extra';
    componentIds.set(en, Number(addComponent.run(kind, en, zh, index).lastInsertRowid));
  });

  menu.forEach((category, categoryIndex) => {
    const categoryId = addCategory.run(
      category.en, category.zh, category.toKitchen === false ? 0 : 1, categoryIndex === 0 ? 1 : 0, categoryIndex,
    ).lastInsertRowid;
    category.items.forEach(([en, zh, ...prices], itemIndex) => {
      const parts = brochureCombos[en];
      const key = parts ? comboKey(parts.map((name) => componentIds.get(name)!)) : null;
      const productId = addProduct.run(categoryId, en, zh, key, itemIndex).lastInsertRowid;
      const labels = category.labels ?? (prices.length === 3 ? SML : SL);
      prices.forEach((price, index) => {
        // A single price needs no size label.
        addVariant.run(productId, prices.length === 1 ? '' : labels[index], price * 100, index);
      });
    });
  });
  modifiers.forEach(([en, zh, price], index) => addModifier.run(en, zh, price * 100, index));
}
