# MCP サーバー (AI アシスタントから、利用者本人の権限で使う窓口。README の 15.1 節・20.8 節)
class AddMcp < ActiveRecord::Migration[8.1]
  def change
    # AI からの利用 (off / read / read_write)。既定はオフ
    add_column :users, :mcp_access, :string, null: false, default: "off"
    # スタッフの権限のツールも AI に見せるか (既定はオフ。会員のツールだけ)
    add_column :users, :mcp_staff_tools, :boolean, null: false, default: false

    # 経路 (app = 画面 / concierge = サイトの AI コンシェルジュ / mcp = AI アシスタント)
    add_column :order_events, :via, :string, null: false, default: "app"
    add_column :service_requests, :via, :string, null: false, default: "app"
    reversible do |dir|
      dir.up { execute "UPDATE service_requests SET via = 'concierge' WHERE ai_message_id IS NOT NULL" }
    end

    # AI 連携トークン。平文は保存せず SHA-256 だけを持つ。取り消しは revoked_at を入れる (行は記録のために残す)
    create_table :mcp_tokens do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.string :name, null: false
      t.string :token_digest, null: false, index: { unique: true }
      t.string :permission, null: false
      t.datetime :expires_at, null: false
      t.datetime :last_used_at
      t.datetime :revoked_at
      t.datetime :created_at, null: false
    end

    # tools/call の記録。引数と結果の本文は残さない。90 日で消す
    create_table :mcp_call_logs do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.string :principal_kind, null: false
      t.bigint :token_id
      t.string :oauth_client_id
      t.string :tool, null: false
      t.boolean :ok, null: false
      t.string :error_code
      t.jsonb :target_ids
      t.integer :duration_ms, null: false
      t.datetime :created_at, null: false
      t.index %i[user_id created_at]
      t.index :created_at
    end

    # 書くツールのべき等のキー。24 時間で消す
    create_table :mcp_idempotency_keys, primary_key: %i[user_id tool request_id] do |t|
      t.bigint :user_id, null: false
      t.string :tool, null: false
      t.uuid :request_id, null: false
      t.jsonb :result, null: false
      t.datetime :created_at, null: false
      t.index :created_at
    end
    add_foreign_key :mcp_idempotency_keys, :users, on_delete: :cascade
  end
end
