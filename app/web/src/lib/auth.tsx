"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { api, ApiError, jsonBody, setAuthRefresher } from "./api";
import type { Permission, Role } from "./permissions";

/** member: 購入者 / staff: スタッフ (permissions の管理画面だけ) / admin: 店舗管理者 (permissions は全権限) */
export type User = { id: number; email: string; name: string; role: Role; permissions: Permission[] };
type Tokens = { access_token: string; refresh_token: string };
type Stored = Tokens & { user: User };

type AuthState = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  /** SSO でログインしたときに、交換で受け取ったトークンを保存する */
  adopt: (tokens: Tokens, user: User) => void;
  logout: () => void;
};

const AuthCtx = createContext<AuthState | null>(null);

const STORAGE_KEY = "dr_auth";

/** 保存済みのアクセストークン (AuthProvider の読み込みを待たずに使う。SSO の連携の交換用) */
export function readStoredAccessToken(): string | null {
  return readStored()?.access_token ?? null;
}

function readStored(): Stored | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

// このタブのログイン状態。最初に使うときに保存済みのものを読み、あとは save で変える
// (ほかのタブでログイン・ログアウトしても、開いている画面は切り替えない)
let current: Stored | null | undefined;
const listeners = new Set<() => void>();

function getCurrent(): Stored | null {
  if (current === undefined) current = readStored();
  return current;
}

function save(next: Stored | null) {
  current = next;
  if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  else localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // サーバーの描画と、ブラウザでの最初の描画では、保存済みの状態を読めないので loading にする
  const stored = useSyncExternalStore(subscribe, getCurrent, () => null);
  const loading = useSyncExternalStore(subscribe, () => false, () => true);
  const user = stored?.user ?? null;
  const token = stored?.access_token ?? null;
  const refreshing = useRef<Promise<string | null> | null>(null);

  const logout = useCallback(() => save(null), []);

  // リフレッシュトークン (7日) でアクセストークンを更新する。期限切れ・退会済みなどで更新できなければログアウトする。
  // 同時に複数のリクエストが 401 になっても更新は1回にまとめる
  const refreshAccessToken = useCallback(() => {
    if (refreshing.current) return refreshing.current;
    const p = (async () => {
      const stored = readStored();
      if (!stored?.refresh_token) {
        logout();
        return null;
      }
      try {
        const tokens = await api<Tokens>("/auth/refresh", {
          method: "POST",
          body: jsonBody({ refresh_token: stored.refresh_token }),
        });
        save({ ...stored, ...tokens });
        return tokens.access_token;
      } catch (e) {
        if (e instanceof ApiError) logout(); // 通信エラーのときはログイン状態を保つ
        return null;
      }
    })();
    refreshing.current = p;
    p.finally(() => { if (refreshing.current === p) refreshing.current = null; });
    return p;
  }, [logout]);

  useEffect(() => {
    setAuthRefresher(refreshAccessToken);
    const stored = readStored();
    if (stored) {
      // ロール・権限は管理者が変更し得るので、保存済みのユーザー情報を最新にする (トークン切れなら更新される)
      api<User>("/me", { auth: stored.access_token })
        .then((me) => {
          const latest = readStored();
          if (!latest) return; // ログアウト済み
          save({ ...latest, user: me });
        })
        .catch(() => { /* 更新できなければ refreshAccessToken がログアウトさせる */ });
    }
    return () => setAuthRefresher(null);
  }, [refreshAccessToken]);

  const persist = useCallback((tokens: Tokens, u: User) => save({ ...tokens, user: u }), []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<Tokens & { user: User }>("/auth/login", {
      method: "POST",
      body: jsonBody({ email, password }),
    });
    persist(data, data.user);
  }, [persist]);

  const register = useCallback(async (email: string, password: string, name: string) => {
    const data = await api<Tokens & { user: User }>("/auth/register", {
      method: "POST",
      body: jsonBody({ email, password, name }),
    });
    persist(data, data.user);
  }, [persist]);

  return (
    <AuthCtx.Provider value={{ user, token, loading, login, register, adopt: persist, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
