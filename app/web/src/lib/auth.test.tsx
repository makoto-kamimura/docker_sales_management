import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "dr_auth";
const user = { id: 1, email: "a@example.com", name: "花子", role: "member", permissions: [] };
const stored = { access_token: "old", refresh_token: "r1", user };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** 要求の行き先ごとの応答 */
let routes: Record<string, (init?: RequestInit) => Response | Promise<Response>>;
let calls: string[];

beforeEach(() => {
  localStorage.clear();
  calls = [];
  routes = {};
  vi.resetModules(); // ログイン状態はモジュールの中に持つことがあるので、テストごとに読み込み直す
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^.*\/v1/, "");
    calls.push(path);
    return routes[path]?.(init) ?? json(500, {});
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function setup() {
  const { AuthProvider, useAuth } = await import("./auth");
  const { api } = await import("./api");
  let auth!: ReturnType<typeof useAuth>;
  function Probe() {
    auth = useAuth();
    return <p>{auth.loading ? "読み込み中" : auth.user ? `${auth.user.name} / ${auth.token}` : "未ログイン"}</p>;
  }
  render(<AuthProvider><Probe /></AuthProvider>);
  return { api, auth: () => auth };
}
const readStored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");

describe("AuthProvider", () => {
  it("保存がなければ未ログイン。API も呼ばない", async () => {
    await setup();
    await screen.findByText("未ログイン");
    expect(calls).toEqual([]);
  });

  it("保存済みならログイン中にし、利用者の情報を最新にする", async () => {
    localStorage.setItem(KEY, JSON.stringify(stored));
    routes["/me"] = () => json(200, { ...user, name: "花子 (改名)" });
    await setup();
    await screen.findByText("花子 (改名) / old");
    expect(readStored()).toMatchObject({ access_token: "old", user: { name: "花子 (改名)" } });
  });

  it("ログインすると保存し、ログアウトすると消す", async () => {
    routes["/auth/login"] = () => json(200, { access_token: "a1", refresh_token: "r1", user });
    const { auth } = await setup();
    await screen.findByText("未ログイン");
    await act(() => auth().login("a@example.com", "pw"));
    screen.getByText("花子 / a1");
    expect(readStored()).toMatchObject({ access_token: "a1", refresh_token: "r1" });
    act(() => auth().logout());
    screen.getByText("未ログイン");
    expect(readStored()).toBeNull();
  });

  it("トークンが切れたら更新する。同時に切れても、更新は 1 回にまとめる", async () => {
    localStorage.setItem(KEY, JSON.stringify(stored));
    const guarded = (init?: RequestInit) =>
      new Headers(init?.headers).get("Authorization") === "Bearer new" ? json(200, user) : json(401, {});
    routes["/me"] = guarded;
    routes["/orders"] = guarded;
    routes["/auth/refresh"] = () => json(200, { access_token: "new", refresh_token: "r2" });
    const { api } = await setup();
    await act(async () => { await Promise.all([api("/orders", { auth: "old" }), api("/orders", { auth: "old" })]); });
    await screen.findByText("花子 / new");
    expect(calls.filter((c) => c === "/auth/refresh")).toHaveLength(1);
    expect(readStored()).toMatchObject({ access_token: "new", refresh_token: "r2" });
  });

  it("更新を断られたらログアウトする", async () => {
    localStorage.setItem(KEY, JSON.stringify(stored));
    routes["/me"] = () => json(401, {});
    routes["/auth/refresh"] = () => json(401, {});
    await setup();
    await screen.findByText("未ログイン");
    expect(readStored()).toBeNull();
  });

  it("通信エラーで更新できないときは、ログインしたままにする", async () => {
    localStorage.setItem(KEY, JSON.stringify(stored));
    routes["/me"] = () => json(401, {});
    routes["/auth/refresh"] = () => Promise.reject(new TypeError("offline"));
    await setup();
    await waitFor(() => expect(calls).toContain("/auth/refresh"));
    screen.getByText("花子 / old");
    expect(readStored()).toMatchObject({ access_token: "old" });
  });
});
