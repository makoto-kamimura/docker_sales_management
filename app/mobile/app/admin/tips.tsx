import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { AdminGate, Badge, FilterBar, TipActions, useAdminData } from '@/components/admin';
import { Card, ErrorText, listProps, PressableLink, radius, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import type { AdminTipList } from '@/lib/adminTypes';
import { fmtDate, yen } from '@/lib/format';

const FILTERS = [
  { value: 'pending', label: '入金待ち' },
  { value: 'paid', label: '入金確認済み' },
  { value: 'cancelled', label: '取り消し' },
  { value: '', label: 'すべて' },
];

// 投げ銭 (注文権限): 0円販売の注文に届いた投げ銭の入金確認・取り消し。Web の /admin/tips と同じ API
export default function AdminTipsScreen() {
  return (
    <AdminGate permission="orders">
      <TipList />
    </AdminGate>
  );
}

function TipList() {
  const [status, setStatus] = useState('pending');
  const { data, error, reload, refresh, refreshing, token } = useAdminData<AdminTipList>(`/admin/tips?per=100${status ? `&status=${status}` : ''}`);

  return (
    <FlatList
      {...listProps}
      data={data?.tips ?? []}
      keyExtractor={(t) => String(t.id)}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.accent} />}
      ListHeaderComponent={
        <View style={{ gap: space.sm, marginBottom: space.sm }}>
          <Text style={text.muted}>振込などの入金を確認したら「入金確認」にしてください。カードの投げ銭は自動で入金確認済みになります。</Text>
          {data && (
            <View style={styles.summary}>
              <Card style={styles.sumCard}>
                <Text style={text.muted}>入金待ち</Text>
                <Text style={styles.sumValue}>{yen(data.summary.pending_cents)}</Text>
                <Text style={text.muted}>{data.summary.pending_count} 件</Text>
              </Card>
              <Card style={styles.sumCard}>
                <Text style={text.muted}>入金確認済み (累計)</Text>
                <Text style={styles.sumValue}>{yen(data.summary.paid_cents)}</Text>
                <Text style={text.muted}>{data.summary.paid_count} 件</Text>
              </Card>
            </View>
          )}
          <FilterBar value={status} options={FILTERS} onChange={setStatus} />
          <ErrorText>{error}</ErrorText>
        </View>
      }
      ListEmptyComponent={<Text style={[text.muted, styles.empty]}>{data ? '該当する投げ銭はありません' : '読み込み中…'}</Text>}
      renderItem={({ item: t }) => (
        <View style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.amount}>{yen(t.amount_cents)}</Text>
            <Badge label={t.status_label} tone={t.status === 'paid' ? 'success' : t.status === 'cancelled' ? 'muted' : 'accent'} />
            <Text style={[text.muted, { marginLeft: 'auto' }]}>{fmtDate(t.created_at)}</Text>
          </View>
          {t.order_id ? (
            <PressableLink href={{ pathname: '/admin/orders/[id]', params: { id: String(t.order_id) } }} hitSlop={6}>
              <Text style={styles.link}>注文 #{t.order_id} ›</Text>
            </PressableLink>
          ) : null}
          <Text style={text.muted}>{t.user.name} · {t.user.email}</Text>
          {t.message ? <Text style={[text.small, { marginTop: 4 }]}>{t.message}</Text> : null}
          {t.payment_kind === 'card' || t.confirmed_by ? (
            <Text style={[text.muted, { marginTop: 4 }]}>
              {t.payment_kind === 'card' ? 'カード (Stripe)' : t.confirmed_by?.name}{t.paid_at ? ` · ${fmtDate(t.paid_at)}` : ''}
            </Text>
          ) : null}
          <View style={{ marginTop: space.md }}>
            <TipActions tip={t} token={token} onDone={reload} />
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  empty: { textAlign: 'center', marginTop: space.xl },
  summary: { flexDirection: 'row', gap: space.sm },
  sumCard: { flex: 1, padding: space.md, gap: 2 },
  sumValue: { fontSize: 18, fontWeight: '700', color: palette.text },
  card: { padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: 4 },
  amount: { fontSize: 16, fontWeight: '700', color: palette.text },
  link: { fontSize: 13, fontWeight: '600', color: palette.accent, paddingVertical: 2 },
});
