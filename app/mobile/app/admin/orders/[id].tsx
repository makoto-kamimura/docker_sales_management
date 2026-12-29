import { useEffect, useState } from 'react';
import { Alert, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';

import { AdminGate, AssigneePicker, Badge, orderTone, parseDueOn, TipActions, useAdminData } from '@/components/admin';
import { MarkdownText } from '@/components/MarkdownText';
import { Button, Card, Centered, Chip, ErrorText, Field, Row, Screen, SectionTitle, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import type { OrderDetail, StaffUser } from '@/lib/adminTypes';
import { api, jsonBody } from '@/lib/api';
import { fmtDate, yen } from '@/lib/format';
import { ORDER_FLOW, ORDER_STATUS_LABEL, type OrderStatus } from '@/lib/orderStatus';

const SHIPMENT_LABEL: Record<string, string> = { preparing: '準備中', shipped: '発送済み', delivered: '配達完了' };

// 注文詳細 (注文権限)。Web の /admin/orders/[id] と同じ操作: ステータス変更・発送情報・担当・納期・投げ銭の入金確認
export default function AdminOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AdminGate permission="orders">
      <Stack.Screen options={{ title: `注文 #${id}` }} />
      <OrderDetailView id={id} />
    </AdminGate>
  );
}

function OrderDetailView({ id }: { id: string }) {
  const { data: o, error, reload, refresh, refreshing, token } = useAdminData<OrderDetail>(`/admin/orders/${id}`);
  const { data: staff } = useAdminData<StaffUser[]>('/admin/staff');
  const [next, setNext] = useState<OrderStatus | null>(null);
  const [note, setNote] = useState('');
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { setDueOn(o?.due_on ?? ''); }, [o?.due_on]);

  async function patch(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await api(`/admin/orders/${id}`, { method: 'PATCH', body: jsonBody(body), auth: token });
      await reload();
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : '更新に失敗しました');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus() {
    if (!next || !o) return;
    const run = async () => {
      if (await patch({ status: next, note, carrier, tracking_number: tracking })) {
        setNext(null); setNote(''); setCarrier(''); setTracking('');
      }
    };
    if (next === 'cancelled') {
      Alert.alert(`注文 #${o.id} をキャンセルします`, '元に戻せません。よろしいですか？', [
        { text: 'やめる', style: 'cancel' },
        { text: 'キャンセルする', style: 'destructive', onPress: () => void run() },
      ]);
    } else {
      await run();
    }
  }

  function saveDueOn() {
    const v = parseDueOn(dueOn);
    if (v === false) { setErr('納期は 2026-12-01 の形で入力してください'); return; }
    if (v !== (o?.due_on ?? null)) void patch({ due_on: v });
  }

  if (!o) return error ? <Centered><ErrorText>{error}</ErrorText></Centered> : <Centered loading />;

  const choices = [...ORDER_FLOW, 'cancelled' as const].filter((s) => s !== o.status);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.accent} />}>
      <View style={styles.head}>
        <Badge label={o.status_label} tone={orderTone(o.status)} />
        <Text style={text.muted}>{fmtDate(o.placed_at)}</Text>
      </View>
      <Text style={styles.customer}>{o.user.name}</Text>
      <Text style={text.muted}>{o.user.email}</Text>

      <SectionTitle>明細</SectionTitle>
      <Card>
        {o.items.map((i) => (
          <Row key={i.product_id} label={`${i.is_digital ? 'データ: ' : ''}${i.name} × ${i.quantity}`} value={yen(i.line_total_cents)} />
        ))}
        <View style={styles.divider} />
        <Row label="小計" value={yen(o.subtotal_cents)} />
        <Row label="消費税" value={yen(o.tax_cents)} />
        <Row label="送料" value={yen(o.shipping_cents)} />
        <Row label="合計" value={yen(o.total_cents)} strong />
        <Row label="お支払い方法" value={`${o.payment_kind_label}${o.subscription_id ? ' (定期便)' : ''}`} />
      </Card>

      {o.service_request ? (
        <>
          <SectionTitle>オーダーメイド依頼 #{o.service_request.id}</SectionTitle>
          <Card><MarkdownText fontSize={14}>{o.service_request.body}</MarkdownText></Card>
        </>
      ) : null}

      <SectionTitle>ステータス変更</SectionTitle>
      <Card>
        <View style={styles.chips}>
          {choices.map((s) => <Chip key={s} label={ORDER_STATUS_LABEL[s]} active={next === s} onPress={() => setNext(next === s ? null : s)} />)}
        </View>
        {next === 'shipped' && (
          <>
            <Field label="配送業者" value={carrier} onChangeText={setCarrier} placeholder="例: ヤマト運輸" />
            <Field label="追跡番号" value={tracking} onChangeText={setTracking} keyboardType="numbers-and-punctuation" autoCapitalize="none" />
          </>
        )}
        {next && <Field label="メモ（任意）" value={note} onChangeText={setNote} />}
        <Button
          title={next ? `「${ORDER_STATUS_LABEL[next]}」に変更する` : '変更先を選んでください'}
          onPress={changeStatus}
          disabled={!next}
          busy={busy && !!next}
          variant={next === 'cancelled' ? 'danger' : 'primary'}
          style={{ marginTop: space.lg }}
        />
      </Card>
      <ErrorText>{err}</ErrorText>

      <SectionTitle>制作</SectionTitle>
      <Card>
        <Text style={styles.label}>製作担当</Text>
        {staff ? (
          <AssigneePicker staff={staff} value={o.assignee?.id ?? null} onChange={(v) => void patch({ assignee_id: v })} />
        ) : (
          <Text style={text.muted}>{o.assignee?.name ?? '未割り当て'}</Text>
        )}
        <Field label="納期" hint="2026-12-01 の形。空にすると納期を外します" value={dueOn} onChangeText={setDueOn}
               keyboardType="numbers-and-punctuation" placeholder="YYYY-MM-DD" onSubmitEditing={saveDueOn} returnKeyType="done" />
        <Button title="納期を保存" size="sm" variant="secondary" onPress={saveDueOn}
                disabled={busy || dueOn === (o.due_on ?? '')} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
        <Text style={[text.muted, { marginTop: space.md }]}>
          材料: {o.materials_consumed_at ? `消費済み (${fmtDate(o.materials_consumed_at)})` : '未消費 (「制作中」に移すとレシピに従って消費)'}
        </Text>
      </Card>

      {o.address && (
        <>
          <SectionTitle>配送先</SectionTitle>
          <Card>
            <Text style={text.body}>{o.address.recipient}</Text>
            <Text style={text.small}>〒{o.address.postal_code} {o.address.prefecture}{o.address.city}{o.address.line1}{o.address.line2 ?? ''}</Text>
            {o.address.phone ? <Text style={text.small}>TEL {o.address.phone}</Text> : null}
            {o.shipment && (
              <Text style={[text.muted, { marginTop: space.sm }]}>
                配送: {SHIPMENT_LABEL[o.shipment.status] ?? o.shipment.status}
                {o.shipment.carrier ? ` / ${o.shipment.carrier}` : ''}{o.shipment.tracking_number ? ` (${o.shipment.tracking_number})` : ''}
              </Text>
            )}
          </Card>
        </>
      )}

      {(o.accepts_tips || o.tips.length > 0) && (
        <>
          <SectionTitle>投げ銭</SectionTitle>
          <Card>
            <Text style={text.muted}>カードの投げ銭は自動で入金確認済みになります。振込などは入金を確認したら「入金確認」にしてください。</Text>
            {o.tips.length === 0 ? (
              <Text style={[text.muted, { marginTop: space.sm }]}>まだ投げ銭はありません</Text>
            ) : o.tips.map((t) => (
              <View key={t.id} style={styles.tip}>
                <View style={styles.head}>
                  <Text style={styles.tipAmount}>{yen(t.amount_cents)}</Text>
                  <Badge label={t.status_label} tone={t.status === 'paid' ? 'success' : t.status === 'cancelled' ? 'muted' : 'accent'} />
                  <Text style={text.muted}>{fmtDate(t.created_at)}{t.confirmed_by ? ` · ${t.confirmed_by.name}` : ''}</Text>
                </View>
                {t.message ? <Text style={text.small}>{t.message}</Text> : null}
                <TipActions tip={t} token={token} onDone={reload} />
              </View>
            ))}
          </Card>
        </>
      )}

      <SectionTitle>履歴</SectionTitle>
      <Card>
        {o.events.map((e, i) => (
          <View key={i} style={[styles.event, i > 0 && styles.eventBorder]}>
            <Text style={styles.eventTitle}>
              {e.from_status === e.status ? e.note : (e.from_status ? `${ORDER_STATUS_LABEL[e.from_status as OrderStatus]} → ` : '') + e.status_label}
            </Text>
            <Text style={text.muted}>{fmtDate(e.created_at)} · {e.actor?.name ?? 'システム'}{e.via === 'mcp' ? ' · AI アシスタントから' : ''}</Text>
            {e.note && e.from_status !== e.status ? <Text style={text.small}>{e.note}</Text> : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  customer: { marginTop: space.sm, fontSize: 18, fontWeight: '700', color: palette.text },
  divider: { height: 1, backgroundColor: palette.subtle, marginVertical: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: palette.textSub, marginBottom: 6 },
  tip: { marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: palette.subtle, gap: 6 },
  tipAmount: { fontSize: 15, fontWeight: '700', color: palette.text },
  event: { paddingVertical: space.sm, gap: 2 },
  eventBorder: { borderTopWidth: 1, borderTopColor: palette.subtle },
  eventTitle: { fontSize: 14, fontWeight: '600', color: palette.text },
});
