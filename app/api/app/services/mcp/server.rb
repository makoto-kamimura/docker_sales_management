module Mcp
  # MCP の入口 (JSON-RPC 2.0)。主体の決定・HTTP の検査・版の判定・メソッドの振り分け・回数の制限・記録 (README の 20.8 節・22.15 節)。
  # 2026-07-28 (要求ごとに版を伝える。initialize もセッションもない) と、2025-11-25・2025-06-18 (initialize から始める) を
  # 同じ URL で受ける。応答は [HTTP ステータス, ヘッダー, 本文 (Hash か nil)]
  class Server
    MAX_BODY = 1024 * 1024
    HEADER_MISMATCH = -32_020
    UNSUPPORTED_VERSION = -32_022
    FORBIDDEN = -32_001 # 主体が決まったあとに断る (403)
    RATE_LIMITED = -32_000

    Response = Struct.new(:status, :headers, :body)

    class AuthFailure < StandardError
      attr_reader :kind

      # kind: :missing (トークンがない) / :invalid (壊れている・期限切れ・取り消し済み) / :forbidden (主体は決まったが断る)
      def initialize(kind, message = nil)
        @kind = kind
        super(message)
      end
    end

    def initialize(request)
      @request = request
      @config = Mcp.config
    end

    def handle
      body = @request.raw_post.to_s
      return error(nil, -32_600, "本文が大きすぎます (1 MiB まで)", 413) if body.bytesize > MAX_BODY

      id = peek_id(body)
      origin = header("Origin")
      if origin && !@config.allowed_origins.include?(origin.chomp("/").downcase)
        return error(id, FORBIDDEN, "この Origin からは使えません", 403)
      end

      # 認証の失敗が続く接続元は止める
      ip_key = "mcp:authfail:#{@request.remote_ip}"
      if (retry_after = RateLimiter.exceeded(ip_key, 20, 600))
        return error(id, RATE_LIMITED, "認証の失敗が続いています。しばらく待ってから使ってください", 429,
                     headers: { "Retry-After" => retry_after.to_s })
      end

      principal =
        begin
          authenticate
        rescue AuthFailure => e
          return error(id, FORBIDDEN, e.message, 403) if e.kind == :forbidden

          RateLimiter.hit(ip_key, 600)
          return unauthorized(id, e.kind)
        end
      process(body, principal)
    end

    # ---- 主体の決定 (README の 20.8 節) ---------------------------------------------------

    def authenticate
      token = header("Authorization").to_s[/\ABearer\s+(\S+)\z/i, 1]
      raise AuthFailure.new(:missing) if token.blank?

      user, kind, token_id, client_id, token_access =
        if token.start_with?(McpToken::PREFIX)
          record = McpToken.find_by(token_digest: McpToken.digest(token))
          raise AuthFailure.new(:invalid) unless record&.usable?

          # 最後に使った日時 (書き込みを減らすため 1 分に 1 回まで)
          record.update_columns(last_used_at: Time.current) if record.last_used_at.nil? || record.last_used_at < 1.minute.ago
          [ record.user, "token", record.id, nil, record.permission ]
        elsif @config.oauth_issuer && token.count(".") == 2
          claims =
            begin
              Oauth.verify(token, issuer: @config.oauth_issuer, resource: @config.resource_url)
            rescue Oidc::Rejected => e
              Rails.logger.info("mcp oauth token rejected: #{e.reason}")
              raise AuthFailure.new(:invalid)
            rescue StandardError => e
              Rails.logger.warn("mcp oauth verification failed: #{e.class}: #{e.message}")
              raise AuthFailure.new(:invalid)
            end
          identity = UserIdentity.find_by(provider: Oidc::PROVIDER, subject: claims.sub)
          raise AuthFailure.new(:forbidden, MSG_SSO_NOT_LINKED) unless identity

          # 認証サーバーのアクセストークンは読み書きとして扱い、利用者の設定で絞る
          [ identity.user, "oauth", nil, claims.client_id, "read_write" ]
        else
          raise AuthFailure.new(:invalid)
        end

      raise AuthFailure.new(:forbidden, MSG_DEMO) if Mcp.demo?(user)

      access = Mcp.effective_access(user.mcp_access, token_access)
      raise AuthFailure.new(:forbidden, MSG_ACCESS_OFF) unless access

      Principal.new(user: user, kind: kind, token_id: token_id, oauth_client_id: client_id, access: access)
    end

    # ---- 要求の処理 -----------------------------------------------------------------

    def process(body, principal)
      accept = header("Accept").to_s.downcase
      return error(nil, -32_600, "Accept に application/json を含めてください", 406) unless accept.include?("application/json") || accept.include?("*/*")
      unless header("Content-Type").to_s.downcase.start_with?("application/json")
        return error(nil, -32_600, "Content-Type は application/json にしてください", 415)
      end

      msg = begin
        JSON.parse(body)
      rescue JSON::ParserError
        return error(nil, -32_700, "Parse error", 400)
      end
      return error(nil, -32_600, "バッチ (配列) の要求は受け付けません", 400) if msg.is_a?(Array)
      return error(nil, -32_600, "Invalid Request", 400) unless msg.is_a?(Hash) && msg["jsonrpc"] == "2.0" && msg["method"].is_a?(String)
      # 通知 (id のない要求) は受け取るだけ
      return Response.new(202, {}, nil) unless msg.key?("id")

      id = msg["id"]
      return error(nil, -32_600, "Invalid Request", 400) unless id.is_a?(String) || id.is_a?(Integer)

      params = msg.fetch("params", {})
      return error(id, -32_602, "params はオブジェクトにしてください", 400) unless params.is_a?(Hash)

      method = msg["method"]
      uid = principal.user.id
      limited = limit(id, [ [ "mcp:m:#{uid}", @config.rate_per_minute, 60 ], [ "mcp:d:#{uid}", @config.rate_per_day, 86_400 ] ])
      return limited if limited

      Server.maybe_prune

      # 旧方式の初期化
      if method == "initialize"
        requested = params["protocolVersion"]
        version = LEGACY_VERSIONS.include?(requested) ? requested : LEGACY_VERSIONS.first
        return result(id, { protocolVersion: version, capabilities: { tools: { listChanged: false } },
                            serverInfo: Mcp.server_info, instructions: INSTRUCTIONS }, modern: false)
      end

      # 版の判定
      header_version = header("MCP-Protocol-Version")
      meta_version = params.dig("_meta", "io.modelcontextprotocol/protocolVersion")&.to_s
      if header_version && meta_version && header_version != meta_version
        return error(id, HEADER_MISMATCH, "MCP-Protocol-Version ヘッダーと _meta の版が違います", 400)
      end

      version = header_version || meta_version
      modern = false
      if version && !LEGACY_VERSIONS.include?(version)
        unless version == VERSION
          return error(id, UNSUPPORTED_VERSION, "この版には対応していません", 400,
                       data: { supported: SUPPORTED_VERSIONS, requested: version })
        end

        modern = true
        return error(id, HEADER_MISMATCH, "Mcp-Method ヘッダーが本文の method と違います", 400) if header("Mcp-Method") != method
        if method == "tools/call" && header("Mcp-Name") != params["name"]
          return error(id, HEADER_MISMATCH, "Mcp-Name ヘッダーが本文の params.name と違います", 400)
        end
      end

      case method
      when "server/discover"
        return method_not_found(id, method, modern) unless modern

        result(id, { supportedVersions: SUPPORTED_VERSIONS, capabilities: { tools: {} }, instructions: INSTRUCTIONS,
                     ttlMs: 3_600_000, cacheScope: "private" }, modern: true)
      when "tools/list"
        r = { tools: available(principal).map(&:definition) }
        r.merge!(ttlMs: 300_000, cacheScope: "private") if modern
        result(id, r, modern: modern)
      when "tools/call"
        call_tool(id, params, principal, modern)
      when "ping"
        modern ? method_not_found(id, method, modern) : result(id, {}, modern: false)
      else
        method_not_found(id, method, modern)
      end
    end

    # 実際の権限とスタッフの権限で使えるツール
    def available(principal) = Mcp.all_tools.select { |t| t.available?(principal) }

    def call_tool(id, params, principal, modern)
      name = params["name"].to_s
      tool = available(principal).find { |t| t.name == name }
      return error(id, -32_602, "Unknown tool: #{name}", 200) unless tool

      args = params.fetch("arguments", {}) || {}
      return error(id, -32_602, "arguments はオブジェクトにしてください", 200) unless args.is_a?(Hash)

      errors = Schema.validate(args, tool.input_schema.deep_stringify_keys)
      if errors.any?
        first = errors.first
        return error(id, -32_602, "引数が正しくありません: #{first.path} #{first.message}", 200,
                     data: { errors: errors.map(&:to_h) })
      end

      args = args.dup
      request_id = tool.write? ? args.delete("request_id") : nil
      uid = principal.user.id
      started = Process.clock_gettime(Process::CLOCK_MONOTONIC)

      if tool.write?
        limited = limit(id, [ [ "mcp:w:#{uid}", @config.write_rate_per_minute, 60 ] ])
        return limited if limited

        if request_id
          stored = McpIdempotencyKey.where(user_id: uid, tool: tool.name, request_id: request_id)
                                    .where("created_at > ?", McpIdempotencyKey::RETENTION.ago).pick(:result)
          return result(id, stored, modern: modern) if stored
        end
      end

      structured = nil
      error_code = nil
      payload =
        begin
          structured = tool.call(principal, args)
          { content: [ { type: "text", text: structured.to_json } ], structuredContent: structured, isError: false }
        rescue ToolError, ActiveRecord::RecordNotFound, ActiveRecord::RecordInvalid => e
          te = to_tool_error(e)
          error_code = te.code
          # structuredContent は付けない。公式の SDK は、あれば isError でも outputSchema で検査するため (README の D29)
          { content: [ { type: "text", text: "[#{te.code}] #{te.message}" } ], isError: true }
        rescue StandardError => e
          reference = SecureRandom.uuid
          Rails.logger.error("mcp tool #{tool.name} failed for user #{uid} (#{reference}): #{e.class}: #{e.message}\n#{e.backtrace&.first(10)&.join("\n")}")
          record(principal, tool, args, nil, "internal", started)
          return error(id, -32_603, "Internal error", 200, data: { request_id: reference })
        end

      if request_id
        McpIdempotencyKey.insert({ user_id: uid, tool: tool.name, request_id: request_id, result: payload, created_at: Time.current },
                                 unique_by: %i[user_id tool request_id])
      end
      record(principal, tool, args, structured, error_code, started)
      result(id, payload, modern: modern)
    end

    def to_tool_error(e)
      case e
      when ToolError then e
      when ActiveRecord::RecordNotFound then ToolError.new("not_found", "見つかりません")
      else ToolError.new("invalid", e.record.errors.full_messages.join("、").presence || e.message)
      end
    end

    # 引数の *_id / *_ids と、結果のオブジェクトの id (対象の ID だけを記録に残す)
    def self.target_ids(args, structured)
      ids = []
      args.each do |k, v|
        if k.to_s.end_with?("_id")
          ids << v
        elsif k.to_s.end_with?("_ids")
          ids.concat(Array(v))
        end
      end
      (structured || {}).each_value { |v| ids << (v[:id] || v["id"]) if v.is_a?(Hash) }
      ids.compact.map(&:to_s).uniq.first(50)
    end

    def record(principal, tool, args, structured, error_code, started)
      targets = Server.target_ids(args, structured)
      McpCallLog.create!(
        user_id: principal.user.id, principal_kind: principal.kind, token_id: principal.token_id,
        oauth_client_id: principal.oauth_client_id, tool: tool.name, ok: error_code.nil?, error_code: error_code,
        target_ids: targets.presence,
        duration_ms: ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round.clamp(0, 2_147_483_647)
      )
    rescue StandardError => e
      Rails.logger.warn("mcp call log failed: #{e.message}")
    end

    # ---- 掃除 -------------------------------------------------------------------------

    # 記録 (90 日) とべき等のキー (24 時間) を消す。[消した記録, 消したキー]
    def self.prune
      [ McpCallLog.where(created_at: ...McpCallLog::RETENTION.ago).delete_all,
       McpIdempotencyKey.where(created_at: ...McpIdempotencyKey::RETENTION.ago).delete_all ]
    end

    # 毎日の掃除 (rake mcp:prune) が止まっていても溜まらないよう、要求の 1% でも消す
    def self.maybe_prune
      prune if rand(100).zero?
    rescue StandardError => e
      Rails.logger.warn("mcp prune failed: #{e.message}")
    end

    # ---- 応答の組み立て -------------------------------------------------------------------

    def self.metadata_url(resource_url)
      uri = URI.parse(resource_url.to_s)
      return nil unless uri.host

      "#{Oidc.origin(resource_url)}/.well-known/oauth-protected-resource#{uri.path.chomp('/')}"
    rescue URI::InvalidURIError
      nil
    end

    private

    def header(name)
      v = @request.headers[name]
      v&.to_s
    end

    def peek_id(body)
      id = JSON.parse(body)["id"] rescue nil
      id.is_a?(String) || id.is_a?(Integer) ? id : nil
    end

    def unauthorized(id, kind)
      parts = []
      if @config.oauth_issuer && (meta = Server.metadata_url(@config.resource_url))
        parts << %(resource_metadata="#{meta}")
      end
      parts << %(error="invalid_token") if kind == :invalid
      value = parts.empty? ? "Bearer" : "Bearer #{parts.join(', ')}"
      error(id, FORBIDDEN, "認証が必要です", 401, headers: { "WWW-Authenticate" => value })
    end

    def limit(id, rules)
      retry_after = RateLimiter.check_and_hit(rules)
      return nil unless retry_after

      error(id, RATE_LIMITED, "回数の上限に達しました", 429, data: { retry_after: retry_after },
                                                       headers: { "Retry-After" => retry_after.to_s })
    end

    def method_not_found(id, method, modern)
      error(id, -32_601, "Method not found: #{method}", modern ? 404 : 200)
    end

    def result(id, payload, modern:)
      payload = payload.deep_dup
      if modern
        payload = payload.merge("resultType" => "complete",
                                "_meta" => { "io.modelcontextprotocol/serverInfo" => Mcp.server_info })
      end
      Response.new(200, {}, { jsonrpc: "2.0", id: id, result: payload })
    end

    def error(id, code, message, status, data: nil, headers: {})
      err = { code: code, message: message }
      err[:data] = data if data
      Response.new(status, headers, { jsonrpc: "2.0", id: id, error: err })
    end
  end
end
