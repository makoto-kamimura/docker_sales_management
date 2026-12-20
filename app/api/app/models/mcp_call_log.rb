# AI からの操作の記録 (tools/call 1 回で 1 行)。引数と結果の本文は持たない。90 日で消す
class McpCallLog < ApplicationRecord
  RETENTION = 90.days

  belongs_to :user
end
