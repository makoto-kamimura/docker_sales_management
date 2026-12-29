import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { AddressPicker, AmountRows, OrderTerms, PaymentPicker } from '@/components/checkout';
import { MarkdownText } from '@/components/MarkdownText';
import { Button, ButtonLink, Card, Centered, ErrorText, LoginRequired, Row, Screen, SectionTitle, space, text } from '@/components/ui';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import { fetchCardEnabled } from '@/lib/payments';
import type { Address, PaymentKind, ServiceRequest } from '@/lib/types';

// オーダーメイドの見積もりを承諾して注文する。Web の /requests/[id]/order と同じ
export default function AcceptQuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const [r, setR] = useState<ServiceRequest | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [payment, setPayment] = useState<PaymentKind>('card');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const paymentKind: PaymentKind = cardEnabled ? payment : 'transfer';

  const load = useCallback(async () => {
    setR(await api<ServiceRequest>(`/service_requests/${id}`, { auth: token }));
  }, [id, token]);

  useEffect(() => {
    (async () => {
      if (!token) return;
      try {
        const [, a, card] = await Promise.all([load(), api<Address[]>('/me/addresses', { auth: token }), fetchCardEnabled()]);
        setAddresses(a); setAddressId(a[0]?.id ?? null); setCardEnabled(card);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'エラー');
      }
    })();
  }, [token, load]);

  async function accept() {
    if (!r?.quote || !addressId) return;
    setBusy(true); setErr(null);
    try {
      // total_cents: 画面で確認した合計。見積もりが更新されていたら API が断る
      const o = await api<{ id: number; card_payable: boolean }>(`/service_requests/${r.id}/order`, {
        method: 'POST', body: jsonBody({ address_id: addressId, payment_kind: paymentKind, total_cents: r.quote.total_cents }), auth: token,
      });
      router.replace({ pathname: '/orders/[id]', params: { id: String(o.id), ...(o.card_payable ? { pay: '1' } : {}) } });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'エラー');
      load().catch(() => {}); // 更新された見積もりを出し直す
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <LoginRequired />;
  if (!r) return err ? <Centered><ErrorText>{err}</ErrorText></Centered> : <Centered loading />;
  if (!r.acceptable || !r.quote) {
    return (
      <Centered>
        <Text style={[text.body, { textAlign: 'center', marginBottom: space.lg }]}>
          {r.status === 'ordered' ? 'この見積もりは注文済みです。' : 'この依頼には、注文できる見積もりがありません。'}
        </Text>
        {r.status === 'ordered' && r.order_id ? (
          <ButtonLink href={{ pathname: '/orders/[id]', params: { id: String(r.order_id) } }} title={`注文 #${r.order_id} を見る`} />
        ) : null}
      </Centered>
    );
  }

  return (
    <Screen>
      <SectionTitle first>制作の内容</SectionTitle>
      <Card><MarkdownText fontSize={14}>{r.body}</MarkdownText></Card>
      {r.reply ? (
        <>
          <SectionTitle>ショップからの回答</SectionTitle>
          <Card tone="subtle"><Text style={text.small}>{r.reply}</Text></Card>
        </>
      ) : null}

      <SectionTitle>お届け先</SectionTitle>
      <AddressPicker addresses={addresses} value={addressId} onChange={setAddressId} />

      <SectionTitle>お見積もり</SectionTitle>
      <Card>
        <Row label={`${r.subject || 'オーダーメイド制作'}（${yen(r.quote.unit_price_cents)} × ${r.quote.quantity}）`} value={yen(r.quote.subtotal_cents)} />
        <AmountRows amounts={r.quote} />
      </Card>

      {cardEnabled && <PaymentPicker value={payment} onChange={setPayment} />}
      <OrderTerms paymentKind={paymentKind} physical dueOn={r.quote.due_on} />

      <ErrorText>{err}</ErrorText>
      <Button title={paymentKind === 'card' ? '注文を確定し、カードで支払う' : 'この見積もりで注文を確定する'}
              onPress={accept} busy={busy} disabled={!addressId} style={{ marginTop: space.xl }} />
    </Screen>
  );
}
