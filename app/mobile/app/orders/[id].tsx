import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { Button, Card, Centered, Chip, ErrorText, inputStyle, Row, Screen, SectionTitle, space, text, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api, fetchAssemblyGuideUrl, fetchDownloadUrl, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, yen } from '@/lib/format';
import { DIGITAL_FLOW, ORDER_FLOW, ORDER_STATUS_LABEL, type OrderStatus } from '@/lib/orderStatus';
import { fetchCardEnabled, openStripe } from '@/lib/payments';
import type { Order, PaymentKind } from '@/lib/types';

const ACCENT = palette.accent;

export default function OrderDetail() {
  // pay=1: 注文の確定直後に、カードの決済の画面を開く
  const { id, pay } = useLocalSearchParams<{ id: string; pay?: string }>();
  const { token } = useAuth();
  // undefined: 読み込み中 / null: 見つからない
  const [o, setO] = useState<Order | null | undefined>(undefined);
  const [dlErr, setDlErr] = useState<string | null>(null);
  const [payErr, setPayErr] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const autoPaid = useRef(false);

  // 期限付きURLをブラウザで開いてダウンロードする
  async function download(getUrl: () => Promise<string>) {
    setDlErr(null);
    try {
      await Linking.openURL(await getUrl());
    } catch (e) {
      setDlErr(e instanceof Error ? e.message : 'ダウンロードに失敗しました');
    }
  }

  const load = useCallback(async () => {
    try { setO(await api<Order>(`/orders/${id}`, { auth: token })); } catch { setO((cur) => cur ?? null); }
  }, [id, token]);

  useEffect(() => { load(); }, [load]);

  // カードの決済の画面 (Stripe) を開き、閉じたら取り直す。Webhook の反映が少し遅れることがあるので数回取り直す
  const payByCard = useCallback(async (path: string) => {
    setPayErr(null);
    setPaying(true);
    try {
      await openStripe(path, token);
    } catch (e) {
      setPayErr(e instanceof Error ? e.message : '決済の画面を開けませんでした');
    } finally {
      setPaying(false);
    }
    load();
    [2000, 5000].forEach((ms) => setTimeout(load, ms));
  }, [token, load]);

  useEffect(() => {
    if (pay !== '1' || autoPaid.current || !o?.card_payable) return;
    autoPaid.current = true;
    payByCard(`/orders/${o.id}/checkout_session`);
  }, [pay, o, payByCard]);

  if (o === undefined) return <Centered loading />;
  if (o === null) return <Centered><Text style={text.muted}>注文が見つかりませんでした。</Text></Centered>;

  return (
    <Screen>
      <Text style={styles.title}>注文 #{o.id}</Text>
      <Text style={text.muted}>{o.status_label} · {new Date(o.placed_at).toLocaleString('ja-JP')}</Text>
      {o.card_payable && (
        <Card tone="accent" style={{ marginTop: space.lg }}>
          <Text style={text.small}>お支払いがまだ済んでいません。カードでお支払いいただくと、入金を確認して制作・発送に進みます。</Text>
          <Button title={`${yen(o.total_cents)} をカードで支払う`} onPress={() => payByCard(`/orders/${o.id}/checkout_session`)}
                  busy={paying} style={{ marginTop: space.md }} />
        </Card>
      )}
      <ErrorText>{payErr}</ErrorText>
      <Progress order={o} />

      <SectionTitle>明細</SectionTitle>
      <Card>
        {o.items?.map((i) => (
          <View key={i.product_id} style={{ paddingVertical: 2 }}>
            <Row label={`${i.name} × ${i.quantity}`} value={yen(i.line_total_cents)} />
            {i.is_digital && (o.downloadable ? (
              <View style={styles.downloads}>
                <Button title="ダウンロード" size="sm" onPress={() => download(() => fetchDownloadUrl(i.product_id, token))} />
                {i.has_assembly && (
                  <Button title="組み立て説明書" size="sm" variant="secondary" onPress={() => download(() => fetchAssemblyGuideUrl(i.product_id, token))} />
                )}
              </View>
            ) : (
              <Text style={text.muted}>お支払いの確認後にダウンロードできます</Text>
            ))}
          </View>
        ))}
        <View style={styles.divider} />
        <Row label="合計" value={yen(o.total_cents)} strong />
        {o.payment_kind && o.payment_kind !== 'free' && (
          <Text style={[text.muted, { textAlign: 'right' }]}>お支払い方法: {o.payment_kind_label}</Text>
        )}
      </Card>
      <ErrorText>{dlErr}</ErrorText>
      {o.accepts_tips && <TipSection order={o} token={token} onChange={load} onPayByCard={payByCard} />}
      <View style={{ marginTop: space.xl, alignItems: 'center' }}>
        <TextLink href={{ pathname: '/service-request', params: { kind: 'inquiry', order_id: String(o.id) } }}>この注文について問い合わせる →</TextLink>
      </View>
    </Screen>
  );
}

const TIP_PRESETS = [100, 300, 500, 1000];

