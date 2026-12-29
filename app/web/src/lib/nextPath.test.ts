import { describe, expect, it } from "vitest";
import { loginHref, nextPath } from "./nextPath";

describe("nextPath", () => {
  it("このサイトの中のパスなら、そこへ戻る", () => {
    expect(nextPath("/requests/5/order")).toBe("/requests/5/order");
    expect(nextPath("/search?q=a%20b")).toBe("/search?q=a%20b");
    expect(nextPath(new URL(loginHref("/requests/5/order"), window.location.origin).searchParams.get("next"))).toBe("/requests/5/order");
  });

  it("指定がない・このサイトの外なら、トップにする", () => {
    for (const next of [null, undefined, "", "requests", "https://example.com/", "//example.com", "/\\example.com", "/\t/example.com", "/.//example.com", "javascript:alert(1)"]) {
      expect(nextPath(next), String(next)).toBe("/");
    }
  });
});
