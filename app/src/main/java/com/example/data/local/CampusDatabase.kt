package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        UniversityEntity::class,
        CollegeEntity::class,
        CourseEntity::class,
        BranchEntity::class,
        AcademicYearEntity::class,
        SemesterEntity::class,
        SubjectEntity::class,
        UnitEntity::class,
        TopicEntity::class,
        UserProfileEntity::class,
        ExaminationTypeEntity::class,
        ExamCoverageEntity::class,
        StudyMaterialEntity::class,
        ImportantQuestionEntity::class,
        PyqEntity::class,
        AnnouncementEntity::class,
        NotificationEntity::class,
        SavedMaterialEntity::class,
        BookmarkedQuestionEntity::class,
        RecentlyViewedEntity::class,
        ContentReportEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class CampusDatabase : RoomDatabase() {
    abstract fun dao(): CampusDao

    companion object {
        @Volatile
        private var INSTANCE: CampusDatabase? = null

        fun getInstance(context: Context): CampusDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    CampusDatabase::class.java,
                    "campus_life.db",
                ).fallbackToDestructiveMigration(dropAllTables = true).build().also { INSTANCE = it }
            }
        }
    }
}
