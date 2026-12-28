import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicYears,
  announcements,
  auditLogs,
  branches,
  colleges,
  contentReports,
  courses,
  examinationCoverage,
  examinationTypes,
  importantQuestions,
  notificationBroadcasts,
  notifications,
  previousYearPapers,
  profiles,
  pushTokens,
  questionAnswers,
  semesters,
  storedAvatars,
  storedFiles,
  studyMaterials,
  subjectBranchMappings,
  subjects,
  teamMembers,
  topics,
  units,
  universities,
  userRoles,
} from '../db/schema.ts';
import { isValidSafeUrl } from '../lib/auth-security.ts';
import { optimizeAvatarImage } from '../lib/image-compress.ts';
import {
  broadcastAnnouncementNotification,
  broadcastMaterialPublishedNotification,
  getPublicFcmConfig,
  notifyUserDirect,
  sendTestPushToUser,
} from '../lib/push-service.ts';
import {
  ADMIN_MODULES,
  ALL_ADMIN_ROLES,
  FOUNDER_PROTECTED_MESSAGE,
  FOUNDER_TITLE,
  getAdminLevel,
  getRoleDisplayLabel,
  hasModuleAccess,
  isAssistantAdminRole,
  isCategoryAllowed,
  isFounderAccount,
  isMainAdminRole,
  isPendingStatus,
  isViceAdminRole,
  normalizeRole,
  resolveEffectivePermissions,
  resolveExamPdfModuleByCode,
  type AdminModuleKey,
  type AdminPermissions,
} from '../lib/rbac.ts';
import {
  APPROVED_EXAM_TYPE_CODES,
  APPROVED_EXAM_TYPES,
  APPROVED_QUESTION_MARKS,
  getCleanUnitTitle,
  INVALID_QUESTION_MARKS_ERROR,
  isApprovedQuestionMarks,
} from '../lib/types.ts';
import {
  ADMIN_ROLES,
  getActiveAccessRole,
  logAuditEntry,
  requireAuth,
  requireFounder,
  requireMainAdmin,
  requireModulePermission,
  requirePermission,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import { uploadRateLimiter } from '../middleware/security.ts';
import adminManagementRouter from './admin-management.ts';
import adminPlatformRouter from './admin-platform.ts';

const router = Router();

// Ensure safe uploads directory exists
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function hasValidDocumentMagicBytes(buf: Buffer, ext: string, mime: string): boolean {
  if (buf.length < 5) return false;
  if (ext === '.pdf' && mime === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.png' && mime === 'image/png') {
    return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if ((ext === '.jpg' || ext === '.jpeg') && mime === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === '.webp' && mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only PDF and image files (PNG, JPG, WebP) up to 20 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

async function logAudit(
  actorId: number,
  action: string,
  entityType: string,
  entityId: number | null,
  details: Record<string, unknown> = {},
  actorRole?: string | null,
  result: 'success' | 'denied' | 'failed' = 'success',
) {
  await logAuditEntry({
    actorId,
    actorRole: actorRole ?? null,
    action,
    entityType,
    entityId,
    result,
    details,
  });
}

// Protect EVERY route in admin router with auth + admin RBAC (suspended admins are automatically rejected)
router.use(requireAuth, requireRole(ADMIN_ROLES));
router.use('/', adminManagementRouter);
router.use('/', adminPlatformRouter);

// ─── File Upload (Single & Multi-PDF, magic-byte verified) ───────────────────
router.post(
  '/upload',
  uploadRateLimiter,
  async (req: AuthRequest, res, next) => {
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const uploadModules: AdminModuleKey[] = ['syllabus', 'notes_materials', 'put_pdfs', 'pyq_pdfs'];
    const canUpload =
      isMainAdminRole(activeRole) ||
      perms.canUploadPdfs ||
      uploadModules.some(
        (key) =>
          hasModuleAccess(activeRole, perms, key, 'create') ||
          hasModuleAccess(activeRole, perms, key, 'edit'),
      );
    if (!canUpload) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: 'file_upload',
        result: 'denied',
      });
      res.status(403).json({ error: 'You do not have permission to upload documents.' });
      return;
    }
    next();
  },
  (req: AuthRequest, res) => {
    upload.array('files', 10)(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
        return;
      }
      const files = (req.files as Express.Multer.File[]) || [];
      if (!files.length) {
        res.status(400).json({ error: 'Please select at least one PDF or image file.' });
        return;
      }

      // Validate file signatures before persisting any file
      const validated: Array<{ file: Express.Multer.File; ext: string }> = [];
      for (const f of files) {
        const ext = path.extname(f.originalname).toLowerCase();
        if (!f.buffer || !hasValidDocumentMagicBytes(f.buffer, ext, f.mimetype)) {
          res.status(400).json({
            error: `File "${path.basename(f.originalname)}" failed content verification. Upload a genuine PDF, PNG, JPG, or WebP file.`,
          });
          return;
        }
        validated.push({ file: f, ext });
      }

      const savedFiles: Array<{
        fileUrl: string;
        fileName: string;
        fileSizeBytes: number;
        mimeType: string;
      }> = [];
      const writtenPaths: string[] = [];
      const writtenDbKeys: string[] = [];

      try {
        for (const { file, ext } of validated) {
          const safeName = `${crypto.randomUUID()}${ext}`;
          const destination = path.resolve(UPLOADS_DIR, safeName);
          if (!destination.startsWith(UPLOADS_DIR + path.sep)) {
            throw new Error('Invalid destination path.');
          }
          // Persist permanently in PostgreSQL so uploaded PDFs survive restarts & redeployments
          await db
            .insert(storedFiles)
            .values({
              filename: safeName,
              mimeType: file.mimetype,
              dataBase64: file.buffer.toString('base64'),
              sizeBytes: file.size,
            })
            .onConflictDoNothing();
          writtenDbKeys.push(safeName);

          try {
            fs.mkdirSync(UPLOADS_DIR, { recursive: true });
            fs.writeFileSync(destination, file.buffer);
            writtenPaths.push(destination);
          } catch {
            // Local disk acts purely as a warm cache; PostgreSQL is authoritative
          }
          savedFiles.push({
            fileUrl: `/api/files/${safeName}`,
            fileName: path.basename(file.originalname),
            fileSizeBytes: file.size,
            mimeType: file.mimetype,
          });
        }
        res.json({ files: savedFiles });
      } catch {
        for (const p of writtenPaths) {
          try {
            if (fs.existsSync(p)) fs.unlinkSync(p);
          } catch {
            // ignore rollback cleanup error
          }
        }
        if (writtenDbKeys.length > 0) {
          try {
            await db.delete(storedFiles).where(inArray(storedFiles.filename, writtenDbKeys));
          } catch {
            // ignore rollback cleanup error
          }
        }
        res.status(500).json({ error: 'Could not store uploaded files.' });
      }
    });
  },
);

// ─── Dashboard Stats (Role-scoped across all 3 admin levels) ──────────────────
router.get('/stats', async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const activeRole = getActiveAccessRole(profile);
    const callerIsMain = isMainAdminRole(activeRole);
    const callerIsAssistant = isAssistantAdminRole(activeRole);

    if (callerIsAssistant) {
      // Strictly scoped view: Assistant Admins see ONLY their own uploads, notices, and actions
      const [
        statusBreakdownRows,
        subjectRes,
        publishedMatRes,
        publishedSylRes,
        pyqRes,
        questionRes,
        myNoticesRes,
        recentMaterials,
        recentAnnouncements,
        recentActivities,
      ] = await Promise.all([
        db
          .select({
            status: studyMaterials.publicationStatus,
            count: sql<number>`count(*)::int`,
          })
          .from(studyMaterials)
          .where(eq(studyMaterials.uploadedById, profile.id))
          .groupBy(studyMaterials.publicationStatus),
        db.select({ count: sql<number>`count(*)::int` }).from(subjects),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(studyMaterials)
          .where(
            and(
              eq(studyMaterials.publicationStatus, 'published'),
              sql`${studyMaterials.materialType} <> 'syllabus'`,
            ),
          ),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(studyMaterials)
          .where(
            and(
              eq(studyMaterials.publicationStatus, 'published'),
              eq(studyMaterials.materialType, 'syllabus'),
            ),
          ),
        db.select({ count: sql<number>`count(*)::int` }).from(previousYearPapers),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(importantQuestions)
          .where(inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS])),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(announcements)
          .where(eq(announcements.createdById, profile.id)),
        db
          .select({
            id: studyMaterials.id,
            title: studyMaterials.title,
            materialType: studyMaterials.materialType,
            publicationStatus: studyMaterials.publicationStatus,
            createdAt: studyMaterials.createdAt,
            subjectName: subjects.name,
            courseShortName: courses.shortName,
            yearLabel: academicYears.label,
            uploadedByName: profiles.fullName,
          })
          .from(studyMaterials)
          .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
          .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
          .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
          .leftJoin(profiles, eq(studyMaterials.uploadedById, profiles.id))
          .leftJoin(
            academicYears,
            sql`${academicYears.id} = COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
          )
          .where(eq(studyMaterials.uploadedById, profile.id))
          .orderBy(desc(studyMaterials.createdAt))
          .limit(6),
        db
          .select({
            id: announcements.id,
            title: announcements.title,
            category: announcements.category,
            publicationStatus: announcements.publicationStatus,
            createdAt: announcements.createdAt,
          })
          .from(announcements)
          .where(
            sql`(${announcements.createdById} = ${profile.id} OR ${announcements.publicationStatus} = 'published')`,
          )
          .orderBy(desc(announcements.createdAt))
          .limit(5),
        db
          .select({
            id: auditLogs.id,
            actorRole: auditLogs.actorRole,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            entityId: auditLogs.entityId,
            result: auditLogs.result,
            createdAt: auditLogs.createdAt,
            actorName: profiles.fullName,
            actorEmail: profiles.email,
          })
          .from(auditLogs)
          .leftJoin(profiles, eq(auditLogs.actorId, profiles.id))
          .where(eq(auditLogs.actorId, profile.id))
          .orderBy(desc(auditLogs.createdAt))
          .limit(8),
      ]);

      const pub = { published: 0, pending: 0, approved: 0, rejected: 0, draft: 0, archived: 0 };
      let myUploads = 0;
      for (const row of statusBreakdownRows) {
        const c = row.count ?? 0;
        myUploads += c;
        if (row.status === 'published') pub.published += c;
        else if (row.status === 'pending_approval' || row.status === 'pending_review') pub.pending += c;
        else if (row.status === 'approved') pub.approved += c;
        else if (row.status === 'rejected') pub.rejected += c;
        else if (row.status === 'draft') pub.draft += c;
        else if (row.status === 'archived') pub.archived += c;
      }

      res.set('Cache-Control', 'no-store');
      res.json({
        stats: {
          scope: 'assistant',
          students: 0,
          activeStudents: 0,
          admins: 0,
          viceAdmins: 0,
          assistantAdmins: 0,
          universities: 0,
          courses: 0,
          branches: 0,
          subjects: subjectRes[0]?.count ?? 0,
          publishedMaterials: publishedMatRes[0]?.count ?? 0,
          publishedSyllabi: publishedSylRes[0]?.count ?? 0,
          publishedNotices: 0,
          totalNotifications: 0,
          pendingApprovals: pub.pending,
          pendingDrafts: pub.draft + pub.pending,
          pyqs: pyqRes[0]?.count ?? 0,
          questions: questionRes[0]?.count ?? 0,
          openReports: 0,
          myUploads,
          myPublished: pub.published,
          myPending: pub.pending,
          myRejected: pub.rejected,
          myDrafts: pub.draft,
          myNotices: myNoticesRes[0]?.count ?? 0,
          publicationStats: pub,
        },
        recentMaterials,
        recentAnnouncements,
        recentActivities,
        adminActivityOverview: [],
      });
      return;
    }

    const [
      studentsRes,
      activeStudentsRes,
      adminRoleCounts,
      univRes,
      courseRes,
      branchRes,
      subjectRes,
      publishedMatRes,
      publishedSylRes,
      publishedNoticesRes,
      pendingNoticesRes,
      totalNotifRes,
      statusBreakdownRows,
      pyqRes,
      questionRes,
      reportsRes,
      recentMaterials,
      recentAnnouncements,
      recentActivities,
      adminUsersList,
      uploadCountsByAdmin,
      actionCountsByAdmin,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(profiles).where(eq(profiles.role, 'student')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(profiles)
        .where(and(eq(profiles.role, 'student'), eq(profiles.accountStatus, 'active'))),
      db
        .select({
          role: profiles.role,
          count: sql<number>`count(*)::int`,
        })
        .from(profiles)
        .where(inArray(profiles.role, ADMIN_ROLES))
        .groupBy(profiles.role),
      db.select({ count: sql<number>`count(*)::int` }).from(universities),
      db.select({ count: sql<number>`count(*)::int` }).from(courses),
      db.select({ count: sql<number>`count(*)::int` }).from(branches),
      db.select({ count: sql<number>`count(*)::int` }).from(subjects),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(studyMaterials)
        .where(
          and(
            eq(studyMaterials.publicationStatus, 'published'),
            sql`${studyMaterials.materialType} <> 'syllabus'`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(studyMaterials)
        .where(
          and(
            eq(studyMaterials.publicationStatus, 'published'),
            eq(studyMaterials.materialType, 'syllabus'),
          ),
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(announcements)
        .where(eq(announcements.publicationStatus, 'published')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(announcements)
        .where(inArray(announcements.publicationStatus, ['pending_approval', 'pending_review'])),
      db.select({ count: sql<number>`count(*)::int` }).from(notifications),
      db
        .select({
          status: studyMaterials.publicationStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(studyMaterials)
        .groupBy(studyMaterials.publicationStatus),
      db.select({ count: sql<number>`count(*)::int` }).from(previousYearPapers),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(importantQuestions)
        .where(inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS])),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(contentReports)
        .where(eq(contentReports.status, 'open')),
      db
        .select({
          id: studyMaterials.id,
          title: studyMaterials.title,
          materialType: studyMaterials.materialType,
          publicationStatus: studyMaterials.publicationStatus,
          createdAt: studyMaterials.createdAt,
          subjectName: subjects.name,
          courseShortName: courses.shortName,
          yearLabel: academicYears.label,
          uploadedByName: profiles.fullName,
        })
        .from(studyMaterials)
        .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
        .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
        .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
        .leftJoin(profiles, eq(studyMaterials.uploadedById, profiles.id))
        .leftJoin(
          academicYears,
          sql`${academicYears.id} = COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
        )
        .orderBy(desc(studyMaterials.createdAt))
        .limit(6),
      db
        .select({
          id: announcements.id,
          title: announcements.title,
          category: announcements.category,
          publicationStatus: announcements.publicationStatus,
          createdAt: announcements.createdAt,
        })
        .from(announcements)
        .orderBy(desc(announcements.createdAt))
        .limit(5),
      callerIsMain
        ? (() => {
            const q = db
              .select({
                id: auditLogs.id,
                actorRole: auditLogs.actorRole,
                action: auditLogs.action,
                entityType: auditLogs.entityType,
                entityId: auditLogs.entityId,
                result: auditLogs.result,
                createdAt: auditLogs.createdAt,
                actorName: profiles.fullName,
                actorEmail: profiles.email,
              })
              .from(auditLogs)
              .leftJoin(profiles, eq(auditLogs.actorId, profiles.id));
            return profile.activityViewClearedAt
              ? q
                  .where(gt(auditLogs.createdAt, new Date(profile.activityViewClearedAt)))
                  .orderBy(desc(auditLogs.createdAt))
                  .limit(8)
              : q.orderBy(desc(auditLogs.createdAt)).limit(8);
          })()
        : db
            .select({
              id: auditLogs.id,
              actorRole: auditLogs.actorRole,
              action: auditLogs.action,
              entityType: auditLogs.entityType,
              entityId: auditLogs.entityId,
              result: auditLogs.result,
              createdAt: auditLogs.createdAt,
              actorName: profiles.fullName,
              actorEmail: profiles.email,
            })
            .from(auditLogs)
            .leftJoin(profiles, eq(auditLogs.actorId, profiles.id))
            .where(
              sql`(${auditLogs.actorId} = ${profile.id} OR ${auditLogs.actorRole} IN ('assistant_admin', 'content_manager', 'faculty'))`,
            )
            .orderBy(desc(auditLogs.createdAt))
            .limit(8),
      db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          role: profiles.role,
        })
        .from(profiles)
        .where(
          callerIsMain
            ? inArray(profiles.role, ADMIN_ROLES)
            : sql`(${profiles.id} = ${profile.id} OR ${profiles.role} IN ('assistant_admin', 'content_manager', 'faculty'))`,
        )
        .limit(20),
      db
        .select({
          actorId: studyMaterials.uploadedById,
          count: sql<number>`count(*)::int`,
        })
        .from(studyMaterials)
        .groupBy(studyMaterials.uploadedById),
      db
        .select({
          actorId: auditLogs.actorId,
          count: sql<number>`count(*)::int`,
        })
        .from(auditLogs)
        .groupBy(auditLogs.actorId),
    ]);

    let admins = 0;
    let viceAdmins = 0;
    let assistantAdmins = 0;
    for (const r of adminRoleCounts) {
      const c = r.count ?? 0;
      admins += c;
      if (r.role === 'vice_admin' || r.role === 'university_admin') viceAdmins += c;
      else if (r.role === 'assistant_admin' || r.role === 'content_manager' || r.role === 'faculty') {
        assistantAdmins += c;
      }
    }

    const pub = { published: 0, pending: 0, approved: 0, rejected: 0, draft: 0, archived: 0 };
    for (const row of statusBreakdownRows) {
      const c = row.count ?? 0;
      if (row.status === 'published') pub.published += c;
      else if (row.status === 'pending_approval' || row.status === 'pending_review') pub.pending += c;
      else if (row.status === 'approved') pub.approved += c;
      else if (row.status === 'rejected') pub.rejected += c;
      else if (row.status === 'draft') pub.draft += c;
      else if (row.status === 'archived') pub.archived += c;
    }

    const uploadMap = new Map<number, number>();
    for (const u of uploadCountsByAdmin) {
      if (u.actorId != null) uploadMap.set(u.actorId, u.count ?? 0);
    }
    const actionMap = new Map<number, number>();
    for (const a of actionCountsByAdmin) {
      if (a.actorId != null) actionMap.set(a.actorId, a.count ?? 0);
    }

    const adminActivityOverview = adminUsersList
      .map((adm) => ({
        id: adm.id,
        fullName: adm.fullName,
        role: adm.role,
        uploadCount: uploadMap.get(adm.id) ?? 0,
        actionCount: actionMap.get(adm.id) ?? 0,
      }))
      .sort((a, b) => b.actionCount + b.uploadCount - (a.actionCount + a.uploadCount))
      .slice(0, 6);

    const pendingApprovals = pub.pending + (pendingNoticesRes[0]?.count ?? 0);

    res.set('Cache-Control', 'no-store');
    res.json({
      stats: {
        scope: 'platform',
        students: studentsRes[0]?.count ?? 0,
        activeStudents: activeStudentsRes[0]?.count ?? 0,
        admins,
        viceAdmins,
        assistantAdmins,
        universities: univRes[0]?.count ?? 0,
        courses: courseRes[0]?.count ?? 0,
        branches: branchRes[0]?.count ?? 0,
        subjects: subjectRes[0]?.count ?? 0,
        publishedMaterials: publishedMatRes[0]?.count ?? 0,
        publishedSyllabi: publishedSylRes[0]?.count ?? 0,
        publishedNotices: publishedNoticesRes[0]?.count ?? 0,
        totalNotifications: totalNotifRes[0]?.count ?? 0,
        pendingApprovals,
        pendingDrafts: pub.draft + pendingApprovals,
        pyqs: pyqRes[0]?.count ?? 0,
        questions: questionRes[0]?.count ?? 0,
        openReports: reportsRes[0]?.count ?? 0,
        publicationStats: pub,
      },
      recentMaterials,
      recentAnnouncements,
      recentActivities,
      adminActivityOverview,
    });
  } catch (error) {
    console.error('Admin stats error:', error);
    res.status(500).json({ error: 'Unable to load admin statistics.' });
  }
});

