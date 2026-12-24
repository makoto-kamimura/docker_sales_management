require "rails_helper"

# パスワードでのログインの失敗の回数の制限 (README の第19章)
RSpec.describe "ログインの失敗の回数", type: :request do
  let!(:user) { create(:user, email: "me@family.test", password: "pw-1234") }
  let!(:other) { create(:user, email: "you@family.test", password: "pw-5678") }

  before { Mcp::RateLimiter.reset! }
  after { Mcp::RateLimiter.reset! }

  def login(email, password, ip: "203.0.113.1")
    post "/api/v1/auth/login", params: { email: email, password: password }, as: :json, headers: { "REMOTE_ADDR" => ip }
    response.status
  end

  it "同じ接続元からの失敗が続くと、その接続元だけを止める" do
    LoginThrottle::PER_SOURCE.times { expect(login("me@family.test", "wrong")).to eq(401) }

    expect(login("me@family.test", "pw-1234")).to eq(429)
    expect(response.headers["Retry-After"].to_i).to be_between(1, LoginThrottle::WINDOW)
    expect(response.parsed_body.dig("error", "code")).to eq("rate_limited")
    # メールアドレスの大文字小文字を変えても同じアカウントとして扱う
    expect(login("ME@family.test", "pw-1234")).to eq(429)
    # ほかの接続元と、ほかのアカウントは止めない
    expect(login("me@family.test", "pw-1234", ip: "203.0.113.2")).to eq(200)
    expect(login("you@family.test", "pw-5678")).to eq(200)
  end

  it "接続元を変えても、アカウントの合計が上限に届くと止める" do
    LoginThrottle::PER_ACCOUNT.times { |n| expect(login("me@family.test", "wrong", ip: "198.51.100.#{n}")).to eq(401) }

    expect(login("me@family.test", "pw-1234", ip: "203.0.113.9")).to eq(429)
    expect(login("you@family.test", "pw-5678", ip: "203.0.113.9")).to eq(200)
  end

  it "会員がいないメールアドレスも、同じように数える" do
    LoginThrottle::PER_SOURCE.times { expect(login("nobody@family.test", "wrong")).to eq(401) }
    expect(login("nobody@family.test", "wrong")).to eq(429)
  end

  it "ログインできたら、その接続元の分は数え直す" do
    2.times do
      (LoginThrottle::PER_SOURCE - 1).times { expect(login("me@family.test", "wrong")).to eq(401) }
      expect(login("me@family.test", "pw-1234")).to eq(200)
    end
  end
end
