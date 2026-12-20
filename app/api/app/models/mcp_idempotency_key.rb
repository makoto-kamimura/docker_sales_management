# 書くツールのべき等のキー (同じ利用者・ツール・request_id の 2 回目は 1 回目の結果を返す)。24 時間で消す
class McpIdempotencyKey < ApplicationRecord
  self.primary_key = %i[user_id tool request_id]
  RETENTION = 24.hours
end
