import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import { and, eq, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicYears,
  adminInvitations,
  authTokens,
  branches,
  colleges,
  courses,
  profiles,
  revokedSessions,
  semesters,
  storedAvatars,
  universities,
  userRoles,
} from '../db/schema.ts';
import {
  canExposeDevAuthTokens,
  generateRandomToken,
  hashPassword,
  isValidSafeUrl,
  parseCookieHeader,
  revokeSessionJti,
  SESSION_COOKIE_NAME,
  sha256Hex,
  signSessionToken,
  validatePasswordStrength,
  verifyPassword,
  verifySessionToken,
} from '../lib/auth-security.ts';
import { notifyUserDirect } from '../lib/push-service.ts';
import {
  isEmailDeliveryConfigured,
  resolvePublicAppUrl,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../lib/mailer.ts';
import { optimizeAvatarImage } from '../lib/image-compress.ts';
import {
  FOUNDER_PROTECTED_MESSAGE,
  getAdminLevel,
  getRoleDisplayLabel,
  isAnyAdminRole,
  isFounderAccount,
  isMainAdminRole,
  resolveEffectivePermissions,
  type AdminPermissions,
} from '../lib/rbac.ts';
import {
  ADMIN_ROLES,
  getActiveAccessRole,
  logAuditEntry,
  requireAuth,
  resolveAuthoritativeRole,
  verifySameOriginForCookieMutation,
  type AuthRequest,
  type ProfileRow,
} from '../middleware/auth.ts';
import {
  authRecoveryRateLimiter,
  loginRateLimiter,
  registerRateLimiter,
  tokenVerifyRateLimiter,
} from '../middleware/security.ts';

export async function cleanupExpiredAuthRecords(): Promise<void> {
  try {
    const now = new Date();
    const staleCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    await Promise.all([
      db
        .delete(authTokens)
        .where(or(lt(authTokens.expiresAt, now), and(isNotNull(authTokens.usedAt), lt(authTokens.usedAt, staleCutoff)))),
      db
        .update(adminInvitations)
        .set({ status: 'expired' })
        .where(and(eq(adminInvitations.status, 'pending'), lt(adminInvitations.expiresAt, now))),
      db
        .delete(revokedSessions)
        .where(lt(revokedSessions.expiresAt, now)),
    ]);
  } catch (err) {
    console.warn('Expired auth record cleanup skipped:', err instanceof Error ? err.message : 'error');
  }
}

const AVATARS_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
fs.mkdirSync(AVATARS_DIR, { recursive: true });

const AVATAR_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

function inferAvatarMime(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return null;
}

async function removeStoredAvatar(avatarUrl: string | null | undefined): Promise<void> {
  if (!avatarUrl || !avatarUrl.startsWith('/api/auth/avatars/')) return;
  const filename = avatarUrl.slice('/api/auth/avatars/'.length).split('?')[0] ?? '';
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  try {
    await db.delete(storedAvatars).where(eq(storedAvatars.filename, filename));
  } catch (err) {
    console.warn('Could not delete stored avatar from DB:', err);
  }
  const target = path.resolve(AVATARS_DIR, filename);
  if (!target.startsWith(AVATARS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  } catch {
    // ignore cleanup failure
  }
}

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!AVATAR_MIME_EXT[file.mimetype]) {
      cb(new Error('Please upload a PNG, JPG, or WebP image up to 3 MB.'));
      return;
    }
    cb(null, true);
  },
});

