import { describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import {
  createRateLimiter,
  globalErrorHandler,
  isValidUuid,
  securityHeaders,
} from './security.js';
import { resolveJwtSecret } from './auth.js';
import { sanitizeDirName } from './upload.js';

function mockRes() {
  const headers: Record<string, string> = {};
  const res = {
    headersSent: false,
    statusCode: 200,
    body: null as unknown,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    removeHeader(name: string) {
      delete headers[name.toLowerCase()];
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return { res: res as unknown as Response & { statusCode: number; body: unknown }, headers };
}

describe('security middleware & hardening', () => {
  it('validates UUIDs strictly', () => {
    expect(isValidUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isValidUuid('not-a-uuid')).toBe(false);
    expect(isValidUuid('../etc/passwd')).toBe(false);
  });

  it('sets defensive security headers', () => {
    const { res, headers } = mockRes();
    const next = vi.fn();
    securityHeaders({} as Request, res, next as NextFunction);
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(next).toHaveBeenCalledOnce();
  });

  it('rate-limits excessive requests with 429 and Retry-After', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 }, { forceInTest: true });
    const req = { headers: {}, ip: '10.0.0.1' } as unknown as Request;
    const next = vi.fn();

    limiter(req, mockRes().res, next as NextFunction);
    limiter(req, mockRes().res, next as NextFunction);
    expect(next).toHaveBeenCalledTimes(2);

    const third = mockRes();
    limiter(req, third.res, next as NextFunction);
    expect(third.res.statusCode).toBe(429);
    expect(third.headers['retry-after']).toBeDefined();
  });

  it('maps Prisma P2023 invalid ID errors to 400 cleanly', () => {
    const { res } = mockRes();
    globalErrorHandler(
      { code: 'P2023' },
      {} as Request,
      res,
      vi.fn() as NextFunction,
    );
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid identifier format', code: 'INVALID_ID' });
  });

  it('fails fast in production when JWT_SECRET is missing', () => {
    expect(() => resolveJwtSecret({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(resolveJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'strong-secret' })).toBe('strong-secret');
  });

  it('strips path traversal characters from upload directory names', () => {
    expect(sanitizeDirName('../../etc/passwd')).not.toContain('..');
    expect(sanitizeDirName('..')).toBe('unknown');
    expect(sanitizeDirName('123 Oak St')).toBe('123_Oak_St');
  });
});
