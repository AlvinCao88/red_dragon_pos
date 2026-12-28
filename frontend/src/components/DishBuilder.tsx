import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api';
import { useAction } from '../hooks';
import { useText } from '../i18n';
import { formatMoney, parseMoney } from '../money';
import type { BaseChoice, DishComponent, Menu, Product, Variant } from '../types';
import { Button, Field, Notice, Sheet, styles } from './ui';

type Props = {
  menu: Menu;
  onMenu: (menu: Menu) => void;
  onAdd: (dish: Product, variant: Variant, choice: BaseChoice | undefined, vegetables: DishComponent[]) => void;
  onClose: () => void;
};

/** Combines rice/noodles, vegetables and protein. A new combination is priced once, then remembered. */
export function DishBuilder({ menu, onMenu, onAdd, onClose }: Props) {
  const { t, name, size, problem: explain } = useText();
  const [selected, setSelected] = useState<number[]>([]);
  const [pricing, setPricing] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [newKind, setNewKind] = useState<DishComponent['kind'] | null>(null);
  const [newEn, setNewEn] = useState('');
  const [newZh, setNewZh] = useState('');
  const { busy, problem, run } = useAction();

  const chosen = menu.components.filter((component) => selected.includes(component.id));
  const bases = chosen.filter((component) => component.kind === 'base');
  const keyOf = (components: DishComponent[]) => components.map(({ id }) => id).sort((a, b) => a - b).join('+');
  const find = (key: string) =>
    menu.categories.flatMap((category) => category.products).find((product) => product.comboKey === key);
  // Mirrors the server: an exact match wins; otherwise rice or noodles with the same
  // protein is one dish, and vegetables are options on it.
  const exact = find(keyOf(chosen));
  const isChoice = !exact && bases.length === 1 && (bases[0].role === 'rice' || bases[0].role === 'noodles');
  const dish = isChoice
    ? find(`choice:${keyOf(chosen.filter((component) => component.kind === 'protein'))}`)
    : exact;
  const canPrice = chosen.some((component) => component.kind !== 'protein');
  const variantFor = (label: string) => dish?.variants.find((variant) => variant.label === label);
  // "Regular" is not offered beside S/M/L unless this dish already has that price.
  const sized = isChoice || (dish?.variants.some((variant) => variant.label) && !variantFor(''));
  const labels = sized ? ['S', 'M', 'L'] : ['', 'S', 'M', 'L'];

  const toggle = (id: number) => {
    setPricing(null);
    setSelected(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  };

  const add = (label: string, priceCents?: number) =>
    run(async () => {
      const result = await api<{ variantId: number; choice?: BaseChoice; menu: Menu }>('POST', '/combos', {
        componentIds: selected, label, priceCents,
      });
      onMenu(result.menu);
      const saved = result.menu.categories
        .flatMap((category) => category.products)
        .find((product) => product.variants.some((variant) => variant.id === result.variantId));
      const variant = saved?.variants.find((candidate) => candidate.id === result.variantId);
      if (saved && variant) {
        const vegetables = chosen.filter((component) => component.kind === 'vegetable');
        onAdd(saved, variant, result.choice, vegetables);
      }
      onClose();
    });

  const addIngredient = () =>
    run(async () => {
      const next = await api<Menu>('POST', '/components', { kind: newKind, nameEn: newEn.trim() || newZh, nameZh: newZh });
      onMenu(next);
      const added = next.components.find((component) => !menu.components.some((old) => old.id === component.id));
      if (added) setSelected([...selected, added.id]);
      setPricing(null);
      setNewKind(null);
      setNewEn('');
      setNewZh('');
    });

  const group = (kind: DishComponent['kind'], title: string) => (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.wrap}>
        {menu.components.filter((component) => component.kind === kind).map((component) => (
          <Button
            key={component.id}
            label={name(component)}
            selected={selected.includes(component.id)}
            onPress={() => toggle(component.id)}
          />
        ))}
        <Button label={t('newIngredient')} onPress={() => setNewKind(newKind === kind ? null : kind)} />
      </View>
      {newKind === kind && (
        <View style={[styles.wrap, { alignItems: 'flex-end' }]}>
          <Field label={t('ingredientName')} value={newEn} onChangeText={setNewEn} maxLength={60} />
          <Field label={t('chineseName')} value={newZh} onChangeText={setNewZh} maxLength={60} />
          <Button kind="primary" label={t('save')} disabled={busy || !(newEn.trim() || newZh.trim())} onPress={addIngredient} />
        </View>
      )}
    </View>
  );

  const cents = parseMoney(price);
  return (
    <Sheet title={t('buildDish')} onClose={onClose}>
      <Text style={styles.text}>{t('buildHint')}</Text>
      {problem && <Notice text={explain(problem)} />}
      {group('base', t('bases'))}
      {group('vegetable', t('vegetables'))}
      {group('protein', t('proteins'))}
      {canPrice && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{t('size')}</Text>
          {dish && !dish.available ? (
            <Notice text={t('soldOut')} />
          ) : (
            <View style={styles.wrap}>
              {labels.map((label) => {
                const variant = variantFor(label);
                return (
                  <Button
                    key={label}
                    grow
                    disabled={busy}
                    kind={variant ? 'good' : 'plain'}
                    selected={pricing === label}
                    label={`${size(label) || t('regular')}\n${variant ? formatMoney(variant.priceCents) : t('setPrice')}`}
                    onPress={() => {
                      if (variant) return void add(label);
                      setPricing(label);
                      setPrice('');
                    }}
                  />
                );
              })}
            </View>
          )}
          {pricing !== null && (
            <View style={{ gap: 10 }}>
              <Text style={styles.text}>{t('firstPrice')}</Text>
              <View style={[styles.wrap, { alignItems: 'flex-end' }]}>
                <Field label={t('price')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" autoFocus />
                <Button
                  kind="primary"
                  label={t('saveAndAdd')}
                  disabled={busy || !cents}
                  onPress={() => cents && add(pricing, cents)}
                />
              </View>
            </View>
          )}
        </View>
      )}
    </Sheet>
  );
}