const router = Router();

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export async function serializeProfile(profile: ProfileRow) {
  const [authoritativeRole, univ, college, course, branch, year, sem] = await Promise.all([
    resolveAuthoritativeRole(profile),
    profile.universityId
      ? db.select().from(universities).where(eq(universities.id, profile.universityId)).limit(1)
      : Promise.resolve([]),
    profile.collegeId
      ? db.select().from(colleges).where(eq(colleges.id, profile.collegeId)).limit(1)
      : Promise.resolve([]),
    profile.courseId
      ? db.select().from(courses).where(eq(courses.id, profile.courseId)).limit(1)
      : Promise.resolve([]),
    profile.branchId
      ? db.select().from(branches).where(eq(branches.id, profile.branchId)).limit(1)
      : Promise.resolve([]),
    profile.academicYearId
      ? db.select().from(academicYears).where(eq(academicYears.id, profile.academicYearId)).limit(1)
      : Promise.resolve([]),
    profile.semesterId
      ? db.select().from(semesters).where(eq(semesters.id, profile.semesterId)).limit(1)
      : Promise.resolve([]),
  ]);

  const activeRole = getActiveAccessRole(profile);
  const permissions = resolveEffectivePermissions(
    authoritativeRole,
    profile.permissions as Partial<AdminPermissions> | null,
    profile.accountStatus,
  );

  return {
    id: profile.id,
    authProvider: profile.authProvider,
    email: profile.email,
    username: profile.username,
    fullName: profile.fullName,
    avatarUrl: profile.avatarUrl,
    gender: profile.gender ?? null,
    role: authoritativeRole,
    adminLevel: getAdminLevel(activeRole),
    isMainAdmin: isMainAdminRole(activeRole),
    isFounder: isFounderAccount(profile),
    accountStatus: (profile.accountStatus || 'active') as 'active' | 'suspended' | 'inactive',
    permissions,
    appointedAt: profile.appointedAt ? new Date(profile.appointedAt).toISOString() : null,
    lastActiveAt: profile.lastActiveAt ? new Date(profile.lastActiveAt).toISOString() : null,
    emailVerified: profile.emailVerified,
    onboardingCompleted: profile.onboardingCompleted,
    universityId: profile.universityId,
    collegeId: profile.collegeId,
    courseId: profile.courseId,
    branchId: profile.branchId,
    academicYearId: profile.academicYearId,
    semesterId: profile.semesterId,
    firstYearGroup:
      sem[0]?.assignedGroup === 'group_a' || sem[0]?.assignedGroup === 'group_b'
        ? sem[0].assignedGroup
        : year[0]?.yearNumber === 1 &&
            (profile.firstYearGroup === 'group_a' || profile.firstYearGroup === 'group_b')
          ? profile.firstYearGroup
          : null,
    semesterAssignedGroup:
      sem[0]?.assignedGroup === 'group_a' || sem[0]?.assignedGroup === 'group_b'
        ? sem[0].assignedGroup
        : null,
    academicSession: profile.academicSession,
    notificationPrefs: {
      newMaterials: profile.notificationPrefs?.newMaterials ?? true,
      examAnnouncements: profile.notificationPrefs?.examAnnouncements ?? true,
      examReminders: profile.notificationPrefs?.examReminders ?? true,
      syllabusUpdates: profile.notificationPrefs?.syllabusUpdates ?? true,
      collegeAnnouncements: profile.notificationPrefs?.collegeAnnouncements ?? true,
      admissionAlerts: profile.notificationPrefs?.admissionAlerts ?? true,
      importantAnnouncements: profile.notificationPrefs?.importantAnnouncements ?? true,
      collegeUpdates: profile.notificationPrefs?.collegeUpdates ?? true,
      eventsActivities: profile.notificationPrefs?.eventsActivities ?? true,
      urgentAlerts: profile.notificationPrefs?.urgentAlerts ?? true,
      assignmentReminders: profile.notificationPrefs?.assignmentReminders ?? true,
      placementUpdates: profile.notificationPrefs?.placementUpdates ?? true,
      scholarshipAlerts: profile.notificationPrefs?.scholarshipAlerts ?? true,
      notificationSound: profile.notificationPrefs?.notificationSound ?? true,
      browserPush: profile.notificationPrefs?.browserPush ?? false,
    },
    universityName: univ[0]?.shortName || univ[0]?.name || null,
    collegeName: college[0]?.shortName || college[0]?.name || null,
    courseName: course[0]?.name || null,
    courseShortName: course[0]?.shortName || null,
    branchName: branch[0]?.name || null,
    branchShortName: branch[0]?.shortName || null,
    yearLabel: year[0]?.label || null,
    yearNumber: year[0]?.yearNumber ?? null,
    semesterLabel: sem[0]?.label || null,
    hasPassword: Boolean(profile.passwordHash),
    createdAt: profile.createdAt ? new Date(profile.createdAt).toISOString() : null,
    updatedAt: profile.updatedAt ? new Date(profile.updatedAt).toISOString() : null,
  };
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(100),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only use letters, numbers, dots, underscores, and hyphens.')
    .optional(),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128)
    .superRefine((val, ctx) => {
      const err = validatePasswordStrength(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }),
});

