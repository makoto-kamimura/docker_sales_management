"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { LoadError } from "@/components/LoadError";
import { MarkdownField } from "@/components/MarkdownField";
import { appendImages, IDEA_IMAGE_ACCEPT, IDEA_MAX_IMAGES, IDEA_STATUSES, ideaBadge } from "@/lib/ideas";
import type { Idea, IdeaStatus } from "@/lib/adminTypes";

// アイデア一覧 (制作権限): 3Dプリントで作りたいものを、データを作る前からメモと画像で貯めておく
export default function IdeasPage() {
  const { token } = useAuth();
  const { data: ideas, error, mutate } = useSWR<Idea[]>(
    token ? "admin-ideas" : null,
    () => api<Idea[]>("/admin/ideas", { auth: token })
  );
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<IdeaStatus | "">("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    const images = body.getAll("images[]").filter((f): f is File => f instanceof File && f.size > 0);
    body.delete("images[]");
    setErr(null);
    setBusy(true);
    try {
      await appendImages(body, "images[]", images);
      await api<Idea>("/admin/ideas", { method: "POST", body, auth: token });
      await mutate();
      // 登録したものが必ず見えるように、絞り込みも戻す
      setOpen(false);
      setStatus("");
      setQ("");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "登録に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  if (error && !ideas) return <LoadError error={error} onRetry={() => mutate()} />;
  if (!ideas) return <p className="text-coffee-500 animate-pulse-soft">読み込み中…</p>;

  const keyword = q.trim().toLowerCase();
  const shown = ideas.filter((i) => (!status || i.status === status) && `${i.name}\n${i.body}`.toLowerCase().includes(keyword));
  const filters: { key: IdeaStatus | ""; label: string; count: number }[] = [
    { key: "", label: "すべて", count: ideas.length },
    ...IDEA_STATUSES.map((s) => ({ key: s.key, label: s.label, count: ideas.filter((i) => i.status === s.key).length })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">アイデア</h1>
          <p className="mt-1 text-sm text-coffee-500">3Dプリントで作りたいものをメモと画像で貯めておき、ファイルができたら3Dモデルにします。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="名前・メモで絞り込み" aria-label="名前・メモで絞り込み"
                 className="input !w-48" />
          <button type="button" onClick={() => { setOpen((v) => !v); setErr(null); }} className="btn btn-primary">
            {open ? "閉じる" : "＋ アイデアを登録"}
          </button>
        </div>
      </div>

      {open && (
        <form onSubmit={create} className="card space-y-3 p-5">
          <label className="block">
            <span className="field-label">名前 *</span>
            <input name="name" required autoFocus className="input" placeholder="例: 机の縁に付けるケーブルホルダー" />
          </label>
          <MarkdownField name="body" label="メモ" rows={5} placeholder="サイズ・素材・色・参考の URL など" />
          <label className="block">
            <span className="field-label">画像 (ラフ・参考の写真。複数選択可、{IDEA_MAX_IMAGES} 枚まで)</span>
            <input type="file" name="images[]" multiple accept={IDEA_IMAGE_ACCEPT} className="input text-xs" />
          </label>
          {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <button disabled={busy} className="btn btn-primary">{busy ? "登録中…" : "登録する"}</button>
        </form>
      )}

      <div role="group" aria-label="ステータスで絞り込み" className="flex flex-wrap gap-1.5 text-sm">
        {filters.map((f) => (
          <button key={f.key} type="button" onClick={() => setStatus(f.key)} aria-pressed={status === f.key}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${status === f.key ? "bg-espresso text-coffee-50" : "text-coffee-700 hover:bg-coffee-100"}`}>
            {f.label} <span className="text-xs opacity-70">{f.count}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="card p-10 text-center text-sm text-coffee-500">
          {ideas.length === 0 ? "まだアイデアがありません。「アイデアを登録」から追加してください。" : "該当するアイデアはありません"}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i) => (
            <li key={i.id}>
              <Link href={`/admin/ideas/${i.id}`} className="card card-interactive block h-full overflow-hidden">
                {i.images[0] && <img src={i.images[0].url} alt="" className="aspect-[4/3] w-full bg-coffee-50 object-cover" />}
                <div className="space-y-1.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words font-semibold">{i.name}</span>
                    <span className={`badge shrink-0 ${ideaBadge(i.status)}`}>{i.status_label}</span>
                  </div>
                  {i.body && <p className="line-clamp-3 whitespace-pre-line break-words text-sm text-coffee-600">{i.body}</p>}
                  <div className="text-xs text-coffee-500">
                    {i.images.length > 0 && `画像 ${i.images.length} · `}更新 {fmtDate(i.updated_at)}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
