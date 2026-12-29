# オーダーメイド依頼の見積もりと、見積もりの承諾で作る注文 (README の 13 章)
class AddQuotesToServiceRequests < ActiveRecord::Migration[8.1]
  def change
    change_table :service_requests, bulk: true do |t|
      t.integer :quote_unit_price_cents # 1個あたり・税抜
      t.integer :quote_quantity
      t.date :quote_due_on # 発送予定日
      t.datetime :quoted_at
    end

    # 1つの依頼から作る有効な注文は1つだけ (キャンセルした注文は数えない。見積もり直して注文し直せる)
    add_reference :orders, :service_request, foreign_key: true,
                                             index: { unique: true, where: "status <> 'cancelled'" }
  end
end
