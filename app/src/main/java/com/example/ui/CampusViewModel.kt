package com.example.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.data.CampusRepository
import com.example.data.local.*
import com.example.data.model.APPROVED_EXAM_CODES
import com.example.data.model.APPROVED_QUESTION_MARKS
import com.example.data.model.AppLanguage
import com.example.data.model.AppearanceMode
import com.example.data.model.DisplayPreferences
import com.example.data.model.isAdminRole
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

data class CampusUiState(
    val initialized: Boolean = false,
    val activeUser: UserProfileEntity? = null,
    val displayPreferences: DisplayPreferences = DisplayPreferences(),
    val pushEnabled: Boolean = false,
    val toastMessage: String? = null,
    val universities: List<UniversityEntity> = emptyList(),
    val colleges: List<CollegeEntity> = emptyList(),
    val courses: List<CourseEntity> = emptyList(),
    val branches: List<BranchEntity> = emptyList(),
    val academicYears: List<AcademicYearEntity> = emptyList(),
    val semesters: List<SemesterEntity> = emptyList(),
    val subjects: List<SubjectEntity> = emptyList(),
    val units: List<UnitEntity> = emptyList(),
    val topics: List<TopicEntity> = emptyList(),
    val examinationTypes: List<ExaminationTypeEntity> = emptyList(),
    val examCoverage: List<ExamCoverageEntity> = emptyList(),
    val materials: List<StudyMaterialEntity> = emptyList(),
    val questions: List<ImportantQuestionEntity> = emptyList(),
    val pyqs: List<PyqEntity> = emptyList(),
    val announcements: List<AnnouncementEntity> = emptyList(),
    val notifications: List<NotificationEntity> = emptyList(),
    val savedMaterialIds: Set<Long> = emptySet(),
    val bookmarkedQuestionIds: Set<Long> = emptySet(),
    val recentlyViewed: List<RecentlyViewedEntity> = emptyList(),
    val reports: List<ContentReportEntity> = emptyList(),
    val allUsers: List<UserProfileEntity> = emptyList(),
) {
    val unreadNotificationCount: Int
        get() = notifications.count { !it.isRead }

    val isAdmin: Boolean
        get() = isAdminRole(activeUser?.role)

    val activeUniversity: UniversityEntity?
        get() = universities.firstOrNull { it.id == activeUser?.universityId }

    val activeCollege: CollegeEntity?
        get() = colleges.firstOrNull { it.id == activeUser?.collegeId }

    val activeCourse: CourseEntity?
        get() = courses.firstOrNull { it.id == activeUser?.courseId }

    val activeBranch: BranchEntity?
        get() = branches.firstOrNull { it.id == activeUser?.branchId }

    val activeYear: AcademicYearEntity?
        get() = academicYears.firstOrNull { it.id == activeUser?.academicYearId }

    val activeSemester: SemesterEntity?
        get() = semesters.firstOrNull { it.id == activeUser?.semesterId }

    val collegeLabel: String
        get() = activeCollege?.shortName?.takeIf { it.isNotBlank() }
            ?: activeCollege?.name
            ?: activeUniversity?.shortName
            ?: "Student Portal"

    val academicLine: String
        get() {
            val parts = listOfNotNull(
                activeCourse?.shortName,
                activeBranch?.shortName,
                activeSemester?.label,
            )
            return if (parts.isEmpty()) "Set up your academic profile" else parts.joinToString(" • ")
        }
}

