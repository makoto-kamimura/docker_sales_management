// 管理画面 (販売・制作・注文・権限設定) の API 型
import type { OrderStatus } from "./orderStatus";
import type { ModelKind } from "./modelKinds";
import type { Permission, Role } from "./permissions";
import type { Tip } from "./types";

/** 店舗側の投げ銭 (購入者・確認者つき) */
export type AdminTip = Tip & {
  user: { id: number; name: string; email: string };
  confirmed_by: { id: number; name: string } | null;
};

export type AdminTipList = {
  summary: { pending_count: number; pending_cents: number; paid_count: number; paid_cents: number };
  tips: AdminTip[];
};

export type StaffUser = { id: number; name: string; role: "staff" | "admin" };

/** 版に含まれるファイル (3Dモデル・DIY設計図) */
/** 版の中のファイルのカテゴリ (API の ModelVersion::FILE_CATEGORIES と揃える)。未分類は other */
export type ModelFileCategory = "all_in_one" | "parts" | "other";

export type ModelFile = {
  id: number;
  filename: string;
  format: string;
  byte_size: number;
  /** ブラウザでプレビューできる (3Dモデル: STL / OBJ / 3MF、DIY設計図: PDF / 画像 / DXF) */
  previewable: boolean;
  category: ModelFileCategory;
};

/** 3Dモデル・DIY設計図の版 (current: 最新版)。1つの版に複数のファイルを持てる */
export type ModelVersion = {
  id: number;
  number: number;
  /** 枝番。最新版にファイルを追加した版は 1 以上 (v3.1) */
  minor: number;
  /** 表示用の版番号 ("3" / "3.1") */
  label: string;
  note: string;
  current: boolean;
  files: ModelFile[];
  /** ファイルの合計サイズ */
  byte_size: number;
  created_at: string;
  created_by: { id: number; name: string } | null;
};

/** 3Dモデル・DIY設計図の写真。featured (最大3枚) をプレビュー表示する */
export type ModelPhoto = {
  id: number;
  kind: "real_model" | "in_use";
  kind_label: string;
  caption: string;
  featured: boolean;
  position: number;
  url: string;
};

export type AssemblyStep = { id: number; position: number; title: string; body: string; image_url: string | null };

export type ModelAssetSummary = {
  id: number;
  /** 種別 (3Dモデル / DIY設計図)。作成後は変わらない */
  kind: ModelKind;
  kind_label: string;
  name: string;
  /** 販売フラグ (ショップの商品と連動) */
  for_sale: boolean;
  price_cents: number;
  updated_at: string;
  preview_image_url: string | null;
  /** プレビュー表示の写真 (最大3枚) */
  preview_photos: ModelPhoto[];
  photos_count: number;
  current_version: {
    number: number; minor: number; label: string; files_count: number; formats: string[];
    /** その他以外で最新版に含まれるカテゴリ */
    categories: ModelFileCategory[];
  } | null;
  versions_count: number;
  assembly_steps_count: number;
  product: { id: number; sku: string; published: boolean } | null;
};

export type ModelAssetDetail = ModelAssetSummary & {
  description: string;
  license: string;
  /** 必要な部品・工具 */
  assembly_notes: string;
  created_at: string;
  created_by: { id: number; name: string } | null;
  versions: ModelVersion[];
  photos: ModelPhoto[];
  assembly_steps: AssemblyStep[];
};

/** アイデアのステータス (API の Idea::STATUSES と揃える)。modeled は「3Dモデルにする」でだけ付く */
export type IdeaStatus = "idea" | "designing" | "prototyping" | "modeled" | "dropped";

/** 3Dプリントで作りたいもののアイデア (制作 › アイデア) */
export type Idea = {
  id: number;
  name: string;
  /** メモ (Markdown) */
  body: string;
  status: IdeaStatus;
  status_label: string;
  images: { id: number; url: string }[];
  /** このアイデアから作った3Dモデル */
  model_asset: { id: number; name: string } | null;
  created_by: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
};

