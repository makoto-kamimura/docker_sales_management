module Api
  module V1
    module Admin
      # アイデア (Idea) の JSON。アイデア本体と画像のコントローラで共通に使う
      module IdeaJson
        IDEA_PRELOAD = [ :created_by, :model_asset, { images_attachments: :blob } ].freeze

        private

        def find_idea(id)
          Idea.includes(*IDEA_PRELOAD).find(id)
        end

        def idea_json(idea)
          {
            id: idea.id, name: idea.name, body: idea.body, status: idea.status, status_label: idea.status_label,
            images: idea.ordered_images.map { |i| { id: i.id, url: rails_blob_path(i, only_path: true) } },
            model_asset: idea.model_asset && { id: idea.model_asset.id, name: idea.model_asset.name },
            created_by: idea.created_by && { id: idea.created_by.id, name: idea.created_by.name },
            created_at: idea.created_at, updated_at: idea.updated_at
          }
        end
      end
    end
  end
end
