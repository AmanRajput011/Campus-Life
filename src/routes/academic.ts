import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db, isTransientDbError } from '../db/index.ts';
import {
  academicYears,
  announcements,
  bookmarkedQuestions,
  branches,
  colleges,
  contentReports,
  courses,
  examinationCoverage,
  examinationTypes,
  importantQuestions,
  notifications,
  previousYearPapers,
  profiles,
  questionAnswers,
  recentlyViewed,
  savedMaterials,
  semesters,
  studyMaterials,
  subjectBranchMappings,
  subjects,
  syllabusVersions,
  teamMembers,
  topics,
  units,
  universities,
} from '../db/schema.ts';
import {
  ALL_ADMIN_ROLES,
  FOUNDER_TITLE,
  getAdminLevel,
  getRoleDisplayLabel,
  isFounderAccount,
  normalizeRole,
} from '../lib/rbac.ts';
import { requireAuth, type AuthRequest, type ProfileRow } from '../middleware/auth.ts';
import {
  APPROVED_EXAM_TYPE_CODES,
  APPROVED_QUESTION_MARKS,
  getCleanUnitTitle,
  isApprovedQuestionMarks,
} from '../lib/types.ts';

const router = Router();

// ─────────────────────────────────────────────────────────────────────────────
// Strict Academic Profile Filtering Helpers (PostgreSQL Query Level)
// ─────────────────────────────────────────────────────────────────────────────

function hasCompleteAcademicProfile(profile: ProfileRow): boolean {
  return Boolean(profile.universityId && profile.courseId && profile.semesterId);
}

function getStudentFirstYearGroup(profile: ProfileRow): 'group_a' | 'group_b' | null {
  return profile.firstYearGroup === 'group_a' || profile.firstYearGroup === 'group_b'
    ? profile.firstYearGroup
    : null;
}

/**
 * Applies group filtering using the database-configured semesters.assigned_group.
 * - When targetSemesterId is provided: resolves group from that semester's assigned_group
 *   (falling back to studentGroup only if the semester has no assigned_group).
 *   If neither is set, items pass through without locking students out.
 * - When targetSemesterId is null (all-course browse): each item matches its own semester's
 *   configured assigned_group when present.
 */
function firstYearSubjectGroupSql(
  subjectIdCol: typeof subjects.id,
  studentGroup: 'group_a' | 'group_b' | null,
  targetSemesterId?: number | null,
): SQL {
  const fallbackGroupSql = studentGroup ? sql`${studentGroup}::text` : sql`NULL::text`;
  if (targetSemesterId) {
    const resolvedTargetGroup = sql`COALESCE(
      (SELECT sem_target.assigned_group FROM semesters sem_target WHERE sem_target.id = ${targetSemesterId}),
      ${fallbackGroupSql}
    )`;
    return sql`(
      ${resolvedTargetGroup} IS NULL
      OR EXISTS (
        SELECT 1 FROM subjects subj_fy
        WHERE subj_fy.id = ${subjectIdCol}
          AND subj_fy.first_year_group = ${resolvedTargetGroup}
      )
      OR (
        NOT EXISTS (
          SELECT 1
          FROM subjects subj_fy_y
          JOIN semesters sem_fy_y ON sem_fy_y.id = subj_fy_y.semester_id
          JOIN academic_years ay_fy_y ON ay_fy_y.id = sem_fy_y.academic_year_id
          WHERE subj_fy_y.id = ${subjectIdCol}
            AND (sem_fy_y.assigned_group IS NOT NULL OR ay_fy_y.year_number = 1)
        )
      )
    )`;
  }

  return sql`EXISTS (
    SELECT 1
    FROM subjects subj_fy
    JOIN semesters sem_fy ON sem_fy.id = subj_fy.semester_id
    JOIN academic_years ay_fy ON ay_fy.id = sem_fy.academic_year_id
    WHERE subj_fy.id = ${subjectIdCol}
      AND (
        (sem_fy.assigned_group IS NOT NULL AND subj_fy.first_year_group = sem_fy.assigned_group)
        OR (
          sem_fy.assigned_group IS NULL
          AND (
            ay_fy.year_number <> 1
            OR ${fallbackGroupSql} IS NULL
            OR subj_fy.first_year_group = ${fallbackGroupSql}
          )
        )
      )
  )`;
}

/**
 * Applies database-driven semester-group filtering to study_materials, important_questions,
 * and previous_year_papers. Checks BOTH the record's own first_year_group and (if linked)
 * its parent subject's first_year_group against semesters.assigned_group.
 */
function firstYearContentGroupSql(
  table: typeof studyMaterials | typeof importantQuestions | typeof previousYearPapers,
  studentGroup: 'group_a' | 'group_b' | null,
  targetSemesterId?: number | null,
): SQL {
  const fallbackGroupSql = studentGroup ? sql`${studentGroup}::text` : sql`NULL::text`;
  const isGroupedOrYearOne =
    table === studyMaterials
      ? sql`(
          EXISTS (
            SELECT 1 FROM academic_years ay_fy
            WHERE ay_fy.id = ${studyMaterials.academicYearId}
              AND ay_fy.year_number = 1
          )
          OR EXISTS (
            SELECT 1
            FROM semesters sem_fy
            JOIN academic_years ay_fy ON ay_fy.id = sem_fy.academic_year_id
            WHERE sem_fy.id = ${studyMaterials.semesterId}
              AND (sem_fy.assigned_group IS NOT NULL OR ay_fy.year_number = 1)
          )
        )`
      : sql`EXISTS (
          SELECT 1
          FROM semesters sem_fy
          JOIN academic_years ay_fy ON ay_fy.id = sem_fy.academic_year_id
          WHERE sem_fy.id = ${table.semesterId}
            AND (sem_fy.assigned_group IS NOT NULL OR ay_fy.year_number = 1)
        )`;

  if (targetSemesterId) {
    const resolvedTargetGroup = sql`COALESCE(
      (SELECT sem_target.assigned_group FROM semesters sem_target WHERE sem_target.id = ${targetSemesterId}),
      ${fallbackGroupSql}
    )`;
    return sql`(
      ${resolvedTargetGroup} IS NULL
      OR NOT (${isGroupedOrYearOne})
      OR (
        ${table.firstYearGroup} = ${resolvedTargetGroup}
        AND (
          ${table.subjectId} IS NULL
          OR EXISTS (
            SELECT 1 FROM subjects subj_fy
            WHERE subj_fy.id = ${table.subjectId}
              AND subj_fy.first_year_group = ${resolvedTargetGroup}
          )
        )
      )
    )`;
  }

  return sql`(
    NOT (${isGroupedOrYearOne})
    OR EXISTS (
      SELECT 1
      FROM semesters sem_own
      WHERE sem_own.id = ${table.semesterId}
        AND (
          (
            sem_own.assigned_group IS NOT NULL
            AND ${table.firstYearGroup} = sem_own.assigned_group
            AND (
              ${table.subjectId} IS NULL
              OR EXISTS (
                SELECT 1 FROM subjects subj_fy
                WHERE subj_fy.id = ${table.subjectId}
                  AND subj_fy.first_year_group = sem_own.assigned_group
              )
            )
          )
          OR (
            sem_own.assigned_group IS NULL
            AND (
              ${fallbackGroupSql} IS NULL
              OR (
                ${table.firstYearGroup} = ${fallbackGroupSql}
                AND (
                  ${table.subjectId} IS NULL
                  OR EXISTS (
                    SELECT 1 FROM subjects subj_fy
                    WHERE subj_fy.id = ${table.subjectId}
                      AND subj_fy.first_year_group = ${fallbackGroupSql}
                  )
                )
              )
            )
          )
        )
    )
  )`;
}

/**
 * Ensures a published syllabus PDF belongs strictly to the student's saved
 * university, course, and branch (or is a common/shared syllabus for that course).
 */
function buildSyllabusScopeConditions(profile: ProfileRow): SQL[] {
  const conds: SQL[] = [
    eq(studyMaterials.publicationStatus, 'published'),
    eq(studyMaterials.materialType, 'syllabus'),
    eq(studyMaterials.universityId, profile.universityId!),
    eq(studyMaterials.courseId, profile.courseId!),
    sql`(
      ${studyMaterials.subjectId} IS NULL
      OR EXISTS (
        SELECT 1 FROM subjects subj_active
        WHERE subj_active.id = ${studyMaterials.subjectId}
          AND subj_active.is_active = true
      )
    )`,
    firstYearContentGroupSql(studyMaterials, getStudentFirstYearGroup(profile), profile.semesterId),
  ];

  if (profile.branchId) {
    conds.push(
      sql`(
        ${studyMaterials.branchId} = ${profile.branchId}
        OR (
          ${studyMaterials.branchId} IS NULL
          AND (
            ${studyMaterials.subjectId} IS NULL
            OR ${subjectMatchesBranchSql(studyMaterials.subjectId as unknown as typeof subjects.id, profile.branchId)}
          )
        )
      )`,
    );
  } else {
    conds.push(
      sql`(
        NOT EXISTS (
          SELECT 1 FROM courses c_chk
          WHERE c_chk.id = ${profile.courseId!} AND c_chk.has_branches = true
        )
        OR (
          ${studyMaterials.branchId} IS NULL
          AND (
            ${studyMaterials.subjectId} IS NULL
            OR EXISTS (
              SELECT 1 FROM subjects subj_shared
              WHERE subj_shared.id = ${studyMaterials.subjectId}
                AND (
                  subj_shared.subject_category = 'common'
                  OR subj_shared.is_shared_first_year = true
                  OR (subj_shared.subject_category = 'elective' AND subj_shared.elective_all_branches = true)
                )
            )
          )
        )
      )`,
    );
  }

  return conds;
}

