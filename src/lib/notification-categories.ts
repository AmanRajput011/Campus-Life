export type SmartNotificationCategory =
  | 'admission_alert'
  | 'important_announcement'
  | 'college_update'
  | 'event_activity'
  | 'urgent_alert';

export type NotificationCategory =
  | SmartNotificationCategory
  | 'exam_schedule'
  | 'academic_notice'
  | 'new_material'
  | 'syllabus_update'
  | 'college_announcement'
  | 'assignment'
  | 'placement'
  | 'scholarship';

export type NotificationPriority = 'normal' | 'important' | 'urgent';

export type NotificationFilterKey =
  | 'all'
  | 'unread'
  | 'announcements'
  | 'exams'
  | 'college_events'
  | 'app_updates'
  | 'urgent';

export interface NotificationCategoryMeta {
  key: NotificationCategory;
  label: string;
  shortLabel: string;
  emoji: string;
  badgeClass: string;
  accentHex: string;
  defaultPriority: NotificationPriority;
  prefKey:
    | 'admissionAlerts'
    | 'importantAnnouncements'
    | 'collegeUpdates'
    | 'eventsActivities'
    | 'urgentAlerts'
    | 'examAnnouncements'
    | 'newMaterials'
    | 'syllabusUpdates'
    | 'collegeAnnouncements'
    | 'assignmentReminders'
    | 'placementUpdates'
    | 'scholarshipAlerts';
}

export const PRIMARY_NOTIFICATION_CATEGORIES: NotificationCategoryMeta[] = [
  {
    key: 'admission_alert',
    label: 'Admission Alerts',
    shortLabel: 'Admissions',
    emoji: '🎓',
    badgeClass: 'bg-[#EAF2FF] text-[#1454E8] border-[#1454E8]/20',
    accentHex: '#1454E8',
    defaultPriority: 'important',
    prefKey: 'admissionAlerts',
  },
  {
    key: 'important_announcement',
    label: 'Important Announcements',
    shortLabel: 'Announcements',
    emoji: '📢',
    badgeClass: 'bg-[#EAF2FF] text-[#1454E8] border-[#1454E8]/20',
    accentHex: '#1454E8',
    defaultPriority: 'important',
    prefKey: 'importantAnnouncements',
  },
  {
    key: 'college_update',
    label: 'College Updates',
    shortLabel: 'College',
    emoji: '🏫',
    badgeClass: 'bg-[#E9F9EE] text-[#1D7A41] border-[#1D7A41]/20',
    accentHex: '#1D7A41',
    defaultPriority: 'normal',
    prefKey: 'collegeUpdates',
  },
  {
    key: 'event_activity',
    label: 'Events & Activities',
    shortLabel: 'Events',
    emoji: '📅',
    badgeClass: 'bg-[#FFF0E2] text-[#C25E12] border-[#C25E12]/20',
    accentHex: '#C25E12',
    defaultPriority: 'normal',
    prefKey: 'eventsActivities',
  },
  {
    key: 'urgent_alert',
    label: 'Urgent Alerts',
    shortLabel: 'Urgent',
    emoji: '⚠️',
    badgeClass: 'bg-[#FEF2F2] text-[#DC2626] border-[#DC2626]/25',
    accentHex: '#DC2626',
    defaultPriority: 'urgent',
    prefKey: 'urgentAlerts',
  },
];

