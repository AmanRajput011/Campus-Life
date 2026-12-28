export type CanonicalAdminRole = 'super_admin' | 'vice_admin' | 'assistant_admin' | 'student';

/**
 * Permanent Founder identity — independent of displayed role.
 */
export const FOUNDER_EMAIL = 'pvtaman002@gmail.com';
export const FOUNDER_TITLE = 'Founder & Lead Developer of Campus Life';
export const FOUNDER_BADGE_LABEL = 'Founder';
export const FOUNDER_PROTECTED_TITLE = 'Founder Account Protected';
export const FOUNDER_PROTECTED_MESSAGE =
  'This account belongs to the Founder of Campus Life. Its role and ownership cannot be changed.';

export function isFounderAccount(
  account?: { id?: number | null; email?: string | null; isFounder?: boolean | null } | null,
): boolean {
  if (!account) return false;
  if (account.isFounder === true) return true;
  const email = String(account.email ?? '').trim().toLowerCase();
  if (email && email === FOUNDER_EMAIL) return true;
  return false;
}

export const CANONICAL_ROLE_OPTIONS: ReadonlyArray<{
  value: CanonicalAdminRole;
  label: string;
  level: 0 | 1 | 2 | 3;
}> = [
  { value: 'super_admin', label: 'Main Admin', level: 1 },
  { value: 'vice_admin', label: 'Vice Admin', level: 2 },
  { value: 'assistant_admin', label: 'Assistant Admin', level: 3 },
  { value: 'student', label: 'Student', level: 0 },
];

export const DELEGATED_ADMIN_ROLE_OPTIONS: ReadonlyArray<{
  value: 'vice_admin' | 'assistant_admin';
  label: string;
  level: 2 | 3;
}> = [
  { value: 'vice_admin', label: 'Vice Admin', level: 2 },
  { value: 'assistant_admin', label: 'Assistant Admin', level: 3 },
];

export type StoredUserRole =
  | 'super_admin'
  | 'vice_admin'
  | 'assistant_admin'
  | 'university_admin'
  | 'content_manager'
  | 'faculty'
  | 'student';

export type AccountStatus = 'active' | 'suspended' | 'inactive';

export const ADMIN_MODULE_KEYS = [
  'syllabus',
  'notes_materials',
  'important_questions',
  'put_pdfs',
  'pyq_pdfs',
  'subjects_semesters',
] as const;

export type AdminModuleKey = (typeof ADMIN_MODULE_KEYS)[number];
export type ModuleAction = 'view' | 'create' | 'edit' | 'delete';

export interface ModulePermissionFlags {
  enabled: boolean;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export type AdminModulesMap = Record<AdminModuleKey, ModulePermissionFlags>;

export const ADMIN_MODULES: ReadonlyArray<{
  key: AdminModuleKey;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'syllabus',
    label: 'Syllabus Management',
    shortLabel: 'Syllabus',
    description: 'Upload, update, and remove official syllabus PDFs',
  },
  {
    key: 'notes_materials',
    label: 'Notes & Study Material Management',
    shortLabel: 'Notes',
    description: 'Manage class notes, unit notes, practicals, and study materials',
  },
  {
    key: 'important_questions',
    label: 'Important Questions Management',
    shortLabel: 'Questions',
    description: 'Manage 2-mark and 7-mark important questions and imports',
  },
  {
    key: 'put_pdfs',
    label: 'PUT PDF Management',
    shortLabel: 'PUT PDFs',
    description: 'Manage Pre-University Test (PUT) examination PDFs',
  },
  {
    key: 'pyq_pdfs',
    label: 'PYQ PDF Management',
    shortLabel: 'PYQs',
    description: 'Manage External Semester previous year question PDFs',
  },
  {
    key: 'subjects_semesters',
    label: 'Subjects & Semester Management',
    shortLabel: 'Subjects',
    description: 'Manage academic years, semesters, subjects, units, and topics',
  },
];

export function resolveExamPdfModuleByCode(code?: string | null): 'put_pdfs' | 'pyq_pdfs' {
  return String(code ?? '').trim().toUpperCase() === 'PUT' ? 'put_pdfs' : 'pyq_pdfs';
}

