# 売上のまとめ (管理画面の売上・分析と、MCP の get_sales_summary で共通)。
# 売上は入金確認以降 (キャンセル除く) の注文を対象にし、日付は日本時間で区切る (DB の時刻は UTC)
class SalesReport
  ZONE = "Asia/Tokyo".freeze

  attr_reader :from, :to

  def initialize(from: nil, to: nil)
    zone = Time.find_zone(ZONE)
    @from = from || 29.days.ago.in_time_zone(zone).to_date
    @to = to || Time.current.in_time_zone(zone).to_date
    @range = zone.local(@from.year, @from.month, @from.day)..zone.local(@to.year, @to.month, @to.day).end_of_day
  end

  attr_reader :range

  def orders = Order.paid.where(placed_at: range)

  def items = OrderItem.joins(:order, product: :category).merge(orders)

  def totals
    revenue = orders.sum(:total_cents)
    count = orders.count
    { total_orders: count, total_revenue_cents: revenue, average_order_cents: count.zero? ? 0 : (revenue / count.to_f).round }
  end

  def local_date_sql = "DATE(orders.placed_at AT TIME ZONE 'UTC' AT TIME ZONE '#{ZONE}')"

  # 期間内の全日を 0 埋めして返す (グラフが途切れないように)
  def by_day
    revenue = orders.group(Arel.sql(local_date_sql)).sum(:total_cents)
    counts = orders.group(Arel.sql(local_date_sql)).count
    (from..to).map { |d| { date: d.to_s, revenue_cents: revenue[d] || 0, orders: counts[d] || 0 } }
  end

  # 商品売上 (税・送料を除く明細合計)
  def by_category
    items.group("categories.slug", "categories.name")
         .pluck("categories.slug", "categories.name", Arel.sql("SUM(order_items.line_total_cents)"),
                Arel.sql("SUM(order_items.quantity)"))
         .map { |slug, name, cents, qty| { slug: slug, name: name, revenue_cents: cents.to_i, quantity: qty.to_i } }
         .sort_by { |c| -c[:revenue_cents] }
  end

  def top_products(limit: 5)
    items.group("products.id", "products.name")
         .order(Arel.sql("SUM(order_items.line_total_cents) DESC")).limit(limit)
         .pluck("products.id", "products.name", Arel.sql("SUM(order_items.line_total_cents)"),
                Arel.sql("SUM(order_items.quantity)"))
         .map { |id, name, cents, qty| { product_id: id, name: name, revenue_cents: cents.to_i, quantity: qty.to_i } }
  end
end
