/**
 * 注文を確定する画面の部品。カートからの注文 (/checkout) と、オーダーメイドの見積もりの承諾 (/requests/[id]) で共通。
 * Web の components/checkout.tsx と同じ内容を示す
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Option, Row, SectionTitle, space, text, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { yen } from '@/lib/format';
import { fetchLegalNotice, openLegalNotice } from '@/lib/payments';
import type { Address, LegalNotice, PaymentKind } from '@/lib/types';

/** お届け先 */
export function AddressPicker({ addresses, value, onChange }: { addresses: Address[]; value: number | null; onChange: (id: number) => void }) {
  if (addresses.length === 0) {
    return <Card tone="subtle"><Text style={text.small}>お届け先の住所が登録されていません。Web 版のアカウントの画面で住所を登録してから、もう一度お試しください。</Text></Card>;
  }
  return (
    <>
      {addresses.map((a) => (
        <Option key={a.id} title={a.recipient} note={`〒${a.postal_code} ${a.prefecture}${a.city}${a.line1}`}
                active={a.id === value} onPress={() => onChange(a.id)} />
      ))}
    </>
  );
}

/** 小計・消費税・送料・お支払い金額 */
export function AmountRows({ amounts }: { amounts: { subtotal_cents: number; tax_cents: number; shipping_cents: number; total_cents: number } }) {
  return (
    <>
      <View style={styles.divider} />
      <Row label="小計" value={yen(amounts.subtotal_cents)} />
      <Row label="消費税" value={yen(amounts.tax_cents)} />
      <Row label="送料" value={yen(amounts.shipping_cents)} />
      <View style={styles.divider} />
      <Row label="お支払い金額（税込）" value={yen(amounts.total_cents)} strong />
    </>
  );
}

/** お支払い方法 (カード / 振込など)。カード決済が使えるときだけ出す */
export function PaymentPicker({ value, onChange }: { value: PaymentKind; onChange: (kind: PaymentKind) => void }) {
  return (
    <>
      <SectionTitle>お支払い方法</SectionTitle>
      {([
        ['card', 'クレジットカード', '決済サービス (Stripe) の画面でカード情報を入力します。カード情報はアプリに保存しません。'],
        ['transfer', '銀行振込など', 'ご注文後にショップからお支払い方法をご連絡します。'],
      ] as const).map(([kind, label, note]) => (
        <Option key={kind} title={label} note={note} active={value === kind} onPress={() => onChange(kind)} />
      ))}
    </>
  );
}

/** 注文の最終確認 (支払時期・お届け時期・返品の条件)。README の 8.2 節 */
export function OrderTerms({ paymentKind, free = false, physical, digital = false, dueOn }: {
  paymentKind: PaymentKind;
  free?: boolean;
  physical: boolean;
  digital?: boolean;
  dueOn?: string | null; // 見積もりの発送予定日
}) {
  const [notice, setNotice] = useState<LegalNotice | null>(null);
  useEffect(() => { fetchLegalNotice().then(setNotice); }, []);

  return (
    <>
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
        {dueOn ? <Text style={text.small}>発送予定日: {dueOn}（目安。入金の確認が遅れると変わることがあります）</Text> : null}
        {physical && !dueOn ? <Text style={text.small}>{notice?.shipping_lead_time || '入金確認後に制作・発送します。'}</Text> : null}
        {digital ? <Text style={text.small}>3Dデータ・DIY設計図は、お支払いの確認後すぐに注文詳細からダウンロードできます。</Text> : null}
        {notice?.returns_policy ? (
          <>
            <Text style={styles.label}>返品・交換・キャンセル</Text>
            <Text style={text.small}>{notice.returns_policy}</Text>
          </>
        ) : null}
        <TextLink onPress={openLegalNotice}>特定商取引法に基づく表記 →</TextLink>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  divider: { height: 1, backgroundColor: palette.subtle, marginVertical: space.sm },
  label: { marginTop: space.md, marginBottom: 2, fontSize: 12, fontWeight: '700', color: palette.muted },
});