export function createModuleFlags(
  enabled: boolean,
  overrides?: Partial<ModulePermissionFlags>,
): ModulePermissionFlags {
  if (!enabled) {
    return { enabled: false, canView: false, canCreate: false, canEdit: false, canDelete: false };
  }
  const canCreate = overrides?.canCreate ?? true;
  const canEdit = overrides?.canEdit ?? true;
  const canDelete = overrides?.canDelete ?? false;
  const canView = overrides?.canView ?? true;
  return { enabled: true, canView, canCreate, canEdit, canDelete };
}

export function createEmptyModulesMap(): AdminModulesMap {
  return {
    syllabus: createModuleFlags(false),
    notes_materials: createModuleFlags(false),
    important_questions: createModuleFlags(false),
    put_pdfs: createModuleFlags(false),
    pyq_pdfs: createModuleFlags(false),
    subjects_semesters: createModuleFlags(false),
  };
}

export function createFullModulesMap(): AdminModulesMap {
  const full = { enabled: true, canView: true, canCreate: true, canEdit: true, canDelete: true };
  return {
    syllabus: { ...full },
    notes_materials: { ...full },
    important_questions: { ...full },
    put_pdfs: { ...full },
    pyq_pdfs: { ...full },
    subjects_semesters: { ...full },
  };
}

export interface AdminPermissions {
  canUploadPdfs: boolean;
  canManageAcademic: boolean;
  canPublishDirectly: boolean;
  canApproveContent: boolean;
  canDeletePublished: boolean;
  canSendNotifications: boolean;
  canManageNotices: boolean;
  canManagePermissions?: boolean;
  assignedCategories: string[];
  modules?: AdminModulesMap;
}

export const PDF_CATEGORIES = [
  'academic',
  'syllabus',
  'notes',
  'practical',
  'model_paper',
  'revision',
  'exam',
  'general',
] as const;

export type PdfCategory = (typeof PDF_CATEGORIES)[number];

export const PDF_CATEGORY_LABELS: Record<string, string> = {
  academic: 'Academic PDF',
  syllabus: 'Syllabus',
  notes: 'Class & Unit Notes',
  practical: 'Practical File',
  model_paper: 'Model Paper',
  revision: 'Revision Notes',
  exam: 'Exam Guide',
  general: 'General Resource',
};

export const ADMIN_ROLE_LEVEL: Record<string, number> = {
  super_admin: 1,
  vice_admin: 2,
  university_admin: 2,
  assistant_admin: 3,
  content_manager: 3,
  faculty: 3,
  student: 0,
};

export const ALL_ADMIN_ROLES: StoredUserRole[] = [
  'super_admin',
  'vice_admin',
  'assistant_admin',
  'university_admin',
  'content_manager',
  'faculty',
];

export const ROLE_PRIORITY: Record<string, number> = {
  super_admin: 6,
  vice_admin: 5,
  university_admin: 4,
  assistant_admin: 3,
  content_manager: 2,
  faculty: 2,
  student: 1,
};

export const MAIN_ADMIN_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: true,
  canManageAcademic: true,
  canPublishDirectly: true,
  canApproveContent: true,
  canDeletePublished: true,
  canSendNotifications: true,
  canManageNotices: true,
  canManagePermissions: true,
  assignedCategories: [],
  modules: createFullModulesMap(),
};

export const DEFAULT_VICE_ADMIN_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: true,
  canManageAcademic: true,
  canPublishDirectly: false, // Granted explicitly by Main Admin
  canApproveContent: true,
  canDeletePublished: false,
  canSendNotifications: false, // Granted explicitly by Main Admin
  canManageNotices: true,
  canManagePermissions: false, // Delegated explicitly by Main Admin
  assignedCategories: [],
  modules: {
    syllabus: createModuleFlags(true, { canDelete: false }),
    notes_materials: createModuleFlags(true, { canDelete: false }),
    important_questions: createModuleFlags(true, { canDelete: false }),
    put_pdfs: createModuleFlags(true, { canDelete: false }),
    pyq_pdfs: createModuleFlags(true, { canDelete: false }),
    subjects_semesters: createModuleFlags(true, { canDelete: false }),
  },
};

export const DEFAULT_ASSISTANT_ADMIN_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: true,
  canManageAcademic: false,
  canPublishDirectly: false, // Never direct publish
  canApproveContent: false, // Never approve/reject
  canDeletePublished: false, // Never delete published without permission
  canSendNotifications: false, // Drafts only
  canManageNotices: true, // Submit drafts/pending notices
  canManagePermissions: false, // Never manage permissions
  assignedCategories: [],
  modules: createEmptyModulesMap(),
};

