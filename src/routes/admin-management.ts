import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicYears,
  adminInvitations,
  announcements,
  auditLogs,
  branches,
  courses,
  importantQuestions,
  previousYearPapers,
  profiles,
  semesters,
  studyMaterials,
  subjects,
  teamMembers,
  universities,
  userRoles,
} from '../db/schema.ts';
import { isValidSafeUrl, sha256Hex } from '../lib/auth-security.ts';
import {
  broadcastMaterialPublishedNotification,
  notifyUserDirect,
} from '../lib/push-service.ts';
import {
  ADMIN_MODULE_KEYS,
  ALL_ADMIN_ROLES,
  FOUNDER_PROTECTED_MESSAGE,
  getAdminLevel,
  getEnabledModuleKeys,
  getRoleDisplayLabel,
  hasModuleAccess,
  isAssistantAdminRole,
  isCategoryAllowed,
  isFounderAccount,
  isMainAdminRole,
  isPendingStatus,
  isViceAdminRole,
  normalizeRole,
  PDF_CATEGORIES,
  resolveEffectivePermissions,
  type AdminModuleKey,
  type AdminPermissions,
} from '../lib/rbac.ts';
import {
  getActiveAccessRole,
  logAuditEntry,
  requireFounder,
  requireMainAdmin,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';

const router = Router();
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

function removeUploadedFile(fileUrl?: string | null): void {
  if (!fileUrl || !fileUrl.startsWith('/api/files/')) return;
  const filename = path.basename(fileUrl.replace('/api/files/', ''));
  if (!filename || filename === '.' || filename === '..') return;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // ignore cleanup failure
  }
}

const moduleFlagsSchema = z.object({
  enabled: z.boolean(),
  canView: z.boolean().optional(),
  canCreate: z.boolean().optional(),
  canEdit: z.boolean().optional(),
  canDelete: z.boolean().optional(),
});

const permissionsSchema = z.object({
  canUploadPdfs: z.boolean().optional(),
  canManageAcademic: z.boolean().optional(),
  canManagePermissions: z.boolean().optional(),
  canPublishDirectly: z.boolean().optional(),
  canApproveContent: z.boolean().optional(),
  canDeletePublished: z.boolean().optional(),
  canSendNotifications: z.boolean().optional(),
  canManageNotices: z.boolean().optional(),
  assignedCategories: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  modules: z
    .object({
      syllabus: moduleFlagsSchema.optional(),
      notes_materials: moduleFlagsSchema.optional(),
      important_questions: moduleFlagsSchema.optional(),
      put_pdfs: moduleFlagsSchema.optional(),
      pyq_pdfs: moduleFlagsSchema.optional(),
      subjects_semesters: moduleFlagsSchema.optional(),
    })
    .optional(),
});

// ─── Admin Management Overview (Main Admin & Vice Admin only) ────────────────
router.get(
  '/management/overview',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const callerRole = getActiveAccessRole(req.profile!);
      const callerIsMain = isMainAdminRole(callerRole);

      const adminProfiles = await db
        .select({
          id: profiles.id,
          role: profiles.role,
          accountStatus: profiles.accountStatus,
          permissions: profiles.permissions,
        })
        .from(profiles)
        .where(inArray(profiles.role, ALL_ADMIN_ROLES));

      let totalViceAdmins = 0;
      let totalAssistantAdmins = 0;
      let activeAssistantAdmins = 0;
      let totalAdmins = 0;
      let totalAssignedResponsibilities = 0;
      const assignedModuleSet = new Set<AdminModuleKey>();

      for (const p of adminProfiles) {
        totalAdmins++;
        const isActive = !p.accountStatus || p.accountStatus === 'active';
        if (isViceAdminRole(p.role)) {
          totalViceAdmins++;
        } else if (isAssistantAdminRole(p.role)) {
          totalAssistantAdmins++;
          if (isActive) activeAssistantAdmins++;
        }
        if (isActive && !isMainAdminRole(p.role)) {
          const eff = resolveEffectivePermissions(
            p.role,
            p.permissions as Partial<AdminPermissions> | null,
            p.accountStatus,
          );
          const enabledKeys = getEnabledModuleKeys(eff);
          totalAssignedResponsibilities += enabledKeys.length;
          for (const key of enabledKeys) assignedModuleSet.add(key);
        }
      }

      const [
        pendingMatRes,
        pendingAnnRes,
        pendingQRes,
        pendingPyqRes,
        publishedNoticesRes,
        pendingInvitesRes,
      ] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(studyMaterials)
          .where(inArray(studyMaterials.publicationStatus, ['pending_approval', 'pending_review'])),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(announcements)
          .where(inArray(announcements.publicationStatus, ['pending_approval', 'pending_review'])),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(importantQuestions)
          .where(inArray(importantQuestions.publicationStatus, ['pending_approval', 'pending_review'])),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(previousYearPapers)
          .where(inArray(previousYearPapers.publicationStatus, ['pending_approval', 'pending_review'])),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(announcements)
          .where(eq(announcements.publicationStatus, 'published')),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(adminInvitations)
          .where(eq(adminInvitations.status, 'pending')),
      ]);

      // Main Admin sees all recent activities; Vice Admin sees own + Assistant Admin activities only
      const activityQuery = db
        .select({
          id: auditLogs.id,
          actorId: auditLogs.actorId,
          actorRole: auditLogs.actorRole,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          entityId: auditLogs.entityId,
          result: auditLogs.result,
          details: auditLogs.details,
          createdAt: auditLogs.createdAt,
          actorName: profiles.fullName,
          actorEmail: profiles.email,
        })
        .from(auditLogs)
        .leftJoin(profiles, eq(auditLogs.actorId, profiles.id));

      const recentActivities = callerIsMain
        ? await activityQuery.orderBy(desc(auditLogs.createdAt)).limit(20)
        : await activityQuery
            .where(
              or(
                eq(auditLogs.actorId, req.profile!.id),
                inArray(auditLogs.actorRole, ['assistant_admin', 'content_manager', 'faculty']),
              ),
            )
            .orderBy(desc(auditLogs.createdAt))
            .limit(20);

      res.set('Cache-Control', 'no-store');
      res.json({
        overview: {
          totalAdmins,
          totalViceAdmins,
          totalAssistantAdmins,
          activeAssistantAdmins,
          assignedModules: assignedModuleSet.size,
          totalAssignedResponsibilities,
          pendingApprovals:
            (pendingMatRes[0]?.count ?? 0) +
            (pendingAnnRes[0]?.count ?? 0) +
            (pendingQRes[0]?.count ?? 0) +
            (pendingPyqRes[0]?.count ?? 0),
          publishedNotices: publishedNoticesRes[0]?.count ?? 0,
          pendingInvitations: callerIsMain ? (pendingInvitesRes[0]?.count ?? 0) : 0,
          recentActivities,
        },
      });
    } catch (err) {
      console.error('Admin management overview error:', err);
      res.status(500).json({ error: 'Unable to load admin management overview.' });
    }
  },
);

