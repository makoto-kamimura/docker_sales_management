import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeSso, ssoErrorMessage } from "./sso";

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
/** このタブで始めた流れを保存する (startSso と同じ形) */
const started = (mode: "login" | "link", at = Date.now(), next?: string) =>
  sessionStorage.setItem("dr-sso-pkce", JSON.stringify({ mode, verifier: "v", next, at }));

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  sessionStorage.clear();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("completeSso", () => {
  it("このタブで始めていない・10 分を過ぎた流れは、交換せずに断る", async () => {
    await expect(completeSso(new URLSearchParams("code=c"), null)).resolves.toEqual({ to: "/login?sso_error=expired" });
    started("login", Date.now() - 11 * 60 * 1000);
    await expect(completeSso(new URLSearchParams("code=c"), null)).resolves.toEqual({ to: "/login?sso_error=expired" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ログイン: 結果コードを交換して、セッションを返す", async () => {
    started("login");
    const session = { access_token: "a", refresh_token: "r", user: { id: 1 } };
    fetchMock.mockResolvedValue(json(200, session));
    await expect(completeSso(new URLSearchParams("code=c"), null)).resolves.toEqual({ to: "/", session });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ code: "c", code_verifier: "v" });
  });

  it("ログイン: 開こうとしていた画面があれば、そこへ戻る", async () => {
    started("login", Date.now(), "/requests/5/order");
    fetchMock.mockResolvedValue(json(200, { access_token: "a", refresh_token: "r", user: { id: 1 } }));
    await expect(completeSso(new URLSearchParams("code=c"), null)).resolves.toMatchObject({ to: "/requests/5/order" });
  });

  it("連携: ログイン中のトークンを添え、マイページに戻る", async () => {
    started("link");
    fetchMock.mockResolvedValue(json(200));
    await expect(completeSso(new URLSearchParams("code=c"), "t")).resolves.toEqual({ to: "/account?sso=linked" });
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("Authorization")).toBe("Bearer t");
  });

  it("失敗の理由を、始めた画面に渡す", async () => {
    started("link");
    fetchMock.mockResolvedValue(json(409));
    await expect(completeSso(new URLSearchParams("code=c"), "t")).resolves.toEqual({ to: "/account?sso_error=conflict" });
    started("link");
    await expect(completeSso(new URLSearchParams("error=cancelled"), "t")).resolves.toEqual({ to: "/account?sso_error=cancelled" });
  });
});

describe("ssoErrorMessage", () => {
  it("理由がなければ出さない。知らない理由でも文にする", () => {
    expect(ssoErrorMessage(null, "login")).toBeNull();
    expect(ssoErrorMessage("cancelled", "link", "会社の SSO")).toBe("会社の SSO との連携を中止しました。");
    expect(ssoErrorMessage("???", "login")).toContain("もう一度お試しください");
  });
});
