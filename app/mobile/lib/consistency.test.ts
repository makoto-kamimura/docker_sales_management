import { describe, expect, it } from "vitest";
import * as webFormat from "../../web/src/lib/format";
import * as webStatus from "../../web/src/lib/orderStatus";
import * as format from "./format";
import * as status from "./orderStatus";
import { can, isStaff } from "./permissions";

// 注文の状態や金額の書き方は、Web とモバイルに同じ定義を持つ。片方だけ変えたときに気づけるようにする
describe("Web と同じ定義", () => {
  it("注文・問い合わせの状態と名前", () => {
    expect(status.ORDER_FLOW).toEqual(webStatus.ORDER_FLOW);
    expect(status.ORDER_STATUS_LABEL).toEqual(webStatus.ORDER_STATUS_LABEL);
    expect(status.DIGITAL_FLOW).toEqual(webStatus.DIGITAL_FLOW);
    expect(status.REQUEST_KIND_LABEL).toEqual(webStatus.REQUEST_KIND_LABEL);
    expect(status.REQUEST_STATUSES).toEqual(webStatus.REQUEST_STATUSES);
    expect(status.REQUEST_STATUS_LABEL).toEqual(webStatus.REQUEST_STATUS_LABEL);
  });

  it("金額・日時・ファイルの大きさ", () => {
    expect(format.yen(12345)).toBe(webFormat.yen(12345));
    for (const n of [null, 0, 1023, 1024, 3_500_000]) expect(format.fileSize(n)).toBe(webFormat.fileSize(n));
    expect(format.fmtDate("2026-12-25T03:00:00Z")).toBe(webFormat.fmtDate("2026-12-25T03:00:00Z"));
  });
});

describe("権限", () => {
  it("スタッフは付与された権限だけ、管理者はすべて", () => {
    expect(can({ role: "staff", permissions: ["orders"] }, "orders")).toBe(true);
    expect(can({ role: "staff", permissions: ["orders"] }, "admin")).toBe(false);
    expect(can({ role: "admin" }, "admin")).toBe(true);
    expect(isStaff({ role: "staff", permissions: [] })).toBe(false);
    expect(isStaff({ role: "member", permissions: ["sales"] })).toBe(false);
    expect(isStaff(null)).toBe(false);
  });
});