// ─── Admin Directory (Main Admin sees all; Vice Admin sees Assistants + self) ─
router.get(
  '/management/admins',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const callerIsMain = isMainAdminRole(getActiveAccessRole(req.profile!));

      const rows = await db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          email: profiles.email,
          avatarUrl: profiles.avatarUrl,
          role: profiles.role,
          accountStatus: profiles.accountStatus,
          permissions: profiles.permissions,
          appointedById: profiles.appointedById,
          appointedAt: profiles.appointedAt,
          lastActiveAt: profiles.lastActiveAt,
          createdAt: profiles.createdAt,
        })
        .from(profiles)
        .where(
          callerIsMain
            ? inArray(profiles.role, ALL_ADMIN_ROLES)
            : or(
                eq(profiles.id, req.profile!.id),
                inArray(profiles.role, ['assistant_admin', 'content_manager', 'faculty']),
              ),
        )
        .orderBy(desc(profiles.createdAt));

      const appointerIds = Array.from(
        new Set(rows.map((r) => r.appointedById).filter((v): v is number => Boolean(v))),
      );
      const adminIds = rows.map((r) => r.id);

      const [appointers, uploadStats, approvalStats] = await Promise.all([
        appointerIds.length
          ? db
              .select({ id: profiles.id, fullName: profiles.fullName })
              .from(profiles)
              .where(inArray(profiles.id, appointerIds))
          : Promise.resolve([]),
        adminIds.length
          ? db
              .select({
                uploadedById: studyMaterials.uploadedById,
                total: sql<number>`count(*)::int`,
                pending: sql<number>`count(*) filter (where ${studyMaterials.publicationStatus} in ('pending_approval', 'pending_review'))::int`,
              })
              .from(studyMaterials)
              .where(inArray(studyMaterials.uploadedById, adminIds))
              .groupBy(studyMaterials.uploadedById)
          : Promise.resolve([]),
        adminIds.length
          ? db
              .select({
                approvedById: studyMaterials.approvedById,
                total: sql<number>`count(*)::int`,
              })
              .from(studyMaterials)
              .where(inArray(studyMaterials.approvedById, adminIds))
              .groupBy(studyMaterials.approvedById)
          : Promise.resolve([]),
      ]);

      const [founderTeamRow] = await db
        .select({ name: teamMembers.name, avatarUrl: teamMembers.avatarUrl })
        .from(teamMembers)
        .where(eq(teamMembers.memberGroup, 'founder'))
        .limit(1);

      const appointerMap = new Map(appointers.map((a) => [a.id, a.fullName]));
      const uploadMap = new Map(uploadStats.map((u) => [u.uploadedById, u]));
      const approvalMap = new Map(approvalStats.map((a) => [a.approvedById, a.total]));

      const admins = rows
        .map((r) => {
          const founder = isFounderAccount(r);
          return {
          id: r.id,
          fullName: founder && founderTeamRow?.name ? founderTeamRow.name : r.fullName,
          email: r.email,
          avatarUrl:
            founder && founderTeamRow?.avatarUrl ? founderTeamRow.avatarUrl : r.avatarUrl,
          role: r.role,
          adminLevel: getAdminLevel(r.role),
          isFounder: isFounderAccount(r),
          accountStatus: r.accountStatus || 'active',
          permissions: resolveEffectivePermissions(
            r.role,
            r.permissions as Partial<AdminPermissions> | null,
            r.accountStatus,
          ),
          appointedById: r.appointedById,
          appointedByName: r.appointedById ? appointerMap.get(r.appointedById) ?? null : null,
          appointedAt: r.appointedAt,
          lastActiveAt: r.lastActiveAt,
          createdAt: r.createdAt,
          uploadCount: uploadMap.get(r.id)?.total ?? 0,
          pendingCount: uploadMap.get(r.id)?.pending ?? 0,
          approvalCount: approvalMap.get(r.id) ?? 0,
        };
        })
        .sort((a, b) => {
          if (a.isFounder !== b.isFounder) return a.isFounder ? -1 : 1;
          return a.adminLevel - b.adminLevel;
        });

      res.set('Cache-Control', 'no-store');
      res.json({ admins });
    } catch (err) {
      console.error('List admins error:', err);
      res.status(500).json({ error: 'Unable to load admin directory.' });
    }
  },
);

