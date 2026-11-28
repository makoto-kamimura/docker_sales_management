// スタッフの権限 (API の User::PERMISSIONS と対応。Web の lib/permissions.ts と同じ考え方)
//   member: 購入者 / staff: 付与された権限の管理画面だけ / admin: 店舗管理者 (すべての権限)

export type Role = 'member' | 'staff' | 'admin';
export type Permission = 'sales' | 'production' | 'orders';

type WithRole = { role: Role; permissions?: Permission[] } | null;

/** 権限を持つか ("admin" は管理者のみ)。管理者はすべての権限を持つ。可否は常に API が判定し、ここは表示のためだけに使う */
export function can(user: WithRole, permission: Permission | 'admin') {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return permission !== 'admin' && user.role === 'staff' && (user.permissions ?? []).includes(permission);
}

/** 管理の操作を 1 つでも使えるか */
export function isStaff(user: WithRole) {
  return can(user, 'orders') || can(user, 'production') || can(user, 'sales');
}