export const STUDENT_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: false,
  canManageAcademic: false,
  canPublishDirectly: false,
  canApproveContent: false,
  canDeletePublished: false,
  canSendNotifications: false,
  canManageNotices: false,
  canManagePermissions: false,
  assignedCategories: [],
  modules: createEmptyModulesMap(),
};

export function normalizeRole(role?: string | null): CanonicalAdminRole {
  if (role === 'super_admin') return 'super_admin';
  if (role === 'vice_admin' || role === 'university_admin') return 'vice_admin';
  if (role === 'assistant_admin' || role === 'content_manager' || role === 'faculty') {
    return 'assistant_admin';
  }
  return 'student';
}

export function getAdminLevel(role?: string | null): 0 | 1 | 2 | 3 {
  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') return 1;
  if (canonical === 'vice_admin') return 2;
  if (canonical === 'assistant_admin') return 3;
  return 0;
}

export function getRoleDisplayLabel(role?: string | null): string {
  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') return 'Main Admin';
  if (canonical === 'vice_admin') return 'Vice Admin';
  if (canonical === 'assistant_admin') return 'Assistant Admin';
  return 'Student';
}

export function isMainAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === 'super_admin';
}

export function isViceAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === 'vice_admin';
}

export function isAssistantAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === 'assistant_admin';
}

export function isAnyAdminRole(role?: string | null): boolean {
  return getAdminLevel(role) > 0;
}

function deriveFallbackModules(
  canonical: CanonicalAdminRole,
  categories: string[],
  canManageAcademic: boolean,
  canDeletePublished: boolean,
  canUploadPdfs: boolean,
): AdminModulesMap {
  if (canonical === 'super_admin') return createFullModulesMap();
  if (canonical === 'student') return createEmptyModulesMap();

  if (canonical === 'vice_admin') {
    const canWriteContent = canUploadPdfs;
    return {
      syllabus: createModuleFlags(true, { canView: true, canCreate: canWriteContent, canEdit: canWriteContent, canDelete: canDeletePublished }),
      notes_materials: createModuleFlags(true, { canView: true, canCreate: canWriteContent, canEdit: canWriteContent, canDelete: canDeletePublished }),
      important_questions: createModuleFlags(true, { canView: true, canCreate: true, canEdit: true, canDelete: canDeletePublished }),
      put_pdfs: createModuleFlags(true, { canView: true, canCreate: canWriteContent, canEdit: canWriteContent, canDelete: canDeletePublished }),
      pyq_pdfs: createModuleFlags(true, { canView: true, canCreate: canWriteContent, canEdit: canWriteContent, canDelete: canDeletePublished }),
      subjects_semesters: createModuleFlags(canManageAcademic, {
        canView: canManageAcademic,
        canCreate: canManageAcademic,
        canEdit: canManageAcademic,
        canDelete: canManageAcademic && canDeletePublished,
      }),
    };
  }

  // Assistant Admin: strictly assigned modules only (no access unless explicitly assigned or mapped via legacy assignedCategories)
  const out = createEmptyModulesMap();
  if (categories.length > 0) {
    if (categories.includes('syllabus')) {
      out.syllabus = createModuleFlags(true, { canView: true, canCreate: canUploadPdfs, canEdit: canUploadPdfs, canDelete: false });
    }
    if (categories.some((c) => c === 'notes' || c === 'practical' || c === 'revision' || c === 'academic' || c === 'general')) {
      out.notes_materials = createModuleFlags(true, { canView: true, canCreate: canUploadPdfs, canEdit: canUploadPdfs, canDelete: false });
    }
    if (categories.some((c) => c === 'exam' || c === 'model_paper')) {
      out.put_pdfs = createModuleFlags(true, { canView: true, canCreate: canUploadPdfs, canEdit: canUploadPdfs, canDelete: false });
      out.pyq_pdfs = createModuleFlags(true, { canView: true, canCreate: canUploadPdfs, canEdit: canUploadPdfs, canDelete: false });
    }
  }
  return out;
}

