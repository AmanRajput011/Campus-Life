import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  announcements,
  appReleases,
  appSettings,
  auditLogs,
  branches,
  contentReports,
  courses,
  documentFolders,
  examinationCoverage,
  examinationTypes,
  importantQuestions,
  notificationBroadcasts,
  notifications,
  previousYearPapers,
  profiles,
  pushTokens,
  pushVapidKeys,
  semesters,
  studyMaterials,
  subjects,
  universities,
} from '../db/schema.ts';
import {
  ALL_ADMIN_ROLES,
  getRoleDisplayLabel,
  isAssistantAdminRole,
  isMainAdminRole,
  type StoredUserRole,
} from '../lib/rbac.ts';
import { APPROVED_QUESTION_MARKS } from '../lib/types.ts';
import { getAdminVersionStatus, readDeployedVersionManifest } from '../lib/server-version.ts';
import { isValidSemver } from '../lib/version.ts';
import {
  getActiveAccessRole,
  logAuditEntry,
  requireMainAdmin,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';

const router = Router();
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MANAGEMENT_ROLES: StoredUserRole[] = ['super_admin', 'vice_admin', 'university_admin'];

const FOLDER_CATEGORIES = [
  'general',
  'syllabus',
  'notes',
  'pdfs',
  'pyqs',
  'practical',
  'academic',
] as const;

const createFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required.').max(80),
  parentId: z.number().int().positive().nullable().optional(),
  description: z.string().trim().max(300).optional(),
  category: z.enum(FOLDER_CATEGORIES).default('general'),
  universityId: z.number().int().positive().nullable().optional(),
  courseId: z.number().int().positive().nullable().optional(),
  branchId: z.number().int().positive().nullable().optional(),
  semesterId: z.number().int().positive().nullable().optional(),
});

const updateFolderSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  parentId: z.number().int().positive().nullable().optional(),
  description: z.string().trim().max(300).optional(),
  category: z.enum(FOLDER_CATEGORIES).optional(),
  universityId: z.number().int().positive().nullable().optional(),
  courseId: z.number().int().positive().nullable().optional(),
  branchId: z.number().int().positive().nullable().optional(),
  semesterId: z.number().int().positive().nullable().optional(),
});

const assignDocsSchema = z.object({
  folderId: z.number().int().positive().nullable(),
  materialIds: z.array(z.number().int().positive()).min(1).max(100),
});

// ─────────────────────────────────────────────────────────────────────────────
// Default safe settings (stored/overridden in PostgreSQL `app_settings` table)
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_SETTINGS: Record<string, { category: string; value: Record<string, unknown> }> = {
  general: {
    category: 'general',
    value: {
      platformName: 'Campus Life',
      academicSession: '2025-26',
      supportEmail: '',
      allowStudentRegistration: true,
      maintenanceMode: false,
      examNoticeBanner: '',
    },
  },
  uploads: {
    category: 'uploads',
    value: {
      maxUploadSizeMb: 25,
      requireApprovalForAssistants: true,
      defaultPublicationStatus: 'pending_approval',
    },
  },
  notifications: {
    category: 'notifications',
    value: {
      pushEnabled: true,
      defaultNoticePriority: 'normal',
      autoNotifyOnPublish: false,
    },
  },
  email: {
    category: 'email',
    value: {
      senderName: 'Campus Life Admin',
      senderEmail: '',
      replyToEmail: '',
      emailNotificationsEnabled: false,
    },
  },
  security: {
    category: 'security',
    value: {
      sessionTimeoutDays: 7,
      enforceEmailVerification: false,
      auditLogRetentionDays: 365,
    },
  },
};

const settingsPatchSchemas: Record<string, z.ZodType<Record<string, unknown>>> = {
  general: z.object({
    platformName: z.string().trim().min(2).max(80),
    academicSession: z.string().trim().min(4).max(20),
    supportEmail: z.string().trim().max(120).refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid support email.'),
    allowStudentRegistration: z.boolean(),
    maintenanceMode: z.boolean(),
    examNoticeBanner: z.string().trim().max(240),
  }),
  uploads: z.object({
    maxUploadSizeMb: z.number().int().min(1).max(50),
    requireApprovalForAssistants: z.boolean(),
    defaultPublicationStatus: z.enum(['draft', 'pending_approval']),
  }),
  notifications: z.object({
    pushEnabled: z.boolean(),
    defaultNoticePriority: z.enum(['normal', 'important', 'urgent']),
    autoNotifyOnPublish: z.boolean(),
  }),
  email: z.object({
    senderName: z.string().trim().min(1).max(80),
    senderEmail: z.string().trim().max(120).refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid sender email.'),
    replyToEmail: z.string().trim().max(120).refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid reply-to email.'),
    emailNotificationsEnabled: z.boolean(),
  }),
  security: z.object({
    sessionTimeoutDays: z.number().int().min(1).max(30),
    enforceEmailVerification: z.boolean(),
    auditLogRetentionDays: z.number().int().min(30).max(3650),
  }),
};