// ─── View Specific Admin Activity ────────────────────────────────────────────
router.get(
  '/management/admins/:id/activity',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params['id']);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ error: 'Invalid admin ID.' });
        return;
      }

      const [target] = await db
        .select({ id: profiles.id, role: profiles.role, fullName: profiles.fullName })
        .from(profiles)
        .where(eq(profiles.id, targetId))
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'Administrator not found.' });
        return;
      }

      const callerIsMain = isMainAdminRole(getActiveAccessRole(req.profile!));
      if (!callerIsMain && target.id !== req.profile!.id && !isAssistantAdminRole(target.role)) {
        await logAuditEntry({
          actorId: req.profile!.id,
          actorRole: req.profile!.role,
          action: 'access_denied',
          entityType: 'admin_activity',
          entityId: targetId,
          result: 'denied',
        });
        res.status(403).json({ error: 'You can only view Assistant Admin activity logs.' });
        return;
      }

      const logs = await db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          entityId: auditLogs.entityId,
          actorRole: auditLogs.actorRole,
          result: auditLogs.result,
          details: auditLogs.details,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(eq(auditLogs.actorId, targetId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);

      res.set('Cache-Control', 'no-store');
      res.json({ logs, adminName: target.fullName, adminRole: target.role });
    } catch (err) {
      console.error('Admin activity error:', err);
      res.status(500).json({ error: 'Unable to load activity log.' });
    }
  },
);

// ─── Admin Invitations (Founder Only) ────────────────────────────────────────
router.get('/management/invitations', requireFounder, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: adminInvitations.id,
        email: adminInvitations.email,
        targetRole: adminInvitations.targetRole,
        permissions: adminInvitations.permissions,
        status: adminInvitations.status,
        invitedById: adminInvitations.invitedById,
        expiresAt: adminInvitations.expiresAt,
        acceptedAt: adminInvitations.acceptedAt,
        createdAt: adminInvitations.createdAt,
        invitedByName: profiles.fullName,
      })
      .from(adminInvitations)
      .leftJoin(profiles, eq(adminInvitations.invitedById, profiles.id))
      .orderBy(desc(adminInvitations.createdAt))
      .limit(100);

    const now = Date.now();
    const invitations = rows.map((r) => ({
      ...r,
      status:
        r.status === 'pending' && new Date(r.expiresAt).getTime() <= now
          ? 'expired'
          : r.status,
      permissions: resolveEffectivePermissions(
        r.targetRole,
        r.permissions as Partial<AdminPermissions> | null,
        'active',
      ),
    }));

    res.set('Cache-Control', 'no-store');
    res.json({ invitations });
  } catch (err) {
    console.error('List invitations error:', err);
    res.status(500).json({ error: 'Unable to load invitations.' });
  }
});

router.post('/management/invitations', requireFounder, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      email: z.string().trim().email('Please enter a valid registered email address.').max(180),
      targetRole: z.enum(['vice_admin', 'assistant_admin']),
      permissions: permissionsSchema.optional(),
      expiresInDays: z.number().int().min(1).max(30).default(7),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invitation details.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const [targetUser] = await db
      .select({ id: profiles.id, fullName: profiles.fullName, email: profiles.email, role: profiles.role })
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (!targetUser) {
      res.status(404).json({
        error: 'No registered Campus Life account found for this email. Ask the user to sign up first.',
      });
      return;
    }

    if (isFounderAccount(targetUser)) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: getActiveAccessRole(req.profile!),
        action: 'access_denied',
        entityType: 'admin_invitation',
        entityId: targetUser.id,
        details: { reason: 'founder_invite_blocked', targetEmail: targetUser.email },
        result: 'denied',
      });
      res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
      return;
    }

    if (isMainAdminRole(targetUser.role)) {
      res.status(400).json({ error: 'Cannot invite or alter a Main Admin account.' });
      return;
    }

    // Revoke any previous pending invitations for the same email
    await db
      .update(adminInvitations)
      .set({ status: 'revoked' })
      .where(and(eq(adminInvitations.email, email), eq(adminInvitations.status, 'pending')));

    const effectivePerms = resolveEffectivePermissions(
      parsed.data.targetRole,
      parsed.data.permissions,
      'active',
    );
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000);

    const [created] = await db
      .insert(adminInvitations)
      .values({
        email,
        targetRole: parsed.data.targetRole,
        permissions: effectivePerms,
        invitedById: req.profile!.id,
        tokenHash: sha256Hex(rawToken),
        status: 'pending',
        expiresAt,
      })
      .returning();

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'admin_invited',
      entityType: 'admin_invitation',
      entityId: created?.id ?? null,
      result: 'success',
      details: {
        email,
        targetRole: parsed.data.targetRole,
        targetProfileId: targetUser.id,
        permissions: effectivePerms,
      },
    });

    await notifyUserDirect({
      profileId: targetUser.id,
      title: `Admin Invitation: ${getRoleDisplayLabel(parsed.data.targetRole)}`,
      message: `${req.profile!.fullName} invited you to become a ${getRoleDisplayLabel(parsed.data.targetRole)} on Campus Life. Open Notifications or your Profile to accept.`,
      category: 'important_announcement',
      priority: 'important',
      linkUrl: '/notifications',
      senderRole: req.profile!.role,
      dedupeKey: `admin_invite:${created?.id}`,
    });

    res.status(201).json({
      invitation: {
        id: created!.id,
        email: created!.email,
        targetRole: created!.targetRole,
        permissions: effectivePerms,
        status: created!.status,
        invitedById: created!.invitedById,
        expiresAt: created!.expiresAt,
        acceptedAt: created!.acceptedAt,
        createdAt: created!.createdAt,
        invitedByName: req.profile!.fullName,
      },
    });
  } catch (err) {
    console.error('Create invitation error:', err);
    res.status(500).json({ error: 'Could not send admin invitation.' });
  }
});

router.delete('/management/invitations/:id', requireFounder, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid invitation ID.' });
      return;
    }

    const [updated] = await db
      .update(adminInvitations)
      .set({ status: 'revoked' })
      .where(and(eq(adminInvitations.id, id), eq(adminInvitations.status, 'pending')))
      .returning({ id: adminInvitations.id, email: adminInvitations.email });

    if (!updated) {
      res.status(404).json({ error: 'Pending invitation not found.' });
      return;
    }

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'invitation_revoked',
      entityType: 'admin_invitation',
      entityId: id,
      result: 'success',
      details: { email: updated.email },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Revoke invitation error:', err);
    res.status(500).json({ error: 'Could not revoke invitation.' });
  }
});

