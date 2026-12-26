package com.example.data.model

import com.example.R

enum class AppearanceMode(val key: String, val label: String, val description: String) {
    LIGHT("light", "Campus Light", "Crisp white cards on soft blue canvas"),
    READING("reading", "Calm Reading", "Softer tinted paper tone for long study sessions"),
    SYSTEM("system", "System Default", "Automatically adapts to device display preference");

    companion object {
        fun fromKey(key: String?): AppearanceMode =
            entries.firstOrNull { it.key == key } ?: LIGHT
    }
}

enum class AppLanguage(val key: String, val label: String) {
    EN("en", "English"),
    HI("hi", "हिन्दी (Hindi)"),
    HINGLISH("hinglish", "Hinglish");

    companion object {
        fun fromKey(key: String?): AppLanguage =
            entries.firstOrNull { it.key == key } ?: EN
    }
}

data class DisplayPreferences(
    val appearance: AppearanceMode = AppearanceMode.LIGHT,
    val compactMode: Boolean = false,
    val reduceMotion: Boolean = false,
    val language: AppLanguage = AppLanguage.EN,
)

enum class GenderOption(val key: String, val label: String) {
    MALE("male", "Male"),
    FEMALE("female", "Female"),
    OTHER("other", "Other"),
    PREFER_NOT_TO_SAY("prefer_not_to_say", "Prefer not to say"),
}

fun welcomeAvatarRes(gender: String?): Int {
    return when (gender?.trim()?.lowercase()) {
        "male", "m", "boy", "man" -> R.drawable.mascot_student_male
        "female", "f", "girl", "woman" -> R.drawable.mascot_student_female
        else -> R.drawable.mascot_student_neutral
    }
}

val APPROVED_EXAM_CODES = listOf("PUT", "EXTERNAL")
val APPROVED_QUESTION_MARKS = listOf(2, 7)

val MATERIAL_TYPE_LABELS = mapOf(
    "class_notes" to "Class Notes",
    "unit_notes" to "Unit-wise Notes",
    "topic_notes" to "Topic-wise Notes",
    "pdf" to "PDFs",
    "syllabus" to "Syllabus",
    "practical_file" to "Practical File",
    "viva" to "Viva Questions",
    "revision" to "Revision Notes",
    "model_paper" to "Model Paper",
)

val ROLE_LABELS = mapOf(
    "super_admin" to "Main Admin",
    "vice_admin" to "Vice Admin",
    "assistant_admin" to "Assistant Admin",
    "university_admin" to "Vice Admin",
    "content_manager" to "Assistant Admin",
    "faculty" to "Assistant Admin",
    "student" to "Student",
)

fun isAdminRole(role: String?): Boolean = role in setOf(
    "super_admin",
    "vice_admin",
    "assistant_admin",
    "university_admin",
    "content_manager",
    "faculty",
)

fun isMainAdminRole(role: String?): Boolean = role == "super_admin"

fun getRoleLabel(role: String?): String = ROLE_LABELS[role] ?: "Student"

data class NotificationFilterTab(val key: String, val label: String)

val NOTIFICATION_FILTER_TABS = listOf(
    NotificationFilterTab("all", "All"),
    NotificationFilterTab("unread", "Unread"),
    NotificationFilterTab("announcements", "Announcements"),
    NotificationFilterTab("exams", "Exams"),
    NotificationFilterTab("college_events", "College Events"),
    NotificationFilterTab("app_updates", "App Updates"),
    NotificationFilterTab("urgent", "Urgent"),
)

fun matchesNotificationFilter(
    filter: String,
    category: String?,
    priority: String?,
    isRead: Boolean,
): Boolean {
    return when (filter) {
        "all", "" -> true
        "unread" -> !isRead
        "announcements" -> category in setOf(
            "important_announcement",
            "academic_notice",
            "new_material",
            "admission_alert",
        )
        "exams" -> category == "exam_schedule"
        "college_events" -> category == "event_activity"
        "app_updates" -> category in setOf(
            "app_update",
            "college_update",
            "college_announcement",
            "syllabus_update",
        )
        "urgent" -> category == "urgent_alert" || priority == "urgent"
        else -> category == filter
    }
}

fun getAnnouncementCategoryLabel(category: String?): String = when (category) {
    "exam_schedule" -> "Examinations"
    "event_activity" -> "College Events"
    "admission_alert" -> "Admissions"
    "college_update", "college_announcement" -> "University Notices"
    "academic_notice", "new_material", "syllabus_update", "assignment", "placement", "scholarship" -> "Academic Updates"
    "app_update" -> "App Updates"
    "urgent_alert" -> "Urgent Alert"
    else -> "Announcements"
}

data class ProfileCompletionResult(
    val percent: Int,
    val completedCount: Int,
    val totalCount: Int,
    val missingLabels: List<String>,
)

