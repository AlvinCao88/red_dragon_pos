/** Title of a dish that is served with either rice or noodles. */
export const CHOICE_TITLE = { en: 'Rice/Noodles', zh: '饭/面' };

/** The price is the same for either. */
export const BASE_CHOICES = ['rice', 'noodles'] as const;
export type BaseChoice = (typeof BASE_CHOICES)[number];

export const baseChoiceNames: Record<BaseChoice, { en: string; zh: string }> = {
  rice: { en: 'Rice', zh: '炒饭' },
  noodles: { en: 'Noodles', zh: '炒面' },
};

/** "Rice/Noodles Beef" ordered with noodles becomes "Noodles Beef". */
export function orderedName(name: string, choice: BaseChoice, language: 'en' | 'zh'): string {
  const base = baseChoiceNames[choice][language];
  const title = CHOICE_TITLE[language];
  return name.startsWith(title) ? name.replace(title, base) : `${base} ${name}`;
}
