"use client";

import { useState } from "react";
import useSWR from "swr";
import { api, downloadAssemblyGuide, downloadModel, jsonBody } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fileSize } from "@/lib/format";
import { ROLE_LABEL, permissionLabels } from "@/lib/permissions";
import type { Address, Download } from "@/lib/types";
import { SsoSection } from "@/components/SsoSection";
import { McpSection } from "@/components/McpSection";

export default function AccountPage() {
  const { user, token } = useAuth();
  const { data: addresses, mutate } = useSWR<Address[]>(
    token ? "addresses" : null,
    () => api<Address[]>("/me/addresses", { auth: token })
  );
  const { data: downloads } = useSWR<Download[]>(
    token ? "downloads" : null,
    () => api<Download[]>("/downloads", { auth: token })
  );
  const [form, setFormState] = useState<Partial<Address>>({ label: "self", is_default: true });
  const [err, setErr] = useState<string | null>(null);
  const [dlErr, setDlErr] = useState<string | null>(null);

  // 入力を変えたら、前の失敗の文言を消す
  const setForm = (next: Partial<Address>) => {
    setFormState(next);
    setErr(null);
  };

  if (!user) return <p className="card p-6 text-sm text-coffee-500">ログインが必要です。</p>;

  async function addAddress(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/me/addresses", { method: "POST", body: jsonBody(form), auth: token });
      mutate();
      setForm({ label: "self", is_default: true });
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : String(e2));
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <section className="card p-6">
        <div className="flex items-center gap-4 mb-4">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-coffee-700 to-espresso text-xl font-bold text-coffee-50 shadow-soft">
            {user.name?.slice(0, 1) || "?"}
          </span>
          <div>
            <h1 className="text-xl font-bold">{user.name}</h1>
            <p className="text-sm text-coffee-500">{user.email}</p>
          </div>
          <span className="badge badge-accent ml-auto">
            {ROLE_LABEL[user.role] ?? user.role}
            {user.role === "staff" && user.permissions?.length > 0 && ` (${permissionLabels(user.permissions)})`}
          </span>
        </div>
      </section>

      <SsoSection />

      <McpSection />

      {downloads && downloads.length > 0 && (
        <section className="card p-6 space-y-3">
          <h2 className="font-semibold">購入済みデジタルデータ</h2>
          <ul className="divide-y divide-coffee-100">
            {downloads.map((d) => (
              <li key={d.product_id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{d.name}</div>
                  <div className="text-xs text-coffee-400">
                    {[d.file_format, fileSize(d.byte_size), d.license].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {d.has_assembly && (
                  <button
                    onClick={() => { setDlErr(null); downloadAssemblyGuide(d.product_id, token).catch((e) => setDlErr(e instanceof Error ? e.message : String(e))); }}
                    className="btn btn-outline !py-1 !px-3 text-xs"
                  >
                    📄 説明書
                  </button>
                )}
                <button
                  onClick={() => { setDlErr(null); downloadModel(d.product_id, token).catch((e) => setDlErr(e instanceof Error ? e.message : String(e))); }}
                  className="btn btn-outline !py-1 !px-3 text-xs"
                >
                  ⬇ ダウンロード
                </button>
              </li>
            ))}
          </ul>
          {dlErr && <p className="text-sm text-rose-600">{dlErr}</p>}
        </section>
      )}

      <section className="card p-6 space-y-4">
        <h2 className="font-semibold">住所</h2>
        <ul className="space-y-2">
          {addresses?.map((a) => (
            <li key={a.id} className="rounded-xl border border-coffee-100 bg-coffee-50/40 p-3.5 text-sm">
              <div className="font-medium flex items-center gap-2">{a.recipient} {a.is_default && <span className="badge badge-success">既定</span>}</div>
              <div className="text-coffee-600 mt-0.5">〒{a.postal_code} {a.prefecture}{a.city}{a.line1}{a.line2 ?? ""}</div>
            </li>
          ))}
          {addresses && addresses.length === 0 && <li className="text-sm text-coffee-500">登録された住所はありません</li>}
        </ul>

        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-caramel hover:underline list-none select-none">
            + 新しい住所を追加
          </summary>
          <form onSubmit={addAddress} className="grid grid-cols-2 gap-3 mt-4 text-sm">
            <input placeholder="宛名" required value={form.recipient ?? ""} onChange={(e) => setForm({ ...form, recipient: e.target.value })} className="input col-span-2" />
            <input placeholder="郵便番号 (100-0001)" required value={form.postal_code ?? ""} onChange={(e) => setForm({ ...form, postal_code: e.target.value })} className="input" />
            <input placeholder="都道府県" required value={form.prefecture ?? ""} onChange={(e) => setForm({ ...form, prefecture: e.target.value })} className="input" />
            <input placeholder="市区町村" required value={form.city ?? ""} onChange={(e) => setForm({ ...form, city: e.target.value })} className="input col-span-2" />
            <input placeholder="住所1" required value={form.line1 ?? ""} onChange={(e) => setForm({ ...form, line1: e.target.value })} className="input col-span-2" />
            <input placeholder="住所2" value={form.line2 ?? ""} onChange={(e) => setForm({ ...form, line2: e.target.value })} className="input col-span-2" />
            <input placeholder="電話" value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input col-span-2" />
            {err && <p className="text-rose-600 col-span-2">{err}</p>}
            <button className="btn btn-primary col-span-2">追加</button>
          </form>
        </details>
      </section>
    </div>
  );
}
