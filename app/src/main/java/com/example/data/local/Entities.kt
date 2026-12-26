package com.example.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "universities")
data class UniversityEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val shortName: String,
    val code: String,
    val city: String = "",
    val state: String = "",
)

@Entity(tableName = "colleges")
data class CollegeEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val universityId: Long,
    val name: String,
    val shortName: String = "",
    val code: String,
    val city: String = "",
)

@Entity(tableName = "courses")
data class CourseEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val universityId: Long,
    val name: String,
    val shortName: String,
    val code: String,
    val durationYears: Int = 4,
    val totalSemesters: Int = 8,
    val hasBranches: Boolean = true,
)

@Entity(tableName = "branches")
data class BranchEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val courseId: Long,
    val name: String,
    val shortName: String,
    val code: String,
)

@Entity(tableName = "academic_years")
data class AcademicYearEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val courseId: Long,
    val yearNumber: Int,
    val label: String,
)

@Entity(tableName = "semesters")
data class SemesterEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val courseId: Long,
    val academicYearId: Long,
    val semesterNumber: Int,
    val label: String,
)

@Entity(tableName = "subjects")
data class SubjectEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val universityId: Long,
    val courseId: Long,
    val branchId: Long? = null,
    val semesterId: Long,
    val name: String,
    val code: String,
    val credits: Int = 4,
    val isSharedFirstYear: Boolean = false,
    val description: String = "",
)

@Entity(tableName = "units")
data class UnitEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val subjectId: Long,
    val unitNumber: Int,
    val title: String,
    val description: String = "",
)

@Entity(tableName = "topics")
data class TopicEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val unitId: Long,
    val title: String,
    val orderIndex: Int = 1,
)

@Entity(
    tableName = "users",
    indices = [Index(value = ["email"], unique = true)],
)
data class UserProfileEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val email: String,
    val username: String = "",
    val passwordHash: String,
    val passwordSalt: String,
    val fullName: String,
    val gender: String? = null,
    val role: String = "student", // super_admin | vice_admin | assistant_admin | student
    val emailVerified: Boolean = true,
    val onboardingCompleted: Boolean = false,
    val universityId: Long? = null,
    val collegeId: Long? = null,
    val courseId: Long? = null,
    val branchId: Long? = null,
    val academicYearId: Long? = null,
    val semesterId: Long? = null,
    val academicSession: String = "2025-26",
    // Notification preferences
    val prefNewMaterials: Boolean = true,
    val prefExamAnnouncements: Boolean = true,
    val prefExamReminders: Boolean = true,
    val prefSyllabusUpdates: Boolean = true,
    val prefAdmissionAlerts: Boolean = true,
    val prefImportantAnnouncements: Boolean = true,
    val prefCollegeUpdates: Boolean = true,
    val prefEventsActivities: Boolean = true,
    val prefUrgentAlerts: Boolean = true,
    val prefNotificationSound: Boolean = true,
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "examination_types")
data class ExaminationTypeEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val universityId: Long,
    val name: String,
    val code: String, // PUT | EXTERNAL
    val description: String = "",
    val sortOrder: Int = 1,
)

@Entity(tableName = "exam_coverage")
data class ExamCoverageEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val examinationTypeId: Long,
    val subjectId: Long,
    val subjectName: String,
    val subjectCode: String,
    val examDate: String? = null, // yyyy-MM-dd
    val examTime: String? = null,
    val durationMinutes: Int? = null,
    val notes: String = "",
)

@Entity(tableName = "study_materials")
data class StudyMaterialEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val description: String = "",
    val materialType: String, // class_notes | unit_notes | topic_notes | pdf | syllabus | revision | model_paper
    val universityId: Long,
    val courseId: Long,
    val branchId: Long? = null,
    val academicYearId: Long? = null,
    val semesterId: Long? = null,
    val subjectId: Long? = null,
    val unitNumber: Int? = null,
    val examTypeCode: String? = null, // PUT | EXTERNAL | null
    val subjectName: String = "",
    val subjectCode: String = "",
    val semesterLabel: String = "",
    val yearLabel: String = "",
    val contentBody: String = "",
    val fileName: String = "",
    val fileSizeLabel: String = "1.4 MB",
    val publicationStatus: String = "published",
    val downloadCount: Int = 0,
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "important_questions")
data class ImportantQuestionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val universityId: Long,
    val courseId: Long,
    val branchId: Long? = null,
    val semesterId: Long,
    val subjectId: Long,
    val subjectName: String = "",
    val subjectCode: String = "",
    val unitNumber: Int? = null,
    val unitTitle: String = "",
    val questionText: String,
    val marks: Int, // Strictly 2 or 7
    val difficulty: String = "medium", // easy | medium | hard
    val askedInYears: String = "",
    val answerText: String = "",
    val explanation: String = "",
    val publicationStatus: String = "published",
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "pyqs")
data class PyqEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val universityId: Long,
    val courseId: Long,
    val branchId: Long? = null,
    val semesterId: Long,
    val subjectId: Long,
    val subjectName: String = "",
    val subjectCode: String = "",
    val semesterLabel: String = "",
    val examTypeCode: String = "EXTERNAL", // PUT | EXTERNAL
    val examTypeName: String = "External Semester Examination (AKTU)",
    val examYear: Int,
    val academicSession: String,
    val fileName: String = "",
    val fileSizeLabel: String = "2.1 MB",
    val contentBody: String = "",
    val publicationStatus: String = "published",
    val downloadCount: Int = 0,
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "announcements")
data class AnnouncementEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val body: String,
    val category: String = "important_announcement",
    val priority: String = "normal", // normal | important | urgent
    val isPinned: Boolean = false,
    val sendToAllUsers: Boolean = true,
    val senderRole: String = "super_admin",
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "notifications")
data class NotificationEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val userId: Long,
    val announcementId: Long? = null,
    val title: String,
    val message: String,
    val category: String = "important_announcement",
    val priority: String = "normal",
    val senderRole: String = "super_admin",
    val isRead: Boolean = false,
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(
    tableName = "saved_materials",
    primaryKeys = ["userId", "materialId"],
)
data class SavedMaterialEntity(
    val userId: Long,
    val materialId: Long,
    val savedAt: Long = System.currentTimeMillis(),
)

@Entity(
    tableName = "bookmarked_questions",
    primaryKeys = ["userId", "questionId"],
)
data class BookmarkedQuestionEntity(
    val userId: Long,
    val questionId: Long,
    val savedAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "recently_viewed")
data class RecentlyViewedEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val userId: Long,
    val itemType: String, // material | pyq
    val itemId: Long,
    val title: String,
    val subjectCode: String = "",
    val viewedAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "content_reports")
data class ContentReportEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val reporterName: String,
    val itemType: String, // material | pyq
    val itemId: Long,
    val itemTitle: String,
    val reason: String,
    val status: String = "open", // open | resolved | dismissed
    val createdAt: Long = System.currentTimeMillis(),
)
