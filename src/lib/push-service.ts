import net from 'node:net';
import * as webpush from 'web-push';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  announcements,
  notificationBroadcasts,
  notifications,
  profiles,
  pushTokens,
  pushVapidKeys,
  studyMaterials,
} from '../db/schema.ts';
import { FIREBASE_PROJECT_ID } from './firebase-admin.ts';
import { getNotificationCategoryMeta, getSafeInternalUrl } from './notification-categories.ts';
import { getRoleDisplayLabel } from './rbac.ts';

export type FcmDeliveryStatus =
  | 'sent'
  | 'partial'
  | 'skipped_no_tokens'
  | 'unconfigured'
  | 'failed';

export interface WebPushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface BroadcastOptions {
  announcementId: number;
  triggeredById: number | null;
  senderRole?: string | null;
  force?: boolean;
}

export interface BroadcastResult {
  broadcastId: number | null;
  skippedDuplicate: boolean;
  totalEligibleUsers: number;
  inAppCreatedCount: number;
  totalTokensTargeted: number;
  fcmSentCount: number;
  fcmFailedCount: number;
  fcmPrunedCount: number;
  fcmStatus: FcmDeliveryStatus;
  errorSummary: string;
}

interface VapidKeyBundle {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let cachedVapidKeys: VapidKeyBundle | null = null;
let vapidInitPromise: Promise<VapidKeyBundle> | null = null;

function getDefaultVapidSubject(): string {
  const configured = (process.env['WEB_PUSH_SUBJECT'] || '').trim();
  if (configured && (configured.startsWith('mailto:') || configured.startsWith('https://'))) {
    return configured;
  }
  return 'mailto:support@campuslife.app';
}

function normalizeVapidKey(raw: string): string {
  return raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim()
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function isValidVapidKeyPair(publicKey: string, privateKey: string): boolean {
  const b64url = /^[A-Za-z0-9_-]+$/;
  if (!b64url.test(publicKey) || !b64url.test(privateKey)) return false;
  try {
    return (
      Buffer.from(publicKey, 'base64url').length === 65 &&
      Buffer.from(privateKey, 'base64url').length === 32
    );
  } catch {
    return false;
  }
}

/**
 * Loads VAPID keys from env (if explicitly configured and valid) or auto-generates and persists
 * a single cryptographic key pair in PostgreSQL so background Web Push works with zero setup.
 * Private key NEVER leaves the server.
 */
async function getOrCreateVapidKeys(): Promise<VapidKeyBundle> {
  const rawEnvPublic = process.env['WEB_PUSH_PUBLIC_KEY'] || '';
  const rawEnvPrivate = process.env['WEB_PUSH_PRIVATE_KEY'] || '';
  if (rawEnvPublic.trim() && rawEnvPrivate.trim()) {
    const envPublic = normalizeVapidKey(rawEnvPublic);
    const envPrivate = normalizeVapidKey(rawEnvPrivate);
    if (isValidVapidKeyPair(envPublic, envPrivate)) {
      const bundle: VapidKeyBundle = {
        publicKey: envPublic,
        privateKey: envPrivate,
        subject: getDefaultVapidSubject(),
      };
      webpush.setVapidDetails(bundle.subject, bundle.publicKey, bundle.privateKey);
      cachedVapidKeys = bundle;
      return bundle;
    }
    console.warn(
      'WEB_PUSH_PUBLIC_KEY/WEB_PUSH_PRIVATE_KEY env values are invalid (expected base64url P-256 keys: 65-byte public, 32-byte private). Falling back to auto-generated database VAPID key pair.',
    );
  }

  if (cachedVapidKeys && isValidVapidKeyPair(cachedVapidKeys.publicKey, cachedVapidKeys.privateKey)) {
    return cachedVapidKeys;
  }
  cachedVapidKeys = null;

  if (vapidInitPromise) {
    return vapidInitPromise;
  }

  vapidInitPromise = (async () => {
    try {
      const [existing] = await db
        .select({
          publicKey: pushVapidKeys.publicKey,
          privateKey: pushVapidKeys.privateKey,
          subject: pushVapidKeys.subject,
        })
        .from(pushVapidKeys)
        .where(eq(pushVapidKeys.keyName, 'default'))
        .limit(1);

      if (existing) {
        const pub = normalizeVapidKey(existing.publicKey);
        const priv = normalizeVapidKey(existing.privateKey);
        if (isValidVapidKeyPair(pub, priv)) {
          const validBundle: VapidKeyBundle = {
            publicKey: pub,
            privateKey: priv,
            subject: existing.subject || getDefaultVapidSubject(),
          };
          webpush.setVapidDetails(validBundle.subject, validBundle.publicKey, validBundle.privateKey);
          cachedVapidKeys = validBundle;
          return validBundle;
        }
        console.warn('Stored push_vapid_keys row was invalid; regenerating a fresh VAPID key pair.');
      }

      const generated = webpush.generateVAPIDKeys();
      const subject = getDefaultVapidSubject();

      await db
        .insert(pushVapidKeys)
        .values({
          keyName: 'default',
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
          subject,
        })
        .onConflictDoUpdate({
          target: pushVapidKeys.keyName,
          set: {
            publicKey: generated.publicKey,
            privateKey: generated.privateKey,
            subject,
          },
        });

      const bundle: VapidKeyBundle = {
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
        subject,
      };
      webpush.setVapidDetails(bundle.subject, bundle.publicKey, bundle.privateKey);
      cachedVapidKeys = bundle;
      return bundle;
    } finally {
      vapidInitPromise = null;
    }
  })();

  return vapidInitPromise;
}

/**
 * Validates that a browser push subscription endpoint is a safe public HTTPS URL
 * (blocks localhost, private IP ranges, and non-HTTPS schemes to prevent SSRF).
 */
export function isValidPushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }

  const ipType = net.isIP(host);
  if (ipType === 4) {
    const parts = host.split('.').map(Number);
    const [a = 0, b = 0] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return false;
    }
  } else if (ipType === 6) {
    if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return false;
    }
  }

  return true;
}

function userAllowsCategory(
  prefs: Record<string, unknown> | null | undefined,
  category: string,
): boolean {
  if (!prefs) return true;
  const meta = getNotificationCategoryMeta(category);
  const direct = prefs[meta.prefKey];
  if (typeof direct === 'boolean') return direct;
  if (category === 'admission_alert' || category === 'important_announcement') {
    return prefs['collegeAnnouncements'] !== false;
  }
  if (category === 'college_update') {
    return prefs['collegeAnnouncements'] !== false;
  }
  if (category === 'event_activity') {
    return prefs['examAnnouncements'] !== false;
  }
  return true;
}

export async function getPublicPushConfig() {
  try {
    const keys = await getOrCreateVapidKeys();
    return {
      vapidKeyConfigured: true,
      vapidKey: keys.publicKey,
      publicKey: keys.publicKey,
      mode: 'webpush' as const,
      projectId: FIREBASE_PROJECT_ID,
    };
  } catch (err) {
    console.error('Failed to load Web Push VAPID config:', err);
    return {
      vapidKeyConfigured: false,
      vapidKey: null,
      publicKey: null,
      mode: 'webpush' as const,
      projectId: FIREBASE_PROJECT_ID,
    };
  }
}

export async function getPublicFcmConfig() {
  return getPublicPushConfig();
}

