require "rails_helper"

RSpec.describe "Admin ideas (制作 › アイデア)", type: :request do
  let(:producer) { create(:user, :staff) }
  let(:headers) { auth_headers(producer) }
  let(:base) { "/api/v1/admin/ideas" }

  def body
    response.parsed_body
  end

  def create_idea(**params)
    post base, params: { name: "ケーブルホルダー", body: "- 幅 40mm\n- PETG" }.merge(params), headers: headers
    body
  end

  def convert(id, **params)
    post "#{base}/#{id}/convert", params: { files: [ stl_upload("holder.stl") ] }.merge(params), headers: headers
    body
  end

  it "制作権限がないと 403" do
    get base, headers: auth_headers(create(:user, role: "staff", permissions: %w[sales orders]))
    expect(response).to have_http_status(:forbidden)
    post base, params: { name: "x" }, headers: auth_headers(create(:user))
    expect(response).to have_http_status(:forbidden)
    expect(Idea.count).to eq(0)
  end

  it "メモと画像つきで登録し、一覧・更新・削除ができる" do
    idea = create_idea(images: [ png_upload("a.png"), png_upload("b.png") ])
    expect(response).to have_http_status(:created)
    expect(idea).to include("name" => "ケーブルホルダー", "status" => "idea", "status_label" => "アイデア", "model_asset" => nil,
                            "created_by" => { "id" => producer.id, "name" => producer.name })
    expect(idea["images"].size).to eq(2)

    patch "#{base}/#{idea['id']}", params: { status: "designing", body: "幅 45mm に変更" }, headers: headers, as: :json
    expect(body).to include("status" => "designing", "body" => "幅 45mm に変更", "name" => "ケーブルホルダー")

    get base, headers: headers
    expect(body.map { |i| i["id"] }).to eq([ idea["id"] ])

    delete "#{base}/#{idea['id']}", headers: headers
    expect(response).to have_http_status(:no_content)
    expect(Idea.count).to eq(0)
  end

  it "名前なし・知らないステータスは 422" do
    create_idea(name: "")
    expect(response).to have_http_status(:unprocessable_content)
    id = create_idea["id"]
    patch "#{base}/#{id}", params: { status: "unknown" }, headers: headers, as: :json
    expect(response).to have_http_status(:unprocessable_content)
  end

  describe "画像" do
    it "いまの画像を残して追加し、1枚ずつ削除できる" do
      idea = create_idea(images: [ png_upload("a.png") ])
      post "#{base}/#{idea['id']}/images", params: { files: [ png_upload("b.png"), png_upload("c.png") ] }, headers: headers
      expect(response).to have_http_status(:created)
      expect(body["images"].size).to eq(3)

      delete "#{base}/#{idea['id']}/images/#{body['images'].first['id']}", headers: headers
      expect(body["images"].size).to eq(2)
      expect(Idea.find(idea["id"]).ordered_images.map { |i| i.filename.to_s }).to eq(%w[b.png c.png])
    end

    it "画像でないファイルと上限を超える枚数は 422 で、いまの画像は変わらない" do
      id = create_idea(images: [ png_upload ])["id"]
      post "#{base}/#{id}/images", params: { files: [ stl_upload ] }, headers: headers
      expect(response).to have_http_status(:unprocessable_content)
      post "#{base}/#{id}/images", params: { files: Array.new(Idea::MAX_IMAGES) { |n| png_upload("#{n}.png") } }, headers: headers
      expect(response).to have_http_status(:unprocessable_content)
      expect(Idea.find(id).images.count).to eq(1)
    end

    it "ほかのアイデアの画像は削除できない" do
      other = create_idea(images: [ png_upload ])
      mine = create_idea
      delete "#{base}/#{mine['id']}/images/#{other['images'].first['id']}", headers: headers
      expect(response).to have_http_status(:not_found)
      expect(Idea.find(other["id"]).images.count).to eq(1)
    end
  end

  describe "3Dモデルにする" do
    it "名前とメモを引き継いだ3Dモデルを作り、アイデアをモデル化済みにする" do
      idea = convert(create_idea["id"])
      expect(response).to have_http_status(:created)
      expect(idea).to include("status" => "modeled", "status_label" => "モデル化済み")

      model = ModelAsset.find(idea.dig("model_asset", "id"))
      expect(model).to have_attributes(kind: "model", name: "ケーブルホルダー", description: "- 幅 40mm\n- PETG",
                                       for_sale: false, created_by: producer)
      expect(model.current_version).to have_attributes(number: 1, note: "初版")
    end

    it "名前と説明は変えられ、説明は空にもできる" do
      idea = convert(create_idea["id"], name: "ケーブルクリップ", description: "")
      expect(ModelAsset.find(idea.dig("model_asset", "id"))).to have_attributes(name: "ケーブルクリップ", description: "")
    end

    it "ファイルなし・使えない形式ではモデルを作らず、アイデアも変えない" do
      id = create_idea["id"]
      post "#{base}/#{id}/convert", headers: headers
      expect(response).to have_http_status(:bad_request)
      convert(id, files: [ png_upload ])
      expect(response).to have_http_status(:unprocessable_content)
      expect(ModelAsset.count).to eq(0)
      expect(Idea.find(id).status).to eq("idea")
    end

    it "2回目は 422。ステータスは「モデル化済み」から変えられず、手でも付けられない" do
      id = create_idea["id"]
      patch "#{base}/#{id}", params: { status: "modeled" }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)

      convert(id)
      convert(id)
      expect(response).to have_http_status(:unprocessable_content)
      expect(ModelAsset.count).to eq(1)

      patch "#{base}/#{id}", params: { status: "idea" }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      patch "#{base}/#{id}", params: { body: "追記" }, headers: headers, as: :json
      expect(response).to have_http_status(:ok)
    end

    it "3Dモデルを消すとアイデアは試作中に戻る / アイデアを消しても3Dモデルは残る" do
      id = create_idea["id"]
      model_id = convert(id).dig("model_asset", "id")
      delete "/api/v1/admin/model_assets/#{model_id}", headers: headers
      expect(response).to have_http_status(:no_content)
      expect(Idea.find(id)).to have_attributes(status: "prototyping", model_asset_id: nil)

      model_id = convert(id).dig("model_asset", "id")
      delete "#{base}/#{id}", headers: headers
      expect(ModelAsset.exists?(model_id)).to be(true)
    end
  end
end