// ─── Academic Structure CRUD ─────────────────────────────────────────────────
router.post('/universities', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(200),
      shortName: z.string().trim().min(2).max(40),
      code: z.string().trim().min(2).max(30),
      city: z.string().trim().max(100).optional(),
      state: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please fill in all required university fields.' });
      return;
    }
    const [created] = await db
      .insert(universities)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase() })
      .returning();

    // Create only the two globally approved examination types for the new university
    if (created) {
      await db.insert(examinationTypes).values(
        APPROVED_EXAM_TYPES.map((et) => ({
          universityId: created.id,
          name: et.name,
          code: et.code,
          description: et.description,
          sortOrder: et.sortOrder,
        })),
      );
      await logAudit(req.profile!.id, 'create', 'university', created.id, { code: created.code });
    }
    res.status(201).json({ university: created });
  } catch (error) {
    console.error('Create university error:', error);
    res.status(500).json({ error: 'Could not add university.' });
  }
});

router.put('/universities/:id', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid university ID.' });
      return;
    }
    const schema = z.object({
      name: z.string().trim().min(2).max(200),
      shortName: z.string().trim().min(2).max(40),
      code: z.string().trim().min(2).max(30),
      city: z.string().trim().max(100).optional(),
      state: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please fill in all required university fields.' });
      return;
    }
    const [updated] = await db
      .update(universities)
      .set({ ...parsed.data, code: parsed.data.code.toUpperCase(), updatedAt: new Date() })
      .where(eq(universities.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'University not found.' });
      return;
    }
    await logAudit(req.profile!.id, 'update', 'university', id, { code: updated.code });
    res.json({ university: updated });
  } catch (error) {
    console.error('Update university error:', error);
    res.status(500).json({ error: 'Could not update university.' });
  }
});

router.delete('/universities/:id', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid university ID.' });
      return;
    }
    await db.delete(universities).where(eq(universities.id, id));
    await logAudit(req.profile!.id, 'delete', 'university', id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete university.' });
  }
});

router.post('/colleges', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      universityId: z.number().int().positive(),
      name: z.string().trim().min(2).max(200),
      shortName: z.string().trim().max(60).optional(),
      code: z.string().trim().min(2).max(30),
      city: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid college details.' });
      return;
    }
    const [created] = await db
      .insert(colleges)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase() })
      .returning();
    await logAudit(req.profile!.id, 'create', 'college', created?.id ?? null);
    res.status(201).json({ college: created });
  } catch {
    res.status(500).json({ error: 'Could not add college.' });
  }
});

router.post('/courses', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      universityId: z.number().int().positive(),
      name: z.string().trim().min(2).max(160),
      shortName: z.string().trim().min(2).max(30),
      code: z.string().trim().min(2).max(20),
      durationYears: z.number().int().min(1).max(6),
      totalSemesters: z.number().int().min(1).max(12),
      hasBranches: z.boolean().default(false),
      description: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid course details.' });
      return;
    }
    const [created] = await db
      .insert(courses)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase() })
      .returning();

    if (created) {
      // Automatically generate configurable academic years and semesters
      let semCounter = 1;
      const baseSemsPerYear = Math.ceil(created.totalSemesters / created.durationYears);
      for (let y = 1; y <= created.durationYears; y++) {
        const suffix = y === 1 ? '1st' : y === 2 ? '2nd' : y === 3 ? '3rd' : `${y}th`;
        const [yr] = await db
          .insert(academicYears)
          .values({ courseId: created.id, yearNumber: y, label: `${suffix} Year` })
          .returning();
        for (let k = 0; k < baseSemsPerYear && semCounter <= created.totalSemesters; k++) {
          await db.insert(semesters).values({
            courseId: created.id,
            academicYearId: yr!.id,
            semesterNumber: semCounter,
            label: `Semester ${semCounter}`,
          });
          semCounter++;
        }
      }
      await logAudit(req.profile!.id, 'create', 'course', created.id, { shortName: created.shortName });
    }
    res.status(201).json({ course: created });
  } catch (error) {
    console.error('Create course error:', error);
    res.status(500).json({ error: 'Could not add course.' });
  }
});

router.put('/courses/:id', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid course ID.' });
      return;
    }
    const schema = z.object({
      universityId: z.number().int().positive(),
      name: z.string().trim().min(2).max(160),
      shortName: z.string().trim().min(2).max(30),
      code: z.string().trim().min(2).max(20),
      durationYears: z.number().int().min(1).max(6),
      totalSemesters: z.number().int().min(1).max(12),
      hasBranches: z.boolean().default(false),
      description: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid course details.' });
      return;
    }
    const [updated] = await db
      .update(courses)
      .set({ ...parsed.data, code: parsed.data.code.toUpperCase() })
      .where(eq(courses.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    await logAudit(req.profile!.id, 'update', 'course', id, { shortName: updated.shortName });
    res.json({ course: updated });
  } catch {
    res.status(500).json({ error: 'Could not update course.' });
  }
});

router.delete('/courses/:id', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid course ID.' });
      return;
    }
    await db.delete(courses).where(eq(courses.id, id));
    await logAudit(req.profile!.id, 'delete', 'course', id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete course.' });
  }
});

router.post('/branches', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      courseId: z.number().int().positive(),
      name: z.string().trim().min(2).max(160),
      shortName: z.string().trim().min(2).max(30),
      code: z.string().trim().min(2).max(30),
      description: z.string().trim().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branch details.' });
      return;
    }
    const [created] = await db
      .insert(branches)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase() })
      .returning();
    await logAudit(req.profile!.id, 'create', 'branch', created?.id ?? null);
    res.status(201).json({ branch: created });
  } catch {
    res.status(500).json({ error: 'Could not add branch.' });
  }
});

router.put('/branches/:id', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid branch ID.' });
      return;
    }
    const schema = z.object({
      courseId: z.number().int().positive(),
      name: z.string().trim().min(2).max(160),
      shortName: z.string().trim().min(2).max(30),
      code: z.string().trim().min(2).max(30),
      description: z.string().trim().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branch details.' });
      return;
    }
    const [updated] = await db
      .update(branches)
      .set({ ...parsed.data, code: parsed.data.code.toUpperCase() })
      .where(eq(branches.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Branch not found.' });
      return;
    }
    await logAudit(req.profile!.id, 'update', 'branch', id);
    res.json({ branch: updated });
  } catch {
    res.status(500).json({ error: 'Could not update branch.' });
  }
});

router.delete('/branches/:id', requireRole(['super_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid branch ID.' });
      return;
    }
    await db.delete(branches).where(eq(branches.id, id));
    await logAudit(req.profile!.id, 'delete', 'branch', id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete branch.' });
  }
});

// ─── Academic Years & Semesters CRUD ─────────────────────────────────────────
router.post('/academic-years', requireModulePermission('subjects_semesters', 'create', 'You do not have permission to add academic years.'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      courseId: z.number().int().positive(),
      yearNumber: z.number().int().min(1).max(6),
      label: z.string().trim().min(2).max(60),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid academic year details.' });
      return;
    }
    const [created] = await db.insert(academicYears).values(parsed.data).returning();
    await logAudit(req.profile!.id, 'create', 'academic_year', created?.id ?? null);
    res.status(201).json({ academicYear: created });
  } catch {
    res.status(500).json({ error: 'Could not add academic year.' });
  }
});

router.put('/academic-years/:id', requireModulePermission('subjects_semesters', 'edit', 'You do not have permission to edit academic years.'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid academic year ID.' });
      return;
    }
    const schema = z.object({
      yearNumber: z.number().int().min(1).max(6),
      label: z.string().trim().min(2).max(60),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid academic year details.' });
      return;
    }
    const [updated] = await db
      .update(academicYears)
      .set(parsed.data)
      .where(eq(academicYears.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Academic year not found.' });
      return;
    }
    await logAudit(req.profile!.id, 'update', 'academic_year', id);
    res.json({ academicYear: updated });
  } catch {
    res.status(500).json({ error: 'Could not update academic year.' });
  }
});

router.delete('/academic-years/:id', requireModulePermission('subjects_semesters', 'delete', 'You do not have permission to delete academic years.'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid academic year ID.' });
      return;
    }
    await db.delete(academicYears).where(eq(academicYears.id, id));
    await logAudit(req.profile!.id, 'delete', 'academic_year', id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete academic year.' });
  }
});

router.post('/semesters', requireModulePermission('subjects_semesters', 'create', 'You do not have permission to add semesters.'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      courseId: z.number().int().positive(),
      academicYearId: z.number().int().positive(),
      semesterNumber: z.number().int().min(1).max(12),
      label: z.string().trim().min(2).max(60),
      assignedGroup: z.enum(['group_a', 'group_b']).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid semester details.' });
      return;
    }
    const [created] = await db
      .insert(semesters)
      .values({
        courseId: parsed.data.courseId,
        academicYearId: parsed.data.academicYearId,
        semesterNumber: parsed.data.semesterNumber,
        label: parsed.data.label,
        assignedGroup: parsed.data.assignedGroup ?? null,
      })
      .returning();
    await logAudit(req.profile!.id, 'create', 'semester', created?.id ?? null);
    res.status(201).json({ semester: created });
  } catch {
    res.status(500).json({ error: 'Could not add semester.' });
  }
});

router.put('/semesters/:id', requireModulePermission('subjects_semesters', 'edit', 'You do not have permission to edit semesters.'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid semester ID.' });
      return;
    }
    const schema = z.object({
      academicYearId: z.number().int().positive(),
      semesterNumber: z.number().int().min(1).max(12),
      label: z.string().trim().min(2).max(60),
      assignedGroup: z.enum(['group_a', 'group_b']).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid semester details.' });
      return;
    }
    const nextAssignedGroup =
      parsed.data.assignedGroup !== undefined ? parsed.data.assignedGroup : undefined;
    const [updated] = await db
      .update(semesters)
      .set({
        academicYearId: parsed.data.academicYearId,
        semesterNumber: parsed.data.semesterNumber,
        label: parsed.data.label,
        ...(nextAssignedGroup !== undefined ? { assignedGroup: nextAssignedGroup } : {}),
      })
      .where(eq(semesters.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Semester not found.' });
      return;
    }
    if (nextAssignedGroup !== undefined) {
      await db
        .update(profiles)
        .set({ firstYearGroup: nextAssignedGroup, updatedAt: new Date() })
        .where(eq(profiles.semesterId, id));
    }
    await logAudit(req.profile!.id, 'update', 'semester', id, {
      assignedGroup: updated.assignedGroup ?? null,
    });
    res.json({ semester: updated });
  } catch {
    res.status(500).json({ error: 'Could not update semester.' });
  }
});

router.delete('/semesters/:id', requireModulePermission('subjects_semesters', 'delete', 'You do not have permission to delete semesters.'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid semester ID.' });
      return;
    }
    await db.delete(semesters).where(eq(semesters.id, id));
    await logAudit(req.profile!.id, 'delete', 'semester', id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete semester.' });
  }
});

// ─── Subjects, Units & Topics ────────────────────────────────────────────────
async function resolveNormalizedFirstYearGroup(
  requested: 'common' | 'group_a' | 'group_b' | null | undefined,
  semesterId?: number | null,
  academicYearId?: number | null,
): Promise<{ ok: true; value: 'common' | 'group_a' | 'group_b' } | { ok: false; error: string }> {
  let effectiveYearNumber: number | null = null;
  let semesterAssignedGroup: 'group_a' | 'group_b' | null = null;
  if (semesterId && semesterId > 0) {
    const [sem] = await db
      .select({
        academicYearId: semesters.academicYearId,
        assignedGroup: semesters.assignedGroup,
      })
      .from(semesters)
      .where(eq(semesters.id, semesterId))
      .limit(1);
    semesterAssignedGroup =
      sem?.assignedGroup === 'group_a' || sem?.assignedGroup === 'group_b'
        ? sem.assignedGroup
        : null;
    if (!academicYearId && sem?.academicYearId) {
      const [yr] = await db
        .select({ yearNumber: academicYears.yearNumber })
        .from(academicYears)
        .where(eq(academicYears.id, sem.academicYearId))
        .limit(1);
      effectiveYearNumber = yr?.yearNumber ?? null;
    }
  }
  if (academicYearId && academicYearId > 0) {
    const [yr] = await db
      .select({ yearNumber: academicYears.yearNumber })
      .from(academicYears)
      .where(eq(academicYears.id, academicYearId))
      .limit(1);
    effectiveYearNumber = yr?.yearNumber ?? null;
  }
  if (requested === 'group_a' || requested === 'group_b') {
    return { ok: true, value: requested };
  }
  if (semesterAssignedGroup) {
    return { ok: true, value: semesterAssignedGroup };
  }
  if (effectiveYearNumber !== 1) return { ok: true, value: 'common' };
  return {
    ok: false,
    error: 'Please select Group A or Group B for 1st-year items.',
  };
}

router.get('/subjects', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: subjects.id,
        universityId: subjects.universityId,
        courseId: subjects.courseId,
        semesterId: subjects.semesterId,
        name: subjects.name,
        code: subjects.code,
        credits: subjects.credits,
        subjectCategory: subjects.subjectCategory,
        electiveAllBranches: subjects.electiveAllBranches,
        isSharedFirstYear: subjects.isSharedFirstYear,
        firstYearGroup: subjects.firstYearGroup,
        description: subjects.description,
        semesterLabel: semesters.label,
        yearLabel: academicYears.label,
        yearNumber: academicYears.yearNumber,
        courseShortName: courses.shortName,
      })
      .from(subjects)
      .leftJoin(semesters, eq(subjects.semesterId, semesters.id))
      .leftJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
      .leftJoin(courses, eq(subjects.courseId, courses.id))
      .orderBy(asc(subjects.code));

    const ids = rows.map((r) => r.id);
    const [mappings, unitRows] = await Promise.all([
      ids.length ? db.select().from(subjectBranchMappings).where(inArray(subjectBranchMappings.subjectId, ids)) : Promise.resolve([]),
      ids.length ? db.select().from(units).where(inArray(units.subjectId, ids)).orderBy(asc(units.unitNumber)) : Promise.resolve([]),
    ]);

    const branchMap = new Map<number, number[]>();
    for (const m of mappings) {
      const list = branchMap.get(m.subjectId) ?? [];
      list.push(m.branchId);
      branchMap.set(m.subjectId, list);
    }

    const unitMap = new Map<number, typeof unitRows>();
    for (const u of unitRows) {
      const list = unitMap.get(u.subjectId) ?? [];
      list.push(u);
      unitMap.set(u.subjectId, list);
    }

    res.json({
      subjects: rows.map((r) => ({
        ...r,
        subjectCategory:
          r.subjectCategory === 'common' || r.subjectCategory === 'elective' || r.subjectCategory === 'branch'
            ? r.subjectCategory
            : r.isSharedFirstYear
              ? 'common'
              : 'branch',
        branchIds: branchMap.get(r.id) ?? [],
        units: (unitMap.get(r.id) ?? []).map((u) => ({
          ...u,
          title: getCleanUnitTitle(u.unitNumber, u.title) || '',
        })),
      })),
    });
  } catch (error) {
    console.error('Admin subjects error:', error);
    res.status(500).json({ error: 'Unable to load subjects.' });
  }
});

