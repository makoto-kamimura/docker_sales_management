module Mcp
  module Tools
    class ListMaterials < Tool
      def name = "list_materials"
      def title = "材料"
      def description = "材料の在庫・発注点・制作待ちの注文で使う見込みの量・見込み在庫（在庫 − 見込み）・仕入れ先を返す。low_only で発注点以下だけにする。#{UNTRUSTED}"
      def permission = "production"
      def properties = { low_only: { type: "boolean", description: "発注点以下の材料だけ" } }

      def output_schema
        num = { type: "number" }
        Mcp.obj({ materials: Mcp.list_of(Mcp.obj({ id: Mcp.int, code: Mcp.str, name: Mcp.str, unit: Mcp.str, stock: num,
                                                   reorder_point: num, low: Mcp.bool, required_for_queue: num,
                                                   projected_stock: num, supplier: Mcp.str })) })
      end

      def call(_principal, args)
        required = Material.required_for_queue
        rows = Material.all.to_a
        rows = rows.select(&:low?) if args["low_only"] == true
        { materials: rows.map do |m|
          need = (required[m.id] || 0).to_f
          { id: m.id, code: m.code, name: m.name, unit: m.unit, stock: m.stock.to_f, reorder_point: m.reorder_point.to_f,
            low: m.low?, required_for_queue: need, projected_stock: (m.stock - need).to_f, supplier: m.supplier.to_s }
        end }
      end
    end
  end
end
