"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { api } from "@/lib/api";
import { yen } from "@/lib/format";
import type { Product, Category } from "@/lib/types";

export default function SearchPage() {
  return (
    <Suspense fallback={<p className="text-coffee-500 animate-pulse-soft">読み込み中…</p>}>
      <SearchInner />
    </Suspense>
  );
}

function SearchInner() {
  const searchParams = useSearchParams();
  const slugParam = searchParams.get("category");
  const [q, setQ] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [mode, setMode] = useState<"keyword" | "semantic">("keyword");
  const [categoryId, setCategoryId] = useState<string>("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const { data: cats } = useSWR<Category[]>("cats", () => api<Category[]>("/categories"));
  const { data: products, isLoading } = useSWR<Product[]>(
    ["search", submitted, mode, categoryId, minPrice, maxPrice],
    () => {
      if (mode === "semantic" && submitted.trim()) {
        return api<Product[]>(`/products/search?q=${encodeURIComponent(submitted)}`);
      }
      const params = new URLSearchParams();
      if (submitted) params.set("q", submitted);
      if (categoryId) params.set("category_id", categoryId);
      if (minPrice) params.set("min_price", minPrice);
      if (maxPrice) params.set("max_price", maxPrice);
      return api<Product[]>(`/products?${params.toString()}`);
    }
  );

  // ?category=<slug> で来たらカテゴリを事前選択する (slug ごとに 1 回。そのあとは利用者の選んだものを変えない)
  const [appliedSlug, setAppliedSlug] = useState<string | null>(null);
  if (appliedSlug !== slugParam && (!slugParam || cats)) {
    setAppliedSlug(slugParam);
    const c = cats?.find((x) => x.slug === slugParam);
    if (c) setCategoryId(String(c.id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">商品を探す</h1>
        <p className="text-sm text-coffee-500 mt-1">キーワードやAIセマンティック検索で、作品を探せます。</p>
      </div>
      <section className="card p-5">
        <form
          onSubmit={(e) => { e.preventDefault(); setSubmitted(q); }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[16rem]">
            <label className="field-label">キーワード / 質問</label>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="例: ホルダー / デスクまわりの小物"
                   className="input" />
          </div>
          <div>
            <label className="field-label">モード</label>
            <select value={mode} onChange={(e) => { setMode(e.target.value as "keyword" | "semantic"); setSubmitted(""); }} className="input !w-auto">
              <option value="keyword">キーワード</option>
              <option value="semantic">セマンティック (AI)</option>
            </select>
          </div>
          {mode === "keyword" && (
            <>
              <div>
                <label className="field-label">カテゴリ</label>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input !w-auto">
                  <option value="">すべて</option>
                  {cats?.filter((c) => c.active && c.slug !== "custom").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">最低価格</label>
                <input type="number" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className="input !w-24" />
              </div>
              <div>
                <label className="field-label">最高価格</label>
                <input type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="input !w-24" />
              </div>
            </>
          )}
          <button className="btn btn-primary">検索</button>
        </form>
      </section>

      <section>
        {isLoading && <p className="text-sm text-coffee-500 animate-pulse-soft">検索中…</p>}
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {products?.map((p) => (
            <li key={p.id} className="card card-interactive p-4 flex flex-col">
              <Link href={`/products/${p.id}`} className="font-semibold hover:text-caramel transition-colors">{p.name}</Link>
              <div className="text-xs text-coffee-400 mt-1 line-clamp-1">{p.tags.join(" · ")}</div>
              <div className="mt-auto pt-3 font-bold text-lg">{yen(p.price_cents)}</div>
            </li>
          ))}
        </ul>
        {products && products.length === 0 && (
          <div className="card p-10 text-center text-sm text-coffee-500">該当する商品はありません</div>
        )}
      </section>
    </div>
  );
}
