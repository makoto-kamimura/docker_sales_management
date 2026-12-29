require "rails_helper"

# オーダーメイド依頼 → 見積もりの提示 (店舗) → 承諾 (お客様) → 注文・制作
RSpec.describe "オーダーメイドの見積もりと注文", type: :request do
  let(:buyer) { create(:user) }
  let(:admin) { create(:user, :admin) }
  let(:address) { create(:address, user: buyer) }
  let!(:category) { create(:category, :custom) }
  let(:req) { create(:service_request, :custom, user: buyer) }

  def body = response.parsed_body

  def quote(by: admin, target: req, **params)
    put "/api/v1/admin/service_requests/#{target.id}/quote",
        params: { unit_price_cents: 3_000, quantity: 2, due_on: "2027-02-01", reply: "この内容で制作できます" }.merge(params),
        headers: auth_headers(by), as: :json
  end

  def accept(by: buyer, target: req, **params)
    post "/api/v1/service_requests/#{target.id}/order",
         params: { address_id: address.id, total_cents: 6_600 }.merge(params), headers: auth_headers(by), as: :json
  end

  def move(order, status, by: admin)
    patch "/api/v1/admin/production/#{order.id}", params: { status: status }, headers: auth_headers(by), as: :json
  end

  describe "見積もりの提示" do
    it "金額・数量・発送予定日と回答を付けて「見積提示」にし、お客様は税・送料込みの合計を見られる" do
      quote
      expect(response).to have_http_status(:ok)
      expect(body).to include("status" => "quoted", "reply" => "この内容で制作できます", "quotable" => true)

      get "/api/v1/service_requests/#{req.id}", headers: auth_headers(buyer)
      expect(body).to include("acceptable" => true)
      expect(body["quote"]).to include("unit_price_cents" => 3_000, "quantity" => 2, "due_on" => "2027-02-01",
                                       "subtotal_cents" => 6_000, "tax_cents" => 600, "shipping_cents" => 0, "total_cents" => 6_600)
      expect(body).not_to have_key("quotable")
    end

    it "小計が送料無料の額に届かなければ、送料を足す" do
      quote(unit_price_cents: 1_000, quantity: 1)
      expect(body["quote"]).to include("shipping_cents" => 500, "total_cents" => 1_600)
    end

    it "見積もっていない依頼は quote が null で、承諾できない" do
      get "/api/v1/service_requests/#{req.id}", headers: auth_headers(buyer)
      expect(body).to include("quote" => nil, "acceptable" => false)
      accept
      expect(response).to have_http_status(:unprocessable_content)
      expect(body.dig("error", "code")).to eq("not_acceptable")
    end

    it "金額・数量・発送予定日が不正なら 422 で、何も変えない" do
      [ { unit_price_cents: 0 }, { quantity: 0 }, { quantity: 100 }, { unit_price_cents: 10_000_000, quantity: 2 },
        { unit_price_cents: 10**20 }, { due_on: "2/1" } ].each do |params|
        quote(**params)
        expect(response).to have_http_status(:unprocessable_content), params.inspect
      end
      expect(req.reload).to have_attributes(status: "pending", quote_unit_price_cents: nil, reply: "")
    end

    it "問い合わせと完了した依頼には提示できず、注文の権限がなければ 403" do
      quote(target: create(:service_request, user: buyer))
      expect(body.dig("error", "code")).to eq("quote_failed")
      quote(target: create(:service_request, :custom, user: buyer, status: "completed"))
      expect(body.dig("error", "code")).to eq("quote_failed")
      [ buyer, create(:user, :staff) ].each do |user|
        quote(by: user)
        expect(response).to have_http_status(:forbidden)
      end
    end
  end

  describe "見積もりの通知" do
    let(:mails) { ActionMailer::Base.deliveries }
    before { mails.clear }

    def text(mail) = mail.body.decoded.force_encoding("UTF-8")

    it "金額・発送予定日・注文のページをメールで知らせ、送った日時を店舗だけに返す" do
      buyer.update!(name: "山田 & 花子")
      ShopSetting.current.update!(email: "contact@example.test")
      with_mail_env { quote(reply: "イニシャルは T.Y で承ります") }
      expect(response).to have_http_status(:ok)
      expect(body["quote_notified_at"]).to be_present

      mail = mails.sole
      expect(mail).to have_attributes(to: [ buyer.email ], from: [ "shop@example.test" ], reply_to: [ "contact@example.test" ],
                                      subject: "【CraftFlow】お見積もりのご案内（依頼 ##{req.id}）")
      expect(text(mail)).to include("山田 & 花子 様", "「名入れキーケース」", "6,600円（税・送料込み）", "発送予定日: 2027年2月1日（目安）",
                                    "https://shop.example.test/requests/#{req.id}/order")
      expect(text(mail)).not_to include("T.Y") # 回答は載せない

      get "/api/v1/service_requests/#{req.id}", headers: auth_headers(buyer)
      expect(body).not_to have_key("quote_notified_at")
    end

    it "提示し直すと、新しい金額でもう一度知らせる。発送予定日がなければ書かない" do
      with_mail_env do
        quote
        quote(unit_price_cents: 4_000, due_on: nil)
      end
      expect(mails.size).to eq(2)
      expect(text(mails.last)).to include("8,800円")
      expect(text(mails.last)).not_to include("発送予定日")
    end

    it "メールが未設定なら送らず、見積もりだけを提示する" do
      quote
      expect(response).to have_http_status(:ok)
      expect(body).to include("status" => "quoted", "quote_notified_at" => nil)
      expect(mails).to be_empty
    end

    it "送れなくても見積もりは残し、前に知らせた日時は消す" do
      with_mail_env do
        quote
        allow_any_instance_of(Mail::TestMailer).to receive(:deliver!).and_raise(Net::OpenTimeout)
        quote(unit_price_cents: 4_000)
      end
      expect(response).to have_http_status(:ok)
      expect(body).to include("status" => "quoted", "acceptable" => true, "quote_notified_at" => nil)
      expect(body["quote"]).to include("total_cents" => 8_800)
    end

    it "提示できなかったときは送らない" do
      with_mail_env { quote(quantity: 0) }
      expect(response).to have_http_status(:unprocessable_content)
      expect(mails).to be_empty
    end
  end

  describe "見積もりの承諾" do
    it "注文を作って依頼を「注文済み」にし、非公開の商品を明細にする" do
      quote
      accept
      expect(response).to have_http_status(:created)
      order = Order.find(body["id"])
      expect(body).to include("status" => "received", "total_cents" => 6_600, "card_payable" => false)
      expect(order).to have_attributes(user_id: buyer.id, address_id: address.id, payment_kind: "transfer", subtotal_cents: 6_000,
                                       total_cents: 6_600, due_on: Date.new(2027, 2, 1), service_request_id: req.id)
      expect(order.shipment.status).to eq("preparing")
      item = order.items.sole
      expect(item).to have_attributes(quantity: 2, unit_price_cents: 3_000, line_total_cents: 6_000)
      expect(item.product).to have_attributes(sku: "CUSTOM-#{req.id}", name: "名入れキーケース", published_at: nil, category_id: category.id)
      expect(item.product.inventory).to have_attributes(stock: 2, reserved: 2)
      expect(req.reload).to have_attributes(status: "ordered", order_id: order.id)

      get "/api/v1/products/#{item.product_id}"
      expect(response).to have_http_status(:not_found)
    end

    it "二度は承諾できず、注文があるあいだは見積もりもステータスも変えられない" do
      quote
      accept
      accept
      expect(body.dig("error", "code")).to eq("not_acceptable")
      quote
      expect(body.dig("error", "code")).to eq("quote_failed")
      patch "/api/v1/admin/service_requests/#{req.id}", params: { status: "cancelled" }, headers: auth_headers(admin), as: :json
      expect(body.dig("error", "code")).to eq("bad_status")
      expect(Order.count).to eq(1)
      expect(req.reload.status).to eq("ordered")
    end

    it "画面で確認した合計と違えば断る (見積もりが更新されていた)" do
      quote
      quote(unit_price_cents: 4_000)
      accept
      expect(response).to have_http_status(:unprocessable_content)
      expect(body.dig("error", "code")).to eq("quote_outdated")
      expect(Order.count).to eq(0)
      accept(total_cents: 8_800)
      expect(response).to have_http_status(:created)
    end

    it "配送先が必要で、ほかの人の依頼・住所では注文できない" do
      quote
      accept(address_id: nil)
      expect(body.dig("error", "message")).to eq("配送先を指定してください")
      accept(address_id: create(:address).id)
      expect(response).to have_http_status(:not_found)
      accept(by: create(:user))
      expect(response).to have_http_status(:not_found)
      expect(Order.count).to eq(0)
    end

    it "見積もりを取り下げると (受付待ちに戻す)、承諾できない" do
      quote
      patch "/api/v1/admin/service_requests/#{req.id}", params: { status: "pending" }, headers: auth_headers(admin), as: :json
      accept
      expect(body.dig("error", "code")).to eq("not_acceptable")
    end

    it "「注文済み」は手で付けられない" do
      patch "/api/v1/admin/service_requests/#{req.id}", params: { status: "ordered" }, headers: auth_headers(admin), as: :json
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "オーダーメイドの受付を休止しても、提示済みの見積もりは承諾できる" do
      quote
      category.update!(active: false)
      accept
      expect(response).to have_http_status(:created)
    end
  end

  describe "注文になったあと" do
    let(:order) do
      quote
      accept
      Order.find(body["id"])
    end

    it "制作ボードに依頼の内容つきで載り、レシピの材料を使って完了まで進む" do
      maker = create(:user, :staff)
      material = create(:material, stock: 100)
      order.items.sole.product.product_materials.create!(material: material, quantity: 20)

      get "/api/v1/admin/production", headers: auth_headers(maker)
      card = body["columns"].find { |c| c["status"] == "received" }["orders"].sole
      expect(card).to include("id" => order.id, "digital_only" => false)
      expect(card["service_request"]).to eq("id" => req.id, "subject" => "名入れキーケース", "body" => "イニシャルを刻印してほしい")

      move(order, "in_production", by: maker)
      expect(response).to have_http_status(:unprocessable_content) # 入金確認前
      move(order, "paid")
      expect(order.items.sole.product.inventory.reload).to have_attributes(stock: 0, reserved: 0)
      %w[awaiting_production in_production inspection ready_to_ship shipped completed].each do |status|
        move(order, status, by: maker)
        expect(response).to have_http_status(:ok), status
      end
      expect(material.reload.stock).to eq(60)
      expect(order.reload.status).to eq("completed")
    end

    it "入金前にキャンセルしたら、見積もり直して同じ商品で注文し直せる" do
      first = order
      move(first, "cancelled")
      quote(quantity: 1, unit_price_cents: 5_000)
      expect(body).to include("status" => "quoted", "order_id" => nil)
      accept(total_cents: 5_500)
      expect(response).to have_http_status(:created)
      second = Order.find(body["id"])
      expect(second.items.sole.product_id).to eq(first.items.sole.product_id)
      expect(second.items.sole.product.inventory).to have_attributes(stock: 1, reserved: 1)
      expect(first.reload.items.sole.unit_price_cents).to eq(3_000)
      expect(req.reload).to have_attributes(status: "ordered", order_id: second.id)
    end
  end

  describe "カード払い" do
    it "Stripe が未設定なら 503 で、注文は作らない" do
      quote
      accept(payment_kind: "card")
      expect(response).to have_http_status(:service_unavailable)
      expect(Order.count).to eq(0)
    end

    it "注文のあとに決済の画面を開け、支払うと入金確認になる" do
      with_stripe_env do
        quote
        accept(payment_kind: "card")
        expect(body).to include("card_payable" => true)
        order = Order.find(body["id"])

        stripe = instance_double(StripeService, expire_checkout_session: nil)
        allow(StripeService).to receive(:new).and_return(stripe)
        expect(stripe).to receive(:create_payment_checkout)
          .with(hash_including(line_items: [ { name: "名入れキーケース", amount: 3_000, quantity: 2 }, { name: "消費税", amount: 600, quantity: 1 } ]))
          .and_return(checkout_session_double)
        post "/api/v1/orders/#{order.id}/checkout_session", headers: auth_headers(buyer)
        expect(response).to have_http_status(:ok)

        send_stripe_webhook("checkout.session.completed",
                            { id: "cs_test_1", payment_status: "paid", payment_intent: "pi_1", metadata: { kind: "order", order_id: order.id.to_s } })
        expect(order.reload.status).to eq("paid")
      end
    end
  end
end
