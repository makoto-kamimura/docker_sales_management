class ServiceRequest < ApplicationRecord
  # 顧客からの 問い合わせ (inquiry) と オーダーメイド制作依頼 (custom) を共通のテーブルで扱う。
  KINDS = %w[inquiry custom].freeze

  # kind ごとに取りうるステータス
  STATUSES = {
    "inquiry" => %w[pending answered closed].freeze,
    "custom"  => %w[pending quoted ordered in_progress completed cancelled].freeze
  }.freeze

  # 見積もりの上限。金額は円
  QUOTE_QUANTITY_MAX = 99
  QUOTE_SUBTOTAL_MAX = 10_000_000

  class QuoteError < StandardError; end

  belongs_to :user
  belongs_to :product, optional: true # オーダーメイド: 参考にする商品
  belongs_to :order, optional: true   # 問い合わせ: 対象の注文 / オーダーメイド: 見積もりの承諾で作った注文
  has_many :converted_orders, class_name: "Order", dependent: :nullify # 見積もりの承諾で作った注文 (キャンセルしたものも含む)
  belongs_to :ai_message, optional: true # AIコンシェルジュで提示した下書きから作った依頼 (本文は制作依頼書の Markdown)

  validates :kind, inclusion: { in: KINDS }
  validates :body, presence: true
  validates :subject, presence: true, if: -> { kind == "inquiry" }
  validate  :status_allowed_for_kind
  validate  :order_belongs_to_user
  validate  :quote_within_limits, if: -> { quote_unit_price_cents || quote_quantity }

  scope :recent,  -> { order(created_at: :desc, id: :desc) }
  scope :by_kind, ->(kind) { kind.present? ? where(kind: kind) : all }
  scope :open,    -> { where(status: %w[pending quoted in_progress]) }

  def from_concierge?
    ai_message_id.present?
  end

  # 本文が制作依頼書の Markdown か (AI コンシェルジュの下書きか、MCP の request_custom_order で作った依頼)
  def drafted?
    from_concierge? || (kind == "custom" && via == "mcp")
  end

  def statuses
    STATUSES.fetch(kind, [])
  end

  # 店舗が手で変えるステータス。「注文済み」は見積もりの承諾 (CustomOrderCreator) でだけ付き、
  # 注文があるあいだの進み具合は注文で管理する
  def transition_to!(new_status)
    raise ArgumentError, "invalid status #{new_status}" unless statuses.include?(new_status)
    raise ArgumentError, "「注文済み」は、お客様が見積もりを承諾したときに付きます" if new_status == "ordered"
    raise ArgumentError, "注文になった依頼です。進み具合は注文 ##{active_order.id} で変更してください" if active_order

    update!(status: new_status)
  end

  # 見積もりの承諾で作った、キャンセルしていない注文
  def active_order
    converted_orders.find { |o| o.status != "cancelled" }
  end

  # 店舗が見積もりを提示できるか (提示し直しもできる)
  def quotable?
    kind == "custom" && status != "completed" && active_order.nil?
  end

  # お客様が見積もりを承諾して注文できるか
  def acceptable?
    kind == "custom" && status == "quoted" && quote_unit_price_cents.present? && active_order.nil?
  end

  # 見積もりを提示する。承諾と重ならないように、行をロックしてから確かめる
  def quote!(unit_price_cents:, quantity:, due_on: nil, reply: nil)
    with_lock do
      raise QuoteError, "この依頼には見積もりを提示できません" unless quotable?

      attrs = { quote_unit_price_cents: unit_price_cents, quote_quantity: quantity, quote_due_on: parse_due_on(due_on),
                quoted_at: Time.current, quote_notified_at: nil, status: "quoted", order: nil }
      attrs.merge!(reply: reply, replied_at: Time.current) if reply.present?
      update!(attrs)
    end
  end

  # 見積もりの金額 (小計・税・送料・合計)。注文と同じ計算。オーダーメイドは配送のある物販品として扱う
  def quote_totals
    Pricing.calc([ { unit_price_cents: quote_unit_price_cents, quantity: quote_quantity } ], physical: true)
  end

  # 店舗からの回答。未対応の問い合わせは回答と同時に「回答済み」にする
  def reply!(text)
    attrs = { reply: text, replied_at: Time.current }
    attrs[:status] = "answered" if kind == "inquiry" && status == "pending"
    update!(attrs)
  end

  private

  def status_allowed_for_kind
    return if status.blank? || statuses.include?(status)
    errors.add(:status, "は#{kind}では使用できません")
  end

  def parse_due_on(value)
    value.presence && Date.iso8601(value.to_s)
  rescue Date::Error
    raise QuoteError, "発送予定日は YYYY-MM-DD の形で入力してください"
  end

  def quote_within_limits
    price = quote_unit_price_cents.to_i
    quantity = quote_quantity.to_i
    errors.add(:base, "見積もりの単価は 1 円以上で入力してください") unless price.positive?
    errors.add(:base, "見積もりの数量は 1〜#{QUOTE_QUANTITY_MAX} で入力してください") unless quantity.between?(1, QUOTE_QUANTITY_MAX)
    return if price * quantity <= QUOTE_SUBTOTAL_MAX

    errors.add(:base, "見積もりの小計は #{QUOTE_SUBTOTAL_MAX.to_fs(:delimited)} 円までにしてください")
  end

  def order_belongs_to_user
    errors.add(:order, "が見つかりません") if order && order.user_id != user_id
  end
end
