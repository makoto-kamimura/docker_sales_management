import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, jsonBody, setAuthRefresher } from "./api";

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
/** n 回目の要求のヘッダー */
const headersOf = (n: number) => new Headers(fetchMock.mock.calls[n][1]?.headers);

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  setAuthRefresher(null);
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("トークンと Content-Type を付けて、/v1 の下を呼ぶ", async () => {
    fetchMock.mockResolvedValue(json(200, { id: 1 }));
    await expect(api("/orders", { method: "POST", body: jsonBody({ a: 1 }), auth: "t1" })).resolves.toEqual({ id: 1 });
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/orders$/);
    expect(headersOf(0).get("Authorization")).toBe("Bearer t1");
    expect(headersOf(0).get("Content-Type")).toBe("application/json");
  });

  it("401 ならトークンを更新して、1 回だけやり直す", async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(200, { ok: true }));
    const refresh = vi.fn(async () => "t2");
    setAuthRefresher(refresh);
    await expect(api("/me", { auth: "t1" })).resolves.toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(headersOf(1).get("Authorization")).toBe("Bearer t2");
  });

  it("やり直しても 401 なら、繰り返さずにエラーにする", async () => {
    fetchMock.mockImplementation(async () => json(401, { error: { code: "unauthorized", message: "ログインしてください" } }));
    setAuthRefresher(async () => "t2");
    await expect(api("/me", { auth: "t1" })).rejects.toMatchObject({ status: 401, code: "unauthorized", message: "ログインしてください" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("トークンなしの 401 (ログインの失敗) では更新しない", async () => {
    fetchMock.mockResolvedValue(json(401, { error: { code: "invalid", message: "違います" } }));
    const refresh = vi.fn(async () => "t2");
    setAuthRefresher(refresh);
    await expect(api("/auth/login", { method: "POST" })).rejects.toBeInstanceOf(ApiError);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("204 は undefined を返す", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api("/x", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("API 以外 (WAF やプロキシ) が返したエラーでも、画面に出せる文言にする", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 413 }));
    await expect(api("/x")).rejects.toMatchObject({ status: 413, code: "unknown", message: "ファイルが大きすぎます" });
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    await expect(api("/x")).rejects.toMatchObject({ message: "サーバーでエラーが発生しました (502)" });
  });
});
