# お客様へのメール。送信の設定 (SMTP) は config/application.rb と環境変数で行う
class ApplicationMailer < ActionMailer::Base
  # 返信はショップ情報の連絡先に届ける (送信専用のアドレスから送ることがあるため)
  default from: -> { ENV["MAIL_FROM"] }, reply_to: -> { ShopSetting.first&.email.presence }

  # 設定がなければ送らない。開発環境などでは、画面で確認するだけの動きになる
  def self.enabled?
    ENV.values_at("SMTP_HOST", "MAIL_FROM").all?(&:present?)
  end
end
