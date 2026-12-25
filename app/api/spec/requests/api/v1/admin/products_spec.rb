require "rails_helper"

RSpec.describe "Admin products (商品・在庫・レシピ)", type: :request do
  let(:seller) { create(:user, role: "staff", permissions: %w[sales]) }
  let(:headers) { auth_headers(seller) }
  let(:category) { create(:category) }

  def body
    response.parsed_body
  end

  describe "商品の登録と変更" do
    it "在庫の初期値つきで登録でき、名前や説明を変えると検索用の埋め込みを作り直す" do
      post "/api/v1/admin/products", headers: headers, as: :json,
                                     params: { category_id: category.id, sku: "NEW-1", name: "革の小銭入れ", description: "手縫い",
                                               price_cents: 3_200, tags: %w[革], initial_stock: 5 }
      expect(response).to have_http_status(:created)
      expect(body).to include("sku" => "NEW-1", "stock" => 5, "reserved" => 0, "tags" => %w[革])

      product = Product.find(body["id"])
      indexed_at = product.embedding.indexed_at
      travel 1.minute do
        patch "/api/v1/admin/products/#{product.id}", params: { price_cents: 3_500 }, headers: headers, as: :json
        expect(product.reload.embedding.indexed_at).to eq(indexed_at)

        patch "/api/v1/admin/products/#{product.id}", params: { name: "革のコインケース" }, headers: headers, as: :json
        expect(body).to include("name" => "革のコインケース", "price_cents" => 3_500)
        expect(product.reload.embedding.indexed_at).to be > indexed_at
      end
    end

    it "SKU の重複と負の価格は 422" do
      existing = create(:product, category: category)
      post "/api/v1/admin/products", headers: headers, as: :json,
                                     params: { category_id: category.id, sku: existing.sku, name: "別の商品", price_cents: 100 }
      expect(response).to have_http_status(:unprocessable_content)

      patch "/api/v1/admin/products/#{existing.id}", params: { price_cents: -1 }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "一覧は公開前の商品も新しい順に返し、件数をヘッダーに入れる" do
      old = create(:product, category: category)
      draft = create(:product, category: category, published_at: nil)
      get "/api/v1/admin/products", params: { per: 1 }, headers: headers
      expect(body.map { |p| p["id"] }).to eq([ draft.id ])
      expect(response.headers["X-Total-Count"]).to eq("2")
      get "/api/v1/admin/products", params: { per: 1, page: 2 }, headers: headers
      expect(body.map { |p| p["id"] }).to eq([ old.id ])
    end
  end

  describe "商品の削除" do
    it "使われていない商品は、在庫ごと消せる" do
      product = create(:product, :stocked, category: category)
      delete "/api/v1/admin/products/#{product.id}", headers: headers
      expect(response).to have_http_status(:no_content)
      expect(Inventory.where(product_id: product.id)).to be_empty
    end

    it "注文・カート・依頼で使われている商品は 422 で、在庫も残る" do
      ordered = create(:product, :stocked, category: category)
      create(:order, product: ordered)
      in_cart = create(:product, :stocked, category: category)
      create(:user).cart.items.create!(product: in_cart, quantity: 1)
      requested = create(:product, :stocked, category: category)
      create(:service_request, :custom, product: requested)

      [ ordered, in_cart, requested ].each do |product|
        delete "/api/v1/admin/products/#{product.id}", headers: headers
        expect(response).to have_http_status(:unprocessable_content)
        expect(body.dig("error", "code")).to eq("product_in_use")
        expect(product.reload.inventory.stock).to eq(10)
      end
    end
  end

  describe "販売在庫" do
    it "在庫数を変えられ、負の数は 422" do
      product = create(:product, :stocked, category: category)
      patch "/api/v1/admin/inventories/#{product.id}", params: { stock: 3 }, headers: headers, as: :json
      expect(body).to include("product_id" => product.id, "stock" => 3, "reserved" => 0)

      patch "/api/v1/admin/inventories/#{product.id}", params: { stock: -1 }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      expect(product.inventory.reload.stock).to eq(3)
    end
  end

  describe "レシピ (制作権限)" do
    let(:maker) { create(:user, :staff) }
    let(:product) { create(:product, category: category) }
    let(:pla) { create(:material) }
    let(:leather) { create(:material, name: "革", unit: "枚") }

    def put_recipe(items, user: maker)
      put "/api/v1/admin/products/#{product.id}/materials", params: { items: items }, headers: auth_headers(user), as: :json
    end

    it "丸ごと置き換える。正しくない行があれば元のまま" do
      put_recipe([ { material_id: pla.id, quantity: 12.5 } ])
      put_recipe([ { material_id: leather.id, quantity: 2 } ])
      expect(body["items"]).to eq([ { "material_id" => leather.id, "name" => "革", "unit" => "枚", "quantity" => 2.0 } ])

      put_recipe([ { material_id: pla.id, quantity: 1 }, { material_id: leather.id, quantity: 0 } ])
      expect(response).to have_http_status(:unprocessable_content)
      get "/api/v1/admin/products/#{product.id}/materials", headers: auth_headers(maker)
      expect(body["items"].map { |i| i["material_id"] }).to eq([ leather.id ])

      put_recipe([], user: seller)
      expect(response).to have_http_status(:forbidden)
    end
  end
end
