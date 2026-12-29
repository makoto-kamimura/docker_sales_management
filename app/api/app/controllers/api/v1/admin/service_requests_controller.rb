module Api
  module V1
    module Admin
      # 店舗側: 問い合わせ / オーダーメイド依頼の受付管理 (回答・ステータス変更)
      class ServiceRequestsController < BaseController
        include ServiceRequestJson

        requires_permission :orders
        def index
          page, per = pagination_params
          scope = ServiceRequest.by_kind(params[:kind]).recent
          scope = scope.where(status: params[:status]) if params[:status].present?
          scope = scope.where(user_id: params[:user_id]) if params[:user_id].present?
          set_pagination_headers(scope, page: page, per: per)
          render json: scope.includes(:user, :product, :converted_orders).offset((page - 1) * per).limit(per).map { |r| serialize(r) }
        end

        def show
          render json: serialize(ServiceRequest.find(params[:id]))
        end

        # body: status / reply (どちらか、または両方)
        def update
          req = ServiceRequest.find(params[:id])
          ServiceRequest.transaction do
            req.reply!(params[:reply].to_s) if params.key?(:reply)
            req.transition_to!(params[:status]) if params[:status].present?
          end
          render json: serialize(req)
        rescue ArgumentError => e
          render_error(code: "bad_status", message: e.message, status: :unprocessable_content)
        end

        # オーダーメイドの見積もりを提示し、お客様にメールで知らせる (提示し直しも同じ)。お客様が承諾すると注文になる
        # body: unit_price_cents (1個あたり・税抜) / quantity / due_on? (発送予定日) / reply? (回答)
        def quote
          req = ServiceRequest.find(params[:id])
          req.quote!(unit_price_cents: params.require(:unit_price_cents), quantity: params.require(:quantity),
                     due_on: params[:due_on], reply: params[:reply].to_s)
          notify_quote(req)
          render json: serialize(req)
        rescue ServiceRequest::QuoteError => e
          render_error(code: "quote_failed", message: e.message, status: :unprocessable_content)
        end

        private

        # 送れなくても見積もりの提示は取り消さない。送れたかどうかは quote_notified_at で画面に出し、店舗が別の方法で知らせられるようにする
        def notify_quote(req)
          return unless ApplicationMailer.enabled?

          ServiceRequestMailer.quoted(req).deliver_now
          req.update!(quote_notified_at: Time.current)
        rescue StandardError => e
          logger.error("見積もりのメールを送れませんでした (依頼 ##{req.id}): #{e.class}: #{e.message.truncate(200)}")
        end

        # 店舗側では、だれの依頼かと、見積もりを提示できるか・メールで知らせた日時も返す
        def serialize(r)
          service_request_json(r).merge(user: { id: r.user_id, email: r.user.email, name: r.user.name },
                                        quotable: r.quotable?, quote_notified_at: r.quote_notified_at)
        end
      end
    end
  end
end
