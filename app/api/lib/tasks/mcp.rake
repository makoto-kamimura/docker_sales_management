namespace :mcp do
  desc "MCP の呼び出しの記録 (90 日) とべき等のキー (24 時間) を消す。毎日動かす"
  task prune: :environment do
    logs, keys = Mcp::Server.prune
    puts "mcp prune: #{logs} call logs, #{keys} idempotency keys"
  end
end
