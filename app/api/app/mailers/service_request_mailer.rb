class ServiceRequestMailer < ApplicationMailer
  # オーダーメイドの見積もりを提示した (提示し直したときも同じ)。
  # 店舗の回答や依頼の本文は長く、個人的な内容も入りうるので載せず、画面で見てもらう
  def quoted(req)
    @name = req.user.name.squish.truncate(50)
    @title = req.subject.squish.truncate(80).presence || "オーダーメイド制作"
    @total = req.quote_totals[:total_cents]
    @due_on = req.quote_due_on
    @url = "#{StripeService.app_base_url}/requests/#{req.id}/order"
    mail to: req.user.email, subject: "【CraftFlow】お見積もりのご案内（依頼 ##{req.id}）"
  end
end
