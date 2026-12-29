import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';

import { AdminGate, AssigneePicker, FilterBar, parseDueOn, useAdminData } from '@/components/admin';
import { MarkdownText } from '@/components/MarkdownText';
import { Button, Card, ErrorText, Field, listProps, PressableLink, radius, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import type { OrderCard, ProductionBoard } from '@/lib/adminTypes';
import { api, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { yen } from '@/lib/format';
import { ORDER_FLOW, ORDER_STATUS_LABEL, type OrderStatus } from '@/lib/orderStatus';
import { can } from '@/lib/permissions';

type ShipForm = { order: OrderCard; carrier: string; tracking: string };

// 制作ボード (制作権限)。Web の /admin/production と同じ API。
// 電話の幅では列を横に並べず、工程を選んでその工程のカードを縦に出す。◀ ▶ で工程を移す
export default function ProductionScreen() {
  return (
    <AdminGate permission="production">
      <Board />
    </AdminGate>
  );
}

function Board() {
  const { user } = useAuth();
  const [assignee, setAssignee] = useState('');
  const { data: board, error, reload, refresh, refreshing, token } = useAdminData<ProductionBoard>(
    `/admin/production${assignee ? `?assignee_id=${assignee}` : ''}`,
    30_000, // ほかのスタッフの操作も反映する
  );
  const [column, setColumn] = useState<OrderStatus>('awaiting_production');
  const [err, setErr] = useState<string | null>(null);
  const [ship, setShip] = useState<ShipForm | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  async function update(order: OrderCard, body: Record<string, unknown>) {
    setErr(null);
    try {
      await api(`/admin/production/${order.id}`, { method: 'PATCH', body: jsonBody(body), auth: token });
    } catch (e) {
      setErr(`#${order.id}: ${e instanceof Error ? e.message : '更新に失敗しました'}`);
    }
    await reload();
  }

  function move(order: OrderCard, status: OrderStatus) {
    // 発送済みへは配送情報を添える
    if (status === 'shipped' && !order.digital_only) {
      setShip({ order, carrier: '', tracking: '' });
      return;
    }
    void update(order, { status });
  }

  if (!board) {
    return (
      <View style={styles.loading}>
        {error ? <ErrorText>{error}</ErrorText> : <Text style={text.muted}>読み込み中…</Text>}
      </View>
    );
  }

  const current = board.columns.find((c) => c.status === column) ?? board.columns[0];
  const inProgress = board.columns.reduce((n, c) => n + (c.status === 'completed' ? 0 : c.orders.length), 0);
  const people = [
    { value: '', label: '全員' },
    ...(user ? [{ value: String(user.id), label: '自分の担当' }] : []),
    ...board.staff.filter((s) => s.id !== user?.id).map((s) => ({ value: String(s.id), label: s.name })),
  ];

  return (
    <>
      <FlatList
        {...listProps}
        data={current?.orders ?? []}
        keyExtractor={(o) => String(o.id)}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.accent} />}
        ListHeaderComponent={
          <View style={{ gap: space.sm, marginBottom: space.sm }}>
            <Text style={text.muted}>進行中 {inProgress} 件。◀ ▶ で工程を移します。</Text>
            <FilterBar value={assignee} options={people} onChange={setAssignee} />
            <FilterBar
              value={current?.status ?? column}
              options={board.columns.map((c) => ({ value: c.status, label: c.label, count: c.orders.length }))}
              onChange={setColumn}
            />
            {board.low_materials.length > 0 && (
              <Card tone="accent" style={{ padding: space.md }}>
                <Text style={text.small}>
                  発注点を下回っている材料: {board.low_materials.map((m) => `${m.name}（残 ${m.stock}${m.unit}）`).join('、')}
                </Text>
              </Card>
            )}
            <ErrorText>{err}</ErrorText>
          </View>
        }
        ListEmptyComponent={<Text style={[text.muted, styles.empty]}>この工程の注文はありません</Text>}
        renderItem={({ item }) => (
          <BoardCard
            order={item}
            staff={board.staff}
            open={open === item.id}
            canOpenOrder={can(user, 'orders')}
            onToggle={() => setOpen(open === item.id ? null : item.id)}
            onMove={(s) => move(item, s)}
            onPlan={(body) => update(item, body)}
          />
        )}
      />
      <ShipModal form={ship} onChange={setShip} onSubmit={(f) => { setShip(null); void update(f.order, { status: 'shipped', carrier: f.carrier, tracking_number: f.tracking }); }} />
    </>
  );
}

