require "rails_helper"

RSpec.describe "会員登録・ログイン・マイページ・住所", type: :request do
  def body
    response.parsed_body
  end

  describe "会員登録とトークン" do
    it "登録するとログイン済みになり、ロールは指定できない。リフレッシュで新しいトークンを受け取れる" do
      post "/api/v1/auth/register", as: :json,
                                    params: { email: "New@Example.com", password: "password", name: "新しい会員", role: "admin" }
      expect(response).to have_http_status(:created)
      expect(body["user"]).to include("email" => "new@example.com", "role" => "member", "permissions" => [])
      refresh = body["refresh_token"]

      get "/api/v1/me", headers: { "Authorization" => "Bearer #{body['access_token']}" }
      expect(body["name"]).to eq("新しい会員")
      # リフレッシュトークンでは API を使えない
      get "/api/v1/me", headers: { "Authorization" => "Bearer #{refresh}" }
      expect(response).to have_http_status(:unauthorized)

      post "/api/v1/auth/refresh", params: { refresh_token: refresh }, as: :json
      expect(response).to have_http_status(:ok)
      post "/api/v1/auth/refresh", params: { refresh_token: body["access_token"] }, as: :json
      expect(response).to have_http_status(:unauthorized)
    end

    it "登録済みのメールアドレスは大文字小文字が違っても 422、足りない項目は 400" do
      create(:user, email: "taken@example.com")
      post "/api/v1/auth/register", params: { email: "TAKEN@example.com", password: "password", name: "別人" }, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      post "/api/v1/auth/register", params: { email: "x@example.com", password: "password" }, as: :json
      expect(response).to have_http_status(:bad_request)
    end
  end

  describe "マイページ" do
    let(:user) { create(:user) }
    let(:headers) { auth_headers(user) }

    it "名前とメールアドレスだけを変えられる" do
      patch "/api/v1/me", params: { name: "改名", role: "admin", permissions: %w[sales] }, headers: headers, as: :json
      expect(body).to include("name" => "改名", "role" => "member", "permissions" => [])
      patch "/api/v1/me", params: { email: "不正" }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "住所を登録・変更・削除でき、既定の住所は 1 つだけ" do
      attrs = { recipient: "山田太郎", postal_code: "100-0001", prefecture: "東京都", city: "千代田区", line1: "1-1", is_default: true }
      post "/api/v1/me/addresses", params: attrs, headers: headers, as: :json
      expect(response).to have_http_status(:created)
      first = body["id"]
      post "/api/v1/me/addresses", params: attrs.merge(label: "職場"), headers: headers, as: :json
      second = body["id"]

      get "/api/v1/me/addresses", headers: headers
      expect(body.to_h { |a| [ a["id"], a["is_default"] ] }).to eq(first => false, second => true)
      get "/api/v1/me", headers: headers
      expect(body["default_address_id"]).to eq(second)

      patch "/api/v1/me/addresses/#{first}", params: { postal_code: "1000" }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      delete "/api/v1/me/addresses/#{second}", headers: headers
      expect(response).to have_http_status(:no_content)
    end

    it "ほかの人の住所は見えず、変えられない" do
      other = create(:address)
      get "/api/v1/me/addresses/#{other.id}", headers: headers
      expect(response).to have_http_status(:not_found)
      delete "/api/v1/me/addresses/#{other.id}", headers: headers
      expect(response).to have_http_status(:not_found)
      expect(Address.exists?(other.id)).to be(true)
    end
  end
end
