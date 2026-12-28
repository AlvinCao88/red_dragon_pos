import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { PaymentSheet } from '../components/PaymentSheet';
import { Badge, Button, ConfirmButton, Notice, Sheet, colors, displayFont, styles } from '../components/ui';
import { useAction, usePolling } from '../hooks';
import { useText } from '../i18n';
import { formatMoney } from '../money';
import type { Order, Summary } from '../types';

export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function OrdersScreen({ onAddItems }: { onAddItems: (order: Order) => void }) {
  const { t, name, extraName, size, problem: explain } = useText();
  const orders = usePolling<Order[]>('/orders', 4000);
  const summary = usePolling<Summary>('/summary', 4000);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [paying, setPaying] = useState<Order | null>(null);
  const { busy, problem, run } = useAction();

  const refresh = () => Promise.all([orders.refresh(), summary.refresh()]);
  const change = (path: string) =>
    run(async () => {
      try {
        await api('POST', path);
      } finally {
        await refresh();
      }
    });

  const selected = orders.data?.find((order) => order.id === selectedId);
  const place = (order: Order) =>
    [t(order.type === 'takeout' ? 'takeout' : 'dineIn'), order.tableName, order.customerName, order.customerPhone]
      .filter(Boolean).join(' · ');
  const badges = (order: Order) => (
    <View style={[styles.row, { gap: 6 }]}>
      {order.status !== 'voided' && (
        <Badge text={t(order.ready ? 'ready' : 'cooking')} tone={order.ready ? 'good' : 'warning'} />
      )}
      <Badge text={t(order.status)} tone={order.status === 'paid' ? 'good' : order.status === 'open' ? 'warning' : 'muted'} />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
      {orders.problem && <Notice text={explain(orders.problem)} />}
      {summary.data && (
        <View style={[styles.card, styles.wrap, { gap: 20 }]}>
          <Text style={styles.title}>{t('today')}: {formatMoney(summary.data.cashCents + summary.data.cardCents)}</Text>
          <Text style={styles.text}>{t('cash')} {formatMoney(summary.data.cashCents)}</Text>
          <Text style={styles.text}>{t('card')} {formatMoney(summary.data.cardCents)}</Text>
          <Text style={styles.text}>{t('paid')}: {summary.data.paidOrders}</Text>
        </View>
      )}
      {orders.data?.length === 0 && <Text style={styles.empty}>{t('noOrders')}</Text>}
      <View style={styles.wrap}>
        {orders.data?.map((order) => (
          <Pressable
            key={order.id}
            accessibilityRole="button"
            onPress={() => setSelectedId(order.id)}
            style={[styles.card, { flexGrow: 1, flexBasis: 300, maxWidth: 460, borderLeftWidth: 6 },
              { borderLeftColor: { open: colors.brass, paid: colors.good, voided: colors.border }[order.status] }, order.status === 'voided' && { opacity: 0.55 }]}
          >
            <View style={styles.between}>
              <Text style={{ fontSize: 30, fontFamily: displayFont }}>#{order.orderNumber}</Text>
              {badges(order)}
            </View>
            <Text style={styles.text}>{place(order)}</Text>
            <View style={styles.between}>
              <Text style={styles.muted}>{order.businessDate} {formatTime(order.createdAt)}</Text>
              <Text style={styles.title}>{formatMoney(order.totalCents)}</Text>
            </View>
          </Pressable>
        ))}
      </View>

      {selected && !paying && (
        <Sheet
          title={`#${selected.orderNumber} · ${formatMoney(selected.totalCents)}`}
          onClose={() => setSelectedId(null)}
          footer={
            selected.status === 'open' && (
              <>
                <ConfirmButton label={t('cancelOrder')} disabled={busy} onPress={() => change(`/orders/${selected.id}/void`)} />
                <Button label={t('addItems')} disabled={busy} onPress={() => onAddItems(selected)} />
                <View style={{ flexGrow: 1, flexBasis: 220 }}>
                  <Button kind="good" label={t('pay')} disabled={busy} onPress={() => setPaying(selected)} />
                </View>
              </>
            )
          }
        >
          {problem && <Notice text={explain(problem)} />}
          {badges(selected)}
          <Text style={styles.text}>{place(selected)}</Text>
          {selected.items.map((item) => (
            <View key={item.id} style={[styles.card, item.voided && { opacity: 0.5 }]}>
              <View style={[styles.between, { alignItems: 'flex-start' }]}>
                <Text style={[styles.text, { flex: 1, fontSize: 18, fontFamily: displayFont }, item.voided && { textDecorationLine: 'line-through' }]}>
                  {item.quantity} × {name(item)}{item.variantLabel ? ` (${size(item.variantLabel)})` : ''}
                </Text>
                <Text style={styles.text}>{formatMoney(item.lineTotalCents)}</Text>
              </View>
              {item.modifiers.map((modifier) => (
                <Text key={modifier.nameEn} style={styles.muted}>{extraName(modifier)}</Text>
              ))}
              {!!item.notes && <Text style={styles.muted}>“{item.notes}”</Text>}
              {selected.status === 'open' && !item.voided && (
                <View style={{ alignSelf: 'flex-end' }}>
                  <ConfirmButton label={t('remove')} disabled={busy}
                    onPress={() => change(`/orders/${selected.id}/items/${item.id}/void`)} />
                </View>
              )}
            </View>
          ))}
          {selected.payment && (
            <Text style={[styles.text, { color: colors.good }]}>
              {t(selected.payment.method)} {formatMoney(selected.payment.tenderedCents)}
              {selected.payment.method === 'cash' ? ` · ${t('change')} ${formatMoney(selected.payment.changeCents)}` : ''}
            </Text>
          )}
        </Sheet>
      )}
      {paying && (
        <PaymentSheet
          order={paying}
          onClose={() => {
            setPaying(null);
            void refresh();
            setSelectedId(null);
          }}
        />
      )}
    </ScrollView>
  );
}
