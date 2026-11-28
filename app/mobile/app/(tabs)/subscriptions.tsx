import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Button, Card, Centered, ErrorText, listProps, LoginRequired, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import { openStripe } from '@/lib/payments';
import type { Subscription } from '@/lib/types';

// 定期便。カード (Stripe) で、お届けの間隔ごとに自動で決済する。支払いカードの変更は Stripe の画面で行う
export default function SubscriptionsScreen() {
  const { token } = useAuth();
  const [subs, setSubs] = useState<Subscription[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) { setSubs(null); return; }
    try {
      setSubs(await api<Subscription[]>('/subscriptions', { auth: token }));
    } catch {
      setSubs([]);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function run(fn: () => Promise<unknown>) {
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'エラー');
    }
    load();
  }
  const patch = (id: number, action_type: string) =>
    run(() => api(`/subscriptions/${id}`, { method: 'PATCH', body: JSON.stringify({ action_type }), auth: token }));
  const skip = (id: number) => run(() => api(`/subscriptions/${id}/skip`, { method: 'POST', auth: token }));
  const cancel = (id: number) => run(() => api(`/subscriptions/${id}`, { method: 'DELETE', auth: token }));
  // 解約は取り消せないので、押し間違いでないか確かめる
  const confirmCancel = (id: number, incomplete: boolean) =>
    Alert.alert(incomplete ? '申し込みを取り消しますか？' : 'このサブスクを解約しますか？', undefined, [
      { text: 'やめる', style: 'cancel' },
      { text: incomplete ? '取り消す' : '解約する', style: 'destructive', onPress: () => cancel(id) },
    ]);
  const openPortal = () => run(() => openStripe('/subscriptions/portal_session', token));

  if (!token) return <LoginRequired message="サブスクを見るには、ログインしてください。" />;
  if (subs === null) return <Centered loading />;

  const hasCardSubscription = subs.some((s) => s.card && s.status !== 'cancelled' && s.status !== 'incomplete');

  return (
    <FlatList
      {...listProps}
      data={subs}
      keyExtractor={(s) => String(s.id)}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        hasCardSubscription || err ? (
          <View style={{ marginBottom: space.sm }}>
            {hasCardSubscription && <Button title="支払いカードの変更" onPress={openPortal} variant="secondary" size="sm" style={{ alignSelf: 'flex-start' }} />}
            <ErrorText>{err}</ErrorText>
          </View>
        ) : undefined
      }
      ListEmptyComponent={<Text style={[text.muted, { textAlign: 'center', marginTop: space.xl }]}>購読中のサブスクはありません</Text>}
      renderItem={({ item }) => {
        const open = item.status !== 'cancelled' && item.status !== 'incomplete';
        return (
          <Card>
            <View style={styles.head}>
              <Text style={styles.name}>{item.product.name} × {item.quantity}</Text>
              <Text style={[styles.status, !open && { color: palette.muted }]}>{item.status_label}</Text>
            </View>
            <Text style={text.muted}>{item.plan.name}{open ? ` · 次回 ${item.next_delivery_on}` : ''}</Text>
            <Text style={styles.price}>{yen(item.charge_cents)} <Text style={text.muted}>/ 回 (税・送料込み)</Text></Text>
            {item.status === 'past_due' && (
              <ErrorText>カードの決済ができませんでした。「支払いカードの変更」からカードを更新してください。</ErrorText>
            )}
            <View style={styles.actions}>
              {item.status === 'active' && <Button title="一時停止" onPress={() => patch(item.id, 'pause')} variant="secondary" size="sm" />}
              {item.status === 'paused' && <Button title="再開" onPress={() => patch(item.id, 'resume')} size="sm" />}
              {open && <Button title="次回スキップ" onPress={() => skip(item.id)} variant="secondary" size="sm" />}
              {item.status !== 'cancelled' && (
                <Button
                  title={item.status === 'incomplete' ? '申し込みを取り消す' : '解約'}
                  onPress={() => confirmCancel(item.id, item.status === 'incomplete')}
                  variant="danger"
                  size="sm"
                />
              )}
            </View>
          </Card>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginBottom: 2 },
  name: { flex: 1, fontSize: 15, fontWeight: '600', color: palette.text },
  status: { fontSize: 12, fontWeight: '700', color: palette.accent },
  price: { marginTop: space.sm, fontSize: 17, fontWeight: '700', color: palette.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
});