router.post('/register', registerRateLimiter, async (req, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const username = parsed.data.username ? parsed.data.username.toLowerCase() : null;

    const existing = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(username ? or(eq(profiles.email, email), eq(profiles.username, username)) : eq(profiles.email, email))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({ error: 'An account with that email or username already exists.' });
      return;
    }

    // Never allow users to become administrators through public registration
    const role = 'student';
    const passwordHash = hashPassword(parsed.data.password);

    const [created] = await db
      .insert(profiles)
      .values({
        authProvider: 'email',
        email,
        username,
        passwordHash,
        fullName: parsed.data.fullName,
        role,
        emailVerified: false,
        onboardingCompleted: false,
      })
      .returning();

    if (!created) {
      res.status(500).json({ error: 'Could not create account.' });
      return;
    }

    await db
      .insert(userRoles)
      .values({ profileId: created.id, role })
      .onConflictDoNothing();

    const rawVerifyToken = generateRandomToken(24);
    await db.insert(authTokens).values({
      profileId: created.id,
      tokenHash: sha256Hex(rawVerifyToken),
      purpose: 'verify_email',
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
    });

    const sessionToken = signSessionToken({
      profileId: created.id,
      email: created.email,
      role: created.role,
      tv: created.tokenVersion ?? 0,
    });
    setSessionCookie(res, sessionToken);
    res.set('Cache-Control', 'no-store');

    const appUrl = resolvePublicAppUrl(req.headers.origin ?? null);
    const verifyUrl = `${appUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    const emailResult = await sendVerificationEmail({ to: created.email, verifyUrl });

    const exposeDevToken = canExposeDevAuthTokens();
    res.status(201).json({
      profile: await serializeProfile(created),
      sessionToken,
      verificationNotice: emailResult.delivered
        ? 'Your account is ready. We sent a verification link to your email address.'
        : exposeDevToken
          ? 'Your account is ready. Please verify your email address from your banner or link below.'
          : 'Your account is ready. Please verify your email address to unlock all account actions.',
      ...(exposeDevToken ? { verificationToken: rawVerifyToken } : {}),
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Unable to create your account right now.' });
  }
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username.').max(180),
  password: z.string().min(1, 'Enter your password.').max(128),
});

router.post('/login', loginRateLimiter, async (req, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }

    const identifier = parsed.data.identifier.toLowerCase();
    const rows = await db
      .select()
      .from(profiles)
      .where(or(eq(profiles.email, identifier), eq(profiles.username, identifier)))
      .limit(1);

    const profile = rows[0];
    if (!profile || !profile.passwordHash) {
      res.status(401).json({ error: 'Incorrect email/username or password.' });
      return;
    }

    if (!verifyPassword(parsed.data.password, profile.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email/username or password.' });
      return;
    }

    const authoritativeRole = await resolveAuthoritativeRole(profile);
    const activeRole = getActiveAccessRole({ ...profile, role: authoritativeRole });
    const sessionToken = signSessionToken({
      profileId: profile.id,
      email: profile.email,
      role: authoritativeRole,
      tv: profile.tokenVersion ?? 0,
    });
    setSessionCookie(res, sessionToken);
    res.set('Cache-Control', 'no-store');

    if (isAnyAdminRole(activeRole)) {
      await db
        .update(profiles)
        .set({ lastActiveAt: new Date() })
        .where(eq(profiles.id, profile.id));
      await logAuditEntry({
        actorId: profile.id,
        actorRole: authoritativeRole,
        action: 'admin_login',
        entityType: 'profile',
        entityId: profile.id,
        result: 'success',
        details: { method: 'email_password' },
      });
    }

    res.json({
      profile: await serializeProfile({ ...profile, role: authoritativeRole }),
      sessionToken,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

router.post('/google', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const authoritativeRole = await resolveAuthoritativeRole(profile);
    const activeRole = getActiveAccessRole({ ...profile, role: authoritativeRole });
    if (isAnyAdminRole(activeRole)) {
      await db
        .update(profiles)
        .set({ lastActiveAt: new Date() })
        .where(eq(profiles.id, profile.id));
      await logAuditEntry({
        actorId: profile.id,
        actorRole: authoritativeRole,
        action: 'admin_login',
        entityType: 'profile',
        entityId: profile.id,
        result: 'success',
        details: { method: 'google' },
      });
    }
    const sessionToken = signSessionToken({
      profileId: profile.id,
      email: profile.email,
      role: authoritativeRole,
      tv: profile.tokenVersion ?? 0,
    });
    setSessionCookie(res, sessionToken);
    res.set('Cache-Control', 'no-store');
    res.json({ profile: await serializeProfile({ ...profile, role: authoritativeRole }) });
  } catch (error) {
    console.error('Google sync error:', error);
    res.status(500).json({ error: 'Unable to complete Google sign-in.' });
  }
});

router.post('/logout', async (req, res) => {
  let token = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  }
  if (!token) {
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
    }
  }
  if (token.startsWith('cl_')) {
    const payload = verifySessionToken(token);
    if (payload) {
      revokeSessionJti(payload.jti, payload.exp);
      if (payload.jti) {
        try {
          await db
            .insert(revokedSessions)
            .values({
              jti: payload.jti,
              expiresAt: new Date(payload.exp * 1000),
            })
            .onConflictDoNothing();
        } catch (err) {
          console.warn('Durable session revocation skipped:', err instanceof Error ? err.message : 'error');
        }
      }
    }
  }
  clearSessionCookie(res);
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ profile: await serializeProfile(req.profile!) });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ error: 'Could not load your profile.' });
  }
});

router.get('/role', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const role = await resolveAuthoritativeRole(req.profile!);
    const activeRole = getActiveAccessRole({ ...req.profile!, role });
    const permissions = resolveEffectivePermissions(
      role,
      req.profile!.permissions as Partial<AdminPermissions> | null,
      req.profile!.accountStatus,
    );
    res.json({
      role,
      isAdmin: ADMIN_ROLES.includes(activeRole),
      isFounder: isFounderAccount(req.profile!),
      adminLevel: getAdminLevel(activeRole),
      accountStatus: req.profile!.accountStatus || 'active',
      permissions,
    });
  } catch (error) {
    console.error('Role verification error:', error);
    res.status(500).json({ error: 'Unable to verify permissions right now.' });
  }
});

router.post('/forgot-password', authRecoveryRateLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    // Always return a neutral confirmation message so account existence isn't leaked
    let resetHint: string | undefined;
    if (rows[0] && rows[0].authProvider === 'email') {
      const rawToken = generateRandomToken(24);
      await db.insert(authTokens).values({
        profileId: rows[0].id,
        tokenHash: sha256Hex(rawToken),
        purpose: 'reset_password',
        expiresAt: new Date(Date.now() + 1000 * 60 * 30),
      });
      const appUrl = resolvePublicAppUrl(req.headers.origin ?? null);
      const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      if (isEmailDeliveryConfigured()) {
        await sendPasswordResetEmail({ to: rows[0].email, resetUrl });
      } else if (canExposeDevAuthTokens()) {
        // Never expose raw reset tokens in production. Only allow non-production preview fallback
        // when no email provider is attached and ALLOW_DEV_AUTH_TOKENS is not disabled.
        resetHint = rawToken;
      }
    }

    res.set('Cache-Control', 'no-store');
    res.json({
      message: 'If an email/password account exists for that address, a password reset link has been prepared.',
      ...(resetHint ? { resetToken: resetHint, resetNote: 'Direct reset link enabled in non-production preview mode because email delivery is not configured.' } : {}),
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to start password reset.' });
  }
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Invalid reset token.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .superRefine((val, ctx) => {
      const err = validatePasswordStrength(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }),
});

router.post('/reset-password', tokenVerifyRateLimiter, async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
      return;
    }
    const tokenHash = sha256Hex(parsed.data.token);
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.purpose, 'reset_password'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);

    const record = rows[0];
    if (!record) {
      res.status(400).json({ error: 'This reset link is invalid or has expired.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(profiles)
        .set({
          passwordHash: hashPassword(parsed.data.newPassword),
          tokenVersion: sql`${profiles.tokenVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, record.profileId));

      await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(eq(authTokens.id, record.id));
    });

    clearSessionCookie(res);
    res.json({ message: 'Your password has been updated and existing sessions were signed out. Please sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Could not reset password.' });
  }
});

