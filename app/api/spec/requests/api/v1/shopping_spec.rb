require "rails_helper"

RSpec.describe "商品の閲覧・カート・注文", type: :request do
  let(:buyer) { create(:user) }
  let(:headers) { auth_headers(buyer) }
  let(:category) { create(:category, slug: "handmade") }
  let!(:product) { create(:product, :stocked, category: category, name: "木のスプーン", price_cents: 1_200, tags: %w[木 台所]) }

  def body
    response.parsed_body
  end

  def add(target, quantity = 1)
    post "/api/v1/cart/items", params: { product_id: target.id, quantity: quantity }, headers: headers, as: :json
  end

  describe "商品の一覧と詳細" do
    let!(:bowl) { create(:product, :stocked, category: category, name: "木の器", price_cents: 4_800, tags: %w[木]) }

    it "価格・タグ・カテゴリ・言葉で絞り込み、並べ替えられる" do
      { { max_price: 2_000 } => [ product.id ], { tags: %w[台所] } => [ product.id ], { q: "スプーン" } => [ product.id ],
        { sort: "price_desc" } => [ bowl.id, product.id ], { category_slug: "none" } => [] }.each do |params, ids|
        get "/api/v1/products", params: params
        expect(body.map { |p| p["id"] }).to eq(ids), params.inspect
      end
    end

    it "詳細は在庫数と説明を返し、ないものは 404" do
      get "/api/v1/products/#{product.id}"
      expect(body).to include("stock" => 10, "in_stock" => true, "description" => "説明")
      get "/api/v1/products/0"
      expect(response).to have_http_status(:not_found)
      expect(body.dig("error", "code")).to eq("not_found")
    end
  end

  describe "公開していない商品" do
    let!(:draft) { create(:product, :stocked, category: category, published_at: nil) }
    let!(:upcoming) { create(:product, :stocked, category: category, published_at: 1.day.from_now) }

    it "一覧・詳細・カートで扱わない" do
      get "/api/v1/products"
      expect(body.map { |p| p["id"] }).to eq([ product.id ])
      [ draft, upcoming ].each do |p|
        get "/api/v1/products/#{p.id}"
        expect(response).to have_http_status(:not_found)
        add(p)
        expect(response).to have_http_status(:not_found)
      end
    end

    it "カートに入れたあとで公開を止めた商品は、注文できない" do
      add(product)
      product.update!(published_at: nil)
      post "/api/v1/orders", params: { address_id: create(:address, user: buyer).id }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      expect(body.dig("error", "message")).to include("現在お取り扱いしていない商品です")
      expect(product.inventory.reload.reserved).to eq(0)
    end
  end

  describe "カート" do
    it "同じ商品は数量を足し、数量の変更と削除ができて、税と送料込みの合計を返す" do
      add(product, 1)
      add(product, 2)
      expect(body).to include("quantity" => 3, "line_total_cents" => 3_600)
      item_id = body["id"]

      get "/api/v1/cart", headers: headers
      expect(body).to include("total_items" => 3, "subtotal_cents" => 3_600, "tax_cents" => 360, "shipping_cents" => 500,
                              "total_cents" => 4_460, "requires_shipping" => true)

      patch "/api/v1/cart/items/#{item_id}", params: { quantity: 5 }, headers: headers, as: :json
      get "/api/v1/cart", headers: headers
      expect(body).to include("subtotal_cents" => 6_000, "shipping_cents" => 0) # 5,000円以上は送料無料

      delete "/api/v1/cart/items/#{item_id}", headers: headers
      expect(response).to have_http_status(:no_content)
      get "/api/v1/cart", headers: headers
      expect(body["items"]).to eq([])
    end

    it "ほかの人のカートの行は変えられず、未ログインは 401" do
      add(product)
      item_id = body["id"]
      patch "/api/v1/cart/items/#{item_id}", params: { quantity: 9 }, headers: auth_headers(create(:user)), as: :json
      expect(response).to have_http_status(:not_found)
      get "/api/v1/cart"
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe "注文" do
    let(:address) { create(:address, user: buyer) }

    def place(params = { address_id: address.id })
      post "/api/v1/orders", params: params, headers: headers, as: :json
    end

    it "カートから注文を作り、在庫を仮押さえしてカートを空にする" do
      add(product, 2)
      place
      expect(response).to have_http_status(:created)
      expect(body).to include("status" => "received", "payment_kind" => "transfer", "subtotal_cents" => 2_400, "total_cents" => 3_140)
      expect(product.inventory.reload).to have_attributes(stock: 10, reserved: 2)
      expect(buyer.cart.items.reload).to be_empty

      get "/api/v1/orders", headers: headers
      expect(body.map { |o| o["item_count"] }).to eq([ 1 ])
    end

    it "空のカート・在庫不足・ほかの人の住所では注文できない" do
      place
      expect(body.dig("error", "message")).to eq("カートが空です")

      add(product, 11)
      place
      expect(body.dig("error", "message")).to include("在庫不足")

      place(address_id: create(:address).id)
      expect(response).to have_http_status(:not_found)
      expect(Order.count).to eq(0)
    end

    it "ほかの人の注文は見えない" do
      other = create(:order)
      get "/api/v1/orders/#{other.id}", headers: headers
      expect(response).to have_http_status(:not_found)
      get "/api/v1/orders", headers: headers
      expect(body).to eq([])
    end
  end
end