router.post(
  '/subjects',
  requireModulePermission('subjects_semesters', 'create', 'You do not have permission to add subjects.'),
  async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      universityId: z.number().int().positive(),
      courseId: z.number().int().positive(),
      semesterId: z.number().int().positive(),
      name: z.string().trim().min(2).max(160),
      code: z.string().trim().min(2).max(40),
      credits: z.number().int().min(1).max(10).default(4),
      subjectCategory: z.enum(['branch', 'common', 'elective']).optional(),
      electiveAllBranches: z.boolean().default(false),
      isSharedFirstYear: z.boolean().default(false),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      description: z.string().trim().max(500).optional(),
      branchIds: z.array(z.number().int().positive()).default([]),
      defaultUnitCount: z.number().int().min(0).max(10).default(5),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subject details.' });
      return;
    }

    const effectiveCategory =
      parsed.data.subjectCategory ?? (parsed.data.isSharedFirstYear ? 'common' : 'branch');
    const isCommon = effectiveCategory === 'common';
    const effectiveElectiveAll = effectiveCategory === 'elective' && parsed.data.electiveAllBranches;
    const uniqueBranchIds = isCommon || effectiveElectiveAll ? [] : Array.from(new Set(parsed.data.branchIds));

    const [courseRow] = await db
      .select({ hasBranches: courses.hasBranches })
      .from(courses)
      .where(eq(courses.id, parsed.data.courseId))
      .limit(1);

    if (courseRow?.hasBranches) {
      if (effectiveCategory === 'branch' && uniqueBranchIds.length === 0) {
        res.status(400).json({ error: 'Please assign at least one branch for a branch-specific subject.' });
        return;
      }
      if (effectiveCategory === 'elective' && !effectiveElectiveAll && uniqueBranchIds.length === 0) {
        res.status(400).json({ error: 'Please select applicable branches or mark this elective as open to all branches.' });
        return;
      }
    }

    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      parsed.data.semesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    const [created] = await db
      .insert(subjects)
      .values({
        universityId: parsed.data.universityId,
        courseId: parsed.data.courseId,
        semesterId: parsed.data.semesterId,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        credits: parsed.data.credits,
        subjectCategory: effectiveCategory,
        electiveAllBranches: effectiveElectiveAll,
        isSharedFirstYear: isCommon,
        firstYearGroup: normalizedFirstYearGroup,
        description: parsed.data.description || '',
      })
      .returning();

    if (created) {
      if (uniqueBranchIds.length) {
        await db
          .insert(subjectBranchMappings)
          .values(uniqueBranchIds.map((bId) => ({ subjectId: created.id, branchId: bId })))
          .onConflictDoNothing();
      }
      if (parsed.data.defaultUnitCount > 0) {
        await db.insert(units).values(
          Array.from({ length: parsed.data.defaultUnitCount }, (_, i) => ({
            subjectId: created.id,
            unitNumber: i + 1,
            title: '',
          })),
        );
      }
      await logAudit(req.profile!.id, 'create', 'subject', created.id, {
        code: created.code,
        category: effectiveCategory,
        firstYearGroup: normalizedFirstYearGroup,
        branchIds: uniqueBranchIds,
      });
    }
    res.status(201).json({ subject: created });
  } catch (error) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'A subject with this code already exists in the selected semester.' });
      return;
    }
    console.error('Create subject error:', error);
    res.status(500).json({ error: 'Could not add subject.' });
  }
});

router.put(
  '/subjects/:id',
  requireModulePermission('subjects_semesters', 'edit', 'You do not have permission to edit subjects.'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subject ID.' });
      return;
    }
    const schema = z.object({
      universityId: z.number().int().positive(),
      courseId: z.number().int().positive(),
      semesterId: z.number().int().positive(),
      name: z.string().trim().min(2).max(160),
      code: z.string().trim().min(2).max(40),
      credits: z.number().int().min(1).max(10).default(4),
      subjectCategory: z.enum(['branch', 'common', 'elective']).optional(),
      electiveAllBranches: z.boolean().default(false),
      isSharedFirstYear: z.boolean().default(false),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      description: z.string().trim().max(500).optional(),
      branchIds: z.array(z.number().int().positive()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subject details.' });
      return;
    }

    const effectiveCategory =
      parsed.data.subjectCategory ?? (parsed.data.isSharedFirstYear ? 'common' : 'branch');
    const isCommon = effectiveCategory === 'common';
    const effectiveElectiveAll = effectiveCategory === 'elective' && parsed.data.electiveAllBranches;
    const uniqueBranchIds = isCommon || effectiveElectiveAll ? [] : Array.from(new Set(parsed.data.branchIds));

    const [courseRow] = await db
      .select({ hasBranches: courses.hasBranches })
      .from(courses)
      .where(eq(courses.id, parsed.data.courseId))
      .limit(1);

    if (courseRow?.hasBranches) {
      if (effectiveCategory === 'branch' && uniqueBranchIds.length === 0) {
        res.status(400).json({ error: 'Please assign at least one branch for a branch-specific subject.' });
        return;
      }
      if (effectiveCategory === 'elective' && !effectiveElectiveAll && uniqueBranchIds.length === 0) {
        res.status(400).json({ error: 'Please select applicable branches or mark this elective as open to all branches.' });
        return;
      }
    }

    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      parsed.data.semesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    const [updated] = await db
      .update(subjects)
      .set({
        universityId: parsed.data.universityId,
        courseId: parsed.data.courseId,
        semesterId: parsed.data.semesterId,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        credits: parsed.data.credits,
        subjectCategory: effectiveCategory,
        electiveAllBranches: effectiveElectiveAll,
        isSharedFirstYear: isCommon,
        firstYearGroup: normalizedFirstYearGroup,
        description: parsed.data.description || '',
      })
      .where(eq(subjects.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }

    await db.delete(subjectBranchMappings).where(eq(subjectBranchMappings.subjectId, id));
    if (uniqueBranchIds.length) {
      await db
        .insert(subjectBranchMappings)
        .values(uniqueBranchIds.map((bId) => ({ subjectId: id, branchId: bId })))
        .onConflictDoNothing();
    }

    await logAudit(req.profile!.id, 'update', 'subject', id, {
      code: updated.code,
      category: effectiveCategory,
      firstYearGroup: normalizedFirstYearGroup,
      branchIds: uniqueBranchIds,
    });
    res.json({ subject: updated });
  } catch (error) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'A subject with this code already exists in the selected semester.' });
      return;
    }
    console.error('Update subject error:', error);
    res.status(500).json({ error: 'Could not update subject.' });
  }
});

router.delete(
  '/subjects/:id',
  requireModulePermission('subjects_semesters', 'delete', 'You do not have permission to delete subjects.'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subject ID.' });
      return;
    }
    await db.delete(subjects).where(eq(subjects.id, id));
    await logAudit(req.profile!.id, 'delete', 'subject', id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete subject.' });
  }
});

router.post(
  '/units',
  requireModulePermission('subjects_semesters', 'create', 'You do not have permission to manage units.'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        subjectId: z.number().int().positive(),
        unitNumber: z.number().int().min(1).max(20),
        title: z.string().trim().max(200).optional().default(''),
        description: z.string().trim().max(500).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid unit details.' });
        return;
      }
      const cleanTitle = getCleanUnitTitle(parsed.data.unitNumber, parsed.data.title) || '';
      const [created] = await db
        .insert(units)
        .values({
          subjectId: parsed.data.subjectId,
          unitNumber: parsed.data.unitNumber,
          title: cleanTitle,
          description: parsed.data.description,
        })
        .returning();
      res.status(201).json({ unit: created });
    } catch {
      res.status(500).json({ error: 'Could not add unit.' });
    }
  },
);

router.put(
  '/units/:id',
  requireModulePermission('subjects_semesters', 'edit', 'You do not have permission to manage units.'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid unit ID.' });
        return;
      }
      const schema = z.object({
        unitNumber: z.number().int().min(1).max(20).optional(),
        title: z.string().trim().max(200).optional(),
        description: z.string().trim().max(500).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid unit details.' });
        return;
      }
      const [existing] = await db.select().from(units).where(eq(units.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Unit not found.' });
        return;
      }
      const nextUnitNumber = parsed.data.unitNumber ?? existing.unitNumber;
      const nextTitle =
        parsed.data.title !== undefined
          ? getCleanUnitTitle(nextUnitNumber, parsed.data.title) || ''
          : getCleanUnitTitle(nextUnitNumber, existing.title) || '';
      const [updated] = await db
        .update(units)
        .set({
          unitNumber: nextUnitNumber,
          title: nextTitle,
          ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        })
        .where(eq(units.id, id))
        .returning();
      res.json({ unit: updated });
    } catch {
      res.status(500).json({ error: 'Could not update unit.' });
    }
  },
);

router.delete(
  '/units/:id',
  requireModulePermission('subjects_semesters', 'delete', 'You do not have permission to manage units.'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid unit ID.' });
        return;
      }
      const [deleted] = await db.delete(units).where(eq(units.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Unit not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Could not delete unit. Make sure no materials or questions are linked to it.' });
    }
  },
);

router.post(
  '/topics',
  requireModulePermission('subjects_semesters', 'create', 'You do not have permission to manage topics.'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        unitId: z.number().int().positive(),
        title: z.string().trim().min(2).max(200),
        description: z.string().trim().max(500).optional(),
        orderIndex: z.number().int().min(1).default(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid topic details.' });
        return;
      }
      const [created] = await db.insert(topics).values(parsed.data).returning();
      res.status(201).json({ topic: created });
    } catch {
      res.status(500).json({ error: 'Could not add topic.' });
    }
  },
);

const INVALID_EXAM_TYPE_ERROR =
  'Only PUT (Pre-University Test) and External Semester Examination (AKTU) are permitted exam types.';

async function isApprovedExaminationTypeId(examTypeId?: number | null): Promise<boolean> {
  if (examTypeId == null) return true;
  const [match] = await db
    .select({ id: examinationTypes.id })
    .from(examinationTypes)
    .where(
      and(
        eq(examinationTypes.id, examTypeId),
        inArray(examinationTypes.code, [...APPROVED_EXAM_TYPE_CODES]),
      ),
    )
    .limit(1);
  return Boolean(match);
}

async function resolveExamPdfModule(examTypeId?: number | null): Promise<AdminModuleKey> {
  if (!examTypeId) return 'pyq_pdfs';
  const [match] = await db
    .select({ code: examinationTypes.code })
    .from(examinationTypes)
    .where(eq(examinationTypes.id, examTypeId))
    .limit(1);
  return resolveExamPdfModuleByCode(match?.code);
}

// ─── Examination Coverage ────────────────────────────────────────────────────
router.get('/exam-coverage', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: examinationCoverage.id,
        examinationTypeId: examinationCoverage.examinationTypeId,
        subjectId: examinationCoverage.subjectId,
        unitIds: examinationCoverage.unitIds,
        examDate: examinationCoverage.examDate,
        examTime: examinationCoverage.examTime,
        maxMarks: examinationCoverage.maxMarks,
        durationMinutes: examinationCoverage.durationMinutes,
        notes: examinationCoverage.notes,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        examTypeName: examinationTypes.name,
      })
      .from(examinationCoverage)
      .innerJoin(subjects, eq(examinationCoverage.subjectId, subjects.id))
      .innerJoin(examinationTypes, eq(examinationCoverage.examinationTypeId, examinationTypes.id))
      .where(inArray(examinationTypes.code, [...APPROVED_EXAM_TYPE_CODES]));
    res.json({ coverage: rows });
  } catch {
    res.status(500).json({ error: 'Could not load examination coverage.' });
  }
});

router.post(
  '/exam-coverage',
  requirePermission((p) => p.canManageAcademic, 'You do not have permission to manage exam coverage.'),
  async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      examinationTypeId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      unitIds: z.array(z.number().int().positive()).default([]),
      examDate: z.string().trim().max(40).nullable().optional(),
      examTime: z.string().trim().max(40).nullable().optional(),
      maxMarks: z.number().int().positive().max(300).nullable().optional(),
      durationMinutes: z.number().int().positive().max(360).nullable().optional(),
      notes: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exam coverage details.' });
      return;
    }
    if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }
    const [created] = await db.insert(examinationCoverage).values(parsed.data).returning();
    await logAudit(req.profile!.id, 'create', 'examination_coverage', created?.id ?? null);
    res.status(201).json({ coverage: created });
  } catch {
    res.status(500).json({ error: 'Could not save examination coverage.' });
  }
});

function removeLocalUploadedFile(fileUrl?: string | null) {
  if (!fileUrl || !fileUrl.startsWith('/api/files/')) return;
  const filename = path.basename(fileUrl.replace('/api/files/', ''));
  if (!filename || filename === '.' || filename === '..') return;
  void db
    .delete(storedFiles)
    .where(eq(storedFiles.filename, filename))
    .catch(() => {});
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // non-fatal cleanup error
  }
}

// ─── Study Materials CRUD & Publishing ───────────────────────────────────────
router.get('/materials', async (req: AuthRequest, res) => {
  try {
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const canViewSyllabus = hasModuleAccess(activeRole, perms, 'syllabus', 'view');
    const canViewNotes = hasModuleAccess(activeRole, perms, 'notes_materials', 'view');
    if (!canViewSyllabus && !canViewNotes) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: 'module:study_materials',
        result: 'denied',
      });
      res.status(403).json({ error: 'You do not have permission to view syllabus or study materials.' });
      return;
    }

    const materialFilter =
      canViewSyllabus && canViewNotes
        ? undefined
        : canViewSyllabus
          ? eq(studyMaterials.materialType, 'syllabus')
          : sql`${studyMaterials.materialType} <> 'syllabus'`;

    const baseQuery = db
      .select({
        id: studyMaterials.id,
        title: studyMaterials.title,
        description: studyMaterials.description,
        materialType: studyMaterials.materialType,
        publicationStatus: studyMaterials.publicationStatus,
        universityId: studyMaterials.universityId,
        courseId: studyMaterials.courseId,
        branchId: studyMaterials.branchId,
        academicYearId: sql<number | null>`COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
        semesterId: studyMaterials.semesterId,
        subjectId: studyMaterials.subjectId,
        firstYearGroup: studyMaterials.firstYearGroup,
        unitId: studyMaterials.unitId,
        examinationTypeId: studyMaterials.examinationTypeId,
        fileUrl: studyMaterials.fileUrl,
        fileName: studyMaterials.fileName,
        fileSizeBytes: studyMaterials.fileSizeBytes,
        contentBody: studyMaterials.contentBody,
        downloadCount: studyMaterials.downloadCount,
        createdAt: studyMaterials.createdAt,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        unitNumber: units.unitNumber,
        unitTitle: units.title,
        semesterLabel: semesters.label,
        yearLabel: academicYears.label,
        yearNumber: academicYears.yearNumber,
        courseShortName: courses.shortName,
        branchShortName: branches.shortName,
        universityShortName: universities.shortName,
        examTypeName: examinationTypes.name,
      })
      .from(studyMaterials)
      .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
      .leftJoin(units, eq(studyMaterials.unitId, units.id))
      .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
      .leftJoin(
        academicYears,
        sql`${academicYears.id} = COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
      )
      .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
      .leftJoin(branches, eq(studyMaterials.branchId, branches.id))
      .leftJoin(universities, eq(studyMaterials.universityId, universities.id))
      .leftJoin(examinationTypes, eq(studyMaterials.examinationTypeId, examinationTypes.id));

    const rows = await (materialFilter ? baseQuery.where(materialFilter) : baseQuery)
      .orderBy(desc(studyMaterials.createdAt))
      .limit(200);
    res.json({
      materials: rows.map((r) => ({
        ...r,
        unitTitle: getCleanUnitTitle(r.unitNumber, r.unitTitle),
      })),
    });
  } catch (error) {
    console.error('Admin materials list error:', error);
    res.status(500).json({ error: 'Could not load study materials.' });
  }
});

const materialBodySchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(1000).optional(),
    materialType: z.enum([
      'class_notes',
      'unit_notes',
      'topic_notes',
      'pdf',
      'syllabus',
      'practical_file',
      'viva',
      'revision',
      'model_paper',
    ]),
    universityId: z.number().int().positive(),
    courseId: z.number().int().positive(),
    branchId: z.number().int().positive().nullable().optional(),
    academicYearId: z.number().int().positive().nullable().optional(),
    semesterId: z.number().int().positive().nullable().optional(),
    subjectId: z.number().int().positive().nullable().optional(),
    firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
    unitId: z.number().int().positive().nullable().optional(),
    examinationTypeId: z.number().int().positive().nullable().optional(),
    fileUrl: z.string().trim().max(500).optional(),
    fileName: z.string().trim().max(200).optional(),
    fileSizeBytes: z.number().int().min(0).optional(),
    contentBody: z.string().max(100000).optional(),
    publicationStatus: z
      .enum([
        'draft',
        'pending_review',
        'pending_approval',
        'approved',
        'published',
        'rejected',
        'archived',
      ])
      .default('draft'),
  })
  .superRefine((data, ctx) => {
    if (data.materialType !== 'syllabus') {
      if (!data.semesterId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Semester is required for study materials.',
          path: ['semesterId'],
        });
      }
      if (!data.subjectId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Subject is required for study materials.',
          path: ['subjectId'],
        });
      }
    }
    // Note: For materialType === 'syllabus', both Course-wise (no academicYearId/semesterId)
    // and Combined Year-wise (academicYearId set, no semesterId required) are permitted.
  });

function mapMaterialTypeToCategory(materialType: string): string {
  switch (materialType) {
    case 'class_notes':
    case 'unit_notes':
    case 'topic_notes':
      return 'notes';
    case 'practical_file':
    case 'viva':
      return 'practical';
    case 'syllabus':
      return 'syllabus';
    case 'model_paper':
      return 'model_paper';
    case 'revision':
      return 'revision';
    default:
      return 'academic';
  }
}

router.post('/materials', async (req: AuthRequest, res) => {
  try {
    const parsed = materialBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid material fields.' });
      return;
    }
    if (parsed.data.fileUrl && !isValidSafeUrl(parsed.data.fileUrl)) {
      res.status(400).json({ error: 'Invalid file URL scheme.' });
      return;
    }
    if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    const requiredModule: AdminModuleKey =
      parsed.data.materialType === 'syllabus' ? 'syllabus' : 'notes_materials';
    if (!hasModuleAccess(activeRole, perms, requiredModule, 'create')) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${requiredModule}`,
        details: { action: 'create', materialType: parsed.data.materialType },
        result: 'denied',
      });
      res.status(403).json({
        error:
          requiredModule === 'syllabus'
            ? 'You do not have permission to upload syllabus PDFs.'
            : 'You do not have permission to upload notes or study materials.',
      });
      return;
    }

    // Server-side 3-level publishing enforcement
    let effectiveStatus: string = parsed.data.publicationStatus;
    if (isAssistantAdminRole(activeRole) && effectiveStatus === 'published') {
      effectiveStatus = 'pending_approval';
    } else if (
      isViceAdminRole(activeRole) &&
      effectiveStatus === 'published' &&
      !perms.canPublishDirectly
    ) {
      effectiveStatus = 'pending_approval';
    }

    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      parsed.data.materialType === 'syllabus' ? null : (parsed.data.semesterId ?? null),
      parsed.data.academicYearId ?? null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    if (parsed.data.materialType === 'syllabus') {
      if (!parsed.data.academicYearId) {
        res.status(400).json({
          error: 'Please select an academic year for the combined syllabus PDF.',
        });
        return;
      }

      const targetBranchId = parsed.data.branchId ?? null;
      const [existingCombined] = await db
        .select({
          id: studyMaterials.id,
          fileUrl: studyMaterials.fileUrl,
          publishedAt: studyMaterials.publishedAt,
        })
        .from(studyMaterials)
        .where(
          and(
            eq(studyMaterials.materialType, 'syllabus'),
            eq(studyMaterials.universityId, parsed.data.universityId),
            eq(studyMaterials.courseId, parsed.data.courseId),
            eq(studyMaterials.academicYearId, parsed.data.academicYearId),
            eq(studyMaterials.firstYearGroup, normalizedFirstYearGroup),
            sql`${studyMaterials.semesterId} IS NULL`,
            sql`${studyMaterials.subjectId} IS NULL`,
            targetBranchId === null
              ? sql`${studyMaterials.branchId} IS NULL`
              : eq(studyMaterials.branchId, targetBranchId),
          ),
        )
        .limit(1);

      if (existingCombined) {
        const nextFileUrl = parsed.data.fileUrl || existingCombined.fileUrl || '';
        const [replaced] = await db
          .update(studyMaterials)
          .set({
            title: parsed.data.title,
            description: parsed.data.description ?? '',
            universityId: parsed.data.universityId,
            courseId: parsed.data.courseId,
            branchId: targetBranchId,
            academicYearId: parsed.data.academicYearId,
            firstYearGroup: normalizedFirstYearGroup,
            semesterId: null,
            subjectId: null,
            unitId: null,
            examinationTypeId: null,
            fileUrl: nextFileUrl,
            fileName: parsed.data.fileName,
            fileSizeBytes: parsed.data.fileSizeBytes,
            publicationStatus: effectiveStatus,
            publishedAt:
              effectiveStatus === 'published'
                ? existingCombined.publishedAt || new Date()
                : null,
            updatedById: req.profile!.id,
            updatedAt: new Date(),
          })
          .where(eq(studyMaterials.id, existingCombined.id))
          .returning();

        if (
          existingCombined.fileUrl &&
          nextFileUrl &&
          existingCombined.fileUrl !== nextFileUrl
        ) {
          removeLocalUploadedFile(existingCombined.fileUrl);
        }

        await logAudit(
          req.profile!.id,
          'replace_syllabus',
          'study_material',
          replaced.id,
          { title: replaced.title, status: effectiveStatus, firstYearGroup: normalizedFirstYearGroup },
          activeRole,
        );
        res.status(200).json({ material: replaced, replaced: true });
        return;
      }
    }

    const isCombinedSyllabus = parsed.data.materialType === 'syllabus';
    const [created] = await db
      .insert(studyMaterials)
      .values({
        ...parsed.data,
        publicationStatus: effectiveStatus,
        branchId: parsed.data.branchId ?? null,
        academicYearId: parsed.data.academicYearId ?? null,
        firstYearGroup: normalizedFirstYearGroup,
        semesterId: isCombinedSyllabus ? null : (parsed.data.semesterId ?? null),
        subjectId: isCombinedSyllabus ? null : (parsed.data.subjectId ?? null),
        unitId: isCombinedSyllabus ? null : (parsed.data.unitId ?? null),
        examinationTypeId: isCombinedSyllabus ? null : (parsed.data.examinationTypeId ?? null),
        uploadedById: req.profile!.id,
        updatedById: req.profile!.id,
        publishedAt: effectiveStatus === 'published' ? new Date() : null,
      })
      .returning();

    if (created) {
      if (effectiveStatus === 'published' && parsed.data.fileUrl) {
        void broadcastMaterialPublishedNotification({
          materialId: created.id,
          triggeredById: req.profile!.id,
          senderRole: activeRole,
        });
      }
      await logAudit(
        req.profile!.id,
        'create',
        'study_material',
        created.id,
        { title: created.title, status: effectiveStatus },
        activeRole,
      );
    }
    res.status(201).json({ material: created });
  } catch (error) {
    console.error('Create material error:', error);
    res.status(500).json({ error: 'Could not save study material.' });
  }
});

router.put('/materials/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    const parsed = materialBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid material fields.' });
      return;
    }
    if (parsed.data.fileUrl && !isValidSafeUrl(parsed.data.fileUrl)) {
      res.status(400).json({ error: 'Invalid file URL scheme.' });
      return;
    }
    if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }

    const [existing] = await db
      .select({
        id: studyMaterials.id,
        materialType: studyMaterials.materialType,
        fileUrl: studyMaterials.fileUrl,
        publishedAt: studyMaterials.publishedAt,
        uploadedById: studyMaterials.uploadedById,
        publicationStatus: studyMaterials.publicationStatus,
      })
      .from(studyMaterials)
      .where(eq(studyMaterials.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    const existingModule: AdminModuleKey =
      existing.materialType === 'syllabus' ? 'syllabus' : 'notes_materials';
    const targetModule: AdminModuleKey =
      parsed.data.materialType === 'syllabus' ? 'syllabus' : 'notes_materials';
    if (
      !hasModuleAccess(activeRole, perms, existingModule, 'edit') ||
      !hasModuleAccess(activeRole, perms, targetModule, 'edit')
    ) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${targetModule}`,
        entityId: id,
        details: { action: 'edit', existingModule, targetModule },
        result: 'denied',
      });
      res.status(403).json({
        error:
          targetModule === 'syllabus' || existingModule === 'syllabus'
            ? 'You do not have permission to edit syllabus PDFs.'
            : 'You do not have permission to edit study materials.',
      });
      return;
    }

    if (isAssistantAdminRole(activeRole)) {
      if (existing.uploadedById !== req.profile!.id) {
        res.status(403).json({ error: 'You can only edit your own submissions.' });
        return;
      }
      if (!['draft', 'pending_approval', 'pending_review', 'rejected'].includes(existing.publicationStatus)) {
        res.status(403).json({ error: 'Published materials cannot be edited by Assistant Admins.' });
        return;
      }
    }

    let nextStatus: string = parsed.data.publicationStatus;
    if (isAssistantAdminRole(activeRole) && nextStatus === 'published') {
      nextStatus = 'pending_approval';
    } else if (isViceAdminRole(activeRole) && nextStatus === 'published' && !perms.canPublishDirectly) {
      nextStatus = existing.publicationStatus === 'published' ? 'published' : 'pending_approval';
    }

    const isCombinedSyllabus = parsed.data.materialType === 'syllabus';
    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      isCombinedSyllabus ? null : (parsed.data.semesterId ?? null),
      parsed.data.academicYearId ?? null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;
    const nextFileUrl = parsed.data.fileUrl !== undefined ? parsed.data.fileUrl : existing.fileUrl;
    const [updated] = await db
      .update(studyMaterials)
      .set({
        title: parsed.data.title,
        description: parsed.data.description ?? '',
        materialType: parsed.data.materialType,
        universityId: parsed.data.universityId,
        courseId: parsed.data.courseId,
        branchId: parsed.data.branchId ?? null,
        academicYearId: parsed.data.academicYearId ?? null,
        firstYearGroup: normalizedFirstYearGroup,
        semesterId: isCombinedSyllabus ? null : (parsed.data.semesterId ?? null),
        subjectId: isCombinedSyllabus ? null : (parsed.data.subjectId ?? null),
        unitId: isCombinedSyllabus ? null : (parsed.data.unitId ?? null),
        examinationTypeId: isCombinedSyllabus ? null : (parsed.data.examinationTypeId ?? null),
        fileUrl: nextFileUrl ?? '',
        fileName: parsed.data.fileName,
        fileSizeBytes: parsed.data.fileSizeBytes,
        contentBody: parsed.data.contentBody ?? '',
        publicationStatus: nextStatus,
        publishedAt:
          nextStatus === 'published'
            ? existing.publishedAt || new Date()
            : null,
        updatedById: req.profile!.id,
        updatedAt: new Date(),
      })
      .where(eq(studyMaterials.id, id))
      .returning();

    if (existing.fileUrl && nextFileUrl && existing.fileUrl !== nextFileUrl) {
      removeLocalUploadedFile(existing.fileUrl);
    }

    await logAudit(req.profile!.id, 'update', 'study_material', id, {
      title: parsed.data.title,
      status: parsed.data.publicationStatus,
    });
    res.json({ material: updated });
  } catch (error) {
    console.error('Update material error:', error);
    res.status(500).json({ error: 'Could not update study material.' });
  }
});