// ─── Update Admin Permissions (Main Admin or delegated Vice Admin) ───────────
router.patch(
  '/management/admins/:id/permissions',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid admin ID.' });
        return;
      }

      const callerRole = getActiveAccessRole(req.profile!);
      const callerIsFounder = isFounderAccount(req.profile!);
      const callerPerms =
        req.effectivePermissions ??
        resolveEffectivePermissions(
          req.profile!.role,
          req.profile!.permissions as Partial<AdminPermissions> | null,
          req.profile!.accountStatus,
        );

      if (!callerIsFounder && (!isViceAdminRole(callerRole) || !callerPerms.canManagePermissions)) {
        await logAuditEntry({
          actorId: req.profile!.id,
          actorRole: callerRole,
          action: 'access_denied',
          entityType: 'permission_delegation',
          entityId: id,
          details: { reason: 'founder_or_delegated_vice_required' },
          result: 'denied',
        });
        res.status(403).json({
          error: 'Only the Founder of Campus Life or a delegated Vice Admin can manage admin permissions.',
        });
        return;
      }

      const schema = z.object({
        role: z.enum(['vice_admin', 'assistant_admin']).optional(),
        permissions: permissionsSchema,
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid permissions payload.' });
        return;
      }

      const [target] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, id))
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }

      if (isFounderAccount(target)) {
        await logAuditEntry({
          actorId: req.profile!.id,
          actorRole: callerRole,
          action: 'access_denied',
          entityType: 'permission_change',
          entityId: id,
          details: { reason: 'founder_permission_change_blocked', targetEmail: target.email },
          result: 'denied',
        });
        res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
        return;
      }

      if (isMainAdminRole(target.role) || target.id === req.profile!.id) {
        await logAuditEntry({
          actorId: req.profile!.id,
          actorRole: callerRole,
          action: 'access_denied',
          entityType: 'permission_change',
          entityId: id,
          details: { reason: 'protected_or_self' },
          result: 'denied',
        });
        res.status(403).json({ error: 'This account cannot be modified here.' });
        return;
      }

      const nextRole =
        parsed.data.role ||
        (normalizeRole(target.role) === 'vice_admin' ? 'vice_admin' : 'assistant_admin');

      if (!callerIsFounder) {
        if (!isAssistantAdminRole(target.role) || nextRole !== 'assistant_admin') {
          await logAuditEntry({
            actorId: req.profile!.id,
            actorRole: callerRole,
            action: 'access_denied',
            entityType: 'permission_change',
            entityId: id,
            details: { reason: 'vice_admin_target_or_role_escalation', targetRole: target.role, nextRole },
            result: 'denied',
          });
          res.status(403).json({
            error: 'Vice Admins can only manage permissions for Assistant Admins and cannot promote roles.',
          });
          return;
        }

        const p = parsed.data.permissions;
        if (
          p.canManagePermissions ||
          p.canPublishDirectly ||
          p.canApproveContent ||
          p.canSendNotifications ||
          p.canManageAcademic ||
          (p.canDeletePublished && !callerPerms.canDeletePublished) ||
          (p.canManageNotices && !callerPerms.canManageNotices)
        ) {
          await logAuditEntry({
            actorId: req.profile!.id,
            actorRole: callerRole,
            action: 'access_denied',
            entityType: 'permission_change',
            entityId: id,
            details: { reason: 'delegation_privilege_escalation' },
            result: 'denied',
          });
          res.status(403).json({
            error: 'You cannot grant administrative privileges that exceed your delegated permissions.',
          });
          return;
        }

        if (p.modules) {
          for (const key of ADMIN_MODULE_KEYS) {
            const reqMod = p.modules[key];
            if (!reqMod || !reqMod.enabled) continue;
            const wantsView = reqMod.canView !== false;
            const wantsCreate = Boolean(reqMod.canCreate);
            const wantsEdit = Boolean(reqMod.canEdit);
            const wantsDelete = Boolean(reqMod.canDelete);
            const allowedView = !wantsView || hasModuleAccess(callerRole, callerPerms, key, 'view');
            const allowedCreate = !wantsCreate || hasModuleAccess(callerRole, callerPerms, key, 'create');
            const allowedEdit = !wantsEdit || hasModuleAccess(callerRole, callerPerms, key, 'edit');
            const allowedDelete = !wantsDelete || hasModuleAccess(callerRole, callerPerms, key, 'delete');
            if (!allowedView || !allowedCreate || !allowedEdit || !allowedDelete) {
              await logAuditEntry({
                actorId: req.profile!.id,
                actorRole: callerRole,
                action: 'access_denied',
                entityType: `module:${key}`,
                entityId: id,
                details: { reason: 'delegation_module_escalation', requested: reqMod },
                result: 'denied',
              });
              res.status(403).json({
                error: `You cannot grant permissions on a module action you do not hold yourself (${key}).`,
              });
              return;
            }
          }
        }
      }

      const nextPermissions = resolveEffectivePermissions(
        nextRole,
        parsed.data.permissions,
        'active',
      );

      await db.transaction(async (tx) => {
        await tx
          .update(profiles)
          .set({
            role: nextRole,
            permissions: nextPermissions,
            tokenVersion: sql`${profiles.tokenVersion} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, id));

        await tx.delete(userRoles).where(eq(userRoles.profileId, id));
        await tx.insert(userRoles).values({
          profileId: id,
          role: nextRole,
          assignedById: req.profile!.id,
        });
      });

      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: callerRole,
        action: 'permission_change',
        entityType: 'profile',
        entityId: id,
        result: 'success',
        details: {
          targetEmail: target.email,
          previousRole: target.role,
          nextRole,
          permissions: nextPermissions,
        },
      });

      await notifyUserDirect({
        profileId: id,
        title: 'Admin permissions updated',
        message: `Your Campus Life role is set to ${getRoleDisplayLabel(nextRole)}. Updated permissions apply immediately.`,
        category: 'important_announcement',
        linkUrl: '/admin',
        senderRole: callerRole,
        dedupeKey: `perm_update:${id}:${Date.now()}`,
      });

      res.json({ ok: true, role: nextRole, permissions: nextPermissions });
    } catch (err) {
      console.error('Update admin permissions error:', err);
      res.status(500).json({ error: 'Could not update admin permissions.' });
    }
  },
);

// ─── Suspend / Activate / Deactivate Admin (Founder Only) ────────────────────
router.patch(
  '/management/admins/:id/status',
  requireFounder,
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid admin ID.' });
        return;
      }

      const schema = z.object({
        accountStatus: z.enum(['active', 'suspended', 'inactive']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid account status.' });
        return;
      }

      const [target] = await db
        .select({ id: profiles.id, email: profiles.email, role: profiles.role, accountStatus: profiles.accountStatus })
        .from(profiles)
        .where(eq(profiles.id, id))
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'Administrator not found.' });
        return;
      }

      if (isFounderAccount(target)) {
        await logAuditEntry({
          actorId: req.profile!.id,
          actorRole: getActiveAccessRole(req.profile!),
          action: 'access_denied',
          entityType: 'admin_status',
          entityId: id,
          details: { reason: 'founder_status_change_blocked', targetEmail: target.email },
          result: 'denied',
        });
        res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
        return;
      }

      if (isMainAdminRole(target.role) || target.id === req.profile!.id) {
        res.status(403).json({ error: 'The Main Admin account cannot be suspended or deactivated.' });
        return;
      }

      await db
        .update(profiles)
        .set({
          accountStatus: parsed.data.accountStatus,
          ...(parsed.data.accountStatus !== 'active'
            ? { tokenVersion: sql`${profiles.tokenVersion} + 1` }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, id));

      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: req.profile!.role,
        action: `admin_status_${parsed.data.accountStatus}`,
        entityType: 'profile',
        entityId: id,
        result: 'success',
        details: {
          targetEmail: target.email,
          previousStatus: target.accountStatus,
          newStatus: parsed.data.accountStatus,
        },
      });

      res.json({ ok: true, accountStatus: parsed.data.accountStatus });
    } catch (err) {
      console.error('Update admin status error:', err);
      res.status(500).json({ error: 'Could not update administrator status.' });
    }
  },
);

// ─── Remove Admin Role (Founder Only — Immediate Revocation) ────────────────
router.delete(
  '/management/admins/:id',
  requireFounder,
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid admin ID.' });
        return;
      }

      const [target] = await db
        .select({ id: profiles.id, email: profiles.email, role: profiles.role })
        .from(profiles)
        .where(eq(profiles.id, id))
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'Administrator not found.' });
        return;
      }

      if (isFounderAccount(target)) {
        await logAuditEntry({
          actorId: req.profile!.id,
          actorRole: getActiveAccessRole(req.profile!),
          action: 'access_denied',
          entityType: 'admin_remove',
          entityId: id,
          details: { reason: 'founder_remove_blocked', targetEmail: target.email },
          result: 'denied',
        });
        res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
        return;
      }

      if (isMainAdminRole(target.role) || target.id === req.profile!.id) {
        res.status(403).json({ error: 'The Main Admin account cannot be removed.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(profiles)
          .set({
            role: 'student',
            accountStatus: 'active',
            permissions: {},
            tokenVersion: sql`${profiles.tokenVersion} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, id));

        await tx.delete(userRoles).where(eq(userRoles.profileId, id));
        await tx.insert(userRoles).values({
          profileId: id,
          role: 'student',
          assignedById: req.profile!.id,
        });
      });

      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: req.profile!.role,
        action: 'admin_removed',
        entityType: 'profile',
        entityId: id,
        result: 'success',
        details: { targetEmail: target.email, previousRole: target.role },
      });

      await notifyUserDirect({
        profileId: id,
        title: 'Administrator access removed',
        message: 'Your administrator access on Campus Life has been removed by the Main Admin.',
        category: 'important_announcement',
        linkUrl: '/profile',
        senderRole: 'super_admin',
        dedupeKey: `admin_removed:${id}:${Date.now()}`,
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Remove admin error:', err);
      res.status(500).json({ error: 'Could not remove administrator.' });
    }
  },
);

