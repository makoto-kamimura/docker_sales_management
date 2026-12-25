import { afterEach, describe, expect, it } from "vitest";
import { ctaLink, customOrderStarter, readPendingOrder, readSession, suggestions, writePendingOrder, writeSession } from "./concierge";

afterEach(() => sessionStorage.clear());

describe("続きから話すための保存", () => {
  it("同じ持ち主の会話だけを戻す", () => {
    writeSession({ owner: "guest", id: 7, guest_token: "g" });
    expect(readSession("guest")).toEqual({ owner: "guest", id: 7, guest_token: "g" });
    expect(readSession("user-1")).toBeNull();
    writeSession(null);
    expect(readSession("guest")).toBeNull();
  });

  it("壊れた保存内容は、ないものとして扱う", () => {
    sessionStorage.setItem("cf_concierge", "{");
    sessionStorage.setItem("cf_concierge_order", JSON.stringify({ title: "番号がない" }));
    expect(readSession("guest")).toBeNull();
    expect(readPendingOrder()).toBeNull();
  });

  it("ゲストの下書きを、ログインのあとに読める", () => {
    const order = { conversation_id: 1, guest_token: "g", message_id: 2, title: "棚", markdown: "# 棚" };
    writePendingOrder(order);
    expect(readPendingOrder()).toEqual(order);
  });
});

describe("応答に付くリンク", () => {
  it("知っているものだけをリンクにする", () => {
    expect(ctaLink("view_order:12")).toEqual({ href: "/orders/12", label: "注文 #12 を見る" });
    expect(ctaLink("open_contact")?.href).toBe("/contact");
    expect(ctaLink("view_order")).toBeNull();
    expect(ctaLink("https://example.com")).toBeNull();
  });
});

describe("最初の発話", () => {
  it("参考の商品があれば名前を添える", () => {
    expect(customOrderStarter("木の棚")).toContain("「木の棚」");
    expect(customOrderStarter(null)).not.toContain("「");
  });

  it("オーダーメイドの休止中は、相談の例を出さない", () => {
    expect(suggestions(true, true)).toContain("オーダーメイドを相談したい");
    expect(suggestions(false, false)).not.toContain("オーダーメイドを相談したい");
  });
});
