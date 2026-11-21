import type { CorsOptions } from 'cors';
import type { RequestHandler } from 'express';

const LOCAL_DEVELOPMENT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

/**
 * Keep production same-origin by default. Development may use Vite's local
 * origins, and deployments that need cross-origin access can opt in with
 * CORS_ORIGIN (one origin or a comma-separated allowlist).
 */
export function getCorsOptions(environment: NodeJS.ProcessEnv = process.env): CorsOptions {
  const configuredOrigins = environment.CORS_ORIGIN
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean) ?? [];

  if (configuredOrigins.includes('*')) {
    // Browsers reject `Access-Control-Allow-Origin: *` when credentials are
    // enabled, so an explicit public CORS policy must remain credential-free.
    return { origin: '*' };
  }

  if (configuredOrigins.length > 0) {
    return {
      origin: configuredOrigins.length === 1 ? configuredOrigins[0] : configuredOrigins,
      credentials: true,
    };
  }

  if (environment.NODE_ENV === 'production') {
    return { origin: false };
  }

  return {
    origin: LOCAL_DEVELOPMENT_ORIGINS,
    credentials: true,
  };
}

/** Prevent unknown API requests from falling through to the SPA HTML shell. */
export const apiNotFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: 'API route not found',
    code: 'API_NOT_FOUND',
  });
};
