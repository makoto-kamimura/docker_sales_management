import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button, Card, Centered, ErrorText, LoginRequired, Option, Row, Screen, SectionTitle, space, text, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import { fetchCardEnabled, fetchLegalNotice, openLegalNotice } from '@/lib/payments';
import type { Address, Cart, LegalNotice, Order, PaymentKind } from '@/lib/types';

export default function CheckoutScreen() {
  const { token } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [payment, setPayment] = useState<PaymentKind>('card');
  const [notice, setNotice] = useState<LegalNotice | null>(null);

  useEffect(() => { fetchLegalNotice().then(setNotice); }, []);

  useEffect(() => {
    (async () => {
      if (!token) return;
      try {
        const [c, a, card] = await Promise.all([
          api<Cart>('/cart', { auth: token }),
          api<Address[]>('/me/addresses', { auth: token }),
          fetchCardEnabled(),
        ]);
        setCart(c); setAddresses(a); setAddressId(a[0]?.id ?? null); setCardEnabled(card);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'エラー');
      }
    })();
  }, [token]);

  const needsAddress = cart?.requires_shipping ?? true; // デジタル商品のみなら配送先不要
  // 0円の注文 (無料配布だけ) は支払いがない
  const free = cart?.subtotal_cents === 0;
  const paymentKind: PaymentKind = cardEnabled && !free ? payment : 'transfer';

  async function place() {
    if (needsAddress && !addressId) { setErr('住所が未登録です'); return; }
    setBusy(true); setErr(null);
    try {
      const body = { payment_kind: paymentKind, ...(needsAddress ? { address_id: addressId } : {}) };
      const o = await api<Order>('/orders', { method: 'POST', body: jsonBody(body), auth: token });
      // カードは注文詳細から決済の画面を開く (閉じたら注文詳細で取り直す)
      router.replace({ pathname: '/orders/[id]', params: { id: String(o.id), ...(o.card_payable ? { pay: '1' } : {}) } });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'エラー');
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <LoginRequired />;
  if (!cart) return err ? <Centered><ErrorText>{err}</ErrorText></Centered> : <Centered loading />;
  const disabled = cart.items.length === 0 || (needsAddress && addresses.length === 0);

  return (
    <Screen>
      {needsAddress ? (
        <>
          <SectionTitle first>お届け先</SectionTitle>
          {addresses.length === 0 ? (
            <Card tone="subtle"><Text style={text.small}>お届け先の住所が登録されていません。Web 版のアカウントの画面で住所を登録してから、もう一度お試しください。</Text></Card>
          ) : (
            addresses.map((a) => (
              <Option key={a.id} title={a.recipient} note={`〒${a.postal_code} ${a.prefecture}${a.city}${a.line1}`}
                      active={a.id === addressId} onPress={() => setAddressId(a.id)} />
            ))
          )}
        </>
      ) : (
        <>
          <SectionTitle first>お届け方法</SectionTitle>
          <Card tone="subtle"><Text style={text.small}>ダウンロード (配送なし・送料無料)。お支払いの確認後、注文詳細からダウンロードできます。</Text></Card>
        </>
      )}

      <SectionTitle>明細</SectionTitle>
      <Card>
        {cart.items.map((i) => (
          <Row key={i.id} label={`${i.name} ${i.is_digital ? '(データ)' : `× ${i.quantity}`}`} value={yen(i.line_total_cents)} />
        ))}
        <View style={styles.divider} />
        <Row label="小計" value={yen(cart.subtotal_cents)} />
        <Row label="消費税" value={yen(cart.tax_cents)} />
        <Row label="送料" value={yen(cart.shipping_cents)} />
        <View style={styles.divider} />
        <Row label="お支払い金額（税込）" value={yen(cart.total_cents)} strong />
      </Card>

      {cardEnabled && !free && (
        <>
          <SectionTitle>お支払い方法</SectionTitle>
          {([
            ['card', 'クレジットカード', '決済サービス (Stripe) の画面でカード情報を入力します。カード情報はアプリに保存しません。'],
            ['transfer', '銀行振込など', 'ご注文後にショップからお支払い方法をご連絡します。'],
          ] as const).map(([kind, label, note]) => (
            <Option key={kind} title={label} note={note} active={payment === kind} onPress={() => setPayment(kind)} />
          ))}
        </>
      )}

      <SectionTitle>ご注文前にご確認ください</SectionTitle>
      <Card tone="subtle">
        {!free && (
          <>
            <Text style={styles.label}>お支払い時期</Text>
            <Text style={text.small}>
              {paymentKind === 'card'
                ? 'ご注文の確定後に開く決済画面で、クレジットカードでお支払いいただきます。'
                : notice?.transfer_payment_due || 'ご注文後にショップから振込先をご連絡します。'}
            </Text>
          </>
        )}
        <Text style={styles.label}>お届け時期</Text>
        {needsAddress && <Text style={text.small}>{notice?.shipping_lead_time || '入金確認後に制作・発送します。'}</Text>}
        {cart.items.some((i) => i.is_digital) && (
          <Text style={text.small}>3Dデータ・DIY設計図は、お支払いの確認後すぐに注文詳細からダウンロードできます。</Text>
        )}
        {notice?.returns_policy ? (
          <>
            <Text style={styles.label}>返品・交換・キャンセル</Text>
            <Text style={text.small}>{notice.returns_policy}</Text>
          </>
        ) : null}
        <TextLink onPress={openLegalNotice}>特定商取引法に基づく表記 →</TextLink>
      </Card>

      <ErrorText>{err}</ErrorText>
      <Button
        title={paymentKind === 'card' ? '注文を確定し、カードで支払う' : '上記の内容で注文を確定する'}
        onPress={place}
        busy={busy}
        disabled={disabled}
        style={{ marginTop: space.xl }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  divider: { height: 1, backgroundColor: palette.subtle, marginVertical: space.sm },
  label: { marginTop: space.md, marginBottom: 2, fontSize: 12, fontWeight: '700', color: palette.muted },
});
