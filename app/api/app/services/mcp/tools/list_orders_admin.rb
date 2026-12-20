module Mcp
  module Tools
    class ListOrdersAdmin < Tool
      def name = "list_orders_admin"
      def title = "注文の一覧（管理）"
      def description = "すべての注文を状態・製作担当・注文日（日本時間）で絞って、新しい順に返す。顧客は名前だけ（住所・電話・メールアドレスは返さない）。#{UNTRUSTED}"
      def permission = "orders"

      def properties
        { status: { type: "string", enum: Order::STATUSES },
          assignee_id: { type: "integer", minimum: 1, description: "製作担当（get_production_board の assignee）" },
          from: { type: "string", format: "date", description: "注文日の下限" },
          to: { type: "string", format: "date", description: "注文日の上限" } }.merge(Mcp.paging_properties)
      end

      def output_schema
        row = Mcp.obj(Shared.order_summary_props.merge(customer_name: Mcp.str, assignee: Mcp.nullable(Mcp.id_name)))
        Mcp.obj({ orders: Mcp.list_of(row), next_cursor: Mcp.nullable(Mcp.str) })
      end

      def call(_principal, args)
        zone = Time.find_zone(ZONE)
        scope = Order.includes(:user, :assignee).recent
        scope = scope.where(status: args["status"]) if args["status"]
        scope = scope.where(assignee_id: args["assignee_id"]) if args["assignee_id"]
        scope = scope.where(placed_at: zone.parse(args["from"]).beginning_of_day..) if args["from"]
        scope = scope.where(placed_at: ..zone.parse(args["to"]).end_of_day) if args["to"]
        rows, cursor = Mcp.page(scope, args)
        { orders: rows.map { |o| Shared.order_summary(o).merge(customer_name: o.user.name, assignee: Shared.user_ref(o.assignee)) },
          next_cursor: cursor }
      end
    end
  end
end
