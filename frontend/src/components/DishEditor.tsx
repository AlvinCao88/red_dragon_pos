import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api';
import { useAction } from '../hooks';
import { useText } from '../i18n';
import { parseMoney } from '../money';
import type { Category, Menu, Named, Product } from '../types';
import { Button, ConfirmButton, Field, Notice, Sheet, colors, styles } from './ui';

/** An add-on or vegetable, which has a price but no sizes. */
export type Extra = Named & { id: number; priceCents: number | null; path: string };
export type Editing = { product: Product } | { category: Category } | { extra: Extra };
const asPrice = (cents: number) => String(cents / 100);

/** Edits a dish or add-on, or adds a dish to a category. */
export function DishEditor({ editing, onMenu, onClose }: { editing: Editing; onMenu: (menu: Menu) => void; onClose: () => void }) {
  const { t, name, size, problem: explain } = useText();
  const { busy, problem, run } = useAction();
  const product = 'product' in editing ? editing.product : null;
  const extra = 'extra' in editing ? editing.extra : null;
  const [nameEn, setNameEn] = useState(product?.nameEn ?? '');
  const [nameZh, setNameZh] = useState(product?.nameZh ?? '');
  // A new dish is offered every size; blank ones are not saved.
  const [prices, setPrices] = useState(() =>
    product
      ? product.variants.map(({ id, label, priceCents }) => ({ id, label, text: asPrice(priceCents) }))
      : extra
        ? [{ id: extra.id, label: '', text: extra.priceCents === null ? '' : asPrice(extra.priceCents) }]
        : ['', 'S', 'M', 'L'].map((label) => ({ id: 0, label, text: '' })),
  );

  const filled = 'category' in editing ? prices.filter((price) => price.text.trim()) : prices;
  const parsed = filled.map(({ id, label, text }) => ({ id, label, priceCents: parseMoney(text) }));
  const valid = parsed.length > 0 && parsed.every((price) => price.priceCents !== null) && (extra || nameEn.trim() || nameZh.trim());

  const finish = (request: () => Promise<Menu>) =>
    run(async () => {
      onMenu(await request());
      onClose();
    });
  const save = () =>
    finish(() => {
      if (extra) return api('PUT', extra.path, { priceCents: parsed[0].priceCents });
      const body = { nameEn: nameEn.trim() || nameZh, nameZh, variants: parsed };
      if (product) return api('PUT', `/products/${product.id}`, body);
      return api('POST', '/products', { ...body, categoryId: 'category' in editing ? editing.category.id : 0 });
    });

  return (
    <Sheet
      title={product ? name(product) : extra ? name(extra) : t('addDish')}
      onClose={onClose}
      footer={
        <>
          {product && (
            <ConfirmButton label={t('removeDish')} disabled={busy}
              onPress={() => finish(() => api('DELETE', `/products/${product.id}`))} />
          )}
          <Button grow kind="primary" label={t('save')} disabled={busy || !valid} onPress={save} />
        </>
      }
    >
      {problem && <Notice text={explain(problem)} />}
      {!extra && (
        <View style={styles.wrap}>
          <Field label={t('ingredientName')} value={nameEn} onChangeText={setNameEn} maxLength={1000} />
          <Field label={t('chineseName')} value={nameZh} onChangeText={setNameZh} maxLength={1000} />
        </View>
      )}
      <Text style={[styles.label, { color: colors.text }]}>{t('price')}</Text>
      <View style={styles.wrap}>
        {prices.map((price, index) => (
          <Field
            key={price.label}
            label={size(price.label) || t('regular')}
            value={price.text}
            keyboardType="decimal-pad"
            onChangeText={(text) => setPrices(prices.map((other, i) => (i === index ? { ...other, text } : other)))}
          />
        ))}
      </View>
    </Sheet>
  );
}
