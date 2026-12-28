import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { api, errorCode } from '../api';
import { CategoryTabs, GroupList } from '../components/CategoryPicker';
import { ChoicePicker } from '../components/ChoicePicker';
import { DishBuilder } from '../components/DishBuilder';
import { DishEditor } from '../components/DishEditor';
import { PaymentSheet } from '../components/PaymentSheet';
import {
  Blocker, Button, ConfirmButton, Field, Notice, Sheet, colors, displayFont, groups, styles,
} from '../components/ui';
import { addToDraft, currentLines, hasContent, lineTotal, newId } from '../draft';
import { useAction, useWide } from '../hooks';
import { useText } from '../i18n';
import { formatMoney } from '../money';
import type { BaseChoice, CartLine, Category, DishComponent, Draft, Menu, Order, Product, Variant } from '../types';

type Props = {
  menu: Menu;
  onMenu: (menu: Menu) => void;
  draft: Draft;
  setDraft: (update: Draft | ((draft: Draft) => Draft)) => void;
  /** Called when the draft has been sent or cleared. */
  onFinish: () => void;
  refreshMenu: () => void;
};
type Choosing = { product: Product; variant: Variant; choice?: BaseChoice; vegetables: DishComponent[] };

const GAP = 10;

export function OrderScreen({ menu, onMenu, draft, setDraft, onFinish, refreshMenu }: Props) {
  const { t, name, lineName, otherName, size, problem: explain } = useText();
  const wide = useWide();
  const [categoryId, setCategoryId] = useState(() => menu.categories[0]?.id);
  const [search, setSearch] = useState('');
  const [gridWidth, setGridWidth] = useState(0);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const [building, setBuilding] = useState(false);
  const [addingDish, setAddingDish] = useState<Category | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [paying, setPaying] = useState<Order | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const { busy, problem, run, clearProblem } = useAction();

  const category = menu.categories.find((candidate) => candidate.id === categoryId);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const dishes = words.length
    ? menu.categories.flatMap((candidate) =>
        candidate.products
          .filter((product) => {
            const haystack = `${product.nameEn} ${product.nameZh}`.toLowerCase();
            return words.every((word) => haystack.includes(word));
          })
          .map((product) => ({ product, group: candidate.group })),
      )
    : (category?.products ?? []).map((product) => ({ product, group: category!.group }));
  const columns = Math.max(1, Math.floor((gridWidth + GAP) / (220 + GAP)));
  const tileWidth = Math.floor((gridWidth - GAP * (columns - 1)) / columns);

  const add = (product: Product, variant: Variant, choice?: BaseChoice, vegetables: DishComponent[] = []) => {
    setSent(null);
    setDraft((current) => addToDraft(current, product, variant, choice, vegetables));
  };
  const pick = (product: Product, variant: Variant) => {
    if (!product.baseChoice) return add(product, variant);
    // Chow mein comes with these dishes on the brochure, so it starts ticked.
    const chowMein = menu.components.filter((component) => component.role === 'chow_mein');
    setChoosing({ product, variant, vegetables: chowMein });
  };
  const changeLine = (key: string, change: Partial<CartLine>) =>
    setDraft((current) => ({
      ...current,
      lines: current.lines
        .map((line) => (line.key === key ? { ...line, ...change } : line))
        .filter((line) => line.quantity > 0),
    }));

  const send = () =>
    run(async () => {
      const { type, tableName, customerName, customerPhone, clientRef, addingTo } = draft;
      const items = draft.lines.map((line) => ({
        variantId: line.variantId,
        choice: line.choice,
        vegetableIds: line.choice && line.vegetables.map((vegetable) => vegetable.id),
        quantity: line.quantity,
        modifierIds: line.modifiers.map((modifier) => modifier.id),
        notes: line.notes,
      }));
      let order: Order;
      try {
        order = addingTo
          ? await api<Order>('POST', `/orders/${addingTo.id}/items`, { clientRef, items })
          : await api<Order>('POST', '/orders', { clientRef, type, tableName, customerName, customerPhone, items });
      } catch (error) {
        // Keep the reference after a dropped connection, so pressing send again cannot duplicate the order.
        if (errorCode(error) === 'already_sent') setDraft((current) => ({ ...current, clientRef: newId() }));
        // Marks the dish that just sold out in the cart.
        if (errorCode(error) === 'item_unavailable') refreshMenu();
        throw error;
      }
      onFinish();
      setShowCart(false);
      setSent(order.orderNumber);
      setPaying(order);
    });

  const lines = currentLines(draft, menu);
  const total = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const editing = lines.find((line) => line.key === editingKey);

  const ticket = (
    <View
      style={[
        { backgroundColor: colors.surface },
        wide ? { width: 380, borderLeftWidth: 1, borderColor: colors.border } : { flex: 1 },
      ]}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={styles.between}>
          <View style={styles.row}>
            {!wide && <Button label={`← ${t('back')}`} onPress={() => setShowCart(false)} />}
            <Text style={{ fontSize: 28, fontFamily: displayFont, color: colors.text }}>
              {draft.addingTo ? `${t('addingTo')} #${draft.addingTo.orderNumber}` : t('ticket')}
            </Text>
          </View>
          {(hasContent(draft) || draft.addingTo) && (
            <ConfirmButton
              label={t(draft.addingTo ? 'stopAdding' : 'clear')}
              disabled={busy}
              onPress={() => {
                clearProblem();
                onFinish();
              }}
            />
          )}
        </View>
        {sent !== null && <Notice good text={`${t('sent')} #${sent}`} />}
        {!draft.addingTo && (
          <>
            <View style={styles.row}>
              {(['takeout', 'dine_in'] as const).map((type) => (
                <Button
                  key={type}
                  grow
                  label={t(type === 'takeout' ? 'takeout' : 'dineIn')}
                  selected={draft.type === type}
                  onPress={() => setDraft({ ...draft, type })}
                />
              ))}
            </View>
            <View style={styles.wrap}>
              {draft.type === 'dine_in' ? (
                <Field label={t('table')} value={draft.tableName} maxLength={30}
                  onChangeText={(tableName) => setDraft({ ...draft, tableName })} />
              ) : (
                <>
                  <Field label={t('customer')} value={draft.customerName} maxLength={80}
                    onChangeText={(customerName) => setDraft({ ...draft, customerName })} />
                  <Field label={t('phone')} value={draft.customerPhone} maxLength={40} keyboardType="phone-pad"
                    onChangeText={(customerPhone) => setDraft({ ...draft, customerPhone })} />
                </>
              )}
            </View>
          </>
        )}
        {lines.length === 0 && <Text style={styles.empty}>{t('emptyCart')}</Text>}
        <View>
          {lines.map((line) => (
            <View
              key={line.key}
              style={{ paddingVertical: 12, gap: 8, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.border }}
            >
              {line.soldOut && (
                <Text style={[styles.title, { color: colors.lacquer }]}>{t('soldOut')}</Text>
              )}
              <Pressable accessibilityRole="button" onPress={() => setEditingKey(line.key)} style={{ gap: 2 }}>
                <View style={[styles.between, { alignItems: 'flex-start' }]}>
                  <Text style={[styles.text, { fontSize: 19, fontFamily: displayFont, flex: 1 }]}>
                    {lineName(line)}{line.label ? ` (${size(line.label)})` : ''}
                  </Text>
                  <Text style={styles.title}>{formatMoney(lineTotal(line))}</Text>
                </View>
                {[...line.vegetables, ...line.modifiers].map((extra) => (
                  <Text key={extra.nameEn} style={styles.muted}>+ {name(extra)}</Text>
                ))}
                {line.choice && line.vegetables.length === 0 && <Text style={styles.muted}>{t('noVegetables')}</Text>}
                {!!line.notes && <Text style={styles.muted}>“{line.notes}”</Text>}
              </Pressable>
              <View style={styles.row}>
                <Button label="−" onPress={() => changeLine(line.key, { quantity: line.quantity - 1 })} />
                <Text style={[styles.title, { minWidth: 28, textAlign: 'center' }]}>{line.quantity}</Text>
                <Button label="+" onPress={() => changeLine(line.key, { quantity: Math.min(999, line.quantity + 1) })} />
                <View style={{ flex: 1 }} />
                <Button label={t('changes')} onPress={() => setEditingKey(line.key)} />
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ padding: 12, gap: 10, borderTopWidth: 1, borderColor: colors.border }}>
        {problem && <Notice text={explain(problem)} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('sendPay')} ${formatMoney(total)}`}
          accessibilityState={{ disabled: busy || !count }}
          disabled={busy || !count}
          onPress={send}
          style={({ pressed }) => [
            styles.between,
            { minHeight: 76, paddingHorizontal: 20, borderRadius: 8, backgroundColor: count ? colors.good : '#8b948f' },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={{ fontSize: 24, fontFamily: displayFont, color: '#fff' }}>{t('sendPay')}</Text>
          <Text style={{ fontSize: 34, fontFamily: displayFont, color: '#fff' }}>{formatMoney(total)}</Text>
        </Pressable>
      </View>
    </View>
  );

  const select = (id: number) => {
    setSearch('');
    setCategoryId(id);
  };
  const picker = { categories: menu.categories, selectedId: categoryId, onSelect: select };

  const browser = (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {wide && <GroupList vertical {...picker} />}
      <View style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
          <View style={styles.row}>
            <TextInput
              accessibilityLabel={t('search')} placeholder={t('search')} placeholderTextColor={colors.muted}
              value={search} onChangeText={setSearch} style={[styles.input, { flex: 1, minWidth: 0 }]}
            />
            <Button label={t('buildDish')} onPress={() => setBuilding(true)} />
          </View>
          {!wide && sent !== null && <Notice good text={`${t('sent')} #${sent}`} />}
          {!wide && <GroupList {...picker} />}
          {words.length === 0 && <CategoryTabs {...picker} />}
          {words.length > 0 && dishes.length === 0 && <Text style={styles.empty}>{t('noResults')}</Text>}
          <View
            onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}
          >
            {gridWidth > 0 && dishes.map(({ product, group }) => (
              <View
                key={product.id}
                style={{
                  width: tileWidth, justifyContent: 'space-between', gap: 10, padding: 12, borderRadius: 8,
                  backgroundColor: colors.surface, borderTopWidth: 5, borderColor: groups[group].color,
                  opacity: product.available ? 1 : 0.55,
                }}
              >
                <View>
                  <Text style={{ fontSize: 20, lineHeight: 24, fontFamily: displayFont, color: colors.text }}>{name(product)}</Text>
                  <Text style={[styles.muted, { fontSize: 15 }]}>{otherName(product)}</Text>
                </View>
                {product.available ? (
                  <View style={[styles.row, { gap: 6 }]}>
                    {product.variants.map((variant) => (
                      <Pressable
                        key={variant.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${name(product)} ${size(variant.label)} ${formatMoney(variant.priceCents)}`}
                        onPress={() => pick(product, variant)}
                        style={({ pressed }) => ({
                          flex: 1, minHeight: 58, borderRadius: 6, alignItems: 'center', justifyContent: 'center',
                          backgroundColor: pressed ? colors.border : groups[group].tint,
                        })}
                      >
                        {(!!variant.label || product.variants.length > 1) && (
                          <Text style={{ fontSize: 15, fontWeight: '700', color: groups[group].color }}>
                            {size(variant.label) || t('regular')}
                          </Text>
                        )}
                        <Text style={{ fontSize: 21, fontFamily: displayFont, color: colors.text }}>{formatMoney(variant.priceCents)}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.title, { color: colors.lacquer }]}>{t('soldOut')}</Text>
                )}
              </View>
            ))}
            {gridWidth > 0 && words.length === 0 && category && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('addDish')}: ${name(category)}`}
                // Mix-and-match sections are filled by the dish builder.
                onPress={() =>
                  category.holdsCombos || category.products.some((product) => product.baseChoice)
                    ? setBuilding(true)
                    : setAddingDish(category)
                }
                style={({ pressed }) => ({
                  width: tileWidth, minHeight: 120, alignItems: 'center', justifyContent: 'center', borderRadius: 8,
                  borderWidth: 2, borderStyle: 'dashed', borderColor: groups[category.group].color,
                  opacity: pressed ? 0.5 : 1,
                })}
              >
                <Text style={{ fontSize: 30, fontFamily: displayFont, color: groups[category.group].color }}>+</Text>
                <Text style={{ fontSize: 18, fontFamily: displayFont, color: groups[category.group].color }}>{t('addDish')}</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
        {!wide && (
          <View style={{ padding: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border }}>
            <Button kind="primary" label={`${t('viewCart')} (${count}) · ${formatMoney(total)}`} onPress={() => setShowCart(true)} />
          </View>
        )}
      </View>
    </View>
  );

  const choosingPrice =
    choosing &&
    choosing.vegetables.reduce((sum, vegetable) => sum + (vegetable.addPriceCents ?? 0), choosing.variant.priceCents);

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {(wide || !showCart) && browser}
      {(wide || showCart) && ticket}
      {building && (
        <DishBuilder
          menu={menu}
          onMenu={onMenu}
          onAdd={(product, variant, choice, vegetables) =>
            choice
              ? setChoosing({ product, variant, choice, vegetables })
              : add(product, variant)
          }
          onClose={() => setBuilding(false)}
        />
      )}
      {addingDish && (
        <DishEditor editing={{ category: addingDish }} onMenu={onMenu} onClose={() => setAddingDish(null)} />
      )}
      {choosing && (
        <Sheet
          title={`${name(choosing.product)} ${size(choosing.variant.label)}`}
          onClose={() => setChoosing(null)}
          footer={
            <Button
              grow
              kind="primary"
              label={`${t('addToOrder')} · ${formatMoney(choosingPrice ?? 0)}`}
              // A vegetable ticked in the builder may not have a price yet.
              disabled={!choosing.choice || choosing.vegetables.some((vegetable) => vegetable.addPriceCents === null)}
              onPress={() => {
                add(choosing.product, choosing.variant, choosing.choice, choosing.vegetables);
                setChoosing(null);
              }}
            />
          }
        >
          <ChoicePicker
            menu={menu}
            onMenu={onMenu}
            choice={choosing.choice}
            vegetables={choosing.vegetables}
            onChange={(choice, vegetables) => setChoosing({ ...choosing, choice, vegetables })}
          />
        </Sheet>
      )}
      {editing && (
        <Sheet
          title={lineName(editing)}
          onClose={() => setEditingKey(null)}
          footer={
            <>
              <Button kind="danger" label={t('remove')} onPress={() => changeLine(editing.key, { quantity: 0 })} />
              <Button grow kind="primary" label={`${t('done')} · ${formatMoney(lineTotal(editing))}`} onPress={() => setEditingKey(null)} />
            </>
          }
        >
          {editing.choice && (
            <ChoicePicker
              menu={menu}
              onMenu={onMenu}
              choice={editing.choice}
              vegetables={editing.vegetables}
              onChange={(choice, vegetables) => changeLine(editing.key, { choice, vegetables })}
            />
          )}
          <Text style={styles.title}>{t('addOns')}</Text>
          <View style={styles.wrap}>
            {menu.modifiers.map((modifier) => {
              const on = editing.modifiers.some((other) => other.id === modifier.id);
              return (
                <Button
                  key={modifier.id}
                  selected={on}
                  label={`${name(modifier)} +${formatMoney(modifier.priceCents)}`}
                  onPress={() =>
                    changeLine(editing.key, {
                      modifiers: on
                        ? editing.modifiers.filter((other) => other.id !== modifier.id)
                        : [...editing.modifiers, modifier],
                    })
                  }
                />
              );
            })}
          </View>
          <View style={styles.row}>
            <Field label={t('notes')} value={editing.notes} maxLength={300}
              onChangeText={(notes) => changeLine(editing.key, { notes })} />
          </View>
        </Sheet>
      )}
      {paying && <PaymentSheet order={paying} onClose={() => setPaying(null)} />}
      {busy && <Blocker text={t('sending')} />}
    </View>
  );
}
