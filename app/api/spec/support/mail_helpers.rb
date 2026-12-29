# メールの設定がある状態にする (ブロックの間だけ)。送ったメールは ActionMailer::Base.deliveries にたまる
module MailHelpers
  def with_mail_env(&block)
    keys = { "SMTP_HOST" => "smtp.example.test", "MAIL_FROM" => "CraftFlow <shop@example.test>", "APP_BASE_URL" => "https://shop.example.test" }
    saved = keys.keys.index_with { |k| ENV[k] }
    keys.each { |k, v| ENV[k] = v }
    block.call
  ensure
    saved.each { |k, v| v.nil? ? ENV.delete(k) : ENV[k] = v }
  end
end

RSpec.configure { |config| config.include MailHelpers, type: :request }
