module Mcp
  module Tools
    class SendInquiry < Tool
      def name = "send_inquiry"
      def title = "問い合わせる"
      def description = "店舗に問い合わせる。注文についての問い合わせなら order_id（list_my_orders で調べる）を付ける。送る前に文面を利用者に確かめる。"

      def properties
        { subject: { type: "string", minLength: 1, maxLength: 100 },
          body: { type: "string", minLength: 1, maxLength: 4000 },
          order_id: { type: "integer", minimum: 1, description: "自分の注文" } }
      end

      def required = %w[subject body]
      def write? = true
      def output_schema = Mcp.obj({ request: Shared.service_request_ref_schema })

      def call(principal, args)
        order = nil
        if args["order_id"]
          order = principal.user.orders.find_by(id: args["order_id"]) or raise ToolError.not_found("注文")
        end
        req = principal.user.service_requests.create!(
          kind: "inquiry", status: "pending", subject: args["subject"].to_s.strip, body: args["body"].to_s.strip,
          order: order, via: "mcp"
        )
        { request: Shared.service_request_ref(req) }
      end
    end
  end
end
