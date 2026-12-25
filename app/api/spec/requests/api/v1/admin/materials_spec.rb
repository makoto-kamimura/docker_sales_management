require "rails_helper"

RSpec.describe "Admin materials (材料管理)", type: :request do
  let(:maker) { create(:user, :staff) }
  let(:headers) { auth_headers(maker) }

  def body
    response.parsed_body
  end

  it "登録・変更・在庫の増減・削除ができる" do
    post "/api/v1/admin/materials", params: { code: "LTH-1", name: "ヌメ革", unit: "枚", stock: 10, reorder_point: 3 },
                                    headers: headers, as: :json
    expect(response).to have_http_status(:created)
    expect(body).to include("code" => "LTH-1", "stock" => 10.0, "low" => false)
    id = body["id"]

    post "/api/v1/admin/materials/#{id}/adjust", params: { delta: -7.5 }, headers: headers, as: :json
    expect(body).to include("stock" => 2.5, "low" => true)

    patch "/api/v1/admin/materials/#{id}", params: { reorder_point: 1 }, headers: headers, as: :json
    expect(body).to include("reorder_point" => 1.0, "low" => false)

    delete "/api/v1/admin/materials/#{id}", headers: headers
    expect(response).to have_http_status(:no_content)
    expect(Material.exists?(id)).to be(false)
  end

  it "コードの重複は 422、増減の数がなければ 400" do
    material = create(:material)
    post "/api/v1/admin/materials", params: { code: material.code, name: "別の材料", unit: "g" }, headers: headers, as: :json
    expect(response).to have_http_status(:unprocessable_content)
    post "/api/v1/admin/materials/#{material.id}/adjust", params: {}, headers: headers, as: :json
    expect(response).to have_http_status(:bad_request)
  end

  it "制作待ちの注文で使う分を差し引いた見込みを返し、制作を始めると在庫から引く" do
    material = create(:material, stock: 100)
    product = create(:product, :stocked)
    product.product_materials.create!(material: material, quantity: 30)
    order = create(:order, product: product, quantity: 2)

    get "/api/v1/admin/materials", headers: headers
    expect(body.first).to include("required_for_queue" => 0.0) # 入金確認前は数えない

    %w[paid awaiting_production].each { |status| OrderWorkflow.new(order).transition!(status) }
    get "/api/v1/admin/materials", headers: headers
    expect(body.first).to include("stock" => 100.0, "required_for_queue" => 60.0, "projected_stock" => 40.0)
    expect(body.first["products"].map { |p| p["id"] }).to eq([ product.id ])

    OrderWorkflow.new(order).transition!("in_production")
    get "/api/v1/admin/materials", headers: headers
    expect(body.first).to include("stock" => 40.0, "required_for_queue" => 0.0, "projected_stock" => 40.0)
  end
end
