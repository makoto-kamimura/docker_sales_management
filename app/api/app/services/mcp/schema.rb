module Mcp
  # ツールの入力の JSON Schema の検査。使う範囲 (type・enum・const・required・properties・additionalProperties・
  # items・最小と最大・長さ・pattern・format の date / date-time / uuid / uri) だけを持つ。依存を増やさないため自前 (README の D29)
  module Schema
    Error = Struct.new(:path, :message) do
      def to_h = { path: path.presence || "/", message: message }
    end

    FORMAT_LABELS = {
      "date" => "YYYY-MM-DD の日付", "date-time" => "オフセット付きの ISO 8601 の日時",
      "uuid" => "UUID", "uri" => "http:// か https:// の URL"
    }.freeze

    module_function

    def validate(value, schema)
      errors = []
      check(value, schema, "", errors)
      errors
    end

    def type_matches?(value, type)
      case type
      when "null" then value.nil?
      when "boolean" then value == true || value == false
      when "object" then value.is_a?(Hash)
      when "array" then value.is_a?(Array)
      when "string" then value.is_a?(String)
      when "number" then value.is_a?(Numeric)
      when "integer" then value.is_a?(Integer) || (value.is_a?(Float) && value.finite? && value == value.floor)
      else false
      end
    end

    def check(value, schema, path, errors)
      return unless schema.is_a?(Hash)

      types = Array(schema["type"] || schema[:type]).map(&:to_s)
      if types.any? && types.none? { |t| type_matches?(value, t) }
        errors << Error.new(path, "型が違います (#{types.join(' か ')} が必要です)")
        return
      end
      return if value.nil?

      s = schema.transform_keys(&:to_s)
      if s["enum"] && !s["enum"].include?(value)
        errors << Error.new(path, "次のどれかにしてください: #{s['enum'].map(&:to_json).join(', ')}")
      end
      errors << Error.new(path, "#{s['const'].to_json} にしてください") if s.key?("const") && s["const"] != value

      case value
      when String then check_string(value, s, path, errors)
      when Numeric then check_number(value, s, path, errors)
      when Array then check_array(value, s, path, errors)
      when Hash then check_object(value, s, path, errors)
      end
    end

    def check_string(str, s, path, errors)
      len = str.length
      errors << Error.new(path, "#{s['minLength']} 文字以上にしてください") if s["minLength"] && len < s["minLength"]
      errors << Error.new(path, "#{s['maxLength']} 文字以内にしてください (今は #{len} 文字)") if s["maxLength"] && len > s["maxLength"]
      errors << Error.new(path, "形式が違います") if s["pattern"] && !Regexp.new(s["pattern"]).match?(str)
      return unless s["format"]

      ok =
        case s["format"]
        when "date" then str.match?(/\A\d{4}-\d{2}-\d{2}\z/) && (Date.iso8601(str) rescue false)
        when "date-time" then str.match?(/\A\d{4}-\d{2}-\d{2}T.+(Z|[+-]\d{2}:\d{2})\z/i) && (Time.iso8601(str) rescue false)
        when "uuid" then str.match?(/\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/)
        when "uri" then (u = URI.parse(str) rescue nil) && %w[http https].include?(u.scheme&.downcase) && u.host.present?
        else true
        end
      errors << Error.new(path, "#{FORMAT_LABELS.fetch(s['format'], s['format'])}にしてください") unless ok
    end

    def check_number(num, s, path, errors)
      errors << Error.new(path, "#{s['minimum']} 以上にしてください") if s["minimum"] && num < s["minimum"]
      errors << Error.new(path, "#{s['maximum']} 以下にしてください") if s["maximum"] && num > s["maximum"]
    end

    def check_array(items, s, path, errors)
      errors << Error.new(path, "#{s['minItems']} 個以上にしてください") if s["minItems"] && items.size < s["minItems"]
      errors << Error.new(path, "#{s['maxItems']} 個以内にしてください") if s["maxItems"] && items.size > s["maxItems"]
      errors << Error.new(path, "同じ値が重なっています") if s["uniqueItems"] && items.uniq.size != items.size
      items.each_with_index { |item, i| check(item, s["items"], "#{path}/#{i}", errors) } if s["items"]
    end

    def check_object(obj, s, path, errors)
      props = (s["properties"] || {}).transform_keys(&:to_s)
      Array(s["required"]).map(&:to_s).each do |name|
        errors << Error.new("#{path}/#{name}", "必須です") unless obj.key?(name)
      end
      obj.each do |k, v|
        if props.key?(k.to_s)
          check(v, props[k.to_s], "#{path}/#{k}", errors)
        elsif s["additionalProperties"] == false
          errors << Error.new("#{path}/#{k}", "知らない項目です")
        end
      end
    end
  end
end
