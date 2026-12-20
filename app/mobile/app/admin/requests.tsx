import { useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { AdminGate, Badge, FilterBar, requestTone, useAdminData } from '@/components/admin';
import { MarkdownText } from '@/components/MarkdownText';
import { Button, Chip, ErrorText, inputStyle, listProps, PressableLink, radius, space, text } from '@/components/ui';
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
      renderItem={({ item }) => <RequestItem r={item} onPatch={(body) => patch(item, body)} />}
    />
  );
}

function RequestItem({ r, onPatch }: { r: AdminRequest; onPatch: (body: Record<string, unknown>) => Promise<void> }) {
  const { user } = useAuth();
  const [reply, setReply] = useState(r.reply);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setReply(r.reply); }, [r.reply]);
  const long = r.body.length > 240 || r.body.split('\n').length > 6;

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await onPatch(body);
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
                disabled={!reply.trim() || reply === r.reply} style={{ alignSelf: 'flex-end', marginTop: space.sm }} />
        <Text style={[styles.label, { marginTop: space.md }]}>ステータス</Text>
        <View style={styles.chips}>
          {REQUEST_STATUSES[r.kind].map((s) => (
            <Chip key={s} label={REQUEST_STATUS_LABEL[s] ?? s} active={r.status === s} onPress={() => { if (s !== r.status) void run({ status: s }); }} />
          ))}
        </View>
      </View>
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
