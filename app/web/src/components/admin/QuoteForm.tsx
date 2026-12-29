"use client";

import { useState } from "react";
import { fmtDate, yen } from "@/lib/format";
import { estimateTotal, useLegalNotice } from "@/lib/payments";
import type { ServiceRequest } from "@/lib/types";

export type QuoteInput = { unit_price_cents: number; quantity: number; due_on: string | null };

/** オーダーメイドの見積もりの提示 (提示し直しも同じ)。お客様が承諾すると注文になり、制作ボードに載る */
export function QuoteForm({ r, onSubmit }: { r: ServiceRequest & { quote_notified_at: string | null }; onSubmit: (quote: QuoteInput) => Promise<void> }) {
  const [price, setPrice] = useState(r.quote ? String(r.quote.unit_price_cents) : "");
  const [quantity, setQuantity] = useState(String(r.quote?.quantity ?? 1));
  const [dueOn, setDueOn] = useState(r.quote?.due_on ?? "");
  const [busy, setBusy] = useState(false);
  const pricing = useLegalNotice()?.pricing;
  const subtotal = Number(price) * Number(quantity);
  const revising = r.status === "quoted" && r.quote != null;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit({ unit_price_cents: Number(price), quantity: Number(quantity), due_on: dueOn || null });
        setBusy(false);
      }}
      className="space-y-2 border-t border-coffee-100 pt-3"
    >
      <h3 className="field-label">見積もり{revising && <span className="font-normal text-coffee-400">（提示済み。お客様の承諾待ち）</span>}</h3>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>
          <span className="field-label">単価（円・税抜）</span>
          <input type="number" required min={1} max={10_000_000} step={1} value={price} onChange={(e) => setPrice(e.target.value)} className="input !w-32" />
        </label>
        <label>
          <span className="field-label">数量</span>
          <input type="number" required min={1} max={99} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input !w-20" />
        </label>
        <label>
          <span className="field-label">発送予定日（任意）</span>
          <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className="input !w-auto" />
        </label>
        <button disabled={busy || !price || !quantity} className="btn btn-primary !py-1.5">{revising ? "見積もりを更新" : "見積もりを提示"}</button>
      </div>
      <p className="text-xs text-coffee-500">
        {pricing && subtotal > 0 && <>お客様のお支払い金額（税・送料込み）: <strong className="tabular-nums">{yen(estimateTotal(subtotal, pricing))}</strong>。</>}
        上の「回答」を書き換えていれば、一緒に送ります。お客様にはメールでも知らせます。承諾されると注文になり、制作ボードに載ります。
      </p>
      {revising && (r.quote_notified_at
        ? <p role="status" className="text-xs text-coffee-500">お客様にメールで知らせました（{fmtDate(r.quote_notified_at)}）</p>
        : <p role="status" className="text-xs text-rose-600">お客様へのメールは送れていません。別の方法で知らせてください。</p>)}
    </form>
  );
}
