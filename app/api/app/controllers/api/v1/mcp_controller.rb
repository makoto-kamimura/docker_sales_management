module Api
  module V1
    # MCP の HTTP の入口 (POST /api/v1/mcp)。振り分けは Mcp::Server (README の 20.8 節・22.15 節)。
    # 認証はログインの JWT ではなく、AI 連携トークンか OAuth のアクセストークン (Mcp::Server#authenticate)
    class McpController < ApplicationController
      before_action :ensure_enabled

      def handle
        res = Mcp::Server.new(request).handle
        res.headers.each { |k, v| response.set_header(k, v) }
        if res.body.nil?
          head res.status
        else
          render json: res.body, status: res.status
        end
      end

      # GET / DELETE (SSE もセッションも使わない)
      def method_not_allowed
        response.set_header("Allow", "POST")
        head :method_not_allowed
      end

      # 保護されたリソースのメタデータ (RFC 9728)。OAuth を使わないときは 404
      def protected_resource
        config = Mcp.config
        return head(:not_found) unless config.oauth_issuer

        render json: { resource: config.resource_url, authorization_servers: [ config.oauth_issuer ],
                       bearer_methods_supported: [ "header" ], scopes_supported: [ "openid" ], resource_name: Mcp::TITLE }
      end

      private

      def ensure_enabled
        head :not_found unless Mcp.enabled?
      end
    end
  end
end
