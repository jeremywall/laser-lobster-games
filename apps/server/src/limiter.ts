/** Counts events per key and says when a key has used up its allowance. */
export class Limiter {
  private max: number;
  private windowMs: number;
  private hits = new Map<string, { count: number; resetAt: number }>();

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  private current(key: string) {
    const entry = this.hits.get(key);
    return entry && entry.resetAt > Date.now() ? entry : undefined;
  }

  isBlocked(key: string): boolean {
    return (this.current(key)?.count ?? 0) >= this.max;
  }

  hit(key: string): void {
    const entry = this.current(key);
    if (entry) entry.count++;
    else this.hits.set(key, { count: 1, resetAt: Date.now() + this.windowMs });
  }

  sweep(): void {
    const now = Date.now();
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
  }
}