router.patch('/materials/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const status = String(req.body?.publicationStatus ?? '');
    if (
      ![
        'draft',
        'pending_review',
        'pending_approval',
        'approved',
        'published',
        'rejected',
        'archived',
      ].includes(status)
    ) {
      res.status(400).json({ error: 'Invalid publication status.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const [existing] = await db
      .select({
        id: studyMaterials.id,
        materialType: studyMaterials.materialType,
        publicationStatus: studyMaterials.publicationStatus,
        uploadedById: studyMaterials.uploadedById,
      })
      .from(studyMaterials)
      .where(eq(studyMaterials.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const existingModule: AdminModuleKey =
      existing.materialType === 'syllabus' ? 'syllabus' : 'notes_materials';
    if (
      !hasModuleAccess(activeRole, perms, existingModule, 'edit') &&
      !(status === 'published' && perms.canApproveContent)
    ) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${existingModule}`,
        entityId: id,
        details: { action: 'status_change', status },
        result: 'denied',
      });
      res.status(403).json({ error: 'You do not have permission to change the status of this material.' });
      return;
    }
    if (status === 'published' && isAssistantAdminRole(activeRole)) {
      res.status(403).json({ error: 'Assistant Admins must submit content for approval before publishing.' });
      return;
    }
    if (status === 'published' && isViceAdminRole(activeRole) && !perms.canPublishDirectly) {
      const isPendingItem = isPendingStatus(existing.publicationStatus);
      const isOwnSubmission = existing.uploadedById === req.profile!.id;
      if (!perms.canApproveContent || !isPendingItem || isOwnSubmission) {
        res.status(403).json({
          error: 'You can only publish pending submissions from other contributors without direct-publish permission.',
        });
        return;
      }
    }
    const [updated] = await db
      .update(studyMaterials)
      .set({
        publicationStatus: status,
        publishedAt: status === 'published' ? new Date() : null,
        updatedById: req.profile!.id,
        updatedAt: new Date(),
      })
      .where(eq(studyMaterials.id, id))
      .returning();
    await logAudit(req.profile!.id, 'status_change', 'study_material', id, { status }, activeRole);
    res.json({ material: updated });
  } catch {
    res.status(500).json({ error: 'Could not update material status.' });
  }
});

router.delete('/materials/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const [existing] = await db
      .select({
        id: studyMaterials.id,
        materialType: studyMaterials.materialType,
        fileUrl: studyMaterials.fileUrl,
        publicationStatus: studyMaterials.publicationStatus,
        uploadedById: studyMaterials.uploadedById,
      })
      .from(studyMaterials)
      .where(eq(studyMaterials.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const targetModule: AdminModuleKey =
      existing.materialType === 'syllabus' ? 'syllabus' : 'notes_materials';
    if (!hasModuleAccess(activeRole, perms, targetModule, 'delete')) {
      await logAudit(
        req.profile!.id,
        'delete_denied',
        'study_material',
        id,
        { reason: 'missing_module_permission', module: targetModule },
        activeRole,
        'denied',
      );
      res.status(403).json({
        error:
          targetModule === 'syllabus'
            ? 'You do not have permission to delete syllabus PDFs.'
            : 'You do not have permission to delete study materials.',
      });
      return;
    }
    if (!isMainAdminRole(activeRole)) {
      if (existing.publicationStatus === 'published' && !perms.canDeletePublished) {
        await logAudit(
          req.profile!.id,
          'delete_denied',
          'study_material',
          id,
          { reason: 'published_content' },
          activeRole,
          'denied',
        );
        res.status(403).json({ error: 'You do not have permission to delete published content.' });
        return;
      }
      if (isAssistantAdminRole(activeRole) && existing.uploadedById !== req.profile!.id) {
        res.status(403).json({ error: 'You can only delete your own unpublished submissions.' });
        return;
      }
    }
    await db.delete(studyMaterials).where(eq(studyMaterials.id, id));
    if (existing.fileUrl) {
      removeLocalUploadedFile(existing.fileUrl);
    }
    await logAudit(req.profile!.id, 'delete', 'study_material', id, {}, activeRole);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete material.' });
  }
});

// ─── Important Questions & Bulk CSV Import (STRICTLY 2-Mark & 7-Mark Only) ───
const approvedMarksSchema = z
  .number({ message: INVALID_QUESTION_MARKS_ERROR })
  .int(INVALID_QUESTION_MARKS_ERROR)
  .refine((val) => isApprovedQuestionMarks(val), { message: INVALID_QUESTION_MARKS_ERROR });

router.get(
  '/questions',
  requireModulePermission('important_questions', 'view', 'You do not have permission to view important questions.'),
  async (req: AuthRequest, res) => {
  try {
    const conditions = [inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS])];
    const examTypeId = Number(req.query['examinationTypeId'] ?? req.query['examTypeId']);
    const subjectId = Number(req.query['subjectId']);
    const unitId = Number(req.query['unitId']);
    const rawMarks = req.query['marks'];
    const search = String(req.query['q'] ?? '').trim();

    if (rawMarks !== undefined && rawMarks !== '' && rawMarks !== 'all') {
      const m = Number(rawMarks);
      if (!isApprovedQuestionMarks(m)) {
        res.json({ questions: [] });
        return;
      }
      conditions.push(eq(importantQuestions.marks, m));
    }
    if (examTypeId > 0) conditions.push(eq(importantQuestions.examinationTypeId, examTypeId));
    if (subjectId > 0) conditions.push(eq(importantQuestions.subjectId, subjectId));
    if (unitId > 0) conditions.push(eq(importantQuestions.unitId, unitId));
    if (search) {
      conditions.push(sql`${importantQuestions.questionText} ILIKE ${`%${search}%`}`);
    }

    const rows = await db
      .select({
        id: importantQuestions.id,
        universityId: importantQuestions.universityId,
        courseId: importantQuestions.courseId,
        branchId: importantQuestions.branchId,
        semesterId: importantQuestions.semesterId,
        subjectId: importantQuestions.subjectId,
        firstYearGroup: importantQuestions.firstYearGroup,
        unitId: importantQuestions.unitId,
        examinationTypeId: importantQuestions.examinationTypeId,
        questionText: importantQuestions.questionText,
        marks: importantQuestions.marks,
        difficulty: importantQuestions.difficulty,
        askedInYears: importantQuestions.askedInYears,
        publicationStatus: importantQuestions.publicationStatus,
        createdById: importantQuestions.createdById,
        createdAt: importantQuestions.createdAt,
        updatedAt: importantQuestions.updatedAt,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        unitTitle: units.title,
        unitNumber: units.unitNumber,
        examTypeName: examinationTypes.name,
        examTypeCode: examinationTypes.code,
        semesterLabel: semesters.label,
        yearNumber: academicYears.yearNumber,
      })
      .from(importantQuestions)
      .leftJoin(subjects, eq(importantQuestions.subjectId, subjects.id))
      .leftJoin(units, eq(importantQuestions.unitId, units.id))
      .leftJoin(semesters, eq(importantQuestions.semesterId, semesters.id))
      .leftJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
      .leftJoin(examinationTypes, eq(importantQuestions.examinationTypeId, examinationTypes.id))
      .where(and(...conditions))
      .orderBy(desc(importantQuestions.marks), desc(importantQuestions.createdAt))
      .limit(300);

    const qIds = rows.map((r) => r.id);
    const answers = qIds.length
      ? await db.select().from(questionAnswers).where(inArray(questionAnswers.questionId, qIds))
      : [];
    const answerMap = new Map(answers.map((a) => [a.questionId, a]));

    res.json({
      questions: rows.map((q) => ({
        ...q,
        unitTitle: getCleanUnitTitle(q.unitNumber, q.unitTitle),
        answerText: answerMap.get(q.id)?.answerText ?? '',
        explanation: answerMap.get(q.id)?.explanation ?? '',
      })),
    });
  } catch (err) {
    console.error('Admin load questions error:', err);
    res.status(500).json({ error: 'Could not load questions.' });
  }
});

router.post(
  '/questions',
  requireModulePermission('important_questions', 'create', 'You do not have permission to add important questions.'),
  async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      universityId: z.number().int().positive(),
      courseId: z.number().int().positive(),
      branchId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      unitId: z.number().int().positive().nullable().optional(),
      examinationTypeId: z.number().int().positive().nullable().optional(),
      questionText: z.string().trim().min(5).max(3000),
      marks: approvedMarksSchema,
      difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
      askedInYears: z.string().trim().max(100).optional(),
      answerText: z.string().trim().max(10000).optional(),
      explanation: z.string().trim().max(5000).optional(),
      publicationStatus: z.enum(['draft', 'pending_review', 'published', 'archived']).default('draft'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question fields.' });
      return;
    }
    if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    let effectiveStatus: string = parsed.data.publicationStatus;
    if (
      effectiveStatus === 'published' &&
      (isAssistantAdminRole(activeRole) || (isViceAdminRole(activeRole) && !perms.canPublishDirectly))
    ) {
      effectiveStatus = 'pending_review';
    }

    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      parsed.data.semesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    const created = await db.transaction(async (tx) => {
      const [qRow] = await tx
        .insert(importantQuestions)
        .values({
          universityId: parsed.data.universityId,
          courseId: parsed.data.courseId,
          branchId: parsed.data.branchId ?? null,
          semesterId: parsed.data.semesterId,
          subjectId: parsed.data.subjectId,
          firstYearGroup: normalizedFirstYearGroup,
          unitId: parsed.data.unitId ?? null,
          examinationTypeId: parsed.data.examinationTypeId ?? null,
          questionText: parsed.data.questionText,
          marks: parsed.data.marks,
          difficulty: parsed.data.difficulty,
          askedInYears: parsed.data.askedInYears || '',
          publicationStatus: effectiveStatus,
          createdById: req.profile!.id,
        })
        .returning();

      if (qRow && parsed.data.answerText) {
        await tx.insert(questionAnswers).values({
          questionId: qRow.id,
          answerText: parsed.data.answerText,
          explanation: parsed.data.explanation || '',
          verifiedById: req.profile!.id,
        });
      }
      return qRow;
    });

    await logAudit(req.profile!.id, 'create', 'important_question', created?.id ?? null, { status: effectiveStatus }, activeRole);
    res.status(201).json({ question: created });
  } catch {
    res.status(500).json({ error: 'Could not save question.' });
  }
});

router.patch(
  '/questions/:id/status',
  requireModulePermission('important_questions', 'edit', 'You do not have permission to update important questions.'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const status = String(req.body?.publicationStatus ?? '');
    if (!['draft', 'pending_review', 'published', 'archived'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const [existing] = await db
      .select({
        id: importantQuestions.id,
        publicationStatus: importantQuestions.publicationStatus,
        createdById: importantQuestions.createdById,
      })
      .from(importantQuestions)
      .where(eq(importantQuestions.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    if (status === 'published' && isAssistantAdminRole(activeRole)) {
      res.status(403).json({ error: 'Assistant Admins must submit questions for review before publishing.' });
      return;
    }
    if (status === 'published' && isViceAdminRole(activeRole) && !perms.canPublishDirectly) {
      const canApprove =
        perms.canApproveContent &&
        isPendingStatus(existing.publicationStatus) &&
        existing.createdById !== req.profile!.id;
      if (!canApprove) {
        res.status(403).json({ error: 'You do not have permission to publish this question directly.' });
        return;
      }
    }
    const [updated] = await db
      .update(importantQuestions)
      .set({ publicationStatus: status, updatedAt: new Date() })
      .where(eq(importantQuestions.id, id))
      .returning();
    await logAudit(req.profile!.id, 'status_change', 'important_question', id, { status }, activeRole);
    res.json({ question: updated });
  } catch {
    res.status(500).json({ error: 'Could not update status.' });
  }
});

router.put(
  '/questions/:id',
  requireModulePermission('important_questions', 'edit', 'You do not have permission to edit important questions.'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    const schema = z.object({
      universityId: z.number().int().positive().optional(),
      courseId: z.number().int().positive().optional(),
      branchId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive().optional(),
      subjectId: z.number().int().positive().optional(),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      unitId: z.number().int().positive().nullable().optional(),
      examinationTypeId: z.number().int().positive().nullable().optional(),
      questionText: z.string().trim().min(5).max(3000),
      marks: approvedMarksSchema,
      difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
      askedInYears: z.string().trim().max(100).optional(),
      answerText: z.string().trim().max(10000).optional(),
      explanation: z.string().trim().max(5000).optional(),
      publicationStatus: z.enum(['draft', 'pending_review', 'published', 'archived']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question fields.' });
      return;
    }
    if (
      parsed.data.examinationTypeId !== undefined &&
      !(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))
    ) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }

    const [existing] = await db
      .select()
      .from(importantQuestions)
      .where(eq(importantQuestions.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    if (isAssistantAdminRole(activeRole)) {
      if (existing.createdById !== req.profile!.id || existing.publicationStatus === 'published') {
        res.status(403).json({ error: 'You can only edit your own unpublished questions.' });
        return;
      }
    }

    let effectiveStatus = parsed.data.publicationStatus ?? existing.publicationStatus;
    if (
      effectiveStatus === 'published' &&
      existing.publicationStatus !== 'published' &&
      (isAssistantAdminRole(activeRole) || (isViceAdminRole(activeRole) && !perms.canPublishDirectly))
    ) {
      effectiveStatus = 'pending_review';
    }

    const nextSemesterId = parsed.data.semesterId ?? existing.semesterId;
    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup ?? (existing.firstYearGroup as 'common' | 'group_a' | 'group_b'),
      nextSemesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    const updated = await db.transaction(async (tx) => {
      const [qRow] = await tx
        .update(importantQuestions)
        .set({
          ...(parsed.data.universityId !== undefined ? { universityId: parsed.data.universityId } : {}),
          ...(parsed.data.courseId !== undefined ? { courseId: parsed.data.courseId } : {}),
          ...(parsed.data.branchId !== undefined ? { branchId: parsed.data.branchId } : {}),
          ...(parsed.data.semesterId !== undefined ? { semesterId: parsed.data.semesterId } : {}),
          ...(parsed.data.subjectId !== undefined ? { subjectId: parsed.data.subjectId } : {}),
          firstYearGroup: normalizedFirstYearGroup,
          ...(parsed.data.unitId !== undefined ? { unitId: parsed.data.unitId } : {}),
          ...(parsed.data.examinationTypeId !== undefined
            ? { examinationTypeId: parsed.data.examinationTypeId }
            : {}),
          questionText: parsed.data.questionText,
          marks: parsed.data.marks,
          difficulty: parsed.data.difficulty,
          askedInYears: parsed.data.askedInYears ?? existing.askedInYears ?? '',
          publicationStatus: effectiveStatus,
          updatedAt: new Date(),
        })
        .where(eq(importantQuestions.id, id))
        .returning();

      if (parsed.data.answerText !== undefined || parsed.data.explanation !== undefined) {
        const existingAns = await tx
          .select()
          .from(questionAnswers)
          .where(eq(questionAnswers.questionId, id))
          .limit(1);
        const nextAnswer = parsed.data.answerText ?? existingAns[0]?.answerText ?? '';
        const nextExplanation = parsed.data.explanation ?? existingAns[0]?.explanation ?? '';
        if (nextAnswer.trim()) {
          if (existingAns[0]) {
            await tx
              .update(questionAnswers)
              .set({
                answerText: nextAnswer,
                explanation: nextExplanation,
                verifiedById: req.profile!.id,
                updatedAt: new Date(),
              })
              .where(eq(questionAnswers.id, existingAns[0].id));
          } else {
            await tx.insert(questionAnswers).values({
              questionId: id,
              answerText: nextAnswer,
              explanation: nextExplanation,
              verifiedById: req.profile!.id,
            });
          }
        } else if (existingAns[0]) {
          await tx.delete(questionAnswers).where(eq(questionAnswers.id, existingAns[0].id));
        }
      }
      return qRow;
    });

    await logAudit(
      req.profile!.id,
      'update',
      'important_question',
      id,
      { marks: parsed.data.marks, status: effectiveStatus },
      activeRole,
    );
    res.json({ question: updated });
  } catch (err) {
    console.error('Update question error:', err);
    res.status(500).json({ error: 'Could not update question.' });
  }
});

router.delete(
  '/questions/:id',
  requireModulePermission('important_questions', 'delete', 'You do not have permission to delete important questions.'),
  async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }
    const [existing] = await db
      .select({
        id: importantQuestions.id,
        publicationStatus: importantQuestions.publicationStatus,
        createdById: importantQuestions.createdById,
      })
      .from(importantQuestions)
      .where(eq(importantQuestions.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    if (!isMainAdminRole(activeRole)) {
      if (existing.publicationStatus === 'published' && !perms.canDeletePublished) {
        await logAudit(
          req.profile!.id,
          'delete_denied',
          'important_question',
          id,
          { reason: 'published_content' },
          activeRole,
          'denied',
        );
        res.status(403).json({ error: 'You do not have permission to delete published questions.' });
        return;
      }
      if (isAssistantAdminRole(activeRole) && existing.createdById !== req.profile!.id) {
        res.status(403).json({ error: 'You can only delete your own unpublished questions.' });
        return;
      }
    }

    await db.delete(importantQuestions).where(eq(importantQuestions.id, id));
    await logAudit(req.profile!.id, 'delete', 'important_question', id, {}, activeRole);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete question error:', err);
    res.status(500).json({ error: 'Could not delete question.' });
  }
});

router.post(
  '/questions/import',
  requireModulePermission('important_questions', 'create', 'You do not have permission to import important questions.'),
  async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      universityId: z.number().int().positive(),
      courseId: z.number().int().positive(),
      branchId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      unitId: z.number().int().positive().nullable().optional(),
      examinationTypeId: z.number().int().positive().nullable().optional(),
      publicationStatus: z.enum(['draft', 'pending_review', 'published']).default('draft'),
      rows: z
        .array(
          z.object({
            questionText: z.string().trim().min(5).max(3000),
            marks: approvedMarksSchema,
            difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
            askedInYears: z.string().trim().max(100).optional(),
            answerText: z.string().trim().max(10000).optional(),
          }),
        )
        .min(1)
        .max(200),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid CSV import payload.',
      });
      return;
    }
    if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    let effectiveStatus: string = parsed.data.publicationStatus;
    if (
      effectiveStatus === 'published' &&
      (isAssistantAdminRole(activeRole) || (isViceAdminRole(activeRole) && !perms.canPublishDirectly))
    ) {
      effectiveStatus = 'pending_review';
    }

    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      parsed.data.semesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    const imported = await db.transaction(async (tx) => {
      let count = 0;
      for (const r of parsed.data.rows) {
        const [q] = await tx
          .insert(importantQuestions)
          .values({
            universityId: parsed.data.universityId,
            courseId: parsed.data.courseId,
            branchId: parsed.data.branchId ?? null,
            semesterId: parsed.data.semesterId,
            subjectId: parsed.data.subjectId,
            firstYearGroup: normalizedFirstYearGroup,
            unitId: parsed.data.unitId ?? null,
            examinationTypeId: parsed.data.examinationTypeId ?? null,
            questionText: r.questionText,
            marks: r.marks,
            difficulty: r.difficulty,
            askedInYears: r.askedInYears || '',
            publicationStatus: effectiveStatus,
            createdById: req.profile!.id,
          })
          .returning();
        if (q && r.answerText) {
          await tx.insert(questionAnswers).values({
            questionId: q.id,
            answerText: r.answerText,
            verifiedById: req.profile!.id,
          });
        }
        count++;
      }
      return count;
    });

    await logAudit(req.profile!.id, 'bulk_import', 'important_question', null, { imported, status: effectiveStatus }, activeRole);
    res.status(201).json({ imported, publicationStatus: effectiveStatus });
  } catch {
    res.status(500).json({ error: 'Bulk import failed.' });
  }
});

// ─── PUT & External Examination Question Papers (PDF-Only Uploads) ──────────
function isPdfFileReference(fileUrl?: string | null, fileName?: string | null): boolean {
  const url = String(fileUrl || '').trim().toLowerCase().split('?')[0] || '';
  const name = String(fileName || '').trim().toLowerCase();
  return url.endsWith('.pdf') || name.endsWith('.pdf');
}

router.get('/pyqs', async (req: AuthRequest, res) => {
  try {
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const canViewPut = hasModuleAccess(activeRole, perms, 'put_pdfs', 'view');
    const canViewPyq = hasModuleAccess(activeRole, perms, 'pyq_pdfs', 'view');
    if (!canViewPut && !canViewPyq) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: 'module:exam_pdfs',
        result: 'denied',
      });
      res.status(403).json({ error: 'You do not have permission to view PUT or PYQ PDFs.' });
      return;
    }

    const conditions: any[] = [];
    const examTypeId = Number(req.query['examinationTypeId'] ?? req.query['examTypeId']);
    const examCode = String(req.query['examCode'] ?? '').trim().toUpperCase();
    const semesterId = Number(req.query['semesterId']);
    const subjectId = Number(req.query['subjectId']);
    const search = String(req.query['q'] ?? '').trim();

    if (examCode === 'PUT' && !canViewPut) {
      res.status(403).json({ error: 'You do not have permission to view PUT PDFs.' });
      return;
    }
    if (examCode === 'EXTERNAL' && !canViewPyq) {
      res.status(403).json({ error: 'You do not have permission to view PYQ PDFs.' });
      return;
    }

    if (canViewPut && !canViewPyq) {
      conditions.push(sql`upper(${examinationTypes.code}) = 'PUT'`);
    } else if (!canViewPut && canViewPyq) {
      conditions.push(sql`(${examinationTypes.code} IS NULL OR upper(${examinationTypes.code}) <> 'PUT')`);
    }

    const includeArchivedExternal = String(req.query['includeArchivedExternal'] ?? '') === '1';
    if (!includeArchivedExternal && examCode !== 'EXTERNAL') {
      conditions.push(
        sql`(${examinationTypes.code} IS NULL OR upper(${examinationTypes.code}) <> 'EXTERNAL')`,
      );
    }

    if (examCode && examCode !== 'ALL') {
      if (!APPROVED_EXAM_TYPE_CODES.includes(examCode as 'PUT' | 'EXTERNAL')) {
        res.json({ pyqs: [] });
        return;
      }
      conditions.push(sql`upper(${examinationTypes.code}) = ${examCode}`);
    }
    if (examTypeId > 0) conditions.push(eq(previousYearPapers.examinationTypeId, examTypeId));
    if (semesterId > 0) conditions.push(eq(previousYearPapers.semesterId, semesterId));
    if (subjectId > 0) conditions.push(eq(previousYearPapers.subjectId, subjectId));
    if (search) {
      conditions.push(
        or(
          sql`${previousYearPapers.title} ILIKE ${`%${search}%`}`,
          sql`${subjects.name} ILIKE ${`%${search}%`}`,
          sql`${subjects.code} ILIKE ${`%${search}%`}`,
        ),
      );
    }

    const baseQuery = db
      .select({
        id: previousYearPapers.id,
        title: previousYearPapers.title,
        universityId: previousYearPapers.universityId,
        courseId: previousYearPapers.courseId,
        branchId: previousYearPapers.branchId,
        semesterId: previousYearPapers.semesterId,
        subjectId: previousYearPapers.subjectId,
        firstYearGroup: previousYearPapers.firstYearGroup,
        examinationTypeId: previousYearPapers.examinationTypeId,
        examYear: previousYearPapers.examYear,
        academicSession: previousYearPapers.academicSession,
        publicationStatus: previousYearPapers.publicationStatus,
        fileUrl: previousYearPapers.fileUrl,
        fileName: previousYearPapers.fileName,
        fileSizeBytes: previousYearPapers.fileSizeBytes,
        downloadCount: previousYearPapers.downloadCount,
        uploadedById: previousYearPapers.uploadedById,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        semesterLabel: semesters.label,
        yearNumber: academicYears.yearNumber,
        examTypeName: examinationTypes.name,
        examTypeCode: examinationTypes.code,
        createdAt: previousYearPapers.createdAt,
        updatedAt: previousYearPapers.updatedAt,
      })
      .from(previousYearPapers)
      .leftJoin(subjects, eq(previousYearPapers.subjectId, subjects.id))
      .leftJoin(semesters, eq(previousYearPapers.semesterId, semesters.id))
      .leftJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
      .leftJoin(examinationTypes, eq(previousYearPapers.examinationTypeId, examinationTypes.id));

    const rows = await (conditions.length ? baseQuery.where(and(...conditions)) : baseQuery)
      .orderBy(desc(previousYearPapers.examYear), desc(previousYearPapers.createdAt))
      .limit(200);
    res.json({ pyqs: rows });
  } catch (err) {
    console.error('Admin load PYQs error:', err);
    res.status(500).json({ error: 'Could not load examination PDFs.' });
  }
});

router.post('/pyqs', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(2).max(200),
      universityId: z.number().int().positive(),
      courseId: z.number().int().positive(),
      branchId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive(),
      subjectId: z.number().int().positive(),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      examinationTypeId: z.number().int().positive(),
      examYear: z.number().int().min(1990).max(2100),
      academicSession: z.string().trim().min(4).max(30),
      fileUrl: z.string().trim().min(1, 'Please upload a PDF file.').max(500),
      fileName: z.string().trim().max(200).optional(),
      fileSizeBytes: z.number().int().min(0).optional(),
      publicationStatus: z.enum(['draft', 'pending_review', 'published', 'archived']).default('draft'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid PDF paper fields.' });
      return;
    }
    if (!isValidSafeUrl(parsed.data.fileUrl)) {
      res.status(400).json({ error: 'Invalid file URL scheme.' });
      return;
    }
    if (!isPdfFileReference(parsed.data.fileUrl, parsed.data.fileName)) {
      res.status(400).json({ error: 'Only PDF files (.pdf) are allowed for PUT and External examinations.' });
      return;
    }
    if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
      res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const requiredModule = await resolveExamPdfModule(parsed.data.examinationTypeId);
    if (!hasModuleAccess(activeRole, perms, requiredModule, 'create')) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${requiredModule}`,
        details: { action: 'create', examinationTypeId: parsed.data.examinationTypeId },
        result: 'denied',
      });
      res.status(403).json({
        error:
          requiredModule === 'put_pdfs'
            ? 'You do not have permission to upload PUT PDFs.'
            : 'You do not have permission to upload PYQ PDFs.',
      });
      return;
    }
    let effectiveStatus: string = parsed.data.publicationStatus;
    if (
      effectiveStatus === 'published' &&
      (isAssistantAdminRole(activeRole) || (isViceAdminRole(activeRole) && !perms.canPublishDirectly))
    ) {
      effectiveStatus = 'pending_review';
    }
    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup,
      parsed.data.semesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;
    const [created] = await db
      .insert(previousYearPapers)
      .values({
        ...parsed.data,
        firstYearGroup: normalizedFirstYearGroup,
        publicationStatus: effectiveStatus,
        uploadedById: req.profile!.id,
      })
      .returning();
    await logAudit(req.profile!.id, 'create', 'previous_year_paper', created?.id ?? null, { status: effectiveStatus, firstYearGroup: normalizedFirstYearGroup }, activeRole);
    res.status(201).json({ pyq: created });
  } catch {
    res.status(500).json({ error: 'Could not save examination PDF.' });
  }
});

