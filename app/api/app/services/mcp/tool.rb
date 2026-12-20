module Mcp
  # ツール 1 つ。名前・説明・入力と出力のスキーマ・読むか書くか・必要なスタッフの権限を持ち、call で結果 (Hash) を返す。
  # 業務上のエラーは Mcp::ToolError を上げる
  class Tool
    def name = raise(NotImplementedError)
    def title = raise(NotImplementedError)
    def description = raise(NotImplementedError)
    def properties = {}
    def required = []
    def output_schema = raise(NotImplementedError)
    def write? = false
    def idempotent? = false
    # 必要なスタッフの権限 (nil = 会員のツール / "orders" / "production" / "sales")
    def permission = nil

    def call(_principal, _args) = raise(NotImplementedError)

    # この利用者の tools/list に出すか。スタッフのツールは、権限があり、設定で「スタッフの権限のツールも使う」を選んだときだけ
    def available?(principal)
      return false if write? && !principal.can_write?
      return true if permission.nil?

      principal.user.mcp_staff_tools && principal.user.can?(permission)
    end

    def input_schema
      props = properties.dup
      if write?
        props[:request_id] = { type: "string", format: "uuid",
                               description: "同じ操作を送り直すときに同じ値を付けると、2 回目以降は 1 回目の結果を返す（24 時間）" }
      end
      schema = { type: "object", properties: props, additionalProperties: false }
      schema[:required] = required.map(&:to_s) if required.any?
      schema
    end

    def definition
      annotations = { title: title, readOnlyHint: !write?, openWorldHint: false }
      if write?
        annotations[:destructiveHint] = false
        annotations[:idempotentHint] = idempotent?
      end
      { name: name, title: title, description: description, inputSchema: input_schema,
        outputSchema: output_schema, annotations: annotations }
    end

    private

    # 利用者に確かめてもらう操作で、confirmed_by_user が true でなければ止める
    def require_confirmation!(args, what)
      return if args["confirmed_by_user"] == true

      raise ToolError.new("confirmation_required",
                          "利用者に#{what}を確かめてから、confirmed_by_user を true にして呼び直してください")
    end
  end
end
