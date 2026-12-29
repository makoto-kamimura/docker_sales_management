Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  # MCP の保護されたリソースのメタデータ (RFC 9728。/api/v1 を付けずに公開する)
  get "/.well-known/oauth-protected-resource", to: "api/v1/mcp#protected_resource"
  get "/.well-known/oauth-protected-resource/api/v1/mcp", to: "api/v1/mcp#protected_resource"

  namespace :api do
    namespace :v1 do
      # 認証 (要件3)
      namespace :auth do
        post :register
        post :login
        post :refresh
      end

      # SSO (共通の認証サーバー。OpenID Connect)。OIDC_ISSUER などが未設定なら 404 (providers は sso: false)
      get "auth/providers", to: "sso#providers"
      get "auth/sso/start", to: "sso#start"
      get "auth/sso/callback", to: "sso#callback"
      post "auth/sso/exchange", to: "sso#exchange"
      get "me/identities", to: "sso#identities"
      post "me/identities/sso/intent", to: "sso#intent"
      delete "me/identities/sso", to: "sso#unlink"
      put "me/sso-only", to: "sso#sso_only"

      # MCP (AI アシスタントとの連携)。MCP_ENABLED=false なら 404
      post "mcp", to: "mcp#handle"
      match "mcp", to: "mcp#method_not_allowed", via: %i[get delete]
      get "me/mcp", to: "mcp_settings#show"
      put "me/mcp_access", to: "mcp_settings#update_access"
      get "me/mcp_tokens", to: "mcp_settings#tokens"
      post "me/mcp_tokens", to: "mcp_settings#create_token"
      delete "me/mcp_tokens/:id", to: "mcp_settings#revoke_token"

      # マイページ (要件3)
      resource :me, only: %i[show update], controller: "me" do
        resources :addresses, except: %i[new edit]
      end

      # 商品検索 (要件5)
      resources :products, only: %i[index show] do
        collection { get :search }
      end
      resources :categories, only: %i[index]
      resource :storefront, only: :show # いま店頭で扱っているもの (販売中のカテゴリ・オーダーメイド・定期便)

      # カート / 注文 (要件1)
      resource :cart, only: %i[show] do
        resources :items, only: %i[create update destroy], controller: "cart_items"
      end
      resources :orders, only: %i[index show create] do
        member { post :checkout_session } # カード決済の画面 (Stripe Checkout) の URL
        resources :tips, only: %i[create destroy] do # 投げ銭 (0円の商品を含む注文)
          member { post :checkout_session }
        end
      end

      # カード決済 (Stripe)。設定の有無と、Stripe からの通知 (署名で検証。ログイン不要)
      get "payment_settings", to: "payment_settings#show"

      # 特定商取引法に基づく表記 (ログイン不要)
      get "legal_notice", to: "legal_notices#show"
      post "webhooks/stripe", to: "stripe_webhooks#create"

      # 購入済み3Dモデルデータのダウンロード (:id = product_id)
      resources :downloads, only: %i[index show] do
        member { get :assembly } # 組み立て説明書 PDF の期限付きURL
      end
      get "assembly_pdfs/:token", to: "assembly_pdfs#show", as: :assembly_pdf # 期限付きリンク (ログイン不要)

      # サブスク (要件6)
      resources :subscription_plans, only: %i[index show]
      resources :subscriptions, except: %i[new edit] do
        member { post :skip }
        collection { post :portal_session } # 支払いカードの変更 (Stripe Customer Portal)
      end

      # 問い合わせ / オーダーメイド制作依頼
      resources :service_requests, only: %i[index show create] do
        member { post :order } # オーダーメイドの見積もりを承諾して注文する
      end

      # AIコンシェルジュ (要件4)
      namespace :ai_concierge do
        resource :settings, only: :show # 使えるか (Claude の API キーの有無)
        resources :conversations, only: %i[create show] do
          resources :messages, only: %i[create]
          resources :custom_orders, only: %i[create] # 提示した下書きでオーダーメイドを依頼する (「はい、オーダーする」)
        end
      end

      # 管理。コントローラごとに 販売 / 制作 / 注文 の権限が必要 (管理者はすべて)
      namespace :admin do
        # --- 注文 (注文権限)
        resources :orders, only: %i[index show update]            # 注文管理 (ステータス・発送)
        resources :tips, only: %i[index update]                   # 投げ銭 (入金確認・取り消し)

        # --- 販売 (販売権限)
        resources :products, except: %i[new edit] do
          member do
            post :image, action: :upload_image
            post :model_file, action: :upload_model_file # 3Dモデルデータ (デジタル商品の配布ファイル)
          end
          resource :materials, only: %i[show update], controller: "product_materials" # レシピ (使用材料・制作権限)
        end
        resources :inventories, only: %i[update], param: :product_id
        resources :categories, only: %i[index create update destroy] do # カテゴリの設定 (追加・変更・販売の切り替え・削除)
          patch :move, on: :member                                 # 並べ替え (direction: up / down)
        end
        namespace :dashboard do                                    # 売上・分析
          get :sales
        end

        # --- 制作 (制作権限)
        resources :production, only: %i[index update], controller: "production" # 制作ボード (Kanban)
        resources :staff, only: %i[index], controller: "staff"                  # 製作担当の候補 (制作・注文権限)
        resources :materials, only: %i[index create update destroy] do         # 材料管理
          member { post :adjust }
        end
        resources :ideas, except: %i[new edit] do                              # アイデア (メモ・画像。ファイルができたら3Dモデルにする)
          member { post :convert }
          resources :images, only: %i[create destroy], controller: "idea_images"
        end
        resources :model_assets, except: %i[new edit] do                        # 3Dモデル (ファイル・プレビュー画像・販売フラグ・組み立て方法)
          member do
            post :preview
            get :assembly_pdf
            post :assembly_import # Markdown ファイルから部品・工具と手順を取り込む
          end
          resources :versions, only: %i[create update], controller: "model_versions" do # 版管理 (update: ファイルのカテゴリ)
            member do
              post :restore
              get :file   # 版の中の1ファイル (file_id)
              get :bundle # まとめてダウンロード (複数なら ZIP)
            end
          end
          resources :assembly_steps, only: %i[create update destroy]
          resources :photos, only: %i[create update destroy], controller: "model_photos" # 実モデル画像・実利用画像
        end

        # --- 顧客 (注文権限)
        resources :customers, only: %i[index show update]
        resources :service_requests, only: %i[index show update] do # 問い合わせ・オーダーメイド依頼
          member { put :quote } # オーダーメイドの見積もりの提示
        end

        # --- 権限設定・ショップ情報 (管理者のみ)
        resources :users, only: %i[index update]
        resource :shop_setting, only: %i[show update] # 特定商取引法に基づく表記の販売者の情報・店舗の方針
      end
    end
  end
end
