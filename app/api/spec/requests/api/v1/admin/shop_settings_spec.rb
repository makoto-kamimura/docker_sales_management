require "rails_helper"

RSpec.describe "Admin shop setting (ショップ情報)", type: :request do
  let(:admin) { create(:user, :admin) }

  it "管理者だけが見て変えられ、必要な項目がそろうと complete になる" do
    get "/api/v1/admin/shop_setting", headers: auth_headers(admin)
    expect(response.parsed_body).to include("complete" => false)
    expect(response.parsed_body["returns_policy"]).to be_present

    patch "/api/v1/admin/shop_setting", headers: auth_headers(admin), as: :json,
                                        params: { seller_name: "つくる人の店", representative_name: "山田", email: "shop@example.com",
                                                  disclose_on_request: true }
    expect(response.parsed_body).to include("complete" => true, "seller_name" => "つくる人の店")

    patch "/api/v1/admin/shop_setting", params: { email: "不正" }, headers: auth_headers(admin), as: :json
    expect(response).to have_http_status(:unprocessable_content)

    staff = create(:user, role: "staff", permissions: %w[sales production orders])
    get "/api/v1/admin/shop_setting", headers: auth_headers(staff)
    expect(response).to have_http_status(:forbidden)
  end
end