router.put('/pyqs/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid paper ID.' });
      return;
    }
    const schema = z.object({
      title: z.string().trim().min(2).max(200),
      universityId: z.number().int().positive().optional(),
      courseId: z.number().int().positive().optional(),
      branchId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive().optional(),
      subjectId: z.number().int().positive().optional(),
      firstYearGroup: z.enum(['common', 'group_a', 'group_b']).optional(),
      examinationTypeId: z.number().int().positive().optional(),
      examYear: z.number().int().min(1990).max(2100).optional(),
      academicSession: z.string().trim().min(4).max(30).optional(),
      fileUrl: z.string().trim().max(500).optional(),
      fileName: z.string().trim().max(200).optional(),
      fileSizeBytes: z.number().int().min(0).optional(),
      publicationStatus: z.enum(['draft', 'pending_review', 'published', 'archived']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid PDF paper fields.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(previousYearPapers)
      .where(eq(previousYearPapers.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Examination PDF not found.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const existingModule = await resolveExamPdfModule(existing.examinationTypeId);
    const targetModule =
      parsed.data.examinationTypeId !== undefined
        ? await resolveExamPdfModule(parsed.data.examinationTypeId)
        : existingModule;
    if (
      !hasModuleAccess(activeRole, perms, existingModule, 'edit') ||
      !hasModuleAccess(activeRole, perms, targetModule, 'edit')
    ) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${targetModule}`,
        entityId: id,
        details: { action: 'edit', existingModule, targetModule },
        result: 'denied',
      });
      res.status(403).json({
        error:
          targetModule === 'put_pdfs' || existingModule === 'put_pdfs'
            ? 'You do not have permission to edit PUT PDFs.'
            : 'You do not have permission to edit PYQ PDFs.',
      });
      return;
    }
    if (!isMainAdminRole(activeRole) && isAssistantAdminRole(activeRole)) {
      if (existing.uploadedById !== req.profile!.id || existing.publicationStatus === 'published') {
        res.status(403).json({ error: 'Assistant Admins can only edit their own unpublished PDFs.' });
        return;
      }
    }

    if (parsed.data.examinationTypeId !== undefined) {
      if (!(await isApprovedExaminationTypeId(parsed.data.examinationTypeId))) {
        res.status(400).json({ error: INVALID_EXAM_TYPE_ERROR });
        return;
      }
    }

    const replacingFile = Boolean(parsed.data.fileUrl && parsed.data.fileUrl !== existing.fileUrl);
    if (replacingFile) {
      if (!isValidSafeUrl(parsed.data.fileUrl!)) {
        res.status(400).json({ error: 'Invalid file URL scheme.' });
        return;
      }
      if (!isPdfFileReference(parsed.data.fileUrl, parsed.data.fileName)) {
        res.status(400).json({ error: 'Only PDF files (.pdf) are allowed for PUT and External examinations.' });
        return;
      }
    }

    let nextStatus = parsed.data.publicationStatus ?? existing.publicationStatus;
    if (
      nextStatus === 'published' &&
      (isAssistantAdminRole(activeRole) || (isViceAdminRole(activeRole) && !perms.canPublishDirectly))
    ) {
      nextStatus = 'pending_review';
    }

    const nextSemesterId = parsed.data.semesterId ?? existing.semesterId;
    const groupResult = await resolveNormalizedFirstYearGroup(
      parsed.data.firstYearGroup ?? (existing.firstYearGroup as 'common' | 'group_a' | 'group_b'),
      nextSemesterId,
      null,
    );
    if (!groupResult.ok) {
      res.status(400).json({ error: groupResult.error });
      return;
    }
    const normalizedFirstYearGroup = groupResult.value;

    const [updated] = await db
      .update(previousYearPapers)
      .set({
        title: parsed.data.title,
        universityId: parsed.data.universityId ?? existing.universityId,
        courseId: parsed.data.courseId ?? existing.courseId,
        branchId: parsed.data.branchId !== undefined ? parsed.data.branchId : existing.branchId,
        semesterId: nextSemesterId,
        subjectId: parsed.data.subjectId ?? existing.subjectId,
        firstYearGroup: normalizedFirstYearGroup,
        examinationTypeId: parsed.data.examinationTypeId ?? existing.examinationTypeId,
        examYear: parsed.data.examYear ?? existing.examYear,
        academicSession: parsed.data.academicSession ?? existing.academicSession,
        fileUrl: replacingFile ? parsed.data.fileUrl! : existing.fileUrl,
        fileName: replacingFile ? (parsed.data.fileName || existing.fileName) : existing.fileName,
        fileSizeBytes: replacingFile ? (parsed.data.fileSizeBytes ?? existing.fileSizeBytes) : existing.fileSizeBytes,
        publicationStatus: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(previousYearPapers.id, id))
      .returning();

    if (replacingFile && existing.fileUrl) {
      removeLocalUploadedFile(existing.fileUrl);
    }

    await logAudit(
      req.profile!.id,
      'update',
      'previous_year_paper',
      id,
      { status: nextStatus, replacedFile: replacingFile },
      activeRole,
    );
    res.json({ pyq: updated });
  } catch (err) {
    console.error('Update PYQ error:', err);
    res.status(500).json({ error: 'Could not update examination PDF.' });
  }
});

router.delete('/pyqs/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PYQ ID.' });
      return;
    }
    const [existing] = await db
      .select({
        id: previousYearPapers.id,
        examinationTypeId: previousYearPapers.examinationTypeId,
        fileUrl: previousYearPapers.fileUrl,
        publicationStatus: previousYearPapers.publicationStatus,
        uploadedById: previousYearPapers.uploadedById,
      })
      .from(previousYearPapers)
      .where(eq(previousYearPapers.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'PYQ not found.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const existingModule = await resolveExamPdfModule(existing.examinationTypeId);
    if (!hasModuleAccess(activeRole, perms, existingModule, 'delete')) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${existingModule}`,
        entityId: id,
        details: { action: 'delete' },
        result: 'denied',
      });
      res.status(403).json({
        error:
          existingModule === 'put_pdfs'
            ? 'You do not have permission to delete PUT PDFs.'
            : 'You do not have permission to delete PYQ PDFs.',
      });
      return;
    }
    if (!isMainAdminRole(activeRole)) {
      if (existing.publicationStatus === 'published' && !perms.canDeletePublished) {
        res.status(403).json({ error: 'You do not have permission to delete published papers.' });
        return;
      }
      if (isAssistantAdminRole(activeRole) && existing.uploadedById !== req.profile!.id) {
        res.status(403).json({ error: 'You can only delete your own unpublished papers.' });
        return;
      }
    }
    await db.delete(previousYearPapers).where(eq(previousYearPapers.id, id));
    if (existing.fileUrl) {
      removeLocalUploadedFile(existing.fileUrl);
    }
    await logAudit(req.profile!.id, 'delete', 'previous_year_paper', id, {}, activeRole);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete PYQ.' });
  }
});

router.patch('/pyqs/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const status = String(req.body?.publicationStatus ?? '');
    if (!['draft', 'pending_review', 'published', 'archived'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    const [existing] = await db
      .select({
        id: previousYearPapers.id,
        examinationTypeId: previousYearPapers.examinationTypeId,
        publicationStatus: previousYearPapers.publicationStatus,
        uploadedById: previousYearPapers.uploadedById,
      })
      .from(previousYearPapers)
      .where(eq(previousYearPapers.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'PYQ not found.' });
      return;
    }
    const existingModule = await resolveExamPdfModule(existing.examinationTypeId);
    if (
      !hasModuleAccess(activeRole, perms, existingModule, 'edit') &&
      !(status === 'published' && perms.canApproveContent)
    ) {
      await logAuditEntry({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'access_denied',
        entityType: `module:${existingModule}`,
        entityId: id,
        details: { action: 'status_change', status },
        result: 'denied',
      });
      res.status(403).json({
        error:
          existingModule === 'put_pdfs'
            ? 'You do not have permission to update PUT PDF status.'
            : 'You do not have permission to update PYQ PDF status.',
      });
      return;
    }
    if (status === 'published' && isAssistantAdminRole(activeRole)) {
      res.status(403).json({ error: 'Assistant Admins must submit papers for review before publishing.' });
      return;
    }
    if (status === 'published' && isViceAdminRole(activeRole) && !perms.canPublishDirectly) {
      const canApprove =
        perms.canApproveContent &&
        isPendingStatus(existing.publicationStatus) &&
        existing.uploadedById !== req.profile!.id;
      if (!canApprove) {
        res.status(403).json({ error: 'You do not have permission to publish this paper directly.' });
        return;
      }
    }
    const [updated] = await db
      .update(previousYearPapers)
      .set({ publicationStatus: status, updatedAt: new Date() })
      .where(eq(previousYearPapers.id, id))
      .returning();
    await logAudit(req.profile!.id, 'status_change', 'previous_year_paper', id, { status }, activeRole);
    res.json({ pyq: updated });
  } catch {
    res.status(500).json({ error: 'Could not update PYQ status.' });
  }
});

// ─── Announcements & Smart Push Notification Broadcasts ──────────────────────
router.get('/announcements', async (req: AuthRequest, res) => {
  try {
    const activeRole = getActiveAccessRole(req.profile!);
    const isAssistant = isAssistantAdminRole(activeRole);
    const [rows, broadcastRows] = await Promise.all([
      db
        .select()
        .from(announcements)
        .where(isAssistant ? eq(announcements.createdById, req.profile!.id) : undefined)
        .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
        .limit(100),
      db
        .select()
        .from(notificationBroadcasts)
        .orderBy(desc(notificationBroadcasts.createdAt))
        .limit(200),
    ]);

    const creatorIds = Array.from(
      new Set(rows.map((a) => a.createdById).filter((v): v is number => Boolean(v))),
    );
    const creators = creatorIds.length
      ? await db
          .select({ id: profiles.id, fullName: profiles.fullName, role: profiles.role })
          .from(profiles)
          .where(inArray(profiles.id, creatorIds))
      : [];
    const creatorMap = new Map(creators.map((c) => [c.id, c]));

    const latestBroadcastByAnn = new Map<number, (typeof broadcastRows)[number]>();
    for (const b of broadcastRows) {
      if (b.announcementId && !latestBroadcastByAnn.has(b.announcementId)) {
        latestBroadcastByAnn.set(b.announcementId, b);
      }
    }

    res.json({
      announcements: rows.map((a) => {
        const creator = a.createdById ? creatorMap.get(a.createdById) : null;
        return {
          ...a,
          createdByName: creator?.fullName ?? null,
          createdByRole: creator?.role ?? a.senderRole ?? null,
          latestBroadcast: latestBroadcastByAnn.get(a.id) ?? null,
        };
      }),
    });
  } catch (err) {
    console.error('Admin announcements list error:', err);
    res.status(500).json({ error: 'Could not load announcements.' });
  }
});

const ALLOWED_ANNOUNCEMENT_CATEGORIES = [
  'admission_alert',
  'important_announcement',
  'college_update',
  'event_activity',
  'urgent_alert',
  'exam_schedule',
  'academic_notice',
  'new_material',
  'syllabus_update',
  'college_announcement',
] as const;

