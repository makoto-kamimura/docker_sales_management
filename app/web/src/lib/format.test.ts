import { describe, expect, it } from "vitest";
import { fileSize, fmtDate, yen } from "./format";
import { orderStatusBadge, requestStatusBadge } from "./orderStatus";

describe("表示の形", () => {
  it("金額は 3 桁ごとに区切り、小数を出さない", () => {
    expect(yen(1234567)).toMatch(/1,234,567$/);
    expect(yen(0)).toMatch(/0$/);
  });

  it("ファイルの大きさは、1024 ごとに単位を変える", () => {
    expect(fileSize(null)).toBe("");
    expect(fileSize(0)).toBe("0 B");
    expect(fileSize(1023)).toBe("1023 B");
    expect(fileSize(1024)).toBe("1.0 KB");
    expect(fileSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("日時がなければ空にする", () => {
    expect(fmtDate(null)).toBe("");
    expect(fmtDate("2026-12-25T03:00:00Z")).toContain("12:00");
  });
});

describe("状態の色", () => {
  it("注文: 終わったもの・取り消したもの・進行中で分ける", () => {
    expect(orderStatusBadge("shipped")).toBe("badge-success");
    expect(orderStatusBadge("cancelled")).toBe("badge-muted");
    expect(orderStatusBadge("in_production")).toBe("badge-accent");
  });

  it("問い合わせ: 回答済み・解決は終わったものとして扱う", () => {
    expect(requestStatusBadge("answered")).toBe("badge-success");
    expect(requestStatusBadge("pending")).toBe("badge-accent");
  });
});
