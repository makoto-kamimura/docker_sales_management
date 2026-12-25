module Mcp
  # 回数の制限 (固定の時間窓)。API のプロセスのメモリで数える (Puma は 1 プロセスで動かす前提。README の D29)
  module RateLimiter
    LOCK = Mutex.new
    BUCKETS = {} # rubocop:disable Style/MutableConstant

    module_function

    def reset! = LOCK.synchronize { BUCKETS.clear }

    def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)

    # 上限に達していれば、あと何秒待つか。達していなければ nil (数えない)
    def exceeded(key, limit, window)
      LOCK.synchronize do
        started, count = BUCKETS[key]
        return nil if started.nil? || now - started >= window || count < limit

        (window - (now - started)).ceil.clamp(1, window)
      end
    end

    def hit(key, window)
      LOCK.synchronize do
        sweep if BUCKETS.size > 10_000
        started, count = BUCKETS[key]
        BUCKETS[key] = started.nil? || now - started >= window ? [ now, 1 ] : [ started, count + 1 ]
      end
    end

    # 数えた回数を消す
    def clear(key) = LOCK.synchronize { BUCKETS.delete(key) }

    # rules: [[key, limit, window], ...]。どれかが上限なら数えずに待ち秒を返し、どれも空いていればすべて数えて nil
    def check_and_hit(rules)
      LOCK.synchronize do
        waits = rules.filter_map do |key, limit, window|
          started, count = BUCKETS[key]
          next if started.nil? || now - started >= window || count < limit

          (window - (now - started)).ceil.clamp(1, window)
        end
        return waits.max if waits.any?

        rules.each do |key, _limit, window|
          started, count = BUCKETS[key]
          BUCKETS[key] = started.nil? || now - started >= window ? [ now, 1 ] : [ started, count + 1 ]
        end
        nil
      end
    end

    def sweep
      t = now
      BUCKETS.delete_if { |_k, (started, _)| t - started > 86_400 }
    end
  end
end
