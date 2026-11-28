import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Button, Card, Centered, ErrorText, inputStyle, radius, Screen, space, text, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fileSize, yen } from '@/lib/format';
import type { Product } from '@/lib/types';

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  // undefined: 読み込み中 / null: 見つからない
  const [p, setP] = useState<Product | null | undefined>(undefined);
  const [qty, setQty] = useState('1');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    (async () => {
      try { setP(await api<Product>(`/products/${id}`)); } catch { setP(null); }
    })();
  }, [id]);

  async function add() {
    if (!token) { router.push('/login'); return; }
    setMsg(null);
    setAdding(true);
    try {
      await api('/cart/items', { method: 'POST', body: jsonBody({ product_id: Number(id), quantity: p?.is_digital ? 1 : Number(qty) || 1 }), auth: token });
      setMsg({ ok: true, text: 'カートに追加しました' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'カートに追加できませんでした' });
    } finally {
      setAdding(false);
    }
  }

  if (p === undefined) return <Centered loading />;
  if (p === null) return <Centered><Text style={text.muted}>商品が見つかりませんでした。</Text></Centered>;

  const soldOut = !p.in_stock;
  return (
    <Screen>
      <Text style={text.muted}>{p.sku}</Text>
      <Text style={styles.title}>{p.name}</Text>
      <Text style={styles.price}>{yen(p.price_cents)}</Text>
      {p.tags.length > 0 && (
        <View style={styles.tags}>
          {p.tags.map((t) => <Text key={t} style={styles.tag}>{t}</Text>)}
        </View>
      )}
      {p.description ? <Text style={styles.description}>{p.description}</Text> : null}

      {p.is_digital ? (
        <Card tone="subtle" style={{ marginTop: space.lg }}>
          <Text style={styles.digitalTitle}>ダウンロード販売{soldOut ? '（準備中）' : ''}</Text>
          <Text style={styles.digitalRow}>形式: {p.file_format ?? '—'} {fileSize(p.file_size)}</Text>
          <Text style={styles.digitalRow}>ライセンス: {p.license || '—'}</Text>
          <Text style={styles.digitalRow}>お支払いの確認後、注文詳細からダウンロードできます</Text>
        </Card>
      ) : (
        <Text style={[styles.stock, { color: soldOut ? palette.danger : palette.success }]}>
          {soldOut ? '在庫切れ' : `在庫: ${p.stock ?? 'あり'}`}
        </Text>
      )}

      <Card style={{ marginTop: space.xl }}>
        {!p.is_digital && (
          <View style={styles.qtyRow}>
            <Text style={styles.qtyLabel}>数量</Text>
            <TextInput
              value={qty}
              onChangeText={(v) => setQty(v.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              style={[inputStyle, styles.qty]}
              accessibilityLabel="数量"
              maxLength={3}
            />
          </View>
        )}
        <Button title={soldOut ? '在庫切れ' : 'カートに追加'} onPress={add} disabled={soldOut} busy={adding} />
        {msg ? (
          msg.ok ? (
            <View style={styles.added}>
              <Text style={styles.addedText}>{msg.text}</Text>
              <TextLink href="/cart">カートを見る →</TextLink>
            </View>
          ) : (
            <ErrorText>{msg.text}</ErrorText>
          )
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700', lineHeight: 30, color: palette.text, marginTop: 4 },
  price: { fontSize: 24, fontWeight: '700', color: palette.text, marginTop: space.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.md },
  tag: { backgroundColor: palette.subtle, color: palette.textSub, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, fontSize: 12, overflow: 'hidden' },
  description: { marginTop: space.lg, fontSize: 15, lineHeight: 24, color: palette.text },
  stock: { marginTop: space.lg, fontSize: 14, fontWeight: '600' },
  digitalTitle: { fontSize: 15, fontWeight: '700', color: palette.text },
  digitalRow: { marginTop: 4, fontSize: 13, lineHeight: 19, color: palette.textSub },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  qtyLabel: { fontSize: 14, fontWeight: '600', color: palette.textSub },
  qty: { width: 80, textAlign: 'center' },
  added: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md },
  addedText: { fontSize: 14, color: palette.success, fontWeight: '600' },
});
