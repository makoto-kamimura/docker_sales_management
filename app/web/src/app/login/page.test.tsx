import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "./page";

const h = vi.hoisted(() => ({ login: vi.fn(), push: vi.fn(), startSso: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ login: h.login }) }));
vi.mock("@/lib/sso", async (original) => ({
  ...(await original<typeof import("@/lib/sso")>()),
  fetchSsoName: async () => "SSO",
  startSso: h.startSso,
}));

function submit() {
  fireEvent.change(screen.getByLabelText("メールアドレス"), { target: { value: "a@example.com" } });
  fireEvent.change(screen.getByLabelText("パスワード"), { target: { value: "password" } });
  fireEvent.click(screen.getByRole("button", { name: "ログイン" }));
}

beforeEach(() => { h.login.mockResolvedValue(undefined); h.startSso.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); vi.resetAllMocks(); window.history.replaceState(null, "", "/"); });

describe("ログイン後の行き先", () => {
  it("next があれば、その画面へ戻る (パスワードでも SSO でも)", async () => {
    window.history.replaceState(null, "", "/login?next=%2Frequests%2F5%2Forder");
    render(<LoginPage />);
    submit();
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/requests/5/order"));
    fireEvent.click(await screen.findByRole("button", { name: "SSO でログイン" }));
    expect(h.startSso).toHaveBeenCalledWith("login", null, "/requests/5/order");
  });

  it("next がなければトップへ移る", async () => {
    window.history.replaceState(null, "", "/login");
    render(<LoginPage />);
    submit();
    await waitFor(() => expect(h.push).toHaveBeenCalledWith("/"));
  });
});
