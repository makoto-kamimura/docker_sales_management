# 3Dプリントで作りたいもののアイデア (制作 › アイデア。README の 11.4 節)
class CreateIdeas < ActiveRecord::Migration[8.1]
  def change
    create_table :ideas do |t|
      t.string :name, null: false
      t.text :body, null: false, default: ""
      t.string :status, null: false, default: "idea"
      # 「3Dモデルにする」で作った3Dモデル (1つのアイデアから1つ)
      t.references :model_asset, foreign_key: { on_delete: :nullify }, index: { unique: true }
      t.references :created_by, foreign_key: { to_table: :users }
      t.timestamps
    end
  end
end