// ─── Dedicated PDF Management & Approval Workflow ────────────────────────────
router.get('/pdfs', async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const isMain = isMainAdminRole(activeRole);
    const isAssistant = isAssistantAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        profile.role,
        profile.permissions as Partial<AdminPermissions> | null,
        profile.accountStatus,
      );

    const statusFilter = String(req.query['status'] ?? 'all').trim();
    const categoryFilter = String(req.query['category'] ?? 'all').trim();

    const rows = await db
      .select({
        id: studyMaterials.id,
        title: studyMaterials.title,
        description: studyMaterials.description,
        materialType: studyMaterials.materialType,
        category: studyMaterials.category,
        publicationStatus: studyMaterials.publicationStatus,
        reviewNotes: studyMaterials.reviewNotes,
        reviewedById: studyMaterials.reviewedById,
        reviewedAt: studyMaterials.reviewedAt,
        approvedById: studyMaterials.approvedById,
        approvedAt: studyMaterials.approvedAt,
        uploadedById: studyMaterials.uploadedById,
        universityId: studyMaterials.universityId,
        courseId: studyMaterials.courseId,
        branchId: studyMaterials.branchId,
        academicYearId: sql<number | null>`COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
        semesterId: studyMaterials.semesterId,
        subjectId: studyMaterials.subjectId,
        fileUrl: studyMaterials.fileUrl,
        fileName: studyMaterials.fileName,
        fileSizeBytes: studyMaterials.fileSizeBytes,
        mimeType: studyMaterials.mimeType,
        downloadCount: studyMaterials.downloadCount,
        publishedAt: studyMaterials.publishedAt,
        createdAt: studyMaterials.createdAt,
        updatedAt: studyMaterials.updatedAt,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        semesterLabel: semesters.label,
        yearLabel: academicYears.label,
        courseShortName: courses.shortName,
        branchShortName: branches.shortName,
        universityShortName: universities.shortName,
      })
      .from(studyMaterials)
      .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
      .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
      .leftJoin(
        academicYears,
        sql`${academicYears.id} = COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
      )
      .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
      .leftJoin(branches, eq(studyMaterials.branchId, branches.id))
      .leftJoin(universities, eq(studyMaterials.universityId, universities.id))
      .where(isAssistant ? eq(studyMaterials.uploadedById, profile.id) : undefined)
      .orderBy(desc(studyMaterials.createdAt))
      .limit(300);

    const userIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.uploadedById, r.reviewedById])
          .filter((v): v is number => Boolean(v)),
      ),
    );
    const relatedUsers = userIds.length
      ? await db
          .select({
            id: profiles.id,
            fullName: profiles.fullName,
            email: profiles.email,
            role: profiles.role,
          })
          .from(profiles)
          .where(inArray(profiles.id, userIds))
      : [];
    const userMap = new Map(relatedUsers.map((u) => [u.id, u]));

    const filtered = rows
      .filter((r) => {
        if (!isMain && !isAssistant) {
          if (!isCategoryAllowed(activeRole, perms, r.category) && r.uploadedById !== profile.id) {
            return false;
          }
        }
        if (statusFilter !== 'all') {
          if (statusFilter === 'pending_approval') {
            if (!isPendingStatus(r.publicationStatus)) return false;
          } else if (r.publicationStatus !== statusFilter) {
            return false;
          }
        }
        if (categoryFilter !== 'all' && r.category !== categoryFilter) {
          return false;
        }
        return true;
      })
      .map((r) => {
        const uploader = r.uploadedById ? userMap.get(r.uploadedById) : null;
        const reviewer = r.reviewedById ? userMap.get(r.reviewedById) : null;
        return {
          ...r,
          uploadedByName: uploader?.fullName ?? null,
          uploadedByEmail: uploader?.email ?? null,
          uploadedByRole: uploader?.role ?? null,
          reviewedByName: reviewer?.fullName ?? null,
        };
      });

    res.set('Cache-Control', 'no-store');
    res.json({ pdfs: filtered });
  } catch (err) {
    console.error('List PDFs error:', err);
    res.status(500).json({ error: 'Unable to load PDFs.' });
  }
});

