import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Suspense } from "react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AcceptQuotePage from "./page";

const h = vi.hoisted(() => ({ api: vi.fn(), push: vi.fn(), cardEnabled: false, token: "t" as string | null }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ token: h.token }) }));
vi.mock("@/lib/api", () => ({ api: h.api, jsonBody: (v: unknown) => JSON.stringify(v) }));
vi.mock("@/lib/payments", async (original) => ({
  ...(await original<typeof import("@/lib/payments")>()),
  useCardEnabled: () => h.cardEnabled,
  useLegalNotice: () => undefined,
}));

const quote = { unit_price_cents: 3000, quantity: 2, due_on: "2027-02-01", quoted_at: "", subtotal_cents: 6000, tax_cents: 600, shipping_cents: 0, total_cents: 6600 };
const request = { id: 5, kind: "custom", status: "quoted", subject: "名入れキーケース", body: "刻印", reply: "作れます", order_id: null, acceptable: true, quote };
let current: Record<string, unknown>;
let accepted: () => Promise<unknown>;
const sent = () => h.api.mock.calls.filter(([path]) => path === "/service_requests/5/order").map(([, o]) => JSON.parse(o.body));

async function open() {
  const params = Promise.resolve({ id: "5" });
  await act(async () => {
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <Suspense><AcceptQuotePage params={params} /></Suspense>
      </SWRConfig>,
    );
  });
}

beforeEach(() => {
  h.cardEnabled = false;
  h.token = "t";
  current = request;
  accepted = async () => ({ id: 9, card_payable: false });
  h.api.mockImplementation(async (path: string) => {
    if (path === "/service_requests/5") return current;
    if (path === "/me/addresses") return [{ id: 3, recipient: "山田", prefecture: "東京都", city: "千代田区", line1: "1-1" }];
    if (path === "/service_requests/5/order") return accepted();
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("見積もりの承諾", () => {
  it("合計と発送予定日を示し、確認した合計を添えて注文して、注文詳細へ移る", async () => {
    await open();
    expect(screen.getByText("￥6,600")).toBeTruthy();
    expect(screen.getByText(/発送予定日: 2027-02-01/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "この見積もりで注文を確定する" }));
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/orders/9"));
    expect(sent()).toEqual([{ address_id: 3, payment_kind: "transfer", total_cents: 6600 }]);
  });

  it("見積もりが更新されていたら、理由と新しい金額を出し、注文詳細へは移らない", async () => {
    await open();
    accepted = async () => {
      current = { ...request, quote: { ...quote, total_cents: 8800 } };
      throw new Error("見積もりが更新されています");
    };
    fireEvent.click(screen.getByRole("button", { name: "この見積もりで注文を確定する" }));
    await screen.findByText("￥8,800");
    expect(screen.getByRole("alert").textContent).toBe("見積もりが更新されています");
    expect(h.push).not.toHaveBeenCalled();
  });

  it("ログインしていなければ、ログインのあとにこの画面へ戻るリンクを出す", async () => {
    h.token = null;
    await open();
    expect(screen.getByRole("link", { name: "ログインして見積もりを確認する" }).getAttribute("href")).toBe("/login?next=%2Frequests%2F5%2Forder");
    expect(h.api).not.toHaveBeenCalled();
  });

  it("注文済みなら、確定のボタンを出さずに注文へ案内する", async () => {
    current = { ...request, status: "ordered", acceptable: false, order_id: 9 };
    await open();
    expect(screen.getByRole("link", { name: /注文 #9/ }).getAttribute("href")).toBe("/orders/9");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
