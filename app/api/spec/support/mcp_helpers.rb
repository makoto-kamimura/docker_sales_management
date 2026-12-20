# MCP のテスト。MCP を有効にした環境変数・AI 連携トークンの発行・JSON-RPC の呼び出し
module McpHelpers
  MCP_ENV = { "MCP_ENABLED" => "true", "PUBLIC_BASE_URL" => "https://sales.test", "APP_BASE_URL" => "https://sales.test" }.freeze

  def with_mcp_env(extra = {})
    keys = MCP_ENV.merge(extra)
    saved = keys.keys.index_with { |k| ENV[k] }
    keys.each { |k, v| v.nil? ? ENV.delete(k) : ENV[k] = v }
    Mcp::RateLimiter.reset!
    Mcp::Oauth.reset_cache!
    yield
  ensure
    saved.each { |k, v| v.nil? ? ENV.delete(k) : ENV[k] = v }
    Mcp::RateLimiter.reset!
  end

  # デモ用 (@example.com) にならない利用者
  def mcp_user(access: "read_write", **attrs)
    create(:user, email: "mcp-#{SecureRandom.hex(4)}@family.test", mcp_access: access, **attrs)
  end

  def mcp_token(user, permission: "read_write", expires_at: 30.days.from_now, revoked_at: nil)
    plain = McpToken.generate_plain
    user.mcp_tokens.create!(name: "test", permission: permission, token_digest: McpToken.digest(plain),
                            expires_at: expires_at, revoked_at: revoked_at)
    plain
  end

  def mcp_headers(token, extra = {})
    h = { "Content-Type" => "application/json", "Accept" => "application/json, text/event-stream" }
    h["Authorization"] = "Bearer #{token}" if token
    h.merge(extra)
  end

  def rpc(token, method, params = {}, id: 1, headers: {})
    body = { jsonrpc: "2.0", id: id, method: method }
    body[:params] = params unless params.nil?
    post "/api/v1/mcp", params: body.to_json, headers: mcp_headers(token, headers)
    response.parsed_body
  end

  def call_tool(token, name, arguments = {})
    rpc(token, "tools/call", { name: name, arguments: arguments })
  end

  def structured(body) = body.dig("result", "structuredContent")
  def tool_error_text(body) = body.dig("result", "content", 0, "text")
end

RSpec.configure do |config|
  config.include McpHelpers
  config.around(:each, :mcp) { |ex| with_mcp_env { ex.run } }
end
