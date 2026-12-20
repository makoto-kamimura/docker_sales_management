module Mcp
  module Tools
    class GetMyOrder < Tool
      def name = "get_my_order"
      def title = "自分の注文の詳細"
      def description = "自分の注文 1 つの明細と、制作の進み具合（受付・入金・制作・検品・発送）、発送の追跡番号を返す。配送先の住所・電話番号は返さない。"
      def properties = { order_id: { type: "integer", minimum: 1 } }
      def required = %w[order_id]

      def output_schema
        order = Mcp.obj(Shared.order_summary_props.merge(
                          items: Mcp.list_of(Mcp.obj({ name: Mcp.str, quantity: Mcp.int, unit_price_cents: Mcp.int, is_digital: Mcp.bool })),
                          events: Mcp.list_of(Mcp.obj({ status_label: Mcp.str, at: Mcp.datetime_schema })),
                          carrier: Mcp.nullable(Mcp.str), tracking_number: Mcp.nullable(Mcp.str)
                        ))
        Mcp.obj({ order: order })
      end

      def call(principal, args)
        o = principal.user.orders.includes(:events, :shipment, items: :product).find_by(id: args["order_id"])
        raise ToolError.not_found("注文") unless o

        shipped = o.shipment && o.shipment.status != "preparing"
        { order: Shared.order_summary(o).merge(
          items: o.items.map { |i| { name: i.product.name, quantity: i.quantity, unit_price_cents: i.unit_price_cents, is_digital: i.product.is_digital } },
          # 担当の変更などステータスが変わらない履歴は除く (画面と同じ)
          events: o.events.reject { |e| e.from_status == e.status }.map { |e| { status_label: Order::STATUS_LABELS[e.status], at: Mcp.datetime(e.created_at) } },
          carrier: shipped ? o.shipment.carrier.presence : nil,
          tracking_number: shipped ? o.shipment.tracking_number.presence : nil
        ) }
      end
    end
  end
end
