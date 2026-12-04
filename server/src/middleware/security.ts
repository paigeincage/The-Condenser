import type { ErrorRequestHandler, RequestHandler } from 'express';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/** Standard defensive security headers without external dependencies. */
export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(self)',
  );
  next();
};

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message?: string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight sliding-window IP rate limiter.
 * Disabled automatically when NODE_ENV=test unless explicitly invoked via
 * `createRateLimiter(..., { forceInTest: true })`.
 */
export function createRateLimiter(
  options: RateLimiterOptions,
  extras?: { forceInTest?: boolean },
): RequestHandler {
  const buckets = new Map<string, Bucket>();
  const { windowMs, max } = options;
  const message =
    options.message ?? 'Too many requests. Please wait a moment and try again.';

  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test' && !extras?.forceInTest) {
      next();
      return;
    }

    const now = Date.now();
    // Periodic cleanup to keep memory bounded
    if (buckets.size > 5_000) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }

    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0])?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';

    const existing = buckets.get(clientIp);
    if (!existing || existing.resetAt <= now) {
      buckets.set(clientIp, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: message, code: 'RATE_LIMITED' });
      return;
    }

    next();
  };
}

/** Validate common UUID path params before Prisma queries run. */
export function validateUuidParam(paramName = 'id'): RequestHandler {
  return (req, res, next) => {
    const val = req.params[paramName];
    if (val !== undefined && !isValidUuid(val)) {
      res.status(400).json({ error: `Invalid ${paramName} format`, code: 'INVALID_ID' });
      return;
    }
    next();
  };
}

/** Global Express error handler — turns Prisma / malformed JSON errors into clean responses. */
export const globalErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  void _next;
  if (res.headersSent) return;

  const maybeErr = err as {
    code?: string;
    status?: number;
    type?: string;
    message?: string;
  };

  if (maybeErr?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body', code: 'INVALID_JSON' });
    return;
  }

  if (maybeErr?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload is too large', code: 'PAYLOAD_TOO_LARGE' });
    return;
  }

  if (maybeErr?.code === 'P2023') {
    res.status(400).json({ error: 'Invalid identifier format', code: 'INVALID_ID' });
    return;
  }

  if (maybeErr?.code === 'P2025') {
    res.status(404).json({ error: 'Record not found', code: 'NOT_FOUND' });
    return;
  }

  if (maybeErr?.code === 'P2002') {
    res.status(409).json({ error: 'A matching record already exists', code: 'CONFLICT' });
    return;
  }

  console.error('[API Error]', err);
  const status = typeof maybeErr?.status === 'number' && maybeErr.status >= 400 && maybeErr.status < 600
    ? maybeErr.status
    : 500;
  res.status(status).json({
    error: status === 500 ? 'Internal server error' : maybeErr?.message || 'Request failed',
  });
};