const pdfCreateSchema = z.object({
  title: z.string().trim().min(2, 'Enter a PDF title.').max(200),
  description: z.string().trim().max(1500).optional(),
  category: z.enum(PDF_CATEGORIES).default('academic'),
  materialType: z
    .enum([
      'class_notes',
      'unit_notes',
      'topic_notes',
      'pdf',
      'syllabus',
      'practical_file',
      'viva',
      'revision',
      'model_paper',
    ])
    .default('pdf'),
  universityId: z.number().int().positive(),
  courseId: z.number().int().positive(),
  branchId: z.number().int().positive().nullable().optional(),
  academicYearId: z.number().int().positive().nullable().optional(),
  semesterId: z.number().int().positive().nullable().optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  fileUrl: z.string().trim().max(500).min(1, 'Attach a PDF file.'),
  fileName: z.string().trim().max(240).optional(),
  fileSizeBytes: z.number().int().min(0).max(20 * 1024 * 1024).optional(),
  mimeType: z.string().trim().max(100).optional(),
  requestedStatus: z.enum(['draft', 'pending_approval', 'published']).default('pending_approval'),
  notifyUsers: z.boolean().default(true),
});

router.post('/pdfs', async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        profile.role,
        profile.permissions as Partial<AdminPermissions> | null,
        profile.accountStatus,
      );

    if (!isMainAdminRole(activeRole) && !perms.canUploadPdfs) {
      await logAuditEntry({
        actorId: profile.id,
        actorRole: profile.role,
        action: 'pdf_upload_denied',
        entityType: 'study_material',
        result: 'denied',
      });
      res.status(403).json({ error: 'You do not have permission to upload PDFs.' });
      return;
    }

    const parsed = pdfCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid PDF details.' });
      return;
    }
    if (!isValidSafeUrl(parsed.data.fileUrl)) {
      res.status(400).json({ error: 'Invalid PDF file URL.' });
      return;
    }
    if (!isCategoryAllowed(activeRole, perms, parsed.data.category)) {
      res.status(403).json({ error: 'This category is outside your assigned permissions.' });
      return;
    }

    // Server-side enforcement of publishing workflow:
    // Assistant Admin -> NEVER published directly (draft or pending_approval only)
    // Vice Admin -> published only when Main Admin granted canPublishDirectly
    // Main Admin -> any status
    let finalStatus: string = parsed.data.requestedStatus;
    if (isAssistantAdminRole(activeRole)) {
      finalStatus = parsed.data.requestedStatus === 'draft' ? 'draft' : 'pending_approval';
    } else if (isViceAdminRole(activeRole) && finalStatus === 'published' && !perms.canPublishDirectly) {
      finalStatus = 'pending_approval';
    }

    const now = new Date();
    const [created] = await db
      .insert(studyMaterials)
      .values({
        title: parsed.data.title,
        description: parsed.data.description || '',
        materialType: parsed.data.materialType,
        category: parsed.data.category,
        universityId: parsed.data.universityId,
        courseId: parsed.data.courseId,
        branchId: parsed.data.branchId ?? null,
        academicYearId: parsed.data.academicYearId ?? null,
        semesterId: parsed.data.semesterId ?? null,
        subjectId: parsed.data.subjectId ?? null,
        fileUrl: parsed.data.fileUrl,
        fileName: parsed.data.fileName || '',
        fileSizeBytes: parsed.data.fileSizeBytes || 0,
        mimeType: parsed.data.mimeType || 'application/pdf',
        publicationStatus: finalStatus,
        uploadedById: profile.id,
        updatedById: profile.id,
        ...(finalStatus === 'published'
          ? { approvedById: profile.id, approvedAt: now, publishedAt: now }
          : {}),
      })
      .returning();

    let broadcast = null;
    if (
      created &&
      finalStatus === 'published' &&
      parsed.data.notifyUsers &&
      (isMainAdminRole(activeRole) || perms.canSendNotifications)
    ) {
      broadcast = await broadcastMaterialPublishedNotification({
        materialId: created.id,
        triggeredById: profile.id,
        senderRole: activeRole,
      });
    }

    // Notify Vice/Main Admins when Assistant submits PDF for approval
    if (created && finalStatus === 'pending_approval') {
      const reviewers = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(
          and(
            eq(profiles.accountStatus, 'active'),
            inArray(profiles.role, ['super_admin', 'vice_admin', 'university_admin']),
          ),
        );
      for (const reviewer of reviewers) {
        if (reviewer.id === profile.id) continue;
        await notifyUserDirect({
          profileId: reviewer.id,
          title: 'PDF Pending Approval',
          message: `${profile.fullName} (${getRoleDisplayLabel(activeRole)}) submitted "${created.title}" for review.`,
          category: 'important_announcement',
          linkUrl: '/admin',
          senderRole: activeRole,
          dedupeKey: `pdf_pending:${created.id}:${reviewer.id}`,
        });
      }
    }

    await logAuditEntry({
      actorId: profile.id,
      actorRole: activeRole,
      action: 'pdf_upload',
      entityType: 'study_material',
      entityId: created?.id ?? null,
      result: 'success',
      details: {
        title: parsed.data.title,
        category: parsed.data.category,
        requestedStatus: parsed.data.requestedStatus,
        finalStatus,
      },
    });

    res.status(201).json({ pdf: created, broadcast, finalStatus });
  } catch (err) {
    console.error('Create PDF error:', err);
    res.status(500).json({ error: 'Could not save PDF.' });
  }
});

