export class DeliveryRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAtMs: number }>();

  constructor(
    private readonly maxRequests: number = 120,
    private readonly windowMs: number = 60_000,
  ) {}

  consume(key: string, nowMs = Date.now()): { allowed: boolean; remaining: number } {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAtMs <= nowMs) {
      this.buckets.set(key, { count: 1, resetAtMs: nowMs + this.windowMs });
      return { allowed: true, remaining: this.maxRequests - 1 };
    }
    if (existing.count >= this.maxRequests) {
      return { allowed: false, remaining: 0 };
    }
    existing.count += 1;
    return { allowed: true, remaining: this.maxRequests - existing.count };
  }
}
