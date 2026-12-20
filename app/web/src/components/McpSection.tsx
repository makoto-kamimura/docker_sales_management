"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  createMcpToken, fetchMcpSettings, MCP_ACCESS, MCP_COPY, MCP_PERMISSION_LABEL, mcpConnectExamples,
  revokeMcpToken, updateMcpAccess, type McpSettings,
} from "@/lib/mcp";

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" });
}
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });

/** マイページの「AI との連携」(MCP): AI からの利用・AI 連携トークン・最近の操作 */
export function McpSection() {
  const { token } = useAuth();
  const [data, setData] = useState<McpSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({ name: "", permission: "read", expires_in_days: 90 });

  const load = useCallback(() => {
    if (!token) return;
    fetchMcpSettings(token).then(setData, () => setData(null));
  }, [token]);
  useEffect(load, [load]);

  if (!data?.enabled) return null;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (data.demo) {
    return (
      <section className="card p-6 space-y-2">
        <h2 className="font-semibold">{MCP_COPY.title}</h2>
        <p className="text-sm text-coffee-500">{MCP_COPY.demo}</p>
      </section>
    );
  }

  const activeTokens = data.tokens.filter((t) => !t.expired).length;

  return (
    <section className="card p-6 space-y-5">
      <div className="space-y-2">
        <h2 className="font-semibold">{MCP_COPY.title}</h2>
        <p className="text-sm text-coffee-500">{MCP_COPY.description}</p>
        <p className="text-xs text-coffee-500">{MCP_COPY.noPayment}</p>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="AI からの利用">
          <span className="text-sm font-medium mr-1">AI からの利用</span>
          {MCP_ACCESS.map((a) => (
            <button
              key={a.value}
              type="button"
              role="radio"
              aria-checked={data.access === a.value}
              className={`btn !py-1 !px-3 text-xs ${data.access === a.value ? "btn-primary" : "btn-outline"}`}
              disabled={busy}
              onClick={() => data.access !== a.value && run(() => updateMcpAccess({ access: a.value }, token))}
            >
              {a.label}
            </button>
          ))}
        </div>
        {data.staff && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={data.staff_tools}
              disabled={busy}
              onChange={(e) => run(() => updateMcpAccess({ staff_tools: e.target.checked }, token))}
            />
            <span>
              {MCP_COPY.staffTools}
              <span className="block text-xs text-coffee-500">{MCP_COPY.staffToolsDescription}</span>
            </span>
          </label>
        )}
      </div>

      <div className="space-y-2 border-t border-coffee-100 pt-4">
        <h3 className="text-sm font-semibold">{MCP_COPY.tokenTitle}</h3>
        <p className="text-xs text-coffee-500">{MCP_COPY.tokenDescription}</p>
        {data.tokens.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-coffee-500">
                <tr><th className="py-1 pr-2">名前</th><th className="pr-2">権限</th><th className="pr-2">作成日</th><th className="pr-2">最後に使った日時</th><th className="pr-2">期限</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-coffee-100">
                {data.tokens.map((t) => (
                  <tr key={t.id}>
                    <td className="py-1.5 pr-2 font-medium">{t.name}</td>
                    <td className="pr-2">{MCP_PERMISSION_LABEL[t.permission]}</td>
                    <td className="pr-2">{fmtDay(t.created_at)}</td>
                    <td className="pr-2">{fmtDateTime(t.last_used_at)}</td>
                    <td className="pr-2">{t.expired ? <span className="text-rose-600">期限切れ</span> : fmtDay(t.expires_at)}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-outline !py-0.5 !px-2 text-xs"
                        disabled={busy}
                        onClick={() => window.confirm(MCP_COPY.revokeConfirm(t.name)) && run(() => revokeMcpToken(t.id, token))}
                      >
                        取り消す
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {created ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2 text-sm">
            <p className="font-semibold text-emerald-800">{MCP_COPY.created}</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="break-all rounded bg-white px-2 py-1 text-xs">{created}</code>
              <button type="button" className="btn btn-outline !py-1 !px-3 text-xs"
                      onClick={() => navigator.clipboard.writeText(created).then(() => setCopied(true))}>
                {copied ? "コピーしました" : "コピー"}
              </button>
            </div>
            <p className="text-xs text-coffee-500">接続の例</p>
            {mcpConnectExamples(data.endpoint, data.server_name, created).map((ex) => (
              <div key={ex.name}>
                <div className="text-xs text-coffee-500">{ex.name}</div>
                <pre className="whitespace-pre-wrap break-all rounded bg-white p-2 text-xs">{ex.text}</pre>
              </div>
            ))}
            <button type="button" className="btn btn-outline !py-1 !px-3 text-xs" onClick={() => { setCreated(null); setCopied(false); }}>閉じる</button>
          </div>
        ) : activeTokens >= data.max_tokens ? (
          <p className="text-xs text-coffee-500">{MCP_COPY.tooMany(data.max_tokens)}</p>
        ) : (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const res = await createMcpToken(form, token);
                setCreated(res.token);
                setForm({ ...form, name: "" });
              });
            }}
          >
            <input className="input flex-1 min-w-[12rem] text-sm" required maxLength={50} placeholder="名前 (例: Claude Code (自宅の PC))"
                   aria-label="トークンの名前" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className="input !w-auto text-sm" aria-label="権限" value={form.permission}
                    onChange={(e) => setForm({ ...form, permission: e.target.value })}>
              <option value="read">読むだけ</option>
              <option value="read_write">読み書き</option>
            </select>
            <select className="input !w-auto text-sm" aria-label="有効期限" value={form.expires_in_days}
                    onChange={(e) => setForm({ ...form, expires_in_days: Number(e.target.value) })}>
              <option value={30}>30 日</option>
              <option value={90}>90 日</option>
              <option value={365}>365 日</option>
            </select>
            <button type="submit" className="btn btn-primary text-sm" disabled={busy}>{busy ? "作成中…" : "トークンを作る"}</button>
          </form>
        )}
        <p className="text-xs text-coffee-500">接続先の URL: <code className="break-all">{data.endpoint}</code></p>
      </div>

      {data.oauth && (
        <div className="space-y-1 border-t border-coffee-100 pt-4">
          <h3 className="text-sm font-semibold">{MCP_COPY.oauthTitle}</h3>
          <p className="text-xs text-coffee-500">{MCP_COPY.oauth(data.sso_linked)}</p>
        </div>
      )}

      <div className="space-y-2 border-t border-coffee-100 pt-4">
        <h3 className="text-sm font-semibold">{MCP_COPY.recentTitle}</h3>
        {data.recent_calls.length === 0 ? (
          <p className="text-xs text-coffee-500">まだありません。</p>
        ) : (
          <ul className="divide-y divide-coffee-100 text-xs">
            {data.recent_calls.map((c, i) => (
              <li key={`${c.at}-${i}`} className="flex gap-3 py-1.5">
                <span className="text-coffee-400 w-36 shrink-0">{fmtDateTime(c.at)}</span>
                <span className="flex-1">{c.title}</span>
                <span>{c.ok ? "成功" : <span className="text-rose-600">失敗 ({c.error_code ?? "error"})</span>}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