// ─────────────────────────────────────────────────────────────────────────────
// Helper: detect circular parent chain for folders
// ─────────────────────────────────────────────────────────────────────────────
async function wouldCreateCycle(folderId: number, candidateParentId: number): Promise<boolean> {
  if (folderId === candidateParentId) return true;
  const rows = await db
    .select({ id: documentFolders.id, parentId: documentFolders.parentId })
    .from(documentFolders);
  const parentMap = new Map<number, number | null>();
  for (const r of rows) parentMap.set(r.id, r.parentId);
  let cursor: number | null | undefined = candidateParentId;
  const visited = new Set<number>();
  while (cursor != null) {
    if (cursor === folderId) return true;
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = parentMap.get(cursor);
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Document Folders & Subfolders API
// ─────────────────────────────────────────────────────────────────────────────
router.get('/folders', async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const callerIsAssistant = isAssistantAdminRole(activeRole);

    const [folderRows, docCountRows, unfiledRes] = await Promise.all([
      db
        .select({
          id: documentFolders.id,
          name: documentFolders.name,
          parentId: documentFolders.parentId,
          description: documentFolders.description,
          category: documentFolders.category,
          universityId: documentFolders.universityId,
          courseId: documentFolders.courseId,
          branchId: documentFolders.branchId,
          semesterId: documentFolders.semesterId,
          sortOrder: documentFolders.sortOrder,
          createdAt: documentFolders.createdAt,
          updatedAt: documentFolders.updatedAt,
          createdByName: profiles.fullName,
          universityShortName: universities.shortName,
          courseShortName: courses.shortName,
          branchShortName: branches.shortName,
          semesterLabel: semesters.label,
        })
        .from(documentFolders)
        .leftJoin(profiles, eq(documentFolders.createdById, profiles.id))
        .leftJoin(universities, eq(documentFolders.universityId, universities.id))
        .leftJoin(courses, eq(documentFolders.courseId, courses.id))
        .leftJoin(branches, eq(documentFolders.branchId, branches.id))
        .leftJoin(semesters, eq(documentFolders.semesterId, semesters.id))
        .orderBy(asc(documentFolders.sortOrder), asc(documentFolders.name)),
      callerIsAssistant
        ? db
            .select({
              folderId: studyMaterials.folderId,
              count: sql<number>`count(*)::int`,
            })
            .from(studyMaterials)
            .where(
              or(
                eq(studyMaterials.uploadedById, profile.id),
                eq(studyMaterials.publicationStatus, 'published'),
              ),
            )
            .groupBy(studyMaterials.folderId)
        : db
            .select({
              folderId: studyMaterials.folderId,
              count: sql<number>`count(*)::int`,
            })
            .from(studyMaterials)
            .groupBy(studyMaterials.folderId),
      callerIsAssistant
        ? db
            .select({ count: sql<number>`count(*)::int` })
            .from(studyMaterials)
            .where(
              and(
                isNull(studyMaterials.folderId),
                or(
                  eq(studyMaterials.uploadedById, profile.id),
                  eq(studyMaterials.publicationStatus, 'published'),
                ),
              ),
            )
        : db
            .select({ count: sql<number>`count(*)::int` })
            .from(studyMaterials)
            .where(isNull(studyMaterials.folderId)),
    ]);

    const docCountMap = new Map<number, number>();
    for (const row of docCountRows) {
      if (row.folderId != null) docCountMap.set(row.folderId, Number(row.count || 0));
    }

    const subfolderCountMap = new Map<number, number>();
    for (const row of folderRows) {
      if (row.parentId != null) {
        subfolderCountMap.set(row.parentId, (subfolderCountMap.get(row.parentId) || 0) + 1);
      }
    }

    const folders = folderRows.map((row) => ({
      ...row,
      documentCount: docCountMap.get(row.id) || 0,
      subfolderCount: subfolderCountMap.get(row.id) || 0,
    }));

    res.json({
      folders,
      unfiledCount: Number(unfiledRes[0]?.count || 0),
    });
  } catch {
    res.status(500).json({ error: 'Could not load document folders.' });
  }
});

router.get('/folders/:folderKey/documents', async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const callerIsAssistant = isAssistantAdminRole(activeRole);
    const folderKey = String(req.params.folderKey || '');
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim();

    const conditions: any[] = [];
    if (folderKey === 'unfiled') {
      conditions.push(isNull(studyMaterials.folderId));
    } else if (folderKey !== 'all') {
      const folderId = Number(folderKey);
      if (!Number.isInteger(folderId) || folderId <= 0) {
        res.status(400).json({ error: 'Invalid folder identifier.' });
        return;
      }
      conditions.push(eq(studyMaterials.folderId, folderId));
    }

    if (callerIsAssistant) {
      conditions.push(
        or(
          eq(studyMaterials.uploadedById, profile.id),
          eq(studyMaterials.publicationStatus, 'published'),
        ),
      );
    }

    if (status && status !== 'all') {
      conditions.push(eq(studyMaterials.publicationStatus, status));
    }

    const query = db
      .select({
        id: studyMaterials.id,
        title: studyMaterials.title,
        materialType: studyMaterials.materialType,
        category: studyMaterials.category,
        folderId: studyMaterials.folderId,
        publicationStatus: studyMaterials.publicationStatus,
        fileUrl: studyMaterials.fileUrl,
        fileName: studyMaterials.fileName,
        fileSizeBytes: studyMaterials.fileSizeBytes,
        downloadCount: studyMaterials.downloadCount,
        uploadedById: studyMaterials.uploadedById,
        createdAt: studyMaterials.createdAt,
        updatedAt: studyMaterials.updatedAt,
        subjectName: subjects.name,
        courseShortName: courses.shortName,
        semesterLabel: semesters.label,
        uploadedByName: profiles.fullName,
      })
      .from(studyMaterials)
      .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
      .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
      .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
      .leftJoin(profiles, eq(studyMaterials.uploadedById, profiles.id));

    const rows =
      conditions.length > 0
        ? await query.where(and(...conditions)).orderBy(desc(studyMaterials.updatedAt)).limit(250)
        : await query.orderBy(desc(studyMaterials.updatedAt)).limit(250);

    const filtered = search
      ? rows.filter(
          (r) =>
            r.title.toLowerCase().includes(search) ||
            (r.fileName || '').toLowerCase().includes(search) ||
            (r.subjectName || '').toLowerCase().includes(search) ||
            (r.materialType || '').toLowerCase().includes(search),
        )
      : rows;

    res.json({ documents: filtered });
  } catch {
    res.status(500).json({ error: 'Could not load folder documents.' });
  }
});

