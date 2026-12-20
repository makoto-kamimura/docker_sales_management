module Api
  module V1
    module Admin
      # 売上・分析ダッシュボード。売上の集計は SalesReport (入金確認以降・キャンセル除く・日本時間で区切る)。
      class DashboardController < BaseController
        requires_permission :sales

        def sales
          report = SalesReport.new(from: parse_date(params[:from]), to: parse_date(params[:to]))
          render json: {
            from: report.from.to_s, to: report.to.to_s,
            **report.totals,
            by_day: report.by_day,
            by_category: report.by_category,
            top_products: report.top_products,
            customers: customers(report.orders, report.range),
            production: production(report.range)
          }
        end

        private

        def parse_date(s)
          Date.parse(s.to_s) if s.present?
        rescue Date::Error
          nil
        end

        # 購入者数・リピート率 (期間内の購入者のうち、累計2回以上購入している割合)・新規会員数
        def customers(orders, range)
          buyer_ids = orders.distinct.pluck(:user_id)
          repeaters = Order.paid.where(user_id: buyer_ids).group(:user_id).having("COUNT(*) >= 2").count.size
          {
            buyers: buyer_ids.size,
            repeat_buyers: repeaters,
            repeat_rate: buyer_ids.empty? ? 0 : (repeaters.to_f / buyer_ids.size).round(3),
            new_members: User.where(role: "member", created_at: range).count
          }
        end

        # 制作の見える化: 現在の工程別件数・納期遅れ・入金→発送のリードタイム・工程ごとの平均滞留時間
        def production(range)
          wip = Order.where(status: Order::OPEN_STATUSES).group(:status).count
          lead_times = OrderEvent.joins(:order)
                                 .where(status: "shipped", created_at: range)
                                 .where.not(orders: { paid_at: nil })
                                 .pluck(Arel.sql("EXTRACT(EPOCH FROM (order_events.created_at - orders.paid_at))"))
                                 .map(&:to_f)
          {
            wip: Order::OPEN_STATUSES.map { |s| { status: s, label: Order::STATUS_LABELS[s], count: wip[s] || 0 } },
            overdue: Order.where(status: Order::OPEN_STATUSES).where("due_on < ?", Date.current).count,
            avg_lead_time_days: lead_times.empty? ? nil : (lead_times.sum / lead_times.size / 1.day).round(1),
            stage_hours: stage_hours(range)
          }
        end

        # 期間内に完了した工程について、その工程に何時間とどまったかの平均 (ボトルネックの把握)
        def stage_hours(range)
          events = OrderEvent.where("from_status IS NULL OR from_status <> status")
                             .where(order_id: OrderEvent.where(created_at: range).select(:order_id))
                             .order(:order_id, :created_at, :id)
                             .pluck(:order_id, :status, :created_at)
          durations = Hash.new { |h, k| h[k] = [] }
          events.group_by(&:first).each_value do |evs|
            evs.each_cons(2) do |(_, status, entered), (_, _, left)|
              durations[status] << (left - entered) if range.cover?(left)
            end
          end
          (Order::STATUSES - %w[completed cancelled]).map do |s|
            d = durations[s]
            { status: s, label: Order::STATUS_LABELS[s], avg_hours: d.empty? ? nil : (d.sum / d.size / 1.hour).round(1), samples: d.size }
          end
        end
      end
    end
  end
end
