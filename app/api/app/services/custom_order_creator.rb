# オーダーメイド依頼の見積もりをお客様が承諾したときに、注文を作る。
#
# - 承諾した金額と注文の金額を同じにするため、画面で確認した合計 (total_cents) が今の見積もりと違えば断る
# - 明細・在庫・材料 (レシピ)・売上の集計を通常の注文と同じ仕組みで動かすため、依頼ごとに非公開の商品 (SKU CUSTOM-<依頼の id>) を作る
# - 以後の入金確認・制作・発送は、通常の注文と同じく OrderWorkflow が担う
class CustomOrderCreator
  SKU_PREFIX = "CUSTOM".freeze

  class Error < StandardError
    attr_reader :code

    def initialize(message, code: "order_failed")
      @code = code
      super(message)
    end
  end

  def initialize(service_request, address:, total_cents:, payment_kind: "transfer")
    @request = service_request
    @address = address
    @total_cents = total_cents.to_i
    @payment_kind = payment_kind
  end

  def call
    @request.with_lock do
      totals = verify!
      product = prepare_product!
      order = Order.create!(user: @request.user, address: @address, service_request: @request, payment_kind: @payment_kind,
                            status: "received", currency: product.currency, due_on: @request.quote_due_on, **totals,
                            placed_at: Time.current)
      order.items.create!(product: product, quantity: @request.quote_quantity, unit_price_cents: @request.quote_unit_price_cents,
                          line_total_cents: totals[:subtotal_cents])
      product.inventory.reserve!(@request.quote_quantity)
      order.create_shipment!(status: "preparing")
      order.events.create!(status: "received", actor: @request.user, note: "オーダーメイド依頼 ##{@request.id} の見積もりを承諾")
      @request.update!(status: "ordered", order: order)
      order
    end
  end

  private

  def verify!
    raise Error.new("この依頼は注文できません。最新の状態を確認してください", code: "not_acceptable") unless @request.acceptable?

    totals = @request.quote_totals
    if totals[:total_cents] != @total_cents
      raise Error.new("見積もりが更新されています。新しい内容を確認してください", code: "quote_outdated")
    end
    raise Error, "配送先を指定してください" if @address.nil?

    if @payment_kind == "card" && totals[:total_cents] < StripeService::MIN_AMOUNT_CENTS
      raise Error, "カード決済は#{StripeService::MIN_AMOUNT_CENTS}円以上のご注文で使えます"
    end
    totals
  end

  # 店頭には出さない (published_at なし)。注文をキャンセルして見積もり直したときは、同じ商品を使い直す
  def prepare_product!
    product = Product.find_or_initialize_by(sku: "#{SKU_PREFIX}-#{@request.id}")
    product.update!(category: Category.find_by!(slug: Storefront::CUSTOM_SLUG), name: @request.subject.presence || "オーダーメイド制作",
                    description: "オーダーメイド依頼 ##{@request.id}", price_cents: @request.quote_unit_price_cents)
    # 受注してから作るので、注文の数だけ在庫を用意する
    product.inventory.update!(stock: product.inventory.reserved + @request.quote_quantity)
    product
  end
end
