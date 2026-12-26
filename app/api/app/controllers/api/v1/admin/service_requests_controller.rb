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
          render json: scope.includes(:user, :product).offset((page - 1) * per).limit(per).map { |r| serialize(r) }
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

        private

        # 店舗側では、だれの依頼かも返す
        def serialize(r)
          service_request_json(r).merge(user: { id: r.user_id, email: r.user.email, name: r.user.name })
        end
      end
    end
  end
end
