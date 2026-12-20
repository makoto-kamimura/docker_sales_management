require "rails_helper"

RSpec.describe "AI との連携の設定", :mcp, type: :request do
  let(:user) { mcp_user(access: "off") }

  it "設定を読み、オンにでき、トークンを発行・一覧・取り消しできる" do
    get "/api/v1/me/mcp", headers: auth_headers(user)
    expect(response.parsed_body).to include("enabled" => true, "access" => "off", "endpoint" => "https://sales.test/api/v1/mcp",
                                            "demo" => false, "staff" => false)

    put "/api/v1/me/mcp_access", params: { access: "all" }, headers: auth_headers(user), as: :json
    expect(response).to have_http_status(:unprocessable_content)
    put "/api/v1/me/mcp_access", params: { access: "read", staff_tools: true }, headers: auth_headers(user), as: :json
    expect(user.reload.mcp_access).to eq("read")
    expect(user.mcp_staff_tools).to be(false) # 会員はスタッフのツールを選べない

    post "/api/v1/me/mcp_tokens", params: { name: "Claude Code", permission: "read_write", expires_in_days: 90 },
                                  headers: auth_headers(user), as: :json
    expect(response).to have_http_status(:created)
    plain = response.parsed_body["token"]
    expect(plain).to match(/\Acf_mcp_[A-Za-z0-9_-]{43}\z/)
    expect(McpToken.last.token_digest).not_to eq(plain)

    get "/api/v1/me/mcp_tokens", headers: auth_headers(user)
    expect(response.parsed_body.map { |t| t["name"] }).to eq([ "Claude Code" ])
    expect(response.body).not_to include(plain)

    rpc(plain, "tools/list")
    expect(response).to have_http_status(:ok)
    get "/api/v1/me/mcp", headers: auth_headers(user)
    expect(response.parsed_body["recent_calls"]).to eq([])

    delete "/api/v1/me/mcp_tokens/#{McpToken.last.id}", headers: auth_headers(user)
    expect(response).to have_http_status(:no_content)
    rpc(plain, "tools/list")
    expect(response).to have_http_status(:unauthorized)
  end

  it "期限・権限・名前を確かめ、1 人 10 個まで" do
    post "/api/v1/me/mcp_tokens", params: { name: "x", permission: "read", expires_in_days: 7 }, headers: auth_headers(user), as: :json
    expect(response).to have_http_status(:unprocessable_content)
    post "/api/v1/me/mcp_tokens", params: { name: "", permission: "read", expires_in_days: 30 }, headers: auth_headers(user), as: :json
    expect(response).to have_http_status(:unprocessable_content)
    10.times { mcp_token(user) }
    post "/api/v1/me/mcp_tokens", params: { name: "x", permission: "read", expires_in_days: 30 }, headers: auth_headers(user), as: :json
    expect(response).to have_http_status(:conflict)
  end

  it "ほかの人のトークンは取り消せない" do
    other = mcp_user
    mcp_token(other)
    delete "/api/v1/me/mcp_tokens/#{other.mcp_tokens.first.id}", headers: auth_headers(user)
    expect(response).to have_http_status(:not_found)
  end

  it "スタッフはスタッフのツールを選べる" do
    staff = mcp_user(role: "staff", permissions: %w[production])
    put "/api/v1/me/mcp_access", params: { staff_tools: true }, headers: auth_headers(staff), as: :json
    expect(staff.reload.mcp_staff_tools).to be(true)
  end

  it "デモ用のアカウントはオンにもトークンの発行もできない" do
    demo = create(:user, email: "demo-#{SecureRandom.hex(3)}@example.com")
    put "/api/v1/me/mcp_access", params: { access: "read" }, headers: auth_headers(demo), as: :json
    expect(response).to have_http_status(:unprocessable_content)
    post "/api/v1/me/mcp_tokens", params: { name: "x", permission: "read", expires_in_days: 30 }, headers: auth_headers(demo), as: :json
    expect(response).to have_http_status(:unprocessable_content)
    get "/api/v1/me/mcp", headers: auth_headers(demo)
    expect(response.parsed_body).to include("demo" => true, "access" => "off")
  end

  it "記録とべき等のキーを期限で消す" do
    u = mcp_user
    McpCallLog.create!(user: u, principal_kind: "token", tool: "x", ok: true, duration_ms: 1, created_at: 91.days.ago)
    McpCallLog.create!(user: u, principal_kind: "token", tool: "x", ok: true, duration_ms: 1)
    McpIdempotencyKey.create!(user_id: u.id, tool: "x", request_id: SecureRandom.uuid, result: {}, created_at: 25.hours.ago)
    expect(Mcp::Server.prune).to eq([ 1, 1 ])
    expect(McpCallLog.count).to eq(1)
  end
end
