export const formatMoney = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** Accepts "55", "55.50" or "$55"; returns null for anything else. */
export function parseMoney(text: string): number | null {
  const amount = text.trim().replace(/^\$/, '');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(amount)) return null;
  return Math.round(Number(amount) * 100);
}