data class ProfileCopy(
    val pageTitle: String,
    val pageSubtitle: String,
    val editProfile: String,
    val logOut: String,
    val verifiedEmail: String,
    val pendingVerification: String,
    val profileCompletion: String,
    val allSet: String,
    val missingPrefix: String,
    val academicTitle: String,
    val academicSubtitle: String,
    val editAcademic: String,
    val notificationsTitle: String,
    val notificationsSubtitle: String,
    val settingsTitle: String,
    val settingsSubtitle: String,
    val adminTitle: String,
    val adminDesc: String,
    val openAdmin: String,
    val saveChanges: String,
    val cancel: String,
)

fun getProfileCopy(language: AppLanguage): ProfileCopy = when (language) {
    AppLanguage.HI -> ProfileCopy(
        pageTitle = "प्रोफ़ाइल और खाता",
        pageSubtitle = "अपनी पहचान, शैक्षणिक विवरण, सूचनाएं और प्राथमिकताएं प्रबंधित करें।",
        editProfile = "प्रोफ़ाइल संपादित करें",
        logOut = "लॉग आउट",
        verifiedEmail = "सत्यापित ईमेल",
        pendingVerification = "सत्यापन लंबित",
        profileCompletion = "प्रोफ़ाइल पूर्णता",
        allSet = "आपकी प्रोफ़ाइल पूरी हो चुकी है।",
        missingPrefix = "बाकी विवरण:",
        academicTitle = "शैक्षणिक जानकारी",
        academicSubtitle = "विषय, नोट्स, PYQs, सिलेबस और परीक्षाएं इसके अनुसार फ़िल्टर होती हैं।",
        editAcademic = "शैक्षणिक विवरण बदलें",
        notificationsTitle = "सूचना प्राथमिकताएं",
        notificationsSubtitle = "चुनें कि आप कौन-से Campus Life अपडेट पाना चाहते हैं।",
        settingsTitle = "खाता और सेटिंग्स",
        settingsSubtitle = "सुरक्षा, डिस्प्ले, सहायता और खाता नियंत्रण।",
        adminTitle = "एडमिन पैनल",
        adminDesc = "विश्वविद्यालय, कोर्स, सिलेबस, नोट्स, छात्र और घोषणाएं प्रबंधित करें।",
        openAdmin = "एडमिन पैनल खोलें",
        saveChanges = "बदलाव सहेजें",
        cancel = "रद्द करें",
    )
    AppLanguage.HINGLISH -> ProfileCopy(
        pageTitle = "Profile aur Account",
        pageSubtitle = "Apni identity, academic details, alerts aur Campus Life settings manage karein.",
        editProfile = "Edit Profile",
        logOut = "Log Out",
        verifiedEmail = "Verified Email",
        pendingVerification = "Verification Pending",
        profileCompletion = "Profile Completion",
        allSet = "Aapki profile poori hai.",
        missingPrefix = "Baaki fields:",
        academicTitle = "Academic Information",
        academicSubtitle = "Subjects, notes, PYQs, syllabus aur exams isi hisaab se filter hote hain.",
        editAcademic = "Edit Academic Details",
        notificationsTitle = "Notification Preferences",
        notificationsSubtitle = "Select karein ki aapko kaun-se updates chahiye.",
        settingsTitle = "Account & Settings",
        settingsSubtitle = "Security, display, support aur account controls.",
        adminTitle = "Admin Panel",
        adminDesc = "Universities, courses, syllabi, study materials, students aur notices manage karein.",
        openAdmin = "Open Admin Panel",
        saveChanges = "Save Changes",
        cancel = "Cancel",
    )
    AppLanguage.EN -> ProfileCopy(
        pageTitle = "Profile & Account",
        pageSubtitle = "Manage your identity, academic scope, alerts, and Campus Life preferences.",
        editProfile = "Edit Profile",
        logOut = "Log Out",
        verifiedEmail = "Verified Email",
        pendingVerification = "Verification Pending",
        profileCompletion = "Profile Completion",
        allSet = "Your profile is complete.",
        missingPrefix = "Still missing:",
        academicTitle = "Academic Information",
        academicSubtitle = "Used to filter subjects, notes, PYQs, syllabus, and exams.",
        editAcademic = "Edit Academic Details",
        notificationsTitle = "Notification Preferences",
        notificationsSubtitle = "Choose which Campus Life updates you want to receive.",
        settingsTitle = "Account & Settings",
        settingsSubtitle = "Security, display, support, and account controls.",
        adminTitle = "Admin Panel",
        adminDesc = "Manage universities, courses, syllabi, study materials, students, and announcements.",
        openAdmin = "Open Admin Panel",
        saveChanges = "Save Changes",
        cancel = "Cancel",
    )
}