router.post('/folders', requireRole(MANAGEMENT_ROLES), async (req: AuthRequest, res) => {
  try {
    const parsed = createFolderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid folder details.' });
      return;
    }
    const data = parsed.data;
    const parentId = data.parentId ?? null;

    if (parentId !== null) {
      const [parent] = await db
        .select({ id: documentFolders.id })
        .from(documentFolders)
        .where(eq(documentFolders.id, parentId))
        .limit(1);
      if (!parent) {
        res.status(404).json({ error: 'Parent folder not found.' });
        return;
      }
    }

    const dupWhere =
      parentId === null
        ? and(isNull(documentFolders.parentId), sql`lower(${documentFolders.name}) = lower(${data.name})`)
        : and(eq(documentFolders.parentId, parentId), sql`lower(${documentFolders.name}) = lower(${data.name})`);
    const [existing] = await db.select({ id: documentFolders.id }).from(documentFolders).where(dupWhere).limit(1);
    if (existing) {
      res.status(409).json({ error: 'A folder with this name already exists at this level.' });
      return;
    }

    const [created] = await db
      .insert(documentFolders)
      .values({
        name: data.name,
        parentId,
        description: data.description || '',
        category: data.category,
        universityId: data.universityId ?? null,
        courseId: data.courseId ?? null,
        branchId: data.branchId ?? null,
        semesterId: data.semesterId ?? null,
        createdById: req.profile!.id,
        updatedById: req.profile!.id,
      })
      .returning();

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'folder_created',
      entityType: 'document_folder',
      entityId: created.id,
      result: 'success',
      details: { name: created.name, parentId: created.parentId, category: created.category },
    });

    res.status(201).json({ folder: created });
  } catch {
    res.status(500).json({ error: 'Could not create folder.' });
  }
});

router.patch('/folders/:id', requireRole(MANAGEMENT_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid folder ID.' });
      return;
    }
    const parsed = updateFolderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid folder update.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(documentFolders)
      .where(eq(documentFolders.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }

    const data = parsed.data;
    const nextParentId = data.parentId !== undefined ? data.parentId : existing.parentId;
    const nextName = data.name !== undefined ? data.name : existing.name;

    if (nextParentId !== null) {
      const [parent] = await db
        .select({ id: documentFolders.id })
        .from(documentFolders)
        .where(eq(documentFolders.id, nextParentId))
        .limit(1);
      if (!parent) {
        res.status(404).json({ error: 'Destination parent folder not found.' });
        return;
      }
      if (await wouldCreateCycle(id, nextParentId)) {
        res.status(400).json({ error: 'A folder cannot be moved into itself or its own subfolder.' });
        return;
      }
    }

    const dupWhere =
      nextParentId === null
        ? and(
            isNull(documentFolders.parentId),
            sql`lower(${documentFolders.name}) = lower(${nextName})`,
            sql`${documentFolders.id} <> ${id}`,
          )
        : and(
            eq(documentFolders.parentId, nextParentId),
            sql`lower(${documentFolders.name}) = lower(${nextName})`,
            sql`${documentFolders.id} <> ${id}`,
          );
    const [duplicate] = await db.select({ id: documentFolders.id }).from(documentFolders).where(dupWhere).limit(1);
    if (duplicate) {
      res.status(409).json({ error: 'Another folder with this name already exists at the destination.' });
      return;
    }

    const [updated] = await db
      .update(documentFolders)
      .set({
        name: nextName,
        parentId: nextParentId,
        description: data.description !== undefined ? data.description : existing.description,
        category: data.category !== undefined ? data.category : existing.category,
        universityId: data.universityId !== undefined ? data.universityId : existing.universityId,
        courseId: data.courseId !== undefined ? data.courseId : existing.courseId,
        branchId: data.branchId !== undefined ? data.branchId : existing.branchId,
        semesterId: data.semesterId !== undefined ? data.semesterId : existing.semesterId,
        updatedById: req.profile!.id,
        updatedAt: new Date(),
      })
      .where(eq(documentFolders.id, id))
      .returning();

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'folder_updated',
      entityType: 'document_folder',
      entityId: id,
      result: 'success',
      details: { previousName: existing.name, name: updated.name, parentId: updated.parentId },
    });

    res.json({ folder: updated });
  } catch {
    res.status(500).json({ error: 'Could not update folder.' });
  }
});

router.delete('/folders/:id', requireRole(MANAGEMENT_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid folder ID.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(documentFolders)
      .where(eq(documentFolders.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Folder not found.' });
      return;
    }

    // Gather folder + all descendant subfolder IDs so we report unfiled count accurately
    const allRows = await db
      .select({ id: documentFolders.id, parentId: documentFolders.parentId })
      .from(documentFolders);
    const idsToDelete = new Set<number>([id]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const r of allRows) {
        if (r.parentId !== null && idsToDelete.has(r.parentId) && !idsToDelete.has(r.id)) {
          idsToDelete.add(r.id);
          expanded = true;
        }
      }
    }
    const idList = Array.from(idsToDelete);

    const [docCountRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(studyMaterials)
      .where(inArray(studyMaterials.folderId, idList));

    await db.transaction(async (tx) => {
      await tx
        .update(studyMaterials)
        .set({ folderId: null, updatedAt: new Date() })
        .where(inArray(studyMaterials.folderId, idList));
      await tx.delete(documentFolders).where(eq(documentFolders.id, id));
    });

    const movedDocumentsCount = Number(docCountRes?.count || 0);
    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'folder_deleted',
      entityType: 'document_folder',
      entityId: id,
      result: 'success',
      details: { name: existing.name, removedSubfolders: idList.length - 1, unfiledDocuments: movedDocumentsCount },
    });

    res.json({ deleted: true, unfiledDocuments: movedDocumentsCount, removedSubfolders: idList.length - 1 });
  } catch {
    res.status(500).json({ error: 'Could not delete folder.' });
  }
});