// Prevent stale browser caching on authenticated student academic endpoints
router.use((req, res, next) => {
  if (req.path !== '/academic/tree') {
    res.set('Cache-Control', 'no-store');
  }
  next();
});

/**
 * Matches a subject according to its explicit curriculum category:
 * - 'common' (or legacy is_shared_first_year): accessible to all branches in the course & semester.
 * - 'elective': accessible to all branches when elective_all_branches = true, otherwise strictly
 *   to branches listed in subject_branch_mappings.
 * - 'branch': strictly restricted to branches listed in subject_branch_mappings.
 */
function subjectMatchesBranchSql(subjectIdCol: typeof subjects.id, branchId: number | null): SQL {
  if (!branchId) {
    return sql`true`;
  }
  return sql`(
    EXISTS (
      SELECT 1 FROM subjects subj_chk
      WHERE subj_chk.id = ${subjectIdCol}
        AND (
          subj_chk.subject_category = 'common'
          OR subj_chk.is_shared_first_year = true
          OR (subj_chk.subject_category = 'elective' AND subj_chk.elective_all_branches = true)
        )
    )
    OR EXISTS (
      SELECT 1 FROM subject_branch_mappings sbm
      WHERE sbm.subject_id = ${subjectIdCol} AND sbm.branch_id = ${branchId}
    )
  )`;
}

/**
 * Builds strict WHERE conditions for subjects table scoped to the student's profile.
 */
function buildSubjectScopeConditions(profile: ProfileRow): SQL[] {
  const conditions: SQL[] = [
    eq(subjects.isActive, true),
    eq(subjects.universityId, profile.universityId!),
    eq(subjects.courseId, profile.courseId!),
    eq(subjects.semesterId, profile.semesterId!),
  ];

  if (profile.academicYearId) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM semesters sem_chk
        WHERE sem_chk.id = ${subjects.semesterId}
          AND sem_chk.academic_year_id = ${profile.academicYearId}
      )`,
    );
  }

  if (profile.branchId) {
    conditions.push(subjectMatchesBranchSql(subjects.id, profile.branchId));
  } else {
    conditions.push(
      sql`(
        NOT EXISTS (
          SELECT 1 FROM courses c_chk
          WHERE c_chk.id = ${profile.courseId!} AND c_chk.has_branches = true
        )
        OR ${subjects.subjectCategory} = 'common'
        OR ${subjects.isSharedFirstYear} = true
        OR (${subjects.subjectCategory} = 'elective' AND ${subjects.electiveAllBranches} = true)
      )`,
    );
  }

  conditions.push(firstYearSubjectGroupSql(subjects.id, getStudentFirstYearGroup(profile), profile.semesterId));

  return conditions;
}

/**
 * Builds strict WHERE conditions for content tables (study_materials, important_questions,
 * previous_year_papers) ensuring:
 * 1. Published status only and parent subject is active.
 * 2. Exact match on universityId, courseId, semesterId (and semester's academicYearId).
 * 3. Strict branch match: either explicit branch_id === profile.branchId, OR branch_id IS NULL
 *    AND the parent subject is shared/common/mapped to profile.branchId.
 */
function buildContentScopeConditions(
  table: typeof studyMaterials | typeof importantQuestions | typeof previousYearPapers,
  profile: ProfileRow,
): SQL[] {
  const conditions: SQL[] = [
    eq(table.publicationStatus, 'published'),
    eq(table.universityId, profile.universityId!),
    eq(table.courseId, profile.courseId!),
    eq(table.semesterId, profile.semesterId!),
    sql`EXISTS (
      SELECT 1 FROM subjects subj_active
      WHERE subj_active.id = ${table.subjectId}
        AND subj_active.is_active = true
    )`,
  ];

  if (profile.academicYearId) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM semesters sem_chk
        WHERE sem_chk.id = ${table.semesterId}
          AND sem_chk.academic_year_id = ${profile.academicYearId}
      )`,
    );
  }

  if (profile.branchId) {
    conditions.push(
      sql`(
        ${table.branchId} = ${profile.branchId}
        OR (
          ${table.branchId} IS NULL
          AND ${subjectMatchesBranchSql(table.subjectId as unknown as typeof subjects.id, profile.branchId)}
        )
      )`,
    );
  } else {
    conditions.push(
      sql`(
        NOT EXISTS (
          SELECT 1 FROM courses c_chk
          WHERE c_chk.id = ${profile.courseId!} AND c_chk.has_branches = true
        )
        OR (
          ${table.branchId} IS NULL
          AND (
            EXISTS (
              SELECT 1 FROM subjects subj_shared
              WHERE subj_shared.id = ${table.subjectId}
                AND (
                  subj_shared.subject_category = 'common'
                  OR subj_shared.is_shared_first_year = true
                  OR (subj_shared.subject_category = 'elective' AND subj_shared.elective_all_branches = true)
                )
            )
          )
        )
      )`,
    );
  }

  conditions.push(firstYearContentGroupSql(table, getStudentFirstYearGroup(profile), profile.semesterId));

  return conditions;
}

/**
 * Builds strict WHERE conditions for announcements so college/course/branch/semester-targeted
 * notices only show to matching students while global broadcasts (NULL targets) remain visible.
 */
