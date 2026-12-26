module Api
  module V1
    # 顧客からの 問い合わせ (inquiry) と オーダーメイド制作依頼 (custom) の受付。
    class ServiceRequestsController < BaseController
      include ServiceRequestJson

      before_action :authenticate!

      def index
        scope = current_user.service_requests.by_kind(params[:kind]).recent
        render json: scope.includes(:product).map { |r| service_request_json(r) }
      end

      def show
        render json: service_request_json(current_user.service_requests.find(params[:id]))
      end

      def create
        if params[:kind] == "custom" && !Storefront.custom_orders?
          return render_error(code: "custom_orders_paused", message: "現在、オーダーメイドの受付を休止しています", status: :unprocessable_content)
        end

        req = current_user.service_requests.create!(create_params)
        render json: service_request_json(req), status: :created
      end

      private

      def create_params
        permitted = params.permit(:kind, :subject, :product_id, :order_id, :preferred_at, :budget_cents, :body, :contact_phone)
        # status はクライアントから受け取らず常に pending から開始する
        permitted.to_h.symbolize_keys.merge(status: "pending")
      end
    end
  end
end