function sanitizeModulesMap(
  rawModules: Partial<Record<AdminModuleKey, Partial<ModulePermissionFlags>>> | undefined,
  fallback: AdminModulesMap,
): AdminModulesMap {
  if (!rawModules || typeof rawModules !== 'object') {
    return fallback;
  }
  const result = createEmptyModulesMap();
  for (const key of ADMIN_MODULE_KEYS) {
    const entry = rawModules[key];
    if (!entry || typeof entry !== 'object') {
      result[key] = createModuleFlags(false);
      continue;
    }
    const enabled = Boolean(entry.enabled);
    if (!enabled) {
      result[key] = createModuleFlags(false);
      continue;
    }
    const canCreate = Boolean(entry.canCreate);
    const canEdit = Boolean(entry.canEdit);
    const canDelete = Boolean(entry.canDelete);
    const canView = entry.canView === undefined ? true : Boolean(entry.canView) || canCreate || canEdit || canDelete;
    result[key] = { enabled: true, canView, canCreate, canEdit, canDelete };
  }
  return result;
}

export function getDefaultPermissionsForRole(role?: string | null): AdminPermissions {
  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') {
    return { ...MAIN_ADMIN_PERMISSIONS, assignedCategories: [], modules: createFullModulesMap() };
  }
  if (canonical === 'vice_admin') {
    return {
      ...DEFAULT_VICE_ADMIN_PERMISSIONS,
      assignedCategories: [],
      modules: deriveFallbackModules('vice_admin', [], true, false, true),
    };
  }
  if (canonical === 'assistant_admin') {
    return {
      ...DEFAULT_ASSISTANT_ADMIN_PERMISSIONS,
      assignedCategories: [],
      modules: createEmptyModulesMap(),
    };
  }
  return { ...STUDENT_PERMISSIONS, assignedCategories: [], modules: createEmptyModulesMap() };
}

export type RawAdminPermissionsInput = Partial<Omit<AdminPermissions, 'modules'>> & {
  modules?: Partial<Record<AdminModuleKey, Partial<ModulePermissionFlags> | undefined>>;
};

export function resolveEffectivePermissions(
  role?: string | null,
  raw?: RawAdminPermissionsInput | null,
  accountStatus?: string | null,
): AdminPermissions {
  if (accountStatus && accountStatus !== 'active') {
    return { ...STUDENT_PERMISSIONS, assignedCategories: [], modules: createEmptyModulesMap() };
  }

  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') {
    // Main Admin always retains full permissions and all modules
    return { ...MAIN_ADMIN_PERMISSIONS, assignedCategories: [], modules: createFullModulesMap() };
  }
  if (canonical === 'student') {
    return { ...STUDENT_PERMISSIONS, assignedCategories: [], modules: createEmptyModulesMap() };
  }

  const base = getDefaultPermissionsForRole(canonical);
  const categories = Array.isArray(raw?.assignedCategories)
    ? raw.assignedCategories
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().toLowerCase())
    : base.assignedCategories;

  if (canonical === 'assistant_admin') {
    const canUploadPdfs =
      typeof raw?.canUploadPdfs === 'boolean' ? raw.canUploadPdfs : base.canUploadPdfs;
    const canDeletePublished =
      typeof raw?.canDeletePublished === 'boolean' ? raw.canDeletePublished : false;
    const fallbackModules = deriveFallbackModules(
      'assistant_admin',
      categories,
      false,
      canDeletePublished,
      canUploadPdfs,
    );
    const modules = sanitizeModulesMap(raw?.modules, fallbackModules);
    // Assistant Admins can NEVER escalate to direct publish, approval, global broadcasts, or permission management
    return {
      canUploadPdfs,
      canManageAcademic: Boolean(modules.subjects_semesters.enabled && (modules.subjects_semesters.canCreate || modules.subjects_semesters.canEdit)),
      canPublishDirectly: false,
      canApproveContent: false,
      canDeletePublished,
      canSendNotifications: false,
      canManageNotices:
        typeof raw?.canManageNotices === 'boolean' ? raw.canManageNotices : base.canManageNotices,
      canManagePermissions: false,
      assignedCategories: categories,
      modules,
    };
  }

  // Vice Admin
  const canUploadPdfs =
    typeof raw?.canUploadPdfs === 'boolean' ? raw.canUploadPdfs : base.canUploadPdfs;
  const canManageAcademic =
    typeof raw?.canManageAcademic === 'boolean' ? raw.canManageAcademic : base.canManageAcademic;
  const canDeletePublished =
    typeof raw?.canDeletePublished === 'boolean'
      ? raw.canDeletePublished
      : base.canDeletePublished;
  const fallbackModules = deriveFallbackModules(
    'vice_admin',
    categories,
    canManageAcademic,
    canDeletePublished,
    canUploadPdfs,
  );
  const modules = sanitizeModulesMap(raw?.modules, fallbackModules);

  return {
    canUploadPdfs,
    canManageAcademic,
    canPublishDirectly:
      typeof raw?.canPublishDirectly === 'boolean'
        ? raw.canPublishDirectly
        : base.canPublishDirectly,
    canApproveContent:
      typeof raw?.canApproveContent === 'boolean'
        ? raw.canApproveContent
        : base.canApproveContent,
    canDeletePublished,
    canSendNotifications:
      typeof raw?.canSendNotifications === 'boolean'
        ? raw.canSendNotifications
        : base.canSendNotifications,
    canManageNotices:
      typeof raw?.canManageNotices === 'boolean' ? raw.canManageNotices : base.canManageNotices,
    canManagePermissions:
      typeof raw?.canManagePermissions === 'boolean' ? raw.canManagePermissions : false,
    assignedCategories: categories,
    modules,
  };
}

