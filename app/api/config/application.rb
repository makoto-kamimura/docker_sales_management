require_relative "boot"

require "rails"
# Pick the frameworks you want:
require "active_model/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "active_storage/engine"
require "action_controller/railtie"
require "action_mailer/railtie"
require "action_view/railtie"
# Action Mailbox・Action Text・Action Cable は使っていない。受け口を減らすため読み込まない
# require "action_mailbox/engine"
# require "action_text/engine"
# require "action_cable/engine"
# require "rails/test_unit/railtie"

# Require the gems listed in Gemfile, including any gems
# you've limited to :test, :development, or :production.
Bundler.require(*Rails.groups)

module App
  class Application < Rails::Application
    # Initialize configuration defaults for originally generated Rails version.
    config.load_defaults 8.1

    # Please, add to the `ignore` list any other `lib` subdirectories that do
    # not contain `.rb` files, or that should not be reloaded or eager loaded.
    # Common ones are `templates`, `generators`, or `middleware`, for example.
    config.autoload_lib(ignore: %w[assets tasks])

    # Configuration for the application, engines, and railties goes here.
    #
    # These settings can be overridden in specific environments using the files
    # in config/environments, which are processed later.
    #
    # config.time_zone = "Central Time (US & Canada)"
    # config.eager_load_paths << Rails.root.join("extras")

    # Only loads a smaller set of middleware suitable for API only apps.
    # Middleware like session, flash, cookies can be added back manually.
    # Skip views, helpers and assets when generating a new resource.
    config.api_only = true

    # 画像の変換 (variant) は使っていないので、image_processing gem を入れずに無効にする
    config.active_storage.variant_processor = :disabled

    # メールの送信 (任意)。SMTP_HOST と MAIL_FROM がなければ送らない (ApplicationMailer.enabled?)。
    # 画面の操作の中で送るので、つながらないときに長く待たせない
    smtp_encryption = ENV["SMTP_ENCRYPTION"].presence || "tls" # tls (STARTTLS) / ssl (SMTPS) / none
    config.action_mailer.smtp_settings = {
      address: ENV["SMTP_HOST"], port: (ENV["SMTP_PORT"].presence || 587).to_i,
      user_name: ENV["SMTP_USER"].presence, password: ENV["SMTP_PASS"].presence,
      authentication: (:plain if ENV["SMTP_USER"].present?),
      enable_starttls: smtp_encryption == "tls", tls: smtp_encryption == "ssl",
      open_timeout: 5, read_timeout: 10
    }
  end
end
