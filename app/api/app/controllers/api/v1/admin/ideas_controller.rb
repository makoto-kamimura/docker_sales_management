module Api
  module V1
    module Admin
      # 3Dプリントで作りたいもののアイデア: メモ・画像・ステータスの管理と、3Dモデルにする操作。画像は IdeaImagesController
      class IdeasController < BaseController
        requires_permission :production
        include ModelAssetJson # アップロードされたファイルの受け取り (uploaded_entries / uploaded_list)
        include IdeaJson

        before_action :set_idea, only: %i[show update destroy convert]

        def index
          render json: Idea.includes(*IDEA_PRELOAD).order(updated_at: :desc, id: :desc).map { |i| idea_json(i) }
        end

        def show
          render json: idea_json(@idea)
        end

        # multipart: name, body (Markdown), images[] (複数可)
        def create
          idea = Idea.create!(params.permit(:name, :body).merge(images: uploaded_list(:images), created_by: current_user))
          render json: idea_json(find_idea(idea.id)), status: :created
        end

        # name / body / status
        def update
          @idea.update!(params.permit(:name, :body, :status))
          render json: idea_json(@idea)
        end

        # 3Dモデルにしたアイデアを消しても、3Dモデルは残る
        def destroy
          @idea.destroy!
          head :no_content
        end

        # 3Dモデルにする。multipart: name / description (省略時はアイデアの名前・メモ)、
        # 初版のファイル: all_in_one_files[] / parts_files[] / files[] (3Dモデルの登録と同じ)
        def convert
          @idea.convert_to_model!(
            name: params[:name].presence || @idea.name, description: params.fetch(:description, @idea.body),
            entries: uploaded_entries, created_by: current_user
          )
          render json: idea_json(find_idea(@idea.id)), status: :created
        end

        private

        def set_idea
          @idea = find_idea(params[:id])
        end
      end
    end
  end
end