function BoardCard({ order: o, staff, open, canOpenOrder, onToggle, onMove, onPlan }: {
  order: OrderCard;
  staff: ProductionBoard['staff'];
  open: boolean;
  canOpenOrder: boolean;
  onToggle: () => void;
  onMove: (s: OrderStatus) => void;
  onPlan: (body: Record<string, unknown>) => Promise<void>;
}) {
  const idx = ORDER_FLOW.indexOf(o.status as (typeof ORDER_FLOW)[number]);
  const prev = idx > 0 ? ORDER_FLOW[idx - 1] : null;
  const next = idx >= 0 && idx < ORDER_FLOW.length - 1 ? ORDER_FLOW[idx + 1] : null;
  const [dueOn, setDueOn] = useState(o.due_on ?? '');
  const [dueErr, setDueErr] = useState<string | null>(null);
  useEffect(() => { setDueOn(o.due_on ?? ''); }, [o.due_on]);

  function saveDueOn() {
    const v = parseDueOn(dueOn);
    if (v === false) { setDueErr('2026-12-01 の形で入力してください'); return; }
    setDueErr(null);
    if (v !== (o.due_on ?? null)) void onPlan({ due_on: v });
  }

  return (
    <View style={[styles.card, o.overdue && { borderColor: palette.danger }]}>
      <View style={styles.cardHead}>
        {canOpenOrder ? (
          <PressableLink href={{ pathname: '/admin/orders/[id]', params: { id: String(o.id) } }} hitSlop={6}>
            <Text style={[styles.no, { color: palette.accent }]}>#{o.id} ›</Text>
          </PressableLink>
        ) : (
          <Text style={styles.no}>#{o.id}</Text>
        )}
        <Text style={[text.muted, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{o.user.name}</Text>
      </View>
      {o.items.map((i) => (
        <Text key={i.product_id} style={text.small} numberOfLines={1}>{i.is_digital ? 'データ: ' : ''}{i.name} ×{i.quantity}</Text>
      ))}
      <View style={styles.tags}>
        {o.due_on ? (
          <Text style={[styles.tag, o.overdue && styles.tagDanger]}>{o.overdue ? '納期遅れ ' : '納期 '}{o.due_on.slice(5).replace('-', '/')}</Text>
        ) : null}
        {o.service_request ? <Text style={styles.tag}>オーダーメイド</Text> : null}
        {o.digital_only ? <Text style={styles.tag}>データのみ</Text> : null}
        <Text style={[styles.tag, { marginLeft: 'auto' }]}>{o.assignee?.name ?? '未割り当て'}</Text>
      </View>

      <View style={styles.moves}>
        <MoveButton label={prev ? `◀ ${ORDER_STATUS_LABEL[prev]}` : ''} disabled={!prev} onPress={() => prev && onMove(prev)} />
        <Pressable onPress={onToggle} hitSlop={6} accessibilityState={{ expanded: open }} style={styles.toggle}>
          <Text style={styles.toggleText}>{open ? '閉じる' : o.service_request ? '依頼・担当・納期' : '担当・納期'}</Text>
        </Pressable>
        <MoveButton label={next ? `${ORDER_STATUS_LABEL[next]} ▶` : ''} disabled={!next} onPress={() => next && onMove(next)} primary />
      </View>

      {open && (
        <View style={styles.plan}>
          {o.service_request ? (
            <>
              <Text style={styles.label}>依頼 #{o.service_request.id} の内容</Text>
              <MarkdownText fontSize={14}>{o.service_request.body}</MarkdownText>
            </>
          ) : null}
          <Text style={styles.label}>製作担当</Text>
          <AssigneePicker staff={staff} value={o.assignee?.id ?? null} onChange={(v) => void onPlan({ assignee_id: v })} />
          <Field label="納期" value={dueOn} onChangeText={setDueOn} keyboardType="numbers-and-punctuation" placeholder="YYYY-MM-DD"
                 onSubmitEditing={saveDueOn} returnKeyType="done" />
          <View style={styles.planFoot}>
            <Button title="納期を保存" size="sm" variant="secondary" onPress={saveDueOn} disabled={dueOn === (o.due_on ?? '')} />
            <Text style={text.muted}>合計 {yen(o.total_cents)}</Text>
          </View>
          <ErrorText>{dueErr}</ErrorText>
        </View>
      )}
    </View>
  );
}

function MoveButton({ label, disabled, onPress, primary }: { label: string; disabled: boolean; onPress: () => void; primary?: boolean }) {
  if (disabled) return <View style={styles.move} />;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.move, styles.moveOn, primary && styles.movePrimary, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.moveText, primary && { color: palette.onAccent }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** 発送済みにするときの配送情報 */
function ShipModal({ form, onChange, onSubmit }: { form: ShipForm | null; onChange: (f: ShipForm | null) => void; onSubmit: (f: ShipForm) => void }) {
  return (
    <Modal visible={!!form} transparent animationType="fade" onRequestClose={() => onChange(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        {form && (
          <View style={styles.dialog}>
            <View style={styles.dialogHead}>
              <Text style={styles.dialogTitle}>#{form.order.id} を発送済みにする</Text>
              <Pressable onPress={() => onChange(null)} hitSlop={10} accessibilityLabel="閉じる">
                <FontAwesome name="close" size={18} color={palette.muted} />
              </Pressable>
            </View>
            <Field label="配送業者" value={form.carrier} onChangeText={(v) => onChange({ ...form, carrier: v })} placeholder="例: ヤマト運輸" autoFocus />
            <Field label="追跡番号" value={form.tracking} onChangeText={(v) => onChange({ ...form, tracking: v })}
                   keyboardType="numbers-and-punctuation" autoCapitalize="none" />
            <View style={styles.dialogActions}>
              <Button title="やめる" variant="secondary" onPress={() => onChange(null)} style={{ flex: 1 }} />
              <Button title="発送済みにする" onPress={() => onSubmit(form)} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, padding: space.lg, backgroundColor: palette.background },
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  empty: { textAlign: 'center', marginTop: space.xl },
  card: { padding: space.md, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, gap: 2 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: 4 },
  no: { fontSize: 16, fontWeight: '700', color: palette.text },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  tag: { fontSize: 11, color: palette.textSub, backgroundColor: palette.subtle, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  tagDanger: { color: palette.danger, backgroundColor: palette.dangerSoft, fontWeight: '700' },
  moves: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: palette.subtle },
  move: { flex: 1, minHeight: 36 },
  moveOn: { borderRadius: radius.sm, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  movePrimary: { backgroundColor: palette.accent, borderColor: palette.accent },
  moveText: { fontSize: 12, fontWeight: '600', color: palette.text },
  toggle: { paddingHorizontal: 6, paddingVertical: 8 },
  toggleText: { fontSize: 12, color: palette.muted },
  plan: { marginTop: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: palette.subtle },
  planFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  label: { fontSize: 13, fontWeight: '600', color: palette.textSub, marginBottom: 6 },
  backdrop: { flex: 1, justifyContent: 'center', padding: space.lg, backgroundColor: palette.scrim },
  dialog: { padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.surface },
  dialogHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dialogTitle: { fontSize: 16, fontWeight: '700', color: palette.text },
  dialogActions: { flexDirection: 'row', gap: space.sm, marginTop: space.xl },
});