router.patch('/pdfs/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PDF ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(studyMaterials)
      .where(eq(studyMaterials.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'PDF not found.' });
      return;
    }

    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        profile.role,
        profile.permissions as Partial<AdminPermissions> | null,
        profile.accountStatus,
      );

    if (isAssistantAdminRole(activeRole)) {
      if (existing.uploadedById !== profile.id) {
        res.status(403).json({ error: 'You can only edit your own submissions.' });
        return;
      }
      if (!['draft', 'pending_approval', 'pending_review', 'rejected'].includes(existing.publicationStatus)) {
        res.status(403).json({ error: 'Published or archived PDFs cannot be edited by Assistant Admins.' });
        return;
      }
    } else if (!isMainAdminRole(activeRole)) {
      if (!isCategoryAllowed(activeRole, perms, existing.category) && existing.uploadedById !== profile.id) {
        res.status(403).json({ error: 'This PDF is outside your assigned category.' });
        return;
      }
    }

    const schema = z.object({
      title: z.string().trim().min(2).max(200).optional(),
      description: z.string().trim().max(1500).optional(),
      category: z.enum(PDF_CATEGORIES).optional(),
      materialType: z
        .enum([
          'class_notes',
          'unit_notes',
          'topic_notes',
          'pdf',
          'syllabus',
          'practical_file',
          'viva',
          'revision',
          'model_paper',
        ])
        .optional(),
      academicYearId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive().nullable().optional(),
      subjectId: z.number().int().positive().nullable().optional(),
      resubmitForApproval: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update fields.' });
      return;
    }

    const nextStatus =
      parsed.data.resubmitForApproval &&
      ['draft', 'rejected'].includes(existing.publicationStatus)
        ? 'pending_approval'
        : existing.publicationStatus;

    const [updated] = await db
      .update(studyMaterials)
      .set({
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
        ...(parsed.data.materialType !== undefined ? { materialType: parsed.data.materialType } : {}),
        ...(parsed.data.academicYearId !== undefined ? { academicYearId: parsed.data.academicYearId } : {}),
        ...(parsed.data.semesterId !== undefined ? { semesterId: parsed.data.semesterId } : {}),
        ...(parsed.data.subjectId !== undefined ? { subjectId: parsed.data.subjectId } : {}),
        publicationStatus: nextStatus,
        updatedById: profile.id,
        updatedAt: new Date(),
      })
      .where(eq(studyMaterials.id, id))
      .returning();

    await logAuditEntry({
      actorId: profile.id,
      actorRole: activeRole,
      action: 'pdf_updated',
      entityType: 'study_material',
      entityId: id,
      result: 'success',
      details: { title: updated?.title, nextStatus },
    });

    res.json({ pdf: updated });
  } catch (err) {
    console.error('Update PDF error:', err);
    res.status(500).json({ error: 'Could not update PDF.' });
  }
});

