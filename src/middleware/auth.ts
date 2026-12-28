import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db, isTransientDbError } from '../db/index.ts';
import { auditLogs, profiles, revokedSessions, userRoles } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  getInitialAdminEmails,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '../lib/auth-security.ts';
import {
  ALL_ADMIN_ROLES,
  getAdminLevel,
  hasModuleAccess,
  isAnyAdminRole,
  isFounderAccount,
  isMainAdminRole,
  isViceAdminRole,
  MAIN_ADMIN_PERMISSIONS,
  resolveEffectivePermissions,
  ROLE_PRIORITY,
  type AdminModuleKey,
  type AdminPermissions,
  type ModuleAction,
  type StoredUserRole,
} from '../lib/rbac.ts';

export type UserRole = StoredUserRole;

export const ADMIN_ROLES: UserRole[] = [...ALL_ADMIN_ROLES];

export type ProfileRow = typeof profiles.$inferSelect;

export interface AuthRequest extends Request {
  profile?: ProfileRow;
  authViaCookie?: boolean;
  effectivePermissions?: AdminPermissions;
  adminLevel?: 0 | 1 | 2 | 3;
}

const LAST_ACTIVE_THROTTLE_MS = 2 * 60 * 1000;
const lastActiveWriteMap = new Map<number, number>();

export async function logAuditEntry(params: {
  actorId: number | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  result?: 'success' | 'denied' | 'failed';
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId,
      actorRole: params.actorRole ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      result: params.result ?? 'success',
      details: params.details ?? {},
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export async function resolveAuthoritativeRole(profile: ProfileRow): Promise<UserRole> {
  if (isFounderAccount(profile)) {
    // Founder identity permanently holds Main Admin privileges regardless of DB edits
    return 'super_admin';
  }
  const roleRows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.profileId, profile.id));

  let resolved: UserRole = 'student';

  if (roleRows.length > 0) {
    for (const row of roleRows) {
      const candidate = row.role as UserRole;
      if ((ROLE_PRIORITY[candidate] ?? 0) > (ROLE_PRIORITY[resolved] ?? 0)) {
        resolved = candidate;
      }
    }
  } else {
    // Fallback sync only for legacy rows that existed before user_roles was populated
    resolved = (ROLE_PRIORITY[profile.role] ? profile.role : 'student') as UserRole;
    await db
      .insert(userRoles)
      .values({ profileId: profile.id, role: resolved })
      .onConflictDoNothing();
  }

  return resolved;
}

/**
 * Returns the effective active role for access control.
 * If an admin account is suspended or inactive, immediately treat it as 'student'
 * so all administrative endpoints revoke access on the very next request.
 */
export function getActiveAccessRole(profile: ProfileRow): UserRole {
  if (isFounderAccount(profile)) {
    // Founder account is permanently protected from suspension or downgrade
    return 'super_admin';
  }
  const role = (ROLE_PRIORITY[profile.role] ? profile.role : 'student') as UserRole;
  if (role === 'super_admin') {
    // Main Admin account is protected from suspension lockout
    return 'super_admin';
  }
  const status = profile.accountStatus || 'active';
  if (status !== 'active' && isAnyAdminRole(role)) {
    return 'student';
  }
  return role;
}

function touchAdminLastActive(profile: ProfileRow): void {
  if (!isAnyAdminRole(getActiveAccessRole(profile))) return;
  const now = Date.now();
  const prev = lastActiveWriteMap.get(profile.id) ?? 0;
  if (now - prev < LAST_ACTIVE_THROTTLE_MS) return;
  lastActiveWriteMap.set(profile.id, now);
  void db
    .update(profiles)
    .set({ lastActiveAt: new Date(now) })
    .where(eq(profiles.id, profile.id))
    .catch(() => {});
}

