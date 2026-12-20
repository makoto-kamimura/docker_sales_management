require "rails_helper"

RSpec.describe "MCP のツール", :mcp, type: :request do
  let(:user) { mcp_user }
  let(:token) { mcp_token(user) }

  describe "会員のツール" do
    let!(:cat) { create(:category, slug: "keyholder", name: "キーホルダー") }
    let!(:cheap) { create(:product, :stocked, category: cat, name: "猫のキーホルダー", price_cents: 1_500) }
    let!(:pricey) { create(:product, :stocked, category: cat, name: "犬のキーホルダー", price_cents: 3_000) }
    let!(:hidden) { create(:product, category: create(:category, active: false), name: "販売停止のキーホルダー") }

    it "search_products は店頭の商品をカテゴリと価格で絞る" do
      body = call_tool(token, "search_products", { query: "キーホルダー", max_price: 2_000 })
      names = structured(body)["products"].map { |p| p["name"] }
      expect(names).to eq([ "猫のキーホルダー" ])
      expect(structured(body)["products"].first).to include("url" => "https://sales.test/products/#{cheap.id}", "in_stock" => true)

      names = structured(call_tool(token, "search_products", { category_slug: "keyholder" }))["products"].map { |p| p["name"] }
      expect(names).to contain_exactly("猫のキーホルダー", "犬のキーホルダー")
    end

    it "get_product は販売していない商品を not_found にする" do
      expect(structured(call_tool(token, "get_product", { product_id: cheap.id })).dig("product", "description")).to eq("説明")
      body = call_tool(token, "get_product", { product_id: hidden.id })
      expect(body.dig("result", "isError")).to be(true)
      expect(body.dig("result", "structuredContent")).to be_nil
      expect(tool_error_text(body)).to start_with("[not_found]")
    end

    it "get_storefront はカテゴリと受付の状況を返す" do
      s = structured(call_tool(token, "get_storefront"))
      expect(s["categories"].map { |c| c["slug"] }).to include("keyholder")
      expect(s.dig("custom_orders", "accepting")).to be(false)
    end

    it "自分の注文だけを読め、住所・電話は返さない" do
      mine = create(:order, user: user, product: cheap)
      other = create(:order, product: cheap)
      s = structured(call_tool(token, "list_my_orders"))
      expect(s["orders"].map { |o| o["id"] }).to eq([ mine.id ])

      detail = structured(call_tool(token, "get_my_order", { order_id: mine.id }))["order"]
      expect(detail["items"].first).to include("name" => "猫のキーホルダー", "quantity" => 1)
      expect(detail.to_json).not_to include("千代田")
      expect(tool_error_text(call_tool(token, "get_my_order", { order_id: other.id }))).to start_with("[not_found]")
    end

    it "list_my_orders は cursor で続きを読む" do
      3.times { create(:order, user: user, product: cheap) }
      first = structured(call_tool(token, "list_my_orders", { limit: 2 }))
      expect(first["orders"].size).to eq(2)
      rest = structured(call_tool(token, "list_my_orders", { limit: 2, cursor: first["next_cursor"] }))
      expect(rest["orders"].size).to eq(1)
      expect(rest["next_cursor"]).to be_nil
      expect(tool_error_text(call_tool(token, "list_my_orders", { cursor: "bogus" }))).to start_with("[invalid]")
    end

    it "send_inquiry は AI からの印を付けて作り、他人の注文は not_found。べき等" do
      key = SecureRandom.uuid
      order = create(:order, user: user, product: cheap)
      body = call_tool(token, "send_inquiry", { subject: "納期", body: "いつ届きますか", order_id: order.id, request_id: key })
      req = ServiceRequest.find(structured(body).dig("request", "id"))
      expect([ req.kind, req.via, req.order_id, req.status ]).to eq([ "inquiry", "mcp", order.id, "pending" ])

      expect {
        again = call_tool(token, "send_inquiry", { subject: "納期", body: "いつ届きますか", order_id: order.id, request_id: key })
        expect(structured(again)).to eq(structured(body))
      }.not_to change(ServiceRequest, :count)

      other = create(:order, product: cheap)
      expect(tool_error_text(call_tool(token, "send_inquiry", { subject: "x", body: "y", order_id: other.id }))).to start_with("[not_found]")
    end

    it "list_my_requests は自分の依頼と回答だけ" do
      create(:service_request, user: user, reply: "来週届きます")
      create(:service_request)
      s = structured(call_tool(token, "list_my_requests"))
      expect(s["requests"].size).to eq(1)
      expect(s["requests"].first["reply"]).to eq("来週届きます")
    end

    describe "request_custom_order" do
      let(:args) { { what: "スマホスタンド", quantity: 2, material: "PLA", budget_cents: 5_000, confirmed_by_user: true } }

      it "受け付けていないときは conflict、確認がなければ confirmation_required" do
        expect(tool_error_text(call_tool(token, "request_custom_order", args))).to start_with("[conflict]")
        create(:category, :custom)
        expect(tool_error_text(call_tool(token, "request_custom_order", args.merge(confirmed_by_user: false))))
          .to start_with("[confirmation_required]")
      end

      it "依頼書を AI コンシェルジュと同じ形で作り、経路を残す" do
        create(:category, :custom)
        body = call_tool(token, "request_custom_order", args.merge(preferred_at: 10.days.from_now.to_date.iso8601))
        req = ServiceRequest.find(structured(body).dig("request", "id"))
        expect([ req.kind, req.via, req.subject, req.budget_cents ]).to eq([ "custom", "mcp", "スマホスタンド 2個", 5_000 ])
        expect(req.body).to include("経路: AI アシスタント（MCP）", "- 素材: PLA", "- 数量: 2個")
        expect(req.from_concierge?).to be(false)

        past = call_tool(token, "request_custom_order", args.merge(preferred_at: Date.current.iso8601))
        expect(tool_error_text(past)).to start_with("[invalid]")

        get "/api/v1/service_requests", headers: auth_headers(user)
        expect(response.parsed_body.first).to include("via" => "mcp", "drafted" => true, "from_concierge" => false)
      end
    end

    it "引数の誤りは -32602 と項目ごとの理由" do
      body = call_tool(token, "search_products", { limit: 0, extra: 1 })
      expect(body.dig("error", "code")).to eq(-32_602)
      expect(body.dig("error", "data", "errors").map { |e| e["path"] }).to contain_exactly("/limit", "/extra")
    end

    it "呼び出しを記録し、引数の本文は残さない" do
      call_tool(token, "search_products", { query: "ひみつの言葉" })
      call_tool(token, "get_product", { product_id: hidden.id })
      logs = McpCallLog.order(:id).last(2)
      expect(logs.map { |l| [ l.tool, l.ok, l.error_code ] }).to eq([ [ "search_products", true, nil ], [ "get_product", false, "not_found" ] ])
      expect(logs.last.target_ids).to eq([ hidden.id.to_s ])
      expect(McpCallLog.pluck(:target_ids).to_json).not_to include("ひみつ")
    end
  end

  describe "スタッフのツール" do
    let(:staff) { mcp_user(role: "admin", mcp_staff_tools: true) }
    let(:st) { mcp_token(staff) }
    let(:material) { create(:material, name: "PLA", stock: 1_000, reorder_point: 200) }
    let(:product) do
      create(:product, :stocked).tap { |p| p.product_materials.create!(material: material, quantity: 30) }
    end
    let(:customer) { create(:user, name: "山田花子") }
    let(:order) { create(:order, user: customer, product: product, quantity: 2) }

    it "注文の一覧と詳細は顧客の名前だけで、住所・電話・メールアドレスを返さない" do
      order
      list = structured(call_tool(st, "list_orders_admin", { status: "received" }))
      expect(list["orders"].first).to include("id" => order.id, "customer_name" => "山田花子")
      detail = structured(call_tool(st, "get_order_admin", { order_id: order.id }))["order"]
      expect(detail["customer_name"]).to eq("山田花子")
      json = detail.to_json
      expect(json).not_to include(customer.email)
      expect(json).not_to include("千代田")
    end

    it "list_service_requests_admin は未対応の依頼を返す" do
      create(:service_request, user: customer)
      s = structured(call_tool(st, "list_service_requests_admin", { status: "pending" }))
      expect(s["requests"].first).to include("customer_name" => "山田花子", "via" => "app")
      expect(s["requests"].first.keys).not_to include("email")
    end

    describe "advance_production" do
      before do
        OrderWorkflow.new(order, actor: staff).transition!("paid")
        OrderWorkflow.new(order, actor: staff).transition!("awaiting_production")
      end

      it "制作中へは確認を求め、材料を 1 回だけ減らして、AI の印を残す" do
        body = call_tool(st, "advance_production", { order_id: order.id, to_status: "in_production" })
        expect(tool_error_text(body)).to start_with("[confirmation_required]")

        body = call_tool(st, "advance_production", { order_id: order.id, to_status: "in_production", confirmed_by_user: true, note: "AI から" })
        s = structured(body)
        expect(s.dig("card", "status")).to eq("in_production")
        expect(s["materials_consumed"]).to eq([ { "name" => "PLA", "quantity" => 60.0, "unit" => "g" } ])
        expect(material.reload.stock).to eq(940)
        event = order.events.reload.last
        expect([ event.via, event.note, event.actor_id ]).to eq([ "mcp", "AI から", staff.id ])
        get "/api/v1/admin/orders/#{order.id}", headers: auth_headers(staff)
        expect(response.parsed_body["events"].last).to include("via" => "mcp", "status" => "in_production")

        call_tool(st, "advance_production", { order_id: order.id, to_status: "inspection" })
        expect(material.reload.stock).to eq(940)
        expect(order.reload.status).to eq("inspection")
      end

      it "2 つ先・逆向き・制作の工程の外は conflict" do
        expect(tool_error_text(call_tool(st, "advance_production", { order_id: order.id, to_status: "inspection" }))).to start_with("[conflict]")
        order.update!(status: "inspection")
        expect(tool_error_text(call_tool(st, "advance_production", { order_id: order.id, to_status: "in_production", confirmed_by_user: true })))
          .to start_with("[conflict]")
      end

      it "入金確認の前は conflict" do
        fresh = create(:order, product: product)
        fresh.update_columns(status: "awaiting_production")
        expect(tool_error_text(call_tool(st, "advance_production", { order_id: fresh.id, to_status: "in_production", confirmed_by_user: true })))
          .to start_with("[conflict]")
      end
    end

    it "get_production_board と list_materials" do
      order
      board = structured(call_tool(st, "get_production_board"))
      received = board["columns"].find { |c| c["status"] == "received" }
      expect(received["cards"].first).to include("order_id" => order.id, "customer_name" => "山田花子")
      material.update!(stock: 100)
      mats = structured(call_tool(st, "list_materials", { low_only: true }))["materials"]
      expect(mats.map { |m| m["name"] }).to eq([ "PLA" ])
      expect(board.keys).to contain_exactly("columns", "low_materials")
    end

    it "get_sales_summary は期間の売上を返し、逆の期間は invalid" do
      OrderWorkflow.new(order, actor: staff).transition!("paid")
      s = structured(call_tool(st, "get_sales_summary"))
      expect(s["total_orders"]).to eq(1)
      expect(s["top_products"].first["quantity"]).to eq(2)
      expect(s.to_json).not_to include("山田花子")
      expect(tool_error_text(call_tool(st, "get_sales_summary", { from: "2026-02-01", to: "2026-01-01" }))).to start_with("[invalid]")
    end
  end

  it "書くツールは 1 分 20 回まで" do
    20.times { |i| call_tool(token, "send_inquiry", { subject: "s#{i}", body: "b" }) }
    body = call_tool(token, "send_inquiry", { subject: "x", body: "y" })
    expect(response).to have_http_status(:too_many_requests)
    expect(body.dig("error", "code")).to eq(-32_000)
  end
end
