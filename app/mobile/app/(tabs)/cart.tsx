import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useFocusEffect } from 'expo-router';

import { ButtonLink, Card, Centered, listProps, LoginRequired, radius, Row, space, text, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import type { Cart } from '@/lib/types';

export default function CartScreen() {
  const { token } = useAuth();
  // undefined: 読み込み中 / null: 読めなかった
  const [cart, setCart] = useState<Cart | null | undefined>(undefined);

  const load = useCallback(async () => {
    if (!token) { setCart(null); return; }
    try {
      setCart(await api<Cart>('/cart', { auth: token }));
    } catch {
      setCart(null);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // 在庫を超えたときなどは API が断るので、理由を出して取り直す
  async function run(fn: () => Promise<unknown>) {
    try { await fn(); } catch (e) { Alert.alert('変更できませんでした', e instanceof Error ? e.message : undefined); }
    load();
  }
  const update = (id: number, quantity: number) =>
    run(() => api(`/cart/items/${id}`, { method: 'PATCH', body: jsonBody({ quantity }), auth: token }));
  const remove = (id: number) => run(() => api(`/cart/items/${id}`, { method: 'DELETE', auth: token }));

  if (!token) return <LoginRequired message="カートを使うには、ログインしてください。" />;
  if (cart === undefined) return <Centered loading />;

  return (
    <FlatList
      {...listProps}
      data={cart?.items ?? []}
      keyExtractor={(i) => String(i.id)}
      contentContainerStyle={styles.content}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={text.muted}>カートは空です</Text>
          <TextLink href="/">商品を見る →</TextLink>
        </View>
      }
      renderItem={({ item }) => (
        <Card style={{ padding: space.md }}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={text.muted}>{yen(item.unit_price_cents)}{item.is_digital ? ' · デジタルデータ' : ''}</Text>
          <View style={styles.line}>
            {item.is_digital ? (
              <Text style={[text.muted, { flex: 1 }]}>数量 1（データ）</Text>
            ) : (
              <View style={styles.stepper}>
                <StepButton icon="minus" label="1つ減らす" disabled={item.quantity <= 1} onPress={() => update(item.id, item.quantity - 1)} />
                <Text style={styles.qty} accessibilityLabel={`数量 ${item.quantity}`}>{item.quantity}</Text>
                <StepButton icon="plus" label="1つ増やす" onPress={() => update(item.id, item.quantity + 1)} />
              </View>
            )}
            <Text style={styles.lineTotal}>{yen(item.line_total_cents)}</Text>
          </View>
          <Pressable onPress={() => remove(item.id)} hitSlop={8} style={styles.remove} accessibilityRole="button">
            <Text style={styles.removeText}>削除</Text>
          </Pressable>
        </Card>
      )}
      ListFooterComponent={
        cart && cart.items.length > 0 ? (
          <View style={styles.footer}>
            <Row label="小計" value={yen(cart.subtotal_cents)} strong />
            <Text style={[text.muted, { textAlign: 'right' }]}>送料・消費税は次の画面で計算します</Text>
            <ButtonLink href="/checkout" title="注文へ進む" style={{ marginTop: space.lg }} />
          </View>
        ) : undefined
      }
    />
  );
}

function StepButton({ icon, label, onPress, disabled }: { icon: 'minus' | 'plus'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
               style={[styles.step, disabled && { opacity: 0.35 }]}>
      <FontAwesome name={icon} size={12} color={palette.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  empty: { alignItems: 'center', paddingTop: space.xl * 2, gap: space.sm },
  name: { fontSize: 15, fontWeight: '600', color: palette.text, marginBottom: 2 },
  line: { flexDirection: 'row', alignItems: 'center', marginTop: space.md },
  stepper: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  step: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  qty: { minWidth: 28, textAlign: 'center', fontSize: 16, fontWeight: '600', color: palette.text },
  lineTotal: { fontSize: 16, fontWeight: '700', color: palette.text },
  remove: { position: 'absolute', top: space.md, right: space.md },
  removeText: { fontSize: 13, color: palette.danger },
  footer: { marginTop: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
});