const LEGACY_CATEGORY_META: Record<string, NotificationCategoryMeta> = {
  exam_schedule: {
    key: 'exam_schedule',
    label: 'Exam Schedule',
    shortLabel: 'Exams',
    emoji: '📅',
    badgeClass: 'bg-[#FFF5DC] text-[#A16207] border-[#D97706]/20',
    accentHex: '#A16207',
    defaultPriority: 'important',
    prefKey: 'examAnnouncements',
  },
  academic_notice: {
    key: 'academic_notice',
    label: 'Academic Notice',
    shortLabel: 'Academic',
    emoji: '📢',
    badgeClass: 'bg-[#EAF2FF] text-[#1454E8] border-[#1454E8]/20',
    accentHex: '#1454E8',
    defaultPriority: 'normal',
    prefKey: 'importantAnnouncements',
  },
  new_material: {
    key: 'new_material',
    label: 'New Material',
    shortLabel: 'Materials',
    emoji: '📚',
    badgeClass: 'bg-[#E9F9EE] text-[#1D7A41] border-[#1D7A41]/20',
    accentHex: '#1D7A41',
    defaultPriority: 'normal',
    prefKey: 'newMaterials',
  },
  syllabus_update: {
    key: 'syllabus_update',
    label: 'Syllabus Update',
    shortLabel: 'Syllabus',
    emoji: '🏫',
    badgeClass: 'bg-[#EAF2FF] text-[#1454E8] border-[#1454E8]/20',
    accentHex: '#1454E8',
    defaultPriority: 'normal',
    prefKey: 'syllabusUpdates',
  },
  college_announcement: {
    key: 'college_announcement',
    label: 'College Updates',
    shortLabel: 'College',
    emoji: '🏫',
    badgeClass: 'bg-[#E9F9EE] text-[#1D7A41] border-[#1D7A41]/20',
    accentHex: '#1D7A41',
    defaultPriority: 'normal',
    prefKey: 'collegeAnnouncements',
  },
  assignment: {
    key: 'assignment',
    label: 'Assignments',
    shortLabel: 'Assignments',
    emoji: '📝',
    badgeClass: 'bg-[#FFF0E2] text-[#C25E12] border-[#C25E12]/20',
    accentHex: '#C25E12',
    defaultPriority: 'important',
    prefKey: 'assignmentReminders',
  },
  placement: {
    key: 'placement',
    label: 'Placement',
    shortLabel: 'Placement',
    emoji: '💼',
    badgeClass: 'bg-[#EAF2FF] text-[#102A66] border-[#102A66]/15',
    accentHex: '#102A66',
    defaultPriority: 'important',
    prefKey: 'placementUpdates',
  },
  scholarship: {
    key: 'scholarship',
    label: 'Scholarships',
    shortLabel: 'Scholarships',
    emoji: '🏅',
    badgeClass: 'bg-[#FFF5DC] text-[#A16207] border-[#D97706]/20',
    accentHex: '#A16207',
    defaultPriority: 'important',
    prefKey: 'scholarshipAlerts',
  },
};

export const NOTIFICATION_FILTER_TABS: { key: NotificationFilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'exams', label: 'Exams' },
  { key: 'college_events', label: 'College Events' },
  { key: 'app_updates', label: 'App Updates' },
  { key: 'urgent', label: 'Urgent' },
];

export function matchesNotificationFilter(
  filter: NotificationFilterKey | string,
  category?: string | null,
  priority?: string | null,
  isRead?: boolean,
): boolean {
  if (!filter || filter === 'all') return true;
  if (filter === 'unread') return !isRead;
  if (filter === 'announcements' || filter === 'important_announcement') {
    return (
      category === 'important_announcement' ||
      category === 'academic_notice' ||
      category === 'new_material' ||
      category === 'admission_alert'
    );
  }
  if (filter === 'exams' || filter === 'exam_schedule') {
    return category === 'exam_schedule';
  }
  if (filter === 'college_events' || filter === 'events' || filter === 'event_activity') {
    return category === 'event_activity';
  }
  if (filter === 'app_updates' || filter === 'college_update') {
    return (
      category === 'app_update' ||
      category === 'college_update' ||
      category === 'college_announcement' ||
      category === 'syllabus_update'
    );
  }
  if (filter === 'urgent' || filter === 'urgent_alert') {
    return category === 'urgent_alert' || priority === 'urgent';
  }
  return category === filter;
}

export function getNotificationCategoryMeta(category?: string | null): NotificationCategoryMeta {
  const found = PRIMARY_NOTIFICATION_CATEGORIES.find((c) => c.key === category);
  if (found) return found;
  if (category && LEGACY_CATEGORY_META[category]) {
    return LEGACY_CATEGORY_META[category];
  }
  return PRIMARY_NOTIFICATION_CATEGORIES[1]!;
}

export function isSmartBroadcastCategory(category?: string | null): boolean {
  return category === 'admission_alert' || category === 'urgent_alert';
}

export function getSafeInternalUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/notifications';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/notifications';
  if (/[\r\n]/.test(trimmed)) return '/notifications';
  return trimmed;
}
