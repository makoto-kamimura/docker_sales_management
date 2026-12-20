module Mcp
  module Tools
    class GetSalesSummary < Tool
      MAX_DAYS = 366

      def name = "get_sales_summary"
      def title = "売上のまとめ"
      def description = "期間（日本時間。既定は直近 30 日）の売上・注文数・平均・日別・カテゴリ別・よく売れた商品を返す。売上は入金確認以降の注文（キャンセルを除く）。顧客の名前は返さない。"
      def permission = "sales"

      def properties
        { from: { type: "string", format: "date", description: "既定は 29 日前" },
          to: { type: "string", format: "date", description: "既定は今日" } }
      end

      def output_schema
        Mcp.obj({ from: Mcp.date_schema, to: Mcp.date_schema, total_revenue_cents: Mcp.int, total_orders: Mcp.int,
                  average_order_cents: Mcp.int,
                  by_day: Mcp.list_of(Mcp.obj({ date: Mcp.date_schema, revenue_cents: Mcp.int, orders: Mcp.int })),
                  by_category: Mcp.list_of(Mcp.obj({ name: Mcp.str, revenue_cents: Mcp.int })),
                  top_products: Mcp.list_of(Mcp.obj({ name: Mcp.str, quantity: Mcp.int, revenue_cents: Mcp.int })) })
      end

      def call(_principal, args)
        report = SalesReport.new(from: args["from"] && Date.iso8601(args["from"]), to: args["to"] && Date.iso8601(args["to"]))
        raise ToolError.new("invalid", "from は to 以前の日付にしてください") if report.from > report.to
        raise ToolError.new("invalid", "期間は #{MAX_DAYS} 日以内にしてください") if (report.to - report.from).to_i >= MAX_DAYS

        { from: report.from.to_s, to: report.to.to_s, **report.totals, by_day: report.by_day,
          by_category: report.by_category.map { |c| { name: c[:name], revenue_cents: c[:revenue_cents] } },
          top_products: report.top_products.map { |p| { name: p[:name], quantity: p[:quantity], revenue_cents: p[:revenue_cents] } } }
      end
    end
  end
end
