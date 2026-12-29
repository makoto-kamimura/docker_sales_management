module Api
  module V1
    # 顧客からの 問い合わせ (inquiry) と オーダーメイド制作依頼 (custom) の受付。
    class ServiceRequestsController < BaseController
      include ServiceRequestJson

      before_action :authenticate!

      def index
        scope = current_user.service_requests.by_kind(params[:kind]).recent
        render json: scope.includes(:product, :converted_orders).map { |r| service_request_json(r) }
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

      # オーダーメイドの見積もりを承諾して注文する。
      # body: address_id / payment_kind (card / transfer。既定) / total_cents (画面で確認した合計。見積もりが変わっていたら断る)
      def order
        req = current_user.service_requests.find(params[:id])
        address = params[:address_id].present? ? current_user.addresses.find(params[:address_id]) : nil
        payment_kind = params[:payment_kind] == "card" ? "card" : "transfer"
        StripeService.ensure_enabled! if payment_kind == "card"

        order = CustomOrderCreator.new(req, address: address, payment_kind: payment_kind, total_cents: params.require(:total_cents)).call
        render json: { id: order.id, status: order.status, status_label: order.status_label, total_cents: order.total_cents,
                       card_payable: order.card_payable? && StripeService.enabled? }, status: :created
      rescue CustomOrderCreator::Error => e
        render_error(code: e.code, message: e.message, status: :unprocessable_content)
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
