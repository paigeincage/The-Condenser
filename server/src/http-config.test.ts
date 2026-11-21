import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { apiNotFoundHandler, getCorsOptions } from './http-config';

describe('HTTP boundary configuration', () => {
  it('keeps production same-origin when no CORS origin is configured', () => {
    expect(getCorsOptions({ NODE_ENV: 'production' })).toEqual({ origin: false });
  });

  it('allows the local Vite origins during development', () => {
    expect(getCorsOptions({ NODE_ENV: 'development' })).toEqual({
      origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    });
  });

  it('supports an explicit cross-origin allowlist with credentials', () => {
    expect(getCorsOptions({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://one.example, https://two.example',
    })).toEqual({
      origin: ['https://one.example', 'https://two.example'],
      credentials: true,
    });
  });

  it('never combines wildcard CORS with credentials', () => {
    expect(getCorsOptions({ CORS_ORIGIN: '*' })).toEqual({ origin: '*' });
  });

  it('returns a JSON 404 for an unmatched API request', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));

    apiNotFoundHandler({} as Request, { status } as unknown as Response, vi.fn());

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      error: 'API route not found',
      code: 'API_NOT_FOUND',
    });
  });
});
