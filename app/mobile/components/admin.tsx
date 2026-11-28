/**
 * 管理の画面 (注文・制作ボード・問い合わせ・投げ銭) の共通の部品。
 * 可否は常に API が判定する。ここでの権限の確認は、使えない画面を出さないためだけのもの
 */
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { Button, Centered, Chip, LoginRequired, radius, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import type { AdminTip, StaffUser } from '@/lib/adminTypes';
import { api, apiOriginUrl, jsonBody } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { can, isStaff, type Permission } from '@/lib/permissions';

/** 権限のある人にだけ中身を出す */
export function AdminGate({ permission, children }: { permission: Permission | 'admin'; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Centered loading />;
  if (!user) return <LoginRequired message="管理の画面を使うには、スタッフのアカウントでログインしてください。" />;
  if (!can(user, permission)) {
    return (
      <Centered>
        <Text style={[text.body, { textAlign: 'center' }]}>この画面を使う権限がありません。</Text>
        <Text style={[text.muted, { textAlign: 'center' }]}>権限は管理者が Web の「設定 › スタッフ権限」で付けます。</Text>
      </Centered>
    );
  }
  return <>{children}</>;
}

/**
 * 管理の API を読む。画面に戻ってきたときと、path が変わったとき (絞り込み) に取り直す。
 * intervalMs を渡すと、画面を開いているあいだ定期的に取り直す (ほかのスタッフの操作を反映する)
 */
export function useAdminData<T>(path: string | null, intervalMs?: number) {
  const { token } = useAuth();
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token || !path) return;
    try {
      setData(await api<T>(path, { auth: token }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込めませんでした');
    }
  }, [token, path]);

  useFocusEffect(useCallback(() => {
    load();
    if (!intervalMs) return undefined;
    const timer = setInterval(load, intervalMs);
    return () => clearInterval(timer);
  }, [load, intervalMs]));

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { data, error, reload: load, refresh, refreshing, token };
}

/** 横にスクロールする絞り込みの選択肢 */
export function FilterBar<V extends string>({ value, options, onChange }: {
  value: V;
  options: { value: V; label: string; count?: number }[];
  onChange: (v: V) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filter}>
      {options.map((o) => (
        <Chip key={o.value || 'all'} label={o.count != null ? `${o.label} ${o.count}` : o.label} active={value === o.value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

type BadgeTone = 'accent' | 'success' | 'muted' | 'danger';

export function Badge({ label, tone = 'accent' }: { label: string; tone?: BadgeTone }) {
  return <Text style={[styles.badge, badgeTone[tone]]}>{label}</Text>;
}

/** 注文のステータスの色 (Web の orderStatusBadge と同じ分け方) */
export function orderTone(status: string): BadgeTone {
  if (status === 'completed' || status === 'shipped') return 'success';
  if (status === 'cancelled') return 'muted';
  return 'accent';
}

/** 問い合わせのステータスの色 (Web の requestStatusBadge と同じ分け方) */
export function requestTone(status: string): BadgeTone {
  if (['completed', 'answered', 'closed'].includes(status)) return 'success';
  if (status === 'cancelled') return 'muted';
  return 'accent';
}

/** 製作担当の選択 (未割り当て + 制作権限を持つスタッフ) */
export function AssigneePicker({ staff, value, onChange }: { staff: StaffUser[]; value: number | null; onChange: (id: number | null) => void }) {
  return (
    <View style={styles.chips}>
      <Chip label="未割り当て" active={value === null} onPress={() => onChange(null)} />
      {staff.map((s) => <Chip key={s.id} label={s.name} active={value === s.id} onPress={() => onChange(s.id)} />)}
    </View>
  );
}

/** 納期の入力 (YYYY-MM-DD)。空にすると納期を外す。正しくなければ null を返す */
export function parseDueOn(v: string): string | null | false {
  const s = v.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) return false;
  return s;
}

/** 店舗側の投げ銭の操作 (入金確認 / 取り消し / 入金待ちに戻す)。Web の TipActions と同じ */
export function TipActions({ tip, token, onDone }: { tip: Pick<AdminTip, 'id' | 'status' | 'amount_cents'>; token: string | null; onDone: () => void }) {
  const [busy, setBusy] = useState(false);

  async function update(status: string) {
    setBusy(true);
    try {
      await api(`/admin/tips/${tip.id}`, { method: 'PATCH', body: jsonBody({ status }), auth: token });
      onDone();
    } catch (e) {
      Alert.alert('更新できませんでした', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }
  const confirm = (title: string, label: string, status: string) =>
    Alert.alert(title, undefined, [
      { text: 'やめる', style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => void update(status) },
    ]);

  if (tip.status === 'pending') {
    return (
      <View style={styles.actions}>
        <Button title="入金確認" size="sm" onPress={() => update('paid')} busy={busy} />
        <Button title="取り消し" size="sm" variant="secondary" disabled={busy} onPress={() => confirm('この投げ銭を取り消しますか？', '取り消す', 'cancelled')} />
      </View>
    );
  }
  return (
    <View style={styles.actions}>
      <Button title="入金待ちに戻す" size="sm" variant="secondary" disabled={busy} onPress={() => confirm('入金待ちに戻しますか？', '戻す', 'pending')} />
    </View>
  );
}

/** 押すと開く行 (管理のメニュー) */
export function MenuRow({ title, note, onPress, external }: { title: string; note?: string; onPress: () => void; external?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole={external ? 'link' : 'button'} style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuTitle}>{title}</Text>
        {note ? <Text style={text.muted}>{note}</Text> : null}
      </View>
      <Text style={styles.menuArrow}>{external ? '↗' : '›'}</Text>
    </Pressable>
  );
}

/**
 * アカウントのタブの「管理」の欄 (スタッフ・管理者だけ)。
 * アプリでは外出先で使う操作 (注文・制作ボード・問い合わせ・投げ銭) だけを持ち、ほかは Web の管理画面で行う
 */
export function AdminMenu() {
  const { user } = useAuth();
  if (!isStaff(user)) return null;
  return (
    <View style={styles.menu}>
      <Text style={styles.menuHead}>管理</Text>
      {can(user, 'production') && <MenuRow title="制作ボード" note="工程を進める・担当と納期" onPress={() => router.push('/admin/production')} />}
      {can(user, 'orders') && (
        <>
          <MenuRow title="注文管理" note="ステータス変更・発送" onPress={() => router.push('/admin/orders')} />
          <MenuRow title="問い合わせ対応" note="回答・ステータス" onPress={() => router.push('/admin/requests')} />
          <MenuRow title="投げ銭" note="入金確認" onPress={() => router.push('/admin/tips')} />
        </>
      )}
      <MenuRow title="Web の管理画面を開く" note="商品・材料・3Dモデル・売上・設定など" external
               onPress={() => void WebBrowser.openBrowserAsync(apiOriginUrl('/admin'))} />
    </View>
  );
}

const badgeTone: Record<BadgeTone, object> = {
  accent: { color: palette.accent, backgroundColor: palette.accentSoft },
  success: { color: palette.success, backgroundColor: palette.successSoft },
  muted: { color: palette.muted, backgroundColor: palette.subtle },
  danger: { color: palette.danger, backgroundColor: palette.dangerSoft },
};

const styles = StyleSheet.create({
  filter: { gap: 6, paddingVertical: 2, paddingRight: space.lg },
  badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden', alignSelf: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  menu: { marginTop: space.md, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' },
  menuHead: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm, fontSize: 13, fontWeight: '700', color: palette.muted, letterSpacing: 0.5 },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line,
  },
  menuTitle: { fontSize: 15, fontWeight: '600', color: palette.text },
  menuArrow: { fontSize: 18, color: palette.placeholder },
});
