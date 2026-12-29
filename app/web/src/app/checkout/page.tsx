"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { AddressPicker, AmountRows, OrderTerms, PaymentPicker } from "@/components/checkout";
import { api, jsonBody } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { yen } from "@/lib/format";
import { continueAfterOrder, useCardEnabled } from "@/lib/payments";
import type { Address, Cart, Order, PaymentKind } from "@/lib/types";

export default function CheckoutPage() {
  const { token } = useAuth();
  const router = useRouter();
  const { data: cart } = useSWR<Cart>(token ? "cart-check" : null, () => api<Cart>("/cart", { auth: token }));
  const { data: addresses } = useSWR<Address[]>(token ? "addr-check" : null, () => api<Address[]>("/me/addresses", { auth: token }));
  const [addressId, setAddressId] = useState<string>("");
  const cardEnabled = useCardEnabled();
  const [payment, setPayment] = useState<PaymentKind>("card");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // 0円の注文 (無料配布だけ) は支払いがない
  const free = cart?.subtotal_cents === 0;
  const paymentKind: PaymentKind = cardEnabled && !free ? payment : "transfer";

  async function placeOrder() {
    setBusy(true); setErr(null);
    let order: Order;
    try {
      order = await api<Order>("/orders", {
        method: "POST",
        // デジタル商品のみの注文は配送先なし
        body: jsonBody({
          payment_kind: paymentKind,
          ...(cart?.requires_shipping ? { address_id: Number(addressId || addresses?.[0]?.id) } : {}),
        }),
        auth: token,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "エラー");
      setBusy(false);
      return;
    }
    await continueAfterOrder(order, token, router.push);
  }

  if (!token) return <p className="card p-6 text-sm text-coffee-500">ログインが必要です。</p>;
  if (!cart || !addresses) return <p className="text-coffee-500 animate-pulse-soft">読み込み中…</p>;

  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-2xl font-bold">ご注文確認</h1>

      {cart.requires_shipping ? (
        <AddressPicker addresses={addresses} value={addressId} onChange={setAddressId} />
      ) : (
        <section className="card p-5 text-sm">
          <h2 className="font-semibold mb-1">お届け方法</h2>
          <p className="text-coffee-600">ダウンロード (配送なし・送料無料)。お支払い確認後、注文詳細からダウンロードできます。</p>
        </section>
      )}

      <section className="card p-5 text-sm">
        <h2 className="font-semibold mb-3">明細</h2>
        <ul className="divide-y divide-coffee-100">
          {cart.items.map((i) => (
            <li key={i.id} className="flex justify-between py-2">
              <span>{i.name} <span className="text-coffee-400">{i.is_digital ? "(データ)" : `× ${i.quantity}`}</span></span>
              <span className="tabular-nums">{yen(i.line_total_cents)}</span>
            </li>
          ))}
        </ul>
        <AmountRows amounts={cart} />
      </section>

      {cardEnabled && !free && <PaymentPicker value={payment} onChange={setPayment} />}
      <OrderTerms paymentKind={paymentKind} free={free} physical={cart.requires_shipping} digital={cart.items.some((i) => i.is_digital)} />

      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button onClick={placeOrder} disabled={busy || cart.items.length === 0 || (cart.requires_shipping && addresses.length === 0)}
              className="btn btn-primary w-full !py-3 text-base">
        {busy ? "処理中…" : paymentKind === "card" ? "上記の内容で注文を確定し、カードで支払う" : "上記の内容で注文を確定する"}
      </button>
    </div>
  );
}
