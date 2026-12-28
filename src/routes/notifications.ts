import { Router } from 'express';
import { and, desc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { announcements, notifications, profiles, pushTokens } from '../db/schema.ts';
import {
  ADMIN_ROLES,
  getActiveAccessRole,
  requireAuth,
  verifySameOriginForCookieMutation,
  type AuthRequest,
  type ProfileRow,
} from '../middleware/auth.ts';
import { getPublicPushConfig, isValidPushEndpoint } from '../lib/push-service.ts';

const router = Router();

function buildAnnouncementScopeConditions(profile: ProfileRow): SQL[] {
  const conditions: SQL[] = [eq(announcements.publicationStatus, 'published')];

  // Global / Send-to-All / Admission Alert announcements are always visible to all registered users
  const audienceOrGlobal: SQL[] = [
    eq(announcements.sendToAllUsers, true),
    eq(announcements.category, 'admission_alert'),
  ];

  const scopedConds: SQL[] = [];
  if (profile.universityId) {
    scopedConds.push(
      or(isNull(announcements.universityId), eq(announcements.universityId, profile.universityId))!,
    );
  } else {
    scopedConds.push(isNull(announcements.universityId));
  }
  if (profile.collegeId) {
    scopedConds.push(
      or(isNull(announcements.collegeId), eq(announcements.collegeId, profile.collegeId))!,
    );
  } else {
    scopedConds.push(isNull(announcements.collegeId));
  }
  if (profile.courseId) {
    scopedConds.push(
      or(isNull(announcements.courseId), eq(announcements.courseId, profile.courseId))!,
    );
  } else {
    scopedConds.push(isNull(announcements.courseId));
  }
  if (profile.branchId) {
    scopedConds.push(
      or(isNull(announcements.branchId), eq(announcements.branchId, profile.branchId))!,
    );
  } else {
    scopedConds.push(isNull(announcements.branchId));
  }
  if (profile.semesterId) {
    scopedConds.push(
      or(isNull(announcements.semesterId), eq(announcements.semesterId, profile.semesterId))!,
    );
  } else {
    scopedConds.push(isNull(announcements.semesterId));
  }

  conditions.push(or(...audienceOrGlobal, and(...scopedConds)!)!);
  return conditions;
}

// Public-safe Web Push client configuration (auto-generated on server; NEVER returns private key)
router.get('/notifications/config', requireAuth, async (_req, res) => {
  const cfg = await getPublicPushConfig();
  res.set('Cache-Control', 'no-store');
  res.json({
    projectId: cfg.projectId,
    publicKey: cfg.publicKey,
    vapidKey: cfg.publicKey,
    vapidKeyConfigured: cfg.vapidKeyConfigured,
    mode: cfg.mode,
  });
});

// Lightweight unread badge count endpoint
router.get('/notifications/unread-count', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.profileId, req.profile!.id), eq(notifications.isRead, false)));
    res.set('Cache-Control', 'no-store');
    res.json({ unreadCount: row?.count ?? 0 });
  } catch (error) {
    console.error('Unread count error:', error);
    res.status(500).json({ error: 'Unable to fetch unread count.' });
  }
});

// Notification history + scoped announcements
router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const category = String(req.query['category'] ?? '').trim();
    const unreadOnly = req.query['unreadOnly'] === 'true';

    const notifConds: SQL[] = [eq(notifications.profileId, profile.id)];
    if (category && category !== 'all') {
      if (category === 'unread') {
        notifConds.push(eq(notifications.isRead, false));
      } else if (category === 'announcements' || category === 'important_announcement') {
        notifConds.push(
          inArray(notifications.category, [
            'important_announcement',
            'academic_notice',
            'new_material',
            'admission_alert',
          ]),
        );
      } else if (category === 'exams' || category === 'exam_schedule') {
        notifConds.push(eq(notifications.category, 'exam_schedule'));
      } else if (category === 'college_events' || category === 'events' || category === 'event_activity') {
        notifConds.push(eq(notifications.category, 'event_activity'));
      } else if (category === 'app_updates' || category === 'college_update') {
        notifConds.push(
          inArray(notifications.category, [
            'app_update',
            'college_update',
            'college_announcement',
            'syllabus_update',
          ]),
        );
      } else if (category === 'urgent' || category === 'urgent_alert') {
        notifConds.push(or(eq(notifications.category, 'urgent_alert'), eq(notifications.priority, 'urgent'))!);
      } else {
        notifConds.push(eq(notifications.category, category));
      }
    }
    if (unreadOnly) {
      notifConds.push(eq(notifications.isRead, false));
    }

    const [notifRows, annRows, unreadRes, tokenRes] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(and(...notifConds))
        .orderBy(desc(notifications.createdAt))
        .limit(100),
      db
        .select()
        .from(announcements)
        .where(and(...buildAnnouncementScopeConditions(profile)))
        .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
        .limit(40),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.profileId, profile.id), eq(notifications.isRead, false))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(pushTokens)
        .where(and(eq(pushTokens.profileId, profile.id), eq(pushTokens.isActive, true))),
    ]);

    res.set('Cache-Control', 'no-store');
    res.json({
      notifications: notifRows,
      announcements: annRows,
      unreadCount: unreadRes[0]?.count ?? 0,
      activeDeviceCount: tokenRes[0]?.count ?? 0,
    });
  } catch (error) {
    console.error('Notifications error:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

// Secure Web Push subscription registration / refresh
const registerSubscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string().trim().min(16).max(2048),
    expirationTime: z.number().nullable().optional(),
    keys: z.object({
      p256dh: z.string().trim().min(16).max(512),
      auth: z.string().trim().min(8).max(256),
    }),
  }),
  platform: z.enum(['web', 'android', 'desktop', 'ios']).default('web'),
  deviceLabel: z.string().trim().max(120).optional(),
  permissionStatus: z.enum(['granted', 'denied', 'default']).default('granted'),
});

