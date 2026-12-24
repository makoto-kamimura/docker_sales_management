# パスワードでのログインの失敗の回数の制限 (README の第19章)。
# 失敗だけを数える。会員がいないメールアドレスも、いるときと同じように数えて同じ応答を返す
class LoginThrottle
  WINDOW = 15 * 60
  # 同じ接続元から同じアカウントへの失敗。こちらを先に止め、1 か所の打ち間違いでほかの場所のログインを止めない
  PER_SOURCE = 10
  # 接続元を問わない、同じアカウントへの失敗の合計
  PER_ACCOUNT = 30

  # メールアドレスの書き方の違いで別々に数えないよう、会員がいれば ID で数える
  def initialize(user:, email:, ip:)
    account = user ? "user:#{user.id}" : "email:#{Digest::SHA256.hexdigest(email.to_s.strip.downcase)}"
    @account_key = "login:#{account}"
    @source_key = "login:#{account}:#{ip}"
  end

  # 止めているなら、あと何秒待つか。止めていなければ nil
  def retry_after
    [ Mcp::RateLimiter.exceeded(@source_key, PER_SOURCE, WINDOW),
      Mcp::RateLimiter.exceeded(@account_key, PER_ACCOUNT, WINDOW) ].compact.max
  end

  def fail!
    Mcp::RateLimiter.hit(@source_key, WINDOW)
    Mcp::RateLimiter.hit(@account_key, WINDOW)
  end

  # ログインできたら、その接続元の分だけ数え直す
  def succeed! = Mcp::RateLimiter.clear(@source_key)
end