async function resolveProfileFromRequest(req: Request): Promise<{
  profile: ProfileRow | null;
  viaCookie: boolean;
}> {
  const authHeader = req.headers.authorization;
  let token = '';
  let viaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  }

  if (!token) {
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      viaCookie = true;
    }
  }

  if (!token) return { profile: null, viaCookie: false };

  // Custom HMAC session token (email/password accounts)
  if (token.startsWith('cl_')) {
    const payload = verifySessionToken(token);
    if (!payload) return { profile: null, viaCookie };
    if (payload.jti) {
      const revoked = await db
        .select({ jti: revokedSessions.jti })
        .from(revokedSessions)
        .where(eq(revokedSessions.jti, payload.jti))
        .limit(1);
      if (revoked[0]) return { profile: null, viaCookie };
    }
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, payload.profileId))
      .limit(1);
    const found = rows[0] ?? null;
    if (!found) return { profile: null, viaCookie };
    if ((payload.tv ?? 0) !== (found.tokenVersion ?? 0)) {
      return { profile: null, viaCookie };
    }
    const authRole = await resolveAuthoritativeRole(found);
    return { profile: { ...found, role: authRole }, viaCookie };
  }

  // Firebase ID token (Google Sign-In accounts)
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (err) {
    console.error('Token verification failed:', err);
    return { profile: null, viaCookie: false };
  }

  const email = (decoded.email ?? '').trim().toLowerCase();
  const isVerified = Boolean(decoded.email_verified);
  if (!email) return { profile: null, viaCookie: false };

  const existing = await db
    .select()
    .from(profiles)
    .where(eq(profiles.firebaseUid, decoded.uid))
    .limit(1);

  if (existing[0]) {
    const authRole = await resolveAuthoritativeRole(existing[0]);
    return { profile: { ...existing[0], role: authRole }, viaCookie: false };
  }

  const byEmail = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, email))
    .limit(1);

  if (byEmail[0]) {
    const adminEmails = getInitialAdminEmails();
    const existingRole = await resolveAuthoritativeRole(byEmail[0]);
    const shouldBootstrapAdmin = existingRole === 'student' && isVerified && adminEmails.has(email);
    const nextRole: UserRole = shouldBootstrapAdmin ? 'super_admin' : existingRole;

    const [updated] = await db
      .update(profiles)
      .set({
        firebaseUid: decoded.uid,
        emailVerified: isVerified || byEmail[0].emailVerified,
        role: nextRole,
        ...(shouldBootstrapAdmin
          ? {
              accountStatus: 'active',
              permissions: MAIN_ADMIN_PERMISSIONS,
              appointedAt: byEmail[0].appointedAt ?? new Date(),
            }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, byEmail[0].id))
      .returning();

    if (shouldBootstrapAdmin) {
      await db.delete(userRoles).where(eq(userRoles.profileId, byEmail[0].id));
      await db
        .insert(userRoles)
        .values({ profileId: byEmail[0].id, role: nextRole })
        .onConflictDoNothing();
    }
    const result = updated ?? byEmail[0];
    return { profile: { ...result, role: nextRole }, viaCookie: false };
  }

  const adminEmails = getInitialAdminEmails();
  const initialRole: UserRole = isVerified && adminEmails.has(email) ? 'super_admin' : 'student';
  const [created] = await db
    .insert(profiles)
    .values({
      authProvider: 'google',
      firebaseUid: decoded.uid,
      email,
      fullName: decoded.name || email.split('@')[0] || 'Student',
      avatarUrl: decoded.picture || '',
      role: initialRole,
      accountStatus: 'active',
      permissions: initialRole === 'super_admin' ? MAIN_ADMIN_PERMISSIONS : {},
      appointedAt: initialRole === 'super_admin' ? new Date() : null,
      emailVerified: isVerified,
      onboardingCompleted: false,
    })
    .returning();

  if (created) {
    await db
      .insert(userRoles)
      .values({ profileId: created.id, role: initialRole })
      .onConflictDoNothing();
  }

  return { profile: created ? { ...created, role: initialRole } : null, viaCookie: false };
}

