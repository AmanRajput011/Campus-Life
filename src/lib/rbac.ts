export type CanonicalAdminRole = 'super_admin' | 'vice_admin' | 'assistant_admin' | 'student';

export type StoredUserRole =
  | 'super_admin'
  | 'vice_admin'
  | 'assistant_admin'
  | 'university_admin'
  | 'content_manager'
  | 'faculty'
  | 'student';

export type AccountStatus = 'active' | 'suspended' | 'inactive';

export interface AdminPermissions {
  canUploadPdfs: boolean;
  canManageAcademic: boolean;
  canPublishDirectly: boolean;
  canApproveContent: boolean;
  canDeletePublished: boolean;
  canSendNotifications: boolean;
  canManageNotices: boolean;
  assignedCategories: string[];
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
  assignedCategories: [],
};

export const DEFAULT_VICE_ADMIN_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: true,
  canManageAcademic: true,
  canPublishDirectly: false, // Granted explicitly by Main Admin
  canApproveContent: true,
  canDeletePublished: false,
  canSendNotifications: false, // Granted explicitly by Main Admin
  canManageNotices: true,
  assignedCategories: [],
};

export const DEFAULT_ASSISTANT_ADMIN_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: true,
  canManageAcademic: false,
  canPublishDirectly: false, // Never direct publish
  canApproveContent: false, // Never approve/reject
  canDeletePublished: false, // Never delete published without permission
  canSendNotifications: false, // Drafts only
  canManageNotices: true, // Submit drafts/pending notices
  assignedCategories: [],
};

export const STUDENT_PERMISSIONS: AdminPermissions = {
  canUploadPdfs: false,
  canManageAcademic: false,
  canPublishDirectly: false,
  canApproveContent: false,
  canDeletePublished: false,
  canSendNotifications: false,
  canManageNotices: false,
  assignedCategories: [],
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

export function getDefaultPermissionsForRole(role?: string | null): AdminPermissions {
  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') return { ...MAIN_ADMIN_PERMISSIONS, assignedCategories: [] };
  if (canonical === 'vice_admin') return { ...DEFAULT_VICE_ADMIN_PERMISSIONS, assignedCategories: [] };
  if (canonical === 'assistant_admin') {
    return { ...DEFAULT_ASSISTANT_ADMIN_PERMISSIONS, assignedCategories: [] };
  }
  return { ...STUDENT_PERMISSIONS, assignedCategories: [] };
}

export function resolveEffectivePermissions(
  role?: string | null,
  raw?: Partial<AdminPermissions> | null,
  accountStatus?: string | null,
): AdminPermissions {
  if (accountStatus && accountStatus !== 'active') {
    return { ...STUDENT_PERMISSIONS, assignedCategories: [] };
  }

  const canonical = normalizeRole(role);
  if (canonical === 'super_admin') {
    // Main Admin always retains full permissions
    return { ...MAIN_ADMIN_PERMISSIONS, assignedCategories: [] };
  }
  if (canonical === 'student') {
    return { ...STUDENT_PERMISSIONS, assignedCategories: [] };
  }

  const base = getDefaultPermissionsForRole(canonical);
  const categories = Array.isArray(raw?.assignedCategories)
    ? raw.assignedCategories
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().toLowerCase())
    : base.assignedCategories;

  if (canonical === 'assistant_admin') {
    // Assistant Admins can NEVER escalate to direct publish, approval, or global broadcasts
    return {
      canUploadPdfs: typeof raw?.canUploadPdfs === 'boolean' ? raw.canUploadPdfs : base.canUploadPdfs,
      canManageAcademic: false,
      canPublishDirectly: false,
      canApproveContent: false,
      canDeletePublished:
        typeof raw?.canDeletePublished === 'boolean' ? raw.canDeletePublished : false,
      canSendNotifications: false,
      canManageNotices:
        typeof raw?.canManageNotices === 'boolean' ? raw.canManageNotices : base.canManageNotices,
      assignedCategories: categories,
    };
  }

  // Vice Admin
  return {
    canUploadPdfs: typeof raw?.canUploadPdfs === 'boolean' ? raw.canUploadPdfs : base.canUploadPdfs,
    canManageAcademic:
      typeof raw?.canManageAcademic === 'boolean' ? raw.canManageAcademic : base.canManageAcademic,
    canPublishDirectly:
      typeof raw?.canPublishDirectly === 'boolean'
        ? raw.canPublishDirectly
        : base.canPublishDirectly,
    canApproveContent:
      typeof raw?.canApproveContent === 'boolean'
        ? raw.canApproveContent
        : base.canApproveContent,
    canDeletePublished:
      typeof raw?.canDeletePublished === 'boolean'
        ? raw.canDeletePublished
        : base.canDeletePublished,
    canSendNotifications:
      typeof raw?.canSendNotifications === 'boolean'
        ? raw.canSendNotifications
        : base.canSendNotifications,
    canManageNotices:
      typeof raw?.canManageNotices === 'boolean' ? raw.canManageNotices : base.canManageNotices,
    assignedCategories: categories,
  };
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
  key: Exclude<keyof AdminPermissions, 'assignedCategories'>;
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
