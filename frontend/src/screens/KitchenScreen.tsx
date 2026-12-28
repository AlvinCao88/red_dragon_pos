import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { api, errorCode } from '../api';
import { Button, Notice, colors, displayFont, styles } from '../components/ui';
import { usePolling } from '../hooks';
import { useText } from '../i18n';
import type { Order, OrderItem } from '../types';

export function KitchenScreen() {
  const { t, name, extraName, otherName, size, problem: explain } = useText();
  const { data, problem: loadProblem, refresh, update } = usePolling<{ active: Order[]; recent: Order[] }>('/kitchen', 3000);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  // Best effort: browsers refuse this on plain-http pages, where the tablet's own setting applies.
  useEffect(() => {
    activateKeepAwakeAsync('kitchen').catch(() => {});
    return () => {
      deactivateKeepAwake('kitchen').catch(() => {});
    };
  }, []);

  // Taps are independent, so a cook can tick several dishes without waiting for the Wi-Fi.
  const mark = async (order: Order, items: OrderItem[], done: boolean) => {
    try {
      const saved = await api<Order>('POST', `/orders/${order.id}/done`, {
        itemIds: items.map((item) => item.id), done,
      });
      setProblem(null);
      update(({ active, recent }) => ({
        active: active.map((other) => (other.id === saved.id ? saved : other)),
        recent,
      }));
    } catch (error) {
      setProblem(errorCode(error));
    }
    await refresh();
  };
  const food = (order: Order) => order.items.filter((item) => item.toKitchen);

  return (
    <ScrollView style={{ backgroundColor: '#22252a' }} contentContainerStyle={{ padding: 12, gap: 16, flexGrow: 1 }}>
      {(problem ?? loadProblem) && <Notice text={explain((problem ?? loadProblem)!)} />}
      {data?.active.length === 0 && <Text style={[styles.empty, { color: '#fff', fontSize: 24 }]}>{t('allCaughtUp')}</Text>}
      <View style={[styles.wrap, { alignItems: 'flex-start' }]}>
        {data?.active.map((order) => {
          const pending = food(order).filter((item) => !item.done);
          if (pending.length === 0) return null;
          const oldest = Math.min(...pending.map((item) => Date.parse(item.sentAt)));
          const minutes = Math.max(0, Math.floor((now - oldest) / 60_000));
          const cancelled = pending.every((item) => item.voided);
          const color = cancelled || minutes >= 20 ? colors.lacquer : minutes >= 10 ? '#9a5b00' : colors.good;
          return (
            <View key={order.id} style={[styles.card, { flexGrow: 1, flexBasis: 320, maxWidth: 480, borderWidth: 0, overflow: 'hidden' }]}>
              <View style={[styles.between, { margin: -12, marginBottom: 0, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: color }]}>
                <Text style={{ fontSize: 38, fontFamily: displayFont, color: '#fff' }}>#{order.orderNumber}</Text>
                <Text style={[styles.title, { fontSize: 26, color: '#fff' }]}>{minutes} {t('minutes')}</Text>
              </View>
              <Text style={styles.text}>
                {[t(order.type === 'takeout' ? 'takeout' : 'dineIn'), order.tableName, order.customerName].filter(Boolean).join(' · ')}
              </Text>
              {food(order).filter((item) => !item.done || !item.voided).map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ checked: item.done }}
                  onPress={() => mark(order, [item], !item.done)}
                  style={{ paddingVertical: 10, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.border, opacity: item.done ? 0.4 : 1 }}
                >
                  <Text style={[{ fontSize: 25, fontFamily: displayFont, color: item.voided ? colors.primary : colors.text },
                    item.voided && { textDecorationLine: 'line-through' }]}>
                    {item.done ? '✓ ' : ''}{item.quantity} × {name(item)}{item.variantLabel ? ` (${size(item.variantLabel)})` : ''}
                  </Text>
                  <Text style={styles.text}>{otherName(item)}</Text>
                  {item.voided && <Text style={[styles.title, { color: colors.primary }]}>{t('voided')}</Text>}
                  {item.modifiers.map((modifier) => (
                    <Text key={modifier.nameEn} style={[styles.title, { color: colors.warning }]}>{extraName(modifier)}</Text>
                  ))}
                  {!!item.notes && <Text style={[styles.title, { color: colors.warning }]}>“{item.notes}”</Text>}
                </Pressable>
              ))}
              <Button kind={cancelled ? 'primary' : 'good'} label={t(cancelled ? 'dismiss' : 'allDone')}
                onPress={() => mark(order, pending, true)} />
            </View>
          );
        })}
      </View>
      {!!data?.recent.length && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.label, { color: '#c9cdd3' }]}>{t('recent')}</Text>
          <View style={styles.wrap}>
            {data.recent.map((order) => (
              <Button key={order.id} label={`#${order.orderNumber} · ${t('bringBack')}`}
                onPress={() => mark(order, food(order).filter((item) => !item.voided), false)} />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}