// Approve / Reject / Publish / Archive / Override PDF
router.post('/pdfs/:id/review', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PDF ID.' });
      return;
    }

    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const isMain = isMainAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        profile.role,
        profile.permissions as Partial<AdminPermissions> | null,
        profile.accountStatus,
      );

    if (!isMain && (!isViceAdminRole(activeRole) || !perms.canApproveContent)) {
      await logAuditEntry({
        actorId: profile.id,
        actorRole: activeRole,
        action: 'pdf_review_denied',
        entityType: 'study_material',
        entityId: id,
        result: 'denied',
      });
      res.status(403).json({ error: 'You do not have permission to approve or reject PDFs.' });
      return;
    }

    const schema = z.object({
      action: z.enum(['approve', 'approve_and_publish', 'reject', 'publish', 'archive', 'override_publish']),
      reviewNotes: z.string().trim().max(800).optional(),
      notifyUsers: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review action.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(studyMaterials)
      .where(eq(studyMaterials.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'PDF not found.' });
      return;
    }

    if (parsed.data.action === 'override_publish' && !isMain) {
      res.status(403).json({ error: 'Only the Main Admin can override submissions.' });
      return;
    }

    if (
      !isMain &&
      (parsed.data.action === 'publish' || parsed.data.action === 'approve_and_publish') &&
      !perms.canPublishDirectly &&
      !isPendingStatus(existing.publicationStatus) &&
      existing.publicationStatus !== 'approved'
    ) {
      res.status(403).json({ error: 'Direct publishing permission has not been granted.' });
      return;
    }

    if (!isMain && !isCategoryAllowed(activeRole, perms, existing.category)) {
      res.status(403).json({ error: 'This PDF is outside your assigned category.' });
      return;
    }

    let nextStatus = existing.publicationStatus;
    const now = new Date();
    switch (parsed.data.action) {
      case 'approve':
        nextStatus = 'approved';
        break;
      case 'approve_and_publish':
      case 'publish':
      case 'override_publish':
        nextStatus = 'published';
        break;
      case 'reject':
        nextStatus = 'rejected';
        break;
      case 'archive':
        nextStatus = 'archived';
        break;
    }

    const [updated] = await db
      .update(studyMaterials)
      .set({
        publicationStatus: nextStatus,
        reviewNotes: parsed.data.reviewNotes ?? existing.reviewNotes ?? '',
        reviewedById: profile.id,
        reviewedAt: now,
        ...(nextStatus === 'approved' || nextStatus === 'published'
          ? { approvedById: profile.id, approvedAt: now }
          : {}),
        ...(nextStatus === 'published' ? { publishedAt: existing.publishedAt || now } : {}),
        updatedById: profile.id,
        updatedAt: now,
      })
      .where(eq(studyMaterials.id, id))
      .returning();

    let broadcast = null;
    if (
      nextStatus === 'published' &&
      parsed.data.notifyUsers &&
      (isMain || perms.canSendNotifications)
    ) {
      broadcast = await broadcastMaterialPublishedNotification({
        materialId: id,
        triggeredById: profile.id,
        senderRole: activeRole,
      });
    }

    // Notify uploader of approval/rejection outcome
    if (existing.uploadedById && existing.uploadedById !== profile.id) {
      const outcomeLabel =
        nextStatus === 'published'
          ? 'approved and published'
          : nextStatus === 'approved'
            ? 'approved'
            : nextStatus === 'rejected'
              ? 'rejected'
              : 'archived';
      await notifyUserDirect({
        profileId: existing.uploadedById,
        title: `PDF ${outcomeLabel}: ${existing.title}`,
        message: parsed.data.reviewNotes
          ? `${getRoleDisplayLabel(activeRole)} marked your PDF as ${outcomeLabel}. Note: ${parsed.data.reviewNotes}`
          : `${getRoleDisplayLabel(activeRole)} marked your PDF "${existing.title}" as ${outcomeLabel}.`,
        category: 'important_announcement',
        linkUrl: '/admin',
        senderRole: activeRole,
        dedupeKey: `pdf_review:${id}:${nextStatus}:${Date.now()}`,
      });
    }

    await logAuditEntry({
      actorId: profile.id,
      actorRole: activeRole,
      action: `pdf_${parsed.data.action}`,
      entityType: 'study_material',
      entityId: id,
      result: 'success',
      details: {
        title: existing.title,
        previousStatus: existing.publicationStatus,
        nextStatus,
        reviewNotes: parsed.data.reviewNotes || '',
      },
    });

    res.json({ pdf: updated, broadcast });
  } catch (err) {
    console.error('Review PDF error:', err);
    res.status(500).json({ error: 'Could not process PDF review.' });
  }
});

router.delete('/pdfs/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PDF ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(studyMaterials)
      .where(eq(studyMaterials.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'PDF not found.' });
      return;
    }

    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const isMain = isMainAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        profile.role,
        profile.permissions as Partial<AdminPermissions> | null,
        profile.accountStatus,
      );

    if (!isMain) {
      if (existing.publicationStatus === 'published' && !perms.canDeletePublished) {
        await logAuditEntry({
          actorId: profile.id,
          actorRole: activeRole,
          action: 'pdf_delete_denied',
          entityType: 'study_material',
          entityId: id,
          result: 'denied',
          details: { reason: 'cannot_delete_published' },
        });
        res.status(403).json({ error: 'You do not have permission to delete published PDFs.' });
        return;
      }
      if (isAssistantAdminRole(activeRole) && existing.uploadedById !== profile.id) {
        res.status(403).json({ error: 'You can only delete your own unpublished submissions.' });
        return;
      }
      if (!isCategoryAllowed(activeRole, perms, existing.category) && existing.uploadedById !== profile.id) {
        res.status(403).json({ error: 'This PDF is outside your assigned category.' });
        return;
      }
    }

    await db.delete(studyMaterials).where(eq(studyMaterials.id, id));
    if (existing.fileUrl) removeUploadedFile(existing.fileUrl);

    await logAuditEntry({
      actorId: profile.id,
      actorRole: activeRole,
      action: 'pdf_deleted',
      entityType: 'study_material',
      entityId: id,
      result: 'success',
      details: { title: existing.title, status: existing.publicationStatus },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Delete PDF error:', err);
    res.status(500).json({ error: 'Could not delete PDF.' });
  }
});

export default router;