router.post('/folders/assign-documents', async (req: AuthRequest, res) => {
  try {
    const parsed = assignDocsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid move request.' });
      return;
    }
    const { folderId, materialIds } = parsed.data;
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const callerIsAssistant = isAssistantAdminRole(activeRole);

    if (folderId !== null) {
      const [folder] = await db
        .select({ id: documentFolders.id })
        .from(documentFolders)
        .where(eq(documentFolders.id, folderId))
        .limit(1);
      if (!folder) {
        res.status(404).json({ error: 'Target folder not found.' });
        return;
      }
    }

    const targets = await db
      .select({
        id: studyMaterials.id,
        uploadedById: studyMaterials.uploadedById,
        publicationStatus: studyMaterials.publicationStatus,
      })
      .from(studyMaterials)
      .where(inArray(studyMaterials.id, materialIds));

    if (!targets.length) {
      res.status(404).json({ error: 'No matching documents found.' });
      return;
    }

    if (callerIsAssistant) {
      const forbidden = targets.some(
        (t) => t.uploadedById !== profile.id || t.publicationStatus === 'published',
      );
      if (forbidden) {
        res.status(403).json({
          error: 'Assistant Admins can only organize their own unpublished documents.',
        });
        return;
      }
    }

    const allowedIds = targets.map((t) => t.id);
    await db
      .update(studyMaterials)
      .set({ folderId, updatedById: profile.id, updatedAt: new Date() })
      .where(inArray(studyMaterials.id, allowedIds));

    await logAuditEntry({
      actorId: profile.id,
      actorRole: profile.role,
      action: 'documents_moved_to_folder',
      entityType: 'document_folder',
      entityId: folderId,
      result: 'success',
      details: { count: allowedIds.length, materialIds: allowedIds },
    });

    res.json({ updatedCount: allowedIds.length, folderId });
  } catch {
    res.status(500).json({ error: 'Could not move selected documents.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Dedicated Analytics Endpoint (Real DB aggregates, role-scoped)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const callerIsMain = isMainAdminRole(activeRole);
    const callerIsAssistant = isAssistantAdminRole(activeRole);

    const rangeParam = String(req.query.range || '30d');
    const days = rangeParam === '7d' ? 7 : rangeParam === '90d' ? 90 : rangeParam === 'all' ? 0 : 30;
    const sinceDate = days > 0 ? new Date(Date.now() - days * 86400_000) : null;

    // Build zero-filled daily bucket map for 7d/30d/90d charts
    const bucketMap = new Map<string, { date: string; uploads: number; notices: number }>();
    if (days > 0 && days <= 90) {
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today.getTime() - i * 86400_000);
        const key = d.toISOString().slice(0, 10);
        bucketMap.set(key, { date: key, uploads: 0, notices: 0 });
      }
    }

    const materialFilter = callerIsAssistant
      ? eq(studyMaterials.uploadedById, profile.id)
      : undefined;

    const [
      statusRows,
      typeRows,
      matTotalsRes,
      uploadsByDayRows,
      noticesByDayRows,
    ] = await Promise.all([
      db
        .select({
          status: studyMaterials.publicationStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(studyMaterials)
        .where(materialFilter)
        .groupBy(studyMaterials.publicationStatus),
      db
        .select({
          type: studyMaterials.materialType,
          count: sql<number>`count(*)::int`,
        })
        .from(studyMaterials)
        .where(materialFilter)
        .groupBy(studyMaterials.materialType),
      db
        .select({
          total: sql<number>`count(*)::int`,
          downloads: sql<number>`coalesce(sum(${studyMaterials.downloadCount}), 0)::int`,
          published: sql<number>`count(*) filter (where ${studyMaterials.publicationStatus} = 'published')::int`,
          pending: sql<number>`count(*) filter (where ${studyMaterials.publicationStatus} in ('pending_approval', 'pending_review'))::int`,
          syllabus: sql<number>`count(*) filter (where ${studyMaterials.materialType} = 'syllabus')::int`,
        })
        .from(studyMaterials)
        .where(materialFilter),
      db
        .select({
          day: sql<string>`to_char(date_trunc('day', ${studyMaterials.createdAt}), 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(studyMaterials)
        .where(
          and(
            ...(materialFilter ? [materialFilter] : []),
            ...(sinceDate ? [sql`${studyMaterials.createdAt} >= ${sinceDate}`] : []),
          ),
        )
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      db
        .select({
          day: sql<string>`to_char(date_trunc('day', ${announcements.createdAt}), 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(announcements)
        .where(
          and(
            ...(callerIsAssistant ? [eq(announcements.createdById, profile.id)] : []),
            ...(sinceDate ? [sql`${announcements.createdAt} >= ${sinceDate}`] : []),
          ),
        )
        .groupBy(sql`1`)
        .orderBy(sql`1`),
    ]);

    for (const row of uploadsByDayRows) {
      const existing = bucketMap.get(row.day) || { date: row.day, uploads: 0, notices: 0 };
      existing.uploads = Number(row.count || 0);
      bucketMap.set(row.day, existing);
    }
    for (const row of noticesByDayRows) {
      const existing = bucketMap.get(row.day) || { date: row.day, uploads: 0, notices: 0 };
      existing.notices = Number(row.count || 0);
      bucketMap.set(row.day, existing);
    }
    const uploadsTrend = Array.from(bucketMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    if (callerIsAssistant) {
      res.set('Cache-Control', 'no-store');
      res.json({
        scope: 'assistant',
        range: rangeParam,
        summary: {
          totalMaterials: Number(matTotalsRes[0]?.total || 0),
          publishedMaterials: Number(matTotalsRes[0]?.published || 0),
          pendingApprovals: Number(matTotalsRes[0]?.pending || 0),
          totalDownloads: Number(matTotalsRes[0]?.downloads || 0),
          syllabusDocs: Number(matTotalsRes[0]?.syllabus || 0),
        },
        uploadsTrend,
        contentByStatus: statusRows.map((r) => ({ status: r.status, count: Number(r.count || 0) })),
        contentByType: typeRows.map((r) => ({ type: r.type, count: Number(r.count || 0) })),
        contentBySemester: [],
        examTypeCoverage: [],
        topSubjects: [],
        notificationDelivery: null,
        adminContributions: [],
      });
      return;
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000);
    const [
      studentRes,
      activeStudentRes,
      noticeRes,
      pyqRes,
      qRes,
      openReportsRes,
      semesterMatRows,
      semesterSubjectRows,
      semesterPyqRows,
      examTypesRows,
      examQRows,
      examPyqRows,
      examCovRows,
      topSubjectsRows,
      broadcastTotalsRes,
      pushPlatformRows,
      adminUploadRows,
      adminProfilesRows,
    ] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(profiles)
        .where(eq(profiles.role, 'student')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(profiles)
        .where(
          and(
            eq(profiles.role, 'student'),
            eq(profiles.accountStatus, 'active'),
            sql`${profiles.lastActiveAt} >= ${thirtyDaysAgo}`,
          ),
        ),
      db.select({ count: sql<number>`count(*)::int` }).from(announcements),
      db.select({ count: sql<number>`count(*)::int` }).from(previousYearPapers),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(importantQuestions)
        .where(inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS])),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(contentReports)
        .where(inArray(contentReports.status, ['open', 'reviewing'])),
      db
        .select({
          semesterId: semesters.id,
          label: semesters.label,
          semesterNumber: semesters.semesterNumber,
          materials: sql<number>`count(${studyMaterials.id}) filter (where ${studyMaterials.materialType} <> 'syllabus')::int`,
          syllabus: sql<number>`count(${studyMaterials.id}) filter (where ${studyMaterials.materialType} = 'syllabus')::int`,
        })
        .from(semesters)
        .leftJoin(studyMaterials, eq(studyMaterials.semesterId, semesters.id))
        .groupBy(semesters.id, semesters.label, semesters.semesterNumber)
        .orderBy(asc(semesters.semesterNumber)),
      db
        .select({
          semesterId: subjects.semesterId,
          count: sql<number>`count(*)::int`,
        })
        .from(subjects)
        .groupBy(subjects.semesterId),
      db
        .select({
          semesterId: previousYearPapers.semesterId,
          count: sql<number>`count(*)::int`,
        })
        .from(previousYearPapers)
        .groupBy(previousYearPapers.semesterId),
      db
        .select({
          id: examinationTypes.id,
          code: examinationTypes.code,
          name: examinationTypes.name,
        })
        .from(examinationTypes)
        .where(inArray(examinationTypes.code, ['PUT', 'EXTERNAL']))
        .orderBy(asc(examinationTypes.sortOrder)),
      db
        .select({
          examinationTypeId: importantQuestions.examinationTypeId,
          count: sql<number>`count(*)::int`,
        })
        .from(importantQuestions)
        .where(inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS]))
        .groupBy(importantQuestions.examinationTypeId),
      db
        .select({
          examinationTypeId: previousYearPapers.examinationTypeId,
          count: sql<number>`count(*)::int`,
        })
        .from(previousYearPapers)
        .groupBy(previousYearPapers.examinationTypeId),
      db
        .select({
          examinationTypeId: examinationCoverage.examinationTypeId,
          count: sql<number>`count(*)::int`,
        })
        .from(examinationCoverage)
        .groupBy(examinationCoverage.examinationTypeId),
      db
        .select({
          id: subjects.id,
          name: subjects.name,
          code: subjects.code,
          materials: sql<number>`count(${studyMaterials.id})::int`,
          downloads: sql<number>`coalesce(sum(${studyMaterials.downloadCount}), 0)::int`,
        })
        .from(subjects)
        .leftJoin(studyMaterials, eq(studyMaterials.subjectId, subjects.id))
        .groupBy(subjects.id, subjects.name, subjects.code)
        .orderBy(sql`count(${studyMaterials.id}) desc`, sql`coalesce(sum(${studyMaterials.downloadCount}), 0) desc`)
        .limit(8),
      db
        .select({
          broadcasts: sql<number>`count(*)::int`,
          eligibleUsers: sql<number>`coalesce(sum(${notificationBroadcasts.totalEligibleUsers}), 0)::int`,
          inAppCreated: sql<number>`coalesce(sum(${notificationBroadcasts.inAppCreatedCount}), 0)::int`,
          pushSent: sql<number>`coalesce(sum(${notificationBroadcasts.fcmSentCount}), 0)::int`,
          pushFailed: sql<number>`coalesce(sum(${notificationBroadcasts.fcmFailedCount}), 0)::int`,
          pushPruned: sql<number>`coalesce(sum(${notificationBroadcasts.fcmPrunedCount}), 0)::int`,
        })
        .from(notificationBroadcasts),
      db
        .select({
          platform: pushTokens.platform,
          count: sql<number>`count(*)::int`,
        })
        .from(pushTokens)
        .where(eq(pushTokens.isActive, true))
        .groupBy(pushTokens.platform),
      db
        .select({
          uploadedById: studyMaterials.uploadedById,
          count: sql<number>`count(*)::int`,
          published: sql<number>`count(*) filter (where ${studyMaterials.publicationStatus} = 'published')::int`,
        })
        .from(studyMaterials)
        .groupBy(studyMaterials.uploadedById),
      db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          role: profiles.role,
        })
        .from(profiles)
        .where(inArray(profiles.role, ALL_ADMIN_ROLES)),
    ]);

    const semSubjMap = new Map(semesterSubjectRows.map((r) => [r.semesterId, Number(r.count || 0)]));
    const semPyqMap = new Map(semesterPyqRows.map((r) => [r.semesterId, Number(r.count || 0)]));
    const contentBySemester = semesterMatRows.map((r) => ({
      semester: r.label,
      semesterNumber: r.semesterNumber,
      materials: Number(r.materials || 0),
      syllabus: Number(r.syllabus || 0),
      pyqs: semPyqMap.get(r.semesterId) || 0,
      subjects: semSubjMap.get(r.semesterId) || 0,
    }));

    const examQMap = new Map(examQRows.map((r) => [r.examinationTypeId, Number(r.count || 0)]));
    const examPyqMap = new Map(examPyqRows.map((r) => [r.examinationTypeId, Number(r.count || 0)]));
    const examCovMap = new Map(examCovRows.map((r) => [r.examinationTypeId, Number(r.count || 0)]));
    const examTypeCoverage = examTypesRows.map((et) => ({
      code: et.code,
      name: et.name,
      questions: examQMap.get(et.id) || 0,
      pyqs: examPyqMap.get(et.id) || 0,
      coverageMappings: examCovMap.get(et.id) || 0,
    }));

    const uploadMap = new Map(
      adminUploadRows
        .filter((r) => r.uploadedById !== null)
        .map((r) => [r.uploadedById!, { count: Number(r.count || 0), published: Number(r.published || 0) }]),
    );
    const adminContributions = adminProfilesRows
      .filter((a) => {
        if (callerIsMain) return true;
        return a.id === profile.id || isAssistantAdminRole(a.role);
      })
      .map((a) => {
        const stats = uploadMap.get(a.id) || { count: 0, published: 0 };
        return {
          id: a.id,
          name: a.fullName,
          role: getRoleDisplayLabel(a.role),
          uploads: stats.count,
          published: stats.published,
        };
      })
      .sort((a, b) => b.uploads - a.uploads);

    res.set('Cache-Control', 'no-store');
    res.json({
      scope: callerIsMain ? 'main' : 'vice',
      range: rangeParam,
      summary: {
        totalMaterials: Number(matTotalsRes[0]?.total || 0),
        publishedMaterials: Number(matTotalsRes[0]?.published || 0),
        pendingApprovals: Number(matTotalsRes[0]?.pending || 0),
        totalDownloads: Number(matTotalsRes[0]?.downloads || 0),
        syllabusDocs: Number(matTotalsRes[0]?.syllabus || 0),
        totalStudents: Number(studentRes[0]?.count || 0),
        activeStudents: Number(activeStudentRes[0]?.count || 0),
        totalNotices: Number(noticeRes[0]?.count || 0),
        totalPyqs: Number(pyqRes[0]?.count || 0),
        totalQuestions: Number(qRes[0]?.count || 0),
        openReports: Number(openReportsRes[0]?.count || 0),
      },
      uploadsTrend,
      contentByStatus: statusRows.map((r) => ({ status: r.status, count: Number(r.count || 0) })),
      contentByType: typeRows.map((r) => ({ type: r.type, count: Number(r.count || 0) })),
      contentBySemester,
      examTypeCoverage,
      topSubjects: topSubjectsRows.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        materials: Number(s.materials || 0),
        downloads: Number(s.downloads || 0),
      })),
      notificationDelivery: {
        broadcasts: Number(broadcastTotalsRes[0]?.broadcasts || 0),
        eligibleUsers: Number(broadcastTotalsRes[0]?.eligibleUsers || 0),
        inAppCreated: Number(broadcastTotalsRes[0]?.inAppCreated || 0),
        pushSent: Number(broadcastTotalsRes[0]?.pushSent || 0),
        pushFailed: Number(broadcastTotalsRes[0]?.pushFailed || 0),
        pushPruned: Number(broadcastTotalsRes[0]?.pushPruned || 0),
        activeTokensByPlatform: pushPlatformRows.map((p) => ({
          platform: p.platform,
          count: Number(p.count || 0),
        })),
      },
      adminContributions,
    });
  } catch {
    res.status(500).json({ error: 'Could not compute analytics.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. System Status, Email/Push Readiness & Security Posture (no secrets!)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/system/status', requireRole(MANAGEMENT_ROLES), async (_req: AuthRequest, res) => {
  try {
    const start = Date.now();
    await db.execute(sql`SELECT 1`);
    const dbLatencyMs = Date.now() - start;

    const [
      pgVerRes,
      tableCountRes,
      profilesCount,
      materialsCount,
      foldersCount,
      noticesCount,
      pyqsCount,
      questionsCount,
      notificationsCount,
      auditCount,
      vapidCount,
      activeTokensRows,
      examCheckRes,
    ] = await Promise.all([
      db.execute(sql`SELECT version() AS ver`),
      db.execute(sql`SELECT count(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`),
      db.select({ count: sql<number>`count(*)::int` }).from(profiles),
      db.select({ count: sql<number>`count(*)::int` }).from(studyMaterials),
      db.select({ count: sql<number>`count(*)::int` }).from(documentFolders),
      db.select({ count: sql<number>`count(*)::int` }).from(announcements),
      db.select({ count: sql<number>`count(*)::int` }).from(previousYearPapers),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(importantQuestions)
        .where(inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS])),
      db.select({ count: sql<number>`count(*)::int` }).from(notifications),
      db.select({ count: sql<number>`count(*)::int` }).from(auditLogs),
      db.select({ count: sql<number>`count(*)::int` }).from(pushVapidKeys),
      db
        .select({
          tokenType: pushTokens.tokenType,
          count: sql<number>`count(*)::int`,
        })
        .from(pushTokens)
        .where(eq(pushTokens.isActive, true))
        .groupBy(pushTokens.tokenType),
      db.execute(
        sql`SELECT count(*)::int AS cnt FROM pg_constraint WHERE conname = 'exam_types_code_check'`,
      ),
    ]);

    // Check uploads directory safely
    let storageExists = false;
    let storageWritable = false;
    let fileCount = 0;
    let totalBytes = 0;
    try {
      storageExists = fs.existsSync(UPLOADS_DIR);
      if (storageExists) {
        fs.accessSync(UPLOADS_DIR, fs.constants.W_OK);
        storageWritable = true;
        const entries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isFile()) {
            fileCount++;
            try {
              totalBytes += fs.statSync(path.join(UPLOADS_DIR, entry.name)).size;
            } catch {
              // ignore transient file
            }
          }
        }
      }
    } catch {
      storageWritable = false;
    }

    const pgVerRaw = String((pgVerRes.rows?.[0] as any)?.ver || 'PostgreSQL');
    const pgVersion = pgVerRaw.split(',')[0].trim();

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    const resendConfigured = Boolean(process.env.RESEND_API_KEY);
    const sendgridConfigured = Boolean(process.env.SENDGRID_API_KEY);
    const vapidEnvConfigured = Boolean(
      process.env.WEB_PUSH_PUBLIC_KEY?.trim() && process.env.WEB_PUSH_PRIVATE_KEY?.trim(),
    );
    const vapidConfigured = Number(vapidCount[0]?.count || 0) > 0 || vapidEnvConfigured;
    // Server-side FCM delivery is not implemented in Campus Life; push uses Web Push (VAPID) exclusively.
    const fcmConfigured = false;
    const fcmMode: 'not_used' = 'not_used';
    const firebaseAuthVerifyReady = Boolean(
      fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json')),
    );

    const webPushTokens = activeTokensRows
      .filter((r) => r.tokenType === 'webpush')
      .reduce((acc, r) => acc + Number(r.count || 0), 0);
    const fcmTokens = activeTokensRows
      .filter((r) => r.tokenType === 'fcm')
      .reduce((acc, r) => acc + Number(r.count || 0), 0);

    res.set('Cache-Control', 'no-store');
    res.json({
      checkedAt: new Date().toISOString(),
      database: {
        status: 'healthy',
        latencyMs: dbLatencyMs,
        version: pgVersion,
        tableCount: Number((tableCountRes.rows?.[0] as any)?.cnt || 0),
        records: {
          profiles: Number(profilesCount[0]?.count || 0),
          studyMaterials: Number(materialsCount[0]?.count || 0),
          documentFolders: Number(foldersCount[0]?.count || 0),
          announcements: Number(noticesCount[0]?.count || 0),
          pyqs: Number(pyqsCount[0]?.count || 0),
          importantQuestions: Number(questionsCount[0]?.count || 0),
          notifications: Number(notificationsCount[0]?.count || 0),
          auditLogs: Number(auditCount[0]?.count || 0),
        },
      },
      storage: {
        status: storageExists && storageWritable ? 'healthy' : 'warning',
        exists: storageExists,
        writable: storageWritable,
        fileCount,
        totalBytes,
      },
      notifications: {
        vapidConfigured,
        fcmConfigured,
        fcmMode,
        firebaseAuthVerifyReady,
        activeWebPushTokens: webPushTokens,
        activeFcmTokens: fcmTokens,
      },
      email: {
        configured: smtpConfigured || resendConfigured || sendgridConfigured,
        smtpConfigured,
        resendConfigured,
        sendgridConfigured,
      },
      security: {
        magicByteUploadVerification: true,
        rateLimitingActive: true,
        appendOnlyAuditLogs: true,
        tokenVersionRevocation: true,
        examTypeConstraintActive: Number((examCheckRes.rows?.[0] as any)?.cnt || 0) > 0,
        secureCookiesInProd: process.env.NODE_ENV === 'production',
      },
      runtime: {
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.floor(process.uptime()),
      },
    });
  } catch {
    res.status(500).json({ error: 'Could not run system diagnostics.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Platform Settings (PostgreSQL-persisted, Main Admin writes only)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/settings', requireRole(MANAGEMENT_ROLES), async (_req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        settingKey: appSettings.settingKey,
        settingValue: appSettings.settingValue,
        updatedAt: appSettings.updatedAt,
        updatedByName: profiles.fullName,
      })
      .from(appSettings)
      .leftJoin(profiles, eq(appSettings.updatedById, profiles.id));

    const map = new Map(rows.map((r) => [r.settingKey, r]));
    const settings: Record<string, { value: Record<string, unknown>; updatedAt: string | null; updatedByName: string | null }> = {};

    for (const [key, def] of Object.entries(DEFAULT_SETTINGS)) {
      const saved = map.get(key);
      settings[key] = {
        value: { ...def.value, ...(saved?.settingValue || {}) },
        updatedAt: saved?.updatedAt ? new Date(saved.updatedAt).toISOString() : null,
        updatedByName: saved?.updatedByName || null,
      };
    }

    res.set('Cache-Control', 'no-store');
    res.json({ settings });
  } catch {
    res.status(500).json({ error: 'Could not load platform settings.' });
  }
});

