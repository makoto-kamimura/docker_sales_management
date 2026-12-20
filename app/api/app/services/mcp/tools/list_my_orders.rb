module Mcp
  module Tools
    class ListMyOrders < Tool
      def name = "list_my_orders"
      def title = "自分の注文"
      def description = "自分の注文の一覧と状態を、新しい順に返す。詳細は get_my_order で見る。"
      def properties = Mcp.paging_properties(max: 50, default: 10)

      def output_schema
        Mcp.obj({ orders: Mcp.list_of(Shared.order_summary_schema), next_cursor: Mcp.nullable(Mcp.str) })
      end

      def call(principal, args)
        rows, cursor = Mcp.page(principal.user.orders.recent, args, default_limit: 10)
        { orders: rows.map { |o| Shared.order_summary(o) }, next_cursor: cursor }
      end
    end
  end
end
