module Mcp
  module Tools
    class GetStorefront < Tool
      def name = "get_storefront"
      def title = "店頭の状況"
      def description = "いま扱っているカテゴリ（slug は search_products の絞り込みに使う）、オーダーメイドを受け付けているか、定期便のプランを返す。#{UNTRUSTED}"

      def output_schema
        Mcp.obj({ categories: Mcp.list_of(Mcp.obj({ slug: Mcp.str, name: Mcp.str })),
                  custom_orders: Mcp.obj({ accepting: Mcp.bool }),
                  subscriptions: Mcp.list_of(Mcp.obj({ id: Mcp.int, name: Mcp.str, interval_days: Mcp.int, discount_percent: Mcp.int })) })
      end

      def call(_principal, _args)
        plans = Storefront.subscriptions? ? SubscriptionPlan.active.order(:interval_days, :id).to_a : []
        { categories: Storefront.categories.map { |c| { slug: c.slug, name: c.name } },
          custom_orders: { accepting: Storefront.custom_orders? },
          subscriptions: plans.map { |pl| { id: pl.id, name: pl.name, interval_days: pl.interval_days, discount_percent: pl.discount_percent } } }
      end
    end
  end
end
