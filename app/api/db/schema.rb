# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_29_000002) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "citext"
  enable_extension "pg_catalog.plpgsql"
  enable_extension "pg_trgm"
  enable_extension "pgcrypto"
  enable_extension "vector"

  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "addresses", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "label", default: "default", null: false
    t.string "recipient", null: false
    t.string "postal_code", null: false
    t.string "prefecture", null: false
    t.string "city", null: false
    t.string "line1", null: false
    t.string "line2"
    t.string "phone"
    t.boolean "is_default", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_addresses_on_user_id"
  end

  create_table "ai_conversations", force: :cascade do |t|
    t.bigint "user_id"
    t.datetime "started_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_ai_conversations_on_user_id"
  end

  create_table "ai_messages", force: :cascade do |t|
    t.bigint "ai_conversation_id", null: false
    t.string "role", null: false
    t.text "content", null: false
    t.string "cta"
    t.datetime "created_at", null: false
    t.jsonb "order_draft"
    t.index ["ai_conversation_id"], name: "index_ai_messages_on_ai_conversation_id"
  end

  create_table "assembly_steps", force: :cascade do |t|
    t.bigint "model_asset_id", null: false
    t.integer "position", null: false
    t.string "title", default: "", null: false
    t.text "body", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["model_asset_id"], name: "index_assembly_steps_on_model_asset_id"
  end

  create_table "cart_items", force: :cascade do |t|
    t.bigint "cart_id", null: false
    t.bigint "product_id", null: false
    t.integer "quantity", default: 1, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["cart_id", "product_id"], name: "index_cart_items_on_cart_id_and_product_id", unique: true
    t.index ["cart_id"], name: "index_cart_items_on_cart_id"
    t.index ["product_id"], name: "index_cart_items_on_product_id"
  end

  create_table "carts", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_carts_on_user_id", unique: true
  end

  create_table "categories", force: :cascade do |t|
    t.string "name", null: false
    t.string "slug", null: false
    t.bigint "parent_id"
    t.integer "position", default: 0
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "active", default: true, null: false
    t.string "label", default: "", null: false
    t.string "description", default: "", null: false
    t.index ["parent_id"], name: "index_categories_on_parent_id"
    t.index ["slug"], name: "index_categories_on_slug", unique: true
  end

  create_table "ideas", force: :cascade do |t|
    t.string "name", null: false
    t.text "body", default: "", null: false
    t.string "status", default: "idea", null: false
    t.bigint "model_asset_id"
    t.bigint "created_by_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_by_id"], name: "index_ideas_on_created_by_id"
    t.index ["model_asset_id"], name: "index_ideas_on_model_asset_id", unique: true
  end

  create_table "inventories", force: :cascade do |t|
    t.bigint "product_id", null: false
    t.integer "stock", default: 0, null: false
    t.integer "reserved", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["product_id"], name: "index_inventories_on_product_id", unique: true
  end

  create_table "materials", force: :cascade do |t|
    t.string "code", null: false
    t.string "name", null: false
    t.string "unit", default: "個", null: false
    t.decimal "stock", precision: 12, scale: 2, default: "0.0", null: false
    t.decimal "reorder_point", precision: 12, scale: 2, default: "0.0", null: false
    t.integer "unit_cost_cents", default: 0, null: false
    t.string "supplier", default: "", null: false
    t.text "note", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_materials_on_code", unique: true
  end

  create_table "mcp_call_logs", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "principal_kind", null: false
    t.bigint "token_id"
    t.string "oauth_client_id"
    t.string "tool", null: false
    t.boolean "ok", null: false
    t.string "error_code"
    t.jsonb "target_ids"
    t.integer "duration_ms", null: false
    t.datetime "created_at", null: false
    t.index ["created_at"], name: "index_mcp_call_logs_on_created_at"
    t.index ["user_id", "created_at"], name: "index_mcp_call_logs_on_user_id_and_created_at"
  end

  create_table "mcp_idempotency_keys", primary_key: ["user_id", "tool", "request_id"], force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "tool", null: false
    t.uuid "request_id", null: false
    t.jsonb "result", null: false
    t.datetime "created_at", null: false
    t.index ["created_at"], name: "index_mcp_idempotency_keys_on_created_at"
  end

  create_table "mcp_tokens", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "name", null: false
    t.string "token_digest", null: false
    t.string "permission", null: false
    t.datetime "expires_at", null: false
    t.datetime "last_used_at"
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.index ["token_digest"], name: "index_mcp_tokens_on_token_digest", unique: true
    t.index ["user_id"], name: "index_mcp_tokens_on_user_id"
  end

  create_table "model_assets", force: :cascade do |t|
    t.string "name", null: false
    t.text "description", default: "", null: false
    t.string "license", default: "", null: false
    t.text "assembly_notes", default: "", null: false
    t.boolean "for_sale", default: false, null: false
    t.integer "price_cents", default: 0, null: false
    t.bigint "product_id"
    t.bigint "created_by_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "kind", default: "model", null: false
    t.index ["created_by_id"], name: "index_model_assets_on_created_by_id"
    t.index ["kind"], name: "index_model_assets_on_kind"
    t.index ["product_id"], name: "index_model_assets_on_product_id", unique: true
  end

  create_table "model_photos", force: :cascade do |t|
    t.bigint "model_asset_id", null: false
    t.string "kind", null: false
    t.string "caption", default: "", null: false
    t.integer "position", null: false
    t.boolean "featured", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["model_asset_id", "kind", "position"], name: "index_model_photos_on_model_asset_id_and_kind_and_position"
    t.index ["model_asset_id"], name: "index_model_photos_on_model_asset_id"
  end

  create_table "model_versions", force: :cascade do |t|
    t.bigint "model_asset_id", null: false
    t.integer "number", null: false
    t.text "note", default: "", null: false
    t.bigint "created_by_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "minor", default: 0, null: false
    t.jsonb "file_categories", default: {}, null: false
    t.index ["created_by_id"], name: "index_model_versions_on_created_by_id"
    t.index ["model_asset_id", "number", "minor"], name: "index_model_versions_on_model_asset_id_and_number_and_minor", unique: true
    t.index ["model_asset_id"], name: "index_model_versions_on_model_asset_id"
  end

  create_table "oauth_flows", force: :cascade do |t|
    t.string "mode", limit: 8, null: false
    t.bigint "user_id"
    t.string "intent_hash", limit: 64
    t.string "state_hash", limit: 64
    t.string "nonce", limit: 64
    t.string "server_verifier", limit: 64
    t.string "client_challenge", limit: 64
    t.string "return_to", limit: 2048
    t.string "result_hash", limit: 64
    t.string "result_subject"
    t.string "result_email"
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.index ["expires_at"], name: "index_oauth_flows_on_expires_at"
    t.index ["intent_hash"], name: "index_oauth_flows_on_intent_hash", unique: true
    t.index ["result_hash"], name: "index_oauth_flows_on_result_hash", unique: true
    t.index ["state_hash"], name: "index_oauth_flows_on_state_hash", unique: true
  end

  create_table "order_events", force: :cascade do |t|
    t.bigint "order_id", null: false
    t.bigint "actor_id"
    t.string "from_status"
    t.string "status", null: false
    t.string "note", default: "", null: false
    t.datetime "created_at", null: false
    t.string "via", default: "app", null: false
    t.index ["actor_id"], name: "index_order_events_on_actor_id"
    t.index ["order_id"], name: "index_order_events_on_order_id"
    t.index ["status", "created_at"], name: "index_order_events_on_status_and_created_at"
  end

  create_table "order_items", force: :cascade do |t|
    t.bigint "order_id", null: false
    t.bigint "product_id", null: false
    t.integer "quantity", null: false
    t.integer "unit_price_cents", null: false
    t.integer "line_total_cents", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["order_id"], name: "index_order_items_on_order_id"
    t.index ["product_id"], name: "index_order_items_on_product_id"
  end

  create_table "orders", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "address_id"
    t.string "status", default: "received", null: false
    t.integer "subtotal_cents", default: 0, null: false
    t.integer "tax_cents", default: 0, null: false
    t.integer "shipping_cents", default: 0, null: false
    t.integer "total_cents", default: 0, null: false
    t.string "currency", default: "JPY", null: false
    t.string "stripe_payment_intent_id"
    t.datetime "placed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "paid_at"
    t.datetime "materials_consumed_at"
    t.date "due_on"
    t.bigint "assignee_id"
    t.string "payment_kind", default: "transfer", null: false
    t.string "stripe_checkout_session_id"
    t.string "stripe_invoice_id"
    t.bigint "subscription_id"
    t.bigint "service_request_id"
    t.index ["address_id"], name: "index_orders_on_address_id"
    t.index ["assignee_id"], name: "index_orders_on_assignee_id"
    t.index ["placed_at"], name: "index_orders_on_placed_at"
    t.index ["service_request_id"], name: "index_orders_on_service_request_id", unique: true, where: "((status)::text <> 'cancelled'::text)"
    t.index ["status"], name: "index_orders_on_status"
    t.index ["stripe_checkout_session_id"], name: "index_orders_on_stripe_checkout_session_id"
    t.index ["stripe_invoice_id"], name: "index_orders_on_stripe_invoice_id", unique: true
    t.index ["subscription_id"], name: "index_orders_on_subscription_id"
    t.index ["user_id"], name: "index_orders_on_user_id"
  end

  create_table "product_embeddings", primary_key: "product_id", force: :cascade do |t|
    t.vector "embedding", limit: 1536
    t.datetime "indexed_at"
    t.index ["embedding"], name: "index_product_embeddings_on_embedding", opclass: :vector_cosine_ops, using: :ivfflat
    t.index ["product_id"], name: "index_product_embeddings_on_product_id"
  end

  create_table "product_materials", force: :cascade do |t|
    t.bigint "product_id", null: false
    t.bigint "material_id", null: false
    t.decimal "quantity", precision: 12, scale: 3, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["material_id"], name: "index_product_materials_on_material_id"
    t.index ["product_id", "material_id"], name: "index_product_materials_on_product_id_and_material_id", unique: true
    t.index ["product_id"], name: "index_product_materials_on_product_id"
  end

  create_table "products", force: :cascade do |t|
    t.bigint "category_id", null: false
    t.string "sku", null: false
    t.string "name", null: false
    t.text "description", default: "", null: false
    t.string "tags", default: [], array: true
    t.integer "price_cents", null: false
    t.string "currency", default: "JPY", null: false
    t.boolean "is_subscribable", default: false, null: false
    t.datetime "published_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "image_url", default: "", null: false
    t.boolean "is_digital", default: false, null: false
    t.string "license", default: "", null: false
    t.index ["category_id"], name: "index_products_on_category_id"
    t.index ["description"], name: "index_products_on_description_trgm", opclass: :gin_trgm_ops, using: :gin
    t.index ["is_digital"], name: "index_products_on_is_digital"
    t.index ["name"], name: "index_products_on_name_trgm", opclass: :gin_trgm_ops, using: :gin
    t.index ["published_at"], name: "index_products_on_published_at"
    t.index ["sku"], name: "index_products_on_sku", unique: true
    t.index ["tags"], name: "index_products_on_tags", using: :gin
  end

  create_table "service_requests", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "product_id"
    t.string "kind", null: false
    t.string "status", default: "pending", null: false
    t.string "subject", default: "", null: false
    t.datetime "preferred_at"
    t.integer "budget_cents"
    t.text "body", default: "", null: false
    t.string "contact_phone", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "order_id"
    t.text "reply", default: "", null: false
    t.datetime "replied_at"
    t.bigint "ai_message_id"
    t.string "via", default: "app", null: false
    t.integer "quote_unit_price_cents"
    t.integer "quote_quantity"
    t.date "quote_due_on"
    t.datetime "quoted_at"
    t.datetime "quote_notified_at"
    t.index ["ai_message_id"], name: "index_service_requests_on_ai_message_id", unique: true
    t.index ["order_id"], name: "index_service_requests_on_order_id"
    t.index ["product_id"], name: "index_service_requests_on_product_id"
    t.index ["status"], name: "index_service_requests_on_status"
    t.index ["user_id", "kind"], name: "index_service_requests_on_user_id_and_kind"
    t.index ["user_id"], name: "index_service_requests_on_user_id"
  end

  create_table "shipments", force: :cascade do |t|
    t.bigint "order_id", null: false
    t.string "carrier"
    t.string "tracking_number"
    t.string "status", default: "preparing", null: false
    t.datetime "shipped_at"
    t.datetime "delivered_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["order_id"], name: "index_shipments_on_order_id", unique: true
  end

  create_table "shop_settings", force: :cascade do |t|
    t.string "seller_name", default: "", null: false
    t.string "representative_name", default: "", null: false
    t.string "address", default: "", null: false
    t.string "phone", default: "", null: false
    t.string "email", default: "", null: false
    t.boolean "disclose_on_request", default: false, null: false
    t.string "contact_hours", default: "", null: false
    t.text "transfer_payment_due", default: "", null: false
    t.text "shipping_lead_time", default: "", null: false
    t.text "returns_policy", default: "", null: false
    t.text "extra_notes", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "stripe_webhook_events", primary_key: "event_id", id: :string, force: :cascade do |t|
    t.string "event_type", null: false
    t.datetime "processed_at", null: false
  end

  create_table "subscription_deliveries", force: :cascade do |t|
    t.bigint "subscription_id", null: false
    t.bigint "order_id"
    t.date "scheduled_on", null: false
    t.string "status", default: "scheduled", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["order_id"], name: "index_subscription_deliveries_on_order_id"
    t.index ["subscription_id", "scheduled_on"], name: "idx_on_subscription_id_scheduled_on_b2761f8323", unique: true
    t.index ["subscription_id"], name: "index_subscription_deliveries_on_subscription_id"
  end

  create_table "subscription_plans", force: :cascade do |t|
    t.string "name", null: false
    t.string "code", null: false
    t.integer "interval_days", null: false
    t.integer "discount_percent", default: 0, null: false
    t.text "description", default: "", null: false
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_subscription_plans_on_code", unique: true
  end

  create_table "subscriptions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "subscription_plan_id", null: false
    t.bigint "product_id", null: false
    t.bigint "address_id", null: false
    t.string "status", default: "active", null: false
    t.integer "quantity", default: 1, null: false
    t.integer "interval_days", null: false
    t.date "next_delivery_on", null: false
    t.string "stripe_subscription_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "unit_price_cents"
    t.string "stripe_checkout_session_id"
    t.index ["address_id"], name: "index_subscriptions_on_address_id"
    t.index ["next_delivery_on"], name: "index_subscriptions_on_next_delivery_on"
    t.index ["product_id"], name: "index_subscriptions_on_product_id"
    t.index ["status"], name: "index_subscriptions_on_status"
    t.index ["stripe_subscription_id"], name: "index_subscriptions_on_stripe_subscription_id", unique: true
    t.index ["subscription_plan_id"], name: "index_subscriptions_on_subscription_plan_id"
    t.index ["user_id"], name: "index_subscriptions_on_user_id"
  end

  create_table "tips", force: :cascade do |t|
    t.bigint "order_id", null: false
    t.bigint "user_id", null: false
    t.integer "amount_cents", null: false
    t.text "message", default: "", null: false
    t.string "status", default: "pending", null: false
    t.datetime "paid_at"
    t.bigint "confirmed_by_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "payment_kind", default: "transfer", null: false
    t.string "stripe_checkout_session_id"
    t.string "stripe_payment_intent_id"
    t.index ["confirmed_by_id"], name: "index_tips_on_confirmed_by_id"
    t.index ["order_id"], name: "index_tips_on_order_id"
    t.index ["status", "created_at"], name: "index_tips_on_status_and_created_at"
    t.index ["stripe_checkout_session_id"], name: "index_tips_on_stripe_checkout_session_id"
    t.index ["user_id"], name: "index_tips_on_user_id"
  end

  create_table "user_identities", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "provider", limit: 32, null: false
    t.string "subject", null: false
    t.string "email"
    t.datetime "last_login_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["provider", "subject"], name: "index_user_identities_on_provider_and_subject", unique: true
    t.index ["user_id", "provider"], name: "index_user_identities_on_user_id_and_provider", unique: true
  end

  create_table "users", force: :cascade do |t|
    t.string "email", null: false
    t.string "password_digest", null: false
    t.string "name", default: "", null: false
    t.string "role", default: "member", null: false
    t.string "stripe_customer_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.text "admin_note", default: "", null: false
    t.string "permissions", default: [], null: false, array: true
    t.boolean "sso_only", default: false, null: false
    t.string "mcp_access", default: "off", null: false
    t.boolean "mcp_staff_tools", default: false, null: false
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["role"], name: "index_users_on_role"
  end

  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "addresses", "users"
  add_foreign_key "ai_conversations", "users"
  add_foreign_key "ai_messages", "ai_conversations"
  add_foreign_key "assembly_steps", "model_assets"
  add_foreign_key "cart_items", "carts"
  add_foreign_key "cart_items", "products"
  add_foreign_key "carts", "users"
  add_foreign_key "categories", "categories", column: "parent_id"
  add_foreign_key "ideas", "model_assets", on_delete: :nullify
  add_foreign_key "ideas", "users", column: "created_by_id"
  add_foreign_key "inventories", "products"
  add_foreign_key "mcp_call_logs", "users", on_delete: :cascade
  add_foreign_key "mcp_idempotency_keys", "users", on_delete: :cascade
  add_foreign_key "mcp_tokens", "users", on_delete: :cascade
  add_foreign_key "model_assets", "products"
  add_foreign_key "model_assets", "users", column: "created_by_id"
  add_foreign_key "model_photos", "model_assets"
  add_foreign_key "model_versions", "model_assets"
  add_foreign_key "model_versions", "users", column: "created_by_id"
  add_foreign_key "oauth_flows", "users", on_delete: :cascade
  add_foreign_key "order_events", "orders"
  add_foreign_key "order_events", "users", column: "actor_id"
  add_foreign_key "order_items", "orders"
  add_foreign_key "order_items", "products"
  add_foreign_key "orders", "addresses"
  add_foreign_key "orders", "service_requests"
  add_foreign_key "orders", "subscriptions"
  add_foreign_key "orders", "users"
  add_foreign_key "orders", "users", column: "assignee_id"
  add_foreign_key "product_embeddings", "products"
  add_foreign_key "product_materials", "materials"
  add_foreign_key "product_materials", "products"
  add_foreign_key "products", "categories"
  add_foreign_key "service_requests", "ai_messages", on_delete: :nullify
  add_foreign_key "service_requests", "orders"
  add_foreign_key "service_requests", "products"
  add_foreign_key "service_requests", "users"
  add_foreign_key "shipments", "orders"
  add_foreign_key "subscription_deliveries", "orders"
  add_foreign_key "subscription_deliveries", "subscriptions"
  add_foreign_key "subscriptions", "addresses"
  add_foreign_key "subscriptions", "products"
  add_foreign_key "subscriptions", "subscription_plans"
  add_foreign_key "subscriptions", "users"
  add_foreign_key "tips", "orders"
  add_foreign_key "tips", "users"
  add_foreign_key "tips", "users", column: "confirmed_by_id"
  add_foreign_key "user_identities", "users", on_delete: :cascade
end
