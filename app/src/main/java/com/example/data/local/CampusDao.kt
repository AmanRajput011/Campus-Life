package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface CampusDao {
    // Academic Hierarchy
    @Query("SELECT * FROM universities ORDER BY shortName")
    fun observeUniversities(): Flow<List<UniversityEntity>>

    @Query("SELECT * FROM colleges ORDER BY name")
    fun observeColleges(): Flow<List<CollegeEntity>>

    @Query("SELECT * FROM courses ORDER BY shortName")
    fun observeCourses(): Flow<List<CourseEntity>>

    @Query("SELECT * FROM branches ORDER BY shortName")
    fun observeBranches(): Flow<List<BranchEntity>>

    @Query("SELECT * FROM academic_years ORDER BY yearNumber")
    fun observeAcademicYears(): Flow<List<AcademicYearEntity>>

    @Query("SELECT * FROM semesters ORDER BY semesterNumber")
    fun observeSemesters(): Flow<List<SemesterEntity>>

    @Query("SELECT * FROM subjects ORDER BY semesterId, code")
    fun observeSubjects(): Flow<List<SubjectEntity>>

    @Query("SELECT * FROM units ORDER BY subjectId, unitNumber")
    fun observeUnits(): Flow<List<UnitEntity>>

    @Query("SELECT * FROM topics ORDER BY unitId, orderIndex")
    fun observeTopics(): Flow<List<TopicEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertUniversity(entity: UniversityEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCollege(entity: CollegeEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCourse(entity: CourseEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBranch(entity: BranchEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAcademicYear(entity: AcademicYearEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSemester(entity: SemesterEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSubject(entity: SubjectEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertUnit(entity: UnitEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTopic(entity: TopicEntity): Long

    // Users
    @Query("SELECT * FROM users ORDER BY createdAt DESC")
    fun observeAllUsers(): Flow<List<UserProfileEntity>>

    @Query("SELECT * FROM users WHERE id = :id LIMIT 1")
    fun observeUserById(id: Long): Flow<UserProfileEntity?>

    @Query("SELECT * FROM users WHERE id = :id LIMIT 1")
    suspend fun getUserById(id: Long): UserProfileEntity?

    @Query("SELECT * FROM users WHERE LOWER(email) = LOWER(:identifier) OR LOWER(username) = LOWER(:identifier) LIMIT 1")
    suspend fun findUserByIdentifier(identifier: String): UserProfileEntity?

    @Query("SELECT COUNT(*) FROM users")
    suspend fun countUsers(): Int

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertUser(user: UserProfileEntity): Long

    @Update
    suspend fun updateUser(user: UserProfileEntity)

    @Query("DELETE FROM users WHERE id = :id")
    suspend fun deleteUserById(id: Long)

    // Exams
    @Query("SELECT * FROM examination_types ORDER BY sortOrder")
    fun observeExaminationTypes(): Flow<List<ExaminationTypeEntity>>

    @Query("SELECT * FROM exam_coverage ORDER BY examDate")
    fun observeExamCoverage(): Flow<List<ExamCoverageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertExaminationType(entity: ExaminationTypeEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertExamCoverage(entity: ExamCoverageEntity): Long

    // Study Materials
    @Query("SELECT * FROM study_materials ORDER BY createdAt DESC")
    fun observeMaterials(): Flow<List<StudyMaterialEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMaterial(entity: StudyMaterialEntity): Long

    @Query("UPDATE study_materials SET downloadCount = downloadCount + 1 WHERE id = :id")
    suspend fun incrementMaterialDownloads(id: Long)

    @Query("DELETE FROM study_materials WHERE id = :id")
    suspend fun deleteMaterialById(id: Long)

    // Important Questions
    @Query("SELECT * FROM important_questions ORDER BY marks ASC, createdAt DESC")
    fun observeQuestions(): Flow<List<ImportantQuestionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertQuestion(entity: ImportantQuestionEntity): Long

    @Query("DELETE FROM important_questions WHERE id = :id")
    suspend fun deleteQuestionById(id: Long)

    // PYQs
    @Query("SELECT * FROM pyqs ORDER BY examYear DESC, createdAt DESC")
    fun observePyqs(): Flow<List<PyqEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPyq(entity: PyqEntity): Long

    @Query("UPDATE pyqs SET downloadCount = downloadCount + 1 WHERE id = :id")
    suspend fun incrementPyqDownloads(id: Long)

    @Query("DELETE FROM pyqs WHERE id = :id")
    suspend fun deletePyqById(id: Long)

    // Announcements & Notifications
    @Query("SELECT * FROM announcements ORDER BY isPinned DESC, createdAt DESC")
    fun observeAnnouncements(): Flow<List<AnnouncementEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAnnouncement(entity: AnnouncementEntity): Long

    @Query("DELETE FROM announcements WHERE id = :id")
    suspend fun deleteAnnouncementById(id: Long)

    @Query("SELECT * FROM notifications WHERE userId = :userId ORDER BY createdAt DESC")
    fun observeNotificationsForUser(userId: Long): Flow<List<NotificationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotification(entity: NotificationEntity): Long

    @Query("UPDATE notifications SET isRead = 1 WHERE id = :id")
    suspend fun markNotificationRead(id: Long)

    @Query("UPDATE notifications SET isRead = 1 WHERE userId = :userId")
    suspend fun markAllNotificationsRead(userId: Long)

    @Query("DELETE FROM notifications WHERE id = :id")
    suspend fun deleteNotificationById(id: Long)

    // Saved / Bookmarks / Recently Viewed
    @Query("SELECT * FROM saved_materials WHERE userId = :userId ORDER BY savedAt DESC")
    fun observeSavedMaterials(userId: Long): Flow<List<SavedMaterialEntity>>

    @Query("SELECT COUNT(*) FROM saved_materials WHERE userId = :userId AND materialId = :materialId")
    suspend fun isMaterialSaved(userId: Long, materialId: Long): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveMaterial(entity: SavedMaterialEntity)

    @Query("DELETE FROM saved_materials WHERE userId = :userId AND materialId = :materialId")
    suspend fun unsaveMaterial(userId: Long, materialId: Long)

    @Query("SELECT * FROM bookmarked_questions WHERE userId = :userId ORDER BY savedAt DESC")
    fun observeBookmarkedQuestions(userId: Long): Flow<List<BookmarkedQuestionEntity>>

    @Query("SELECT COUNT(*) FROM bookmarked_questions WHERE userId = :userId AND questionId = :questionId")
    suspend fun isQuestionBookmarked(userId: Long, questionId: Long): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun bookmarkQuestion(entity: BookmarkedQuestionEntity)

    @Query("DELETE FROM bookmarked_questions WHERE userId = :userId AND questionId = :questionId")
    suspend fun unbookmarkQuestion(userId: Long, questionId: Long)

    @Query("SELECT * FROM recently_viewed WHERE userId = :userId ORDER BY viewedAt DESC LIMIT 20")
    fun observeRecentlyViewed(userId: Long): Flow<List<RecentlyViewedEntity>>

    @Query("DELETE FROM recently_viewed WHERE userId = :userId AND itemType = :itemType AND itemId = :itemId")
    suspend fun removeRecentlyViewedDuplicate(userId: Long, itemType: String, itemId: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertRecentlyViewed(entity: RecentlyViewedEntity)

    // Content Reports
    @Query("SELECT * FROM content_reports ORDER BY createdAt DESC")
    fun observeReports(): Flow<List<ContentReportEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReport(entity: ContentReportEntity): Long

    @Query("UPDATE content_reports SET status = :status WHERE id = :id")
    suspend fun updateReportStatus(id: Long, status: String)
}
