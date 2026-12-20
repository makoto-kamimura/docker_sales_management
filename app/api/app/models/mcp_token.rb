# AI 連携トークン (README の 15.1 節)。平文は発行したときに 1 回だけ返し、DB には SHA-256 だけを持つ
class McpToken < ApplicationRecord
  PREFIX = "cf_mcp_".freeze
  PERMISSIONS = %w[read read_write].freeze
  EXPIRY_DAYS = [ 30, 90, 365 ].freeze
  MAX_PER_USER = 10

  belongs_to :user

  validates :name, presence: true, length: { maximum: 50 }
  validates :permission, inclusion: { in: PERMISSIONS }

  scope :active, -> { where(revoked_at: nil) }

  def self.digest(plain) = OpenSSL::Digest::SHA256.hexdigest(plain.to_s)

  # `cf_mcp_` + 32 バイトの乱数の base64url (43 文字)
  def self.generate_plain = "#{PREFIX}#{Base64.urlsafe_encode64(SecureRandom.random_bytes(32), padding: false)}"

  def expired? = expires_at <= Time.current

  def usable? = revoked_at.nil? && !expired?

  def api_attributes
    { id: id, name: name, permission: permission, created_at: created_at, last_used_at: last_used_at,
      expires_at: expires_at, expired: expired? }
  end
end