router.patch('/settings/:key', requireMainAdmin, async (req: AuthRequest, res) => {
  try {
    const key = String(req.params.key || '');
    const schema = settingsPatchSchemas[key];
    const def = DEFAULT_SETTINGS[key];
    if (!schema || !def) {
      res.status(400).json({ error: 'Unsupported settings group.' });
      return;
    }

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setting values.' });
      return;
    }

    const now = new Date();
    const [existing] = await db
      .select({ id: appSettings.id })
      .from(appSettings)
      .where(eq(appSettings.settingKey, key))
      .limit(1);

    if (existing) {
      await db
        .update(appSettings)
        .set({
          settingValue: parsed.data,
          updatedById: req.profile!.id,
          updatedAt: now,
        })
        .where(eq(appSettings.id, existing.id));
    } else {
      await db.insert(appSettings).values({
        settingKey: key,
        category: def.category,
        settingValue: parsed.data,
        updatedById: req.profile!.id,
        updatedAt: now,
      });
    }

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'settings_updated',
      entityType: 'app_settings',
      entityId: existing?.id ?? null,
      result: 'success',
      details: { key },
    });

    res.json({ key, value: parsed.data, updatedAt: now.toISOString() });
  } catch {
    res.status(500).json({ error: 'Could not save settings.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Version Management & Update History (Admin Read, Main Admin Write)
// ─────────────────────────────────────────────────────────────────────────────
const releaseCreateSchema = z.object({
  version: z
    .string()
    .trim()
    .refine(isValidSemver, 'Version must follow semantic versioning (e.g., 1.0.1).'),
  buildId: z.string().trim().min(1).max(80).optional(),
  status: z.enum(['deployed', 'failed', 'rolled_back']).default('deployed'),
  releaseNotes: z.string().trim().max(1500).default(''),
  changes: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
});

const releasePatchSchema = z.object({
  status: z.enum(['deployed', 'failed', 'rolled_back']).optional(),
  releaseNotes: z.string().trim().max(1500).optional(),
  changes: z.array(z.string().trim().min(1).max(300)).max(30).optional(),
});

router.get('/version', requireRole(MANAGEMENT_ROLES), async (_req: AuthRequest, res) => {
  try {
    const payload = await getAdminVersionStatus();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(payload);
  } catch {
    res.status(500).json({ error: 'Could not load version management status.' });
  }
});

router.post('/version/releases', requireMainAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = releaseCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid release details.' });
      return;
    }

    const { version, status, releaseNotes, changes } = parsed.data;
    const manifest = readDeployedVersionManifest();
    const buildId =
      parsed.data.buildId && parsed.data.buildId.length > 0
        ? parsed.data.buildId
        : version === manifest.version
          ? manifest.buildId
          : `manual-${Date.now()}`;

    const [existing] = await db
      .select({ id: appReleases.id })
      .from(appReleases)
      .where(eq(appReleases.version, version))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: `Release v${version} already exists in update history.` });
      return;
    }

    const [created] = await db
      .insert(appReleases)
      .values({
        version,
        buildId,
        status,
        releaseNotes,
        changes,
        deployedById: req.profile!.id,
        deployedAt: new Date(),
      })
      .returning();

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'release_recorded',
      entityType: 'app_releases',
      entityId: created.id,
      result: 'success',
      details: { version, status },
    });

    res.status(201).json({ release: created });
  } catch {
    res.status(500).json({ error: 'Could not record release entry.' });
  }
});

