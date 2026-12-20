import { useCallback, useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, inputStyle, space } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import {
  createMcpToken, fetchMcpSettings, MCP_ACCESS, MCP_COPY, MCP_PERMISSION_LABEL, mcpConnectExample,
  revokeMcpToken, updateMcpAccess, type McpSettings,
} from '@/lib/mcp';

const fmtDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : '—');
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' });
const EXPIRY = [30, 90, 365];

/** アカウントのタブの「AI との連携」(MCP): AI からの利用・AI 連携トークン・最近の操作 */
export function McpSection() {
  const { token } = useAuth();
  const [data, setData] = useState<McpSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [permission, setPermission] = useState<'read' | 'read_write'>('read');
  const [days, setDays] = useState(90);

  const load = useCallback(() => {
    if (!token) return;
    fetchMcpSettings(token).then(setData, () => setData(null));
  }, [token]);
  useEffect(load, [load]);

  if (!data?.enabled) return null;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      load();
    } catch (e) {
      Alert.alert('エラー', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (data.demo) {
    return (
      <Card style={styles.box}>
        <Text style={styles.title}>{MCP_COPY.title}</Text>
        <Text style={styles.help}>{MCP_COPY.demo}</Text>
      </Card>
    );
  }

  const activeTokens = data.tokens.filter((t) => !t.expired).length;

  return (
    <Card style={styles.box}>
      <Text style={styles.title}>{MCP_COPY.title}</Text>
      <Text style={styles.help}>{MCP_COPY.description}</Text>
      <Text style={styles.help}>{MCP_COPY.noPayment}</Text>

      <Text style={styles.label}>AI からの利用</Text>
      <View style={styles.chips}>
        {MCP_ACCESS.map((a) => (
          <Chip key={a.value} label={a.label} active={data.access === a.value}
                onPress={() => !busy && data.access !== a.value && run(() => updateMcpAccess({ access: a.value }, token))} />
        ))}
      </View>
      {data.staff ? (
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.body}>{MCP_COPY.staffTools}</Text>
            <Text style={styles.help}>{MCP_COPY.staffToolsDescription}</Text>
          </View>
          <Switch value={data.staff_tools} disabled={busy} accessibilityLabel={MCP_COPY.staffTools}
                  onValueChange={(v) => run(() => updateMcpAccess({ staff_tools: v }, token))} />
        </View>
      ) : null}

      <Text style={styles.label}>{MCP_COPY.tokenTitle}</Text>
      <Text style={styles.help}>{MCP_COPY.tokenDescription}</Text>
      {data.tokens.map((t) => (
        <View key={t.id} style={styles.token}>
          <View style={{ flex: 1 }}>
            <Text style={styles.body}>{t.name}（{MCP_PERMISSION_LABEL[t.permission]}）</Text>
            <Text style={styles.help}>
              最後に使った日時 {fmtDateTime(t.last_used_at)} · {t.expired ? '期限切れ' : `期限 ${fmtDay(t.expires_at)}`}
            </Text>
          </View>
          <Button title="取り消す" size="sm" variant="danger" disabled={busy}
                  onPress={() => Alert.alert(MCP_COPY.revokeConfirm(t.name), undefined, [
                    { text: 'キャンセル', style: 'cancel' },
                    { text: '取り消す', style: 'destructive', onPress: () => void run(() => revokeMcpToken(t.id, token)) },
                  ])} />
        </View>
      ))}

      {created ? (
        <View style={styles.created}>
          <Text style={styles.body}>{MCP_COPY.created}</Text>
          <Text style={styles.code} selectable>{created}</Text>
          <Button title="共有（コピー・保存）" size="sm" variant="secondary" style={styles.button}
                  onPress={() => void Share.share({ message: `${created}\n\n${mcpConnectExample(data.endpoint, data.server_name, created)}` })} />
          <Button title="閉じる" size="sm" variant="secondary" style={styles.button} onPress={() => setCreated(null)} />
        </View>
      ) : activeTokens >= data.max_tokens ? (
        <Text style={styles.help}>{MCP_COPY.tooMany(data.max_tokens)}</Text>
      ) : (
        <View style={{ marginTop: space.sm, gap: space.sm }}>
          <TextInput style={inputStyle} value={name} onChangeText={setName} maxLength={50}
                     placeholder="名前 (例: Claude Code (自宅の PC))" placeholderTextColor={palette.placeholder} accessibilityLabel="トークンの名前" />
          <View style={styles.chips}>
            <Chip label="読むだけ" active={permission === 'read'} onPress={() => setPermission('read')} />
            <Chip label="読み書き" active={permission === 'read_write'} onPress={() => setPermission('read_write')} />
          </View>
          <View style={styles.chips}>
            {EXPIRY.map((d) => <Chip key={d} label={`${d} 日`} active={days === d} onPress={() => setDays(d)} />)}
          </View>
          <Button title="トークンを作る" size="sm" busy={busy} disabled={!name.trim()}
                  onPress={() => void run(async () => {
                    const res = await createMcpToken({ name: name.trim(), permission, expires_in_days: days }, token);
                    setCreated(res.token);
                    setName('');
                  })} />
        </View>
      )}
      <Text style={styles.help} selectable>接続先の URL: {data.endpoint}</Text>

      {data.oauth ? (
        <>
          <Text style={styles.label}>{MCP_COPY.oauthTitle}</Text>
          <Text style={styles.help}>{MCP_COPY.oauth(data.sso_linked)}</Text>
        </>
      ) : null}

      <Text style={styles.label}>{MCP_COPY.recentTitle}</Text>
      {data.recent_calls.length === 0 ? (
        <Text style={styles.help}>まだありません。</Text>
      ) : (
        data.recent_calls.slice(0, 20).map((c, i) => (
          <Text key={`${c.at}-${i}`} style={styles.help}>
            {fmtDateTime(c.at)}　{c.title}　{c.ok ? '成功' : `失敗 (${c.error_code ?? 'error'})`}
          </Text>
        ))
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: space.md },
  title: { fontWeight: '700', fontSize: 15, color: palette.text },
  label: { fontWeight: '600', fontSize: 14, color: palette.text, marginTop: space.lg },
  help: { fontSize: 12, lineHeight: 17, color: palette.muted, marginTop: 6 },
  body: { fontSize: 14, color: palette.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  token: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  created: { marginTop: space.md, padding: space.md, borderRadius: 8, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  code: { fontFamily: 'monospace', fontSize: 12, color: palette.text, marginTop: space.sm },
  button: { marginTop: space.sm, alignSelf: 'flex-start' },
});
