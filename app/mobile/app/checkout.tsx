import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';

import { AddressPicker, AmountRows, OrderTerms, PaymentPicker } from '@/components/checkout';
import { Button, Card, Centered, ErrorText, LoginRequired, Row, Screen, SectionTitle, space, text } from '@/components/ui';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import { fetchCardEnabled } from '@/lib/payments';
import type { Address, Cart, Order, PaymentKind } from '@/lib/types';

export default function CheckoutScreen() {
  const { token } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [payment, setPayment] = useState<PaymentKind>('card');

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
          <AddressPicker addresses={addresses} value={addressId} onChange={setAddressId} />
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
        <AmountRows amounts={cart} />
      </Card>

      {cardEnabled && !free && <PaymentPicker value={payment} onChange={setPayment} />}
      <OrderTerms paymentKind={paymentKind} free={free} physical={needsAddress} digital={cart.items.some((i) => i.is_digital)} />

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
