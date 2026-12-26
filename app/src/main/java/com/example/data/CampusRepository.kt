package com.example.data

import com.example.data.local.*
import com.example.data.model.DisplayPreferences
import com.example.data.model.ProfileCompletionResult
import com.example.data.model.isAdminRole
import kotlinx.coroutines.flow.*

class CampusRepository(
    val dao: CampusDao,
    val prefs: PreferencesStore,
) {
    val activeUserId: Flow<Long?> = prefs.activeUserId
    val displayPreferences: Flow<DisplayPreferences> = prefs.displayPreferences
    val pushEnabled: Flow<Boolean> = prefs.pushEnabled

    val universities = dao.observeUniversities()
    val colleges = dao.observeColleges()
    val courses = dao.observeCourses()
    val branches = dao.observeBranches()
    val academicYears = dao.observeAcademicYears()
    val semesters = dao.observeSemesters()
    val subjects = dao.observeSubjects()
    val units = dao.observeUnits()
    val topics = dao.observeTopics()
    val examinationTypes = dao.observeExaminationTypes()
    val examCoverage = dao.observeExamCoverage()
    val materials = dao.observeMaterials()
    val questions = dao.observeQuestions()
    val pyqs = dao.observePyqs()
    val announcements = dao.observeAnnouncements()
    val reports = dao.observeReports()
    val allUsers = dao.observeAllUsers()

    suspend fun ensureSeeded() {
        SeedData.ensureSeeded(dao)
    }

    suspend fun login(identifier: String, password: String): Result<UserProfileEntity> {
        val clean = identifier.trim()
        if (clean.isEmpty() || password.isEmpty()) {
            return Result.failure(IllegalArgumentException("Please enter your email/username and password."))
        }
        val user = dao.findUserByIdentifier(clean)
            ?: return Result.failure(IllegalArgumentException("No account found with that email or username."))
        if (!PasswordHasher.verify(password, user.passwordSalt, user.passwordHash)) {
            return Result.failure(IllegalArgumentException("Incorrect password. Please try again."))
        }
        prefs.setActiveUserId(user.id)
        return Result.success(user)
    }

    suspend fun register(
        fullName: String,
        username: String,
        email: String,
        password: String,
    ): Result<UserProfileEntity> {
        val cleanEmail = email.trim().lowercase()
        val cleanName = fullName.trim()
        if (cleanName.length < 2) {
            return Result.failure(IllegalArgumentException("Please enter your full name."))
        }
        if (!cleanEmail.contains("@")) {
            return Result.failure(IllegalArgumentException("Please enter a valid email address."))
        }
        if (password.length < 6) {
            return Result.failure(IllegalArgumentException("Password must be at least 6 characters long."))
        }
        if (dao.findUserByIdentifier(cleanEmail) != null) {
            return Result.failure(IllegalArgumentException("An account with this email already exists."))
        }
        val salt = PasswordHasher.generateSalt()
        val entity = UserProfileEntity(
            email = cleanEmail,
            username = username.trim().ifEmpty { cleanEmail.substringBefore("@") },
            passwordHash = PasswordHasher.hash(password, salt),
            passwordSalt = salt,
            fullName = cleanName,
            role = "student",
            emailVerified = false,
            onboardingCompleted = false,
        )
        val id = dao.insertUser(entity)
        val saved = entity.copy(id = id)
        prefs.setActiveUserId(id)
        return Result.success(saved)
    }

    suspend fun logout() {
        prefs.setActiveUserId(null)
    }

    suspend fun updateUser(user: UserProfileEntity) {
        dao.updateUser(user)
    }

    suspend fun changePassword(userId: Long, currentPassword: String, newPassword: String): Result<Unit> {
        val user = dao.getUserById(userId)
            ?: return Result.failure(IllegalStateException("Account not found."))
        if (!PasswordHasher.verify(currentPassword, user.passwordSalt, user.passwordHash)) {
            return Result.failure(IllegalArgumentException("Current password is incorrect."))
        }
        if (newPassword.length < 6) {
            return Result.failure(IllegalArgumentException("New password must be at least 6 characters."))
        }
        val newSalt = PasswordHasher.generateSalt()
        dao.updateUser(
            user.copy(
                passwordSalt = newSalt,
                passwordHash = PasswordHasher.hash(newPassword, newSalt),
            ),
        )
        return Result.success(Unit)
    }

    suspend fun deleteAccount(userId: Long) {
        dao.deleteUserById(userId)
        prefs.setActiveUserId(null)
    }

    suspend fun toggleSaveMaterial(userId: Long, materialId: Long): Boolean {
        val exists = dao.isMaterialSaved(userId, materialId) > 0
        if (exists) {
            dao.unsaveMaterial(userId, materialId)
            return false
        } else {
            dao.saveMaterial(SavedMaterialEntity(userId = userId, materialId = materialId))
            return true
        }
    }

    suspend fun toggleBookmarkQuestion(userId: Long, questionId: Long): Boolean {
        val exists = dao.isQuestionBookmarked(userId, questionId) > 0
        if (exists) {
            dao.unbookmarkQuestion(userId, questionId)
            return false
        } else {
            dao.bookmarkQuestion(BookmarkedQuestionEntity(userId = userId, questionId = questionId))
            return true
        }
    }

    suspend fun recordRecentView(
        userId: Long,
        itemType: String,
        itemId: Long,
        title: String,
        subjectCode: String,
    ) {
        dao.removeRecentlyViewedDuplicate(userId, itemType, itemId)
        dao.insertRecentlyViewed(
            RecentlyViewedEntity(
                userId = userId,
                itemType = itemType,
                itemId = itemId,
                title = title,
                subjectCode = subjectCode,
                viewedAt = System.currentTimeMillis(),
            ),
        )
    }

    suspend fun recordMaterialDownload(id: Long) = dao.incrementMaterialDownloads(id)
    suspend fun recordPyqDownload(id: Long) = dao.incrementPyqDownloads(id)

    suspend fun submitReport(
        reporterName: String,
        itemType: String,
        itemId: Long,
        itemTitle: String,
        reason: String,
    ) {
        dao.insertReport(
            ContentReportEntity(
                reporterName = reporterName,
                itemType = itemType,
                itemId = itemId,
                itemTitle = itemTitle,
                reason = reason.trim(),
            ),
        )
    }

    suspend fun publishAnnouncementAndNotify(
        title: String,
        body: String,
        category: String,
        priority: String,
        senderRole: String,
        isPinned: Boolean = false,
    ) {
        val now = System.currentTimeMillis()
        val annId = dao.insertAnnouncement(
            AnnouncementEntity(
                title = title.trim(),
                body = body.trim(),
                category = category,
                priority = priority,
                isPinned = isPinned,
                senderRole = senderRole,
                createdAt = now,
            ),
        )
        // Fan out in-app notification to all local users
        val users = dao.observeAllUsers().first()
        users.forEach { u ->
            dao.insertNotification(
                NotificationEntity(
                    userId = u.id,
                    announcementId = annId,
                    title = title.trim(),
                    message = body.trim().take(120),
                    category = category,
                    priority = priority,
                    senderRole = senderRole,
                    isRead = false,
                    createdAt = now,
                ),
            )
        }
    }

    fun computeProfileCompletion(
        user: UserProfileEntity?,
        courses: List<CourseEntity>,
    ): ProfileCompletionResult {
        if (user == null) {
            return ProfileCompletionResult(0, 0, 8, emptyList())
        }
        val course = courses.firstOrNull { it.id == user.courseId }
        val checks = mutableListOf(
            "Full Name" to (user.fullName.trim().length >= 2),
            "Verified Email" to user.emailVerified,
            "University" to (user.universityId != null),
            "College" to (user.collegeId != null),
            "Course" to (user.courseId != null),
        )
        if (course?.hasBranches != false) {
            checks += "Branch" to (user.branchId != null)
        }
        checks += "Academic Year" to (user.academicYearId != null)
        checks += "Semester" to (user.semesterId != null)
        val completed = checks.count { it.second }
        val total = checks.size
        val percent = if (total > 0) (completed * 100) / total else 0
        val missing = checks.filterNot { it.second }.map { it.first }
        return ProfileCompletionResult(percent, completed, total, missing)
    }

    fun hasCompleteAcademicProfile(
        user: UserProfileEntity?,
        courses: List<CourseEntity>,
    ): Boolean {
        if (user == null) return false
        if (user.universityId == null || user.courseId == null || user.academicYearId == null || user.semesterId == null) {
            return false
        }
        val course = courses.firstOrNull { it.id == user.courseId }
        if (course?.hasBranches == true && user.branchId == null) return false
        return true
    }

    fun canAccessAdmin(user: UserProfileEntity?): Boolean = isAdminRole(user?.role)
}