function truncateBody(text: string, maxLen = 180): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function parseStoredSubscription(row: {
  token: string;
  subscriptionJson: string | null;
}): WebPushSubscriptionPayload | null {
  if (!row.subscriptionJson) return null;
  try {
    const parsed = JSON.parse(row.subscriptionJson) as WebPushSubscriptionPayload;
    if (
      parsed &&
      typeof parsed.endpoint === 'string' &&
      isValidPushEndpoint(parsed.endpoint) &&
      parsed.keys &&
      typeof parsed.keys.p256dh === 'string' &&
      typeof parsed.keys.auth === 'string' &&
      parsed.keys.p256dh.length >= 16 &&
      parsed.keys.auth.length >= 8
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function sendWebPushBatched(params: {
  tokens: { id: number; token: string; tokenType: string; subscriptionJson: string | null }[];
  title: string;
  body: string;
  category: string;
  priority: string;
  linkUrl: string;
  dedupeKey: string;
  announcementId?: number | null;
  senderRole?: string | null;
}) {
  const BATCH_SIZE = 50;
  let sentCount = 0;
  let failedCount = 0;
  let prunedCount = 0;
  const otherErrors: string[] = [];

  await getOrCreateVapidKeys();

  const meta = getNotificationCategoryMeta(params.category);
  const safeUrl = getSafeInternalUrl(params.linkUrl);
  const displayTitle = `${meta.emoji} ${params.title}`.slice(0, 120);
  const displayBody = truncateBody(params.body, 220);
  const isUrgent = params.priority === 'urgent' || params.category === 'urgent_alert';
  const now = new Date();

  const payloadString = JSON.stringify({
    notification: {
      title: displayTitle,
      body: displayBody,
      icon: '/pwa-192x192.png',
      badge: '/favicon.png',
      tag: params.dedupeKey,
    },
    data: {
      url: safeUrl,
      title: displayTitle,
      body: displayBody,
      category: params.category,
      priority: params.priority,
      dedupeKey: params.dedupeKey,
      announcementId: params.announcementId ? String(params.announcementId) : '',
      senderRole: params.senderRole ? getRoleDisplayLabel(params.senderRole) : '',
      playSound: '1',
      sentAt: now.toISOString(),
    },
  });

  const successTokenIds: number[] = [];
  const pruneTokenIds: { id: number; code: string }[] = [];
  const failTokenIds: { id: number; code: string }[] = [];

  for (let i = 0; i < params.tokens.length; i += BATCH_SIZE) {
    const batch = params.tokens.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (entry) => {
        const sub = parseStoredSubscription(entry);
        if (!sub) {
          failedCount++;
          prunedCount++;
          pruneTokenIds.push({ id: entry.id, code: 'invalid_subscription' });
          return;
        }

        try {
          await webpush.sendNotification(sub, payloadString, {
            TTL: 86400,
            urgency: isUrgent ? 'high' : 'normal',
          });
          sentCount++;
          successTokenIds.push(entry.id);
        } catch (err) {
          failedCount++;
          const statusCode = (err as { statusCode?: number })?.statusCode;
          const message = err instanceof Error ? err.message : String(err);

          if (statusCode === 404 || statusCode === 410) {
            prunedCount++;
            pruneTokenIds.push({ id: entry.id, code: `http_${statusCode}` });
          } else {
            if (otherErrors.length < 3) {
              otherErrors.push(statusCode ? `HTTP ${statusCode}: ${message}` : message);
            }
            failTokenIds.push({
              id: entry.id,
              code: statusCode ? `http_${statusCode}` : 'push_error',
            });
          }
        }
      }),
    );
  }

  // Persist device health metrics
  if (successTokenIds.length > 0) {
    await db
      .update(pushTokens)
      .set({
        lastSuccessAt: now,
        failureCount: 0,
        lastError: '',
        updatedAt: now,
      })
      .where(inArray(pushTokens.id, successTokenIds));
  }

  for (const pruned of pruneTokenIds) {
    await db
      .update(pushTokens)
      .set({
        isActive: false,
        failureCount: sql`${pushTokens.failureCount} + 1`,
        lastError: pruned.code.slice(0, 200),
        updatedAt: now,
      })
      .where(eq(pushTokens.id, pruned.id));
  }

  if (failTokenIds.length > 0) {
    const ids = failTokenIds.map((f) => f.id);
    await db
      .update(pushTokens)
      .set({
        failureCount: sql`${pushTokens.failureCount} + 1`,
        lastError: (failTokenIds[0]?.code || 'delivery_failed').slice(0, 200),
        updatedAt: now,
      })
      .where(inArray(pushTokens.id, ids));
  }

  let status: FcmDeliveryStatus = 'skipped_no_tokens';
  if (params.tokens.length === 0) {
    status = 'skipped_no_tokens';
  } else if (sentCount > 0 && failedCount === 0) {
    status = 'sent';
  } else if (sentCount > 0 && failedCount > 0) {
    status = 'partial';
  } else {
    status = 'failed';
  }

  return {
    sentCount,
    failedCount,
    prunedCount,
    status,
    errorSummary: otherErrors.join(' | ').slice(0, 400),
  };
}

/**
 * Broadcasts an announcement to eligible users in PostgreSQL (in-app notifications)
 * AND sends real encrypted Standard Web Push notifications (RFC 8292) to all subscribed devices.
 * Guaranteed deduplicated per announcement unless force=true.
 */
export async function broadcastAnnouncementNotification(
  options: BroadcastOptions,
): Promise<BroadcastResult> {
  const [ann] = await db
    .select()
    .from(announcements)
    .where(eq(announcements.id, options.announcementId))
    .limit(1);

  if (!ann) {
    return {
      broadcastId: null,
      skippedDuplicate: false,
      totalEligibleUsers: 0,
      inAppCreatedCount: 0,
      totalTokensTargeted: 0,
      fcmSentCount: 0,
      fcmFailedCount: 0,
      fcmPrunedCount: 0,
      fcmStatus: 'failed',
      errorSummary: 'Announcement not found.',
    };
  }

  const dedupeKey = options.force
    ? `announcement:${ann.id}:resend:${Date.now()}`
    : `announcement:${ann.id}`;

  if (!options.force) {
    const [existing] = await db
      .select({ id: notificationBroadcasts.id })
      .from(notificationBroadcasts)
      .where(eq(notificationBroadcasts.dedupeKey, dedupeKey))
      .limit(1);
    if (existing) {
      return {
        broadcastId: existing.id,
        skippedDuplicate: true,
        totalEligibleUsers: 0,
        inAppCreatedCount: 0,
        totalTokensTargeted: 0,
        fcmSentCount: 0,
        fcmFailedCount: 0,
        fcmPrunedCount: 0,
        fcmStatus: 'skipped_no_tokens',
        errorSummary: 'Already broadcast for this announcement.',
      };
    }
  }

  const isAllUsers = ann.sendToAllUsers || ann.category === 'admission_alert';
  const hasAcademicFilters = Boolean(
    ann.universityId || ann.courseId || ann.branchId || ann.academicYearId || ann.semesterId,
  );
  const audienceScope = isAllUsers
    ? 'all_users'
    : hasAcademicFilters
      ? 'targeted'
      : 'students_all';

  const conds = [];
  if (!isAllUsers) {
    conds.push(eq(profiles.role, 'student'));
    if (ann.universityId) conds.push(eq(profiles.universityId, ann.universityId));
    if (ann.courseId) conds.push(eq(profiles.courseId, ann.courseId));
    if (ann.branchId) conds.push(eq(profiles.branchId, ann.branchId));
    if (ann.academicYearId) conds.push(eq(profiles.academicYearId, ann.academicYearId));
    if (ann.semesterId) conds.push(eq(profiles.semesterId, ann.semesterId));
  }

  const allMatchingProfiles = conds.length
    ? await db
        .select({
          id: profiles.id,
          notificationPrefs: profiles.notificationPrefs,
        })
        .from(profiles)
        .where(and(...conds))
    : await db
        .select({
          id: profiles.id,
          notificationPrefs: profiles.notificationPrefs,
        })
        .from(profiles);

  const eligibleProfiles = allMatchingProfiles.filter((p) =>
    userAllowsCategory(p.notificationPrefs as Record<string, unknown> | null, ann.category),
  );
  const pushEnabledIds = eligibleProfiles
    .filter((p) => {
      const prefs = p.notificationPrefs as Record<string, unknown> | null;
      return !prefs || prefs['browserPush'] !== false || ann.category === 'urgent_alert';
    })
    .map((p) => p.id);

  let broadcastRow;
  try {
    const [inserted] = await db
      .insert(notificationBroadcasts)
      .values({
        announcementId: ann.id,
        triggeredById: options.triggeredById,
        title: ann.title,
        body: truncateBody(ann.body, 220),
        category: ann.category,
        priority: ann.priority || 'normal',
        audienceScope,
        dedupeKey,
        totalEligibleUsers: eligibleProfiles.length,
        fcmStatus: 'pending',
      })
      .returning();
    broadcastRow = inserted;
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === '23505') {
      return {
        broadcastId: null,
        skippedDuplicate: true,
        totalEligibleUsers: 0,
        inAppCreatedCount: 0,
        totalTokensTargeted: 0,
        fcmSentCount: 0,
        fcmFailedCount: 0,
        fcmPrunedCount: 0,
        fcmStatus: 'skipped_no_tokens',
        errorSummary: 'Duplicate broadcast prevented.',
      };
    }
    throw err;
  }

  const linkUrl = `/announcements/${ann.id}`;
  const effectiveSenderRole = options.senderRole || ann.senderRole || null;
  let inAppCreatedCount = 0;

  if (eligibleProfiles.length > 0) {
    const insertedNotifs = await db
      .insert(notifications)
      .values(
        eligibleProfiles.map((p) => ({
          profileId: p.id,
          announcementId: ann.id,
          title: ann.title,
          message: truncateBody(ann.body, 220),
          category: ann.category,
          priority: ann.priority || 'normal',
          senderRole: effectiveSenderRole,
          linkUrl,
          dedupeKey: `announcement:${ann.id}`,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id });
    inAppCreatedCount = insertedNotifs.length;
  }

  const targetTokens =
    pushEnabledIds.length > 0
      ? await db
          .select({
            id: pushTokens.id,
            token: pushTokens.token,
            tokenType: pushTokens.tokenType,
            subscriptionJson: pushTokens.subscriptionJson,
          })
          .from(pushTokens)
          .where(and(eq(pushTokens.isActive, true), inArray(pushTokens.profileId, pushEnabledIds)))
      : [];

  let pushResult = {
    sentCount: 0,
    failedCount: 0,
    prunedCount: 0,
    status: 'skipped_no_tokens' as FcmDeliveryStatus,
    errorSummary:
      targetTokens.length === 0
        ? 'No active push devices subscribed yet.'
        : '',
  };

  if (targetTokens.length > 0) {
    pushResult = await sendWebPushBatched({
      tokens: targetTokens,
      title: ann.title,
      body: ann.body,
      category: ann.category,
      priority: ann.priority || 'normal',
      linkUrl,
      dedupeKey: `announcement:${ann.id}`,
      announcementId: ann.id,
      senderRole: effectiveSenderRole,
    });
  }

  const completedAt = new Date();
  await db
    .update(notificationBroadcasts)
    .set({
      inAppCreatedCount,
      totalTokensTargeted: targetTokens.length,
      fcmSentCount: pushResult.sentCount,
      fcmFailedCount: pushResult.failedCount,
      fcmPrunedCount: pushResult.prunedCount,
      fcmStatus: pushResult.status,
      errorSummary: pushResult.errorSummary,
      completedAt,
    })
    .where(eq(notificationBroadcasts.id, broadcastRow!.id));

  await db
    .update(announcements)
    .set({ notificationSentAt: completedAt })
    .where(eq(announcements.id, ann.id));

  return {
    broadcastId: broadcastRow!.id,
    skippedDuplicate: false,
    totalEligibleUsers: eligibleProfiles.length,
    inAppCreatedCount,
    totalTokensTargeted: targetTokens.length,
    fcmSentCount: pushResult.sentCount,
    fcmFailedCount: pushResult.failedCount,
    fcmPrunedCount: pushResult.prunedCount,
    fcmStatus: pushResult.status,
    errorSummary: pushResult.errorSummary,
  };
}

/**
 * Sends a real encrypted Web Push test notification ONLY to the requesting admin's own devices.
 */
export async function sendTestPushToUser(profileId: number) {
  const userTokens = await db
    .select({
      id: pushTokens.id,
      token: pushTokens.token,
      tokenType: pushTokens.tokenType,
      subscriptionJson: pushTokens.subscriptionJson,
    })
    .from(pushTokens)
    .where(and(eq(pushTokens.profileId, profileId), eq(pushTokens.isActive, true)));

  const dedupeKey = `test:${profileId}:${Date.now()}`;

  await db.insert(notifications).values({
    profileId,
    title: 'Campus Life Push Test',
    message:
      userTokens.length > 0
        ? `Sent real Web Push test notification to ${userTokens.length} subscribed device(s).`
        : 'In-app test created. Enable Push Alerts on this device first to test background push.',
    category: 'important_announcement',
    priority: 'normal',
    linkUrl: '/notifications',
    dedupeKey,
  });

  if (userTokens.length === 0) {
    return {
      totalTokensTargeted: 0,
      fcmSentCount: 0,
      fcmFailedCount: 0,
      fcmPrunedCount: 0,
      fcmStatus: 'skipped_no_tokens' as FcmDeliveryStatus,
      errorSummary:
        'No active push device found for your account yet. Click "Enable Push Alerts" on the Notifications page first.',
    };
  }

  const res = await sendWebPushBatched({
    tokens: userTokens,
    title: 'Campus Life Test Alert',
    body: 'Your background push notifications and alert sound are working!',
    category: 'important_announcement',
    priority: 'normal',
    linkUrl: '/notifications',
    dedupeKey,
  });

  return {
    totalTokensTargeted: userTokens.length,
    fcmSentCount: res.sentCount,
    fcmFailedCount: res.failedCount,
    fcmPrunedCount: res.prunedCount,
    fcmStatus: res.status,
    errorSummary: res.errorSummary,
  };
}

/**
 * Broadcasts a newly published academic PDF/study material to relevant students
 * using existing Standard Web Push + in-app notifications with deduplication.
 */
export async function broadcastMaterialPublishedNotification(options: {
  materialId: number;
  triggeredById: number | null;
  senderRole?: string | null;
}): Promise<BroadcastResult> {
  const [mat] = await db
    .select()
    .from(studyMaterials)
    .where(eq(studyMaterials.id, options.materialId))
    .limit(1);

  if (!mat || mat.publicationStatus !== 'published') {
    return {
      broadcastId: null,
      skippedDuplicate: false,
      totalEligibleUsers: 0,
      inAppCreatedCount: 0,
      totalTokensTargeted: 0,
      fcmSentCount: 0,
      fcmFailedCount: 0,
      fcmPrunedCount: 0,
      fcmStatus: 'failed',
      errorSummary: 'Material not found or not published.',
    };
  }

  const dedupeKey = `pdf:${mat.id}`;
  const [existing] = await db
    .select({ id: notificationBroadcasts.id })
    .from(notificationBroadcasts)
    .where(eq(notificationBroadcasts.dedupeKey, dedupeKey))
    .limit(1);

  if (existing) {
    return {
      broadcastId: existing.id,
      skippedDuplicate: true,
      totalEligibleUsers: 0,
      inAppCreatedCount: 0,
      totalTokensTargeted: 0,
      fcmSentCount: 0,
      fcmFailedCount: 0,
      fcmPrunedCount: 0,
      fcmStatus: 'skipped_no_tokens',
      errorSummary: 'Already broadcast for this PDF.',
    };
  }

  const conds = [eq(profiles.universityId, mat.universityId)];
  if (mat.courseId) conds.push(eq(profiles.courseId, mat.courseId));
  if (mat.semesterId) conds.push(eq(profiles.semesterId, mat.semesterId));
  if (mat.branchId) conds.push(eq(profiles.branchId, mat.branchId));

  const matchingProfiles = await db
    .select({ id: profiles.id, notificationPrefs: profiles.notificationPrefs })
    .from(profiles)
    .where(and(...conds));

  const eligibleProfiles = matchingProfiles.filter((p) => {
    const prefs = p.notificationPrefs as Record<string, unknown> | null;
    if (!prefs) return true;
    if (mat.materialType === 'syllabus' && prefs['syllabusUpdates'] === false) return false;
    if (mat.materialType !== 'syllabus' && prefs['newMaterials'] === false) return false;
    return true;
  });

  const shortDesc = truncateBody(
    mat.description || `New ${mat.materialType.replace('_', ' ')} PDF is now available to view and download.`,
    200,
  );
  const linkUrl = '/materials';
  const category = 'college_update';
  const senderRole = options.senderRole || null;

  let broadcastRow;
  try {
    const [inserted] = await db
      .insert(notificationBroadcasts)
      .values({
        announcementId: null,
        triggeredById: options.triggeredById,
        title: `New PDF: ${mat.title}`,
        body: shortDesc,
        category,
        priority: 'normal',
        audienceScope: 'targeted',
        dedupeKey,
        totalEligibleUsers: eligibleProfiles.length,
        fcmStatus: 'pending',
      })
      .returning();
    broadcastRow = inserted;
  } catch (err) {
    if ((err as { code?: string })?.code === '23505') {
      return {
        broadcastId: null,
        skippedDuplicate: true,
        totalEligibleUsers: 0,
        inAppCreatedCount: 0,
        totalTokensTargeted: 0,
        fcmSentCount: 0,
        fcmFailedCount: 0,
        fcmPrunedCount: 0,
        fcmStatus: 'skipped_no_tokens',
        errorSummary: 'Duplicate PDF broadcast prevented.',
      };
    }
    throw err;
  }

  let inAppCreatedCount = 0;
  if (eligibleProfiles.length > 0) {
    const insertedNotifs = await db
      .insert(notifications)
      .values(
        eligibleProfiles.map((p) => ({
          profileId: p.id,
          announcementId: null,
          title: `New PDF: ${mat.title}`,
          message: shortDesc,
          category,
          priority: 'normal',
          senderRole,
          linkUrl,
          dedupeKey,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id });
    inAppCreatedCount = insertedNotifs.length;
  }

  const pushEnabledIds = eligibleProfiles
    .filter((p) => (p.notificationPrefs as Record<string, unknown> | null)?.['browserPush'] !== false)
    .map((p) => p.id);

  const targetTokens =
    pushEnabledIds.length > 0
      ? await db
          .select({
            id: pushTokens.id,
            token: pushTokens.token,
            tokenType: pushTokens.tokenType,
            subscriptionJson: pushTokens.subscriptionJson,
          })
          .from(pushTokens)
          .where(and(eq(pushTokens.isActive, true), inArray(pushTokens.profileId, pushEnabledIds)))
      : [];

  let pushResult = {
    sentCount: 0,
    failedCount: 0,
    prunedCount: 0,
    status: 'skipped_no_tokens' as FcmDeliveryStatus,
    errorSummary: targetTokens.length === 0 ? 'No active push devices subscribed yet.' : '',
  };

  if (targetTokens.length > 0) {
    pushResult = await sendWebPushBatched({
      tokens: targetTokens,
      title: `New PDF: ${mat.title}`,
      body: shortDesc,
      category,
      priority: 'normal',
      linkUrl,
      dedupeKey,
      senderRole,
    });
  }

  await db
    .update(notificationBroadcasts)
    .set({
      inAppCreatedCount,
      totalTokensTargeted: targetTokens.length,
      fcmSentCount: pushResult.sentCount,
      fcmFailedCount: pushResult.failedCount,
      fcmPrunedCount: pushResult.prunedCount,
      fcmStatus: pushResult.status,
      errorSummary: pushResult.errorSummary,
      completedAt: new Date(),
    })
    .where(eq(notificationBroadcasts.id, broadcastRow!.id));

  return {
    broadcastId: broadcastRow!.id,
    skippedDuplicate: false,
    totalEligibleUsers: eligibleProfiles.length,
    inAppCreatedCount,
    totalTokensTargeted: targetTokens.length,
    fcmSentCount: pushResult.sentCount,
    fcmFailedCount: pushResult.failedCount,
    fcmPrunedCount: pushResult.prunedCount,
    fcmStatus: pushResult.status,
    errorSummary: pushResult.errorSummary,
  };
}

/**
 * Sends a targeted in-app + Web Push notification to a single user
 * (used for admin invitations, approval/rejection updates, and role changes).
 */
export async function notifyUserDirect(params: {
  profileId: number;
  title: string;
  message: string;
  category?: string;
  priority?: 'normal' | 'important' | 'urgent';
  linkUrl?: string;
  senderRole?: string | null;
  dedupeKey?: string;
}): Promise<void> {
  try {
    const category = params.category || 'important_announcement';
    const priority = params.priority || 'important';
    const linkUrl = getSafeInternalUrl(params.linkUrl || '/notifications');
    const dedupeKey = params.dedupeKey || `direct:${params.profileId}:${Date.now()}`;

    await db
      .insert(notifications)
      .values({
        profileId: params.profileId,
        announcementId: null,
        title: params.title.slice(0, 140),
        message: truncateBody(params.message, 240),
        category,
        priority,
        senderRole: params.senderRole || null,
        linkUrl,
        dedupeKey,
      })
      .onConflictDoNothing();

    const userTokens = await db
      .select({
        id: pushTokens.id,
        token: pushTokens.token,
        tokenType: pushTokens.tokenType,
        subscriptionJson: pushTokens.subscriptionJson,
      })
      .from(pushTokens)
      .where(and(eq(pushTokens.profileId, params.profileId), eq(pushTokens.isActive, true)));

    if (userTokens.length > 0) {
      await sendWebPushBatched({
        tokens: userTokens,
        title: params.title,
        body: params.message,
        category,
        priority,
        linkUrl,
        dedupeKey,
        senderRole: params.senderRole || null,
      });
    }
  } catch (err) {
    console.error('Direct user notification failed:', err);
  }
}