router.post('/verify-email', tokenVerifyRateLimiter, async (req, res) => {
  try {
    const rawToken = String(req.body?.token ?? '').trim();
    if (!rawToken) {
      res.status(400).json({ error: 'Verification token is required.' });
      return;
    }
    const tokenHash = sha256Hex(rawToken);
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.purpose, 'verify_email'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);

    const record = rows[0];
    if (!record) {
      res.status(400).json({ error: 'This verification link is invalid or expired.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [profileRow] = await tx
        .update(profiles)
        .set({ emailVerified: true, updatedAt: new Date() })
        .where(eq(profiles.id, record.profileId))
        .returning();

      await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(eq(authTokens.id, record.id));

      return profileRow;
    });

    res.json({
      message: 'Email verified successfully.',
      profile: updated ? await serializeProfile(updated) : undefined,
    });
  } catch (error) {
    console.error('Verify email error:', error);
    res.status(500).json({ error: 'Could not verify email.' });
  }
});

router.post('/resend-verification', authRecoveryRateLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (profile.emailVerified) {
      res.json({ message: 'Your email is already verified.' });
      return;
    }
    const rawToken = generateRandomToken(24);
    await db.insert(authTokens).values({
      profileId: profile.id,
      tokenHash: sha256Hex(rawToken),
      purpose: 'verify_email',
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
    });
    const appUrl = resolvePublicAppUrl(req.headers.origin ?? null);
    const verifyUrl = `${appUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
    const emailResult = await sendVerificationEmail({ to: profile.email, verifyUrl });
    const exposeDevToken = canExposeDevAuthTokens();
    res.set('Cache-Control', 'no-store');
    res.json({
      message: emailResult.delivered
        ? 'A new verification link has been sent to your email address.'
        : exposeDevToken
          ? 'Verification link generated.'
          : 'Email delivery is not configured yet. Please contact the administrator.',
      ...(exposeDevToken ? { verificationToken: rawToken } : {}),
    });
  } catch (error) {
    console.error('Resend verification error:', error);
    res.status(500).json({ error: 'Could not generate verification link.' });
  }
});

const genderSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return typeof val === 'string' ? val.trim().toLowerCase() : val;
  },
  z.enum(['male', 'female', 'other', 'prefer_not_to_say']).nullable().optional(),
);

const firstYearGroupSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return typeof val === 'string' ? val.trim().toLowerCase() : val;
  },
  z.enum(['group_a', 'group_b']).nullable().optional(),
);

const onboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  gender: genderSchema,
  universityId: z.number().int().positive(),
  collegeId: z.number().int().positive().nullable().optional(),
  courseId: z.number().int().positive(),
  branchId: z.number().int().positive().nullable().optional(),
  academicYearId: z.number().int().positive(),
  semesterId: z.number().int().positive(),
  firstYearGroup: firstYearGroupSchema,
  academicSession: z.string().trim().max(30).optional(),
});

router.put('/onboarding', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all academic fields.' });
      return;
    }

    const [[yearRow], [semRow]] = await Promise.all([
      db
        .select({ yearNumber: academicYears.yearNumber })
        .from(academicYears)
        .where(eq(academicYears.id, parsed.data.academicYearId))
        .limit(1),
      db
        .select({ assignedGroup: semesters.assignedGroup })
        .from(semesters)
        .where(eq(semesters.id, parsed.data.semesterId))
        .limit(1),
    ]);
    const semAssignedGroup =
      semRow?.assignedGroup === 'group_a' || semRow?.assignedGroup === 'group_b'
        ? semRow.assignedGroup
        : null;
    const effectiveFirstYearGroup =
      semAssignedGroup ??
      (yearRow?.yearNumber === 1 ? (parsed.data.firstYearGroup ?? null) : null);

    const [updated] = await db
      .update(profiles)
      .set({
        fullName: parsed.data.fullName,
        ...(parsed.data.gender !== undefined ? { gender: parsed.data.gender } : {}),
        universityId: parsed.data.universityId,
        collegeId: parsed.data.collegeId ?? null,
        courseId: parsed.data.courseId,
        branchId: parsed.data.branchId ?? null,
        academicYearId: parsed.data.academicYearId,
        semesterId: parsed.data.semesterId,
        firstYearGroup: effectiveFirstYearGroup,
        academicSession: parsed.data.academicSession || '2025-26',
        onboardingCompleted: true,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    res.json({ profile: await serializeProfile(updated!) });
  } catch (error) {
    console.error('Onboarding update error:', error);
    res.status(500).json({ error: 'Could not save your academic profile.' });
  }
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100).optional(),
  gender: genderSchema,
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .refine((val) => isValidSafeUrl(val), 'Invalid avatar URL.')
    .optional(),
  universityId: z.number().int().positive().nullable().optional(),
  collegeId: z.number().int().positive().nullable().optional(),
  courseId: z.number().int().positive().nullable().optional(),
  branchId: z.number().int().positive().nullable().optional(),
  academicYearId: z.number().int().positive().nullable().optional(),
  semesterId: z.number().int().positive().nullable().optional(),
  firstYearGroup: firstYearGroupSchema,
  academicSession: z.string().trim().max(30).optional(),
  notificationPrefs: z
    .object({
      newMaterials: z.boolean().optional(),
      examAnnouncements: z.boolean().optional(),
      examReminders: z.boolean().optional(),
      syllabusUpdates: z.boolean().optional(),
      collegeAnnouncements: z.boolean().optional(),
      admissionAlerts: z.boolean().optional(),
      importantAnnouncements: z.boolean().optional(),
      collegeUpdates: z.boolean().optional(),
      eventsActivities: z.boolean().optional(),
      urgentAlerts: z.boolean().optional(),
      assignmentReminders: z.boolean().optional(),
      placementUpdates: z.boolean().optional(),
      scholarshipAlerts: z.boolean().optional(),
      notificationSound: z.boolean().optional(),
      browserPush: z.boolean().optional(),
    })
    .optional(),
});

router.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
      return;
    }

    const current = req.profile!;
    const nextUniversityId =
      parsed.data.universityId !== undefined ? parsed.data.universityId : current.universityId;
    const nextCollegeId =
      parsed.data.collegeId !== undefined ? parsed.data.collegeId : current.collegeId;
    const nextCourseId =
      parsed.data.courseId !== undefined ? parsed.data.courseId : current.courseId;
    const nextBranchId =
      parsed.data.branchId !== undefined ? parsed.data.branchId : current.branchId;
    const nextYearId =
      parsed.data.academicYearId !== undefined ? parsed.data.academicYearId : current.academicYearId;
    const nextSemesterId =
      parsed.data.semesterId !== undefined ? parsed.data.semesterId : current.semesterId;

    // Validate academic hierarchy consistency whenever academic fields are updated
    const academicTouched =
      parsed.data.universityId !== undefined ||
      parsed.data.collegeId !== undefined ||
      parsed.data.courseId !== undefined ||
      parsed.data.branchId !== undefined ||
      parsed.data.academicYearId !== undefined ||
      parsed.data.semesterId !== undefined;

    if (academicTouched) {
      if (nextCollegeId && nextUniversityId) {
        const colRows = await db
          .select({ id: colleges.id, universityId: colleges.universityId })
          .from(colleges)
          .where(eq(colleges.id, nextCollegeId))
          .limit(1);
        if (!colRows[0] || colRows[0].universityId !== nextUniversityId) {
          res.status(400).json({ error: 'Selected college does not belong to the chosen university.' });
          return;
        }
      }
      if (nextCourseId) {
        const courseRows = await db
          .select({ id: courses.id, universityId: courses.universityId, hasBranches: courses.hasBranches })
          .from(courses)
          .where(eq(courses.id, nextCourseId))
          .limit(1);
        if (!courseRows[0] || (nextUniversityId && courseRows[0].universityId !== nextUniversityId)) {
          res.status(400).json({ error: 'Selected course does not belong to the chosen university.' });
          return;
        }
        if (nextBranchId) {
          const branchRows = await db
            .select({ id: branches.id, courseId: branches.courseId })
            .from(branches)
            .where(eq(branches.id, nextBranchId))
            .limit(1);
          if (!branchRows[0] || branchRows[0].courseId !== nextCourseId) {
            res.status(400).json({ error: 'Selected branch does not belong to the chosen course.' });
            return;
          }
        }
        if (nextYearId) {
          const yearRows = await db
            .select({ id: academicYears.id, courseId: academicYears.courseId, yearNumber: academicYears.yearNumber })
            .from(academicYears)
            .where(eq(academicYears.id, nextYearId))
            .limit(1);
          if (!yearRows[0] || yearRows[0].courseId !== nextCourseId) {
            res.status(400).json({ error: 'Selected academic year does not belong to the chosen course.' });
            return;
          }
          if (nextSemesterId) {
            const semRows = await db
              .select({
                id: semesters.id,
                courseId: semesters.courseId,
                academicYearId: semesters.academicYearId,
                semesterNumber: semesters.semesterNumber,
              })
              .from(semesters)
              .where(eq(semesters.id, nextSemesterId))
              .limit(1);
            const yr = yearRows[0];
            const sem = semRows[0];
            const expectedMin = yr.yearNumber * 2 - 1;
            const expectedMax = yr.yearNumber * 2;
            if (
              !sem ||
              sem.courseId !== nextCourseId ||
              sem.academicYearId !== nextYearId ||
              sem.semesterNumber < expectedMin ||
              sem.semesterNumber > expectedMax
            ) {
              res.status(400).json({
                error: `Selected semester does not match Year ${yr.yearNumber} (Semesters ${expectedMin}–${expectedMax}).`,
              });
              return;
            }
          }
        }
      }
    }

    const mergedPrefs = parsed.data.notificationPrefs
      ? {
          newMaterials:
            parsed.data.notificationPrefs.newMaterials ??
            current.notificationPrefs?.newMaterials ??
            true,
          examAnnouncements:
            parsed.data.notificationPrefs.examAnnouncements ??
            current.notificationPrefs?.examAnnouncements ??
            true,
          examReminders:
            parsed.data.notificationPrefs.examReminders ??
            current.notificationPrefs?.examReminders ??
            true,
          syllabusUpdates:
            parsed.data.notificationPrefs.syllabusUpdates ??
            current.notificationPrefs?.syllabusUpdates ??
            true,
          collegeAnnouncements:
            parsed.data.notificationPrefs.collegeAnnouncements ??
            current.notificationPrefs?.collegeAnnouncements ??
            true,
          admissionAlerts:
            parsed.data.notificationPrefs.admissionAlerts ??
            current.notificationPrefs?.admissionAlerts ??
            true,
          importantAnnouncements:
            parsed.data.notificationPrefs.importantAnnouncements ??
            current.notificationPrefs?.importantAnnouncements ??
            true,
          collegeUpdates:
            parsed.data.notificationPrefs.collegeUpdates ??
            current.notificationPrefs?.collegeUpdates ??
            true,
          eventsActivities:
            parsed.data.notificationPrefs.eventsActivities ??
            current.notificationPrefs?.eventsActivities ??
            true,
          urgentAlerts:
            parsed.data.notificationPrefs.urgentAlerts ??
            current.notificationPrefs?.urgentAlerts ??
            true,
          assignmentReminders:
            parsed.data.notificationPrefs.assignmentReminders ??
            current.notificationPrefs?.assignmentReminders ??
            true,
          placementUpdates:
            parsed.data.notificationPrefs.placementUpdates ??
            current.notificationPrefs?.placementUpdates ??
            true,
          scholarshipAlerts:
            parsed.data.notificationPrefs.scholarshipAlerts ??
            current.notificationPrefs?.scholarshipAlerts ??
            true,
          notificationSound:
            parsed.data.notificationPrefs.notificationSound ??
            current.notificationPrefs?.notificationSound ??
            true,
          browserPush:
            parsed.data.notificationPrefs.browserPush ??
            current.notificationPrefs?.browserPush ??
            false,
        }
      : undefined;

    let firstYearGroupUpdate: { firstYearGroup?: 'group_a' | 'group_b' | null } = {};
    if (academicTouched || parsed.data.firstYearGroup !== undefined) {
      let effectiveYearNumber: number | null = null;
      let semAssignedGroup: 'group_a' | 'group_b' | null = null;
      if (nextSemesterId) {
        const [semRow] = await db
          .select({
            academicYearId: semesters.academicYearId,
            assignedGroup: semesters.assignedGroup,
          })
          .from(semesters)
          .where(eq(semesters.id, nextSemesterId))
          .limit(1);
        semAssignedGroup =
          semRow?.assignedGroup === 'group_a' || semRow?.assignedGroup === 'group_b'
            ? semRow.assignedGroup
            : null;
        if (semRow?.academicYearId) {
          const [yrRow] = await db
            .select({ yearNumber: academicYears.yearNumber })
            .from(academicYears)
            .where(eq(academicYears.id, semRow.academicYearId))
            .limit(1);
          effectiveYearNumber = yrRow?.yearNumber ?? null;
        }
      } else if (nextYearId) {
        const [yrRow] = await db
          .select({ yearNumber: academicYears.yearNumber })
          .from(academicYears)
          .where(eq(academicYears.id, nextYearId))
          .limit(1);
        effectiveYearNumber = yrRow?.yearNumber ?? null;
      }
      if (semAssignedGroup) {
        firstYearGroupUpdate = { firstYearGroup: semAssignedGroup };
      } else if (effectiveYearNumber !== 1) {
        firstYearGroupUpdate = { firstYearGroup: null };
      } else if (parsed.data.firstYearGroup !== undefined) {
        firstYearGroupUpdate = { firstYearGroup: parsed.data.firstYearGroup };
      } else {
        firstYearGroupUpdate = { firstYearGroup: null };
      }
    }

    const [updated] = await db
      .update(profiles)
      .set({
        ...(parsed.data.fullName !== undefined ? { fullName: parsed.data.fullName } : {}),
        ...(parsed.data.gender !== undefined ? { gender: parsed.data.gender } : {}),
        ...(parsed.data.avatarUrl !== undefined ? { avatarUrl: parsed.data.avatarUrl } : {}),
        ...(parsed.data.universityId !== undefined ? { universityId: parsed.data.universityId } : {}),
        ...(parsed.data.collegeId !== undefined ? { collegeId: parsed.data.collegeId } : {}),
        ...(parsed.data.courseId !== undefined ? { courseId: parsed.data.courseId } : {}),
        ...(parsed.data.branchId !== undefined ? { branchId: parsed.data.branchId } : {}),
        ...(parsed.data.academicYearId !== undefined ? { academicYearId: parsed.data.academicYearId } : {}),
        ...(parsed.data.semesterId !== undefined ? { semesterId: parsed.data.semesterId } : {}),
        ...firstYearGroupUpdate,
        ...(parsed.data.academicSession !== undefined ? { academicSession: parsed.data.academicSession } : {}),
        ...(mergedPrefs !== undefined ? { notificationPrefs: mergedPrefs } : {}),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, current.id))
      .returning();

    res.set('Cache-Control', 'no-store');
    res.json({ profile: await serializeProfile(updated!) });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

// Secure avatar upload (PNG, JPG, WebP up to 3 MB, magic-byte verified)
router.post('/avatar', requireAuth, (req: AuthRequest, res) => {
  if (!verifySameOriginForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-origin request denied.' });
    return;
  }
  avatarUpload.single('avatar')(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      const msg =
        uploadErr instanceof Error ? uploadErr.message : 'Unable to upload profile picture.';
      res.status(400).json({ error: msg });
      return;
    }
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        res.status(400).json({ error: 'Please select an image file to upload.' });
        return;
      }
      const ext = AVATAR_MIME_EXT[file.mimetype];
      if (!ext || !hasValidImageMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Invalid image file. Upload a valid PNG, JPG, or WebP photo.' });
        return;
      }

      const optimized = await optimizeAvatarImage(file.buffer, file.mimetype);
      const filename = `${crypto.randomUUID()}${optimized.ext}`;
      const destination = path.resolve(AVATARS_DIR, filename);
      if (!destination.startsWith(AVATARS_DIR + path.sep)) {
        res.status(403).json({ error: 'Invalid destination path.' });
        return;
      }

      await db
        .insert(storedAvatars)
        .values({
          filename,
          mimeType: optimized.mimeType,
          dataBase64: optimized.buffer.toString('base64'),
          sizeBytes: optimized.buffer.length,
        })
        .onConflictDoNothing();

      try {
        fs.mkdirSync(AVATARS_DIR, { recursive: true });
        fs.writeFileSync(destination, optimized.buffer);
      } catch {
        // Disk is only a warm cache; PostgreSQL is the persistent source of truth.
      }

      const oldAvatar = req.profile!.avatarUrl;
      const newAvatarUrl = `/api/auth/avatars/${filename}`;

      const [updated] = await db
        .update(profiles)
        .set({ avatarUrl: newAvatarUrl, updatedAt: new Date() })
        .where(eq(profiles.id, req.profile!.id))
        .returning();

      await removeStoredAvatar(oldAvatar);

      res.set('Cache-Control', 'no-store');
      res.json({ profile: await serializeProfile(updated!) });
    } catch (error) {
      console.error('Avatar upload error:', error);
      res.status(500).json({ error: 'Unable to save your profile picture.' });
    }
  });
});

router.delete('/avatar', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const oldAvatar = req.profile!.avatarUrl;
    const [updated] = await db
      .update(profiles)
      .set({ avatarUrl: '', updatedAt: new Date() })
      .where(eq(profiles.id, req.profile!.id))
      .returning();

    await removeStoredAvatar(oldAvatar);
    res.set('Cache-Control', 'no-store');
    res.json({ profile: await serializeProfile(updated!) });
  } catch (error) {
    console.error('Avatar remove error:', error);
    res.status(500).json({ error: 'Unable to remove profile picture.' });
  }
});

router.get('/avatars/:filename', async (req, res) => {
  const rawName = String(req.params['filename'] ?? '');
  if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }

  const cacheHeader = rawName.startsWith('team-')
    ? 'public, max-age=86400, immutable'
    : 'private, max-age=3600';

  try {
    const [stored] = await db
      .select({
        mimeType: storedAvatars.mimeType,
        dataBase64: storedAvatars.dataBase64,
      })
      .from(storedAvatars)
      .where(eq(storedAvatars.filename, rawName))
      .limit(1);

    if (stored) {
      const buf = Buffer.from(stored.dataBase64, 'base64');
      res.setHeader('Content-Type', stored.mimeType || inferAvatarMime(rawName) || 'application/octet-stream');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', cacheHeader);
      res.send(buf);
      return;
    }
  } catch (error) {
    console.error('Stored avatar DB lookup error:', error);
  }

  const resolved = path.resolve(AVATARS_DIR, rawName);
  if (!resolved.startsWith(AVATARS_DIR + path.sep)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (!fs.existsSync(resolved)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).end();
    return;
  }

  // Legacy disk file found: opportunistically backfill into PostgreSQL so it survives future restarts.
  const mime = inferAvatarMime(rawName);
  if (mime) {
    try {
      const buf = fs.readFileSync(resolved);
      void db
        .insert(storedAvatars)
        .values({
          filename: rawName,
          mimeType: mime,
          dataBase64: buf.toString('base64'),
          sizeBytes: buf.length,
        })
        .onConflictDoNothing()
        .catch(() => {});
    } catch {
      // ignore backfill read error
    }
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheHeader);
  res.sendFile(resolved);
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128)
    .superRefine((val, ctx) => {
      const err = validatePasswordStrength(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }),
});

router.post('/change-password', authRecoveryRateLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const profile = req.profile!;
    if (!profile.passwordHash) {
      res.status(400).json({
        error: 'This account uses Google Sign-In. Manage your password directly in your Google Account.',
      });
      return;
    }

    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password details.' });
      return;
    }

    if (!verifyPassword(parsed.data.currentPassword, profile.passwordHash)) {
      res.status(401).json({ error: 'Your current password is incorrect.' });
      return;
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      res.status(400).json({ error: 'Please choose a new password different from your current one.' });
      return;
    }

    const [updated] = await db
      .update(profiles)
      .set({
        passwordHash: hashPassword(parsed.data.newPassword),
        tokenVersion: sql`${profiles.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, profile.id))
      .returning({ tokenVersion: profiles.tokenVersion });

    const nextSessionToken = signSessionToken({
      profileId: profile.id,
      email: profile.email,
      role: profile.role,
      tv: updated?.tokenVersion ?? (profile.tokenVersion ?? 0) + 1,
    });
    setSessionCookie(res, nextSessionToken);
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      sessionToken: nextSessionToken,
      message: 'Password updated successfully. Other active sessions were signed out.',
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Unable to update password right now.' });
  }
});