export function hasModuleAccess(
  role: string | null | undefined,
  permissions: AdminPermissions,
  moduleKey: AdminModuleKey,
  action: ModuleAction = 'view',
): boolean {
  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') return true;
  if (canonical === 'student') return false;
  const mod = permissions.modules?.[moduleKey];
  if (!mod || !mod.enabled) return false;
  if (action === 'view') {
    return Boolean(mod.canView || mod.canCreate || mod.canEdit || mod.canDelete);
  }
  if (action === 'create') return Boolean(mod.canCreate);
  if (action === 'edit') return Boolean(mod.canEdit);
  if (action === 'delete') return Boolean(mod.canDelete);
  return false;
}

export function getEnabledModuleKeys(permissions?: AdminPermissions | null): AdminModuleKey[] {
  if (!permissions?.modules) return [];
  return ADMIN_MODULE_KEYS.filter((k) => Boolean(permissions.modules?.[k]?.enabled));
}

export function countEnabledModules(permissions?: AdminPermissions | null): number {
  return getEnabledModuleKeys(permissions).length;
}

export function isCategoryAllowed(
  role: string | null | undefined,
  permissions: AdminPermissions,
  category?: string | null,
): boolean {
  if (isMainAdminRole(role)) return true;
  if (!permissions.assignedCategories || permissions.assignedCategories.length === 0) return true;
  if (!category) return true;
  return permissions.assignedCategories.includes(category.trim().toLowerCase());
}

export const PERMISSION_METADATA: {
  key: Exclude<keyof AdminPermissions, 'assignedCategories' | 'modules'>;
  label: string;
  description: string;
  viceOnly?: boolean;
}[] = [
  {
    key: 'canUploadPdfs',
    label: 'Upload PDFs',
    description: 'Upload academic PDFs and study resources',
  },
  {
    key: 'canManageNotices',
    label: 'Create Notices',
    description: 'Create and submit notices & announcements',
  },
  {
    key: 'canPublishDirectly',
    label: 'Publish Directly',
    description: 'Publish PDFs & notices without Main Admin approval',
    viceOnly: true,
  },
  {
    key: 'canApproveContent',
    label: 'Approve / Reject Content',
    description: 'Review Assistant Admin submissions and approve or reject',
    viceOnly: true,
  },
  {
    key: 'canSendNotifications',
    label: 'Broadcast Notifications',
    description: 'Send push notifications to all relevant users',
    viceOnly: true,
  },
  {
    key: 'canManageAcademic',
    label: 'Manage Academic Structure',
    description: 'Add or update courses, branches, subjects, and exams',
    viceOnly: true,
  },
  {
    key: 'canDeletePublished',
    label: 'Delete Published Content',
    description: 'Remove already published PDFs or notices',
  },
  {
    key: 'canManagePermissions',
    label: 'Manage Assistant Permissions',
    description: 'Assign or update Assistant Admin module permissions within delegated limits',
    viceOnly: true,
  },
];

export const PUBLICATION_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  pending_review: 'Pending Approval',
  approved: 'Approved',
  published: 'Published',
  rejected: 'Rejected',
  archived: 'Archived',
};

export function isPendingStatus(status?: string | null): boolean {
  return status === 'pending_approval' || status === 'pending_review';
}

export const ROLE_BADGE_CLASSES: Record<CanonicalAdminRole, string> = {
  super_admin: 'bg-[#102A66] text-white border-[#102A66]',
  vice_admin: 'bg-[#EAF2FF] text-[#1454E8] border-[#1454E8]/25',
  assistant_admin: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  student: 'bg-slate-100 text-slate-700 border-slate-200',
};
