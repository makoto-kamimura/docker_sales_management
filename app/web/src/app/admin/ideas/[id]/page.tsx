"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR, { useSWRConfig } from "swr";
import { api, jsonBody } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { LoadError } from "@/components/LoadError";
import { MarkdownField } from "@/components/MarkdownField";
import { CategorizedFileInputs, takeCategorizedFiles } from "@/components/model-assets/CategorizedFileInputs";
import { appendImages, IDEA_IMAGE_ACCEPT, IDEA_MAX_IMAGES, IDEA_STATUSES, ideaBadge } from "@/lib/ideas";
import { MODEL_KINDS } from "@/lib/modelKinds";
import type { Idea } from "@/lib/adminTypes";

// アイデア詳細 (制作権限): メモ・画像・ステータスの編集と、3Dモデルにする操作
export default function IdeaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { token } = useAuth();
  const router = useRouter();
  const base = `/admin/ideas/${id}`;
  const { mutate: mutateCache } = useSWRConfig();
  const { data: idea, error, mutate } = useSWR<Idea>(token ? ["admin-idea", id] : null, () => api<Idea>(base, { auth: token }));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // 実行中の操作

  /** 更新 API を呼び、返ってきた最新の内容で画面を置き換える */
  async function run(key: string, call: () => Promise<Idea | void>) {
    setErr(null);
    setBusy(key);
    try {
      const updated = await call();
      if (updated) await mutate(updated, { revalidate: false });
      void mutateCache("admin-ideas"); // 一覧に戻ったときに古い内容を出さない
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "エラーが発生しました");
      return false;
    } finally {
      setBusy(null);
    }
  }

  const patch = (key: string, body: object) =>
    run(key, () => api<Idea>(base, { method: "PATCH", body: jsonBody(body), auth: token }));

  async function addImages(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    await run("images", async () => {
      const data = new FormData();
      await appendImages(data, "files[]", files);
      return api<Idea>(`${base}/images`, { method: "POST", body: data, auth: token });
    });
    input.value = "";
  }

  async function convert(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!takeCategorizedFiles(data)) {
      setErr("3Dモデルのファイルを1つ以上選択してください");
      return;
    }
    await run("convert", () => api<Idea>(`${base}/convert`, { method: "POST", body: data, auth: token }));
  }

  async function destroy(name: string) {
    if (!window.confirm(`「${name}」を削除しますか？\nメモと画像が削除されます。このアイデアから作った3Dモデルは残ります。`)) return;
    if (await run("delete", () => api<void>(base, { method: "DELETE", auth: token }))) router.push("/admin/ideas");
  }

  if (error && !idea) return <LoadError error={error} onRetry={() => mutate()} />;
  if (!idea) return <p className="text-coffee-500 animate-pulse-soft">読み込み中…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/ideas" className="text-sm text-coffee-500 hover:text-caramel">← アイデア一覧</Link>
          <h1 className="mt-1 break-words text-2xl font-bold">{idea.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-coffee-500">
            <span className={`badge ${ideaBadge(idea.status)}`}>{idea.status_label}</span>
            <span>更新 {fmtDate(idea.updated_at)}{idea.created_by && ` · 登録 ${idea.created_by.name}`}</span>
          </div>
        </div>
        {!idea.model_asset && (
          <label className="flex items-center gap-2 text-sm">
            <span className="field-label !mb-0">ステータス</span>
            <select value={idea.status} disabled={busy === "status"} onChange={(e) => patch("status", { status: e.target.value })}
                    className="input !w-auto">
              {IDEA_STATUSES.filter((s) => s.key !== "modeled").map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
        )}
      </div>

      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      <section className="card p-5">
        {/* 保存した内容が変わったら入力欄を作り直す (画像・ステータスの変更では書きかけを消さない) */}
        <form key={`${idea.name}|${idea.body}`} className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void patch("info", { name: f.get("name"), body: f.get("body") });
              }}>
          <label className="block">
            <span className="field-label">名前 *</span>
            <input name="name" required defaultValue={idea.name} className="input" />
          </label>
          <MarkdownField name="body" label="メモ" rows={10} defaultValue={idea.body} placeholder="サイズ・素材・色・参考の URL など" />
          <button disabled={busy === "info"} className="btn btn-primary">{busy === "info" ? "保存中…" : "保存する"}</button>
        </form>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">画像 <span className="text-xs font-normal text-coffee-400">{idea.images.length} / {IDEA_MAX_IMAGES}</span></h2>
        {idea.images.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {idea.images.map((image, n) => (
              <li key={image.id} className="space-y-1">
                <a href={image.url} target="_blank" rel="noopener noreferrer">
                  <img src={image.url} alt={`${idea.name} の画像 ${n + 1}`} className="aspect-[4/3] w-full rounded-lg border border-coffee-100 bg-coffee-50 object-contain" />
                </a>
                <button type="button" disabled={busy !== null} aria-label={`画像 ${n + 1} を削除`} className="text-xs text-red-600 hover:underline"
                        onClick={() => {
                          if (window.confirm("この画像を削除しますか？")) void run("images", () => api<Idea>(`${base}/images/${image.id}`, { method: "DELETE", auth: token }));
                        }}>
                  削除
                </button>
              </li>
            ))}
          </ul>
        )}
        {idea.images.length < IDEA_MAX_IMAGES && (
          <label className="block">
            <span className="field-label">{busy === "images" ? "更新中…" : "画像を追加 (ラフ・参考の写真。複数選択可)"}</span>
            <input type="file" multiple accept={IDEA_IMAGE_ACCEPT} disabled={busy !== null} onChange={(e) => void addImages(e.currentTarget)}
                   className="input text-xs" />
          </label>
        )}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">3Dモデルにする</h2>
        {idea.model_asset ? (
          <p className="text-sm text-coffee-600">
            3Dモデル「<Link href={`${MODEL_KINDS.model.path}/${idea.model_asset.id}`} className="text-caramel hover:underline">{idea.model_asset.name}</Link>」にしました。
            版・写真・組み立て方法・販売は3Dモデルの画面で管理します。
          </p>
        ) : (
          <form key={`${idea.name}|${idea.body}`} onSubmit={convert} className="space-y-3">
            <p className="text-sm text-coffee-500">ファイルを初版として3Dモデルに登録します。登録しただけでは販売されません。画像は引き継がれません。</p>
            <fieldset>
              <legend className="field-label">ファイル * (どれか1つ以上。複数選択可。{MODEL_KINDS.model.formats}、合計 100MB まで)</legend>
              <CategorizedFileInputs accept={MODEL_KINDS.model.accept} />
            </fieldset>
            <label className="block">
              <span className="field-label">3Dモデルの名前 *</span>
              <input name="name" required defaultValue={idea.name} className="input" />
            </label>
            <label className="block">
              <span className="field-label">3Dモデルの説明 (販売するとショップの商品説明になります。社内向けのメモは消してください)</span>
              <textarea name="description" rows={4} defaultValue={idea.body} className="input" />
            </label>
            <button disabled={busy === "convert"} className="btn btn-primary">{busy === "convert" ? "アップロード中…" : "3Dモデルにする"}</button>
          </form>
        )}
      </section>

      <button type="button" disabled={busy === "delete"} onClick={() => void destroy(idea.name)} className="text-sm text-red-600 hover:underline">
        このアイデアを削除
      </button>
    </div>
  );
}
