/**
 * In-memory fixed-window rate limiting.
 * The deployment target is a single Next.js container behind Nginx, so a
 * process-local limiter is sufficient. If the web tier is ever scaled beyond
 * one replica this must move to a shared store (documented in SECURITY.md).
 */

type Bucket = {
  count: number;
  windowStart: number;
  blockedUntil: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private lastSweep = 0;

  constructor(
    private readonly options: {
      max: number;
      windowMs: number;
      blockMs?: number;
    },
    private readonly now: () => number = Date.now,
  ) {}

  private sweep(now: number) {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets) {
      if (bucket.blockedUntil < now && bucket.windowStart + this.options.windowMs < now) {
        this.buckets.delete(key);
      }
    }
  }

  /** Check without consuming an attempt. */
  check(key: string): RateLimitResult {
    const now = this.now();
    this.sweep(now);
    const bucket = this.buckets.get(key);
    if (!bucket)
      return { allowed: true, remaining: this.options.max, retryAfterSeconds: 0 };

    if (bucket.blockedUntil > now) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000)),
      };
    }

    if (now - bucket.windowStart >= this.options.windowMs) {
      this.buckets.delete(key);
      return { allowed: true, remaining: this.options.max, retryAfterSeconds: 0 };
    }

    return {
      allowed: bucket.count < this.options.max,
      remaining: Math.max(0, this.options.max - bucket.count),
      retryAfterSeconds:
        bucket.count >= this.options.max
          ? Math.max(
              1,
              Math.ceil((bucket.windowStart + this.options.windowMs - now) / 1000),
            )
          : 0,
    };
  }

  /** Record one attempt. Returns the resulting state. */
  hit(key: string): RateLimitResult {
    const now = this.now();
    this.sweep(now);
    let bucket = this.buckets.get(key);

    if (!bucket || now - bucket.windowStart >= this.options.windowMs) {
      bucket = { count: 0, windowStart: now, blockedUntil: 0 };
      this.buckets.set(key, bucket);
    }

    bucket.count += 1;

    // `max` is the number of allowed attempts in a window; the next one blocks.
    if (bucket.count > this.options.max) {
      const blockMs = this.options.blockMs ?? this.options.windowMs;
      bucket.blockedUntil = Math.max(bucket.blockedUntil, now + blockMs);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(blockMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: this.options.max - bucket.count,
      retryAfterSeconds: 0,
    };
  }

  /** Extends the block window without consuming another attempt. */
  block(key: string, blockMs = this.options.blockMs ?? this.options.windowMs) {
    const now = this.now();
    this.sweep(now);
    const bucket = this.buckets.get(key) ?? {
      count: 0,
      windowStart: now,
      blockedUntil: 0,
    };
    bucket.blockedUntil = Math.max(bucket.blockedUntil, now + blockMs);
    this.buckets.set(key, bucket);
  }

  reset(key: string) {
    this.buckets.delete(key);
  }

  clear() {
    this.buckets.clear();
  }
}

const globalForLimits = globalThis as unknown as {
  __gulLimiters?: {
    loginByPhone: RateLimiter;
    loginByIp: RateLimiter;
    orderByTenantIp: RateLimiter;
    telegramLinkByUser: RateLimiter;
    telegramLoginByChat: RateLimiter;
    publicApiByIp: RateLimiter;
  };
};

function buildLimiters() {
  // Values are read lazily so tests can override env before first use.
  const loginMax = Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 3);
  const loginWindow = Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MINUTES ?? 60) * 60_000;
  const orderMax = Number(process.env.ORDER_RATE_LIMIT_MAX ?? 60);
  const orderWindow = Number(process.env.ORDER_RATE_LIMIT_WINDOW_MINUTES ?? 1) * 60_000;

  return {
    loginByPhone: new RateLimiter({
      max: loginMax,
      windowMs: loginWindow,
      blockMs: loginWindow,
    }),
    loginByIp: new RateLimiter({ max: 30, windowMs: loginWindow, blockMs: loginWindow }),
    telegramLoginByChat: new RateLimiter({
      max: loginMax,
      windowMs: loginWindow,
      blockMs: loginWindow,
    }),
    orderByTenantIp: new RateLimiter({ max: orderMax, windowMs: orderWindow }),
    telegramLinkByUser: new RateLimiter({ max: 5, windowMs: 60 * 60_000 }),
    publicApiByIp: new RateLimiter({ max: 120, windowMs: 60_000 }),
  };
}

export const limiters = globalForLimits.__gulLimiters ?? buildLimiters();
if (process.env.NODE_ENV !== "production") globalForLimits.__gulLimiters = limiters;
