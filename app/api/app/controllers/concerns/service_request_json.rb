# 問い合わせ / オーダーメイド依頼の返し方。顧客側と店舗側の API で共通。
module ServiceRequestJson
  private

  def service_request_json(r)
    {
      id: r.id, kind: r.kind, status: r.status, subject: r.subject,
      preferred_at: r.preferred_at, budget_cents: r.budget_cents,
      body: r.body, contact_phone: r.contact_phone, created_at: r.created_at,
      order_id: r.order_id, reply: r.reply, replied_at: r.replied_at,
      from_concierge: r.from_concierge?,
      via: r.via, # app / concierge / mcp (AI アシスタントから MCP で作った依頼)
      drafted: r.drafted?, # 本文は制作依頼書の Markdown
      product: r.product && { id: r.product.id, sku: r.product.sku, name: r.product.name }
    }
  end
end
