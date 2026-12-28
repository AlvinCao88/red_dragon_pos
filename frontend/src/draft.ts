import type { BaseChoice, CartLine, DishComponent, Draft, Menu, Named, Order, Variant } from './types';

// crypto.randomUUID is unavailable in browsers over plain http on a local network.
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const emptyDraft = (addingTo: Order | null = null): Draft => ({
  type: addingTo?.type ?? 'takeout',
  tableName: addingTo?.tableName ?? '',
  customerName: addingTo?.customerName ?? '',
  customerPhone: addingTo?.customerPhone ?? '',
  lines: [],
  addingTo,
  clientRef: newId(),
});

const unitPrice = (line: Pick<CartLine, 'basePriceCents' | 'modifiers' | 'vegetables'>) =>
  line.basePriceCents +
  line.modifiers.reduce((sum, modifier) => sum + modifier.priceCents, 0) +
  line.vegetables.reduce((sum, vegetable) => sum + (vegetable.addPriceCents ?? 0), 0);

export const lineTotal = (line: CartLine) =>
  line.quantity * unitPrice(line);

/** Whether anything would be lost by discarding this draft. */
export const hasContent = (draft: Draft) =>
  draft.lines.length > 0 ||
  (!draft.addingTo && !!(draft.tableName || draft.customerName || draft.customerPhone));

/** Brings lines up to date with prices and sold-out dishes changed on another device. */
export function currentLines(draft: Draft, menu: Menu): (CartLine & { soldOut: boolean })[] {
  const dishes = menu.categories.flatMap((category) => category.products);
  return draft.lines.map((line) => {
    const dish = dishes.find((product) => product.variants.some((variant) => variant.id === line.variantId));
    const variant = dish?.variants.find((candidate) => candidate.id === line.variantId);
    return {
      ...line,
      basePriceCents: variant?.priceCents ?? line.basePriceCents,
      modifiers: line.modifiers.map((old) => menu.modifiers.find((modifier) => modifier.id === old.id) ?? old),
      vegetables: line.vegetables.map((old) => menu.components.find((other) => other.id === old.id) ?? old),
      soldOut: !dish?.available,
    };
  });
}

export function addToDraft(
  draft: Draft, dish: Named, variant: Variant, choice?: BaseChoice, vegetables: DishComponent[] = [],
): Draft {
  const sameVegetables = (line: CartLine) =>
    line.vegetables.map(({ id }) => id).sort().join() === vegetables.map(({ id }) => id).sort().join();
  const plain = draft.lines.find(
    (line) => line.variantId === variant.id && line.choice === choice && sameVegetables(line) && !line.modifiers.length && !line.notes,
  );
  if (plain) {
    return {
      ...draft,
      lines: draft.lines.map((line) => (line === plain ? { ...line, quantity: line.quantity + 1 } : line)),
    };
  }
  const line: CartLine = {
    key: newId(),
    variantId: variant.id,
    choice,
    vegetables,
    nameEn: dish.nameEn,
    nameZh: dish.nameZh,
    label: variant.label,
    basePriceCents: variant.priceCents,
    quantity: 1,
    modifiers: [],
    notes: '',
  };
  return { ...draft, lines: [...draft.lines, line] };
}
