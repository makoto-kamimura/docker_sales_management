# 3Dプリントで作りたいもののアイデア (制作権限で管理)。データを作る前のメモとラフ・参考の画像を貯め、
# ファイルができたら3Dモデル (ModelAsset) にする
class Idea < ApplicationRecord
  STATUSES = {
    "idea" => "アイデア", "designing" => "設計中", "prototyping" => "試作中", "modeled" => "モデル化済み", "dropped" => "見送り"
  }.freeze
  MODELED = "modeled"
  IMAGE_CONTENT_TYPES = ModelPhoto::CONTENT_TYPES
  IMAGE_MAX_BYTES = ModelPhoto::MAX_BYTES
  MAX_IMAGES = 10

  belongs_to :model_asset, optional: true, inverse_of: :idea
  belongs_to :created_by, class_name: "User", optional: true
  has_many_attached :images

  validates :name, presence: true
  validates :status, inclusion: { in: STATUSES.keys }
  validates :model_asset_id, uniqueness: true, allow_nil: true
  validate :modeled_only_with_model
  validate :images_must_be_photos, if: -> { attachment_changes.key?("images") }

  def status_label
    STATUSES.fetch(status, status)
  end

  # 登録した順
  def ordered_images
    images.attachments.sort_by(&:id)
  end

  def add_images!(files)
    with_lock { update!(images: ordered_images.map(&:blob) + files) }
  end

  # ファイルを初版にした3Dモデルを作り、このアイデアにつなぐ。2回押しても3Dモデルは1つだけ
  def convert_to_model!(name:, description:, entries:, created_by:)
    with_lock do
      if model_asset_id
        errors.add(:base, "このアイデアはすでに3Dモデルにしています")
        raise ActiveRecord::RecordInvalid, self
      end

      model = ModelAsset.create_with_first_version!({ name: name, description: description }, entries: entries, created_by: created_by)
      update!(model_asset: model, status: MODELED)
    end
  end

  private

  # 「モデル化済み」は3Dモデルにしたときだけ付き、つながっている間は変えられない
  def modeled_only_with_model
    if status == MODELED && model_asset.nil?
      errors.add(:base, "「モデル化済み」にするには「3Dモデルにする」からファイルを登録してください")
    elsif status != MODELED && model_asset
      errors.add(:base, "3Dモデルにしたアイデアのステータスは変えられません")
    end
  end

  def images_must_be_photos
    errors.add(:base, "画像は #{MAX_IMAGES} 枚までです") if images.size > MAX_IMAGES
    blobs = images.map(&:blob)
    errors.add(:base, "画像は JPEG / PNG / WebP にしてください") if blobs.any? { |b| IMAGE_CONTENT_TYPES.exclude?(b.content_type) }
    errors.add(:base, "画像は1枚 #{IMAGE_MAX_BYTES / 1.megabyte}MB 以下にしてください") if blobs.any? { |b| b.byte_size > IMAGE_MAX_BYTES }
  end
end
