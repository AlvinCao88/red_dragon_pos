import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { CategoryPicker } from '../components/CategoryPicker';
import { DishEditor, type Editing } from '../components/DishEditor';
import { Button, Notice, styles } from '../components/ui';
import { useAction } from '../hooks';
import { useText } from '../i18n';
import { formatMoney } from '../money';
import type { Menu } from '../types';

export function MenuScreen({ menu, onMenu }: { menu: Menu; onMenu: (menu: Menu) => void }) {
  const { t, name, otherName, size, problem: explain } = useText();
  const [categoryId, setCategoryId] = useState(menu.categories[0]?.id);
  const [editing, setEditing] = useState<Editing | null>(null);
  const { busy, problem, run } = useAction();
  const category = menu.categories.find((candidate) => candidate.id === categoryId);

  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 16 }}>
      {problem && <Notice text={explain(problem)} />}
      <CategoryPicker categories={menu.categories} selectedId={categoryId} onSelect={setCategoryId} />
      {category && (
        <View style={{ gap: 8 }}>
          <View style={styles.between}>
            <Text style={styles.title}>{name(category)}</Text>
            <Button kind="primary" label={`+ ${t('addDish')}`} onPress={() => setEditing({ category })} />
          </View>
          {category.products.map((product) => (
            <View key={product.id} style={[styles.card, styles.wrap, { alignItems: 'center' }]}>
              <View style={{ flexGrow: 1, flexBasis: 220 }}>
                <Text style={styles.title}>{name(product)}</Text>
                <Text style={styles.muted}>{otherName(product)}</Text>
                <Text style={styles.text}>
                  {product.variants.map((variant) => `${size(variant.label) || (product.variants.length > 1 ? t('regular') : '')} ${formatMoney(variant.priceCents)}`.trim()).join('   ')}
                </Text>
              </View>
              <Button
                label={t(product.available ? 'available' : 'soldOut')}
                selected={!product.available}
                disabled={busy}
                onPress={() => run(async () =>
                  onMenu(await api<Menu>('PUT', `/products/${product.id}/availability`, { available: !product.available })))}
              />
              <Button label={t('changes')} onPress={() => setEditing({ product })} />
            </View>
          ))}
        </View>
      )}
      <View style={{ gap: 8 }}>
        <Text style={styles.title}>{t('addOns')}</Text>
        <View style={styles.wrap}>
          {menu.modifiers.map((modifier) => (
            <Button key={modifier.id} label={`${name(modifier)} +${formatMoney(modifier.priceCents)}`}
              onPress={() => setEditing({ extra: { ...modifier, path: `/modifiers/${modifier.id}` } })} />
          ))}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={styles.title}>{t('vegetableAddOns')}</Text>
        <View style={styles.wrap}>
          {menu.components.filter((component) => component.kind === 'vegetable').map((vegetable) => (
            <Button key={vegetable.id}
              label={`${name(vegetable)} ${vegetable.addPriceCents === null ? t('setPrice') : `+${formatMoney(vegetable.addPriceCents)}`}`}
              onPress={() => setEditing({
                extra: { ...vegetable, priceCents: vegetable.addPriceCents, path: `/components/${vegetable.id}` },
              })} />
          ))}
        </View>
      </View>
      {editing && <DishEditor editing={editing} onMenu={onMenu} onClose={() => setEditing(null)} />}
    </ScrollView>
  );
}
