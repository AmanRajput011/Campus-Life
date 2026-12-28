import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ─────────────────────────────────────────────────────────────────────────────
// Academic Hierarchy Tables
// ─────────────────────────────────────────────────────────────────────────────

export const universities = pgTable('universities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  code: text('code').notNull().unique(),
  city: text('city').default(''),
  state: text('state').default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const colleges = pgTable(
  'colleges',
  {
    id: serial('id').primaryKey(),
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').default(''),
    code: text('code').notNull(),
    city: text('city').default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('colleges_univ_code_idx').on(table.universityId, table.code)],
);

export const courses = pgTable(
  'courses',
  {
    id: serial('id').primaryKey(),
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull(),
    code: text('code').notNull(),
    durationYears: integer('duration_years').notNull().default(4),
    totalSemesters: integer('total_semesters').notNull().default(8),
    hasBranches: boolean('has_branches').notNull().default(true),
    description: text('description').default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('courses_univ_code_idx').on(table.universityId, table.code),
    check('courses_duration_years_check', sql`${table.durationYears} > 0 AND ${table.durationYears} <= 10`),
    check('courses_total_semesters_check', sql`${table.totalSemesters} > 0 AND ${table.totalSemesters} <= 20`),
  ],
);

export const branches = pgTable(
  'branches',
  {
    id: serial('id').primaryKey(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull(),
    code: text('code').notNull(),
    description: text('description').default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('branches_course_code_idx').on(table.courseId, table.code)],
);

export const academicYears = pgTable(
  'academic_years',
  {
    id: serial('id').primaryKey(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    yearNumber: integer('year_number').notNull(),
    label: text('label').notNull(), // e.g., "1st Year"
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('academic_years_course_num_idx').on(table.courseId, table.yearNumber),
    check('academic_years_num_check', sql`${table.yearNumber} > 0 AND ${table.yearNumber} <= 10`),
  ],
);

export const semesters = pgTable(
  'semesters',
  {
    id: serial('id').primaryKey(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    academicYearId: integer('academic_year_id')
      .references(() => academicYears.id, { onDelete: 'cascade' })
      .notNull(),
    semesterNumber: integer('semester_number').notNull(),
    label: text('label').notNull(), // e.g., "Semester 1"
    assignedGroup: text('assigned_group'), // 'group_a' | 'group_b' | null (Admin-configured group mapping)
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('semesters_course_num_idx').on(table.courseId, table.semesterNumber),
    check('semesters_num_check', sql`${table.semesterNumber} > 0 AND ${table.semesterNumber} <= 20`),
    check(
      'semesters_assigned_group_check',
      sql`${table.assignedGroup} IS NULL OR ${table.assignedGroup} IN ('group_a', 'group_b')`,
    ),
  ],
);

export const syllabusVersions = pgTable('syllabus_versions', {
  id: serial('id').primaryKey(),
  universityId: integer('university_id')
    .references(() => universities.id, { onDelete: 'cascade' })
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(), // e.g., "2024-25 Revised"
  academicSession: text('academic_session').notNull(),
  isCurrent: boolean('is_current').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable(
  'subjects',
  {
    id: serial('id').primaryKey(),
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    semesterId: integer('semester_id')
      .references(() => semesters.id, { onDelete: 'cascade' })
      .notNull(),
    syllabusVersionId: integer('syllabus_version_id').references(() => syllabusVersions.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    credits: integer('credits').notNull().default(4),
    subjectCategory: text('subject_category').notNull().default('branch'), // 'branch' | 'common' | 'elective'
    electiveAllBranches: boolean('elective_all_branches').notNull().default(false),
    isSharedFirstYear: boolean('is_shared_first_year').notNull().default(false),
    firstYearGroup: text('first_year_group').notNull().default('common'), // 'common' | 'group_a' | 'group_b' (applies only to 1st-year subjects)
    description: text('description').default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('subjects_univ_course_sem_code_idx').on(
      table.universityId,
      table.courseId,
      table.semesterId,
      table.code,
    ),
    check(
      'subjects_first_year_group_check',
      sql`${table.firstYearGroup} IN ('common', 'group_a', 'group_b')`,
    ),
  ],
);

export const subjectBranchMappings = pgTable(
  'subject_branch_mappings',
  {
    id: serial('id').primaryKey(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: integer('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('subject_branch_unique_idx').on(table.subjectId, table.branchId)],
);

export const units = pgTable('units', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  unitNumber: integer('unit_number').notNull(),
  title: text('title').notNull(),
  description: text('description').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const topics = pgTable('topics', {
  id: serial('id').primaryKey(),
  unitId: integer('unit_id')
    .references(() => units.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').default(''),
  orderIndex: integer('order_index').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Users, Profiles & Role-Based Access Control
// ─────────────────────────────────────────────────────────────────────────────

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    authProvider: text('auth_provider').notNull().default('email'), // 'email' | 'google'
    firebaseUid: text('firebase_uid').unique(),
    email: text('email').notNull().unique(),
    username: text('username').unique(),
    passwordHash: text('password_hash'), // scrypt hash for email/password accounts
    fullName: text('full_name').notNull(),
    avatarUrl: text('avatar_url').default(''),
    gender: text('gender'), // 'male' | 'female' | 'other' | 'prefer_not_to_say' | null
    role: text('role').notNull().default('student'), // 'super_admin' | 'vice_admin' | 'assistant_admin' | legacy ('university_admin' | 'content_manager' | 'faculty') | 'student'
    accountStatus: text('account_status').notNull().default('active'), // 'active' | 'suspended' | 'inactive'
    permissions: jsonb('permissions')
      .$type<{
        canUploadPdfs?: boolean;
        canManageAcademic?: boolean;
        canPublishDirectly?: boolean;
        canApproveContent?: boolean;
        canDeletePublished?: boolean;
        canSendNotifications?: boolean;
        canManageNotices?: boolean;
        assignedCategories?: string[];
      }>()
      .default({}),
    appointedById: integer('appointed_by_id'),
    appointedAt: timestamp('appointed_at'),
    lastActiveAt: timestamp('last_active_at'),
    activityViewClearedAt: timestamp('activity_view_cleared_at'),
    tokenVersion: integer('token_version').notNull().default(0),
    emailVerified: boolean('email_verified').notNull().default(false),
    onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
    universityId: integer('university_id').references(() => universities.id, {
      onDelete: 'set null',
    }),
    collegeId: integer('college_id').references(() => colleges.id, { onDelete: 'set null' }),
    courseId: integer('course_id').references(() => courses.id, { onDelete: 'set null' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    academicYearId: integer('academic_year_id').references(() => academicYears.id, {
      onDelete: 'set null',
    }),
    semesterId: integer('semester_id').references(() => semesters.id, { onDelete: 'set null' }),
    firstYearGroup: text('first_year_group'), // 'group_a' | 'group_b' | null (used only for 1st-year students)
    academicSession: text('academic_session').default('2025-26'),
    notificationPrefs: jsonb('notification_prefs')
      .$type<{
        newMaterials: boolean;
        examAnnouncements: boolean;
        examReminders: boolean;
        syllabusUpdates: boolean;
        collegeAnnouncements?: boolean;
        admissionAlerts?: boolean;
        importantAnnouncements?: boolean;
        collegeUpdates?: boolean;
        eventsActivities?: boolean;
        urgentAlerts?: boolean;
        assignmentReminders?: boolean;
        placementUpdates?: boolean;
        scholarshipAlerts?: boolean;
        notificationSound?: boolean;
        browserPush: boolean;
      }>()
      .default({
        newMaterials: true,
        examAnnouncements: true,
        examReminders: true,
        syllabusUpdates: true,
        collegeAnnouncements: true,
        admissionAlerts: true,
        importantAnnouncements: true,
        collegeUpdates: true,
        eventsActivities: true,
        urgentAlerts: true,
        assignmentReminders: true,
        placementUpdates: true,
        scholarshipAlerts: true,
        notificationSound: true,
        browserPush: false,
      }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('profiles_email_idx').on(table.email),
    index('profiles_role_status_idx').on(table.role, table.accountStatus),
    foreignKey({
      columns: [table.appointedById],
      foreignColumns: [table.id],
      name: 'profiles_appointed_by_id_profiles_id_fk',
    }).onDelete('set null'),
    check(
      'profiles_role_check',
      sql`${table.role} IN ('super_admin', 'vice_admin', 'assistant_admin', 'university_admin', 'content_manager', 'faculty', 'student')`,
    ),
    check(
      'profiles_account_status_check',
      sql`${table.accountStatus} IN ('active', 'suspended', 'inactive')`,
    ),
    check('profiles_auth_provider_check', sql`${table.authProvider} IN ('email', 'google')`),
    check('profiles_token_version_check', sql`${table.tokenVersion} >= 0`),
    check(
      'profiles_first_year_group_check',
      sql`${table.firstYearGroup} IS NULL OR ${table.firstYearGroup} IN ('group_a', 'group_b')`,
    ),
  ],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull().default('student'),
    universityId: integer('university_id').references(() => universities.id, {
      onDelete: 'set null',
    }),
    assignedById: integer('assigned_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_roles_profile_role_idx').on(table.profileId, table.role)],
);

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    purpose: text('purpose').notNull(), // 'verify_email' | 'reset_password'
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('auth_tokens_profile_purpose_idx').on(table.profileId, table.purpose),
    check('auth_tokens_purpose_check', sql`${table.purpose} IN ('verify_email', 'reset_password')`),
  ],
);

export const adminInvitations = pgTable(
  'admin_invitations',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    targetRole: text('target_role').notNull(), // 'vice_admin' | 'assistant_admin'
    permissions: jsonb('permissions')
      .$type<{
        canUploadPdfs?: boolean;
        canManageAcademic?: boolean;
        canPublishDirectly?: boolean;
        canApproveContent?: boolean;
        canDeletePublished?: boolean;
        canSendNotifications?: boolean;
        canManageNotices?: boolean;
        assignedCategories?: string[];
      }>()
      .default({}),
    invitedById: integer('invited_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'revoked' | 'expired'
    expiresAt: timestamp('expires_at').notNull(),
    acceptedAt: timestamp('accepted_at'),
    acceptedById: integer('accepted_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('admin_invitations_email_idx').on(table.email),
    index('admin_invitations_status_idx').on(table.status),
    check(
      'admin_invitations_target_role_check',
      sql`${table.targetRole} IN ('vice_admin', 'assistant_admin')`,
    ),
    check(
      'admin_invitations_status_check',
      sql`${table.status} IN ('pending', 'accepted', 'revoked', 'expired')`,
    ),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Examinations, Materials, Important Questions & PYQs
// ─────────────────────────────────────────────────────────────────────────────

export const examinationTypes = pgTable(
  'examination_types',
  {
    id: serial('id').primaryKey(),
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(), // 'PUT (Pre-University Test)' | 'External Semester Examination (AKTU)'
    code: text('code').notNull(), // 'PUT' | 'EXTERNAL'
    description: text('description').default(''),
    sortOrder: integer('sort_order').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('exam_types_univ_code_idx').on(table.universityId, table.code),
    check('exam_types_code_check', sql`${table.code} IN ('PUT', 'EXTERNAL')`),
  ],
);

export const examinationCoverage = pgTable(
  'examination_coverage',
  {
    id: serial('id').primaryKey(),
    examinationTypeId: integer('examination_type_id')
      .references(() => examinationTypes.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    unitIds: jsonb('unit_ids').$type<number[]>().default([]),
    topicIds: jsonb('topic_ids').$type<number[]>().default([]),
    examDate: text('exam_date'), // nullable: only set when officially published
    examTime: text('exam_time'),
    maxMarks: integer('max_marks'),
    durationMinutes: integer('duration_minutes'),
    notes: text('notes').default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('exam_coverage_type_subject_idx').on(table.examinationTypeId, table.subjectId),
  ],
);

export const documentFolders = pgTable(
  'document_folders',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    parentId: integer('parent_id'),
    description: text('description').default(''),
    category: text('category').notNull().default('general'),
    universityId: integer('university_id').references(() => universities.id, {
      onDelete: 'set null',
    }),
    courseId: integer('course_id').references(() => courses.id, { onDelete: 'set null' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    semesterId: integer('semester_id').references(() => semesters.id, { onDelete: 'set null' }),
    createdById: integer('created_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    updatedById: integer('updated_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('document_folders_parent_idx').on(table.parentId),
    index('document_folders_category_idx').on(table.category),
    foreignKey({
      columns: [table.parentId],
      foreignColumns: [table.id],
      name: 'document_folders_parent_id_fk',
    }).onDelete('cascade'),
  ],
);

export const studyMaterials = pgTable(
  'study_materials',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description').default(''),
    materialType: text('material_type').notNull(), // 'class_notes' | 'unit_notes' | 'topic_notes' | 'pdf' | 'syllabus' | 'practical_file' | 'viva' | 'revision' | 'model_paper'
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    academicYearId: integer('academic_year_id').references(() => academicYears.id, {
      onDelete: 'set null',
    }),
    semesterId: integer('semester_id').references(() => semesters.id, { onDelete: 'cascade' }),
    subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'cascade' }),
    firstYearGroup: text('first_year_group').notNull().default('common'), // 'common' | 'group_a' | 'group_b' (applies only to 1st-year materials)
    unitId: integer('unit_id').references(() => units.id, { onDelete: 'set null' }),
    topicId: integer('topic_id').references(() => topics.id, { onDelete: 'set null' }),
    examinationTypeId: integer('examination_type_id').references(() => examinationTypes.id, {
      onDelete: 'set null',
    }),
    fileUrl: text('file_url').default(''),
    fileName: text('file_name').default(''),
    fileSizeBytes: integer('file_size_bytes').default(0),
    mimeType: text('mime_type').default('application/pdf'),
    thumbnailUrl: text('thumbnail_url').default(''),
    contentBody: text('content_body').default(''), // optional structured markdown/text notes
    category: text('category').notNull().default('academic'),
    folderId: integer('folder_id').references(() => documentFolders.id, { onDelete: 'set null' }),
    publicationStatus: text('publication_status').notNull().default('draft'), // 'draft' | 'pending_approval' | 'pending_review' | 'approved' | 'published' | 'rejected' | 'archived'
    reviewNotes: text('review_notes').default(''),
    reviewedById: integer('reviewed_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at'),
    approvedById: integer('approved_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at'),
    downloadCount: integer('download_count').notNull().default(0),
    uploadedById: integer('uploaded_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    updatedById: integer('updated_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('study_materials_subject_idx').on(table.subjectId),
    index('study_materials_status_idx').on(table.publicationStatus),
    index('study_materials_folder_idx').on(table.folderId),
    index('study_materials_hierarchy_status_idx').on(
      table.universityId,
      table.courseId,
      table.semesterId,
      table.publicationStatus,
    ),
    check(
      'study_materials_status_check',
      sql`${table.publicationStatus} IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived')`,
    ),
    check(
      'study_materials_first_year_group_check',
      sql`${table.firstYearGroup} IN ('common', 'group_a', 'group_b')`,
    ),
  ],
);

export const importantQuestions = pgTable(
  'important_questions',
  {
    id: serial('id').primaryKey(),
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    semesterId: integer('semester_id')
      .references(() => semesters.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    firstYearGroup: text('first_year_group').notNull().default('common'), // 'common' | 'group_a' | 'group_b' (applies only to 1st-year questions)
    unitId: integer('unit_id').references(() => units.id, { onDelete: 'set null' }),
    examinationTypeId: integer('examination_type_id').references(() => examinationTypes.id, {
      onDelete: 'set null',
    }),
    questionText: text('question_text').notNull(),
    marks: integer('marks').notNull().default(2),
    difficulty: text('difficulty').notNull().default('medium'), // 'easy' | 'medium' | 'hard'
    askedInYears: text('asked_in_years').default(''),
    publicationStatus: text('publication_status').notNull().default('draft'),
    createdById: integer('created_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('important_questions_subject_idx').on(table.subjectId),
    check('important_questions_marks_2_7_check', sql`${table.marks} IN (2, 7)`),
    check(
      'important_questions_difficulty_check',
      sql`${table.difficulty} IN ('easy', 'medium', 'hard')`,
    ),
    check(
      'important_questions_status_check',
      sql`${table.publicationStatus} IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived')`,
    ),
    check(
      'important_questions_first_year_group_check',
      sql`${table.firstYearGroup} IN ('common', 'group_a', 'group_b')`,
    ),
  ],
);

export const questionAnswers = pgTable('question_answers', {
  id: serial('id').primaryKey(),
  questionId: integer('question_id')
    .references(() => importantQuestions.id, { onDelete: 'cascade' })
    .notNull(),
  answerText: text('answer_text').notNull(),
  explanation: text('explanation').default(''),
  verifiedById: integer('verified_by_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const previousYearPapers = pgTable(
  'previous_year_papers',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    universityId: integer('university_id')
      .references(() => universities.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    semesterId: integer('semester_id')
      .references(() => semesters.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    firstYearGroup: text('first_year_group').notNull().default('common'), // 'common' | 'group_a' | 'group_b' (applies only to 1st-year PYQs)
    examinationTypeId: integer('examination_type_id').references(() => examinationTypes.id, {
      onDelete: 'set null',
    }),
    examYear: integer('exam_year').notNull(),
    academicSession: text('academic_session').notNull(),
    fileUrl: text('file_url').default(''),
    fileName: text('file_name').default(''),
    fileSizeBytes: integer('file_size_bytes').default(0),
    publicationStatus: text('publication_status').notNull().default('draft'),
    downloadCount: integer('download_count').notNull().default(0),
    uploadedById: integer('uploaded_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('pyqs_subject_idx').on(table.subjectId),
    check('pyqs_exam_year_check', sql`${table.examYear} >= 1990 AND ${table.examYear} <= 2100`),
    check(
      'pyqs_status_check',
      sql`${table.publicationStatus} IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived')`,
    ),
    check(
      'pyqs_first_year_group_check',
      sql`${table.firstYearGroup} IN ('common', 'group_a', 'group_b')`,
    ),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Student Engagement, Notifications, Reports & Audit Logs
// ─────────────────────────────────────────────────────────────────────────────

export const announcements = pgTable(
  'announcements',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category').notNull().default('important_announcement'), // 'admission_alert' | 'important_announcement' | 'college_update' | 'event_activity' | 'urgent_alert' | legacy categories
    priority: text('priority').notNull().default('normal'), // 'normal' | 'important' | 'urgent'
    sendToAllUsers: boolean('send_to_all_users').notNull().default(false),
    universityId: integer('university_id').references(() => universities.id, {
      onDelete: 'cascade',
    }),
    collegeId: integer('college_id').references(() => colleges.id, { onDelete: 'set null' }),
    courseId: integer('course_id').references(() => courses.id, { onDelete: 'set null' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    academicYearId: integer('academic_year_id').references(() => academicYears.id, {
      onDelete: 'set null',
    }),
    semesterId: integer('semester_id').references(() => semesters.id, { onDelete: 'set null' }),
    isPinned: boolean('is_pinned').notNull().default(false),
    publicationStatus: text('publication_status').notNull().default('published'), // 'draft' | 'pending_approval' | 'approved' | 'published' | 'rejected' | 'archived'
    senderRole: text('sender_role'),
    reviewNotes: text('review_notes').default(''),
    reviewedById: integer('reviewed_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at'),
    approvedById: integer('approved_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at'),
    createdById: integer('created_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    notificationSentAt: timestamp('notification_sent_at'),
    publishedAt: timestamp('published_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('announcements_status_created_idx').on(table.publicationStatus, table.createdAt),
    check('announcements_priority_check', sql`${table.priority} IN ('normal', 'important', 'urgent')`),
    check(
      'announcements_status_check',
      sql`${table.publicationStatus} IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived')`,
    ),
  ],
);

export const savedMaterials = pgTable(
  'saved_materials',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    materialId: integer('material_id')
      .references(() => studyMaterials.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('saved_materials_unique_idx').on(table.profileId, table.materialId)],
);

export const bookmarkedQuestions = pgTable(
  'bookmarked_questions',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => importantQuestions.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('bookmarked_questions_unique_idx').on(table.profileId, table.questionId),
  ],
);

export const recentlyViewed = pgTable(
  'recently_viewed',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    itemType: text('item_type').notNull(), // 'material' | 'pyq' | 'question'
    materialId: integer('material_id').references(() => studyMaterials.id, {
      onDelete: 'cascade',
    }),
    pyqId: integer('pyq_id').references(() => previousYearPapers.id, {
      onDelete: 'cascade',
    }),
    viewedAt: timestamp('viewed_at').defaultNow().notNull(),
  },
  (table) => [index('recently_viewed_profile_idx').on(table.profileId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    announcementId: integer('announcement_id').references(() => announcements.id, {
      onDelete: 'cascade',
    }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull().default('important_announcement'),
    priority: text('priority').notNull().default('normal'),
    senderRole: text('sender_role'),
    linkUrl: text('link_url').default(''),
    dedupeKey: text('dedupe_key'),
    soundPlayed: boolean('sound_played').notNull().default(false),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_profile_idx').on(table.profileId),
    uniqueIndex('notifications_profile_dedupe_idx').on(table.profileId, table.dedupeKey),
  ],
);

export const pushVapidKeys = pgTable('push_vapid_keys', {
  id: serial('id').primaryKey(),
  keyName: text('key_name').notNull().unique().default('default'),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  subject: text('subject').notNull().default('mailto:support@campuslife.app'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pushTokens = pgTable(
  'push_tokens',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    token: text('token').notNull().unique(),
    tokenType: text('token_type').notNull().default('webpush'), // 'webpush' | 'fcm'
    subscriptionJson: text('subscription_json').default(''),
    platform: text('platform').notNull().default('web'), // 'web' | 'android' | 'desktop' | 'ios'
    deviceLabel: text('device_label').default(''),
    userAgent: text('user_agent').default(''),
    isActive: boolean('is_active').notNull().default(true),
    permissionStatus: text('permission_status').notNull().default('granted'),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    lastSuccessAt: timestamp('last_success_at'),
    failureCount: integer('failure_count').notNull().default(0),
    lastError: text('last_error').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('push_tokens_profile_idx').on(table.profileId),
    index('push_tokens_active_idx').on(table.isActive),
  ],
);

export const notificationBroadcasts = pgTable(
  'notification_broadcasts',
  {
    id: serial('id').primaryKey(),
    announcementId: integer('announcement_id').references(() => announcements.id, {
      onDelete: 'cascade',
    }),
    triggeredById: integer('triggered_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category').notNull().default('important_announcement'),
    priority: text('priority').notNull().default('normal'),
    audienceScope: text('audience_scope').notNull().default('all_users'), // 'all_users' | 'students_all' | 'targeted'
    dedupeKey: text('dedupe_key').notNull().unique(),
    totalEligibleUsers: integer('total_eligible_users').notNull().default(0),
    inAppCreatedCount: integer('in_app_created_count').notNull().default(0),
    totalTokensTargeted: integer('total_tokens_targeted').notNull().default(0),
    fcmSentCount: integer('fcm_sent_count').notNull().default(0),
    fcmFailedCount: integer('fcm_failed_count').notNull().default(0),
    fcmPrunedCount: integer('fcm_pruned_count').notNull().default(0),
    fcmStatus: text('fcm_status').notNull().default('pending'), // 'sent' | 'partial' | 'skipped_no_tokens' | 'unconfigured' | 'failed'
    errorSummary: text('error_summary').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('notification_broadcasts_announcement_idx').on(table.announcementId)],
);

export const contentReports = pgTable(
  'content_reports',
  {
    id: serial('id').primaryKey(),
    reporterId: integer('reporter_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    itemType: text('item_type').notNull(), // 'material' | 'question' | 'pyq'
    itemId: integer('item_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details').default(''),
    status: text('status').notNull().default('open'), // 'open' | 'reviewing' | 'resolved' | 'dismissed'
    resolvedById: integer('resolved_by_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('content_reports_status_idx').on(table.status),
    check(
      'content_reports_status_check',
      sql`${table.status} IN ('open', 'reviewing', 'resolved', 'dismissed')`,
    ),
    check(
      'content_reports_item_type_check',
      sql`${table.itemType} IN ('material', 'question', 'pyq')`,
    ),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id').references(() => profiles.id, { onDelete: 'set null' }),
    actorRole: text('actor_role'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: integer('entity_id'),
    result: text('result').notNull().default('success'), // 'success' | 'denied' | 'failed'
    details: jsonb('details').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorId),
    index('audit_logs_created_at_idx').on(table.createdAt),
    check('audit_logs_result_check', sql`${table.result} IN ('success', 'denied', 'failed')`),
  ],
);

export const appSettings = pgTable(
  'app_settings',
  {
    id: serial('id').primaryKey(),
    settingKey: text('setting_key').notNull().unique(),
    settingValue: jsonb('setting_value').$type<Record<string, unknown>>().notNull().default({}),
    category: text('category').notNull().default('general'),
    updatedById: integer('updated_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('app_settings_category_idx').on(table.category)],
);

export const appReleases = pgTable(
  'app_releases',
  {
    id: serial('id').primaryKey(),
    version: text('version').notNull().unique(),
    buildId: text('build_id').notNull(),
    status: text('status').notNull().default('deployed'), // 'deployed' | 'failed' | 'rolled_back'
    releaseNotes: text('release_notes').notNull().default(''),
    changes: jsonb('changes').$type<string[]>().notNull().default([]),
    deployedById: integer('deployed_by_id').references(() => profiles.id, { onDelete: 'set null' }),
    deployedAt: timestamp('deployed_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('app_releases_deployed_at_idx').on(table.deployedAt),
    check('app_releases_status_check', sql`${table.status} IN ('deployed', 'failed', 'rolled_back')`),
  ],
);

export const teamMembers = pgTable(
  'team_members',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    role: text('role').notNull(),
    contribution: text('contribution').notNull(),
    memberGroup: text('member_group').notNull().default('team'), // 'founder' | 'team' | 'contributor'
    avatarUrl: text('avatar_url').notNull().default(''),
    socialUrl: text('social_url').notNull().default(''),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('team_members_group_order_idx').on(table.memberGroup, table.displayOrder),
    check(
      'team_members_group_check',
      sql`${table.memberGroup} IN ('founder', 'team', 'contributor')`,
    ),
  ],
);

export const storedAvatars = pgTable('stored_avatars', {
  filename: text('filename').primaryKey(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storedFiles = pgTable('stored_files', {
  filename: text('filename').primaryKey(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const revokedSessions = pgTable(
  'revoked_sessions',
  {
    jti: text('jti').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('revoked_sessions_expires_at_idx').on(table.expiresAt)],
);

