import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api';
import { useAction } from '../hooks';
import { useText } from '../i18n';
import { formatMoney, parseMoney } from '../money';
import type { BaseChoice, DishComponent, Menu } from '../types';
import { Button, Field, Notice, styles } from './ui';

type Props = {
  menu: Menu;
  onMenu: (menu: Menu) => void;
  choice?: BaseChoice;
  vegetables: DishComponent[];
  onChange: (choice: BaseChoice | undefined, vegetables: DishComponent[]) => void;
};

/** Rice or noodles, and any vegetables. A vegetable's price is asked for once, then remembered. */
export function ChoicePicker({ menu, onMenu, choice, vegetables, onChange }: Props) {
  const { t, name, problem: explain } = useText();
  // The dish builder can hand over a vegetable that has never been priced; ask straight away.
  const [pricing, setPricing] = useState<DishComponent | null>(
    () => vegetables.find((vegetable) => vegetable.addPriceCents === null) ?? null,
  );
  const [price, setPrice] = useState('');
  const { busy, problem, run } = useAction();
  const cents = parseMoney(price);

  const toggle = (vegetable: DishComponent) => {
    setPricing(null);
    if (vegetables.some((other) => other.id === vegetable.id)) {
      onChange(choice, vegetables.filter((other) => other.id !== vegetable.id));
    } else if (vegetable.addPriceCents === null) {
      setPricing(vegetable);
      setPrice('');
    } else {
      onChange(choice, [...vegetables, vegetable]);
    }
  };
  const savePrice = () =>
    run(async () => {
      if (!pricing || cents === null) return;
      onMenu(await api<Menu>('PUT', `/components/${pricing.id}`, { priceCents: cents }));
      const next = [
        ...vegetables.filter((vegetable) => vegetable.id !== pricing.id),
        { ...pricing, addPriceCents: cents },
      ];
      onChange(choice, next);
      setPricing(next.find((vegetable) => vegetable.addPriceCents === null) ?? null);
      setPrice('');
    });

  return (
    <>
      <View style={{ gap: 8 }}>
        <Text style={styles.title}>{t('servedWith')}</Text>
        <View style={styles.row}>
          {(['rice', 'noodles'] as const).map((base) => (
            <Button key={base} grow label={t(base)} selected={choice === base} onPress={() => onChange(base, vegetables)} />
          ))}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={styles.title}>{t('addVegetables')}</Text>
        <View style={styles.wrap}>
          <Button
            label={t('noVegetables')}
            selected={vegetables.length === 0 && !pricing}
            onPress={() => {
              setPricing(null);
              onChange(choice, []);
            }}
          />
          {menu.components.filter((component) => component.kind === 'vegetable').map((vegetable) => {
            const cost = vegetable.addPriceCents;
            const note = cost === null ? t('setPrice') : cost === 0 ? t('included') : `+${formatMoney(cost)}`;
            return (
              <Button
                key={vegetable.id}
                label={`${name(vegetable)} · ${note}`}
                selected={pricing?.id === vegetable.id || vegetables.some((other) => other.id === vegetable.id)}
                onPress={() => toggle(vegetable)}
              />
            );
          })}
        </View>
        {problem && <Notice text={explain(problem)} />}
        {pricing && (
          <View style={{ gap: 8 }}>
            <Text style={styles.text}>{t('vegetablePrice')}</Text>
            <View style={[styles.row, { alignItems: 'flex-end' }]}>
              <Field label={`${name(pricing)} · ${t('price')}`} value={price} onChangeText={setPrice}
                keyboardType="decimal-pad" autoFocus />
              <Button kind="primary" label={t('save')} disabled={busy || cents === null} onPress={savePrice} />
            </View>
          </View>
        )}
      </View>
    </>
  );
}
