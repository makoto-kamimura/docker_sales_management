module Mcp
  module Tools
    class AdvanceProduction < Tool
      # 制作の工程 (制作待ち → 制作中 → 検品 → 発送準備)。AI から進められるのは 1 つ先だけ
      STEPS = Order::PRODUCTION_STATUSES

      def name = "advance_production"
      def title = "制作の工程を進める"

      def description
        "注文を制作の次の工程へ 1 つ進める（制作待ち → 制作中 → 検品 → 発送準備）。制作中に進めると、レシピの材料が在庫から引かれるので、" \
          "利用者に確かめてから confirmed_by_user を true にして呼ぶ。発送・完了・キャンセル・入金確認はできない（画面で行う）。"
      end

      def permission = "production"

      def properties
        { order_id: { type: "integer", minimum: 1 },
          to_status: { type: "string", enum: STEPS.drop(1), description: "今の工程の 1 つ先" },
          note: { type: "string", maxLength: 500, description: "履歴に残すメモ" },
          confirmed_by_user: { type: "boolean", description: "in_production のときは必須（材料が減るため）" } }
      end

      def required = %w[order_id to_status]
      def write? = true

      def output_schema
        Mcp.obj({ card: Shared.production_card_schema,
                  materials_consumed: Mcp.list_of(Mcp.obj({ name: Mcp.str, quantity: { type: "number" }, unit: Mcp.str })) })
      end

      def call(principal, args)
        order = Order.includes(items: { product: { product_materials: :material } }).find_by(id: args["order_id"])
        raise ToolError.not_found("注文") unless order

        to = args["to_status"]
        current = STEPS.index(order.status)
        if current.nil? || STEPS[current + 1] != to
          raise ToolError.new("conflict", "今の工程（#{order.status_label}）からは、#{Order::STATUS_LABELS[to]}に進められません。進められるのは制作の工程の 1 つ先だけです")
        end
        raise ToolError.new("conflict", "入金確認の前の注文は進められません") if order.paid_at.nil?

        consumed = []
        if to == "in_production"
          require_confirmation!(args, "材料が在庫から引かれること")
          unless order.materials_consumed_at
            order.items.each do |item|
              next unless item.product.physical?

              item.product.product_materials.each do |pm|
                consumed << { name: pm.material.name, quantity: (pm.quantity * item.quantity).to_f, unit: pm.material.unit }
              end
            end
          end
        end

        OrderWorkflow.new(order, actor: principal.user).transition!(to, note: args["note"].to_s, via: "mcp")
        { card: Shared.production_card(Order.includes(*Shared::ORDER_PRELOAD).find(order.id)), materials_consumed: consumed }
      rescue OrderWorkflow::Error => e
        raise ToolError.new("conflict", e.message)
      end
    end
  end
end
