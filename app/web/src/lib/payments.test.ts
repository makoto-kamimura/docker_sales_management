import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estimateSubscriptionCharge, estimateTotal, useCheckoutReturn } from "./payments";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("useCheckoutReturn", () => {
  it("支払いから戻ったら、URL の印を消して数回取り直す。結果は表示し続ける", () => {
    window.history.replaceState(null, "", "/orders/1?checkout=success");
    const refresh = vi.fn();
    const { result, rerender } = renderHook(() => useCheckoutReturn(refresh));
    expect(result.current).toBe("success");
    expect(window.location.search).toBe("");
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(refresh).toHaveBeenCalledTimes(3);
    rerender();
    expect(result.current).toBe("success");
  });

  it("中止して戻ったときは取り直さない。印がなければ何もしない", () => {
    window.history.replaceState(null, "", "/orders/1?checkout=cancel");
    const refresh = vi.fn();
    expect(renderHook(() => useCheckoutReturn(refresh)).result.current).toBe("cancel");
    cleanup();
    expect(renderHook(() => useCheckoutReturn(refresh)).result.current).toBeNull();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("estimateTotal", () => {
  it("税を足し、送料無料の額に届かなければ送料も足す", () => {
    const pricing = { tax_rate_percent: 10, free_shipping_threshold_cents: 5000, shipping_flat_cents: 500 };
    expect(estimateTotal(1000, pricing)).toBe(1600);
    expect(estimateTotal(5000, pricing)).toBe(5500);
  });
});

describe("estimateSubscriptionCharge", () => {
  const pricing = { tax_rate_percent: 10, free_shipping_threshold_cents: 5000, shipping_flat_cents: 600 } as Parameters<typeof estimateSubscriptionCharge>[3];

  it("割引のあとの小計に、税と送料を足す", () => {
    expect(estimateSubscriptionCharge(1000, 10, 2, pricing)).toBe(1800 + 180 + 600);
  });

  it("小計が送料無料の額に届いたら、送料を足さない", () => {
    expect(estimateSubscriptionCharge(2500, 0, 2, pricing)).toBe(5000 + 500);
  });
});
