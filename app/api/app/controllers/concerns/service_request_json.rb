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
      quote: quote_json(r), # オーダーメイドの見積もり (提示していなければ null)
      acceptable: r.acceptable?, # 見積もりを承諾して注文できる
      product: r.product && { id: r.product.id, sku: r.product.sku, name: r.product.name }
    }
  end

  # 金額は注文と同じ計算 (税・送料込みの合計まで)
  def quote_json(r)
    return if r.quote_unit_price_cents.nil?

    { unit_price_cents: r.quote_unit_price_cents, quantity: r.quote_quantity, due_on: r.quote_due_on,
      quoted_at: r.quoted_at, **r.quote_totals }
  end
end
