// 管理の API の型 (アプリで使う注文・制作・問い合わせ・投げ銭の分だけ。Web の lib/adminTypes.ts と同じ形)
import type { OrderStatus } from './orderStatus';
import type { ServiceRequest, Tip } from './types';

/** 店舗側の投げ銭 (購入者・確認者つき) */
export type AdminTip = Tip & {
  order_id?: number;
  paid_at?: string | null;
  user: { id: number; name: string; email: string };
  confirmed_by: { id: number; name: string } | null;
};

export type AdminTipList = {
  summary: { pending_count: number; pending_cents: number; paid_count: number; paid_cents: number };
  tips: AdminTip[];
};

export type StaffUser = { id: number; name: string; role: 'staff' | 'admin' };

/** 制作ボードのカード / 注文一覧の1行 */
export type OrderCard = {
  id: number;
  status: OrderStatus;
  status_label: string;
  total_cents: number;
  placed_at: string;
  paid_at: string | null;
  /** card: カード (Stripe。入金確認は自動) / transfer: 振込など / free: 0円の注文 */
  payment_kind: 'card' | 'transfer' | 'free';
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

export type OrderDetail = Omit<OrderCard, 'items'> & {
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

export type AdminRequest = ServiceRequest & {
  user: { id: number; email: string; name: string };
  quotable: boolean; // 見積もりを提示 (し直し) できる
  quote_notified_at: string | null; // 見積もりをメールで知らせた日時。送れていなければ null
};