router.delete('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const profile = req.profile!;
    if (isFounderAccount(profile)) {
      await logAuditEntry({
        actorId: profile.id,
        actorRole: getActiveAccessRole(profile),
        action: 'access_denied',
        entityType: 'profile_delete',
        entityId: profile.id,
        details: { reason: 'founder_self_delete_blocked' },
        result: 'denied',
      });
      res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
      return;
    }
    await removeStoredAvatar(profile.avatarUrl);
    await db.delete(profiles).where(eq(profiles.id, profile.id));
    clearSessionCookie(res);
    res.json({ ok: true, message: 'Your account and personal data have been deleted.' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ error: 'Could not delete account.' });
  }
});

// ─── Authenticated User's Pending Admin Invitations ──────────────────────────
router.get('/invitations/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    const email = req.profile!.email.trim().toLowerCase();
    const rows = await db
      .select({
        id: adminInvitations.id,
        email: adminInvitations.email,
        targetRole: adminInvitations.targetRole,
        permissions: adminInvitations.permissions,
        status: adminInvitations.status,
        expiresAt: adminInvitations.expiresAt,
        createdAt: adminInvitations.createdAt,
        invitedById: adminInvitations.invitedById,
        invitedByName: profiles.fullName,
      })
      .from(adminInvitations)
      .leftJoin(profiles, eq(adminInvitations.invitedById, profiles.id))
      .where(
        and(
          eq(adminInvitations.email, email),
          eq(adminInvitations.status, 'pending'),
          gt(adminInvitations.expiresAt, new Date()),
        ),
      );
    res.set('Cache-Control', 'no-store');
    res.json({ invitations: rows });
  } catch (err) {
    console.error('Fetch my invitations error:', err);
    res.status(500).json({ error: 'Could not load invitations.' });
  }
});