// 投げ銭 (0円で販売した商品を含む注文)。カードは Stripe で支払い、振込などは店舗が入金を確認する
function TipSection({ order: o, token, onChange, onPayByCard }: {
  order: Order; token: string | null; onChange: () => void; onPayByCard: (path: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(300);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [payment, setPayment] = useState<PaymentKind>('card');
  const paymentKind: PaymentKind = cardEnabled ? payment : 'transfer';

  useEffect(() => { fetchCardEnabled().then(setCardEnabled); }, []);

  async function send() {
    setBusy(true);
    setNote(null);
    try {
      const tip = await api<{ id: number; card_payable: boolean }>(`/orders/${o.id}/tips`, {
        method: 'POST', body: jsonBody({ amount_cents: amount, message, payment_kind: paymentKind }), auth: token,
      });
      setMessage('');
      onChange();
      if (tip.card_payable) await onPayByCard(`/orders/${o.id}/tips/${tip.id}/checkout_session`);
      else setNote('ありがとうございます！ お支払い方法 (振込先など) はショップからご連絡します。');
    } catch (e) {
      setNote(e instanceof Error ? e.message : '送信に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card tone="accent" style={{ marginTop: space.xl }}>
      <Text style={styles.tipTitle}>投げ銭で応援する</Text>
      <Text style={[text.small, { marginTop: 4 }]}>
        無料でお届けした作品が含まれています。お好きな金額で制作を応援できます (任意)。
      </Text>
      <View style={styles.presets}>
        {TIP_PRESETS.map((p) => (
          <Chip key={p} label={yen(p)} active={amount === p} onPress={() => setAmount(p)} />
        ))}
      </View>
      <TextInput value={message} onChangeText={setMessage} placeholder="メッセージ (任意)" placeholderTextColor={palette.placeholder}
                 maxLength={500} multiline style={[inputStyle, styles.tipInput]} />
      {cardEnabled && (
        <View style={styles.presets}>
          {([['card', 'クレジットカード'], ['transfer', '銀行振込など']] as const).map(([kind, label]) => (
            <Chip key={kind} label={label} active={payment === kind} onPress={() => setPayment(kind)} />
          ))}
        </View>
      )}
      <Button title={`${yen(amount)} を${paymentKind === 'card' ? 'カードで' : ''}投げ銭する`} onPress={send} busy={busy} style={{ marginTop: space.md }} />
      {note && <Text style={[text.small, { marginTop: space.sm }]}>{note}</Text>}
      {(o.tips ?? []).map((t) => (
        <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <Text style={text.muted}>
            {yen(t.amount_cents)} · {t.status_label}{t.payment_kind === 'card' ? ' · カード' : ''} · {fmtDate(t.created_at)}
          </Text>
          {t.card_payable && (
            <Pressable onPress={() => onPayByCard(`/orders/${o.id}/tips/${t.id}/checkout_session`)}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: ACCENT }}>カードで支払う</Text>
            </Pressable>
          )}
        </View>
      ))}
    </Card>
  );
}

// 注文受付 → … → 完了 の進み具合 (制作状況の見える化)
function Progress({ order: o }: { order: Order }) {
  if (o.status === 'cancelled') return <Text style={styles.cancelled}>この注文はキャンセルされました。</Text>;
  const steps: OrderStatus[] = o.physical === false ? DIGITAL_FLOW : [...ORDER_FLOW];
  // 完了した注文はすべての工程を「済み」にする
  const current = o.status === 'completed' ? steps.length : steps.indexOf(o.status);
  const enteredAt = new Map((o.events ?? []).map((e) => [e.status, e.created_at]));
  return (
    <View style={styles.progress}>
      {steps.map((s, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <View key={s} style={styles.step} accessibilityState={{ selected: now }}>
            <View style={[styles.dot, done && styles.dotDone, now && styles.dotNow]}>
              <Text style={{ fontSize: 10, color: done ? palette.onAccent : now ? ACCENT : palette.placeholder, fontWeight: '700' }}>{done ? '✓' : i + 1}</Text>
            </View>
            <Text style={[styles.stepLabel, !done && !now && { opacity: 0.45 }, now && { fontWeight: '700' }]}>
              {ORDER_STATUS_LABEL[s]}
            </Text>
            {(done || now) && enteredAt.get(s) && <Text style={styles.stepDate}>{fmtDate(enteredAt.get(s)).split(' ')[0]}</Text>}
          </View>
        );
      })}
      {o.due_on && o.status !== 'completed' && <Text style={styles.stepDate}>発送予定日: {o.due_on}（目安）</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { marginTop: space.lg, padding: space.md, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.subtle },
  dotDone: { backgroundColor: ACCENT },
  dotNow: { backgroundColor: palette.surface, borderWidth: 2, borderColor: ACCENT },
  stepLabel: { flex: 1, fontSize: 14, color: palette.text },
  stepDate: { fontSize: 11, color: palette.muted },
  cancelled: { marginTop: space.lg, padding: space.md, borderRadius: 12, backgroundColor: palette.subtle, color: palette.textSub },
  title: { fontSize: 22, fontWeight: '700', color: palette.text },
  divider: { height: 1, backgroundColor: palette.subtle, marginVertical: space.sm },
  downloads: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, marginBottom: 6 },
  tipTitle: { fontSize: 15, fontWeight: '700', color: palette.text },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: space.md },
  tipInput: { marginTop: space.md, minHeight: 72, textAlignVertical: 'top' },
});
