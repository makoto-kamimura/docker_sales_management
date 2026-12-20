module Mcp
  # 認証サーバーが MCP クライアントに発行したアクセストークン (JWT) の確認 (README の 20.8 節)。
  # 署名の確認・鍵の読み込みは SSO (Oidc) の部品を使い、aud に MCP の URL (MCP_RESOURCE_URL) を求める
  module Oauth
    CACHE_TTL = 3600
    FORCE_REFRESH_MIN = 60 # 知らない kid のときに鍵を読み直してよい最短の間隔 (秒)
    CACHE = {} # rubocop:disable Style/MutableConstant
    LOCK = Mutex.new

    Claims = Struct.new(:sub, :client_id)

    module_function

    def reset_cache! = LOCK.synchronize { CACHE.clear }

    # 署名と中身を確かめる。受け付けないときは Oidc::Rejected (理由はログにだけ残す)
    def verify(token, issuer:, resource:)
      h = Oidc.header(token) or raise Oidc::Rejected, "header"
      kid = h["kid"]
      raise Oidc::Rejected, "kid" unless kid.is_a?(String) && kid.present?

      keys = jwks(issuer)
      keys = jwks(issuer, force: true) unless keys.key?(kid)
      verify_with_keys(token, keys, issuer: issuer, resource: resource)
    end

    def verify_with_keys(token, keys, issuer:, resource:, now: Time.now.to_i)
      h = Oidc.header(token) or raise Oidc::Rejected, "header"
      alg = h["alg"]
      raise Oidc::Rejected, "alg" unless Oidc::ALLOWED_ALGS.include?(alg)

      key = keys[h["kid"].to_s] or raise Oidc::Rejected, "unknown_kid"
      raise Oidc::Rejected, "alg_mismatch" if key.alg && key.alg != alg

      head, body, sig = token.split(".", -1)
      signature = begin
        Oidc.b64url_decode(sig)
      rescue ArgumentError
        raise Oidc::Rejected, "signature"
      end
      Oidc.verify_signature!(alg, key, "#{head}.#{body}", signature)
      claims = begin
        JSON.parse(Oidc.b64url_decode(body))
      rescue StandardError
        raise Oidc::Rejected, "claims"
      end
      raise Oidc::Rejected, "claims" unless claims.is_a?(Hash)

      exp = claims["exp"]
      raise Oidc::Rejected, "exp" unless exp.is_a?(Numeric) && exp + Oidc::LEEWAY >= now
      raise Oidc::Rejected, "nbf" if claims["nbf"].is_a?(Numeric) && claims["nbf"] - Oidc::LEEWAY > now
      # 発行元は完全に一致すること (末尾の / も含めて)
      raise Oidc::Rejected, "iss" unless claims["iss"] == issuer

      auds = claims["aud"].is_a?(Array) ? claims["aud"] : [ claims["aud"] ]
      # ほかのアプリ・SSO の ID トークンを受け付けないよう、この MCP の URL を含むものだけ
      raise Oidc::Rejected, "aud" unless resource.present? && auds.include?(resource)

      sub = claims["sub"]
      raise Oidc::Rejected, "sub" unless sub.is_a?(String) && sub.present? && sub.bytesize <= 255

      client = claims["azp"].presence || claims["client_id"].presence
      Claims.new(sub, client.is_a?(String) ? client[0, 200] : nil)
    end

    def now_f = Time.now.to_f

    # 認証サーバーの設定の公開から jwks_uri を読む (発行元と同じオリジンのものだけ)
    def jwks_uri(issuer)
      hit = LOCK.synchronize { CACHE[[ :meta, issuer ]] }
      return hit[1] if hit && now_f - hit[0] < CACHE_TTL

      meta = Oidc.http_get_json("#{issuer.chomp('/')}/.well-known/openid-configuration")
      uri = meta["jwks_uri"]
      raise "discovery document has no jwks_uri" unless uri.is_a?(String) && uri.present?
      raise "discovery issuer does not match MCP_OAUTH_ISSUER" unless Oidc.same_issuer?(meta["issuer"], issuer)
      raise "jwks_uri is not on the issuer's origin" unless Oidc.origin(uri) == Oidc.origin(issuer)

      LOCK.synchronize { CACHE[[ :meta, issuer ]] = [ now_f, uri ] }
      uri
    end

    def jwks(issuer, force: false)
      hit = LOCK.synchronize { CACHE[[ :jwks, issuer ]] }
      if hit
        age = now_f - hit[0]
        return Oidc.parse_jwks(hit[1]) if (!force && age < CACHE_TTL) || (force && age < FORCE_REFRESH_MIN)
      end
      raw = Oidc.http_get_json(jwks_uri(issuer))
      LOCK.synchronize { CACHE[[ :jwks, issuer ]] = [ now_f, raw ] }
      Oidc.parse_jwks(raw)
    end
  end
end
