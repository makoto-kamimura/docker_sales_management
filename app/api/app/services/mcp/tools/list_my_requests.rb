module Mcp
  module Tools
    class ListMyRequests < Tool
      LIMIT = 50

      def name = "list_my_requests"
      def title = "自分の問い合わせ・依頼"
      def description = "自分の問い合わせとオーダーメイド依頼の一覧（新しい順に 50 件まで）・状態・店舗の回答を返す。#{UNTRUSTED}"
      def properties = { kind: { type: "string", enum: ServiceRequest::KINDS } }

      def output_schema
        Mcp.obj({ requests: Mcp.list_of(Mcp.obj({
                                                  id: Mcp.int, kind: { type: "string", enum: ServiceRequest::KINDS }, status: Mcp.str,
                                                  subject: Mcp.str, body: Mcp.str, reply: Mcp.nullable(Mcp.str), truncated: Mcp.bool,
                                                  created_at: Mcp.datetime_schema
                                                })) })
      end

      def call(principal, args)
        rows = principal.user.service_requests.by_kind(args["kind"]).recent.limit(LIMIT)
        { requests: rows.map do |r|
          body, cut1 = Mcp.clip(r.body)
          reply, cut2 = Mcp.clip(r.reply)
          { id: r.id, kind: r.kind, status: r.status, subject: r.subject, body: body, reply: reply.presence,
            truncated: cut1 || cut2, created_at: Mcp.datetime(r.created_at) }
        end }
      end
    end
  end
end
