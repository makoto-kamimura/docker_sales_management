module Mcp
  module Tools
    class RequestCustomOrder < Tool
      def name = "request_custom_order"
      def title = "オーダーメイドを依頼する"

      def description
        "オーダーメイドの制作を依頼する。作るもの・用途・数量・サイズ・素材・色や仕上げ・希望納期・予算を利用者に聞いてまとめ、" \
          "内容を見せて了承を得てから confirmed_by_user を true にして呼ぶ。価格・納期は確約されず、店舗が見積もりを返す。" \
          "受け付けているかは get_storefront で分かる。"
      end

      def properties
        { what: { type: "string", minLength: 1, maxLength: 200, description: "作るもの" },
          purpose: { type: "string", maxLength: 500, description: "用途・使う場面" },
          quantity: { type: "integer", minimum: 1, maximum: 1000 },
          size: { type: "string", maxLength: 200 },
          material: { type: "string", maxLength: 200, description: "素材（例: PLA、木材）" },
          finish: { type: "string", maxLength: 200, description: "色・仕上げ" },
          preferred_at: { type: "string", format: "date", description: "希望納期（明日以降）" },
          budget_cents: { type: "integer", minimum: 1, maximum: CustomOrderDraft::BUDGET_MAX_YEN, description: "予算の上限（円）" },
          notes: { type: "string", maxLength: 2000, description: "その他の条件・こだわり" },
          confirmed_by_user: { type: "boolean", description: "内容を利用者が了承したら true" } }
      end

      def required = %w[what quantity confirmed_by_user]
      def write? = true
      def output_schema = Mcp.obj({ request: Shared.service_request_ref_schema })

      def call(principal, args)
        require_confirmation!(args, "依頼の内容")
        raise ToolError.new("conflict", "現在、オーダーメイドの受付を休止しています") unless Storefront.custom_orders?

        now = Time.current
        if args["preferred_at"].present? && Date.iso8601(args["preferred_at"]) <= now.in_time_zone(ZONE).to_date
          raise ToolError.new("invalid", "希望納期は明日以降の日付にしてください")
        end

        what = args["what"].to_s.strip
        quantity = args["quantity"].to_i
        summary = "#{what}を#{quantity}個"
        summary += "。用途: #{args['purpose'].to_s.strip}" if args["purpose"].present?
        # 依頼書は AI コンシェルジュと同じ形 (経路だけが違う)
        draft = CustomOrderDraft.from_tool_input(
          { title: "#{what} #{quantity}個", summary: summary, item: what, purpose: args["purpose"], quantity: "#{quantity}個",
            size: args["size"], material: args["material"], color_finish: args["finish"],
            other_requirements: args["notes"], preferred_date: args["preferred_at"], budget_yen: args["budget_cents"] },
          now: now, route: CustomOrderDraft::ROUTE_MCP
        )
        req = principal.user.service_requests.create!(CustomOrderDraft.request_attributes(draft.to_h).merge(via: "mcp"))
        { request: Shared.service_request_ref(req) }
      rescue CustomOrderDraft::InvalidInput => e
        raise ToolError.new("invalid", e.message)
      end
    end
  end
end