export function verifySameOriginForCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const origin = req.headers.origin;
  const requestedWith = String(req.headers['x-requested-with'] ?? '').trim().toLowerCase();
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)
        ?.split(',')[0]
        ?.trim();
      const reqHost = req.headers.host;
      return originHost === forwardedHost || originHost === reqHost;
    } catch {
      return false;
    }
  }
  // When Origin header is absent, require explicit custom request header to block cross-site form CSRF
  return requestedWith === 'xmlhttprequest';
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { profile, viaCookie } = await resolveProfileFromRequest(req);
    if (!profile) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    if (viaCookie && !verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const activeRole = getActiveAccessRole(profile);
    req.profile = profile;
    req.authViaCookie = viaCookie;
    req.adminLevel = getAdminLevel(activeRole);
    req.effectivePermissions = resolveEffectivePermissions(
      profile.role,
      profile.permissions as Partial<AdminPermissions> | null,
      profile.accountStatus,
    );
    touchAdminLastActive(profile);
    next();
  } catch (error) {
    if (isTransientDbError(error)) {
      console.warn('Auth middleware transient DB error; returning 503.');
      res.status(503).json({ error: 'Database is waking up. Please retry in a moment.' });
      return;
    }
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication verification failed.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { profile, viaCookie } = await resolveProfileFromRequest(req);
    if (profile) {
      const activeRole = getActiveAccessRole(profile);
      req.profile = profile;
      req.authViaCookie = viaCookie;
      req.adminLevel = getAdminLevel(activeRole);
      req.effectivePermissions = resolveEffectivePermissions(
        profile.role,
        profile.permissions as Partial<AdminPermissions> | null,
        profile.accountStatus,
      );
    }
  } catch {
    // ignore for optional auth
  }
  next();
};

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.profile) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile);
    if (!isAnyAdminRole(activeRole) && allowedRoles.some((r) => isAnyAdminRole(r))) {
      void logAuditEntry({
        actorId: req.profile.id,
        actorRole: req.profile.role,
        action: 'access_denied',
        entityType: 'admin_route',
        result: 'denied',
        details: {
          path: req.originalUrl,
          method: req.method,
          accountStatus: req.profile.accountStatus || 'active',
        },
      });
      const isSuspendedAdmin =
        isAnyAdminRole(req.profile.role) && req.profile.accountStatus !== 'active';
      res.status(403).json({
        error: isSuspendedAdmin
          ? 'Your administrator access is currently suspended or inactive.'
          : 'You do not have permission to access this area.',
      });
      return;
    }

    const allowed = allowedRoles.some((r) => {
      if (r === activeRole) return true;
      if (r === 'vice_admin' && isViceAdminRole(activeRole)) return true;
      if (r === 'university_admin' && isViceAdminRole(activeRole)) return true;
      if (r === 'assistant_admin' && activeRole === 'assistant_admin') return true;
      return false;
    });

    if (!allowed) {
      void logAuditEntry({
        actorId: req.profile.id,
        actorRole: req.profile.role,
        action: 'access_denied',
        entityType: 'admin_route',
        result: 'denied',
        details: { path: req.originalUrl, method: req.method },
      });
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function requireModulePermission(
  moduleKey: AdminModuleKey,
  action: ModuleAction = 'view',
  errorMessage?: string,
) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.profile) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile.role,
        req.profile.permissions as Partial<AdminPermissions> | null,
        req.profile.accountStatus,
      );
    if (!hasModuleAccess(activeRole, perms, moduleKey, action)) {
      void logAuditEntry({
        actorId: req.profile.id,
        actorRole: req.profile.role,
        action: 'access_denied',
        entityType: `module:${moduleKey}`,
        result: 'denied',
        details: { path: req.originalUrl, method: req.method, module: moduleKey, action },
      });
      res.status(403).json({
        error:
          errorMessage ||
          `You do not have permission to ${action} in this module.`,
      });
      return;
    }
    next();
  };
}

export function requireMainAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.profile) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const activeRole = getActiveAccessRole(req.profile);
  if (!isMainAdminRole(activeRole)) {
    void logAuditEntry({
      actorId: req.profile.id,
      actorRole: req.profile.role,
      action: 'access_denied',
      entityType: 'main_admin_route',
      result: 'denied',
      details: { path: req.originalUrl, method: req.method },
    });
    res.status(403).json({ error: 'Only the Main Admin can perform this action.' });
    return;
  }
  next();
}

export function requireFounder(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.profile) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (!isFounderAccount(req.profile)) {
    void logAuditEntry({
      actorId: req.profile.id,
      actorRole: req.profile.role,
      action: 'access_denied',
      entityType: 'founder_only_route',
      result: 'denied',
      details: { path: req.originalUrl, method: req.method },
    });
    res.status(403).json({
      error: 'Only the Founder of Campus Life can manage administrator accounts.',
    });
    return;
  }
  next();
}

export function requirePermission(
  predicate: (perms: AdminPermissions, activeRole: UserRole) => boolean,
  errorMessage = 'You do not have the required permission for this action.',
) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.profile) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile.role,
        req.profile.permissions as Partial<AdminPermissions> | null,
        req.profile.accountStatus,
      );

    if (isMainAdminRole(activeRole) || predicate(perms, activeRole)) {
      next();
      return;
    }

    void logAuditEntry({
      actorId: req.profile.id,
      actorRole: req.profile.role,
      action: 'permission_denied',
      entityType: 'admin_action',
      result: 'denied',
      details: { path: req.originalUrl, method: req.method },
    });
    res.status(403).json({ error: errorMessage });
  };
}
