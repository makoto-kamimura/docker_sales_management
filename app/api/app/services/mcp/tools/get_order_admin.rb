module Mcp
  module Tools
    class GetOrderAdmin < Tool
      def name = "get_order_admin"
      def title = "注文の詳細（管理）"
      def description = "注文 1 つの明細・製作担当・納期・遷移の履歴（メモと、AI から進めたかを含む）を返す。顧客の住所・電話・メールアドレスは返さない。#{UNTRUSTED}"
      def permission = "orders"
      def properties = { order_id: { type: "integer", minimum: 1 } }
      def required = %w[order_id]

      def output_schema
        order = Mcp.obj(Shared.order_summary_props.merge(
                          customer_name: Mcp.str, assignee: Mcp.nullable(Mcp.id_name), paid: Mcp.bool,
                          items: Mcp.list_of(Mcp.obj({ name: Mcp.str, quantity: Mcp.int, unit_price_cents: Mcp.int, is_digital: Mcp.bool })),
                          events: Mcp.list_of(Mcp.obj({ status_label: Mcp.str, from_status_label: Mcp.nullable(Mcp.str), note: Mcp.str,
                                                        actor: Mcp.nullable(Mcp.id_name), via: Mcp.str, at: Mcp.datetime_schema })),
                          carrier: Mcp.nullable(Mcp.str), tracking_number: Mcp.nullable(Mcp.str)
                        ))
        Mcp.obj({ order: order })
      end

      def call(_principal, args)
        o = Order.includes(:user, :assignee, :shipment, events: :actor, items: :product).find_by(id: args["order_id"])
        raise ToolError.not_found("注文") unless o

        { order: Shared.order_summary(o).merge(
          customer_name: o.user.name, assignee: Shared.user_ref(o.assignee), paid: o.paid_at.present?,
          items: o.items.map { |i| { name: i.product.name, quantity: i.quantity, unit_price_cents: i.unit_price_cents, is_digital: i.product.is_digital } },
          events: o.events.map do |e|
            { status_label: Order::STATUS_LABELS[e.status], from_status_label: e.from_status && Order::STATUS_LABELS[e.from_status],
              note: Mcp.clip(e.note).first, actor: Shared.user_ref(e.actor), via: e.via, at: Mcp.datetime(e.created_at) }
          end,
          carrier: o.shipment&.carrier.presence, tracking_number: o.shipment&.tracking_number.presence
        ) }
      end
    end
  end
end
