import { useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { AdminGate, Badge, FilterBar, parseDueOn, requestTone, useAdminData } from '@/components/admin';
import { MarkdownText } from '@/components/MarkdownText';
import { Button, Chip, ErrorText, Field, inputStyle, listProps, PressableLink, radius, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import type { AdminRequest } from '@/lib/adminTypes';
import { api, jsonBody } from '@/lib/api';
import { fmtDate, yen } from '@/lib/format';
import { REQUEST_KIND_LABEL, REQUEST_STATUSES, REQUEST_STATUS_LABEL } from '@/lib/orderStatus';
import { can } from '@/lib/permissions';
import { useAuth } from '@/lib/auth';

const KINDS = [{ value: '', label: 'すべて' }, { value: 'inquiry', label: '問い合わせ' }, { value: 'custom', label: 'オーダーメイド' }];

// 問い合わせ・オーダーメイド依頼への回答 (注文権限)。Web の /admin/requests と同じ API
export default function AdminRequestsScreen() {
  return (
    <AdminGate permission="orders">
      <RequestList />
    </AdminGate>
  );
}

function RequestList() {
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('pending');
  const query = new URLSearchParams();
  if (kind) query.set('kind', kind);
  if (status) query.set('status', status);
  const { data: reqs, error, reload, refresh, refreshing, token } = useAdminData<AdminRequest[]>(`/admin/service_requests?${query.toString()}`);

  const statuses = kind ? REQUEST_STATUSES[kind] : Array.from(new Set(Object.values(REQUEST_STATUSES).flat()));

  async function patch(r: AdminRequest, body: Record<string, unknown>) {
    await api(`/admin/service_requests/${r.id}`, { method: 'PATCH', body: jsonBody(body), auth: token });
    await reload();
  }

  async function quote(r: AdminRequest, body: Record<string, unknown>) {
    await api(`/admin/service_requests/${r.id}/quote`, { method: 'PUT', body: jsonBody(body), auth: token });
    await reload();
  }

  return (
    <FlatList
      {...listProps}
      data={reqs ?? []}
      keyExtractor={(r) => String(r.id)}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.accent} />}
      ListHeaderComponent={
        <View style={{ gap: space.sm, marginBottom: space.sm }}>
          <FilterBar value={kind} options={KINDS} onChange={(v) => { setKind(v); setStatus(''); }} />
          <FilterBar value={status} options={[{ value: '', label: 'すべて' }, ...statuses.map((s) => ({ value: s, label: REQUEST_STATUS_LABEL[s] ?? s }))]} onChange={setStatus} />
          <ErrorText>{error}</ErrorText>
        </View>
      }
      ListEmptyComponent={<Text style={[text.muted, styles.empty]}>{reqs ? '該当する問い合わせはありません' : '読み込み中…'}</Text>}
      renderItem={({ item }) => <RequestItem r={item} onPatch={(body) => patch(item, body)} onQuote={(body) => quote(item, body)} />}
    />
  );
}

type Send = (body: Record<string, unknown>) => Promise<void>;

