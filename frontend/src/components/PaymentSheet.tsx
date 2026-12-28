import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api';
import { useAction, usePolling } from '../hooks';
import { useText } from '../i18n';
import { formatMoney, parseMoney } from '../money';
import type { Order } from '../types';
import { Button, Field, Notice, Sheet, colors, displayFont, styles } from './ui';

/** Follows the live order, so changes made on another device show here too. */
export function PaymentSheet({ order: opened, onClose }: { order: Order; onClose: () => void }) {
  const { t, problem: explain } = useText();
  const [method, setMethod] = useState<'cash' | 'card'>('cash');
  const [cash, setCash] = useState('');
  const [result, setResult] = useState<Order | null>(null);
  const { data, refresh } = usePolling<Order>(`/orders/${opened.id}`, 3000);
  const { busy, problem, run } = useAction();

  const order = result ?? data ?? opened;
  const total = order.totalCents;
  const tendered = parseMoney(cash);
  const quick = [2000, 5000, 10000, 20000].map((note) => Math.ceil(total / note) * note);
  const suggestions = [...new Set(quick)].filter((amount) => amount > total).sort((a, b) => a - b);

  const pay = () =>
    run(async () => {
      try {
        setResult(
          await api<Order>('POST', `/orders/${order.id}/pay`, {
            method, expectedTotalCents: total, tenderedCents: method === 'cash' ? tendered : undefined,
          }),
        );
      } catch (error) {
        // Shows the new total, or the finished payment if only its reply was lost.
        await refresh();
        throw error;
      }
    });

  if (order.payment) {
    return (
      <Sheet
        title={`#${order.orderNumber} · ${t('paid')}`}
        onClose={onClose}
        footer={<Button grow kind="good" label={t('done')} onPress={onClose} />}
      >
        {order.payment.method === 'cash' && (
          <View style={{ alignItems: 'center', padding: 20 }}>
            <Text style={styles.title}>{t('change')}</Text>
            <Text style={{ fontSize: 72, fontFamily: displayFont, color: colors.good }}>
              {formatMoney(order.payment.changeCents)}
            </Text>
          </View>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet
      title={`#${order.orderNumber} · ${t('pay')}`}
      onClose={onClose}
      footer={
        <Button
          grow
          kind="good"
          label={`${t('pay')} ${formatMoney(total)}`}
          disabled={busy || order.status !== 'open' || (method === 'cash' && (tendered === null || tendered < total))}
          onPress={pay}
        />
      }
    >
      <Text style={{ fontSize: 60, fontFamily: displayFont, textAlign: 'center' }}>{formatMoney(total)}</Text>
      {order.status === 'voided' ? (
        <Notice text={explain('order_closed')} />
      ) : (
        problem && <Notice text={explain(problem)} />
      )}
      <View style={styles.row}>
        <Button grow label={t('cash')} selected={method === 'cash'} onPress={() => setMethod('cash')} />
        <Button grow label={t('card')} selected={method === 'card'} onPress={() => setMethod('card')} />
      </View>
      {method === 'cash' && (
        <>
          <View style={styles.wrap}>
            <Button grow label={t('exact')} onPress={() => setCash(String(total / 100))} />
            {suggestions.map((amount) => (
              <Button key={amount} grow label={formatMoney(amount)} onPress={() => setCash(String(amount / 100))} />
            ))}
          </View>
          <View style={styles.row}>
            <Field label={t('received')} value={cash} onChangeText={setCash} keyboardType="decimal-pad" />
          </View>
          {tendered !== null && (
            <Text style={[styles.title, tendered < total && { color: colors.warning }]}>
              {`${t(tendered < total ? 'short' : 'change')}: ${formatMoney(Math.abs(tendered - total))}`}
            </Text>
          )}
        </>
      )}
    </Sheet>
  );
}
