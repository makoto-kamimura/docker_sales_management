"use client";

// 注文を確定する画面の部品。カートからの注文 (/checkout) と、オーダーメイドの見積もりの承諾 (/requests/[id]/order) で共通

import { yen } from "@/lib/format";
import { useLegalNotice } from "@/lib/payments";
import type { Address, PaymentKind } from "@/lib/types";

/** お届け先。住所がなければ登録を案内する */
export function AddressPicker({ addresses, value, onChange }: { addresses: Address[]; value: string; onChange: (id: string) => void }) {
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-3">お届け先</h2>
      {addresses.length === 0 ? (
        <p className="text-sm">先に <a href="/account" className="text-caramel hover:underline">住所を登録</a> してください。</p>
      ) : (
        <select value={value || String(addresses[0].id)} onChange={(e) => onChange(e.target.value)} aria-label="お届け先" className="input">
          {addresses.map((a) => (
            <option key={a.id} value={a.id}>{a.recipient} - {a.prefecture}{a.city}{a.line1}</option>
          ))}
        </select>
      )}
    </section>
  );
}

export type Amounts = { subtotal_cents: number; tax_cents: number; shipping_cents: number; total_cents: number };

/** 小計・消費税・送料・お支払い金額 */
export function AmountRows({ amounts }: { amounts: Amounts }) {
  return (
    <dl className="border-t border-coffee-100 mt-2 pt-3 space-y-1">
      <div className="flex justify-between text-coffee-600"><dt>小計</dt><dd className="tabular-nums">{yen(amounts.subtotal_cents)}</dd></div>
      <div className="flex justify-between text-coffee-600"><dt>消費税</dt><dd className="tabular-nums">{yen(amounts.tax_cents)}</dd></div>
      <div className="flex justify-between text-coffee-600"><dt>送料</dt><dd className="tabular-nums">{yen(amounts.shipping_cents)}</dd></div>
      <div className="flex justify-between font-bold text-base pt-1"><dt>お支払い金額（税込）</dt><dd className="tabular-nums">{yen(amounts.total_cents)}</dd></div>
    </dl>
  );
}

/** お支払い方法 (カード / 振込など)。カード決済が使えるときだけ出す */
export function PaymentPicker({ value, onChange }: { value: PaymentKind; onChange: (kind: PaymentKind) => void }) {
  return (
    <section className="card p-5 text-sm">
      <h2 className="font-semibold mb-3">お支払い方法</h2>
      <div className="space-y-2" role="radiogroup" aria-label="お支払い方法">
        {([
          ["card", "クレジットカード", "決済サービス (Stripe) の画面でカード情報を入力します。カード情報はこのサイトには保存しません。"],
          ["transfer", "銀行振込など", "ご注文後にショップからお支払い方法をご連絡します。入金を確認してから制作・発送します。"],
        ] as const).map(([kind, label, note]) => (
          <label key={kind} className={`flex gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
            value === kind ? "border-caramel bg-caramel/5" : "border-coffee-100 hover:border-coffee-200"}`}>
            <input type="radio" name="payment" value={kind} checked={value === kind}
                   onChange={() => onChange(kind)} className="mt-1 accent-caramel" />
            <span>
              <span className="font-medium">{label}</span>
              <span className="block text-xs text-coffee-500 mt-0.5">{note}</span>
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}

/** 注文の最終確認 (支払時期・お届け時期・返品の条件)。README の 8.2 節 */
export function OrderTerms({ paymentKind, free = false, physical, digital = false, dueOn }: {
  paymentKind: PaymentKind;
  free?: boolean;
  physical: boolean;
  digital?: boolean;
  dueOn?: string | null; // 見積もりの発送予定日
}) {
  const notice = useLegalNotice();
  return (
    <section className="card p-5 text-sm space-y-3" aria-labelledby="confirm-heading">
      <h2 id="confirm-heading" className="font-semibold">ご注文前にご確認ください</h2>
      <dl className="space-y-3">
        {!free && (
          <div>
            <dt className="text-xs font-semibold text-coffee-500">お支払い時期</dt>
            <dd className="mt-0.5">
              {paymentKind === "card"
                ? "ご注文の確定後に表示される決済画面で、クレジットカードでお支払いいただきます。"
                : notice?.transfer_payment_due || "ご注文後にショップから振込先をご連絡します。"}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs font-semibold text-coffee-500">お届け時期</dt>
          <dd className="mt-0.5 space-y-0.5">
            {dueOn && <p>発送予定日: {dueOn}（目安。入金の確認が遅れると変わることがあります）</p>}
            {physical && !dueOn && <p>{notice?.shipping_lead_time || "入金確認後に制作・発送します。"}</p>}
            {digital && <p>3Dデータ・DIY設計図は、お支払いの確認後すぐに注文詳細からダウンロードできます。</p>}
          </dd>
        </div>
        {notice?.returns_policy && (
          <div>
            <dt className="text-xs font-semibold text-coffee-500">返品・交換・キャンセル</dt>
            <dd className="mt-0.5 whitespace-pre-line text-coffee-700">{notice.returns_policy}</dd>
          </div>
        )}
      </dl>
      <p className="text-xs text-coffee-500">
        詳しくは <a href="/legal/tokushoho" target="_blank" rel="noopener" className="text-caramel hover:underline">特定商取引法に基づく表記</a> をご覧ください。
      </p>
    </section>
  );
}