function RequestItem({ r, onPatch, onQuote }: { r: AdminRequest; onPatch: Send; onQuote: Send }) {
  const { user } = useAuth();
  const [reply, setReply] = useState(r.reply);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setReply(r.reply); }, [r.reply]);
  const long = r.body.length > 240 || r.body.split('\n').length > 6;

  const replyChanged = reply.trim() !== '' && reply !== r.reply;
  // 注文になった依頼の進み具合は、注文で管理する
  const ordered = r.status === 'ordered' && !r.quotable;

  async function run(body: Record<string, unknown>, send: Send = onPatch) {
    setBusy(true);
    try {
      await send(body);
    } catch (e) {
      Alert.alert('更新できませんでした', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.kind}>{REQUEST_KIND_LABEL[r.kind] ?? r.kind} #{r.id}</Text>
        <Badge label={REQUEST_STATUS_LABEL[r.status] ?? r.status} tone={requestTone(r.status)} />
        {r.via === 'mcp' ? <Badge label="AI アシスタント経由" /> : r.from_concierge ? <Badge label="AIコンシェルジュ経由" /> : null}
        <Text style={[text.muted, { marginLeft: 'auto' }]}>{fmtDate(r.created_at)}</Text>
      </View>
      <Text style={styles.customer}>{r.user.name}</Text>
      <Text style={text.muted}>{r.user.email}{r.contact_phone ? ` · TEL ${r.contact_phone}` : ''}</Text>

      {r.subject ? <Text style={styles.subject}>{r.subject}</Text> : null}
      <View style={[styles.body, long && !expanded && styles.collapsed]}>
        <MarkdownText fontSize={14}>{r.body}</MarkdownText>
      </View>
      {long ? (
        <Text style={styles.more} onPress={() => setExpanded((v) => !v)}>{expanded ? 'たたむ' : '全文を見る'}</Text>
      ) : null}
      {r.drafted ? (
        <Button title="制作依頼書を共有（コピー・保存）" size="sm" variant="secondary" style={{ alignSelf: 'flex-start', marginTop: space.sm }}
                onPress={() => void Share.share({ title: `custom-order-${r.id}.md`, message: r.body })} />
      ) : null}

      <View style={styles.meta}>
        {r.order_id && can(user, 'orders') ? (
          <PressableLink href={{ pathname: '/admin/orders/[id]', params: { id: String(r.order_id) } }} hitSlop={6}>
            <Text style={styles.link}>注文 #{r.order_id} ›</Text>
          </PressableLink>
        ) : null}
        {r.product ? <Text style={text.muted}>メニュー: {r.product.name}</Text> : null}
        {r.preferred_at ? <Text style={text.muted}>希望納期: {fmtDate(r.preferred_at)}</Text> : null}
        {r.budget_cents != null ? <Text style={text.muted}>予算: {yen(r.budget_cents)}</Text> : null}
      </View>

      <View style={styles.replyBox}>
        <Text style={styles.label}>回答{r.replied_at ? `（${fmtDate(r.replied_at)} 送信済み）` : ''}</Text>
        <TextInput value={reply} onChangeText={setReply} multiline placeholder="お客様に表示される回答" placeholderTextColor={palette.placeholder}
                   style={[inputStyle, styles.reply]} />
        <Button title="回答を送信" size="sm" onPress={() => run({ reply })} busy={busy}
                disabled={!replyChanged} style={{ alignSelf: 'flex-end', marginTop: space.sm }} />
        {r.quotable ? <QuoteForm r={r} busy={busy} onSubmit={(q) => run({ ...q, ...(replyChanged ? { reply } : {}) }, onQuote)} /> : null}
        <Text style={[styles.label, { marginTop: space.md }]}>ステータス</Text>
        {ordered ? (
          <Text style={text.muted}>注文済み。進み具合は注文 #{r.order_id} で管理します。</Text>
        ) : (
          <View style={styles.chips}>
            {/* 「注文済み」は見積もりの承諾で付くので、選べない */}
            {REQUEST_STATUSES[r.kind].filter((s) => s !== 'ordered' || r.status === s).map((s) => (
              <Chip key={s} label={REQUEST_STATUS_LABEL[s] ?? s} active={r.status === s} onPress={() => { if (s !== r.status) void run({ status: s }); }} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

/** オーダーメイドの見積もりの提示 (提示し直しも同じ)。お客様が承諾すると注文になり、制作ボードに載る */
function QuoteForm({ r, busy, onSubmit }: { r: AdminRequest; busy: boolean; onSubmit: Send }) {
  const [price, setPrice] = useState(r.quote ? String(r.quote.unit_price_cents) : '');
  const [quantity, setQuantity] = useState(String(r.quote?.quantity ?? 1));
  const [dueOn, setDueOn] = useState(r.quote?.due_on ?? '');
  const [err, setErr] = useState<string | null>(null);
  const revising = r.status === 'quoted' && r.quote != null;

  function submit() {
    const due = parseDueOn(dueOn);
    if (due === false) { setErr('発送予定日は 2027-02-01 の形で入力してください'); return; }
    setErr(null);
    void onSubmit({ unit_price_cents: Number(price), quantity: Number(quantity), due_on: due });
  }

  return (
    <View style={{ marginTop: space.md }}>
      <Text style={styles.label}>見積もり{revising ? `（提示済み ${yen(r.quote?.total_cents ?? 0)}。承諾待ち）` : ''}</Text>
      <Field label="単価（円・税抜）" value={price} onChangeText={setPrice} keyboardType="number-pad" />
      <Field label="数量" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" />
      <Field label="発送予定日（任意）" value={dueOn} onChangeText={setDueOn} keyboardType="numbers-and-punctuation" placeholder="YYYY-MM-DD"
             hint="上の「回答」を書き換えていれば、一緒に送ります。お客様にはメールでも知らせます。承諾されると注文になり、制作ボードに載ります。" />
      {revising ? (r.quote_notified_at
        ? <Text style={text.muted}>お客様にメールで知らせました（{fmtDate(r.quote_notified_at)}）</Text>
        : <ErrorText>お客様へのメールは送れていません。別の方法で知らせてください。</ErrorText>) : null}
      <ErrorText>{err}</ErrorText>
      <Button title={revising ? '見積もりを更新' : '見積もりを提示'} size="sm" onPress={submit} busy={busy} disabled={!price || !quantity}
              style={{ alignSelf: 'flex-end', marginTop: space.sm }} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.md },
  empty: { textAlign: 'center', marginTop: space.xl },
  card: { padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  kind: { fontSize: 11, fontWeight: '700', color: palette.accent, letterSpacing: 1 },
  customer: { marginTop: space.sm, fontSize: 15, fontWeight: '600', color: palette.text },
  subject: { marginTop: space.md, fontSize: 15, fontWeight: '700', color: palette.text },
  body: { marginTop: 4 },
  collapsed: { maxHeight: 160, overflow: 'hidden' },
  more: { marginTop: 4, fontSize: 12, fontWeight: '700', color: palette.accent },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm },
  link: { fontSize: 13, fontWeight: '600', color: palette.accent },
  replyBox: { marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: palette.subtle },
  label: { fontSize: 13, fontWeight: '600', color: palette.textSub, marginBottom: 6 },
  reply: { minHeight: 96, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
