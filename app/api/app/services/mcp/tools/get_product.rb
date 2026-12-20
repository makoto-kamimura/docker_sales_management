module Mcp
  module Tools
    class GetProduct < Tool
      def name = "get_product"
      def title = "商品の詳細"

      def description
        "商品 1 つの説明・価格・在庫の有無・デジタル商品のライセンスと形式・写真を返す。ID は search_products で調べる。#{UNTRUSTED}"
      end

      def properties = { product_id: { type: "integer", minimum: 1 } }
      def required = %w[product_id]

      def output_schema
        product = Shared.product_summary_schema.deep_dup
        extra = { description: Mcp.str, truncated: Mcp.bool, license: Mcp.nullable(Mcp.str), file_format: Mcp.nullable(Mcp.str),
                  file_size: Mcp.nullable(Mcp.int),
                  photos: Mcp.list_of(Mcp.obj({ url: Mcp.str, kind_label: Mcp.str, caption: Mcp.nullable(Mcp.str) })) }
        product[:properties].merge!(extra)
        product[:required] += extra.keys.map(&:to_s)
        Mcp.obj({ product: product })
      end

      def call(_principal, args)
        p = Product.on_sale.includes(:category, :inventory).find_by(id: args["product_id"]) or raise ToolError.not_found("商品")
        text, cut = Mcp.clip(p.description)
        photos = (p.model_asset&.preview_photos || []).map do |ph|
          { url: Rails.application.routes.url_helpers.rails_blob_path(ph.image, only_path: true),
            kind_label: ph.kind_label, caption: ph.caption.presence }
        end
        # 配布ファイルの URL は返さない
        detail = Shared.product_summary(p).merge(
          description: text, truncated: cut,
          license: p.is_digital? ? p.license.presence : nil,
          file_format: p.is_digital? ? p.model_file_format : nil,
          file_size: p.is_digital? && p.model_file.attached? ? p.model_file.blob.byte_size : nil,
          photos: photos
        )
        { product: detail }
      end
    end
  end
end
