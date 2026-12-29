"use client";

// オーダーメイドの見積もりを承諾して注文する
import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { AddressPicker, AmountRows, OrderTerms, PaymentPicker } from "@/components/checkout";
import { LoadError } from "@/components/LoadError";
import { RequestBody } from "@/components/RequestBody";
import { api, jsonBody } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { yen } from "@/lib/format";
import { loginHref } from "@/lib/nextPath";
import { continueAfterOrder, useCardEnabled } from "@/lib/payments";
import type { Address, Order, PaymentKind, ServiceRequest } from "@/lib/types";

export default function AcceptQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { token } = useAuth();
  const router = useRouter();
  const { data: r, error, mutate } = useSWR<ServiceRequest>(token ? `service_request-${id}` : null,
    () => api<ServiceRequest>(`/service_requests/${id}`, { auth: token }));
  const { data: addresses } = useSWR<Address[]>(token ? "addr-check" : null, () => api<Address[]>("/me/addresses", { auth: token }));
  const [addressId, setAddressId] = useState("");
  const cardEnabled = useCardEnabled();
  const [payment, setPayment] = useState<PaymentKind>("card");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const paymentKind: PaymentKind = cardEnabled ? payment : "transfer";

  async function accept() {
    if (!r?.quote) return;
    setBusy(true); setErr(null);
    let order: Pick<Order, "id" | "card_payable">;
    try {
      order = await api(`/service_requests/${id}/order`, {
        method: "POST",
        // total_cents: 画面で確認した合計。見積もりが更新されていたら API が断る
        body: jsonBody({ address_id: Number(addressId || addresses?.[0]?.id), payment_kind: paymentKind, total_cents: r.quote.total_cents }),
        auth: token,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "エラー");
      setBusy(false);
      mutate(); // 更新された見積もりを出し直す
      return;
    }
    await continueAfterOrder(order, token, router.push);
  }

  // 見積もりのメールのリンクから、ログインしていない状態で開くことがある
  if (!token) {
    return (
      <div className="card p-6 space-y-3 text-sm max-w-2xl">
        <p className="text-coffee-500">見積もりの確認には、ログインが必要です。</p>
        <Link href={loginHref(`/requests/${id}/order`)} className="btn btn-primary">ログインして見積もりを確認する</Link>
      </div>
    );
  }
  if (error && !r) return <LoadError error={error} onRetry={() => mutate()} />;
  if (!r || !addresses) return <p className="text-coffee-500 animate-pulse-soft">読み込み中…</p>;
  if (!r.acceptable || !r.quote) {
    return (
      <div className="card p-6 space-y-3 text-sm max-w-2xl">
        <p>{r.status === "ordered" ? "この見積もりは注文済みです。" : "この依頼には、注文できる見積もりがありません。"}</p>
        {r.status === "ordered" && r.order_id
          ? <Link href={`/orders/${r.order_id}`} className="text-caramel hover:underline">注文 #{r.order_id} を見る →</Link>
          : <Link href="/requests" className="text-caramel hover:underline">問い合わせ・依頼へ →</Link>}
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <Link href="/requests" className="text-xs text-coffee-500 hover:text-caramel">← 問い合わせ・依頼</Link>
        <h1 className="text-2xl font-bold mt-1">見積もりの確認とご注文</h1>
      </div>

      <section className="card p-5 text-sm space-y-3">
        <h2 className="font-semibold">制作の内容</h2>
        <RequestBody body={r.body} />
        {r.reply && (
          <div className="rounded-lg border border-coffee-100 bg-coffee-50 p-3">
            <div className="text-xs font-semibold text-coffee-500 mb-1">ショップからの回答</div>
            <p className="whitespace-pre-line text-coffee-800">{r.reply}</p>
          </div>
        )}
      </section>

      <AddressPicker addresses={addresses} value={addressId} onChange={setAddressId} />

      <section className="card p-5 text-sm">
        <h2 className="font-semibold mb-3">お見積もり</h2>
        <div className="flex justify-between py-2">
          <span>{r.subject || "オーダーメイド制作"} <span className="text-coffee-400">{yen(r.quote.unit_price_cents)} × {r.quote.quantity}</span></span>
          <span className="tabular-nums">{yen(r.quote.subtotal_cents)}</span>
        </div>
        <AmountRows amounts={r.quote} />
      </section>

      {cardEnabled && <PaymentPicker value={payment} onChange={setPayment} />}
      <OrderTerms paymentKind={paymentKind} physical dueOn={r.quote.due_on} />

      {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
      <button onClick={accept} disabled={busy || addresses.length === 0} className="btn btn-primary w-full !py-3 text-base">
        {busy ? "処理中…" : paymentKind === "card" ? "この見積もりで注文を確定し、カードで支払う" : "この見積もりで注文を確定する"}
      </button>
    </div>
  );
}