router.post('/announcements', async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(3).max(200),
      body: z.string().trim().min(5).max(5000),
      category: z.enum(ALLOWED_ANNOUNCEMENT_CATEGORIES),
      priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
      sendToAllUsers: z.boolean().default(false),
      universityId: z.number().int().positive().nullable().optional(),
      courseId: z.number().int().positive().nullable().optional(),
      branchId: z.number().int().positive().nullable().optional(),
      academicYearId: z.number().int().positive().nullable().optional(),
      semesterId: z.number().int().positive().nullable().optional(),
      isPinned: z.boolean().default(false),
      publicationStatus: z.enum(['published', 'draft', 'pending_approval']).default('published'),
      notifyStudents: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid announcement details.' });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const isMain = isMainAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    // Server-side 3-level publishing enforcement
    let effectiveStatus: string = parsed.data.publicationStatus;
    if (isAssistantAdminRole(activeRole)) {
      // Assistant Admins can only create drafts or submit notices for approval
      effectiveStatus = parsed.data.publicationStatus === 'draft' ? 'draft' : 'pending_approval';
    } else if (isViceAdminRole(activeRole) && effectiveStatus === 'published' && !perms.canPublishDirectly) {
      effectiveStatus = 'pending_approval';
    }

    const effectivePriority =
      parsed.data.category === 'urgent_alert' ? 'urgent' : parsed.data.priority;
    const effectiveAllUsers =
      parsed.data.sendToAllUsers || parsed.data.category === 'admission_alert';
    const canBroadcast = isMain || perms.canSendNotifications;

    const [created] = await db
      .insert(announcements)
      .values({
        title: parsed.data.title,
        body: parsed.data.body,
        category: parsed.data.category,
        priority: effectivePriority,
        sendToAllUsers: effectiveAllUsers,
        universityId: effectiveAllUsers ? null : (parsed.data.universityId ?? null),
        courseId: effectiveAllUsers ? null : (parsed.data.courseId ?? null),
        branchId: effectiveAllUsers ? null : (parsed.data.branchId ?? null),
        academicYearId: effectiveAllUsers ? null : (parsed.data.academicYearId ?? null),
        semesterId: effectiveAllUsers ? null : (parsed.data.semesterId ?? null),
        isPinned: parsed.data.isPinned || effectivePriority === 'urgent',
        publicationStatus: effectiveStatus,
        senderRole: activeRole,
        publishedAt: effectiveStatus === 'published' ? new Date() : null,
        createdById: req.profile!.id,
      })
      .returning();

    let broadcast = null;
    let notifiedCount = 0;

    if (
      created &&
      effectiveStatus === 'published' &&
      canBroadcast &&
      (parsed.data.notifyStudents || effectiveAllUsers)
    ) {
      broadcast = await broadcastAnnouncementNotification({
        announcementId: created.id,
        triggeredById: req.profile!.id,
        senderRole: activeRole,
      });
      notifiedCount = broadcast.inAppCreatedCount;
    }

    if (created && effectiveStatus === 'pending_approval') {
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
        if (reviewer.id === req.profile!.id) continue;
        await notifyUserDirect({
          profileId: reviewer.id,
          title: 'Notice Pending Approval',
          message: `${req.profile!.fullName} (${getRoleDisplayLabel(activeRole)}) submitted "${created.title}" for approval.`,
          category: 'important_announcement',
          linkUrl: '/admin',
          senderRole: activeRole,
          dedupeKey: `ann_pending:${created.id}:${reviewer.id}`,
        });
      }
    }

    await logAudit(
      req.profile!.id,
      effectiveStatus === 'pending_approval' ? 'notice_submitted' : 'create',
      'announcement',
      created?.id ?? null,
      {
        category: parsed.data.category,
        priority: effectivePriority,
        status: effectiveStatus,
        sendToAllUsers: effectiveAllUsers,
        notifiedCount,
        fcmSentCount: broadcast?.fcmSentCount ?? 0,
        fcmStatus: broadcast?.fcmStatus ?? 'not_triggered',
      },
      activeRole,
    );

    res.status(201).json({
      announcement: created,
      notifiedCount,
      broadcast,
      effectiveStatus,
    });
  } catch (err) {
    console.error('Create announcement error:', err);
    res.status(500).json({ error: 'Could not publish announcement.' });
  }
});

// Approve / Reject / Publish / Override notice workflow
router.post('/announcements/:id/review', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const isMain = isMainAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    if (!isMain && (!isViceAdminRole(activeRole) || !perms.canApproveContent)) {
      res.status(403).json({ error: 'You do not have permission to review notices.' });
      return;
    }

    const schema = z.object({
      action: z.enum(['approve_and_publish', 'approve', 'reject']),
      reviewNotes: z.string().trim().max(800).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review action.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(announcements)
      .where(eq(announcements.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    const nextStatus =
      parsed.data.action === 'approve_and_publish'
        ? 'published'
        : parsed.data.action === 'approve'
          ? 'approved'
          : 'rejected';
    const now = new Date();

    const [updated] = await db
      .update(announcements)
      .set({
        publicationStatus: nextStatus,
        reviewNotes: parsed.data.reviewNotes ?? existing.reviewNotes ?? '',
        reviewedById: req.profile!.id,
        reviewedAt: now,
        ...(nextStatus === 'approved' || nextStatus === 'published'
          ? { approvedById: req.profile!.id, approvedAt: now }
          : {}),
        ...(nextStatus === 'published'
          ? { publishedAt: existing.publishedAt || now, senderRole: activeRole }
          : {}),
      })
      .where(eq(announcements.id, id))
      .returning();

    let broadcast = null;
    if (
      nextStatus === 'published' &&
      !existing.notificationSentAt &&
      (isMain || perms.canSendNotifications)
    ) {
      broadcast = await broadcastAnnouncementNotification({
        announcementId: id,
        triggeredById: req.profile!.id,
        senderRole: activeRole,
      });
    }

    if (existing.createdById && existing.createdById !== req.profile!.id) {
      await notifyUserDirect({
        profileId: existing.createdById,
        title: `Notice ${nextStatus === 'published' ? 'published' : nextStatus}: ${existing.title}`,
        message: parsed.data.reviewNotes
          ? `${getRoleDisplayLabel(activeRole)} updated your notice to ${nextStatus}. Note: ${parsed.data.reviewNotes}`
          : `${getRoleDisplayLabel(activeRole)} updated your notice "${existing.title}" to ${nextStatus}.`,
        category: 'important_announcement',
        linkUrl: nextStatus === 'published' ? `/announcements/${id}` : '/admin',
        senderRole: activeRole,
        dedupeKey: `ann_review:${id}:${nextStatus}:${Date.now()}`,
      });
    }

    await logAudit(
      req.profile!.id,
      `notice_${parsed.data.action}`,
      'announcement',
      id,
      { previousStatus: existing.publicationStatus, nextStatus, reviewNotes: parsed.data.reviewNotes || '' },
      activeRole,
    );

    res.json({ announcement: updated, broadcast });
  } catch (err) {
    console.error('Review announcement error:', err);
    res.status(500).json({ error: 'Could not review announcement.' });
  }
});

router.patch('/announcements/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }
    const status = String(req.body?.publicationStatus ?? '');
    if (!['published', 'draft', 'pending_approval', 'archived'].includes(status)) {
      res.status(400).json({ error: 'Invalid publication status.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(announcements)
      .where(eq(announcements.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    const activeRole = getActiveAccessRole(req.profile!);
    const isMain = isMainAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    if (status === 'published') {
      if (isAssistantAdminRole(activeRole)) {
        res.status(403).json({ error: 'Assistant Admins cannot publish notices directly.' });
        return;
      }
      if (isViceAdminRole(activeRole) && !perms.canPublishDirectly && !isPendingStatus(existing.publicationStatus)) {
        res.status(403).json({ error: 'Direct publishing permission has not been granted.' });
        return;
      }
    }

    const [updated] = await db
      .update(announcements)
      .set({
        publicationStatus: status,
        ...(status === 'published'
          ? { publishedAt: existing.publishedAt || new Date(), senderRole: existing.senderRole || activeRole }
          : { publishedAt: null }),
      })
      .where(eq(announcements.id, id))
      .returning();

    let broadcast = null;
    if (
      status === 'published' &&
      !existing.notificationSentAt &&
      (isMain || perms.canSendNotifications)
    ) {
      broadcast = await broadcastAnnouncementNotification({
        announcementId: id,
        triggeredById: req.profile!.id,
        senderRole: activeRole,
      });
    }

    await logAudit(
      req.profile!.id,
      'status_change',
      'announcement',
      id,
      { status, fcmStatus: broadcast?.fcmStatus ?? 'unchanged' },
      activeRole,
    );
    res.json({ announcement: updated, broadcast });
  } catch (err) {
    console.error('Update announcement status error:', err);
    res.status(500).json({ error: 'Could not update announcement status.' });
  }
});

// Trigger / resend push notification broadcast for a published announcement
router.post('/announcements/:id/broadcast', async (req: AuthRequest, res) => {
  try {
    const activeRole = getActiveAccessRole(req.profile!);
    const isMain = isMainAdminRole(activeRole);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );

    if (!isMain && !perms.canSendNotifications) {
      await logAudit(
        req.profile!.id,
        'broadcast_denied',
        'announcement',
        Number(req.params['id']) || null,
        {},
        activeRole,
        'denied',
      );
      res.status(403).json({ error: 'You do not have permission to broadcast notifications.' });
      return;
    }

    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }
    const [ann] = await db
      .select({ id: announcements.id, publicationStatus: announcements.publicationStatus })
      .from(announcements)
      .where(eq(announcements.id, id))
      .limit(1);
    if (!ann) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    if (ann.publicationStatus !== 'published') {
      res.status(400).json({ error: 'Publish the announcement before sending push notifications.' });
      return;
    }

    const force = req.body?.force === true;
    const broadcast = await broadcastAnnouncementNotification({
      announcementId: id,
      triggeredById: req.profile!.id,
      senderRole: activeRole,
      force,
    });

    await logAudit(
      req.profile!.id,
      'broadcast',
      'announcement',
      id,
      {
        force,
        fcmStatus: broadcast.fcmStatus,
        fcmSentCount: broadcast.fcmSentCount,
        fcmFailedCount: broadcast.fcmFailedCount,
      },
      activeRole,
    );

    res.json({ broadcast });
  } catch (err) {
    console.error('Broadcast announcement error:', err);
    res.status(500).json({ error: 'Could not trigger notification broadcast.' });
  }
});

// Smart Push Notification Delivery Statistics (Main Admin & Vice Admin only)
router.get('/notifications/stats', requireRole(['super_admin', 'vice_admin', 'university_admin']), async (_req, res) => {
  try {
    const [
      totalUsersRes,
      activeTokensRes,
      inactiveTokensRes,
      enabledUsersRes,
      broadcastAggRes,
      recentBroadcasts,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(profiles),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(pushTokens)
        .where(eq(pushTokens.isActive, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(pushTokens)
        .where(eq(pushTokens.isActive, false)),
      db
        .select({ count: sql<number>`count(distinct ${pushTokens.profileId})::int` })
        .from(pushTokens)
        .where(eq(pushTokens.isActive, true)),
      db
        .select({
          totalBroadcasts: sql<number>`count(*)::int`,
          totalInAppCreated: sql<number>`coalesce(sum(${notificationBroadcasts.inAppCreatedCount}), 0)::int`,
          totalFcmSent: sql<number>`coalesce(sum(${notificationBroadcasts.fcmSentCount}), 0)::int`,
          totalFcmFailed: sql<number>`coalesce(sum(${notificationBroadcasts.fcmFailedCount}), 0)::int`,
          totalFcmPruned: sql<number>`coalesce(sum(${notificationBroadcasts.fcmPrunedCount}), 0)::int`,
        })
        .from(notificationBroadcasts),
      db
        .select()
        .from(notificationBroadcasts)
        .orderBy(desc(notificationBroadcasts.createdAt))
        .limit(10),
    ]);

    const fcmConfig = await getPublicFcmConfig();
    const agg = broadcastAggRes[0];

    res.json({
      stats: {
        totalRegisteredUsers: totalUsersRes[0]?.count ?? 0,
        usersWithPushDevices: enabledUsersRes[0]?.count ?? 0,
        activeDeviceTokens: activeTokensRes[0]?.count ?? 0,
        expiredOrInactiveTokens: inactiveTokensRes[0]?.count ?? 0,
        totalBroadcasts: agg?.totalBroadcasts ?? 0,
        totalInAppCreated: agg?.totalInAppCreated ?? 0,
        totalFcmSent: agg?.totalFcmSent ?? 0,
        totalFcmFailed: agg?.totalFcmFailed ?? 0,
        totalFcmPruned: agg?.totalFcmPruned ?? 0,
        vapidKeyConfigured: fcmConfig.vapidKeyConfigured,
        projectId: fcmConfig.projectId,
      },
      recentBroadcasts,
    });
  } catch (err) {
    console.error('Notification stats error:', err);
    res.status(500).json({ error: 'Could not load notification delivery statistics.' });
  }
});

// Admin real test push notification (sent strictly to the requesting admin's own devices)
router.post('/notifications/test', async (req: AuthRequest, res) => {
  try {
    const result = await sendTestPushToUser(req.profile!.id);
    await logAudit(req.profile!.id, 'test_push', 'notification', null, {
      fcmStatus: result.fcmStatus,
      fcmSentCount: result.fcmSentCount,
    });
    res.json({ result });
  } catch (err) {
    console.error('Test push error:', err);
    res.status(500).json({ error: 'Unable to send test notification.' });
  }
});

router.delete('/announcements/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }
    const [existing] = await db
      .select({
        id: announcements.id,
        publicationStatus: announcements.publicationStatus,
        createdById: announcements.createdById,
      })
      .from(announcements)
      .where(eq(announcements.id, id))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    const activeRole = getActiveAccessRole(req.profile!);
    const perms =
      req.effectivePermissions ??
      resolveEffectivePermissions(
        req.profile!.role,
        req.profile!.permissions as Partial<AdminPermissions> | null,
        req.profile!.accountStatus,
      );
    if (!isMainAdminRole(activeRole)) {
      if (existing.publicationStatus === 'published' && !perms.canDeletePublished) {
        res.status(403).json({ error: 'You do not have permission to delete published notices.' });
        return;
      }
      if (isAssistantAdminRole(activeRole) && existing.createdById !== req.profile!.id) {
        res.status(403).json({ error: 'You can only delete your own unpublished notices.' });
        return;
      }
    }
    await db.delete(announcements).where(eq(announcements.id, id));
    await logAudit(req.profile!.id, 'delete', 'announcement', id, {}, activeRole);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete announcement.' });
  }
});

// ─── Content Reports (Main Admin & Vice Admin only) ──────────────────────────
router.get('/reports', requireRole(['super_admin', 'vice_admin', 'university_admin']), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: contentReports.id,
        itemType: contentReports.itemType,
        itemId: contentReports.itemId,
        reason: contentReports.reason,
        details: contentReports.details,
        status: contentReports.status,
        createdAt: contentReports.createdAt,
        reporterName: profiles.fullName,
        reporterEmail: profiles.email,
      })
      .from(contentReports)
      .leftJoin(profiles, eq(contentReports.reporterId, profiles.id))
      .orderBy(desc(contentReports.createdAt))
      .limit(100);
    res.json({ reports: rows });
  } catch {
    res.status(500).json({ error: 'Could not load reports.' });
  }
});

router.patch('/reports/:id', requireRole(['super_admin', 'vice_admin', 'university_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const status = String(req.body?.status ?? '');
    if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const [updated] = await db
      .update(contentReports)
      .set({ status, resolvedById: req.profile!.id, updatedAt: new Date() })
      .where(eq(contentReports.id, id))
      .returning();
    await logAudit(req.profile!.id, 'update_status', 'content_report', id, { status });
    res.json({ report: updated });
  } catch {
    res.status(500).json({ error: 'Could not update report.' });
  }
});

// ─── Users & Roles (Assistant Admins BLOCKED from sensitive user info) ────────
router.get(
  '/users',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          email: profiles.email,
          username: profiles.username,
          role: profiles.role,
          accountStatus: profiles.accountStatus,
          authProvider: profiles.authProvider,
          emailVerified: profiles.emailVerified,
          onboardingCompleted: profiles.onboardingCompleted,
          universityId: profiles.universityId,
          courseId: profiles.courseId,
          branchId: profiles.branchId,
          academicYearId: profiles.academicYearId,
          semesterId: profiles.semesterId,
          createdAt: profiles.createdAt,
          universityShortName: universities.shortName,
          courseShortName: courses.shortName,
          branchShortName: branches.shortName,
          yearLabel: academicYears.label,
          semesterLabel: semesters.label,
        })
        .from(profiles)
        .leftJoin(universities, eq(profiles.universityId, universities.id))
        .leftJoin(courses, eq(profiles.courseId, courses.id))
        .leftJoin(branches, eq(profiles.branchId, branches.id))
        .leftJoin(academicYears, eq(profiles.academicYearId, academicYears.id))
        .leftJoin(semesters, eq(profiles.semesterId, semesters.id))
        .orderBy(desc(profiles.createdAt))
        .limit(500);
      const seenUserIds = new Set<number>();
      const uniqueRows = rows.filter((r) => {
        if (seenUserIds.has(r.id)) return false;
        seenUserIds.add(r.id);
        return true;
      });
      res.json({
        users: uniqueRows.map((r) => ({
          ...r,
          isFounder: isFounderAccount(r),
        })),
      });
    } catch {
      res.status(500).json({ error: 'Could not load users.' });
    }
  },
);

router.patch('/users/:id/role', requireFounder, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const rawRole = String(req.body?.role ?? '');
    if (
      ![
        'super_admin',
        'vice_admin',
        'assistant_admin',
        'university_admin',
        'content_manager',
        'faculty',
        'student',
      ].includes(rawRole)
    ) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const role = normalizeRole(rawRole);
    const [existingTarget] = await db
      .select({ id: profiles.id, email: profiles.email, role: profiles.role })
      .from(profiles)
      .where(eq(profiles.id, id))
      .limit(1);
    if (!existingTarget) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (isFounderAccount(existingTarget)) {
      await logAudit(
        req.profile!.id,
        'access_denied',
        'founder_protection',
        id,
        { reason: 'founder_role_change_blocked', attemptedRole: role },
        req.profile!.role,
        'denied',
      );
      res.status(403).json({
        code: 'FOUNDER_PROTECTED',
        error: FOUNDER_PROTECTED_MESSAGE,
      });
      return;
    }
    if (id === req.profile!.id && role !== 'super_admin') {
      res.status(400).json({ error: 'You cannot remove your own Main Admin role.' });
      return;
    }

    const perms = resolveEffectivePermissions(role, null, 'active');
    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(profiles)
        .set({
          role,
          accountStatus: 'active',
          permissions: perms,
          appointedById: role === 'student' ? null : req.profile!.id,
          appointedAt: role === 'student' ? null : now,
          tokenVersion: sql`${profiles.tokenVersion} + 1`,
          updatedAt: now,
        })
        .where(eq(profiles.id, id))
        .returning({ id: profiles.id, email: profiles.email, role: profiles.role });
      if (!row) return null;
      await tx.delete(userRoles).where(eq(userRoles.profileId, id));
      await tx.insert(userRoles).values({
        profileId: id,
        role,
        assignedById: req.profile!.id,
      });
      return row;
    });

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await logAudit(
      req.profile!.id,
      'role_change',
      'profile',
      id,
      { previousRole: existingTarget.role, role },
      req.profile!.role,
    );
    res.json({ user: { ...updated, isFounder: false } });
  } catch {
    res.status(500).json({ error: 'Could not update role.' });
  }
});

