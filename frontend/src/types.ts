export type Named = { nameEn: string; nameZh: string };
export type Variant = { id: number; label: string; priceCents: number };
export type Product = Named & { id: number; available: boolean; comboKey: string | null; baseChoice: boolean; variants: Variant[] };
export type Group = 'starters' | 'rice_noodles' | 'meat_seafood' | 'vegetables' | 'specials' | 'drinks';
export type Category = Named & { id: number; group: Group; holdsCombos: boolean; products: Product[] };
export type Modifier = Named & { id: number; priceCents: number };
export type DishComponent = Named & {
  id: number;
  kind: 'base' | 'vegetable' | 'protein';
  role: 'rice' | 'noodles' | 'chow_mein' | null;
  /** Cost when added to a rice/noodles dish; null until someone sets it. */
  addPriceCents: number | null;
};
export type BaseChoice = 'rice' | 'noodles';
export type Menu = { categories: Category[]; modifiers: Modifier[]; components: DishComponent[] };

export type OrderType = 'takeout' | 'dine_in';
export type OrderItem = Named & {
  id: number;
  variantLabel: string;
  quantity: number;
  lineTotalCents: number;
  modifiers: (Named & { priceCents: number })[];
  notes: string;
  toKitchen: boolean;
  sentAt: string;
  done: boolean;
  voided: boolean;
};
export type Order = {
  id: number;
  businessDate: string;
  orderNumber: number;
  type: OrderType;
  tableName: string;
  customerName: string;
  customerPhone: string;
  status: 'open' | 'paid' | 'voided';
  createdAt: string;
  ready: boolean;
  totalCents: number;
  items: OrderItem[];
  payment: { method: 'cash' | 'card'; totalCents: number; tenderedCents: number; changeCents: number } | null;
};
export type Summary = { paidOrders: number; cashCents: number; cardCents: number };

export type CartLine = {
  key: string;
  variantId: number;
  /** Set only on rice/noodles dishes. */
  choice?: BaseChoice;
  vegetables: DishComponent[];
  nameEn: string;
  nameZh: string;
  label: string;
  basePriceCents: number;
  quantity: number;
  modifiers: Modifier[];
  notes: string;
};
/** The order being typed in at this device. `addingTo` is set when extending an existing order. */
export type Draft = {
  type: OrderType;
  tableName: string;
  customerName: string;
  customerPhone: string;
  lines: CartLine[];
  addingTo: Order | null;
  clientRef: string;
};
