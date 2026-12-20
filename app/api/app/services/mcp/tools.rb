module Mcp
  # ツールの一覧 (tools/list の順。README の 15.1 節)
  module Tools
    def self.all
      [
        SearchProducts.new, GetProduct.new, GetStorefront.new,
        ListMyOrders.new, GetMyOrder.new, ListMyRequests.new,
        RequestCustomOrder.new, SendInquiry.new,
        ListOrdersAdmin.new, GetOrderAdmin.new, ListServiceRequestsAdmin.new,
        GetProductionBoard.new, ListMaterials.new, AdvanceProduction.new,
        GetSalesSummary.new
      ]
    end
  end
end
