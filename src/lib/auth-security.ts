import crypto from 'node:crypto';
import { isEmailDeliveryConfigured } from './mailer.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingSecret = false;

function getSessionSecret(): string {
  const configured = process.env['SESSION_SECRET'];
  if (configured && configured.trim().length >= 32) {
    return configured.trim();
  }
  if (configured && configured.trim().length >= 16) {
    if (!warnedMissingSecret) {
      warnedMissingSecret = true;
      console.warn('SECURITY WARNING: SESSION_SECRET is shorter than 32 characters.');
    }
    return configured.trim();
  }
  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      'SECURITY WARNING: SESSION_SECRET is not configured. Using an ephemeral runtime key; set a 32+ character SESSION_SECRET in production.',
    );
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

export function isSessionSecretConfigured(): boolean {
  const configured = process.env['SESSION_SECRET'];
  return Boolean(configured && configured.trim().length >= 32);
}

export function canExposeDevAuthTokens(): boolean {
  return (
    process.env['NODE_ENV'] !== 'production' &&
    !isEmailDeliveryConfigured() &&
    process.env['ALLOW_DEV_AUTH_TOKENS'] !== 'false'
  );
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwertyui',
  'qwerty123',
  'admin123',
  'letmein1',
  'welcome1',
  'campuslife',
]);

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'This password is too common. Please choose a stronger password.';
  }
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigitOrSymbol = /[\d\W_]/.test(password);
  if (!hasLetter || !hasDigitOrSymbol) {
    return 'Password must include letters and at least one number or symbol.';
  }
  return null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export interface SessionPayload {
  profileId: number;
  email: string;
  role: string;
  tv?: number;
  jti?: string;
  exp: number;
}

const revokedJtiMap = new Map<string, number>();
const MAX_REVOKED_JTIS = 10_000;

const jtiCleanupTimer = setInterval(() => {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedJtiMap) {
    if (exp <= nowSec) revokedJtiMap.delete(jti);
  }
}, 10 * 60 * 1000);
if (typeof jtiCleanupTimer.unref === 'function') {
  jtiCleanupTimer.unref();
}

export function revokeSessionJti(jti: string | undefined, exp: number): void {
  if (!jti) return;
  const nowSec = Math.floor(Date.now() / 1000);
  if (exp <= nowSec) return;
  if (revokedJtiMap.size >= MAX_REVOKED_JTIS) {
    for (const [k, v] of revokedJtiMap) {
      if (v <= nowSec) revokedJtiMap.delete(k);
    }
    if (revokedJtiMap.size >= MAX_REVOKED_JTIS) {
      const oldest = revokedJtiMap.keys().next().value;
      if (oldest !== undefined) revokedJtiMap.delete(oldest);
    }
  }
  revokedJtiMap.set(jti, exp);
}

export function isSessionJtiRevoked(jti: string | undefined): boolean {
  if (!jti) return false;
  const exp = revokedJtiMap.get(jti);
  if (!exp) return false;
  if (exp <= Math.floor(Date.now() / 1000)) {
    revokedJtiMap.delete(jti);
    return false;
  }
  return true;
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp' | 'jti'>,
  ttlSeconds = 60 * 60 * 24 * 7,
): string {
  const full: SessionPayload = {
    ...payload,
    tv: payload.tv ?? 0,
    jti: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `cl_${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('cl_')) return null;
  const body = token.slice(3);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = body.slice(0, dotIdx);
  const sig = body.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.profileId !== 'number' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (isSessionJtiRevoked(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = 'cl_session';

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    try {
      map[key] = decodeURIComponent(val);
    } catch {
      map[key] = val;
    }
  }
  return map;
}

export function getInitialAdminEmails(): Set<string> {
  const defaults: string[] = [];
  const envRaw = process.env['ADMIN_EMAILS'] ?? '';
  for (const item of envRaw.split(',')) {
    const cleaned = item.trim().toLowerCase();
    if (cleaned) defaults.push(cleaned);
  }
  return new Set(defaults);
}

export function isValidSafeUrl(url: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/api/auth/avatars/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
