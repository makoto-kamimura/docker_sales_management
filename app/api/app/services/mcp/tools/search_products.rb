module Mcp
  module Tools
    class SearchProducts < Tool
      LIMIT = 50

      def name = "search_products"
      def title = "商品を探す"

      def description
        "店頭に並んでいる商品を探す。query を渡すと商品名・説明・タグから探し、カテゴリ（get_storefront の slug）や価格（円）で絞れる。#{UNTRUSTED}"
      end

      def properties
        { query: { type: "string", minLength: 1, maxLength: 200, description: "探す言葉" },
          category_slug: { type: "string", maxLength: 100, description: "カテゴリ（get_storefront で調べる）" },
          min_price: { type: "integer", minimum: 0, maximum: 100_000_000, description: "下限（円）" },
          max_price: { type: "integer", minimum: 0, maximum: 100_000_000, description: "上限（円）" },
          limit: { type: "integer", minimum: 1, maximum: LIMIT, default: 10 } }
      end

      def output_schema = Mcp.obj({ products: Mcp.list_of(Shared.product_summary_schema) })

      # 検索は AI コンシェルジュの search_products と同じ (全文検索で見つからなければ部分一致)
      def call(_principal, args)
        limit = (args["limit"] || 10).to_i
        scope = Product.on_sale.includes(:category, :inventory, model_file_attachment: :blob)
                       .by_category_slug(args["category_slug"].to_s.strip.presence)
                       .price_between(args["min_price"], args["max_price"])
        q = args["query"].to_s.strip
        rows =
          if q.empty?
            scope.order(published_at: :desc, id: :desc).limit(limit).to_a
          else
            hits = scope.keyword_search(q).limit(limit).to_a
            hits.presence || scope.where("products.name ILIKE :q OR products.description ILIKE :q OR array_to_string(products.tags, ' ') ILIKE :q",
                                         q: "%#{Product.sanitize_sql_like(q)}%").order(:id).limit(limit).to_a
          end
        { products: rows.map { |p| Shared.product_summary(p) } }
      end
    end
  end
end