/** 権限設定の1行 (permissions は実際に持っている権限。管理者は全権限) */
export type AdminUser = { id: number; name: string; email: string; role: Role; permissions: Permission[]; created_at: string };

/** 制作ボードのカード / 注文一覧の1行 */
export type OrderCard = {
  id: number;
  status: OrderStatus;
  status_label: string;
  total_cents: number;
  placed_at: string;
  paid_at: string | null;
  /** card: カード (Stripe。入金確認は自動) / transfer: 振込など / free: 0円の注文 */
  payment_kind: "card" | "transfer" | "free";
  payment_kind_label: string;
  /** 定期便の請求ごとの注文 */
  subscription_id: number | null;
  /** オーダーメイドの見積もりの承諾で作った注文の、元の依頼 */
  service_request: { id: number; subject: string; body: string } | null;
  due_on: string | null;
  overdue: boolean;
  digital_only: boolean;
  user: { id: number; name: string; email: string };
  assignee: { id: number; name: string } | null;
  items: { product_id: number; name: string; quantity: number; is_digital: boolean }[];
};

export type OrderDetail = Omit<OrderCard, "items"> & {
  subtotal_cents: number;
  tax_cents: number;
  shipping_cents: number;
  materials_consumed_at: string | null;
  accepts_tips: boolean;
  tips: AdminTip[];
  address: { recipient: string; postal_code: string; prefecture: string; city: string; line1: string; line2?: string; phone?: string } | null;
  shipment: { status: string; carrier: string | null; tracking_number: string | null; shipped_at: string | null } | null;
  items: { product_id: number; sku: string; name: string; quantity: number; unit_price_cents: number; line_total_cents: number; is_digital: boolean }[];
  events: {
    status: OrderStatus; status_label: string; from_status: string | null; note: string; created_at: string;
    /** app: 画面から / mcp: AI アシスタントから (MCP の advance_production) */
    via: string;
    actor: { id: number; name: string } | null;
  }[];
};

export type ProductionBoard = {
  columns: { status: OrderStatus; label: string; orders: OrderCard[] }[];
  staff: StaffUser[];
  low_materials: { id: number; name: string; stock: number; unit: string }[];
};

export type Material = {
  id: number;
  code: string;
  name: string;
  unit: string;
  stock: number;
  reorder_point: number;
  unit_cost_cents: number;
  supplier: string;
  note: string;
  low: boolean;
  required_for_queue: number;
  projected_stock: number;
  products: { id: number; sku: string; name: string }[];
};

export type Recipe = {
  product_id: number;
  items: { material_id: number; name: string; unit: string; quantity: number }[];
};

export type Customer = {
  id: number;
  name: string;
  email: string;
  created_at: string;
  orders_count: number;
  total_spent_cents: number;
  last_order_at: string | null;
  open_requests_count: number;
};

export type CustomerDetail = Customer & {
  admin_note: string;
  addresses: { id: number; recipient: string; postal_code: string; prefecture: string; city: string; line1: string; line2?: string; is_default: boolean }[];
  orders: { id: number; status: OrderStatus; status_label: string; total_cents: number; placed_at: string; items: { name: string; quantity: number }[] }[];
  top_products: { product_id: number; name: string; quantity: number }[];
  requests: { id: number; kind: string; status: string; subject: string; created_at: string }[];
};

export type Analytics = {
  from: string;
  to: string;
  total_orders: number;
  total_revenue_cents: number;
  average_order_cents: number;
  by_day: { date: string; revenue_cents: number; orders: number }[];
  by_category: { slug: string; name: string; revenue_cents: number; quantity: number }[];
  top_products: { product_id: number; name: string; revenue_cents: number; quantity: number }[];
  customers: { buyers: number; repeat_buyers: number; repeat_rate: number; new_members: number };
  production: {
    wip: { status: OrderStatus; label: string; count: number }[];
    overdue: number;
    avg_lead_time_days: number | null;
    stage_hours: { status: OrderStatus; label: string; avg_hours: number | null; samples: number }[];
  };
};