function buildAnnouncementScopeConditions(profile: ProfileRow): SQL[] {
  const conditions: SQL[] = [eq(announcements.publicationStatus, 'published')];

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

  conditions.push(
    or(
      eq(announcements.sendToAllUsers, true),
      eq(announcements.category, 'admission_alert'),
      and(...scopedConds)!,
    )!,
  );

  return conditions;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public Academic Hierarchy Tree (needed for onboarding and profile settings)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/academic/tree', async (_req, res) => {
  try {
    const [
      univRows,
      collegeRows,
      courseRows,
      branchRows,
      yearRows,
      semRows,
      examRows,
      syllabusRows,
    ] = await Promise.all([
      db.select().from(universities).where(eq(universities.isActive, true)).orderBy(asc(universities.name)),
      db.select().from(colleges).where(eq(colleges.isActive, true)).orderBy(asc(colleges.name)),
      db.select().from(courses).where(eq(courses.isActive, true)).orderBy(asc(courses.shortName)),
      db.select().from(branches).where(eq(branches.isActive, true)).orderBy(asc(branches.name)),
      db.select().from(academicYears).orderBy(asc(academicYears.yearNumber)),
      db.select().from(semesters).orderBy(asc(semesters.semesterNumber)),
      db
        .select()
        .from(examinationTypes)
        .where(inArray(examinationTypes.code, [...APPROVED_EXAM_TYPE_CODES]))
        .orderBy(asc(examinationTypes.sortOrder)),
      db.select().from(syllabusVersions).orderBy(desc(syllabusVersions.isCurrent)),
    ]);

    res.json({
      universities: univRows,
      colleges: collegeRows,
      courses: courseRows,
      branches: branchRows,
      academicYears: yearRows,
      semesters: semRows,
      examinationTypes: examRows,
      syllabusVersions: syllabusRows,
    });
  } catch (error) {
    if (isTransientDbError(error)) {
      console.warn('Academic tree transient DB error; returning 503.');
      res.status(503).json({ error: 'Database is waking up. Please retry in a moment.' });
      return;
    }
    console.error('Academic tree error:', error);
    res.status(500).json({ error: 'Unable to load academic structure.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Subjects (Strictly Scoped at SQL Level to Student's Academic Profile)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/subjects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.json({ subjects: [] });
      return;
    }

    const search = String(req.query['q'] ?? '').trim();
    const rawSemesterId = String(req.query['semesterId'] ?? '').trim();
    let effectiveProfile = profile;
    let allCourseSemesters = false;

    if (rawSemesterId === 'all') {
      allCourseSemesters = true;
    } else if (rawSemesterId) {
      const parsedSemId = Number(rawSemesterId);
      if (Number.isInteger(parsedSemId) && parsedSemId > 0) {
        const [semRow] = await db
          .select({
            id: semesters.id,
            academicYearId: semesters.academicYearId,
            assignedGroup: semesters.assignedGroup,
          })
          .from(semesters)
          .where(and(eq(semesters.id, parsedSemId), eq(semesters.courseId, profile.courseId!)))
          .limit(1);
        if (!semRow) {
          res.json({ subjects: [] });
          return;
        }
        effectiveProfile = {
          ...profile,
          semesterId: semRow.id,
          academicYearId: semRow.academicYearId,
          firstYearGroup:
            semRow.assignedGroup === 'group_a' || semRow.assignedGroup === 'group_b'
              ? semRow.assignedGroup
              : profile.firstYearGroup,
        };
      }
    }

    const studentGroup = getStudentFirstYearGroup(profile);
    const conditions = allCourseSemesters
      ? [
          eq(subjects.isActive, true),
          eq(subjects.universityId, profile.universityId!),
          eq(subjects.courseId, profile.courseId!),
          ...(profile.branchId ? [subjectMatchesBranchSql(subjects.id, profile.branchId)] : []),
          firstYearSubjectGroupSql(subjects.id, studentGroup),
        ]
      : buildSubjectScopeConditions(effectiveProfile);

    const categoryParam = String(req.query['category'] ?? '').trim().toLowerCase();
    if (categoryParam === 'common') {
      conditions.push(or(eq(subjects.subjectCategory, 'common'), eq(subjects.isSharedFirstYear, true))!);
    } else if (categoryParam === 'elective') {
      conditions.push(eq(subjects.subjectCategory, 'elective'));
    } else if (categoryParam === 'branch') {
      conditions.push(and(eq(subjects.subjectCategory, 'branch'), eq(subjects.isSharedFirstYear, false))!);
    }

    if (search) {
      conditions.push(
        or(ilike(subjects.name, `%${search}%`), ilike(subjects.code, `%${search}%`))!,
      );
    }

    const rows = await db
      .select({
        id: subjects.id,
        universityId: subjects.universityId,
        courseId: subjects.courseId,
        semesterId: subjects.semesterId,
        syllabusVersionId: subjects.syllabusVersionId,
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
      .where(and(...conditions))
      .orderBy(asc(subjects.code));

    if (!rows.length) {
      res.json({ subjects: [] });
      return;
    }

    const subjectIds = rows.map((r) => r.id);
    const matConditions = [
      ...(allCourseSemesters
        ? [
            eq(studyMaterials.publicationStatus, 'published'),
            eq(studyMaterials.universityId, profile.universityId!),
            eq(studyMaterials.courseId, profile.courseId!),
            firstYearContentGroupSql(studyMaterials, studentGroup),
          ]
        : buildContentScopeConditions(studyMaterials, effectiveProfile)),
      ne(studyMaterials.materialType, 'syllabus'),
      inArray(studyMaterials.subjectId, subjectIds),
    ];
    const qConditions = [
      ...(allCourseSemesters
        ? [
            eq(importantQuestions.publicationStatus, 'published'),
            eq(importantQuestions.universityId, profile.universityId!),
            eq(importantQuestions.courseId, profile.courseId!),
            firstYearContentGroupSql(importantQuestions, studentGroup),
          ]
        : buildContentScopeConditions(importantQuestions, effectiveProfile)),
      inArray(importantQuestions.subjectId, subjectIds),
    ];
    const pyqConditions = [
      ...(allCourseSemesters
        ? [
            eq(previousYearPapers.publicationStatus, 'published'),
            eq(previousYearPapers.universityId, profile.universityId!),
            eq(previousYearPapers.courseId, profile.courseId!),
            firstYearContentGroupSql(previousYearPapers, studentGroup),
          ]
        : buildContentScopeConditions(previousYearPapers, effectiveProfile)),
      inArray(previousYearPapers.subjectId, subjectIds),
    ];

    const [mappings, matCounts, qCounts, pyqCounts] = await Promise.all([
      db.select().from(subjectBranchMappings).where(inArray(subjectBranchMappings.subjectId, subjectIds)),
      db
        .select({ subjectId: studyMaterials.subjectId, count: sql<number>`count(*)::int` })
        .from(studyMaterials)
        .where(and(...matConditions))
        .groupBy(studyMaterials.subjectId),
      db
        .select({ subjectId: importantQuestions.subjectId, count: sql<number>`count(*)::int` })
        .from(importantQuestions)
        .where(and(...qConditions))
        .groupBy(importantQuestions.subjectId),
      db
        .select({ subjectId: previousYearPapers.subjectId, count: sql<number>`count(*)::int` })
        .from(previousYearPapers)
        .where(and(...pyqConditions))
        .groupBy(previousYearPapers.subjectId),
    ]);

    const branchMap = new Map<number, number[]>();
    for (const m of mappings) {
      const list = branchMap.get(m.subjectId) ?? [];
      list.push(m.branchId);
      branchMap.set(m.subjectId, list);
    }

    const matMap = new Map(matCounts.map((c) => [c.subjectId, c.count]));
    const qMap = new Map(qCounts.map((c) => [c.subjectId, c.count]));
    const pyqMap = new Map(pyqCounts.map((c) => [c.subjectId, c.count]));

    res.json({
      subjects: rows.map((row) => ({
        ...row,
        branchIds: branchMap.get(row.id) ?? [],
        materialCount: matMap.get(row.id) ?? 0,
        questionCount: qMap.get(row.id) ?? 0,
        pyqCount: pyqMap.get(row.id) ?? 0,
      })),
    });
  } catch (error) {
    console.error('Subjects query error:', error);
    res.status(500).json({ error: 'Unable to load subjects.' });
  }
});

// Single Subject Detail with Units & Topics (Strictly Scoped)
router.get('/subjects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(404).json({ error: 'Subject not found.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subject ID.' });
      return;
    }

    const rows = await db
      .select({
        id: subjects.id,
        universityId: subjects.universityId,
        courseId: subjects.courseId,
        semesterId: subjects.semesterId,
        syllabusVersionId: subjects.syllabusVersionId,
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
      .where(and(eq(subjects.id, id), ...buildSubjectScopeConditions(profile)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Subject not found for your selected academic profile.' });
      return;
    }

    const unitRows = await db
      .select()
      .from(units)
      .where(eq(units.subjectId, id))
      .orderBy(asc(units.unitNumber));

    const unitIds = unitRows.map((u) => u.id);
    const topicRows = unitIds.length
      ? await db
          .select()
          .from(topics)
          .where(inArray(topics.unitId, unitIds))
          .orderBy(asc(topics.orderIndex))
      : [];

    const topicsByUnit = new Map<number, typeof topicRows>();
    for (const t of topicRows) {
      const list = topicsByUnit.get(t.unitId) ?? [];
      list.push(t);
      topicsByUnit.set(t.unitId, list);
    }

    res.json({
      subject: {
        ...rows[0],
        units: unitRows.map((u) => ({
          ...u,
          title: getCleanUnitTitle(u.unitNumber, u.title) || '',
          topics: topicsByUnit.get(u.id) ?? [],
        })),
      },
    });
  } catch (error) {
    console.error('Subject detail error:', error);
    res.status(500).json({ error: 'Unable to load subject details.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Student Dashboard Aggregate Endpoint (Strictly Scoped at SQL Level)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const unreadNotifRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.profileId, profile.id), eq(notifications.isRead, false)));

    const recentAnnouncements = await db
      .select()
      .from(announcements)
      .where(and(...buildAnnouncementScopeConditions(profile)))
      .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
      .limit(5);

    const announcementIds = recentAnnouncements.map((a) => a.id);
    const unreadAnnouncementIds = new Set<number>();
    if (announcementIds.length > 0) {
      const unreadAnnRows = await db
        .select({ announcementId: notifications.announcementId })
        .from(notifications)
        .where(
          and(
            eq(notifications.profileId, profile.id),
            eq(notifications.isRead, false),
            inArray(notifications.announcementId, announcementIds),
          ),
        );
      for (const row of unreadAnnRows) {
        if (row.announcementId) unreadAnnouncementIds.add(row.announcementId);
      }
    }

    const enrichedAnnouncements = recentAnnouncements.map((ann) => ({
      ...ann,
      isRead: !unreadAnnouncementIds.has(ann.id),
    }));

    if (!hasCompleteAcademicProfile(profile)) {
      res.json({
        stats: {
          materials: 0,
          questions: 0,
          twoMarkCount: 0,
          sevenMarkCount: 0,
          pyqs: 0,
          putPdfCount: 0,
          externalPdfCount: 0,
          saved: 0,
          unreadNotifications: unreadNotifRes[0]?.count ?? 0,
        },
        recentMaterials: [],
        putPdfs: [],
        externalPdfs: [],
        announcements: enrichedAnnouncements,
        upcomingExams: [],
        recentlyViewed: [],
      });
      return;
    }

    const matConditions = buildContentScopeConditions(studyMaterials, profile);
    const qConditions = [
      ...buildContentScopeConditions(importantQuestions, profile),
      inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS]),
    ];
    const pyqConditions = buildContentScopeConditions(previousYearPapers, profile);
    const subjScope = buildSubjectScopeConditions(profile);

    const activeExamFilter = sql`NOT EXISTS (
      SELECT 1 FROM examination_types et_hidden
      WHERE et_hidden.id = ${previousYearPapers.examinationTypeId}
        AND upper(et_hidden.code) = 'EXTERNAL'
    )`;
    const activePyqConditions = [...pyqConditions, activeExamFilter];

    const [
      recentMaterials,
      materialCountRes,
      questionCountRes,
      questionMarkBreakdown,
      pyqCountRes,
      publishedExamPdfs,
      savedCountRes,
      bookmarkCountRes,
      examCovRows,
      recentViewedMatRows,
      recentViewedPyqRows,
    ] = await Promise.all([
      db
        .select({
          id: studyMaterials.id,
          title: studyMaterials.title,
          materialType: studyMaterials.materialType,
          fileUrl: studyMaterials.fileUrl,
          subjectName: subjects.name,
          subjectCode: subjects.code,
          publishedAt: studyMaterials.publishedAt,
          createdAt: studyMaterials.createdAt,
        })
        .from(studyMaterials)
        .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
        .where(and(...matConditions))
        .orderBy(desc(studyMaterials.createdAt))
        .limit(6),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(studyMaterials)
        .where(and(...matConditions)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(importantQuestions)
        .where(and(...qConditions)),
      db
        .select({
          marks: importantQuestions.marks,
          count: sql<number>`count(*)::int`,
        })
        .from(importantQuestions)
        .where(and(...qConditions))
        .groupBy(importantQuestions.marks),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(previousYearPapers)
        .where(and(...activePyqConditions)),
      db
        .select({
          id: previousYearPapers.id,
          title: previousYearPapers.title,
          examYear: previousYearPapers.examYear,
          academicSession: previousYearPapers.academicSession,
          fileUrl: previousYearPapers.fileUrl,
          fileName: previousYearPapers.fileName,
          fileSizeBytes: previousYearPapers.fileSizeBytes,
          subjectName: subjects.name,
          subjectCode: subjects.code,
          semesterLabel: semesters.label,
          examTypeCode: examinationTypes.code,
          createdAt: previousYearPapers.createdAt,
        })
        .from(previousYearPapers)
        .leftJoin(subjects, eq(previousYearPapers.subjectId, subjects.id))
        .leftJoin(semesters, eq(previousYearPapers.semesterId, semesters.id))
        .innerJoin(examinationTypes, eq(previousYearPapers.examinationTypeId, examinationTypes.id))
        .where(
          and(
            ...pyqConditions,
            sql`upper(${examinationTypes.code}) = 'PUT'`,
          ),
        )
        .orderBy(desc(previousYearPapers.examYear), desc(previousYearPapers.createdAt)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(savedMaterials)
        .innerJoin(studyMaterials, eq(savedMaterials.materialId, studyMaterials.id))
        .where(and(eq(savedMaterials.profileId, profile.id), ...matConditions)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(bookmarkedQuestions)
        .innerJoin(importantQuestions, eq(bookmarkedQuestions.questionId, importantQuestions.id))
        .where(and(eq(bookmarkedQuestions.profileId, profile.id), ...qConditions)),
      db
        .select({
          id: examinationCoverage.id,
          examDate: examinationCoverage.examDate,
          examTime: examinationCoverage.examTime,
          maxMarks: examinationCoverage.maxMarks,
          durationMinutes: examinationCoverage.durationMinutes,
          subjectName: subjects.name,
          subjectCode: subjects.code,
          examTypeName: examinationTypes.name,
          examTypeCode: examinationTypes.code,
        })
        .from(examinationCoverage)
        .innerJoin(subjects, eq(examinationCoverage.subjectId, subjects.id))
        .innerJoin(examinationTypes, eq(examinationCoverage.examinationTypeId, examinationTypes.id))
        .where(
          and(
            ...subjScope,
            eq(examinationTypes.universityId, profile.universityId!),
            sql`upper(${examinationTypes.code}) = 'PUT'`,
          ),
        )
        .orderBy(asc(examinationCoverage.examDate))
        .limit(6),
      db
        .select({
          id: recentlyViewed.id,
          itemType: recentlyViewed.itemType,
          viewedAt: recentlyViewed.viewedAt,
          materialId: recentlyViewed.materialId,
          materialTitle: studyMaterials.title,
          pyqId: sql<number | null>`null`,
          pyqTitle: sql<string | null>`null`,
          subjectName: subjects.name,
          subjectCode: subjects.code,
        })
        .from(recentlyViewed)
        .innerJoin(studyMaterials, eq(recentlyViewed.materialId, studyMaterials.id))
        .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
        .where(and(eq(recentlyViewed.profileId, profile.id), ...matConditions))
        .orderBy(desc(recentlyViewed.viewedAt))
        .limit(6),
      db
        .select({
          id: recentlyViewed.id,
          itemType: recentlyViewed.itemType,
          viewedAt: recentlyViewed.viewedAt,
          materialId: sql<number | null>`null`,
          materialTitle: sql<string | null>`null`,
          pyqId: recentlyViewed.pyqId,
          pyqTitle: previousYearPapers.title,
          subjectName: subjects.name,
          subjectCode: subjects.code,
        })
        .from(recentlyViewed)
        .innerJoin(previousYearPapers, eq(recentlyViewed.pyqId, previousYearPapers.id))
        .leftJoin(subjects, eq(previousYearPapers.subjectId, subjects.id))
        .where(and(eq(recentlyViewed.profileId, profile.id), ...pyqConditions))
        .orderBy(desc(recentlyViewed.viewedAt))
        .limit(6),
    ]);

    const mergedRecent = [...recentViewedMatRows, ...recentViewedPyqRows]
      .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime())
      .slice(0, 6);

    const twoMarkCount = questionMarkBreakdown.find((r) => r.marks === 2)?.count ?? 0;
    const sevenMarkCount = questionMarkBreakdown.find((r) => r.marks === 7)?.count ?? 0;
    const allPutPdfs = publishedExamPdfs.filter((p) => p.examTypeCode?.toUpperCase() === 'PUT');

    res.json({
      stats: {
        materials: materialCountRes[0]?.count ?? 0,
        questions: questionCountRes[0]?.count ?? 0,
        twoMarkCount,
        sevenMarkCount,
        pyqs: pyqCountRes[0]?.count ?? 0,
        putPdfCount: allPutPdfs.length,
        externalPdfCount: 0,
        saved: (savedCountRes[0]?.count ?? 0) + (bookmarkCountRes[0]?.count ?? 0),
        unreadNotifications: unreadNotifRes[0]?.count ?? 0,
      },
      recentMaterials,
      putPdfs: allPutPdfs.slice(0, 4),
      externalPdfs: [],
      announcements: enrichedAnnouncements,
      upcomingExams: examCovRows.filter((e) => Boolean(e.examDate)),
      recentlyViewed: mergedRecent,
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Unable to load dashboard.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Academic Syllabus (Dynamic Year-wise Default, Strictly Scoped at SQL Level)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/syllabus', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const mode = String(req.query['mode'] ?? 'year');
    const requestedSemIdRaw = Number(req.query['semesterId'] ?? 0);
    const requestedSubjectId = Number(req.query['subjectId'] ?? 0);

    // Strictly use authenticated student's saved academic profile as single source of truth
    if (!hasCompleteAcademicProfile(profile)) {
      res.json({
        syllabi: [],
        currentYear: null,
        semesters: [],
        subjects: [],
        profileIncomplete: true,
      });
      return;
    }

    // Automatically detect the student's current academic year from their enrolled semester
    // (never mutating the student's saved academic profile).
    const [enrolledSem] = await db
      .select({
        id: semesters.id,
        academicYearId: semesters.academicYearId,
        semesterNumber: semesters.semesterNumber,
        label: semesters.label,
      })
      .from(semesters)
      .where(
        and(
          eq(semesters.id, profile.semesterId!),
          eq(semesters.courseId, profile.courseId!),
        ),
      )
      .limit(1);

    const detectedYearId = enrolledSem?.academicYearId || profile.academicYearId || 0;
    if (!detectedYearId) {
      res.json({
        syllabi: [],
        currentYear: null,
        semesters: [],
        subjects: [],
        profileIncomplete: true,
      });
      return;
    }

    const [[yearRow], yearSems] = await Promise.all([
      db
        .select({
          id: academicYears.id,
          yearNumber: academicYears.yearNumber,
          label: academicYears.label,
        })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.id, detectedYearId),
            eq(academicYears.courseId, profile.courseId!),
          ),
        )
        .limit(1),
      db
        .select({
          id: semesters.id,
          semesterNumber: semesters.semesterNumber,
          label: semesters.label,
          academicYearId: semesters.academicYearId,
        })
        .from(semesters)
        .where(
          and(
            eq(semesters.courseId, profile.courseId!),
            eq(semesters.academicYearId, detectedYearId),
          ),
        )
        .orderBy(asc(semesters.semesterNumber)),
    ]);

    const validSemIds = yearSems.map((s) => s.id);
    const activeSemFilterId =
      requestedSemIdRaw > 0 && validSemIds.includes(requestedSemIdRaw)
        ? requestedSemIdRaw
        : 0;

    // Load eligible (branch + common + applicable elective) subjects for ONLY this academic year
    const subjScopeConds: SQL[] = [
      eq(subjects.isActive, true),
      eq(subjects.universityId, profile.universityId!),
      eq(subjects.courseId, profile.courseId!),
      ...(validSemIds.length ? [inArray(subjects.semesterId, validSemIds)] : [sql`false`]),
    ];
    if (activeSemFilterId > 0) {
      subjScopeConds.push(eq(subjects.semesterId, activeSemFilterId));
    }
    if (profile.branchId) {
      subjScopeConds.push(subjectMatchesBranchSql(subjects.id, profile.branchId));
      subjScopeConds.push(firstYearSubjectGroupSql(subjects.id, getStudentFirstYearGroup(profile)));
    } else {
      subjScopeConds.push(
        sql`(
          NOT EXISTS (
            SELECT 1 FROM courses c_chk
            WHERE c_chk.id = ${profile.courseId!} AND c_chk.has_branches = true
          )
          OR ${subjects.subjectCategory} = 'common'
          OR ${subjects.isSharedFirstYear} = true
          OR (${subjects.subjectCategory} = 'elective' AND ${subjects.electiveAllBranches} = true)
        )`,
      );
      subjScopeConds.push(firstYearSubjectGroupSql(subjects.id, getStudentFirstYearGroup(profile)));
    }

    const eligibleSubjects = await db
      .select({
        id: subjects.id,
        name: subjects.name,
        code: subjects.code,
        semesterId: subjects.semesterId,
        subjectCategory: subjects.subjectCategory,
        isSharedFirstYear: subjects.isSharedFirstYear,
        firstYearGroup: subjects.firstYearGroup,
        electiveAllBranches: subjects.electiveAllBranches,
      })
      .from(subjects)
      .where(and(...subjScopeConds))
      .orderBy(asc(subjects.code));

    const selectSyllabusFields = {
      id: studyMaterials.id,
      title: studyMaterials.title,
      description: studyMaterials.description,
      materialType: studyMaterials.materialType,
      universityId: studyMaterials.universityId,
      courseId: studyMaterials.courseId,
      branchId: studyMaterials.branchId,
      academicYearId: sql<number | null>`COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
      semesterId: studyMaterials.semesterId,
      subjectId: studyMaterials.subjectId,
      firstYearGroup: studyMaterials.firstYearGroup,
      unitId: studyMaterials.unitId,
      topicId: studyMaterials.topicId,
      examinationTypeId: studyMaterials.examinationTypeId,
      fileUrl: studyMaterials.fileUrl,
      fileName: studyMaterials.fileName,
      fileSizeBytes: studyMaterials.fileSizeBytes,
      mimeType: studyMaterials.mimeType,
      thumbnailUrl: studyMaterials.thumbnailUrl,
      contentBody: studyMaterials.contentBody,
      publicationStatus: studyMaterials.publicationStatus,
      downloadCount: studyMaterials.downloadCount,
      publishedAt: studyMaterials.publishedAt,
      createdAt: studyMaterials.createdAt,
      updatedAt: studyMaterials.updatedAt,
      subjectName: subjects.name,
      subjectCode: subjects.code,
      subjectCategory: subjects.subjectCategory,
      isSharedFirstYear: subjects.isSharedFirstYear,
      semesterLabel: semesters.label,
      yearLabel: academicYears.label,
      yearNumber: academicYears.yearNumber,
      universityShortName: universities.shortName,
      courseShortName: courses.shortName,
      branchShortName: branches.shortName,
    };

    const syllabusConds: SQL[] = buildSyllabusScopeConditions(profile);
    const studentGroup = getStudentFirstYearGroup(profile);

    // Default and 'year' mode: NEVER mix syllabus across academic years!
    // Return ONE official combined AKTU syllabus PDF for the student's academic year & branch,
    // never dividing or duplicating it into separate Semester 3 / Semester 4 documents.
    if (mode !== 'course') {
      const yearMatchSql = validSemIds.length
        ? or(
            eq(studyMaterials.academicYearId, detectedYearId),
            inArray(studyMaterials.semesterId, validSemIds),
          )!
        : eq(studyMaterials.academicYearId, detectedYearId);
      syllabusConds.push(yearMatchSql);
    }

    const rawRows = await db
      .select(selectSyllabusFields)
      .from(studyMaterials)
      .leftJoin(universities, eq(studyMaterials.universityId, universities.id))
      .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
      .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
      .leftJoin(
        academicYears,
        sql`${academicYears.id} = COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
      )
      .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
      .leftJoin(branches, eq(studyMaterials.branchId, branches.id))
      .where(and(...syllabusConds))
      .orderBy(
        sql`CASE WHEN ${studyMaterials.semesterId} IS NULL AND ${studyMaterials.subjectId} IS NULL THEN 0 ELSE 1 END`,
        ...(studentGroup
          ? [sql`CASE WHEN ${studyMaterials.firstYearGroup} = ${studentGroup} THEN 0 ELSE 1 END`]
          : []),
        ...(profile.branchId
          ? [sql`CASE WHEN ${studyMaterials.branchId} = ${profile.branchId} THEN 0 ELSE 1 END`]
          : []),
        desc(studyMaterials.updatedAt),
        desc(studyMaterials.publishedAt),
        desc(studyMaterials.createdAt),
        desc(studyMaterials.id),
      )
      .limit(50);

    // Pick ONE official combined syllabus PDF for the year/branch scope
    const combinedDoc =
      rawRows.find((r) => r.semesterId === null && r.subjectId === null) ||
      rawRows[0] ||
      null;

    const semNums = yearSems.map((s) => s.semesterNumber).sort((a, b) => a - b);
    const derivedRange =
      semNums.length >= 2
        ? `Semester ${semNums[0]} & Semester ${semNums[semNums.length - 1]}`
        : semNums.length === 1
          ? `Semester ${semNums[0]}`
          : '';
    const compactRange =
      semNums.length >= 2
        ? `Semester ${semNums[0]} & ${semNums[semNums.length - 1]}`
        : semNums.length === 1
          ? `Semester ${semNums[0]}`
          : '';

    res.json({
      combinedSyllabus: combinedDoc,
      syllabi: combinedDoc ? [combinedDoc] : [],
      currentYear: yearRow
        ? {
            id: yearRow.id,
            yearNumber: yearRow.yearNumber,
            label: yearRow.label,
            semesterRangeLabel: derivedRange,
            compactSemesterRange: compactRange,
          }
        : null,
      semesters: yearSems,
      subjects: eligibleSubjects,
      profileIncomplete: false,
    });
  } catch (error) {
    console.error('Syllabus query error:', error);
    res.status(500).json({ error: 'Unable to load academic syllabus.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Study Materials List (Strictly Scoped at SQL Level to Student's Profile)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/materials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.json({ materials: [] });
      return;
    }

    const rawSemesterId = String(req.query['semesterId'] ?? '').trim();
    let conditions: SQL[];

    if (rawSemesterId === 'all') {
      conditions = [
        eq(studyMaterials.publicationStatus, 'published'),
        eq(studyMaterials.universityId, profile.universityId!),
        eq(studyMaterials.courseId, profile.courseId!),
        sql`EXISTS (
          SELECT 1 FROM subjects subj_active
          WHERE subj_active.id = ${studyMaterials.subjectId}
            AND subj_active.is_active = true
        )`,
        firstYearContentGroupSql(studyMaterials, getStudentFirstYearGroup(profile)),
      ];
      if (profile.branchId) {
        conditions.push(
          sql`(
            ${studyMaterials.branchId} = ${profile.branchId}
            OR (
              ${studyMaterials.branchId} IS NULL
              AND ${subjectMatchesBranchSql(studyMaterials.subjectId as unknown as typeof subjects.id, profile.branchId)}
            )
          )`,
        );
      }
    } else if (rawSemesterId) {
      const parsedSemId = Number(rawSemesterId);
      if (!Number.isInteger(parsedSemId) || parsedSemId <= 0) {
        res.json({ materials: [] });
        return;
      }
      const [semRow] = await db
        .select({
          id: semesters.id,
          academicYearId: semesters.academicYearId,
          assignedGroup: semesters.assignedGroup,
        })
        .from(semesters)
        .where(and(eq(semesters.id, parsedSemId), eq(semesters.courseId, profile.courseId!)))
        .limit(1);
      if (!semRow) {
        res.json({ materials: [] });
        return;
      }
      conditions = buildContentScopeConditions(studyMaterials, {
        ...profile,
        semesterId: semRow.id,
        academicYearId: semRow.academicYearId,
        firstYearGroup:
          semRow.assignedGroup === 'group_a' || semRow.assignedGroup === 'group_b'
            ? semRow.assignedGroup
            : profile.firstYearGroup,
      });
    } else {
      conditions = buildContentScopeConditions(studyMaterials, profile);
    }

    // Strictly separate Notes & Study Materials from Academic Syllabus PDFs
    conditions.push(ne(studyMaterials.materialType, 'syllabus'));

    const subjectId = Number(req.query['subjectId']);
    const unitId = Number(req.query['unitId']);
    const examTypeId = Number(req.query['examTypeId']);
    const materialType = String(req.query['type'] ?? '').trim();
    const search = String(req.query['q'] ?? '').trim();
    const sort = String(req.query['sort'] ?? 'newest');

    if (subjectId > 0) conditions.push(eq(studyMaterials.subjectId, subjectId));
    if (unitId > 0) conditions.push(eq(studyMaterials.unitId, unitId));
    if (examTypeId > 0) conditions.push(eq(studyMaterials.examinationTypeId, examTypeId));
    if (materialType && materialType !== 'all' && materialType !== 'syllabus') {
      conditions.push(eq(studyMaterials.materialType, materialType));
    }
    const subjectCategory = String(req.query['subjectCategory'] ?? '').trim().toLowerCase();
    if (subjectCategory === 'common') {
      conditions.push(or(eq(subjects.subjectCategory, 'common'), eq(subjects.isSharedFirstYear, true))!);
    } else if (subjectCategory === 'elective') {
      conditions.push(eq(subjects.subjectCategory, 'elective'));
    } else if (subjectCategory === 'branch') {
      conditions.push(and(eq(subjects.subjectCategory, 'branch'), eq(subjects.isSharedFirstYear, false))!);
    }
    if (search) {
      conditions.push(
        or(
          ilike(studyMaterials.title, `%${search}%`),
          ilike(studyMaterials.description, `%${search}%`),
          ilike(subjects.name, `%${search}%`),
          ilike(units.title, `%${search}%`),
        )!,
      );
    }

    const orderBy =
      sort === 'popular'
        ? desc(studyMaterials.downloadCount)
        : sort === 'title'
          ? asc(studyMaterials.title)
          : desc(studyMaterials.createdAt);

    const [rows, savedRows] = await Promise.all([
      db
        .select({
          id: studyMaterials.id,
          title: studyMaterials.title,
          description: studyMaterials.description,
          materialType: studyMaterials.materialType,
          universityId: studyMaterials.universityId,
          courseId: studyMaterials.courseId,
          branchId: studyMaterials.branchId,
          semesterId: studyMaterials.semesterId,
          subjectId: studyMaterials.subjectId,
          firstYearGroup: studyMaterials.firstYearGroup,
          unitId: studyMaterials.unitId,
          topicId: studyMaterials.topicId,
          examinationTypeId: studyMaterials.examinationTypeId,
          fileUrl: studyMaterials.fileUrl,
          fileName: studyMaterials.fileName,
          fileSizeBytes: studyMaterials.fileSizeBytes,
          mimeType: studyMaterials.mimeType,
          thumbnailUrl: studyMaterials.thumbnailUrl,
          contentBody: studyMaterials.contentBody,
          publicationStatus: studyMaterials.publicationStatus,
          downloadCount: studyMaterials.downloadCount,
          publishedAt: studyMaterials.publishedAt,
          createdAt: studyMaterials.createdAt,
          subjectName: subjects.name,
          subjectCode: subjects.code,
          subjectCategory: subjects.subjectCategory,
          isSharedFirstYear: subjects.isSharedFirstYear,
          unitNumber: units.unitNumber,
          unitTitle: units.title,
          examTypeName: examinationTypes.name,
          semesterLabel: semesters.label,
          yearLabel: academicYears.label,
          yearNumber: academicYears.yearNumber,
          courseShortName: courses.shortName,
          branchShortName: branches.shortName,
        })
        .from(studyMaterials)
        .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
        .leftJoin(units, eq(studyMaterials.unitId, units.id))
        .leftJoin(examinationTypes, eq(studyMaterials.examinationTypeId, examinationTypes.id))
        .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
        .leftJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
        .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
        .leftJoin(branches, eq(studyMaterials.branchId, branches.id))
        .where(and(...conditions))
        .orderBy(orderBy)
        .limit(100),
      db
        .select({ materialId: savedMaterials.materialId })
        .from(savedMaterials)
        .where(eq(savedMaterials.profileId, profile.id)),
    ]);

    const savedSet = new Set(savedRows.map((s) => s.materialId));
    res.json({
      materials: rows.map((r) => ({
        ...r,
        unitTitle: getCleanUnitTitle(r.unitNumber, r.unitTitle),
        isSaved: savedSet.has(r.id),
      })),
    });
  } catch (error) {
    console.error('Materials query error:', error);
    res.status(500).json({ error: 'Unable to load study materials.' });
  }
});

// Single Study Material (Strictly Scoped + records recently viewed)
router.get('/materials/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }

    const allowedSyllabusOrContent = or(
      and(...buildContentScopeConditions(studyMaterials, profile)),
      and(...buildSyllabusScopeConditions(profile)),
    )!;

    const rows = await db
      .select({
        id: studyMaterials.id,
        title: studyMaterials.title,
        description: studyMaterials.description,
        materialType: studyMaterials.materialType,
        universityId: studyMaterials.universityId,
        courseId: studyMaterials.courseId,
        branchId: studyMaterials.branchId,
        academicYearId: sql<number | null>`COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
        semesterId: studyMaterials.semesterId,
        subjectId: studyMaterials.subjectId,
        firstYearGroup: studyMaterials.firstYearGroup,
        unitId: studyMaterials.unitId,
        topicId: studyMaterials.topicId,
        examinationTypeId: studyMaterials.examinationTypeId,
        fileUrl: studyMaterials.fileUrl,
        fileName: studyMaterials.fileName,
        fileSizeBytes: studyMaterials.fileSizeBytes,
        mimeType: studyMaterials.mimeType,
        thumbnailUrl: studyMaterials.thumbnailUrl,
        contentBody: studyMaterials.contentBody,
        publicationStatus: studyMaterials.publicationStatus,
        downloadCount: studyMaterials.downloadCount,
        publishedAt: studyMaterials.publishedAt,
        createdAt: studyMaterials.createdAt,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        unitNumber: units.unitNumber,
        unitTitle: units.title,
        examTypeName: examinationTypes.name,
        semesterLabel: semesters.label,
        yearLabel: academicYears.label,
        yearNumber: academicYears.yearNumber,
        courseShortName: courses.shortName,
        branchShortName: branches.shortName,
      })
      .from(studyMaterials)
      .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
      .leftJoin(units, eq(studyMaterials.unitId, units.id))
      .leftJoin(examinationTypes, eq(studyMaterials.examinationTypeId, examinationTypes.id))
      .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
      .leftJoin(
        academicYears,
        sql`${academicYears.id} = COALESCE(${studyMaterials.academicYearId}, ${semesters.academicYearId})`,
      )
      .leftJoin(courses, eq(studyMaterials.courseId, courses.id))
      .leftJoin(branches, eq(studyMaterials.branchId, branches.id))
      .where(and(eq(studyMaterials.id, id), allowedSyllabusOrContent))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Study material not found for your academic profile.' });
      return;
    }

    await db.insert(recentlyViewed).values({
      profileId: profile.id,
      itemType: 'material',
      materialId: id,
    });

    const savedRow = await db
      .select()
      .from(savedMaterials)
      .where(and(eq(savedMaterials.profileId, profile.id), eq(savedMaterials.materialId, id)))
      .limit(1);

    res.json({
      material: {
        ...rows[0],
        unitTitle: getCleanUnitTitle(rows[0].unitNumber, rows[0].unitTitle),
        isSaved: Boolean(savedRow[0]),
      },
    });
  } catch (error) {
    console.error('Material detail error:', error);
    res.status(500).json({ error: 'Unable to load material.' });
  }
});

router.post('/materials/:id/download', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!profile.universityId) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const allowedSyllabusOrContent = or(
      and(...buildContentScopeConditions(studyMaterials, profile)),
      and(...buildSyllabusScopeConditions(profile)),
    )!;
    const [updated] = await db
      .update(studyMaterials)
      .set({ downloadCount: sql`${studyMaterials.downloadCount} + 1` })
      .where(and(eq(studyMaterials.id, id), allowedSyllabusOrContent))
      .returning({
        fileUrl: studyMaterials.fileUrl,
        fileName: studyMaterials.fileName,
        downloadCount: studyMaterials.downloadCount,
      });

    if (!updated) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    console.error('Download counter error:', error);
    res.status(500).json({ error: 'Download tracking failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Important Questions (Strictly Scoped at SQL Level to Student's Profile)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.json({ questions: [] });
      return;
    }

    const conditions = [
      ...buildContentScopeConditions(importantQuestions, profile),
      inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS]),
    ];

    const subjectId = Number(req.query['subjectId']);
    const unitId = Number(req.query['unitId']);
    const examTypeId = Number(req.query['examTypeId']);
    const rawMarksParam = req.query['marks'];
    const marks = rawMarksParam !== undefined && rawMarksParam !== '' ? Number(rawMarksParam) : 0;
    const difficulty = String(req.query['difficulty'] ?? '').trim();
    const search = String(req.query['q'] ?? '').trim();

    if (rawMarksParam !== undefined && rawMarksParam !== '' && rawMarksParam !== 'all') {
      if (!isApprovedQuestionMarks(marks)) {
        res.json({ questions: [] });
        return;
      }
      conditions.push(eq(importantQuestions.marks, marks));
    }
    if (subjectId > 0) conditions.push(eq(importantQuestions.subjectId, subjectId));
    if (unitId > 0) conditions.push(eq(importantQuestions.unitId, unitId));
    if (examTypeId > 0) conditions.push(eq(importantQuestions.examinationTypeId, examTypeId));
    if (difficulty && difficulty !== 'all') conditions.push(eq(importantQuestions.difficulty, difficulty));
    if (search) conditions.push(ilike(importantQuestions.questionText, `%${search}%`));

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
        createdAt: importantQuestions.createdAt,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        unitNumber: units.unitNumber,
        unitTitle: units.title,
        examTypeName: examinationTypes.name,
        semesterLabel: semesters.label,
        yearNumber: academicYears.yearNumber,
      })
      .from(importantQuestions)
      .leftJoin(subjects, eq(importantQuestions.subjectId, subjects.id))
      .leftJoin(semesters, eq(importantQuestions.semesterId, semesters.id))
      .leftJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
      .leftJoin(units, eq(importantQuestions.unitId, units.id))
      .leftJoin(examinationTypes, eq(importantQuestions.examinationTypeId, examinationTypes.id))
      .where(and(...conditions))
      .orderBy(desc(importantQuestions.marks), desc(importantQuestions.createdAt))
      .limit(100);

    if (!rows.length) {
      res.json({ questions: [] });
      return;
    }

    const qIds = rows.map((r) => r.id);
    const [answers, bookmarks] = await Promise.all([
      db.select().from(questionAnswers).where(inArray(questionAnswers.questionId, qIds)),
      db
        .select({ questionId: bookmarkedQuestions.questionId })
        .from(bookmarkedQuestions)
        .where(
          and(
            eq(bookmarkedQuestions.profileId, profile.id),
            inArray(bookmarkedQuestions.questionId, qIds),
          ),
        ),
    ]);

    const answerMap = new Map(answers.map((a) => [a.questionId, a]));
    const bookmarkSet = new Set(bookmarks.map((b) => b.questionId));

    res.json({
      questions: rows.map((q) => ({
        ...q,
        unitTitle: getCleanUnitTitle(q.unitNumber, q.unitTitle),
        answerText: answerMap.get(q.id)?.answerText ?? null,
        explanation: answerMap.get(q.id)?.explanation ?? null,
        isBookmarked: bookmarkSet.has(q.id),
      })),
    });
  } catch (error) {
    console.error('Questions query error:', error);
    res.status(500).json({ error: 'Unable to load important questions.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Previous Year Question Papers (Strictly Scoped at SQL Level)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/pyqs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.json({ pyqs: [] });
      return;
    }

    const rawSemesterId = String(req.query['semesterId'] ?? '').trim();
    let conditions: SQL[];

    if (rawSemesterId === 'all') {
      conditions = [
        eq(previousYearPapers.publicationStatus, 'published'),
        eq(previousYearPapers.universityId, profile.universityId!),
        eq(previousYearPapers.courseId, profile.courseId!),
        sql`EXISTS (
          SELECT 1 FROM subjects subj_active
          WHERE subj_active.id = ${previousYearPapers.subjectId}
            AND subj_active.is_active = true
        )`,
        firstYearContentGroupSql(previousYearPapers, getStudentFirstYearGroup(profile)),
      ];
      if (profile.branchId) {
        conditions.push(
          sql`(
            ${previousYearPapers.branchId} = ${profile.branchId}
            OR (
              ${previousYearPapers.branchId} IS NULL
              AND ${subjectMatchesBranchSql(previousYearPapers.subjectId as unknown as typeof subjects.id, profile.branchId)}
            )
          )`,
        );
      }
    } else if (rawSemesterId) {
      const parsedSemId = Number(rawSemesterId);
      if (!Number.isInteger(parsedSemId) || parsedSemId <= 0) {
        res.json({ pyqs: [] });
        return;
      }
      const [semRow] = await db
        .select({
          id: semesters.id,
          academicYearId: semesters.academicYearId,
          assignedGroup: semesters.assignedGroup,
        })
        .from(semesters)
        .where(and(eq(semesters.id, parsedSemId), eq(semesters.courseId, profile.courseId!)))
        .limit(1);
      if (!semRow) {
        res.json({ pyqs: [] });
        return;
      }
      conditions = buildContentScopeConditions(previousYearPapers, {
        ...profile,
        semesterId: semRow.id,
        academicYearId: semRow.academicYearId,
        firstYearGroup:
          semRow.assignedGroup === 'group_a' || semRow.assignedGroup === 'group_b'
            ? semRow.assignedGroup
            : profile.firstYearGroup,
      });
    } else {
      conditions = buildContentScopeConditions(previousYearPapers, profile);
    }

    const subjectId = Number(req.query['subjectId']);
    const examTypeId = Number(req.query['examTypeId']);
    const examCode = String(req.query['examCode'] ?? '').trim().toUpperCase();
    const examYear = Number(req.query['examYear']);
    const search = String(req.query['q'] ?? '').trim();

    // Keep External Examination records safely in DB, hidden from active student UI
    conditions.push(
      sql`(${examinationTypes.code} IS NULL OR upper(${examinationTypes.code}) <> 'EXTERNAL')`,
    );

    if (examCode && examCode !== 'ALL') {
      if (examCode !== 'PUT') {
        res.json({ pyqs: [] });
        return;
      }
      conditions.push(sql`upper(${examinationTypes.code}) = ${examCode}`);
    }
    if (subjectId > 0) conditions.push(eq(previousYearPapers.subjectId, subjectId));
    if (examTypeId > 0) conditions.push(eq(previousYearPapers.examinationTypeId, examTypeId));
    if (examYear > 0) conditions.push(eq(previousYearPapers.examYear, examYear));
    if (search) {
      conditions.push(
        or(
          ilike(previousYearPapers.title, `%${search}%`),
          ilike(subjects.name, `%${search}%`),
          ilike(subjects.code, `%${search}%`),
        )!,
      );
    }

    const rows = await db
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
        fileUrl: previousYearPapers.fileUrl,
        fileName: previousYearPapers.fileName,
        fileSizeBytes: previousYearPapers.fileSizeBytes,
        publicationStatus: previousYearPapers.publicationStatus,
        downloadCount: previousYearPapers.downloadCount,
        createdAt: previousYearPapers.createdAt,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        examTypeName: examinationTypes.name,
        examTypeCode: examinationTypes.code,
        semesterLabel: semesters.label,
        yearNumber: academicYears.yearNumber,
      })
      .from(previousYearPapers)
      .leftJoin(subjects, eq(previousYearPapers.subjectId, subjects.id))
      .leftJoin(examinationTypes, eq(previousYearPapers.examinationTypeId, examinationTypes.id))
      .leftJoin(semesters, eq(previousYearPapers.semesterId, semesters.id))
      .leftJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
      .where(and(...conditions))
      .orderBy(desc(previousYearPapers.examYear), desc(previousYearPapers.createdAt))
      .limit(100);

    res.json({ pyqs: rows });
  } catch (error) {
    console.error('PYQs query error:', error);
    res.status(500).json({ error: 'Unable to load previous-year papers.' });
  }
});

router.post('/pyqs/:id/view', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(404).json({ error: 'Paper not found.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid paper ID.' });
      return;
    }
    const allowed = await db
      .select({ id: previousYearPapers.id })
      .from(previousYearPapers)
      .where(and(eq(previousYearPapers.id, id), ...buildContentScopeConditions(previousYearPapers, profile)))
      .limit(1);
    if (!allowed[0]) {
      res.status(404).json({ error: 'Paper not found for your academic profile.' });
      return;
    }
    await db.insert(recentlyViewed).values({
      profileId: profile.id,
      itemType: 'pyq',
      pyqId: id,
    });
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

router.post('/pyqs/:id/download', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(404).json({ error: 'Paper not found.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid paper ID.' });
      return;
    }
    const [allowed] = await db
      .select({ id: previousYearPapers.id })
      .from(previousYearPapers)
      .where(and(eq(previousYearPapers.id, id), ...buildContentScopeConditions(previousYearPapers, profile)))
      .limit(1);
    if (!allowed) {
      res.status(404).json({ error: 'Paper not found for your academic profile.' });
      return;
    }
    await db
      .update(previousYearPapers)
      .set({ downloadCount: sql`${previousYearPapers.downloadCount} + 1` })
      .where(eq(previousYearPapers.id, id));
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Examinations Coverage & Types (Strictly Scoped at SQL Level)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/exams', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!profile.universityId) {
      res.json({ examinationTypes: [], coverage: [] });
      return;
    }

    const examTypeRows = await db
      .select()
      .from(examinationTypes)
      .where(
        and(
          eq(examinationTypes.universityId, profile.universityId),
          sql`upper(${examinationTypes.code}) = 'PUT'`,
        ),
      )
      .orderBy(asc(examinationTypes.sortOrder));

    if (!hasCompleteAcademicProfile(profile)) {
      res.json({ examinationTypes: examTypeRows, coverage: [] });
      return;
    }

    const coverageRows = await db
      .select({
        id: examinationCoverage.id,
        examinationTypeId: examinationCoverage.examinationTypeId,
        subjectId: examinationCoverage.subjectId,
        subjectName: subjects.name,
        subjectCode: subjects.code,
        examTypeName: examinationTypes.name,
        examTypeCode: examinationTypes.code,
        unitIds: examinationCoverage.unitIds,
        topicIds: examinationCoverage.topicIds,
        examDate: examinationCoverage.examDate,
        examTime: examinationCoverage.examTime,
        maxMarks: examinationCoverage.maxMarks,
        durationMinutes: examinationCoverage.durationMinutes,
        notes: examinationCoverage.notes,
      })
      .from(examinationCoverage)
      .innerJoin(subjects, eq(examinationCoverage.subjectId, subjects.id))
      .innerJoin(examinationTypes, eq(examinationCoverage.examinationTypeId, examinationTypes.id))
      .where(
        and(
          eq(examinationTypes.universityId, profile.universityId),
          sql`upper(${examinationTypes.code}) = 'PUT'`,
          ...buildSubjectScopeConditions(profile),
        ),
      );

    res.json({ examinationTypes: examTypeRows, coverage: coverageRows });
  } catch (error) {
    console.error('Exams query error:', error);
    res.status(500).json({ error: 'Unable to load examination details.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Saved Materials, Bookmarked Questions & Continue Studying (Strictly Scoped)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/saved', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.json({ materials: [], questions: [], recentlyViewed: [] });
      return;
    }

    const matScope = buildContentScopeConditions(studyMaterials, profile);
    const qScope = [
      ...buildContentScopeConditions(importantQuestions, profile),
      inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS]),
    ];
    const pyqScope = buildContentScopeConditions(previousYearPapers, profile);

    const [savedRows, bookmarkRows, recentMatRows, recentPyqRows] = await Promise.all([
      db
        .select({
          id: studyMaterials.id,
          title: studyMaterials.title,
          description: studyMaterials.description,
          materialType: studyMaterials.materialType,
          fileUrl: studyMaterials.fileUrl,
          fileName: studyMaterials.fileName,
          contentBody: studyMaterials.contentBody,
          downloadCount: studyMaterials.downloadCount,
          createdAt: studyMaterials.createdAt,
          subjectName: subjects.name,
          subjectCode: subjects.code,
          semesterLabel: semesters.label,
          savedAt: savedMaterials.createdAt,
        })
        .from(savedMaterials)
        .innerJoin(studyMaterials, eq(savedMaterials.materialId, studyMaterials.id))
        .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
        .leftJoin(semesters, eq(studyMaterials.semesterId, semesters.id))
        .where(and(eq(savedMaterials.profileId, profile.id), ...matScope))
        .orderBy(desc(savedMaterials.createdAt)),
      db
        .select({
          id: importantQuestions.id,
          questionText: importantQuestions.questionText,
          marks: importantQuestions.marks,
          difficulty: importantQuestions.difficulty,
          askedInYears: importantQuestions.askedInYears,
          subjectName: subjects.name,
          subjectCode: subjects.code,
          unitNumber: units.unitNumber,
          unitTitle: units.title,
          bookmarkedAt: bookmarkedQuestions.createdAt,
        })
        .from(bookmarkedQuestions)
        .innerJoin(importantQuestions, eq(bookmarkedQuestions.questionId, importantQuestions.id))
        .leftJoin(subjects, eq(importantQuestions.subjectId, subjects.id))
        .leftJoin(units, eq(importantQuestions.unitId, units.id))
        .where(and(eq(bookmarkedQuestions.profileId, profile.id), ...qScope))
        .orderBy(desc(bookmarkedQuestions.createdAt)),
      db
        .select({
          id: recentlyViewed.id,
          itemType: recentlyViewed.itemType,
          viewedAt: recentlyViewed.viewedAt,
          materialId: recentlyViewed.materialId,
          materialTitle: studyMaterials.title,
          pyqId: sql<number | null>`null`,
          pyqTitle: sql<string | null>`null`,
        })
        .from(recentlyViewed)
        .innerJoin(studyMaterials, eq(recentlyViewed.materialId, studyMaterials.id))
        .where(and(eq(recentlyViewed.profileId, profile.id), ...matScope))
        .orderBy(desc(recentlyViewed.viewedAt))
        .limit(15),
      db
        .select({
          id: recentlyViewed.id,
          itemType: recentlyViewed.itemType,
          viewedAt: recentlyViewed.viewedAt,
          materialId: sql<number | null>`null`,
          materialTitle: sql<string | null>`null`,
          pyqId: recentlyViewed.pyqId,
          pyqTitle: previousYearPapers.title,
        })
        .from(recentlyViewed)
        .innerJoin(previousYearPapers, eq(recentlyViewed.pyqId, previousYearPapers.id))
        .where(and(eq(recentlyViewed.profileId, profile.id), ...pyqScope))
        .orderBy(desc(recentlyViewed.viewedAt))
        .limit(15),
    ]);

    const mergedRecent = [...recentMatRows, ...recentPyqRows]
      .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime())
      .slice(0, 15);

    res.json({
      materials: savedRows.map((m) => ({ ...m, isSaved: true })),
      questions: bookmarkRows.map((q) => ({
        ...q,
        unitTitle: getCleanUnitTitle(q.unitNumber, q.unitTitle),
        isBookmarked: true,
      })),
      recentlyViewed: mergedRecent,
    });
  } catch (error) {
    console.error('Saved query error:', error);
    res.status(500).json({ error: 'Unable to load saved items.' });
  }
});

router.post('/saved/materials/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(400).json({ error: 'Please complete your academic profile first.' });
      return;
    }
    const materialId = Number(req.params['id']);
    if (!Number.isInteger(materialId) || materialId <= 0) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }

    const existing = await db
      .select()
      .from(savedMaterials)
      .where(and(eq(savedMaterials.profileId, profile.id), eq(savedMaterials.materialId, materialId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(savedMaterials).where(eq(savedMaterials.id, existing[0].id));
      res.json({ saved: false });
      return;
    }

    const allowed = await db
      .select({ id: studyMaterials.id })
      .from(studyMaterials)
      .where(and(eq(studyMaterials.id, materialId), ...buildContentScopeConditions(studyMaterials, profile)))
      .limit(1);
    if (!allowed[0]) {
      res.status(404).json({ error: 'Material not found for your academic profile.' });
      return;
    }

    await db.insert(savedMaterials).values({ profileId: profile.id, materialId }).onConflictDoNothing();
    res.json({ saved: true });
  } catch (error) {
    console.error('Toggle saved material error:', error);
    res.status(500).json({ error: 'Could not update saved materials.' });
  }
});

router.post('/saved/questions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    if (!hasCompleteAcademicProfile(profile)) {
      res.status(400).json({ error: 'Please complete your academic profile first.' });
      return;
    }
    const questionId = Number(req.params['id']);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      res.status(400).json({ error: 'Invalid question ID.' });
      return;
    }

    const existing = await db
      .select()
      .from(bookmarkedQuestions)
      .where(and(eq(bookmarkedQuestions.profileId, profile.id), eq(bookmarkedQuestions.questionId, questionId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(bookmarkedQuestions).where(eq(bookmarkedQuestions.id, existing[0].id));
      res.json({ bookmarked: false });
      return;
    }

    const allowed = await db
      .select({ id: importantQuestions.id })
      .from(importantQuestions)
      .where(
        and(
          eq(importantQuestions.id, questionId),
          inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS]),
          ...buildContentScopeConditions(importantQuestions, profile),
        ),
      )
      .limit(1);
    if (!allowed[0]) {
      res.status(404).json({ error: 'Question not found for your academic profile.' });
      return;
    }

    await db.insert(bookmarkedQuestions).values({ profileId: profile.id, questionId }).onConflictDoNothing();
    res.json({ bookmarked: true });
  } catch (error) {
    console.error('Toggle bookmark error:', error);
    res.status(500).json({ error: 'Could not update bookmarked questions.' });
  }
});

// Notification endpoints are mounted from src/routes/notifications.ts

// Content Reporting & Support Requests
const reportSchema = z.object({
  itemType: z.enum(['material', 'question', 'pyq', 'support']),
  itemId: z.number().int().nonnegative(),
  reason: z.string().trim().min(3).max(160),
  details: z.string().trim().max(1000).optional(),
});

router.post('/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid reason for reporting this item.' });
      return;
    }
    const [created] = await db
      .insert(contentReports)
      .values({
        reporterId: req.profile!.id,
        itemType: parsed.data.itemType,
        itemId: parsed.data.itemId,
        reason: parsed.data.reason,
        details: parsed.data.details || '',
      })
      .returning();
    res.status(201).json({ report: created });
  } catch (error) {
    console.error('Report error:', error);
    res.status(500).json({ error: 'Could not submit report.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Global Search (Strictly Scoped at SQL Level to Student's Academic Profile)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = req.profile!;
    const q = String(req.query['q'] ?? '').trim();
    if (q.length < 2 || !hasCompleteAcademicProfile(profile)) {
      res.json({ subjects: [], materials: [], questions: [], pyqs: [] });
      return;
    }

    const pattern = `%${q}%`;
    const subjScope = buildSubjectScopeConditions(profile);
    const matScope = buildContentScopeConditions(studyMaterials, profile);
    const qScope = [
      ...buildContentScopeConditions(importantQuestions, profile),
      inArray(importantQuestions.marks, [...APPROVED_QUESTION_MARKS]),
    ];
    const pyqScope = buildContentScopeConditions(previousYearPapers, profile);

    const [subjRows, matRows, qRows, pyqRows] = await Promise.all([
      db
        .select({ id: subjects.id, name: subjects.name, code: subjects.code })
        .from(subjects)
        .where(and(...subjScope, or(ilike(subjects.name, pattern), ilike(subjects.code, pattern))))
        .limit(8),
      db
        .select({
          id: studyMaterials.id,
          title: studyMaterials.title,
          materialType: studyMaterials.materialType,
          subjectName: subjects.name,
        })
        .from(studyMaterials)
        .leftJoin(subjects, eq(studyMaterials.subjectId, subjects.id))
        .where(
          and(
            ...matScope,
            or(ilike(studyMaterials.title, pattern), ilike(studyMaterials.description, pattern)),
          ),
        )
        .limit(8),
      db
        .select({
          id: importantQuestions.id,
          questionText: importantQuestions.questionText,
          marks: importantQuestions.marks,
          subjectName: subjects.name,
        })
        .from(importantQuestions)
        .leftJoin(subjects, eq(importantQuestions.subjectId, subjects.id))
        .where(and(...qScope, ilike(importantQuestions.questionText, pattern)))
        .limit(8),
      db
        .select({
          id: previousYearPapers.id,
          title: previousYearPapers.title,
          examYear: previousYearPapers.examYear,
          subjectName: subjects.name,
        })
        .from(previousYearPapers)
        .leftJoin(subjects, eq(previousYearPapers.subjectId, subjects.id))
        .where(
          and(
            ...pyqScope,
            sql`NOT EXISTS (
              SELECT 1 FROM examination_types et_hidden
              WHERE et_hidden.id = ${previousYearPapers.examinationTypeId}
                AND upper(et_hidden.code) = 'EXTERNAL'
            )`,
            ilike(previousYearPapers.title, pattern),
          ),
        )
        .limit(8),
    ]);

    res.json({
      subjects: subjRows,
      materials: matRows,
      questions: qRows,
      pyqs: pyqRows,
    });
  } catch (error) {
    console.error('Global search error:', error);
    res.status(500).json({ error: 'Search failed.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Public Team & Contributors Endpoint (used by Welcome, /team, and About Us)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/team', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const [rows, adminProfiles] = await Promise.all([
      db
        .select({
          id: teamMembers.id,
          name: teamMembers.name,
          role: teamMembers.role,
          contribution: teamMembers.contribution,
          memberGroup: teamMembers.memberGroup,
          avatarUrl: teamMembers.avatarUrl,
          socialUrl: teamMembers.socialUrl,
          displayOrder: teamMembers.displayOrder,
          isActive: teamMembers.isActive,
        })
        .from(teamMembers)
        .where(eq(teamMembers.isActive, true))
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

    // Normalize public member rows: only the single original founder row carries Founder identity
    const normalizedMembers = rows.map((r) => {
      const isCanonicalFounder = founderMemberRow !== null && r.id === founderMemberRow.id;
      if (isCanonicalFounder) {
        return {
          ...r,
          role: FOUNDER_TITLE,
          isFounder: true,
        };
      }
      return {
        ...r,
        memberGroup: r.memberGroup === 'founder' ? 'team' : r.memberGroup,
        role: /\bfounder\b/i.test(r.role) ? 'Team Member' : r.role,
        isFounder: false,
      };
    });

    // Public team hierarchy badges ONLY — zero emails, permissions, system access, or controls exposed
    const adminTeam = adminProfiles
      .map((p) => {
        const founder = isFounderAccount(p);
        const canonical = founder ? 'super_admin' : normalizeRole(p.role);
        const roleLabel = getRoleDisplayLabel(canonical);
        const fallbackAvatar =
          founder && founderMemberRow?.avatarUrl ? founderMemberRow.avatarUrl : p.avatarUrl;
        return {
          id: p.id,
          name: founder && founderMemberRow?.name ? founderMemberRow.name : p.fullName,
          avatarUrl: fallbackAvatar || null,
          role: canonical,
          roleLabel,
          isFounder: founder,
          title: founder ? FOUNDER_TITLE : roleLabel,
          _level: founder ? -1 : getAdminLevel(canonical),
        };
      })
      .sort((a, b) => a._level - b._level || a.id - b.id)
      .map(({ _level: _ignored, ...rest }) => rest);

    res.json({ members: normalizedMembers, adminTeam });
  } catch (error) {
    console.error('Public team fetch error:', error);
    res.status(500).json({ error: 'Unable to load team members.' });
  }
});

export default router;
