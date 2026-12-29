# 見積もりをお客様にメールで知らせた日時。提示し直すたびに付け直し、送れなかったときは空のまま
class AddQuoteNotifiedAtToServiceRequests < ActiveRecord::Migration[8.1]
  def change
    add_column :service_requests, :quote_notified_at, :datetime
  end
end
