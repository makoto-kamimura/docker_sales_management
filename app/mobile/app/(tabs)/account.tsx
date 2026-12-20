import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useFocusEffect } from 'expo-router';

import { Button, Card, listProps, PressableLink, LoginRequired, radius, SectionTitle, space, text, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import { openLegalNotice } from '@/lib/payments';
import type { Order } from '@/lib/types';
import { SsoSection } from '@/components/SsoSection';
import { McpSection } from '@/components/McpSection';
import { AdminMenu } from '@/components/admin';

export default function AccountScreen() {
  const { user, token, logout } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);

  const load = useCallback(async () => {
    if (!token) return;
    try { setOrders(await api<Order[]>('/orders', { auth: token })); } catch { /* ignore */ }
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!user) return <LoginRequired message="注文履歴・サブスク・問い合わせを見るには、ログインしてください。" />;

  return (
    <FlatList
      {...listProps}
      data={orders}
      keyExtractor={(o) => String(o.id)}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View>
          <Card>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.email}>{user.email}</Text>
            <Button title="ログアウト" onPress={logout} variant="secondary" size="sm" style={{ alignSelf: 'flex-start', marginTop: space.md }} />
          </Card>
          <AdminMenu />
          <SsoSection />
          <McpSection />
          <View style={styles.links}>
            <TextLink href="/requests">問い合わせ・依頼の一覧 →</TextLink>
            <TextLink onPress={openLegalNotice}>特定商取引法に基づく表記 →</TextLink>
          </View>
          <SectionTitle>注文履歴</SectionTitle>
        </View>
      }
      ListEmptyComponent={<Text style={text.muted}>まだ注文はありません</Text>}
      renderItem={({ item }) => (
        <PressableLink href={{ pathname: '/orders/[id]', params: { id: String(item.id) } }} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderNo}>注文 #{item.id}</Text>
            <Text style={text.muted}>{item.status_label} · {new Date(item.placed_at).toLocaleString('ja-JP')}</Text>
          </View>
          <Text style={styles.total}>{yen(item.total_cents)}</Text>
          <FontAwesome name="angle-right" size={18} color={palette.placeholder} />
        </PressableLink>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  name: { fontSize: 20, fontWeight: '700', color: palette.text },
  email: { marginTop: 2, fontSize: 13, color: palette.muted },
  links: { marginTop: space.md },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg,
    backgroundColor: palette.surface, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line,
  },
  orderNo: { fontSize: 15, fontWeight: '600', color: palette.text, marginBottom: 2 },
  total: { fontSize: 15, fontWeight: '700', color: palette.text },
});