router.post('/invitations/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid invitation ID.' });
      return;
    }
    const current = req.profile!;
    const currentEmail = current.email.trim().toLowerCase();

    const [inv] = await db
      .select()
      .from(adminInvitations)
      .where(eq(adminInvitations.id, id))
      .limit(1);

    if (!inv || inv.email.toLowerCase() !== currentEmail) {
      await logAuditEntry({
        actorId: current.id,
        actorRole: current.role,
        action: 'invitation_accept_denied',
        entityType: 'admin_invitation',
        entityId: id,
        result: 'denied',
      });
      res.status(404).json({ error: 'Invitation not found for your account.' });
      return;
    }
    if (!current.emailVerified) {
      await logAuditEntry({
        actorId: current.id,
        actorRole: current.role,
        action: 'invitation_accept_denied',
        entityType: 'admin_invitation',
        entityId: id,
        result: 'denied',
        details: { reason: 'email_not_verified' },
      });
      res.status(403).json({
        error: 'Please verify your email address before accepting an administrator invitation.',
      });
      return;
    }
    if (inv.status !== 'pending') {
      res.status(400).json({ error: 'This invitation is no longer active.' });
      return;
    }
    if (new Date(inv.expiresAt).getTime() <= Date.now()) {
      await db
        .update(adminInvitations)
        .set({ status: 'expired' })
        .where(eq(adminInvitations.id, inv.id));
      res.status(400).json({ error: 'This invitation has expired.' });
      return;
    }

    // Never allow an invitation to downgrade the Founder or Main Admin
    if (isFounderAccount(current) || current.role === 'super_admin') {
      res.status(400).json({ error: 'Main Admin account already holds full privileges.' });
      return;
    }

    const safeTargetRole =
      inv.targetRole === 'vice_admin' ? 'vice_admin' : 'assistant_admin';
    const effectivePerms = resolveEffectivePermissions(
      safeTargetRole,
      inv.permissions as Partial<AdminPermissions> | null,
      'active',
    );
    const now = new Date();

    const updatedProfile = await db.transaction(async (tx) => {
      await tx
        .update(adminInvitations)
        .set({ status: 'accepted', acceptedAt: now, acceptedById: current.id })
        .where(eq(adminInvitations.id, inv.id));

      const [row] = await tx
        .update(profiles)
        .set({
          role: safeTargetRole,
          accountStatus: 'active',
          permissions: effectivePerms,
          appointedById: inv.invitedById,
          appointedAt: now,
          lastActiveAt: now,
          tokenVersion: sql`${profiles.tokenVersion} + 1`,
          updatedAt: now,
        })
        .where(eq(profiles.id, current.id))
        .returning();

      await tx.delete(userRoles).where(eq(userRoles.profileId, current.id));
      await tx.insert(userRoles).values({
        profileId: current.id,
        role: safeTargetRole,
        assignedById: inv.invitedById,
      });

      return row;
    });

    await logAuditEntry({
      actorId: current.id,
      actorRole: safeTargetRole,
      action: 'invitation_accepted',
      entityType: 'admin_invitation',
      entityId: inv.id,
      result: 'success',
      details: { targetRole: safeTargetRole, invitedById: inv.invitedById },
    });

    if (inv.invitedById) {
      await notifyUserDirect({
        profileId: inv.invitedById,
        title: `${current.fullName} accepted admin role`,
        message: `${current.email} accepted the invitation and is now active as ${getRoleDisplayLabel(safeTargetRole)}.`,
        category: 'important_announcement',
        linkUrl: '/admin',
        senderRole: safeTargetRole,
        dedupeKey: `invite_accepted:${inv.id}`,
      });
    }

    const sessionToken = signSessionToken({
      profileId: current.id,
      email: current.email,
      role: safeTargetRole,
      tv: updatedProfile?.tokenVersion ?? (current.tokenVersion ?? 0) + 1,
    });
    setSessionCookie(res, sessionToken);
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      profile: updatedProfile ? await serializeProfile({ ...updatedProfile, role: safeTargetRole }) : null,
      sessionToken,
      message: `You are now active as ${getRoleDisplayLabel(safeTargetRole)}.`,
    });
  } catch (err) {
    console.error('Accept invitation error:', err);
    res.status(500).json({ error: 'Could not accept invitation.' });
  }
});

router.post('/invitations/:id/decline', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid invitation ID.' });
      return;
    }
    const current = req.profile!;
    const [inv] = await db
      .select()
      .from(adminInvitations)
      .where(eq(adminInvitations.id, id))
      .limit(1);

    if (!inv || inv.email.toLowerCase() !== current.email.trim().toLowerCase()) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }
    if (inv.status !== 'pending') {
      res.status(400).json({ error: 'This invitation is no longer active.' });
      return;
    }

    await db
      .update(adminInvitations)
      .set({ status: 'revoked' })
      .where(eq(adminInvitations.id, inv.id));

    await logAuditEntry({
      actorId: current.id,
      actorRole: current.role,
      action: 'invitation_declined',
      entityType: 'admin_invitation',
      entityId: inv.id,
      result: 'success',
      details: { targetRole: inv.targetRole },
    });

    res.json({ ok: true, message: 'Invitation declined.' });
  } catch (err) {
    console.error('Decline invitation error:', err);
    res.status(500).json({ error: 'Could not decline invitation.' });
  }
});

export default router;