router.patch('/version/releases/:version', requireMainAdmin, async (req: AuthRequest, res) => {
  try {
    const versionParam = decodeURIComponent(String(req.params.version || '').trim());
    if (!isValidSemver(versionParam)) {
      res.status(400).json({ error: 'Invalid version identifier.' });
      return;
    }

    const parsed = releasePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid release update.' });
      return;
    }

    const [existing] = await db
      .select({ id: appReleases.id })
      .from(appReleases)
      .where(eq(appReleases.version, versionParam))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: `Release v${versionParam} not found.` });
      return;
    }

    const updateData: Partial<typeof appReleases.$inferInsert> = {
      deployedById: req.profile!.id,
    };
    if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
    if (parsed.data.releaseNotes !== undefined) updateData.releaseNotes = parsed.data.releaseNotes;
    if (parsed.data.changes !== undefined) updateData.changes = parsed.data.changes;

    const [updated] = await db
      .update(appReleases)
      .set(updateData)
      .where(eq(appReleases.id, existing.id))
      .returning();

    await logAuditEntry({
      actorId: req.profile!.id,
      actorRole: req.profile!.role,
      action: 'release_updated',
      entityType: 'app_releases',
      entityId: existing.id,
      result: 'success',
      details: { version: versionParam, status: updated.status },
    });

    res.json({ release: updated });
  } catch {
    res.status(500).json({ error: 'Could not update release notes.' });
  }
});

export default router;
