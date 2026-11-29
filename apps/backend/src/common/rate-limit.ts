import type { Request, Response, NextFunction } from 'express';
/** Per-process bounded limiter; use a shared gateway/Redis limiter for replicas. */
export function rateLimit(max = 120, windowMs = 60_000) {
  const buckets = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    if (buckets.size >= 10000) {
      for (const [id, value] of buckets) if (value.reset <= now) buckets.delete(id);
      if (!buckets.has(key) && buckets.size >= 10000) {
        res.status(429).json({ statusCode: 429, message: 'Máy chủ đang bận, vui lòng thử lại' }); return;
      }
    }
    let bucket = buckets.get(key);
    if (!bucket || bucket.reset <= now) { bucket = { count: 0, reset: now + windowMs }; buckets.set(key, bucket); }
    if (++bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.reset - now) / 1000));
      res.status(429).json({ statusCode: 429, message: 'Quá nhiều yêu cầu, vui lòng thử lại sau' }); return;
    }
    next();
  };
}