@OptIn(ExperimentalCoroutinesApi::class)
class CampusViewModel(
    val repository: CampusRepository,
) : ViewModel() {

    private val _toast = MutableStateFlow<String?>(null)
    private val _initialized = MutableStateFlow(false)

    private val activeUserFlow: Flow<UserProfileEntity?> = repository.activeUserId.flatMapLatest { id ->
        if (id == null) flowOf(null) else repository.dao.observeUserById(id)
    }

    private val notificationsFlow: Flow<List<NotificationEntity>> = repository.activeUserId.flatMapLatest { id ->
        if (id == null) flowOf(emptyList()) else repository.dao.observeNotificationsForUser(id)
    }

    private val savedMaterialsFlow: Flow<Set<Long>> = repository.activeUserId.flatMapLatest { id ->
        if (id == null) flowOf(emptySet())
        else repository.dao.observeSavedMaterials(id).map { list -> list.map { it.materialId }.toSet() }
    }

    private val bookmarkedQuestionsFlow: Flow<Set<Long>> = repository.activeUserId.flatMapLatest { id ->
        if (id == null) flowOf(emptySet())
        else repository.dao.observeBookmarkedQuestions(id).map { list -> list.map { it.questionId }.toSet() }
    }

    private val recentlyViewedFlow: Flow<List<RecentlyViewedEntity>> = repository.activeUserId.flatMapLatest { id ->
        if (id == null) flowOf(emptyList()) else repository.dao.observeRecentlyViewed(id)
    }

    private data class CoreMeta(
        val initialized: Boolean,
        val user: UserProfileEntity?,
        val display: DisplayPreferences,
        val pushEnabled: Boolean,
        val toast: String?,
    )

    private data class HierarchyBundle(
        val universities: List<UniversityEntity>,
        val colleges: List<CollegeEntity>,
        val courses: List<CourseEntity>,
        val branches: List<BranchEntity>,
        val years: List<AcademicYearEntity>,
        val semesters: List<SemesterEntity>,
        val subjects: List<SubjectEntity>,
        val units: List<UnitEntity>,
        val topics: List<TopicEntity>,
    )

    private data class ContentBundle(
        val examTypes: List<ExaminationTypeEntity>,
        val examCoverage: List<ExamCoverageEntity>,
        val materials: List<StudyMaterialEntity>,
        val questions: List<ImportantQuestionEntity>,
        val pyqs: List<PyqEntity>,
        val announcements: List<AnnouncementEntity>,
    )

    private data class UserDataBundle(
        val notifications: List<NotificationEntity>,
        val savedMaterialIds: Set<Long>,
        val bookmarkedQuestionIds: Set<Long>,
        val recentlyViewed: List<RecentlyViewedEntity>,
        val reports: List<ContentReportEntity>,
        val allUsers: List<UserProfileEntity>,
    )

    private val coreFlow = combine(
        _initialized,
        activeUserFlow,
        repository.displayPreferences,
        repository.pushEnabled,
        _toast,
    ) { init, user, display, push, toast ->
        CoreMeta(init, user, display, push, toast)
    }

    private val hierarchyA = combine(
        repository.universities,
        repository.colleges,
        repository.courses,
        repository.branches,
        repository.academicYears,
    ) { u, col, cr, br, yr ->
        listOf(u, col, cr, br, yr)
    }

    @Suppress("UNCHECKED_CAST")
    private val hierarchyFlow = combine(
        hierarchyA,
        repository.semesters,
        repository.subjects,
        repository.units,
        repository.topics,
    ) { a, sem, sub, unit, top ->
        HierarchyBundle(
            universities = a[0] as List<UniversityEntity>,
            colleges = a[1] as List<CollegeEntity>,
            courses = a[2] as List<CourseEntity>,
            branches = a[3] as List<BranchEntity>,
            years = a[4] as List<AcademicYearEntity>,
            semesters = sem,
            subjects = sub,
            units = unit,
            topics = top,
        )
    }

    private val contentA = combine(
        repository.examinationTypes,
        repository.examCoverage,
        repository.materials,
    ) { et, ec, m -> Triple(et, ec, m) }

    private val contentB = combine(
        repository.questions,
        repository.pyqs,
        repository.announcements,
    ) { q, p, a -> Triple(q, p, a) }

    private val contentFlow = combine(contentA, contentB) { a, b ->
        ContentBundle(
            examTypes = a.first,
            examCoverage = a.second,
            materials = a.third,
            questions = b.first,
            pyqs = b.second,
            announcements = b.third,
        )
    }

    private val userDataA = combine(
        notificationsFlow,
        savedMaterialsFlow,
        bookmarkedQuestionsFlow,
    ) { n, s, b -> Triple(n, s, b) }

    private val userDataB = combine(
        recentlyViewedFlow,
        repository.reports,
        repository.allUsers,
    ) { r, rep, u -> Triple(r, rep, u) }

    private val userDataFlow = combine(userDataA, userDataB) { a, b ->
        UserDataBundle(
            notifications = a.first,
            savedMaterialIds = a.second,
            bookmarkedQuestionIds = a.third,
            recentlyViewed = b.first,
            reports = b.second,
            allUsers = b.third,
        )
    }

    val uiState: StateFlow<CampusUiState> = combine(
        coreFlow,
        hierarchyFlow,
        contentFlow,
        userDataFlow,
    ) { core, h, c, u ->
        CampusUiState(
            initialized = core.initialized,
            activeUser = core.user,
            displayPreferences = core.display,
            pushEnabled = core.pushEnabled,
            toastMessage = core.toast,
            universities = h.universities,
            colleges = h.colleges,
            courses = h.courses,
            branches = h.branches,
            academicYears = h.years,
            semesters = h.semesters,
            subjects = h.subjects,
            units = h.units,
            topics = h.topics,
            examinationTypes = c.examTypes,
            examCoverage = c.examCoverage,
            materials = c.materials,
            questions = c.questions,
            pyqs = c.pyqs,
            announcements = c.announcements,
            notifications = u.notifications,
            savedMaterialIds = u.savedMaterialIds,
            bookmarkedQuestionIds = u.bookmarkedQuestionIds,
            recentlyViewed = u.recentlyViewed,
            reports = u.reports,
            allUsers = u.allUsers,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = CampusUiState(),
    )

    init {
        viewModelScope.launch {
            repository.ensureSeeded()
            _initialized.value = true
        }
    }

    fun showToast(message: String) {
        _toast.value = message
    }

    fun clearToast() {
        _toast.value = null
    }

    // Auth Actions
    fun login(
        identifier: String,
        password: String,
        onSuccess: (UserProfileEntity) -> Unit,
        onError: (String) -> Unit,
    ) {
        viewModelScope.launch {
            repository.login(identifier, password)
                .onSuccess { user ->
                    showToast("Welcome back, ${user.fullName.substringBefore(" ")}!")
                    onSuccess(user)
                }
                .onFailure { onError(it.message ?: "Unable to sign in.") }
        }
    }

    fun register(
        fullName: String,
        username: String,
        email: String,
        password: String,
        onSuccess: (UserProfileEntity) -> Unit,
        onError: (String) -> Unit,
    ) {
        viewModelScope.launch {
            repository.register(fullName, username, email, password)
                .onSuccess { user ->
                    showToast("Account created! Let's personalize your campus.")
                    onSuccess(user)
                }
                .onFailure { onError(it.message ?: "Unable to create account.") }
        }
    }

    fun logout(onComplete: () -> Unit = {}) {
        viewModelScope.launch {
            repository.logout()
            showToast("Signed out of Campus Life.")
            onComplete()
        }
    }

    fun completeOnboarding(
        universityId: Long,
        collegeId: Long?,
        courseId: Long,
        branchId: Long?,
        academicYearId: Long,
        semesterId: Long,
        fullName: String,
        gender: String?,
        academicSession: String,
        onComplete: () -> Unit,
    ) {
        val current = uiState.value.activeUser ?: return
        viewModelScope.launch {
            repository.updateUser(
                current.copy(
                    universityId = universityId,
                    collegeId = collegeId,
                    courseId = courseId,
                    branchId = branchId,
                    academicYearId = academicYearId,
                    semesterId = semesterId,
                    fullName = fullName.trim().ifEmpty { current.fullName },
                    gender = gender,
                    academicSession = academicSession.trim().ifEmpty { "2025-26" },
                    onboardingCompleted = true,
                ),
            )
            showToast("Academic profile saved!")
            onComplete()
        }
    }

    fun updateProfile(updated: UserProfileEntity, toast: String = "Profile updated.") {
        viewModelScope.launch {
            repository.updateUser(updated)
            showToast(toast)
        }
    }

    fun verifyEmailLocally() {
        val current = uiState.value.activeUser ?: return
        updateProfile(current.copy(emailVerified = true), "Email verified locally.")
    }

    fun changePassword(
        currentPassword: String,
        newPassword: String,
        onSuccess: () -> Unit,
        onError: (String) -> Unit,
    ) {
        val userId = uiState.value.activeUser?.id ?: return
        viewModelScope.launch {
            repository.changePassword(userId, currentPassword, newPassword)
                .onSuccess {
                    showToast("Password updated successfully.")
                    onSuccess()
                }
                .onFailure { onError(it.message ?: "Failed to update password.") }
        }
    }

    fun deleteAccount(onComplete: () -> Unit) {
        val userId = uiState.value.activeUser?.id ?: return
        viewModelScope.launch {
            repository.deleteAccount(userId)
            showToast("Account removed from this device.")
            onComplete()
        }
    }

    // Preferences
    fun setAppearance(mode: AppearanceMode) {
        viewModelScope.launch {
            val next = uiState.value.displayPreferences.copy(appearance = mode)
            repository.prefs.saveDisplayPreferences(next)
        }
    }

    fun setLanguage(language: AppLanguage) {
        viewModelScope.launch {
            val next = uiState.value.displayPreferences.copy(language = language)
            repository.prefs.saveDisplayPreferences(next)
        }
    }

    fun setCompactMode(enabled: Boolean) {
        viewModelScope.launch {
            val next = uiState.value.displayPreferences.copy(compactMode = enabled)
            repository.prefs.saveDisplayPreferences(next)
        }
    }

    fun setReduceMotion(enabled: Boolean) {
        viewModelScope.launch {
            val next = uiState.value.displayPreferences.copy(reduceMotion = enabled)
            repository.prefs.saveDisplayPreferences(next)
        }
    }

    fun setPushEnabled(enabled: Boolean) {
        viewModelScope.launch {
            repository.prefs.setPushEnabled(enabled)
            showToast(if (enabled) "Device alerts preference enabled." else "Device alerts paused.")
        }
    }

    // Student Study Actions
    fun toggleSaveMaterial(materialId: Long) {
        val userId = uiState.value.activeUser?.id ?: return
        viewModelScope.launch {
            val saved = repository.toggleSaveMaterial(userId, materialId)
            showToast(if (saved) "Saved to your library." else "Removed from saved materials.")
        }
    }

    fun toggleBookmarkQuestion(questionId: Long) {
        val userId = uiState.value.activeUser?.id ?: return
        viewModelScope.launch {
            val bookmarked = repository.toggleBookmarkQuestion(userId, questionId)
            showToast(if (bookmarked) "Question bookmarked." else "Bookmark removed.")
        }
    }

    fun recordRecentView(itemType: String, itemId: Long, title: String, subjectCode: String) {
        val userId = uiState.value.activeUser?.id ?: return
        viewModelScope.launch {
            repository.recordRecentView(userId, itemType, itemId, title, subjectCode)
        }
    }

    fun recordMaterialDownload(id: Long, title: String) {
        viewModelScope.launch {
            repository.recordMaterialDownload(id)
            showToast("Downloaded \"$title\" (offline copy recorded).")
        }
    }

    fun recordPyqDownload(id: Long, title: String) {
        viewModelScope.launch {
            repository.recordPyqDownload(id)
            showToast("Downloaded \"$title\" (offline copy recorded).")
        }
    }

    fun submitReport(itemType: String, itemId: Long, itemTitle: String, reason: String) {
        val reporter = uiState.value.activeUser?.fullName ?: "Student"
        if (reason.trim().length < 5) {
            showToast("Please describe the issue briefly.")
            return
        }
        viewModelScope.launch {
            repository.submitReport(reporter, itemType, itemId, itemTitle, reason)
            showToast("Report submitted for admin review.")
        }
    }

    // Notifications
    fun markNotificationRead(id: Long) {
        viewModelScope.launch { repository.dao.markNotificationRead(id) }
    }

    fun markAllNotificationsRead() {
        val userId = uiState.value.activeUser?.id ?: return
        viewModelScope.launch {
            repository.dao.markAllNotificationsRead(userId)
            showToast("All notifications marked as read.")
        }
    }

    fun deleteNotification(id: Long) {
        viewModelScope.launch {
            repository.dao.deleteNotificationById(id)
            showToast("Notification deleted.")
        }
    }

    // Admin CRUD
    fun addMaterial(
        title: String,
        description: String,
        materialType: String,
        subject: SubjectEntity,
        unitNumber: Int?,
        examTypeCode: String?,
        contentBody: String,
    ) {
        val state = uiState.value
        val sem = state.semesters.firstOrNull { it.id == subject.semesterId }
        val yr = state.academicYears.firstOrNull { it.id == sem?.academicYearId }
        val safeExamCode = examTypeCode?.takeIf { it in APPROVED_EXAM_CODES }
        viewModelScope.launch {
            repository.dao.insertMaterial(
                StudyMaterialEntity(
                    title = title.trim(),
                    description = description.trim(),
                    materialType = materialType,
                    universityId = subject.universityId,
                    courseId = subject.courseId,
                    branchId = subject.branchId,
                    academicYearId = sem?.academicYearId,
                    semesterId = subject.semesterId,
                    subjectId = subject.id,
                    unitNumber = unitNumber,
                    examTypeCode = safeExamCode,
                    subjectName = subject.name,
                    subjectCode = subject.code,
                    semesterLabel = sem?.label ?: "",
                    yearLabel = yr?.label ?: "",
                    contentBody = contentBody.trim().ifEmpty { description.trim() },
                    fileName = "${subject.code}_${materialType}.pdf",
                    fileSizeLabel = "1.2 MB",
                ),
            )
            showToast("Material published.")
        }
    }

    fun deleteMaterial(id: Long) {
        viewModelScope.launch {
            repository.dao.deleteMaterialById(id)
            showToast("Material removed.")
        }
    }

    fun addQuestion(
        subject: SubjectEntity,
        questionText: String,
        marks: Int,
        difficulty: String,
        unitNumber: Int?,
        askedInYears: String,
        answerText: String,
        explanation: String,
    ) {
        val validMarks = if (marks in APPROVED_QUESTION_MARKS) marks else 2
        viewModelScope.launch {
            repository.dao.insertQuestion(
                ImportantQuestionEntity(
                    universityId = subject.universityId,
                    courseId = subject.courseId,
                    branchId = subject.branchId,
                    semesterId = subject.semesterId,
                    subjectId = subject.id,
                    subjectName = subject.name,
                    subjectCode = subject.code,
                    unitNumber = unitNumber,
                    unitTitle = unitNumber?.let { "Unit $it" } ?: "",
                    questionText = questionText.trim(),
                    marks = validMarks,
                    difficulty = difficulty,
                    askedInYears = askedInYears.trim(),
                    answerText = answerText.trim(),
                    explanation = explanation.trim(),
                ),
            )
            showToast("Question added ($validMarks Marks).")
        }
    }

    fun bulkImportQuestions(subject: SubjectEntity, rawLines: String) {
        viewModelScope.launch {
            var count = 0
            rawLines.lines().map { it.trim() }.filter { it.isNotEmpty() }.forEach { line ->
                val parts = line.split("|").map { it.trim() }
                if (parts.size >= 2) {
                    val qText = parts[0]
                    val marks = parts[1].toIntOrNull()?.takeIf { it in APPROVED_QUESTION_MARKS } ?: 2
                    val difficulty = parts.getOrNull(2)?.lowercase()?.takeIf { it in setOf("easy", "medium", "hard") } ?: "medium"
                    val answer = parts.getOrNull(3) ?: ""
                    if (qText.isNotEmpty()) {
                        repository.dao.insertQuestion(
                            ImportantQuestionEntity(
                                universityId = subject.universityId,
                                courseId = subject.courseId,
                                branchId = subject.branchId,
                                semesterId = subject.semesterId,
                                subjectId = subject.id,
                                subjectName = subject.name,
                                subjectCode = subject.code,
                                questionText = qText,
                                marks = marks,
                                difficulty = difficulty,
                                answerText = answer,
                            ),
                        )
                        count++
                    }
                }
            }
            showToast(if (count > 0) "Imported $count questions." else "No valid lines found (use: Question | 2/7 | difficulty | answer).")
        }
    }

    fun deleteQuestion(id: Long) {
        viewModelScope.launch {
            repository.dao.deleteQuestionById(id)
            showToast("Question removed.")
        }
    }

    fun addPyq(
        title: String,
        subject: SubjectEntity,
        examTypeCode: String,
        examYear: Int,
        academicSession: String,
        contentBody: String,
    ) {
        val state = uiState.value
        val sem = state.semesters.firstOrNull { it.id == subject.semesterId }
        val safeCode = if (examTypeCode in APPROVED_EXAM_CODES) examTypeCode else "EXTERNAL"
        val examName = if (safeCode == "PUT") "Pre-University Test (PUT)" else "External Semester Examination (AKTU)"
        viewModelScope.launch {
            repository.dao.insertPyq(
                PyqEntity(
                    title = title.trim(),
                    universityId = subject.universityId,
                    courseId = subject.courseId,
                    branchId = subject.branchId,
                    semesterId = subject.semesterId,
                    subjectId = subject.id,
                    subjectName = subject.name,
                    subjectCode = subject.code,
                    semesterLabel = sem?.label ?: "",
                    examTypeCode = safeCode,
                    examTypeName = examName,
                    examYear = examYear,
                    academicSession = academicSession.trim().ifEmpty { "$examYear-${(examYear + 1) % 100}" },
                    fileName = "${subject.code}_${safeCode}_${examYear}.pdf",
                    fileSizeLabel = "1.8 MB",
                    contentBody = contentBody.trim(),
                ),
            )
            showToast("Exam paper added.")
        }
    }

    fun deletePyq(id: Long) {
        viewModelScope.launch {
            repository.dao.deletePyqById(id)
            showToast("Exam paper removed.")
        }
    }

    fun publishAnnouncement(
        title: String,
        body: String,
        category: String,
        priority: String,
        isPinned: Boolean,
    ) {
        val senderRole = uiState.value.activeUser?.role ?: "super_admin"
        viewModelScope.launch {
            repository.publishAnnouncementAndNotify(title, body, category, priority, senderRole, isPinned)
            showToast("Announcement published & alerts sent.")
        }
    }

    fun deleteAnnouncement(id: Long) {
        viewModelScope.launch {
            repository.dao.deleteAnnouncementById(id)
            showToast("Announcement deleted.")
        }
    }

    fun addSubject(
        name: String,
        code: String,
        credits: Int,
        semesterId: Long,
        courseId: Long,
        branchId: Long?,
        universityId: Long,
        description: String,
    ) {
        viewModelScope.launch {
            repository.dao.insertSubject(
                SubjectEntity(
                    universityId = universityId,
                    courseId = courseId,
                    branchId = branchId,
                    semesterId = semesterId,
                    name = name.trim(),
                    code = code.trim().uppercase(),
                    credits = credits.coerceIn(1, 10),
                    description = description.trim(),
                ),
            )
            showToast("Subject \"$code\" added.")
        }
    }

    fun resolveReport(id: Long, status: String) {
        viewModelScope.launch {
            repository.dao.updateReportStatus(id, status)
            showToast("Report marked as $status.")
        }
    }

    fun updateUserRole(user: UserProfileEntity, newRole: String) {
        viewModelScope.launch {
            repository.updateUser(user.copy(role = newRole))
            showToast("Updated ${user.fullName}'s role.")
        }
    }

    companion object {
        fun factory(repository: CampusRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    return CampusViewModel(repository) as T
                }
            }
    }
}
