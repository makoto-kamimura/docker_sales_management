// 設定の「AI との連携」(MCP)。Web の src/lib/mcp.ts と同じ API・文言
import { api, jsonBody } from './api';

export type McpAccess = 'off' | 'read' | 'read_write';

export type McpToken = {
  id: number;
  name: string;
  permission: 'read' | 'read_write';
  created_at: string;
  last_used_at: string | null;
  expires_at: string;
  expired: boolean;
};

export type McpSettings = {
  enabled: boolean;
  demo: boolean;
  access: McpAccess;
  staff: boolean;
  staff_tools: boolean;
  endpoint: string;
  server_name: string;
  oauth: boolean;
  sso_linked: boolean;
  tokens: McpToken[];
  max_tokens: number;
  recent_calls: { at: string; tool: string; title: string; ok: boolean; error_code: string | null }[];
};

export const MCP_ACCESS: { value: McpAccess; label: string }[] = [
  { value: 'off', label: 'オフ' },
  { value: 'read', label: '読むだけ' },
  { value: 'read_write', label: '読み書き' },
];

export const MCP_PERMISSION_LABEL = { read: '読むだけ', read_write: '読み書き' } as const;

export const fetchMcpSettings = (token: string | null) => api<McpSettings>('/me/mcp', { auth: token });

export const updateMcpAccess = (body: { access?: McpAccess; staff_tools?: boolean }, token: string | null) =>
  api('/me/mcp_access', { method: 'PUT', body: jsonBody(body), auth: token });

export const createMcpToken = (body: { name: string; permission: string; expires_in_days: number }, token: string | null) =>
  api<McpToken & { token: string }>('/me/mcp_tokens', { method: 'POST', body: jsonBody(body), auth: token });

export const revokeMcpToken = (id: number, token: string | null) => api(`/me/mcp_tokens/${id}`, { method: 'DELETE', auth: token });

export function mcpConnectExample(endpoint: string, serverName: string, token: string) {
  return [
    `Claude Code:\nclaude mcp add --transport http ${serverName} ${endpoint} --header "Authorization: Bearer ${token}"`,
    `claude.ai のカスタムコネクタ:\nURL: ${endpoint}\nリクエストヘッダー: Authorization: Bearer ${token}`,
  ].join('\n\n');
}

export const MCP_COPY = {
  title: 'AI との連携',
  description:
    'AI アシスタント (Claude など) から、あなたの権限で CraftFlow を使えるようにします。商品を探す・注文の状況を確かめる・問い合わせや制作の依頼を送る、といったことを AI に頼めます。AI の提供元に、ツールの結果 (商品・注文の内容など) が送られます。',
  noPayment: '注文・支払い・取り消し・住所の変更は、AI からはできません (画面で行います)。',
  staffTools: 'スタッフの権限のツールも使う',
  staffToolsDescription:
    'あなたの権限 (注文・制作・販売) の範囲で、注文の一覧・制作の進行・材料・売上の集計も AI から使えます。顧客の住所・電話・メールアドレスは AI に渡しません。',
  tokenTitle: 'AI 連携トークン',
  tokenDescription: 'MCP クライアントに入れる合言葉です。実際にできることは、上の設定とトークンの権限の弱い方になります。',
  created: 'トークンを作りました。この画面を閉じると二度と表示できません。今コピーしてください。',
  revokeConfirm: (name: string) => `「${name}」を取り消しますか？ このトークンを使っている AI は接続できなくなります。`,
  tooMany: (max: number) => `トークンは ${max} 個まで作れます。使っていないものを取り消してください。`,
  oauthTitle: 'SSO のアカウントで接続する',
  oauth: (linked: boolean) =>
    'トークンの代わりに、接続先の URL だけを MCP クライアントに入れると、認証サーバーのログイン画面が開きます。' +
    (linked ? '(SSO のアカウントは連携済みです)' : 'この方法を使うには、先に上の SSO の欄でアカウントを連携してください。'),
  recentTitle: '最近の AI からの操作',
  demo: 'デモ用のアカウントでは、AI との連携は使えません。',
};
