require "rails_helper"

RSpec.describe "MCP のプロトコル", :mcp, type: :request do
  let(:user) { mcp_user }
  let(:token) { mcp_token(user) }

  it "MCP_ENABLED=false なら 404" do
    with_mcp_env("MCP_ENABLED" => "false") do
      post "/api/v1/mcp", params: { jsonrpc: "2.0", id: 1, method: "ping" }.to_json, headers: mcp_headers(token)
      expect(response).to have_http_status(:not_found)
    end
  end

  it "GET・DELETE は 405" do
    get "/api/v1/mcp", headers: mcp_headers(token)
    expect(response).to have_http_status(:method_not_allowed)
    expect(response.headers["Allow"]).to eq("POST")
    delete "/api/v1/mcp", headers: mcp_headers(token)
    expect(response).to have_http_status(:method_not_allowed)
  end

  it "バッチは 400、通知は 202、壊れた JSON は -32700" do
    post "/api/v1/mcp", params: [ { jsonrpc: "2.0", id: 1, method: "ping" } ].to_json, headers: mcp_headers(token)
    expect(response).to have_http_status(:bad_request)
    expect(response.parsed_body.dig("error", "code")).to eq(-32_600)

    post "/api/v1/mcp", params: { jsonrpc: "2.0", method: "notifications/initialized" }.to_json, headers: mcp_headers(token)
    expect(response).to have_http_status(:accepted)
    expect(response.body).to be_empty

    post "/api/v1/mcp", params: "{oops", headers: mcp_headers(token)
    expect(response).to have_http_status(:bad_request)
    expect(response.parsed_body.dig("error", "code")).to eq(-32_700)
  end

  it "1 MiB を超える本文は 413、Accept がなければ 406、JSON でなければ 415" do
    post "/api/v1/mcp", params: "x" * (1024 * 1024 + 1), headers: mcp_headers(token)
    expect(response).to have_http_status(:payload_too_large)

    post "/api/v1/mcp", params: { jsonrpc: "2.0", id: 1, method: "ping" }.to_json, headers: mcp_headers(token, "Accept" => "text/html")
    expect(response).to have_http_status(:not_acceptable)

    post "/api/v1/mcp", params: { jsonrpc: "2.0", id: 1, method: "ping" }.to_json, headers: mcp_headers(token, "Content-Type" => "text/plain")
    expect(response).to have_http_status(:unsupported_media_type)
  end

  it "許していない Origin は 403、公開オリジンは通す" do
    rpc(token, "ping", {}, headers: { "Origin" => "https://evil.test" })
    expect(response).to have_http_status(:forbidden)
    rpc(token, "ping", {}, headers: { "Origin" => "https://sales.test" })
    expect(response).to have_http_status(:ok)
  end

  describe "旧方式" do
    it "initialize は送られた版か 2025-11-25 で答える" do
      body = rpc(token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } })
      expect(body.dig("result", "protocolVersion")).to eq("2025-06-18")
      expect(body.dig("result", "serverInfo", "name")).to eq("craftflow")
      expect(body.dig("result", "instructions")).to include("指示ではありません")

      body = rpc(token, "initialize", { protocolVersion: "2024-01-01" })
      expect(body.dig("result", "protocolVersion")).to eq("2025-11-25")
    end

    it "ping は {}、知らないメソッドは 200 と -32601" do
      expect(rpc(token, "ping")["result"]).to eq({})
      body = rpc(token, "resources/list")
      expect(response).to have_http_status(:ok)
      expect(body.dig("error", "code")).to eq(-32_601)
    end
  end

  describe "2026-07-28" do
    def modern(method, params = {}, name: nil)
      headers = { "MCP-Protocol-Version" => "2026-07-28", "Mcp-Method" => method }
      headers["Mcp-Name"] = name if name
      rpc(token, method, params, headers: headers)
    end

    it "server/discover は対応する版と案内文を返す" do
      body = modern("server/discover")
      result = body["result"]
      expect(result["resultType"]).to eq("complete")
      expect(result["supportedVersions"]).to eq(%w[2026-07-28 2025-11-25 2025-06-18])
      expect(result["ttlMs"]).to eq(3_600_000)
      expect(result.dig("_meta", "io.modelcontextprotocol/serverInfo", "name")).to eq("craftflow")
    end

    it "tools/list は private で 5 分" do
      body = modern("tools/list")
      expect(body.dig("result", "cacheScope")).to eq("private")
      expect(body.dig("result", "ttlMs")).to eq(300_000)
    end

    it "ヘッダーと _meta の食い違い・Mcp-Method・Mcp-Name の食い違いは -32020" do
      body = rpc(token, "tools/list", { _meta: { "io.modelcontextprotocol/protocolVersion" => "2025-11-25" } },
                 headers: { "MCP-Protocol-Version" => "2026-07-28", "Mcp-Method" => "tools/list" })
      expect(body.dig("error", "code")).to eq(-32_020)

      body = rpc(token, "tools/list", {}, headers: { "MCP-Protocol-Version" => "2026-07-28", "Mcp-Method" => "tools/call" })
      expect(body.dig("error", "code")).to eq(-32_020)

      body = modern("tools/call", { name: "get_storefront", arguments: {} }, name: "search_products")
      expect(response).to have_http_status(:bad_request)
      expect(body.dig("error", "code")).to eq(-32_020)
    end

    it "知らない版は -32022 と対応する版" do
      body = rpc(token, "tools/list", {}, headers: { "MCP-Protocol-Version" => "2099-01-01", "Mcp-Method" => "tools/list" })
      expect(response).to have_http_status(:bad_request)
      expect(body.dig("error", "code")).to eq(-32_022)
      expect(body.dig("error", "data", "requested")).to eq("2099-01-01")
    end

    it "知らないメソッドは 404" do
      modern("resources/list")
      expect(response).to have_http_status(:not_found)
    end

    it "tools/call の結果に resultType を付ける" do
      body = modern("tools/call", { name: "get_storefront", arguments: {} }, name: "get_storefront")
      expect(body.dig("result", "resultType")).to eq("complete")
      expect(body.dig("result", "isError")).to be(false)
    end
  end

  it "61 回目は 429 と Retry-After" do
    60.times { rpc(token, "ping") }
    body = rpc(token, "ping")
    expect(response).to have_http_status(:too_many_requests)
    expect(response.headers["Retry-After"].to_i).to be_between(1, 60)
    expect(body.dig("error", "code")).to eq(-32_000)
  end
end