// ─── Immutable Audit Logs (append-only; NO edit or delete endpoints exist) ───
router.get(
  '/audit-logs',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const callerIsMain = isMainAdminRole(getActiveAccessRole(req.profile!));
      const clearedAtRaw = callerIsMain ? req.profile!.activityViewClearedAt : null;
      const clearedAt = clearedAtRaw ? new Date(clearedAtRaw) : null;

      const baseQuery = db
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

      const rows = callerIsMain
        ? clearedAt
          ? await baseQuery
              .where(gt(auditLogs.createdAt, clearedAt))
              .orderBy(desc(auditLogs.createdAt))
              .limit(200)
          : await baseQuery.orderBy(desc(auditLogs.createdAt)).limit(200)
        : await baseQuery
            .where(
              sql`(${auditLogs.actorId} = ${req.profile!.id} OR ${auditLogs.actorRole} IN ('assistant_admin', 'content_manager', 'faculty'))`,
            )
            .orderBy(desc(auditLogs.createdAt))
            .limit(150);

      res.set('Cache-Control', 'no-store');
      res.json({
        logs: rows,
        activityViewClearedAt: clearedAt ? clearedAt.toISOString() : null,
      });
    } catch {
      res.status(500).json({ error: 'Could not load audit logs.' });
    }
  },
);

// Super Admin-only: sets a per-admin display cutoff timestamp without deleting or modifying audit_logs
router.post(
  '/audit-logs/clear-view',
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const activeRole = getActiveAccessRole(req.profile!);
      if (!isMainAdminRole(activeRole)) {
        res.status(403).json({ error: 'Only Main / Super Admin can clear the activity view.' });
        return;
      }

      const [tsRow] = await db
        .select({ now: sql<Date>`clock_timestamp()` })
        .from(profiles)
        .where(eq(profiles.id, req.profile!.id))
        .limit(1);
      const cutoff = tsRow?.now ? new Date(tsRow.now) : new Date();

      // Append an immutable record at the exact cutoff timestamp so the event is audited
      // while the strictly greater-than (>) view filter keeps the freshly cleared list empty.
      await db.insert(auditLogs).values({
        actorId: req.profile!.id,
        actorRole: activeRole,
        action: 'clear_activity_view',
        entityType: 'audit_view',
        entityId: req.profile!.id,
        result: 'success',
        details: { mode: 'view_cutoff_only', deletedRecords: 0 },
        createdAt: cutoff,
      });

      await db
        .update(profiles)
        .set({ activityViewClearedAt: cutoff, updatedAt: cutoff })
        .where(eq(profiles.id, req.profile!.id));

      res.set('Cache-Control', 'no-store');
      res.json({
        ok: true,
        clearedAt: cutoff.toISOString(),
        message: 'Activity view cleared successfully.',
      });
    } catch (error) {
      console.error('Clear activity view error:', error);
      res.status(500).json({ error: 'Could not clear activity view.' });
    }
  },
);

// ─── Team & Contributors Management (Dynamic Opening / About / Team Page) ───
const TEAM_AVATARS_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
fs.mkdirSync(TEAM_AVATARS_DIR, { recursive: true });

const TEAM_PHOTO_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const TEAM_PHOTO_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const teamPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!TEAM_PHOTO_EXTS.has(ext) || !TEAM_PHOTO_MIMES.has(file.mimetype)) {
      cb(new Error('Only PNG, JPG, or WebP photos up to 3 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const teamMemberPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Name is required.').max(120),
  role: z.string().trim().min(2, 'Role is required.').max(120),
  contribution: z.string().trim().min(2, 'Contribution is required.').max(220),
  memberGroup: z.enum(['founder', 'team', 'contributor']).default('team'),
  avatarUrl: z.string().trim().max(500).optional().default(''),
  socialUrl: z.string().trim().max(500).optional().default(''),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional().default(true),
});

function validateOptionalTeamUrl(raw: string, allowRelativeAvatar: boolean): string | null {
  const value = raw.trim();
  if (!value) return '';
  if (allowRelativeAvatar && value.startsWith('/api/auth/avatars/')) {
    const filename = value.slice('/api/auth/avatars/'.length);
    if (/^[a-zA-Z0-9._-]+$/.test(filename)) return value;
    return null;
  }
  return isValidSafeUrl(value) ? value : null;
}

async function removeLocalTeamPhotoIfUnused(avatarUrl: string | null | undefined): Promise<void> {
  if (!avatarUrl || !avatarUrl.startsWith('/api/auth/avatars/team-')) return;
  const filename = avatarUrl.slice('/api/auth/avatars/'.length).split('?')[0] ?? '';
  if (!/^team-[a-zA-Z0-9._-]+$/.test(filename)) return;
  try {
    const stillUsed = await db
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(eq(teamMembers.avatarUrl, `/api/auth/avatars/${filename}`))
      .limit(1);
    if (stillUsed.length > 0) return;
    await db.delete(storedAvatars).where(eq(storedAvatars.filename, filename));
  } catch (err) {
    console.warn('Could not clean up unused team photo from DB:', err);
  }
  const target = path.resolve(TEAM_AVATARS_DIR, filename);
  if (!target.startsWith(TEAM_AVATARS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {
    // Ignore cleanup errors
  }
}

router.get(
  '/team',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (_req: AuthRequest, res) => {
    try {
      res.set('Cache-Control', 'no-store');
      const [rows, adminProfiles] = await Promise.all([
        db
          .select()
          .from(teamMembers)
          .orderBy(
            sql`CASE ${teamMembers.memberGroup} WHEN 'founder' THEN 0 WHEN 'team' THEN 1 ELSE 2 END`,
            asc(teamMembers.displayOrder),
            asc(teamMembers.id),
          ),
        db
          .select({
            id: profiles.id,
            fullName: profiles.fullName,
            email: profiles.email,
            avatarUrl: profiles.avatarUrl,
            role: profiles.role,
            accountStatus: profiles.accountStatus,
            permissions: profiles.permissions,
          })
          .from(profiles)
          .where(
            and(
              inArray(profiles.role, [...ALL_ADMIN_ROLES]),
              eq(profiles.accountStatus, 'active'),
            ),
          ),
      ]);

      const founderMemberRow = rows.find((r) => r.memberGroup === 'founder') ?? null;

      const adminTeam = adminProfiles
        .map((p) => {
          const founder = isFounderAccount(p);
          const canonical = founder ? 'super_admin' : normalizeRole(p.role);
          const perms = resolveEffectivePermissions(
            canonical,
            p.permissions as Partial<AdminPermissions> | null,
            p.accountStatus,
          );
          const responsibilities =
            founder || isMainAdminRole(canonical)
              ? ['Full System Access']
              : ADMIN_MODULES.filter((m) => perms.modules?.[m.key]?.enabled).map((m) => m.shortLabel);
          const roleLabel = getRoleDisplayLabel(canonical);
          return {
            id: p.id,
            name: founder && founderMemberRow?.name ? founderMemberRow.name : p.fullName,
            avatarUrl:
              (founder && founderMemberRow?.avatarUrl ? founderMemberRow.avatarUrl : p.avatarUrl) ||
              null,
            role: canonical,
            roleLabel,
            isFounder: founder,
            title: founder ? FOUNDER_TITLE : roleLabel,
            responsibilities,
            _level: founder ? -1 : getAdminLevel(canonical),
          };
        })
        .sort((a, b) => a._level - b._level || a.id - b.id)
        .map(({ _level: _ignored, ...rest }) => rest);

      res.json({ members: rows, adminTeam });
    } catch (error) {
      console.error('Admin team list error:', error);
      res.status(500).json({ error: 'Unable to load team members.' });
    }
  },
);

router.post(
  '/team/photo',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  uploadRateLimiter,
  (req, res, next) => {
    teamPhotoUpload.single('photo')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Invalid photo upload.' });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PNG, JPG, or WebP photo.' });
        return;
      }
      const ext = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
      if (!hasValidDocumentMagicBytes(file.buffer, ext, file.mimetype)) {
        res.status(400).json({ error: 'Invalid image file. Upload a valid PNG, JPG, or WebP photo.' });
        return;
      }
      const optimized = await optimizeAvatarImage(file.buffer, file.mimetype);
      const filename = `team-${crypto.randomUUID()}${optimized.ext}`;
      const destination = path.resolve(TEAM_AVATARS_DIR, filename);
      if (!destination.startsWith(TEAM_AVATARS_DIR + path.sep)) {
        res.status(403).json({ error: 'Invalid destination path.' });
        return;
      }

      // Persist permanently in PostgreSQL so photos survive restarts and redeployments.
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
        fs.mkdirSync(TEAM_AVATARS_DIR, { recursive: true });
        fs.writeFileSync(destination, optimized.buffer);
      } catch {
        // Disk is only a warm cache; PostgreSQL is authoritative.
      }

      res.status(201).json({ avatarUrl: `/api/auth/avatars/${filename}` });
    } catch (error) {
      console.error('Team photo upload error:', error);
      res.status(500).json({ error: 'Could not upload team photo.' });
    }
  },
);

router.post(
  '/team',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = teamMemberPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team member details.' });
        return;
      }
      const data = parsed.data;
      const callerIsFounder = isFounderAccount(req.profile);
      if (data.memberGroup === 'founder' || /\bfounder\b/i.test(data.role)) {
        if (!callerIsFounder) {
          await logAudit(
            req.profile!.id,
            'access_denied',
            'team_member',
            null,
            { reason: 'non_founder_attempted_founder_entry', attemptedGroup: data.memberGroup },
            req.profile!.role,
          );
          res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
          return;
        }
        const existingFounder = await db
          .select({ id: teamMembers.id })
          .from(teamMembers)
          .where(eq(teamMembers.memberGroup, 'founder'))
          .limit(1);
        if (existingFounder.length > 0) {
          res.status(403).json({
            code: 'FOUNDER_PROTECTED',
            error: 'The original Founder of Campus Life is already registered and cannot be duplicated.',
          });
          return;
        }
      }

      const safeAvatar = validateOptionalTeamUrl(data.avatarUrl, true);
      if (safeAvatar === null) {
        res.status(400).json({ error: 'Invalid profile photo URL.' });
        return;
      }
      const safeSocial = validateOptionalTeamUrl(data.socialUrl, false);
      if (safeSocial === null) {
        res.status(400).json({ error: 'Social profile link must start with https:// or http://.' });
        return;
      }

      let order = data.displayOrder;
      if (order === undefined) {
        const [{ maxOrder }] = await db
          .select({ maxOrder: sql<number>`COALESCE(MAX(${teamMembers.displayOrder}), -1)` })
          .from(teamMembers);
        order = Number(maxOrder) + 1;
      }

      const [created] = await db
        .insert(teamMembers)
        .values({
          name: data.name,
          role: data.role,
          contribution: data.contribution,
          memberGroup: data.memberGroup,
          avatarUrl: safeAvatar,
          socialUrl: safeSocial,
          displayOrder: order,
          isActive: data.isActive,
        })
        .returning();

      await logAudit(
        req.profile!.id,
        'team_member_created',
        'team_member',
        created.id,
        { name: created.name, group: created.memberGroup },
        req.profile!.role,
      );
      res.status(201).json({ member: created });
    } catch (error) {
      console.error('Create team member error:', error);
      res.status(500).json({ error: 'Could not add team member.' });
    }
  },
);

router.put(
  '/team/reorder',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({ orderedIds: z.array(z.coerce.number().int().positive()).min(1).max(200) })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid reorder list.' });
        return;
      }

      const uniqueIds = Array.from(new Set(parsed.data.orderedIds));
      await db.transaction(async (tx) => {
        for (let i = 0; i < uniqueIds.length; i += 1) {
          await tx
            .update(teamMembers)
            .set({ displayOrder: i, updatedAt: new Date() })
            .where(eq(teamMembers.id, uniqueIds[i]));
        }
      });

      await logAudit(
        req.profile!.id,
        'team_members_reordered',
        'team_member',
        null,
        { count: uniqueIds.length },
        req.profile!.role,
      );

      const rows = await db
        .select()
        .from(teamMembers)
        .orderBy(
          sql`CASE ${teamMembers.memberGroup} WHEN 'founder' THEN 0 WHEN 'team' THEN 1 ELSE 2 END`,
          asc(teamMembers.displayOrder),
          asc(teamMembers.id),
        );
      res.json({ members: rows });
    } catch (error) {
      console.error('Reorder team error:', error);
      res.status(500).json({ error: 'Could not reorder team members.' });
    }
  },
);

router.put(
  '/team/:id',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }
      const parsed = teamMemberPayloadSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team member update.' });
        return;
      }
      const [existing] = await db.select().from(teamMembers).where(eq(teamMembers.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }

      const data = parsed.data;
      const callerIsFounder = isFounderAccount(req.profile);
      const isExistingFounder = existing.memberGroup === 'founder';

      if (isExistingFounder) {
        if (!callerIsFounder) {
          await logAudit(
            req.profile!.id,
            'access_denied',
            'team_member',
            id,
            { reason: 'non_founder_attempted_founder_edit' },
            req.profile!.role,
          );
          res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
          return;
        }
        if (data.memberGroup !== undefined && data.memberGroup !== 'founder') {
          res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
          return;
        }
        if (data.isActive === false) {
          res.status(403).json({
            code: 'FOUNDER_PROTECTED',
            error: 'The Founder of Campus Life cannot be hidden from the team display.',
          });
          return;
        }
      } else {
        if (
          data.memberGroup === 'founder' ||
          (data.role !== undefined && /\bfounder\b/i.test(data.role))
        ) {
          await logAudit(
            req.profile!.id,
            'access_denied',
            'team_member',
            id,
            { reason: 'attempted_founder_title_assignment' },
            req.profile!.role,
          );
          res.status(403).json({
            code: 'FOUNDER_PROTECTED',
            error: 'Vice Admins, Assistant Admins, and Contributors cannot be assigned Founder identity.',
          });
          return;
        }
      }

      const patch: Partial<typeof teamMembers.$inferInsert> = { updatedAt: new Date() };
      if (data.name !== undefined) patch.name = data.name;
      if (data.role !== undefined) patch.role = data.role;
      if (data.contribution !== undefined) patch.contribution = data.contribution;
      if (data.memberGroup !== undefined) patch.memberGroup = data.memberGroup;
      if (data.displayOrder !== undefined) patch.displayOrder = data.displayOrder;
      if (data.isActive !== undefined) patch.isActive = data.isActive;
      if (data.avatarUrl !== undefined) {
        const safeAvatar = validateOptionalTeamUrl(data.avatarUrl, true);
        if (safeAvatar === null) {
          res.status(400).json({ error: 'Invalid profile photo URL.' });
          return;
        }
        patch.avatarUrl = safeAvatar;
      }
      if (data.socialUrl !== undefined) {
        const safeSocial = validateOptionalTeamUrl(data.socialUrl, false);
        if (safeSocial === null) {
          res.status(400).json({ error: 'Social profile link must start with https:// or http://.' });
          return;
        }
        patch.socialUrl = safeSocial;
      }

      const [updated] = await db
        .update(teamMembers)
        .set(patch)
        .where(eq(teamMembers.id, id))
        .returning();

      if (data.avatarUrl !== undefined && existing.avatarUrl && existing.avatarUrl !== updated.avatarUrl) {
        await removeLocalTeamPhotoIfUnused(existing.avatarUrl);
      }

      await logAudit(
        req.profile!.id,
        'team_member_updated',
        'team_member',
        id,
        { name: updated.name, group: updated.memberGroup, isActive: updated.isActive },
        req.profile!.role,
      );
      res.json({ member: updated });
    } catch (error) {
      console.error('Update team member error:', error);
      res.status(500).json({ error: 'Could not update team member.' });
    }
  },
);

router.delete(
  '/team/:id',
  requireRole(['super_admin', 'vice_admin', 'university_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }
      const [existing] = await db.select().from(teamMembers).where(eq(teamMembers.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }
      if (existing.memberGroup === 'founder') {
        await logAudit(
          req.profile!.id,
          'access_denied',
          'team_member',
          id,
          { reason: 'founder_team_record_delete_blocked' },
          req.profile!.role,
        );
        res.status(403).json({ code: 'FOUNDER_PROTECTED', error: FOUNDER_PROTECTED_MESSAGE });
        return;
      }
      const [deleted] = await db
        .delete(teamMembers)
        .where(eq(teamMembers.id, id))
        .returning();
      if (!deleted) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }
      await removeLocalTeamPhotoIfUnused(deleted.avatarUrl);
      await logAudit(
        req.profile!.id,
        'team_member_deleted',
        'team_member',
        id,
        { name: deleted.name, group: deleted.memberGroup },
        req.profile!.role,
      );
      res.json({ deleted: true, id });
    } catch (error) {
      console.error('Delete team member error:', error);
      res.status(500).json({ error: 'Could not remove team member.' });
    }
  },
);

export default router;
