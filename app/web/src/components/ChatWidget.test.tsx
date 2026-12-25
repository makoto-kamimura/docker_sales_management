import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConciergeMessage } from "@/lib/concierge";
import { openConcierge, writePendingOrder, writeSession } from "@/lib/concierge";
import { ChatWidget } from "./ChatWidget";

type Auth = { user: { id: number; name: string } | null; token: string | null; loading: boolean };
const h = vi.hoisted(() => ({
  auth: { user: null, token: null, loading: false } as Auth,
  fetchMessages: vi.fn(),
  postMessage: vi.fn(),
  startConversation: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => h.auth }));
vi.mock("@/lib/useStorefront", () => ({ useStorefront: () => ({ custom_orders: true }) }));
vi.mock("@/lib/concierge", async (original) => ({
  ...(await original<typeof import("@/lib/concierge")>()),
  useConciergeSettings: () => ({ enabled: true, max_content_length: 500 }),
  fetchMessages: h.fetchMessages,
  postMessage: h.postMessage,
  startConversation: h.startConversation,
}));

const reply = (id: number, content: string): ConciergeMessage => ({ id, role: "assistant", content });
const openButton = () => screen.getByRole("button", { name: /AIコンシェルジュ/ });
const closeButton = () => screen.getByRole("button", { name: /閉じる/ });

beforeEach(() => {
  h.auth = { user: null, token: null, loading: false };
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  h.startConversation.mockImplementation(async (owner: string) => ({ owner, id: 1, guest_token: "g" }));
  h.postMessage.mockResolvedValue(reply(2, "承知しました"));
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.resetAllMocks();
});

describe("ChatWidget", () => {
  it("このタブで続けていた会話があれば、開いたときに履歴を戻す", async () => {
    writeSession({ owner: "guest", id: 9, guest_token: "g" });
    h.fetchMessages.mockResolvedValue([reply(1, "前回の続きです")]);
    render(<ChatWidget />);
    fireEvent.click(openButton());
    await screen.findByText("前回の続きです");
    expect(h.fetchMessages).toHaveBeenCalledTimes(1);
  });

  it("戻し終える前に閉じたら、次に開いたときにやり直す", async () => {
    writeSession({ owner: "guest", id: 9, guest_token: "g" });
    h.fetchMessages.mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce([reply(1, "前回の続きです")]);
    render(<ChatWidget />);
    fireEvent.click(openButton());
    await waitFor(() => expect(h.fetchMessages).toHaveBeenCalledTimes(1));
    fireEvent.click(closeButton());
    fireEvent.click(openButton());
    await screen.findByText("前回の続きです");
  });

  it("外から開いたときの最初の発話は、1 回だけ送る", async () => {
    render(<ChatWidget />);
    act(() => openConcierge({ starter: "オーダーメイドを相談したいです" }));
    await screen.findByText("承知しました");
    expect(h.postMessage).toHaveBeenCalledTimes(1);
    expect(h.postMessage.mock.calls[0][1]).toBe("オーダーメイドを相談したいです");
  });

  it("ログインして持ち主が変わったら、ゲストの会話を画面から消す", async () => {
    writeSession({ owner: "guest", id: 9, guest_token: "g" });
    h.fetchMessages.mockResolvedValue([reply(1, "ゲストの会話")]);
    const { rerender } = render(<ChatWidget />);
    fireEvent.click(openButton());
    await screen.findByText("ゲストの会話");
    h.auth = { user: { id: 5, name: "花子" }, token: "t", loading: false };
    rerender(<ChatWidget />);
    await waitFor(() => expect(screen.queryByText("ゲストの会話")).toBeNull());
  });

  it("ゲストのときの下書きがあれば、ログインのあとに自分で開いて確かめる", async () => {
    writePendingOrder({ conversation_id: 1, guest_token: "g", message_id: 2, title: "木の棚", markdown: "幅 60cm" });
    h.auth = { user: null, token: null, loading: true };
    const { rerender } = render(<ChatWidget />);
    expect(screen.queryByRole("dialog")).toBeNull();
    h.auth = { user: { id: 5, name: "花子" }, token: "t", loading: false };
    rerender(<ChatWidget />);
    await screen.findByRole("dialog");
    expect(screen.getAllByText(/木の棚/).length).toBeGreaterThan(0);
  });
});