router.post('/notifications/tokens', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const parsed = registerSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid push notification subscription payload.' });
      return;
    }

    const endpoint = parsed.data.subscription.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({ error: 'Push subscription endpoint must be a valid HTTPS URL.' });
      return;
    }

    const userId = req.profile!.id;
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 300);
    const now = new Date();
    const subscriptionJson = JSON.stringify({
      endpoint,
      expirationTime: parsed.data.subscription.expirationTime ?? null,
      keys: {
        p256dh: parsed.data.subscription.keys.p256dh,
        auth: parsed.data.subscription.keys.auth,
      },
    });

    // Upsert by unique endpoint so switching accounts on the same device reassigns securely
    await db
      .insert(pushTokens)
      .values({
        profileId: userId,
        token: endpoint,
        tokenType: 'webpush',
        subscriptionJson,
        platform: parsed.data.platform,
        deviceLabel: parsed.data.deviceLabel || parsed.data.platform,
        userAgent: ua,
        isActive: true,
        permissionStatus: parsed.data.permissionStatus,
        lastSeenAt: now,
        failureCount: 0,
        lastError: '',
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: pushTokens.token,
        set: {
          profileId: userId,
          tokenType: 'webpush',
          subscriptionJson,
          platform: parsed.data.platform,
          deviceLabel: parsed.data.deviceLabel || parsed.data.platform,
          userAgent: ua,
          isActive: true,
          permissionStatus: parsed.data.permissionStatus,
          lastSeenAt: now,
          failureCount: 0,
          lastError: '',
          updatedAt: now,
        },
      });

    // Enable browserPush preference automatically when a real token is registered
    const existingPrefs = (req.profile!.notificationPrefs ?? {}) as Record<string, unknown>;
    await db
      .update(profiles)
      .set({
        notificationPrefs: {
          newMaterials: existingPrefs['newMaterials'] !== false,
          examAnnouncements: existingPrefs['examAnnouncements'] !== false,
          examReminders: existingPrefs['examReminders'] !== false,
          syllabusUpdates: existingPrefs['syllabusUpdates'] !== false,
          collegeAnnouncements: existingPrefs['collegeAnnouncements'] !== false,
          admissionAlerts: existingPrefs['admissionAlerts'] !== false,
          importantAnnouncements: existingPrefs['importantAnnouncements'] !== false,
          collegeUpdates: existingPrefs['collegeUpdates'] !== false,
          eventsActivities: existingPrefs['eventsActivities'] !== false,
          urgentAlerts: existingPrefs['urgentAlerts'] !== false,
          assignmentReminders: existingPrefs['assignmentReminders'] !== false,
          placementUpdates: existingPrefs['placementUpdates'] !== false,
          scholarshipAlerts: existingPrefs['scholarshipAlerts'] !== false,
          notificationSound: existingPrefs['notificationSound'] !== false,
          browserPush: true,
        },
        updatedAt: now,
      })
      .where(eq(profiles.id, userId));

    res.json({ ok: true });
  } catch (error) {
    console.error('Register push token error:', error);
    res.status(500).json({ error: 'Unable to save push notification token.' });
  }
});

// Deactivate device push token (logout or user disables push)
router.delete('/notifications/tokens', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (token) {
      await db
        .update(pushTokens)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(pushTokens.profileId, req.profile!.id), eq(pushTokens.token, token)));
    } else {
      await db
        .update(pushTokens)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(pushTokens.profileId, req.profile!.id));
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Deactivate push token error:', error);
    res.status(500).json({ error: 'Could not disable push notifications.' });
  }
});

// Mark single notification as read
router.post('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.profileId, req.profile!.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not mark notification as read.' });
  }
});

// Mark notification sound played to prevent duplicate chimes across reloads/tabs
router.post('/notifications/:id/sound-played', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await db
      .update(notifications)
      .set({ soundPlayed: true })
      .where(and(eq(notifications.id, id), eq(notifications.profileId, req.profile!.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not update notification state.' });
  }
});

// Mark all notifications as read
router.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.profileId, req.profile!.id), eq(notifications.isRead, false)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not mark notifications as read.' });
  }
});

// Delete a single notification owned by the authenticated user
router.delete('/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    const deleted = await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.profileId, req.profile!.id)))
      .returning({ id: notifications.id });

    if (!deleted[0]) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    const [unreadRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.profileId, req.profile!.id), eq(notifications.isRead, false)));

    res.json({ ok: true, unreadCount: unreadRow?.count ?? 0 });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Could not delete notification.' });
  }
});

// Single announcement detail (opened when tapping a push notification or announcement card)
router.get('/announcements/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }
    const profile = req.profile!;
    const isAdmin = ADMIN_ROLES.includes(getActiveAccessRole(profile));

    const rows = isAdmin
      ? await db.select().from(announcements).where(eq(announcements.id, id)).limit(1)
      : await db
          .select()
          .from(announcements)
          .where(and(eq(announcements.id, id), ...buildAnnouncementScopeConditions(profile)))
          .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Announcement not found or unavailable.' });
      return;
    }

    // Automatically mark related notification as read for this user when opened
    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(
        and(
          eq(notifications.profileId, profile.id),
          eq(notifications.announcementId, id),
          eq(notifications.isRead, false),
        ),
      );

    res.json({ announcement: rows[0] });
  } catch (error) {
    console.error('Announcement detail error:', error);
    res.status(500).json({ error: 'Unable to load announcement.' });
  }
});

export default router;
