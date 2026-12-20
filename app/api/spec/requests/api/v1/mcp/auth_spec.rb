require "rails_helper"

RSpec.describe "MCP の認証", :mcp, type: :request do
  let(:user) { mcp_user }

  it "トークンがなければ 401 (error を付けない)" do
    body = rpc(nil, "tools/list", {}, id: 7)
    expect(response).to have_http_status(:unauthorized)
    expect(response.headers["WWW-Authenticate"]).to eq("Bearer")
    expect(body["id"]).to eq(7)
  end

  it "壊れた・期限切れ・取り消し済みのトークンは 401 invalid_token" do
    [ mcp_token(user)[0..-3] + "xx", mcp_token(user, expires_at: 1.minute.ago), mcp_token(user, revoked_at: Time.current) ].each do |t|
      rpc(t, "tools/list")
      expect(response).to have_http_status(:unauthorized)
      expect(response.headers["WWW-Authenticate"]).to include('error="invalid_token"')
    end
  end

  it "ログインの JWT では使えず、AI 連携トークンは通常の API で使えない" do
    post "/api/v1/mcp", params: { jsonrpc: "2.0", id: 1, method: "ping" }.to_json,
                        headers: mcp_headers(nil).merge(auth_headers(user))
    expect(response).to have_http_status(:unauthorized)

    get "/api/v1/me", headers: { "Authorization" => "Bearer #{mcp_token(user)}" }
    expect(response).to have_http_status(:unauthorized)
  end

  it "AI からの利用がオフなら 403、使うと最後に使った日時を残す" do
    off = mcp_user(access: "off")
    body = rpc(mcp_token(off), "tools/list")
    expect(response).to have_http_status(:forbidden)
    expect(body.dig("error", "message")).to include("オンにしてください")

    t = mcp_token(user)
    rpc(t, "ping")
    expect(user.mcp_tokens.first.last_used_at).to be_present
  end

  it "デモ用のアカウントは 403" do
    demo = create(:user, email: "demo-#{SecureRandom.hex(3)}@example.com", mcp_access: "read_write")
    body = rpc(mcp_token(demo), "tools/list")
    expect(response).to have_http_status(:forbidden)
    expect(body.dig("error", "message")).to include("デモ用")
  end

  it "認証の失敗が 20 回続いた接続元は 429" do
    20.times { rpc("cf_mcp_nope", "ping") }
    rpc("cf_mcp_nope", "ping")
    expect(response).to have_http_status(:too_many_requests)
  end

  describe "権限" do
    it "read のトークンには書くツールを出さず、呼ぶと -32602。利用者の設定を下げると次の要求から効く" do
      read_token = mcp_token(user, permission: "read")
      names = rpc(read_token, "tools/list").dig("result", "tools").map { |t| t["name"] }
      expect(names).to include("search_products", "get_my_order")
      expect(names).not_to include("request_custom_order", "send_inquiry")
      body = call_tool(read_token, "send_inquiry", { subject: "x", body: "y" })
      expect(body.dig("error", "code")).to eq(-32_602)

      t = mcp_token(user)
      expect(rpc(t, "tools/list").dig("result", "tools").map { |x| x["name"] }).to include("send_inquiry")
      user.update!(mcp_access: "read")
      expect(rpc(t, "tools/list").dig("result", "tools").map { |x| x["name"] }).not_to include("send_inquiry")
    end

    it "会員にはスタッフのツールを出さない。スタッフは設定と権限で出し分け、権限を外すと次の要求から出ない" do
      expect(rpc(mcp_token(user), "tools/list").dig("result", "tools").map { |t| t["name"] }).not_to include("get_production_board")

      staff = mcp_user(role: "staff", permissions: %w[production])
      t = mcp_token(staff)
      expect(rpc(t, "tools/list").dig("result", "tools").map { |x| x["name"] }).not_to include("get_production_board")

      staff.update!(mcp_staff_tools: true)
      names = rpc(t, "tools/list").dig("result", "tools").map { |x| x["name"] }
      expect(names).to include("get_production_board", "list_materials", "advance_production")
      expect(names).not_to include("list_orders_admin", "get_sales_summary")

      staff.update!(permissions: %w[orders])
      names = rpc(t, "tools/list").dig("result", "tools").map { |x| x["name"] }
      expect(names).to include("list_orders_admin")
      expect(names).not_to include("get_production_board")
      expect(call_tool(t, "get_production_board").dig("error", "code")).to eq(-32_602)

      admin = mcp_user(role: "admin", mcp_staff_tools: true)
      expect(rpc(mcp_token(admin), "tools/list").dig("result", "tools").size).to eq(15)
    end
  end

  describe "OAuth のアクセストークン" do
    let(:signer) { SsoHelpers::Signer.new("ES256", "k1") }
    let(:resource) { "https://sales.test/api/v1/mcp" }
    let(:issuer) { SsoHelpers::ISSUER }

    around do |ex|
      with_mcp_env("MCP_OAUTH_ISSUER" => issuer) { ex.run }
    end

    before do
      allow(Oidc).to receive(:http_get_json) do |url|
        case url
        when "#{issuer}/.well-known/openid-configuration" then { "issuer" => issuer, "jwks_uri" => "https://auth.test/auth/v1/oidc/certs" }
        when "https://auth.test/auth/v1/oidc/certs" then { "keys" => [ signer.jwk ] }
        else raise "unexpected #{url}"
        end
      end
      UserIdentity.create!(user: user, provider: "sso", subject: "sub-1")
    end

    def access_token(**over)
      now = Time.now.to_i
      signer.sign({ "iss" => issuer, "aud" => resource, "sub" => "sub-1", "exp" => now + 300, "iat" => now, "azp" => "claude" }
                    .merge(over.transform_keys(&:to_s)).compact)
    end

    it "連携した利用者として使え、記録にクライアントを残す" do
      body = call_tool(access_token, "get_storefront")
      expect(body.dig("result", "isError")).to be(false)
      log = McpCallLog.last
      expect([ log.principal_kind, log.oauth_client_id, log.user_id ]).to eq([ "oauth", "claude", user.id ])
    end

    it "aud・iss・exp・alg の誤りは 401" do
      [ access_token(aud: "sales"), access_token(iss: "#{issuer}/"), access_token(exp: Time.now.to_i - 120),
       signer.sign({ "iss" => issuer, "aud" => resource, "sub" => "sub-1", "exp" => Time.now.to_i + 300 }, alg: "HS256") ].each do |t|
        rpc(t, "tools/list")
        expect(response).to have_http_status(:unauthorized)
      end
    end

    it "連携のない sub は 403" do
      body = rpc(access_token(sub: "someone-else"), "tools/list")
      expect(response).to have_http_status(:forbidden)
      expect(body.dig("error", "message")).to include("SSO のアカウントを連携")
    end

    it "401 に保護されたリソースのメタデータの URL を付け、メタデータを返す" do
      rpc(nil, "tools/list")
      expect(response.headers["WWW-Authenticate"])
        .to eq('Bearer resource_metadata="https://sales.test/.well-known/oauth-protected-resource/api/v1/mcp"')
      get "/.well-known/oauth-protected-resource/api/v1/mcp"
      expect(response.parsed_body).to include("resource" => resource, "authorization_servers" => [ issuer ])
    end
  end

  it "OAuth を使わないときはメタデータを返さない" do
    get "/.well-known/oauth-protected-resource"
    expect(response).to have_http_status(:not_found)
  end
end
