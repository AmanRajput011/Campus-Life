import type { Request, Response, NextFunction } from 'express';

const isProduction = process.env['NODE_ENV'] === 'production';

/**
 * Global HTTP security headers tuned for Campus Life's React/Vite SPA,
 * Firebase Auth popups, Web Push, and hosted preview iframe embedding.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Tuned CSP for Campus Life React/Vite SPA, Firebase Google Sign-In, Web Fonts, inline PDFs, and preview iframes
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://*.firebaseapp.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://fcm.googleapis.com",
    "frame-src 'self' blob: https://*.firebaseapp.com https://accounts.google.com https://*.google.com",
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self' https://*.google.com https://*.googleapis.com https://*.googleusercontent.com https://*.run.app",
  ];
  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

  const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0]?.trim();
  if (isProduction || req.secure || forwardedProto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
  maxKeys?: number;
  keyGenerator?: (req: Request) => string;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]!.trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createRateLimiter(options: RateLimiterOptions) {
  const store = new Map<string, RateLimitEntry>();
  const maxKeys = options.maxKeys ?? 10_000;
  const message =
    options.message ?? 'Too many requests. Please wait a moment and try again.';

  const cleanup = () => {
    const now = Date.now();
    for (const [k, entry] of store) {
      if (entry.resetAt <= now) {
        store.delete(k);
      }
    }
  };

  const timer = setInterval(cleanup, Math.min(options.windowMs, 5 * 60 * 1000));
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const rawKey = options.keyGenerator ? options.keyGenerator(req) : getClientIp(req);
    const key = `${options.keyPrefix}:${rawKey}`;

    const existing = store.get(key);
    if (!existing || existing.resetAt <= now) {
      if (store.size >= maxKeys) {
        cleanup();
        if (store.size >= maxKeys) {
          const oldestKey = store.keys().next().value;
          if (oldestKey !== undefined) store.delete(oldestKey);
        }
      }
      store.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: message });
      return;
    }

    existing.count += 1;
    next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'auth_login',
  message: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
});

export const registerRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyPrefix: 'auth_register',
  message: 'Too many account creation attempts. Please wait and try again.',
});

export const authRecoveryRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyPrefix: 'auth_recovery',
  message: 'Too many recovery requests. Please wait 15 minutes and try again.',
});

export const tokenVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: 'auth_verify',
  message: 'Too many verification attempts. Please wait and try again.',
});

export const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: 'admin_upload',
  message: 'Upload limit reached temporarily. Please wait a few minutes and try again.',
});
