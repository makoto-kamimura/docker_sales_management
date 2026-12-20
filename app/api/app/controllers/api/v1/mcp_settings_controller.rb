module Api
  module V1
    # 設定の「AI との連携」(README の 15.1 節): AI からの利用・スタッフのツール・AI 連携トークン・最近の操作
    class McpSettingsController < BaseController
      RECENT_CALLS = 50

      before_action :authenticate!
      before_action :reject_demo, only: %i[update_access create_token]

      # GET /me/mcp
      def show
        user = current_user
        config = Mcp.config
        demo = Mcp.demo?(user)
        render json: {
          enabled: config.enabled,
          demo: demo,
          access: demo ? "off" : user.mcp_access,
          staff: user.staff?,
          staff_tools: user.mcp_staff_tools,
          endpoint: config.resource_url,
          server_name: Mcp::NAME,
          oauth: config.oauth_issuer.present?,
          sso_linked: user.user_identities.exists?(provider: Oidc::PROVIDER),
          tokens: demo ? [] : user_tokens.map(&:api_attributes),
          max_tokens: McpToken::MAX_PER_USER,
          recent_calls: demo ? [] : recent_calls
        }
      end

      # PUT /me/mcp_access  body: access (off / read / read_write)、staff_tools (スタッフだけ)
      def update_access
        attrs = {}
        if params.key?(:access)
          unless Mcp::ACCESS_LEVELS.include?(params[:access])
            return render_error(code: "invalid", message: "access は off / read / read_write のどれかにしてください", status: :unprocessable_content)
          end

          attrs[:mcp_access] = params[:access]
        end
        attrs[:mcp_staff_tools] = ActiveModel::Type::Boolean.new.cast(params[:staff_tools]) && current_user.staff? if params.key?(:staff_tools)
        current_user.update!(attrs) if attrs.any?
        render json: { access: current_user.mcp_access, staff_tools: current_user.mcp_staff_tools }
      end

      # GET /me/mcp_tokens
      def tokens
        render json: Mcp.demo?(current_user) ? [] : user_tokens.map(&:api_attributes)
      end

      # POST /me/mcp_tokens  body: name, permission, expires_in_days。平文の token はこの応答で 1 回だけ返す
      def create_token
        name = params[:name].to_s.strip
        days = params[:expires_in_days].to_i
        error =
          if name.empty? || name.length > 50 then "名前は 1〜50 文字にしてください"
          elsif !McpToken::PERMISSIONS.include?(params[:permission]) then "permission は read / read_write のどちらかにしてください"
          elsif !McpToken::EXPIRY_DAYS.include?(days) then "有効期限は 30 / 90 / 365 日のどれかにしてください"
          end
        return render_error(code: "invalid", message: error, status: :unprocessable_content) if error

        plain = McpToken.generate_plain
        token = nil
        current_user.with_lock do
          if current_user.mcp_tokens.active.count >= McpToken::MAX_PER_USER
            return render_error(code: "too_many_tokens",
                                message: "トークンは #{McpToken::MAX_PER_USER} 個まで作れます。使っていないものを取り消してください",
                                status: :conflict)
          end

          token = current_user.mcp_tokens.create!(name: name, permission: params[:permission], token_digest: McpToken.digest(plain),
                                                  expires_at: days.days.from_now)
        end
        render json: token.api_attributes.merge(token: plain), status: :created
      end

      # DELETE /me/mcp_tokens/:id (取り消した日時を入れる。行は記録のために残す)
      def revoke_token
        token = current_user.mcp_tokens.active.find(params[:id])
        token.update!(revoked_at: Time.current)
        head :no_content
      end

      private

      def user_tokens = current_user.mcp_tokens.active.order(created_at: :desc)

      def recent_calls
        current_user.mcp_call_logs.order(created_at: :desc).limit(RECENT_CALLS).map do |c|
          { at: c.created_at, tool: c.tool, title: Mcp.tool_title(c.tool), ok: c.ok, error_code: c.error_code }
        end
      end

      def reject_demo
        render_error(code: "demo_account", message: Mcp::MSG_DEMO, status: :unprocessable_content) if Mcp.demo?(current_user)
      end
    end
  end
end
