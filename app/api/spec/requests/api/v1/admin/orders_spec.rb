require "rails_helper"

RSpec.describe "Admin orders (注文管理)", type: :request do
  let(:clerk) { create(:user, role: "staff", permissions: %w[orders]) }
  let(:maker) { create(:user, :staff, name: "製作 花子") }
  let(:headers) { auth_headers(clerk) }
  let(:product) { create(:product, :stocked, price_cents: 2_000) }
  let(:order) { create(:order, product: product, quantity: 2) }

  def body
    response.parsed_body
  end

  def update_order(params)
    patch "/api/v1/admin/orders/#{order.id}", params: params, headers: headers, as: :json
  end

  describe "一覧" do
    it "ステータス・担当・期間で絞り込める" do
      old = create(:order, placed_at: Time.zone.parse("2026-01-10 12:00"))
      recent = create(:order, placed_at: Time.zone.parse("2026-02-10 12:00"))
      recent.update!(assignee: maker)
      OrderWorkflow.new(old).transition!("paid")

      get "/api/v1/admin/orders", headers: headers
      expect(body.map { |o| o["id"] }).to eq([ recent.id, old.id ])
      get "/api/v1/admin/orders", params: { status: "paid" }, headers: headers
      expect(body.map { |o| o["id"] }).to eq([ old.id ])
      get "/api/v1/admin/orders", params: { assignee_id: maker.id }, headers: headers
      expect(body.map { |o| o["id"] }).to eq([ recent.id ])
      get "/api/v1/admin/orders", params: { from: "2026-01-01", to: "2026-02-01" }, headers: headers
      expect(body.map { |o| o["id"] }).to eq([ old.id ])
    end

    it "日付の形が正しくなければ 400" do
      get "/api/v1/admin/orders", params: { from: "2026-13-99" }, headers: headers
      expect(response).to have_http_status(:bad_request)
      expect(body.dig("error", "code")).to eq("bad_date")
    end
  end

  describe "ステータスの変更" do
    it "入金確認で在庫を出庫し、発送で追跡番号を記録して、履歴に操作した人を残す" do
      order
      expect(product.inventory.reload).to have_attributes(stock: 10, reserved: 2)

      update_order(status: "paid", note: "振込を確認")
      expect(response).to have_http_status(:ok)
      expect(product.inventory.reload).to have_attributes(stock: 8, reserved: 0)

      update_order(status: "shipped", carrier: "ヤマト運輸", tracking_number: "1234-5678")
      expect(body["shipment"]).to include("status" => "shipped", "carrier" => "ヤマト運輸", "tracking_number" => "1234-5678")
      expect(body["events"].last).to include("status" => "shipped", "from_status" => "paid", "via" => "app")
      expect(body["events"].map { |e| e["note"] }).to include("振込を確認")
      expect(body["events"].last["actor"]).to include("id" => clerk.id)

      update_order(status: "completed")
      expect(body.dig("shipment", "status")).to eq("delivered")
    end

    it "入金確認前の制作と、キャンセル後の変更は 422。入金前のキャンセルは仮押さえを戻す" do
      update_order(status: "in_production")
      expect(response).to have_http_status(:unprocessable_content)
      expect(body.dig("error", "code")).to eq("bad_transition")

      update_order(status: "cancelled")
      expect(product.inventory.reload).to have_attributes(stock: 10, reserved: 0)
      update_order(status: "paid")
      expect(response).to have_http_status(:unprocessable_content)
      expect(order.reload.status).to eq("cancelled")
    end

    it "担当と納期を決められ、担当の変更は履歴に残る" do
      update_order(assignee_id: maker.id, due_on: "2026-03-01")
      expect(body).to include("due_on" => "2026-03-01", "status" => "received")
      expect(body["assignee"]).to include("name" => "製作 花子")
      expect(body["events"].last["note"]).to eq("製作担当: 製作 花子")
    end
  end
end
