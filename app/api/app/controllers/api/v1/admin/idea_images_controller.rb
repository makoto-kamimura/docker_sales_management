module Api
  module V1
    module Admin
      # アイデアの画像 (ラフ・参考の写真): 追加・削除
      class IdeaImagesController < BaseController
        requires_permission :production
        include ModelAssetJson # アップロードされたファイルの受け取り (uploaded_files)
        include IdeaJson

        before_action :set_idea

        # multipart: files[] (複数可)
        def create
          @idea.add_images!(uploaded_files)
          render json: idea_json(find_idea(@idea.id)), status: :created
        end

        def destroy
          @idea.images.attachments.find(params[:id]).purge
          render json: idea_json(find_idea(@idea.id))
        end

        private

        def set_idea
          @idea = Idea.find(params[:idea_id])
        end
      end
    end
  end
end
