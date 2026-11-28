import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ButtonLink, listProps, PressableLink, radius, SectionTitle, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api } from '@/lib/api';
import { yen } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useStorefront } from '@/lib/storefront';

export default function HomeScreen() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const storefront = useStorefront();
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setProducts(await api<Product[]>('/products'));
    } catch {
      setProducts([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const categories = storefront?.categories.filter((c) => !c.service).map((c) => c.name).join(' · ');

  return (
    <FlatList
      {...listProps}
      data={products ?? []}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={palette.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={
        <View>
          <View style={styles.brandRow}>
            <Image source={require('@/assets/images/logo.png')} style={styles.brandLogo} />
            <View style={{ flex: 1 }}>
              <Text style={styles.brand}>CraftFlow</Text>
              <Text style={styles.tagline}>つくる人のネットショップ</Text>
            </View>
          </View>
          {categories ? <Text style={styles.categories}>{categories}</Text> : null}
          <View style={styles.actions}>
            {storefront?.custom_orders ? (
              <ButtonLink href={{ pathname: '/service-request', params: { kind: 'custom' } }} title="オーダーメイド" size="sm" />
            ) : null}
            <ButtonLink href={{ pathname: '/service-request', params: { kind: 'inquiry' } }} title="問い合わせ" size="sm" variant="secondary" />
            <ButtonLink href="/requests" title="問い合わせ一覧" size="sm" variant="secondary" />
          </View>
          <SectionTitle>新着商品</SectionTitle>
        </View>
      }
      renderItem={({ item }) => (
        <PressableLink href={{ pathname: '/products/[id]', params: { id: String(item.id) } }} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            <Text style={text.muted}>{item.sku}</Text>
            {(item.is_subscribable || item.is_digital) && (
              <View style={styles.tags}>
                {item.is_subscribable && <Text style={styles.tag}>サブスク対応</Text>}
                {item.is_digital && <Text style={styles.tag}>デジタルデータ</Text>}
              </View>
            )}
          </View>
          <Text style={styles.price}>{yen(item.price_cents)}</Text>
        </PressableLink>
      )}
      ListEmptyComponent={<Text style={text.muted}>{products ? 'ただいま出品の準備中です。' : '読み込み中…'}</Text>}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  brandLogo: { width: 44, height: 44, borderRadius: 10 },
  brand: { fontSize: 24, fontWeight: '700', letterSpacing: 0.5, color: palette.text },
  tagline: { marginTop: 2, fontSize: 12, letterSpacing: 1, color: palette.muted },
  categories: { marginTop: space.md, fontSize: 12, lineHeight: 18, color: palette.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg,
    borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', color: palette.text },
  price: { fontSize: 17, fontWeight: '700', color: palette.text },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  tag: { fontSize: 11, fontWeight: '600', color: palette.accent, backgroundColor: palette.accentSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
});
