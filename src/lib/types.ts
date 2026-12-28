import { CANONICAL_ROLE_OPTIONS, type AccountStatus, type AdminPermissions } from './rbac.ts';

export type { AccountStatus, AdminPermissions };

export type UserRole =
  | 'super_admin'
  | 'vice_admin'
  | 'assistant_admin'
  | 'university_admin'
  | 'content_manager'
  | 'faculty'
  | 'student';

export type PublicationStatus =
  | 'draft'
  | 'pending_approval'
  | 'pending_review'
  | 'approved'
  | 'published'
  | 'rejected'
  | 'archived';

export type MaterialType =
  | 'class_notes'
  | 'unit_notes'
  | 'topic_notes'
  | 'pdf'
  | 'syllabus'
  | 'practical_file'
  | 'viva'
  | 'revision'
  | 'model_paper';

export interface NotificationPrefs {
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
}

export type StudentGender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export const GENDER_OPTIONS: { value: StudentGender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export type FirstYearGroup = 'common' | 'group_a' | 'group_b';
export type StudentFirstYearGroup = 'group_a' | 'group_b';

export const FIRST_YEAR_GROUP_LABELS: Record<StudentFirstYearGroup, string> = {
  group_a: 'Group A',
  group_b: 'Group B',
};

export const FIRST_YEAR_STUDENT_GROUP_OPTIONS: {
  value: StudentFirstYearGroup;
  label: string;
  description: string;
}[] = [
  {
    value: 'group_a',
    label: 'Group A',
    description: 'Shows Group A subjects, syllabus, notes, PYQs, and questions.',
  },
  {
    value: 'group_b',
    label: 'Group B',
    description: 'Shows Group B subjects, syllabus, notes, PYQs, and questions.',
  },
];

export const FIRST_YEAR_RESOURCE_GROUP_OPTIONS: {
  value: StudentFirstYearGroup;
  label: string;
}[] = [
  { value: 'group_a', label: 'Group A' },
  { value: 'group_b', label: 'Group B' },
];

export function isFirstYearLabel(label?: string | null): boolean {
  if (!label) return false;
  const normalized = label.trim().toLowerCase();
  return (
    normalized === '1st year' ||
    normalized === 'first year' ||
    normalized === 'year 1' ||
    normalized.startsWith('1st ')
  );
}

export function isFirstYearContext(input: {
  yearNumber?: number | null;
  yearLabel?: string | null;
  semesterNumber?: number | null;
}): boolean {
  if (typeof input.yearNumber === 'number') return input.yearNumber === 1;
  if (typeof input.semesterNumber === 'number') {
    return input.semesterNumber === 1 || input.semesterNumber === 2;
  }
  return isFirstYearLabel(input.yearLabel);
}

export function getFirstYearGroupLabel(group?: string | null): string {
  if (group === 'group_a') return 'Group A';
  if (group === 'group_b') return 'Group B';
  return '';
}

export function formatSemesterOptionLabel(semester: {
  label: string;
  assignedGroup?: string | null;
}): string {
  const baseLabel = (semester.label ?? '').trim();
  const groupLabel = getFirstYearGroupLabel(semester.assignedGroup);
  if (!groupLabel) return baseLabel;
  if (baseLabel.toLowerCase().includes(groupLabel.toLowerCase())) {
    return baseLabel;
  }
  return `${baseLabel} (${groupLabel})`;
}

export interface UserProfile {
  id: number;
  authProvider: string;
  email: string;
  username: string | null;
  fullName: string;
  avatarUrl: string | null;
  gender?: StudentGender | string | null;
  role: UserRole;
  adminLevel?: 0 | 1 | 2 | 3;
  isMainAdmin?: boolean;
  isFounder?: boolean;
  accountStatus?: AccountStatus;
  permissions?: AdminPermissions;
  appointedAt?: string | null;
  lastActiveAt?: string | null;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  universityId: number | null;
  collegeId: number | null;
  courseId: number | null;
  branchId: number | null;
  academicYearId: number | null;
  semesterId: number | null;
  firstYearGroup?: StudentFirstYearGroup | null;
  semesterAssignedGroup?: StudentFirstYearGroup | null;
  academicSession: string | null;
  notificationPrefs: NotificationPrefs;
  universityName?: string | null;
  collegeName?: string | null;
  courseName?: string | null;
  courseShortName?: string | null;
  branchName?: string | null;
  branchShortName?: string | null;
  yearLabel?: string | null;
  yearNumber?: number | null;
  semesterLabel?: string | null;
  hasPassword?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface University {
  id: number;
  name: string;
  shortName: string;
  code: string;
  city: string | null;
  state: string | null;
  isActive: boolean;
}

export interface College {
  id: number;
  universityId: number;
  name: string;
  shortName: string | null;
  code: string;
  city: string | null;
  isActive: boolean;
}

export interface Course {
  id: number;
  universityId: number;
  name: string;
  shortName: string;
  code: string;
  durationYears: number;
  totalSemesters: number;
  hasBranches: boolean;
  description: string | null;
  isActive: boolean;
}

export interface Branch {
  id: number;
  courseId: number;
  name: string;
  shortName: string;
  code: string;
  description: string | null;
  isActive: boolean;
}

export interface AcademicYear {
  id: number;
  courseId: number;
  yearNumber: number;
  label: string;
}

export interface Semester {
  id: number;
  courseId: number;
  academicYearId: number;
  semesterNumber: number;
  label: string;
  assignedGroup?: StudentFirstYearGroup | null;
}

export interface ExaminationType {
  id: number;
  universityId: number;
  name: string;
  code: string;
  description: string | null;
  sortOrder: number;
}

export interface SyllabusVersion {
  id: number;
  universityId: number;
  courseId: number;
  label: string;
  academicSession: string;
  isCurrent: boolean;
}

export interface AcademicTree {
  universities: University[];
  colleges: College[];
  courses: Course[];
  branches: Branch[];
  academicYears: AcademicYear[];
  semesters: Semester[];
  examinationTypes: ExaminationType[];
  syllabusVersions: SyllabusVersion[];
}

export interface SubjectUnit {
  id: number;
  subjectId: number;
  unitNumber: number;
  title: string;
  description: string | null;
  topics: { id: number; unitId: number; title: string; description: string | null; orderIndex: number }[];
}

export type SubjectCategory = 'branch' | 'common' | 'elective';

export const SUBJECT_CATEGORY_LABELS: Record<SubjectCategory, string> = {
  branch: 'Branch Subject',
  common: 'Common Subject',
  elective: 'Elective Subject',
};

export function resolveSubjectCategory(item: {
  subjectCategory?: string | null;
  isSharedFirstYear?: boolean | null;
}): SubjectCategory {
  if (item.subjectCategory === 'common' || item.subjectCategory === 'elective' || item.subjectCategory === 'branch') {
    return item.subjectCategory;
  }
  return item.isSharedFirstYear ? 'common' : 'branch';
}

export interface SubjectItem {
  id: number;
  universityId: number;
  courseId: number;
  semesterId: number;
  syllabusVersionId: number | null;
  name: string;
  code: string;
  credits: number;
  subjectCategory?: SubjectCategory;
  electiveAllBranches?: boolean;
  isSharedFirstYear: boolean;
  firstYearGroup?: FirstYearGroup | null;
  description: string | null;
  branchIds?: number[];
  semesterLabel?: string;
  yearLabel?: string;
  yearNumber?: number | null;
  courseShortName?: string;
  materialCount?: number;
  questionCount?: number;
  pyqCount?: number;
  units?: SubjectUnit[];
}

export interface StudyMaterialItem {
  id: number;
  title: string;
  description: string | null;
  materialType: MaterialType;
  universityId: number;
  courseId: number;
  branchId: number | null;
  academicYearId?: number | null;
  semesterId: number | null;
  subjectId: number | null;
  firstYearGroup?: FirstYearGroup | null;
  unitId: number | null;
  topicId: number | null;
  examinationTypeId: number | null;
  fileUrl: string | null;
  fileName: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  thumbnailUrl: string | null;
  contentBody: string | null;
  category?: string | null;
  publicationStatus: PublicationStatus;
  reviewNotes?: string | null;
  reviewedById?: number | null;
  reviewedAt?: string | null;
  approvedById?: number | null;
  approvedAt?: string | null;
  uploadedById?: number | null;
  uploadedByName?: string | null;
  uploadedByEmail?: string | null;
  uploadedByRole?: string | null;
  reviewedByName?: string | null;
  downloadCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt?: string | null;
  subjectName?: string | null;
  subjectCode?: string | null;
  subjectCategory?: SubjectCategory | null;
  isSharedFirstYear?: boolean | null;
  unitNumber?: number | null;
  unitTitle?: string | null;
  examTypeName?: string | null;
  semesterLabel?: string | null;
  yearLabel?: string | null;
  yearNumber?: number | null;
  courseShortName?: string | null;
  branchShortName?: string | null;
  universityShortName?: string | null;
  isSaved?: boolean;
}

export interface ImportantQuestionItem {
  id: number;
  universityId: number;
  courseId: number;
  branchId: number | null;
  semesterId: number;
  subjectId: number;
  firstYearGroup?: FirstYearGroup | null;
  unitId: number | null;
  examinationTypeId: number | null;
  questionText: string;
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  askedInYears: string | null;
  publicationStatus: PublicationStatus;
  createdAt: string;
  subjectName?: string | null;
  subjectCode?: string | null;
  unitNumber?: number | null;
  unitTitle?: string | null;
  examTypeName?: string | null;
  semesterLabel?: string | null;
  yearNumber?: number | null;
  answerText?: string | null;
  explanation?: string | null;
  isBookmarked?: boolean;
}

export interface PyqItem {
  id: number;
  title: string;
  universityId: number;
  courseId: number;
  branchId: number | null;
  semesterId: number;
  subjectId: number;
  firstYearGroup?: FirstYearGroup | null;
  examinationTypeId: number | null;
  examYear: number;
  academicSession: string;
  fileUrl: string | null;
  fileName: string | null;
  fileSizeBytes: number | null;
  publicationStatus: PublicationStatus;
  downloadCount: number;
  createdAt: string;
  subjectName?: string | null;
  subjectCode?: string | null;
  examTypeName?: string | null;
  examTypeCode?: string | null;
  semesterLabel?: string | null;
  yearNumber?: number | null;
  uploadedById?: number | null;
}

export interface NotificationBroadcastItem {
  id: number;
  announcementId: number | null;
  title: string;
  body: string;
  category: string;
  priority: string;
  audienceScope: string;
  totalEligibleUsers: number;
  inAppCreatedCount: number;
  totalTokensTargeted: number;
  fcmSentCount: number;
  fcmFailedCount: number;
  fcmPrunedCount: number;
  fcmStatus: 'sent' | 'partial' | 'skipped_no_tokens' | 'unconfigured' | 'failed' | 'pending';
  errorSummary: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface NotificationDeliveryStats {
  totalRegisteredUsers: number;
  usersWithPushDevices: number;
  activeDeviceTokens: number;
  expiredOrInactiveTokens: number;
  totalBroadcasts: number;
  totalInAppCreated: number;
  totalFcmSent: number;
  totalFcmFailed: number;
  totalFcmPruned: number;
  vapidKeyConfigured: boolean;
  projectId: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  body: string;
  category: string;
  priority?: string;
  sendToAllUsers?: boolean;
  universityId: number | null;
  collegeId: number | null;
  courseId: number | null;
  branchId: number | null;
  academicYearId?: number | null;
  semesterId: number | null;
  isPinned: boolean;
  publicationStatus: string;
  senderRole?: string | null;
  reviewNotes?: string | null;
  reviewedById?: number | null;
  reviewedAt?: string | null;
  approvedById?: number | null;
  approvedAt?: string | null;
  createdById?: number | null;
  createdByName?: string | null;
  createdByRole?: string | null;
  notificationSentAt?: string | null;
  publishedAt: string | null;
  createdAt: string;
  latestBroadcast?: NotificationBroadcastItem | null;
}

export interface NotificationItem {
  id: number;
  profileId: number;
  announcementId?: number | null;
  title: string;
  message: string;
  category: string;
  priority?: string;
  senderRole?: string | null;
  linkUrl: string | null;
  dedupeKey?: string | null;
  soundPlayed?: boolean;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface ManagedAdminRow {
  id: number;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  role: UserRole;
  isFounder?: boolean;
  adminLevel: 1 | 2 | 3;
  accountStatus: AccountStatus;
  permissions: AdminPermissions;
  appointedById: number | null;
  appointedByName: string | null;
  appointedAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  uploadCount: number;
  pendingCount: number;
  approvalCount: number;
}

export interface AdminInvitationItem {
  id: number;
  email: string;
  targetRole: 'vice_admin' | 'assistant_admin';
  permissions: AdminPermissions;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedById: number | null;
  invitedByName: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface AdminManagementOverview {
  totalAdmins: number;
  totalViceAdmins: number;
  totalAssistantAdmins: number;
  activeAssistantAdmins?: number;
  assignedModules?: number;
  totalAssignedResponsibilities?: number;
  pendingApprovals: number;
  publishedNotices: number;
  pendingInvitations: number;
  recentActivities: {
    id: number;
    actorId: number | null;
    actorName: string | null;
    actorEmail: string | null;
    actorRole: string | null;
    action: string;
    entityType: string;
    entityId: number | null;
    result: string;
    details: Record<string, unknown>;
    createdAt: string;
  }[];
}

export interface ExamCoverageItem {
  id: number;
  examinationTypeId: number;
  subjectId: number;
  subjectName: string;
  subjectCode: string;
  examTypeName: string;
  examTypeCode: string;
  unitIds: number[];
  topicIds: number[];
  examDate: string | null;
  examTime: string | null;
  maxMarks: number | null;
  durationMinutes: number | null;
  notes: string | null;
}

export const MATERIAL_TYPE_LABELS: Record<string, string> = {
  class_notes: 'Class Notes',
  unit_notes: 'Unit-wise Notes',
  topic_notes: 'Topic-wise Notes',
  pdf: 'PDFs',
  syllabus: 'Syllabus',
  practical_file: 'Practical File',
  viva: 'Viva Questions',
  revision: 'Revision Notes',
  model_paper: 'Model Paper',
};

export const APPROVED_EXAM_TYPES = [
  {
    code: 'PUT',
    name: 'PUT (Pre-University Test)',
    shortLabel: 'PUT',
    subtitle: 'Pre-University Test',
    description: 'Pre-University Test covering the full semester syllabus.',
    sortOrder: 1,
  },
  {
    code: 'EXTERNAL',
    name: 'External Semester Examination (AKTU)',
    shortLabel: 'External Semester Examination (AKTU)',
    subtitle: 'External Semester Exam (AKTU)',
    description: 'Final AKTU external university theory semester examination.',
    sortOrder: 2,
  },
] as const;

export type ApprovedExamTypeCode = (typeof APPROVED_EXAM_TYPES)[number]['code'];

export const APPROVED_EXAM_TYPE_CODES: readonly ApprovedExamTypeCode[] = ['PUT', 'EXTERNAL'];

/** Active exam types shown in student and admin interfaces. External records remain preserved in DB. */
export const ACTIVE_EXAM_TYPE_CODES: readonly ApprovedExamTypeCode[] = ['PUT'];

export const APPROVED_QUESTION_MARKS = [2, 7] as const;

export type ApprovedQuestionMarks = (typeof APPROVED_QUESTION_MARKS)[number];

export const INVALID_QUESTION_MARKS_ERROR =
  'Only 2-mark and 7-mark questions are permitted.';

export function isApprovedQuestionMarks(value: unknown): value is ApprovedQuestionMarks {
  return value === 2 || value === 7;
}

export function isApprovedExamTypeCode(code?: string | null): code is ApprovedExamTypeCode {
  if (!code) return false;
  const upper = code.toUpperCase();
  return upper === 'PUT' || upper === 'EXTERNAL';
}

export function isActiveExamTypeCode(code?: string | null): code is 'PUT' {
  if (!code) return false;
  return code.toUpperCase() === 'PUT';
}

export function filterApprovedExamTypes<T extends { code: string; sortOrder?: number }>(
  examTypes: T[],
): T[] {
  return [...examTypes]
    .filter((et) => isApprovedExamTypeCode(et.code))
    .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
}

export function filterActiveExamTypes<T extends { code: string; sortOrder?: number }>(
  examTypes: T[],
): T[] {
  return [...examTypes]
    .filter((et) => isActiveExamTypeCode(et.code))
    .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
}

export const STUDENT_MATERIAL_TABS: {
  key: 'all' | 'unit_notes' | 'pdf' | 'revision' | 'pyqs';
  label: string;
}[] = [
  { key: 'all', label: 'All Materials' },
  { key: 'unit_notes', label: 'Unit-wise Notes' },
  { key: 'pdf', label: 'PDFs' },
  { key: 'revision', label: 'Revision Notes' },
  { key: 'pyqs', label: 'PYQs' },
];

export const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  CANONICAL_ROLE_OPTIONS.map((opt) => [opt.value, opt.label]),
);

export function isAdminRole(role?: string | null): boolean {
  return (
    role === 'super_admin' ||
    role === 'vice_admin' ||
    role === 'assistant_admin' ||
    role === 'university_admin' ||
    role === 'content_manager' ||
    role === 'faculty'
  );
}

export function getProfileScopeKey(profile?: UserProfile | null): string {
  if (!profile) return 'guest';
  return [
    profile.universityId ?? 0,
    profile.collegeId ?? 0,
    profile.courseId ?? 0,
    profile.branchId ?? 0,
    profile.academicYearId ?? 0,
    profile.semesterId ?? 0,
    profile.firstYearGroup ?? 'none',
  ].join(':');
}

export function hasCompleteAcademicProfile(
  profile?: UserProfile | null,
  academicTree?: AcademicTree | null,
): boolean {
  if (!profile) return false;
  if (!profile.universityId || !profile.courseId || !profile.semesterId || !profile.academicYearId) {
    return false;
  }
  const course = academicTree?.courses?.find((c) => c.id === profile.courseId);
  if (course?.hasBranches && !profile.branchId) {
    return false;
  }
  return true;
}

export function formatAcademicProfileLine(profile?: UserProfile | null): string {
  if (!profile) return '';
  const isFirstYear =
    profile.yearNumber === 1 || isFirstYearLabel(profile.yearLabel);
  const resolvedGroup =
    profile.semesterAssignedGroup ?? (isFirstYear ? profile.firstYearGroup : null);
  const formattedSemester = profile.semesterLabel
    ? formatSemesterOptionLabel({
        label: profile.semesterLabel,
        assignedGroup: resolvedGroup,
      })
    : null;
  return [
    profile.universityName,
    profile.courseShortName,
    profile.branchShortName,
    profile.yearLabel,
    formattedSemester,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function getYearSemesterRangeLabel(yearNumber?: number | null): string {
  if (!yearNumber || yearNumber < 1) return '';
  const semA = yearNumber * 2 - 1;
  const semB = yearNumber * 2;
  return `Semester ${semA} & Semester ${semB}`;
}

/**
 * Returns the actual syllabus title for a unit, or null if the title is empty
 * or merely repeats the unit identifier (e.g. "Unit 1", "Unit-01", "1").
 * Also strips a redundant leading "Unit X — " / "Unit X: " prefix if present.
 */
export function getCleanUnitTitle(
  unitNumber?: number | null,
  rawTitle?: string | null,
): string | null {
  const trimmed = (rawTitle ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;

  // Reject pure placeholder titles like "Unit 1", "Unit-01", "Unit: 2", "1"
  const placeholderMatch = trimmed.match(/^(?:unit\s*[-–—:#]?\s*0*(\d+)|0*(\d+))$/i);
  if (placeholderMatch) {
    const matchedNum = Number(placeholderMatch[1] || placeholderMatch[2]);
    if (!unitNumber || matchedNum === unitNumber) {
      return null;
    }
  }

  // Strip redundant leading "Unit X — " / "Unit X: " / "Unit X - " prefix if present
  const prefixMatch = trimmed.match(/^unit\s*[-–—:#]?\s*0*(\d+)\s*(?:[-–—:]|\s+[-–—:]\s*)\s*(.+)$/i);
  if (prefixMatch) {
    const prefixedNum = Number(prefixMatch[1]);
    const remainder = (prefixMatch[2] ?? '').trim();
    if (!unitNumber || prefixedNum === unitNumber) {
      return getCleanUnitTitle(unitNumber, remainder);
    }
  }

  return trimmed;
}

/**
 * Formats a syllabus unit consistently across dropdowns, headings, and cards:
 * - "Unit 1 — Actual Title" when an actual syllabus title is available
 * - "Unit 1" when the title is missing or duplicates the unit number
 * Never outputs "Unit 1 — Unit 1" or invents unit titles.
 */
export function formatUnitLabel(
  unitNumber?: number | null,
  rawTitle?: string | null,
  separator = ' — ',
): string {
  const cleanTitle = getCleanUnitTitle(unitNumber, rawTitle);
  if (unitNumber && cleanTitle) return `Unit ${unitNumber}${separator}${cleanTitle}`;
  if (unitNumber) return `Unit ${unitNumber}`;
  if (cleanTitle) return cleanTitle;
  return '';
}

export type TeamMemberGroup = 'founder' | 'team' | 'contributor';

export interface TeamMemberItem {
  id: number;
  name: string;
  role: string;
  contribution: string;
  memberGroup: TeamMemberGroup;
  avatarUrl: string;
  socialUrl: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminHierarchyMember {
  id: number;
  name: string;
  avatarUrl: string | null;
  role: string;
  roleLabel: string;
  isFounder: boolean;
  title: string;
  responsibilities?: string[];
}

export const TEAM_GROUP_LABELS: Record<TeamMemberGroup, string> = {
  founder: 'Founder & Lead Developer of Campus Life',
  team: 'Project Team & Helpers',
  contributor: 'Contributors',
};

export const TEAM_CONTRIBUTION_SUGGESTIONS = [
  'Development Support',
  'UI/UX Design',
  'Academic Content Management',
  'Testing & Quality Assurance',
  'Documentation',
  'Student Community Support',
  'Ideas & Feedback',
] as const;
