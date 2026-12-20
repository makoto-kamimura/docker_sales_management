module Mcp
  module Tools
    class GetProductionBoard < Tool
      COMPLETED_LIMIT = 20

      def name = "get_production_board"
      def title = "制作ボード"
      def description = "制作の工程ごとの注文カード（完了は直近 20 件）と、発注点を下回った材料を返す。「今日なにを作る？」「遅れている注文は？」に使う。#{UNTRUSTED}"
      def permission = "production"
      def properties = { assignee_id: { type: "integer", minimum: 1, description: "製作担当で絞る" } }

      def output_schema
        Mcp.obj({ columns: Mcp.list_of(Mcp.obj({ status: { type: "string", enum: Order::STATUSES }, status_label: Mcp.str,
                                                 cards: Mcp.list_of(Shared.production_card_schema) })),
                  low_materials: Mcp.list_of(Mcp.obj({ id: Mcp.int, name: Mcp.str, stock: { type: "number" },
                                                       reorder_point: { type: "number" }, unit: Mcp.str })) })
      end

      # 画面の制作ボード (GET /admin/production) と同じ並び (納期の近い順、なければ注文順)
      def call(_principal, args)
        open_orders = Order.where(status: Order::OPEN_STATUSES)
        open_orders = open_orders.where(assignee_id: args["assignee_id"]) if args["assignee_id"]
        completed = Order.where(status: "completed")
        completed = completed.where(assignee_id: args["assignee_id"]) if args["assignee_id"]
        completed = completed.order(updated_at: :desc).limit(COMPLETED_LIMIT)
        orders = (open_orders.includes(*Shared::ORDER_PRELOAD).order(Arel.sql("due_on IS NULL"), :due_on, :placed_at) +
                  completed.includes(*Shared::ORDER_PRELOAD)).group_by(&:status)
        { columns: (Order::STATUSES - %w[cancelled]).map do |s|
          { status: s, status_label: Order::STATUS_LABELS[s], cards: (orders[s] || []).map { |o| Shared.production_card(o) } }
        end,
          low_materials: Material.all.select(&:low?).map do |m|
            { id: m.id, name: m.name, stock: m.stock.to_f, reorder_point: m.reorder_point.to_f, unit: m.unit }
          end }
      end
    end
  end
end
