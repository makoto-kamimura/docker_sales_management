import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';

import { Button, Card, Chip, ErrorText, Field, Screen, space, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useConciergeSettings } from '@/lib/concierge';
import { yen } from '@/lib/format';
import type { Order, Product, RequestKind } from '@/lib/types';

// 問い合わせ (inquiry) / オーダーメイド制作依頼 (custom)
export default function ServiceRequestScreen() {
  const params = useLocalSearchParams<{ kind?: string; order_id?: string; product_id?: string }>();
  const kind: RequestKind = params.kind === 'custom' ? 'custom' : 'inquiry';
  const { token } = useAuth();
  const concierge = useConciergeSettings();

  const [menu, setMenu] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [productId, setProductId] = useState<number | null>(params.product_id ? Number(params.product_id) : null);
  const [orderId, setOrderId] = useState<number | null>(params.order_id ? Number(params.order_id) : null);
  const [subject, setSubject] = useState('');
  const [preferredAt, setPreferredAt] = useState('');
  const [budget, setBudget] = useState('');
  const [body, setBody] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const title = kind === 'custom' ? 'オーダーメイド制作の依頼' : 'お問い合わせ';

  // オーダーメイド: 制作メニュー / 問い合わせ: 対象の注文
  const loadChoices = useCallback(async () => {
    try {
      if (kind === 'custom') setMenu(await api<Product[]>('/products?category_slug=custom'));
      else if (token) setOrders(await api<Order[]>('/orders', { auth: token }));
    } catch {
      setMenu([]); setOrders([]);
    }
  }, [kind, token]);

  useEffect(() => { loadChoices(); }, [loadChoices]);

  async function submit() {
    if (!token) { router.push('/login'); return; }
    setBusy(true); setErr(null);
    try {
      await api('/service_requests', {
        method: 'POST',
        body: jsonBody({
          kind,
          subject,
          body,
          contact_phone: phone,
          product_id: kind === 'custom' ? productId : null,
          order_id: kind === 'inquiry' ? orderId : null,
          preferred_at: kind === 'custom' && preferredAt ? preferredAt : null,
          budget_cents: kind === 'custom' && budget ? Number(budget) : null,
        }),
        auth: token,
      });
      router.replace('/requests');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '送信に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title }} />

      {/* オーダーメイドの依頼の方法は 2 つ: AIコンシェルジュと相談して依頼書にまとめる / このフォームに書く */}
      {kind === 'custom' && concierge?.enabled ? (
        <Card tone="accent" style={styles.aiCard}>
          <Text style={styles.aiTitle}>AIコンシェルジュと相談してオーダー</Text>
          <Text style={styles.aiText}>
            つくりたいもののイメージを伝えると、AIが用途・サイズ・素材などを聞き取り、依頼書にまとめます。内容を確かめて「はい」を押すと、そのまま依頼できます。
          </Text>
          <Button
            title="AIコンシェルジュを通してオーダーする"
            onPress={() => router.push({
              pathname: '/(tabs)/chat',
              params: { start: 'custom_order', n: String(Date.now()), product_name: menu.find((m) => m.id === productId)?.name ?? '' },
            })}
          />
        </Card>
      ) : null}
      {kind === 'custom' && concierge?.enabled ? <Text style={styles.or}>または、フォームに書いて依頼</Text> : null}

      {!token && (
        <Text style={styles.notice}>送信にはログインが必要です。送信時にログイン画面へ移動します。</Text>
      )}

      {kind === 'custom' ? (
        <>
          <Text style={styles.label}>制作メニュー（任意）</Text>
          <View style={styles.chips}>
            <Chip label="選択しない" active={productId === null} onPress={() => setProductId(null)} />
            {menu.map((m) => (
              <Chip key={m.id} label={`${m.name}（${yen(m.price_cents)}〜）`} active={productId === m.id} onPress={() => setProductId(m.id)} />
            ))}
          </View>
        </>
      ) : (
        orders.length > 0 && (
          <>
            <Text style={styles.label}>対象の注文（任意）</Text>
            <View style={styles.chips}>
              <Chip label="選択しない" active={orderId === null} onPress={() => setOrderId(null)} />
              {orders.slice(0, 8).map((o) => (
                <Chip key={o.id} label={`#${o.id} ${o.status_label}`} active={orderId === o.id} onPress={() => setOrderId(o.id)} />
              ))}
            </View>
          </>
        )
      )}

      <Card>
        <Field label={kind === 'custom' ? '作りたいもの' : '件名'} value={subject} onChangeText={setSubject}
               placeholder={kind === 'custom' ? '例: イニシャル入りの名刺入れ' : '例: 納期について'} />

        {kind === 'custom' && (
          <>
            <Field label="希望納期（任意）" value={preferredAt} onChangeText={setPreferredAt} placeholder="例: 2026-10-01" />
            <Field label="ご予算（円・任意）" value={budget} onChangeText={setBudget} keyboardType="number-pad" placeholder="例: 8000" />
          </>
        )}

        <Field label={kind === 'custom' ? 'ご依頼内容（サイズ・素材・色・数量など）' : 'お問い合わせ内容'} value={body} onChangeText={setBody} multiline
               placeholder={kind === 'custom' ? '例: ヌメ革の名刺入れに「H.S」と刻印してほしい' : '例: いつ頃発送になりますか？'} />

        <Field label="連絡先電話番号（任意）" value={phone} onChangeText={setPhone} keyboardType="phone-pad"
               textContentType="telephoneNumber" autoComplete="tel" placeholder="090-0000-0000" />
      </Card>

      <ErrorText>{err}</ErrorText>

      <Button title={kind === 'custom' ? '制作を依頼する' : '送信する'} onPress={submit} busy={busy} style={{ marginTop: space.xl }} />

      <View style={{ marginTop: space.lg, alignItems: 'center' }}>
        <TextLink href="/requests">問い合わせ一覧を見る →</TextLink>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  aiCard: { marginBottom: space.sm, gap: space.sm },
  aiTitle: { fontWeight: '700', fontSize: 15, color: palette.text },
  aiText: { fontSize: 13, lineHeight: 19, color: palette.textSub },
  or: { fontSize: 12, color: palette.muted, textAlign: 'center', marginVertical: space.md },
  notice: { fontSize: 13, lineHeight: 19, color: palette.textSub, backgroundColor: palette.subtle, padding: space.md, borderRadius: 8, marginBottom: space.md },
  label: { marginTop: space.md, marginBottom: 6, fontSize: 13, fontWeight: '600', color: palette.textSub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: space.md },
});
