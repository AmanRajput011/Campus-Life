import type { AcademicTree, UserProfile } from './types.ts';

export type AppearanceMode = 'light' | 'reading' | 'system';
export type AppLanguage = 'en' | 'hi' | 'hinglish';

export interface DisplayPreferences {
  appearance: AppearanceMode;
  compactMode: boolean;
  reduceMotion: boolean;
  language: AppLanguage;
}

const DISPLAY_PREFS_KEY = 'campus-life-display-prefs-v1';

export const DEFAULT_DISPLAY_PREFS: DisplayPreferences = {
  appearance: 'light',
  compactMode: false,
  reduceMotion: false,
  language: 'en',
};

export function loadDisplayPreferences(): DisplayPreferences {
  try {
    const raw = localStorage.getItem(DISPLAY_PREFS_KEY);
    if (!raw) return DEFAULT_DISPLAY_PREFS;
    const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
    return {
      appearance:
        parsed.appearance === 'reading' || parsed.appearance === 'system'
          ? parsed.appearance
          : 'light',
      compactMode: Boolean(parsed.compactMode),
      reduceMotion: Boolean(parsed.reduceMotion),
      language:
        parsed.language === 'hi' || parsed.language === 'hinglish'
          ? parsed.language
          : 'en',
    };
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}

export function applyDisplayPreferences(prefs: DisplayPreferences): void {
  const root = document.documentElement;
  root.dataset['campusAppearance'] = prefs.appearance;
  root.dataset['campusMotion'] = prefs.reduceMotion ? 'reduced' : 'standard';
  root.dataset['campusDensity'] = prefs.compactMode ? 'compact' : 'comfortable';
  root.lang = prefs.language === 'hi' ? 'hi' : 'en';
}

export function saveDisplayPreferences(prefs: DisplayPreferences): void {
  try {
    localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
  applyDisplayPreferences(prefs);
}

export interface ProfileCompletionResult {
  percent: number;
  completedCount: number;
  totalCount: number;
  missingLabels: string[];
}

export function computeProfileCompletion(
  profile: UserProfile | null,
  academicTree: AcademicTree | null,
): ProfileCompletionResult {
  if (!profile) {
    return { percent: 0, completedCount: 0, totalCount: 8, missingLabels: [] };
  }

  const course = academicTree?.courses.find((c) => c.id === profile.courseId) || null;
  const checks: { label: string; done: boolean }[] = [
    { label: 'Full Name', done: Boolean(profile.fullName && profile.fullName.trim().length >= 2) },
    { label: 'Profile Photo', done: Boolean(profile.avatarUrl && profile.avatarUrl.trim().length > 0) },
    { label: 'Verified Email', done: Boolean(profile.emailVerified) },
    { label: 'University', done: Boolean(profile.universityId) },
    { label: 'College', done: Boolean(profile.collegeId) },
    { label: 'Course', done: Boolean(profile.courseId) },
    ...(course?.hasBranches !== false
      ? [{ label: 'Branch', done: Boolean(profile.branchId) }]
      : []),
    { label: 'Academic Year', done: Boolean(profile.academicYearId) },
    { label: 'Semester', done: Boolean(profile.semesterId) },
  ];

  const completedCount = checks.filter((c) => c.done).length;
  const totalCount = checks.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const missingLabels = checks.filter((c) => !c.done).map((c) => c.label);

  return { percent, completedCount, totalCount, missingLabels };
}

export function getRoleDisplayMeta(role?: string | null): {
  label: string;
  tier: 'super_admin' | 'admin' | 'student';
  className: string;
} {
  if (role === 'super_admin') {
    return {
      label: 'Super Admin',
      tier: 'super_admin',
      className: 'bg-[#102A66] text-white',
    };
  }
  if (role === 'university_admin') {
    return {
      label: 'Admin',
      tier: 'admin',
      className: 'bg-[#1454E8] text-white',
    };
  }
  if (role === 'content_manager') {
    return {
      label: 'Admin · Content Manager',
      tier: 'admin',
      className: 'bg-[#1454E8] text-white',
    };
  }
  if (role === 'faculty') {
    return {
      label: 'Admin · Faculty',
      tier: 'admin',
      className: 'bg-[#1454E8] text-white',
    };
  }
  return {
    label: 'Student',
    tier: 'student',
    className: 'bg-[#EAF2FF] text-[#1454E8]',
  };
}

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  hinglish: 'Hinglish',
};

export const PROFILE_COPY = {
  en: {
    pageTitle: 'Profile & Account',
    pageSubtitle: 'Manage your identity, academic scope, alerts, and Campus Life preferences.',
    editProfile: 'Edit Profile',
    logOut: 'Log Out',
    verified: 'Verified Email',
    pendingVerification: 'Verification Pending',
    verifyNow: 'Verify email',
    profileCompletion: 'Profile Completion',
    allSet: 'Your profile is complete.',
    missingPrefix: 'Still missing:',
    academicTitle: 'Academic Information',
    academicSubtitle: 'Used to filter subjects, notes, PYQs, syllabus, and exams.',
    editAcademic: 'Edit Academic Details',
    cancel: 'Cancel',
    saveAcademic: 'Save Academic Details',
    university: 'University',
    college: 'College',
    course: 'Course',
    branch: 'Branch',
    academicYear: 'Academic Year',
    semester: 'Semester',
    notSpecified: 'Not specified',
    notApplicable: 'Not applicable',
    notificationsTitle: 'Notification Preferences',
    notificationsSubtitle: 'Choose which Campus Life updates you want to receive.',
    saveNotifications: 'Save Preferences',
    notifItems: {
      newMaterials: {
        title: 'New study material uploads',
        desc: 'Notes, PDFs, and revision files for your semester.',
      },
      examAnnouncements: {
        title: 'Examination announcements',
        desc: 'Date sheets, exam notices, and schedule updates.',
      },
      examReminders: {
        title: 'Exam reminders',
        desc: 'Helpful countdown alerts before PUT and External Semester Examinations (AKTU).',
      },
      syllabusUpdates: {
        title: 'Syllabus revisions and updates',
        desc: 'When a published syllabus PDF is added or updated.',
      },
      collegeAnnouncements: {
        title: 'Important college announcements',
        desc: 'Official circulars and notices from your campus.',
      },
      admissionAlerts: {
        title: '🎓 Admission Alerts',
        desc: 'Global admission notices and application deadlines.',
      },
      importantAnnouncements: {
        title: '📢 Important Announcements',
        desc: 'Major academic and administrative notices.',
      },
      collegeUpdates: {
        title: '🏫 College Updates',
        desc: 'Campus schedules, holidays, and department notices.',
      },
      eventsActivities: {
        title: '📅 Events & Activities',
        desc: 'Workshops, fests, seminars, and student activities.',
      },
      urgentAlerts: {
        title: '⚠️ Urgent Alerts',
        desc: 'Time-sensitive emergency or last-minute notices.',
      },
      notificationSound: {
        title: 'Notification alert sound',
        desc: 'Play a subtle chime when new alerts arrive.',
      },
    },
    settingsTitle: 'Account & Settings',
    settingsSubtitle: 'Security, display, support, and account controls.',
    changePassword: 'Change Password',
    changePasswordDesc: 'Update your sign-in password',
    appearance: 'Appearance',
    language: 'Language',
    privacySecurity: 'Privacy and Security',
    privacySecurityDesc: 'Account verification, data access, and session controls',
    helpSupport: 'Help and Support',
    helpSupportDesc: 'FAQs and direct support request',
    about: 'About Campus Life',
    aboutDesc: 'Study • Connect • Explore',
    deleteAccount: 'Delete Account',
    deleteAccountDesc: 'Permanently remove your profile and saved data',
    adminTitle: 'Admin Panel',
    adminDesc: 'Manage universities, courses, syllabi, study materials, students, and announcements.',
    openAdmin: 'Open Admin Panel',
    unsavedBanner: 'You have unsaved changes.',
    discard: 'Discard',
    saveChanges: 'Save Changes',
    readOnlyHint: 'Read-only view. Click Edit Academic Details to make changes.',
    resetNotice: 'Incompatible selections were cleared automatically.',
  },
  hi: {
    pageTitle: 'प्रोफ़ाइल और खाता',
    pageSubtitle: 'अपनी पहचान, शैक्षणिक विवरण, सूचनाएं और प्राथमिकताएं प्रबंधित करें।',
    editProfile: 'प्रोफ़ाइल संपादित करें',
    logOut: 'लॉग आउट',
    verified: 'सत्यापित ईमेल',
    pendingVerification: 'सत्यापन लंबित',
    verifyNow: 'ईमेल सत्यापित करें',
    profileCompletion: 'प्रोफ़ाइल पूर्णता',
    allSet: 'आपकी प्रोफ़ाइल पूरी हो चुकी है।',
    missingPrefix: 'बाकी विवरण:',
    academicTitle: 'शैक्षणिक जानकारी',
    academicSubtitle: 'विषय, नोट्स, PYQs, सिलेबस और परीक्षाएं इसके अनुसार फ़िल्टर होती हैं।',
    editAcademic: 'शैक्षणिक विवरण बदलें',
    cancel: 'रद्द करें',
    saveAcademic: 'शैक्षणिक विवरण सहेजें',
    university: 'विश्वविद्यालय',
    college: 'कॉलेज',
    course: 'कोर्स',
    branch: 'ब्रांच',
    academicYear: 'शैक्षणिक वर्ष',
    semester: 'सेमेस्टर',
    notSpecified: 'निर्दिष्ट नहीं',
    notApplicable: 'लागू नहीं',
    notificationsTitle: 'सूचना प्राथमिकताएं',
    notificationsSubtitle: 'चुनें कि आप कौन-से Campus Life अपडेट पाना चाहते हैं।',
    saveNotifications: 'प्राथमिकताएं सहेजें',
    notifItems: {
      newMaterials: {
        title: 'नई अध्ययन सामग्री अपलोड',
        desc: 'आपके सेमेस्टर के नोट्स, PDF और रिवीज़न फ़ाइलें।',
      },
      examAnnouncements: {
        title: 'परीक्षा घोषणाएं',
        desc: 'डेटशीट, परीक्षा नोटिस और शेड्यूल अपडेट।',
      },
      examReminders: {
        title: 'परीक्षा रिमाइंडर',
        desc: 'PUT और मुख्य सेमेस्टर परीक्षा (AKTU) से पहले अलर्ट।',
      },
      syllabusUpdates: {
        title: 'सिलेबस संशोधन और अपडेट',
        desc: 'जब नया या अपडेटेड सिलेबस PDF प्रकाशित हो।',
      },
      collegeAnnouncements: {
        title: 'महत्वपूर्ण कॉलेज घोषणाएं',
        desc: 'आपके कॉलेज की आधिकारिक सूचनाएं और परिपत्र।',
      },
      admissionAlerts: {
        title: '🎓 प्रवेश अलर्ट (Admission Alerts)',
        desc: 'सभी छात्रों के लिए प्रवेश नोटिस और अंतिम तिथियां।',
      },
      importantAnnouncements: {
        title: '📢 महत्वपूर्ण घोषणाएं',
        desc: 'प्रमुख शैक्षणिक और प्रशासनिक सूचनाएं।',
      },
      collegeUpdates: {
        title: '🏫 कॉलेज अपडेट',
        desc: 'कैंपस शेड्यूल, अवकाश और विभाग के नोटिस।',
      },
      eventsActivities: {
        title: '📅 कार्यक्रम और गतिविधियां',
        desc: 'कार्यशालाएं, फेस्ट, सेमिनार और छात्र गतिविधियां।',
      },
      urgentAlerts: {
        title: '⚠️ तत्काल अलर्ट (Urgent Alerts)',
        desc: 'तुरंत ध्यान देने योग्य आपातकालीन या अंतिम समय की सूचनाएं।',
      },
      notificationSound: {
        title: 'सूचना अलर्ट ध्वनि',
        desc: 'नई सूचना आने पर हल्की ध्वनि बजाएं।',
      },
    },
    settingsTitle: 'खाता और सेटिंग्स',
    settingsSubtitle: 'सुरक्षा, डिस्प्ले, सहायता और खाता नियंत्रण।',
    changePassword: 'पासवर्ड बदलें',
    changePasswordDesc: 'अपना लॉगिन पासवर्ड अपडेट करें',
    appearance: 'रूप (Appearance)',
    language: 'भाषा (Language)',
    privacySecurity: 'गोपनीयता और सुरक्षा',
    privacySecurityDesc: 'ईमेल सत्यापन, डेटा सुरक्षा और सेशन विवरण',
    helpSupport: 'सहायता और समर्थन',
    helpSupportDesc: 'अक्सर पूछे जाने वाले प्रश्न और सहायता अनुरोध',
    about: 'Campus Life के बारे में',
    aboutDesc: 'Study • Connect • Explore',
    deleteAccount: 'खाता हटाएं',
    deleteAccountDesc: 'अपनी प्रोफ़ाइल और सहेजा गया डेटा स्थायी रूप से हटाएं',
    adminTitle: 'एडमिन पैनल',
    adminDesc: 'विश्वविद्यालय, कोर्स, सिलेबस, अध्ययन सामग्री, छात्र और घोषणाएं प्रबंधित करें।',
    openAdmin: 'एडमिन पैनल खोलें',
    unsavedBanner: 'आपके पास असहेजे गए बदलाव हैं।',
    discard: 'हटाएं',
    saveChanges: 'बदलाव सहेजें',
    readOnlyHint: 'बदलाव करने के लिए "शैक्षणिक विवरण बदलें" पर क्लिक करें।',
    resetNotice: 'असंगत विकल्प स्वचालित रूप से साफ़ कर दिए गए।',
  },
  hinglish: {
    pageTitle: 'Profile aur Account',
    pageSubtitle: 'Apni identity, academic details, alerts aur Campus Life settings manage karein.',
    editProfile: 'Edit Profile',
    logOut: 'Log Out',
    verified: 'Verified Email',
    pendingVerification: 'Verification Pending',
    verifyNow: 'Verify karein',
    profileCompletion: 'Profile Completion',
    allSet: 'Aapki profile poori hai.',
    missingPrefix: 'Baaki fields:',
    academicTitle: 'Academic Information',
    academicSubtitle: 'Subjects, notes, PYQs, syllabus aur exams isi hisaab se filter hote hain.',
    editAcademic: 'Edit Academic Details',
    cancel: 'Cancel',
    saveAcademic: 'Save Academic Details',
    university: 'University',
    college: 'College',
    course: 'Course',
    branch: 'Branch',
    academicYear: 'Academic Year',
    semester: 'Semester',
    notSpecified: 'Not specified',
    notApplicable: 'Not applicable',
    notificationsTitle: 'Notification Preferences',
    notificationsSubtitle: 'Select karein ki aapko kaun-se updates chahiye.',
    saveNotifications: 'Save Preferences',
    notifItems: {
      newMaterials: {
        title: 'New study material uploads',
        desc: 'Aapke semester ke notes, PDFs aur revision files.',
      },
      examAnnouncements: {
        title: 'Examination announcements',
        desc: 'Date sheets, exam notices aur schedule updates.',
      },
      examReminders: {
        title: 'Exam reminders',
        desc: 'PUT aur External Semester Examination (AKTU) se pehle alerts.',
      },
      syllabusUpdates: {
        title: 'Syllabus revisions and updates',
        desc: 'Jab koi naya ya updated syllabus PDF publish ho.',
      },
      collegeAnnouncements: {
        title: 'Important college announcements',
        desc: 'Aapke campus ke official circulars aur notices.',
      },
      admissionAlerts: {
        title: '🎓 Admission Alerts',
        desc: 'Sabhi users ke liye admission notices aur deadlines.',
      },
      importantAnnouncements: {
        title: '📢 Important Announcements',
        desc: 'Major academic aur administrative notices.',
      },
      collegeUpdates: {
        title: '🏫 College Updates',
        desc: 'Campus schedules, holidays aur department notices.',
      },
      eventsActivities: {
        title: '📅 Events & Activities',
        desc: 'Workshops, fests, seminars aur student activities.',
      },
      urgentAlerts: {
        title: '⚠️ Urgent Alerts',
        desc: 'Zaroori ya last-minute emergency notices.',
      },
      notificationSound: {
        title: 'Notification alert sound',
        desc: 'Naya alert aane par halka chime bajayein.',
      },
    },
    settingsTitle: 'Account & Settings',
    settingsSubtitle: 'Security, display, support aur account controls.',
    changePassword: 'Change Password',
    changePasswordDesc: 'Apna login password update karein',
    appearance: 'Appearance',
    language: 'Language',
    privacySecurity: 'Privacy and Security',
    privacySecurityDesc: 'Verification, data isolation aur session info',
    helpSupport: 'Help and Support',
    helpSupportDesc: 'FAQs aur support request bhejein',
    about: 'About Campus Life',
    aboutDesc: 'Study • Connect • Explore',
    deleteAccount: 'Delete Account',
    deleteAccountDesc: 'Apni profile aur saved data permanently delete karein',
    adminTitle: 'Admin Panel',
    adminDesc: 'Universities, courses, syllabi, study materials, students aur announcements manage karein.',
    openAdmin: 'Open Admin Panel',
    unsavedBanner: 'Aapke unsaved changes hain.',
    discard: 'Discard',
    saveChanges: 'Save Changes',
    readOnlyHint: 'Abhi read-only hai. Edit karne ke liye Edit Academic Details dabayein.',
    resetNotice: 'Mismatch selections automatically reset kar diye gaye.',
  },
} as const;
