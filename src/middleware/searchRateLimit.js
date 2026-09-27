/**
 * Per-IP rate limiter for search.
 * Keyed on Express req.ip, which uses X-Forwarded-For when trust proxy is set.
 * In-memory and per-process — this server is a single Node instance (no cluster).
 */

const WINDOW_MS = 60 * 1000;
const MAX_HITS = 60;

const buckets = new Map();

function clientIp(req) {
  return req.ip || req.headers['x-forwarded-for']?.toString().split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}

export function searchRateLimit(req, res, next) {
  const ip = clientIp(req);
  const now = Date.now();
  let bucket = buckets.get(ip);
  if (!bucket || now - bucket.start >= WINDOW_MS) {
    bucket = { start: now, count: 0 };
    buckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (bucket.count > MAX_HITS) {
    res.set('Retry-After', String(Math.ceil((bucket.start + WINDOW_MS - now) / 1000)));
    return res.status(429).json({
      success: false,
      message: 'Too many search requests. Please wait a moment and try again.',
    });
  }
  return next();
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of buckets) {
    if (now - bucket.start >= WINDOW_MS) buckets.delete(ip);
  }
}, WINDOW_MS).unref();
