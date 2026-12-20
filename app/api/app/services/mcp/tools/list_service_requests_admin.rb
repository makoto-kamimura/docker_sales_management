module Mcp
  module Tools
    class ListServiceRequestsAdmin < Tool
      def name = "list_service_requests_admin"
      def title = "問い合わせ・依頼（管理）"
      def description = "問い合わせ・オーダーメイド依頼を、種類と状態（未対応は pending）で絞って新しい順に返す。顧客は名前だけ。回答は画面で行う。#{UNTRUSTED}"
      def permission = "orders"

      def properties
        all_statuses = ServiceRequest::STATUSES.values.flatten.uniq
        { kind: { type: "string", enum: ServiceRequest::KINDS },
          status: { type: "string", enum: all_statuses } }.merge(Mcp.paging_properties)
      end

      def output_schema
        row = Mcp.obj({ id: Mcp.int, kind: { type: "string", enum: ServiceRequest::KINDS }, status: Mcp.str, subject: Mcp.str,
                        body: Mcp.str, truncated: Mcp.bool, customer_name: Mcp.str, from_concierge: Mcp.bool, via: Mcp.str,
                        replied: Mcp.bool, created_at: Mcp.datetime_schema })
        Mcp.obj({ requests: Mcp.list_of(row), next_cursor: Mcp.nullable(Mcp.str) })
      end

      def call(_principal, args)
        scope = ServiceRequest.by_kind(args["kind"]).includes(:user).recent
        scope = scope.where(status: args["status"]) if args["status"]
        rows, cursor = Mcp.page(scope, args)
        { requests: rows.map do |r|
          body, cut = Mcp.clip(r.body)
          { id: r.id, kind: r.kind, status: r.status, subject: r.subject, body: body, truncated: cut, customer_name: r.user.name,
            from_concierge: r.from_concierge?, via: r.via, replied: r.reply.present?, created_at: Mcp.datetime(r.created_at) }
        end, next_cursor: cursor }
      end
    end
  end
end
