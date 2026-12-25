import { describe, expect, it } from "vitest";
import type { User } from "./auth";
import { adminGroupsFor, adminHome, can, permissionLabels, type Permission, type Role } from "./permissions";

const user = (role: Role, permissions: Permission[] = []): User => ({ id: 1, email: "a@example.com", name: "A", role, permissions });

describe("can", () => {
  it("未ログインと会員には、管理の権限がない", () => {
    expect(can(null, "sales")).toBe(false);
    // 会員に権限の値が残っていても使わせない
    expect(can(user("member", ["sales"]), "sales")).toBe(false);
  });

  it("スタッフは、付与された権限だけを持つ。管理者だけの設定は使えない", () => {
    const staff = user("staff", ["orders"]);
    expect(can(staff, "orders")).toBe(true);
    expect(can(staff, "production")).toBe(false);
    expect(can(staff, "admin")).toBe(false);
  });

  it("管理者は、付与がなくてもすべての権限を持つ", () => {
    for (const p of ["sales", "production", "orders", "admin"] as const) expect(can(user("admin"), p)).toBe(true);
  });
});

describe("管理画面のメニュー", () => {
  it("使えるまとまりだけを出し、その最初の画面を開く", () => {
    const staff = user("staff", ["production", "orders"]);
    expect(adminGroupsFor(staff).map((g) => g.label)).toEqual(["制作", "注文"]);
    expect(adminHome(staff)).toBe("/admin/production");
  });

  it("使える画面がなければ null", () => {
    expect(adminHome(user("staff"))).toBeNull();
    expect(adminHome(null)).toBeNull();
  });

  it("権限の名前は、付与の順ではなく決まった順に並べる", () => {
    expect(permissionLabels(["orders", "sales"])).toBe("販売・注文");
  });
});
