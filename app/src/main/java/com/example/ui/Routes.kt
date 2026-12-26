package com.example.ui

object Routes {
    const val LOGIN = "login"
    const val SIGNUP = "signup"
    const val ONBOARDING = "onboarding"
    const val DASHBOARD = "dashboard"
    const val SYLLABUS = "syllabus"
    const val MATERIALS = "materials"
    const val SUBJECTS = "subjects"
    const val EXAMS = "exams"
    const val QUESTIONS = "questions"
    const val PYQS = "pyqs"
    const val SAVED = "saved"
    const val NOTIFICATIONS = "notifications"
    const val ANNOUNCEMENT_DETAIL = "announcement/{id}"
    const val PROFILE = "profile"
    const val ADMIN = "admin"

    fun announcementDetail(id: Long) = "announcement/$id"
}
