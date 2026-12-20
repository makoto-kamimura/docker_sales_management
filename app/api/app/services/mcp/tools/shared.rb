module Mcp
  module Tools
    # ツールで共通の結果の形
    module Shared
      module_function

      def web_base = (ENV["APP_BASE_URL"].presence || ENV["PUBLIC_BASE_URL"].presence || "").chomp("/")

      def product_summary(p)
        { id: p.id, name: p.name, price_cents: p.price_cents, category_slug: p.category.slug, is_digital: p.is_digital,
          in_stock: p.is_digital? ? nil : p.in_stock?(1), image_url: p.image_url.presence, url: "#{web_base}/products/#{p.id}" }
      end

      def product_summary_schema
        Mcp.obj({ id: Mcp.int, name: Mcp.str, price_cents: Mcp.int, category_slug: Mcp.str, is_digital: Mcp.bool,
                  in_stock: Mcp.nullable(Mcp.bool), image_url: Mcp.nullable(Mcp.str), url: Mcp.str })
      end

      def order_summary(o)
        { id: o.id, status: o.status, status_label: o.status_label, total_cents: o.total_cents,
          payment_kind_label: o.payment_kind_label, created_at: Mcp.datetime(o.placed_at || o.created_at), due_on: Mcp.date(o.due_on) }
      end

      def order_summary_props
        { id: Mcp.int, status: { type: "string", enum: Order::STATUSES }, status_label: Mcp.str, total_cents: Mcp.int,
          payment_kind_label: Mcp.str, created_at: Mcp.datetime_schema, due_on: Mcp.nullable(Mcp.date_schema) }
      end

      def order_summary_schema = Mcp.obj(order_summary_props)

      def user_ref(u) = u && { id: u.id, name: u.name }

      def items_summary(order)
        order.items.map { |i| "#{i.product.name} ×#{i.quantity}" }.join("、")
      end

      # 制作ボードのカード (顧客は名前だけ)
      def production_card(o)
        { order_id: o.id, status: o.status, status_label: o.status_label, customer_name: o.user.name,
          items_summary: items_summary(o), due_on: Mcp.date(o.due_on), overdue: o.overdue?, assignee: user_ref(o.assignee) }
      end

      def production_card_schema
        Mcp.obj({ order_id: Mcp.int, status: { type: "string", enum: Order::STATUSES }, status_label: Mcp.str,
                  customer_name: Mcp.str, items_summary: Mcp.str, due_on: Mcp.nullable(Mcp.date_schema),
                  overdue: Mcp.bool, assignee: Mcp.nullable(Mcp.id_name) })
      end

      def service_request_ref(r) = { id: r.id, kind: r.kind, status: r.status, subject: r.subject }

      def service_request_ref_schema
        Mcp.obj({ id: Mcp.int, kind: { type: "string", enum: ServiceRequest::KINDS }, status: Mcp.str, subject: Mcp.str })
      end

      ORDER_PRELOAD = [ :user, :assignee, { items: { product: :inventory } } ].freeze
    end
  end
end
