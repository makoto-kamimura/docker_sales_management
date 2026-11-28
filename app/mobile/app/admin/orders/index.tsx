import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { AdminGate, Badge, FilterBar, orderTone, useAdminData } from '@/components/admin';
import { ErrorText, listProps, PressableLink, radius, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import type { OrderCard } from '@/lib/adminTypes';
import { fmtDate, yen } from '@/lib/format';
import { ORDER_FLOW, ORDER_STATUS_LABEL, type OrderStatus } from '@/lib/orderStatus';

const FILTERS: { value: OrderStatus | ''; label: string }[] = [
  { value: '', label: 'すべて' },
  ...[...ORDER_FLOW, 'cancelled' as const].map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] })),
];

// 注文管理 (注文権限)。Web の /admin/orders と同じ一覧を、ステータスで絞り込んで出す
export default function AdminOrdersScreen() {
  return (
    <AdminGate permission="orders">
      <OrdersList />
    </AdminGate>
  );
}

function OrdersList() {
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const { data: orders, error, refresh, refreshing } = useAdminData<OrderCard[]>(`/admin/orders?per=50${status ? `&status=${status}` : ''}`);

  return (
    <FlatList
      {...listProps}
      data={orders ?? []}
      keyExtractor={(o) => String(o.id)}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.accent} />}
      ListHeaderComponent={
        <View style={{ marginBottom: space.sm }}>
          <FilterBar value={status} options={FILTERS} onChange={setStatus} />
          <ErrorText>{error}</ErrorText>
        </View>
      }
      ListEmptyComponent={<Text style={[text.muted, styles.empty]}>{orders ? '該当する注文はありません' : '読み込み中…'}</Text>}
      renderItem={({ item: o }) => (
        <PressableLink href={{ pathname: '/admin/orders/[id]', params: { id: String(o.id) } }}
                       style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
          <View style={styles.head}>
            <Text style={styles.no}>#{o.id}</Text>
            <Badge label={o.status_label} tone={orderTone(o.status)} />
            <Text style={styles.total}>{yen(o.total_cents)}</Text>
          </View>
          <Text style={styles.customer}>{o.user.name}</Text>
          <Text style={text.muted} numberOfLines={1}>{o.items.map((i) => `${i.name}×${i.quantity}`).join('、')}</Text>
          <View style={styles.meta}>
            <Text style={text.muted}>{fmtDate(o.placed_at)}{o.payment_kind !== 'free' ? ` · ${o.payment_kind_label}${o.subscription_id ? '・定期便' : ''}` : ''}</Text>
            <Text style={[text.muted, o.overdue && styles.overdue]}>
              {o.assignee?.name ?? '未割り当て'}{o.due_on ? ` · ${o.overdue ? '納期遅れ' : '納期'} ${o.due_on}` : ''}
            </Text>
          </View>
        </PressableLink>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  empty: { textAlign: 'center', marginTop: space.xl },
  row: { padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: 2 },
  no: { fontSize: 16, fontWeight: '700', color: palette.text },
  total: { marginLeft: 'auto', fontSize: 15, fontWeight: '700', color: palette.text },
  customer: { fontSize: 14, color: palette.text },
  meta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm, marginTop: 4 },
  overdue: { color: palette.danger, fontWeight: '700' },
});
