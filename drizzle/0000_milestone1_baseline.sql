CREATE TABLE "academic_years" (
	"id" serial PRIMARY KEY NOT NULL,
	"course_id" integer NOT NULL,
	"year_number" integer NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "academic_years_num_check" CHECK ("academic_years"."year_number" > 0 AND "academic_years"."year_number" <= 10)
);
--> statement-breakpoint
CREATE TABLE "admin_invitations" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"target_role" text NOT NULL,
	"permissions" jsonb DEFAULT '{}'::jsonb,
	"invited_by_id" integer,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"accepted_at" timestamp,
	"accepted_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "admin_invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "admin_invitations_target_role_check" CHECK ("admin_invitations"."target_role" IN ('vice_admin', 'assistant_admin')),
	CONSTRAINT "admin_invitations_status_check" CHECK ("admin_invitations"."status" IN ('pending', 'accepted', 'revoked', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"category" text DEFAULT 'important_announcement' NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"send_to_all_users" boolean DEFAULT false NOT NULL,
	"university_id" integer,
	"college_id" integer,
	"course_id" integer,
	"branch_id" integer,
	"academic_year_id" integer,
	"semester_id" integer,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"publication_status" text DEFAULT 'published' NOT NULL,
	"sender_role" text,
	"review_notes" text DEFAULT '',
	"reviewed_by_id" integer,
	"reviewed_at" timestamp,
	"approved_by_id" integer,
	"approved_at" timestamp,
	"created_by_id" integer,
	"notification_sent_at" timestamp,
	"published_at" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "announcements_priority_check" CHECK ("announcements"."priority" IN ('normal', 'important', 'urgent')),
	CONSTRAINT "announcements_status_check" CHECK ("announcements"."publication_status" IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_id" integer,
	"actor_role" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" integer,
	"result" text DEFAULT 'success' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "audit_logs_result_check" CHECK ("audit_logs"."result" IN ('success', 'denied', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "auth_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"token_hash" text NOT NULL,
	"purpose" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "auth_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "auth_tokens_purpose_check" CHECK ("auth_tokens"."purpose" IN ('verify_email', 'reset_password'))
);
--> statement-breakpoint
CREATE TABLE "bookmarked_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"question_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "branches" (
	"id" serial PRIMARY KEY NOT NULL,
	"course_id" integer NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"code" text NOT NULL,
	"description" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "colleges" (
	"id" serial PRIMARY KEY NOT NULL,
	"university_id" integer NOT NULL,
	"name" text NOT NULL,
	"short_name" text DEFAULT '',
	"code" text NOT NULL,
	"city" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"reporter_id" integer NOT NULL,
	"item_type" text NOT NULL,
	"item_id" integer NOT NULL,
	"reason" text NOT NULL,
	"details" text DEFAULT '',
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "content_reports_status_check" CHECK ("content_reports"."status" IN ('open', 'reviewing', 'resolved', 'dismissed')),
	CONSTRAINT "content_reports_item_type_check" CHECK ("content_reports"."item_type" IN ('material', 'question', 'pyq'))
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" serial PRIMARY KEY NOT NULL,
	"university_id" integer NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"code" text NOT NULL,
	"duration_years" integer DEFAULT 4 NOT NULL,
	"total_semesters" integer DEFAULT 8 NOT NULL,
	"has_branches" boolean DEFAULT true NOT NULL,
	"description" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "courses_duration_years_check" CHECK ("courses"."duration_years" > 0 AND "courses"."duration_years" <= 10),
	CONSTRAINT "courses_total_semesters_check" CHECK ("courses"."total_semesters" > 0 AND "courses"."total_semesters" <= 20)
);
--> statement-breakpoint
CREATE TABLE "examination_coverage" (
	"id" serial PRIMARY KEY NOT NULL,
	"examination_type_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"unit_ids" jsonb DEFAULT '[]'::jsonb,
	"topic_ids" jsonb DEFAULT '[]'::jsonb,
	"exam_date" text,
	"exam_time" text,
	"max_marks" integer,
	"duration_minutes" integer,
	"notes" text DEFAULT '',
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "examination_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"university_id" integer NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"description" text DEFAULT '',
	"sort_order" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "important_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"university_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"branch_id" integer,
	"semester_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"unit_id" integer,
	"examination_type_id" integer,
	"question_text" text NOT NULL,
	"marks" integer DEFAULT 5 NOT NULL,
	"difficulty" text DEFAULT 'medium' NOT NULL,
	"asked_in_years" text DEFAULT '',
	"publication_status" text DEFAULT 'draft' NOT NULL,
	"created_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "important_questions_marks_check" CHECK ("important_questions"."marks" > 0 AND "important_questions"."marks" <= 100),
	CONSTRAINT "important_questions_difficulty_check" CHECK ("important_questions"."difficulty" IN ('easy', 'medium', 'hard')),
	CONSTRAINT "important_questions_status_check" CHECK ("important_questions"."publication_status" IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "notification_broadcasts" (
	"id" serial PRIMARY KEY NOT NULL,
	"announcement_id" integer,
	"triggered_by_id" integer,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"category" text DEFAULT 'important_announcement' NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"audience_scope" text DEFAULT 'all_users' NOT NULL,
	"dedupe_key" text NOT NULL,
	"total_eligible_users" integer DEFAULT 0 NOT NULL,
	"in_app_created_count" integer DEFAULT 0 NOT NULL,
	"total_tokens_targeted" integer DEFAULT 0 NOT NULL,
	"fcm_sent_count" integer DEFAULT 0 NOT NULL,
	"fcm_failed_count" integer DEFAULT 0 NOT NULL,
	"fcm_pruned_count" integer DEFAULT 0 NOT NULL,
	"fcm_status" text DEFAULT 'pending' NOT NULL,
	"error_summary" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	CONSTRAINT "notification_broadcasts_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"announcement_id" integer,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"category" text DEFAULT 'important_announcement' NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"sender_role" text,
	"link_url" text DEFAULT '',
	"dedupe_key" text,
	"sound_played" boolean DEFAULT false NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "previous_year_papers" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"university_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"branch_id" integer,
	"semester_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"examination_type_id" integer,
	"exam_year" integer NOT NULL,
	"academic_session" text NOT NULL,
	"file_url" text DEFAULT '',
	"file_name" text DEFAULT '',
	"file_size_bytes" integer DEFAULT 0,
	"publication_status" text DEFAULT 'draft' NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"uploaded_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pyqs_exam_year_check" CHECK ("previous_year_papers"."exam_year" >= 1990 AND "previous_year_papers"."exam_year" <= 2100),
	CONSTRAINT "pyqs_status_check" CHECK ("previous_year_papers"."publication_status" IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"auth_provider" text DEFAULT 'email' NOT NULL,
	"firebase_uid" text,
	"email" text NOT NULL,
	"username" text,
	"password_hash" text,
	"full_name" text NOT NULL,
	"avatar_url" text DEFAULT '',
	"role" text DEFAULT 'student' NOT NULL,
	"account_status" text DEFAULT 'active' NOT NULL,
	"permissions" jsonb DEFAULT '{}'::jsonb,
	"appointed_by_id" integer,
	"appointed_at" timestamp,
	"last_active_at" timestamp,
	"token_version" integer DEFAULT 0 NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"onboarding_completed" boolean DEFAULT false NOT NULL,
	"university_id" integer,
	"college_id" integer,
	"course_id" integer,
	"branch_id" integer,
	"academic_year_id" integer,
	"semester_id" integer,
	"academic_session" text DEFAULT '2025-26',
	"notification_prefs" jsonb DEFAULT '{"newMaterials":true,"examAnnouncements":true,"examReminders":true,"syllabusUpdates":true,"collegeAnnouncements":true,"admissionAlerts":true,"importantAnnouncements":true,"collegeUpdates":true,"eventsActivities":true,"urgentAlerts":true,"notificationSound":true,"browserPush":false}'::jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_firebase_uid_unique" UNIQUE("firebase_uid"),
	CONSTRAINT "profiles_email_unique" UNIQUE("email"),
	CONSTRAINT "profiles_username_unique" UNIQUE("username"),
	CONSTRAINT "profiles_role_check" CHECK ("profiles"."role" IN ('super_admin', 'vice_admin', 'assistant_admin', 'university_admin', 'content_manager', 'faculty', 'student')),
	CONSTRAINT "profiles_account_status_check" CHECK ("profiles"."account_status" IN ('active', 'suspended', 'inactive')),
	CONSTRAINT "profiles_auth_provider_check" CHECK ("profiles"."auth_provider" IN ('email', 'google')),
	CONSTRAINT "profiles_token_version_check" CHECK ("profiles"."token_version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "push_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"token" text NOT NULL,
	"token_type" text DEFAULT 'webpush' NOT NULL,
	"subscription_json" text DEFAULT '',
	"platform" text DEFAULT 'web' NOT NULL,
	"device_label" text DEFAULT '',
	"user_agent" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"permission_status" text DEFAULT 'granted' NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"last_success_at" timestamp,
	"failure_count" integer DEFAULT 0 NOT NULL,
	"last_error" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "push_tokens_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "push_vapid_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"key_name" text DEFAULT 'default' NOT NULL,
	"public_key" text NOT NULL,
	"private_key" text NOT NULL,
	"subject" text DEFAULT 'mailto:support@campuslife.app' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "push_vapid_keys_key_name_unique" UNIQUE("key_name")
);
--> statement-breakpoint
CREATE TABLE "question_answers" (
	"id" serial PRIMARY KEY NOT NULL,
	"question_id" integer NOT NULL,
	"answer_text" text NOT NULL,
	"explanation" text DEFAULT '',
	"verified_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recently_viewed" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"item_type" text NOT NULL,
	"material_id" integer,
	"pyq_id" integer,
	"viewed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_materials" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"material_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "semesters" (
	"id" serial PRIMARY KEY NOT NULL,
	"course_id" integer NOT NULL,
	"academic_year_id" integer NOT NULL,
	"semester_number" integer NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "semesters_num_check" CHECK ("semesters"."semester_number" > 0 AND "semesters"."semester_number" <= 20)
);
--> statement-breakpoint
CREATE TABLE "study_materials" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '',
	"material_type" text NOT NULL,
	"university_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"branch_id" integer,
	"academic_year_id" integer,
	"semester_id" integer,
	"subject_id" integer,
	"unit_id" integer,
	"topic_id" integer,
	"examination_type_id" integer,
	"file_url" text DEFAULT '',
	"file_name" text DEFAULT '',
	"file_size_bytes" integer DEFAULT 0,
	"mime_type" text DEFAULT 'application/pdf',
	"thumbnail_url" text DEFAULT '',
	"content_body" text DEFAULT '',
	"category" text DEFAULT 'academic' NOT NULL,
	"publication_status" text DEFAULT 'draft' NOT NULL,
	"review_notes" text DEFAULT '',
	"reviewed_by_id" integer,
	"reviewed_at" timestamp,
	"approved_by_id" integer,
	"approved_at" timestamp,
	"download_count" integer DEFAULT 0 NOT NULL,
	"uploaded_by_id" integer,
	"updated_by_id" integer,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "study_materials_status_check" CHECK ("study_materials"."publication_status" IN ('draft', 'pending_review', 'pending_approval', 'approved', 'published', 'rejected', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "subject_branch_mappings" (
	"id" serial PRIMARY KEY NOT NULL,
	"subject_id" integer NOT NULL,
	"branch_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" serial PRIMARY KEY NOT NULL,
	"university_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"semester_id" integer NOT NULL,
	"syllabus_version_id" integer,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"credits" integer DEFAULT 4 NOT NULL,
	"is_shared_first_year" boolean DEFAULT false NOT NULL,
	"description" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "syllabus_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"university_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"label" text NOT NULL,
	"academic_session" text NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" serial PRIMARY KEY NOT NULL,
	"unit_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '',
	"order_index" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" serial PRIMARY KEY NOT NULL,
	"subject_id" integer NOT NULL,
	"unit_number" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "universities" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"code" text NOT NULL,
	"city" text DEFAULT '',
	"state" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "universities_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"profile_id" integer NOT NULL,
	"role" text DEFAULT 'student' NOT NULL,
	"university_id" integer,
	"assigned_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_invitations" ADD CONSTRAINT "admin_invitations_invited_by_id_profiles_id_fk" FOREIGN KEY ("invited_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_invitations" ADD CONSTRAINT "admin_invitations_accepted_by_id_profiles_id_fk" FOREIGN KEY ("accepted_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_reviewed_by_id_profiles_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_approved_by_id_profiles_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_id_profiles_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmarked_questions" ADD CONSTRAINT "bookmarked_questions_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmarked_questions" ADD CONSTRAINT "bookmarked_questions_question_id_important_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."important_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "colleges" ADD CONSTRAINT "colleges_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporter_id_profiles_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_resolved_by_id_profiles_id_fk" FOREIGN KEY ("resolved_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examination_coverage" ADD CONSTRAINT "examination_coverage_examination_type_id_examination_types_id_fk" FOREIGN KEY ("examination_type_id") REFERENCES "public"."examination_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examination_coverage" ADD CONSTRAINT "examination_coverage_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "examination_types" ADD CONSTRAINT "examination_types_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_examination_type_id_examination_types_id_fk" FOREIGN KEY ("examination_type_id") REFERENCES "public"."examination_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_questions" ADD CONSTRAINT "important_questions_created_by_id_profiles_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_broadcasts" ADD CONSTRAINT "notification_broadcasts_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_broadcasts" ADD CONSTRAINT "notification_broadcasts_triggered_by_id_profiles_id_fk" FOREIGN KEY ("triggered_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_examination_type_id_examination_types_id_fk" FOREIGN KEY ("examination_type_id") REFERENCES "public"."examination_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "previous_year_papers" ADD CONSTRAINT "previous_year_papers_uploaded_by_id_profiles_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_appointed_by_id_profiles_id_fk" FOREIGN KEY ("appointed_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_tokens" ADD CONSTRAINT "push_tokens_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_answers" ADD CONSTRAINT "question_answers_question_id_important_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."important_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_answers" ADD CONSTRAINT "question_answers_verified_by_id_profiles_id_fk" FOREIGN KEY ("verified_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_material_id_study_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."study_materials"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_pyq_id_previous_year_papers_id_fk" FOREIGN KEY ("pyq_id") REFERENCES "public"."previous_year_papers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_materials" ADD CONSTRAINT "saved_materials_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_materials" ADD CONSTRAINT "saved_materials_material_id_study_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."study_materials"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_examination_type_id_examination_types_id_fk" FOREIGN KEY ("examination_type_id") REFERENCES "public"."examination_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_reviewed_by_id_profiles_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_approved_by_id_profiles_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_uploaded_by_id_profiles_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_materials" ADD CONSTRAINT "study_materials_updated_by_id_profiles_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_branch_mappings" ADD CONSTRAINT "subject_branch_mappings_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subject_branch_mappings" ADD CONSTRAINT "subject_branch_mappings_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_syllabus_version_id_syllabus_versions_id_fk" FOREIGN KEY ("syllabus_version_id") REFERENCES "public"."syllabus_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "syllabus_versions" ADD CONSTRAINT "syllabus_versions_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "syllabus_versions" ADD CONSTRAINT "syllabus_versions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "public"."universities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_id_profiles_id_fk" FOREIGN KEY ("assigned_by_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_years_course_num_idx" ON "academic_years" USING btree ("course_id","year_number");--> statement-breakpoint
CREATE INDEX "admin_invitations_email_idx" ON "admin_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "admin_invitations_status_idx" ON "admin_invitations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "announcements_status_created_idx" ON "announcements" USING btree ("publication_status","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "auth_tokens_profile_purpose_idx" ON "auth_tokens" USING btree ("profile_id","purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "bookmarked_questions_unique_idx" ON "bookmarked_questions" USING btree ("profile_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "branches_course_code_idx" ON "branches" USING btree ("course_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "colleges_univ_code_idx" ON "colleges" USING btree ("university_id","code");--> statement-breakpoint
CREATE INDEX "content_reports_status_idx" ON "content_reports" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_univ_code_idx" ON "courses" USING btree ("university_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_coverage_type_subject_idx" ON "examination_coverage" USING btree ("examination_type_id","subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_types_univ_code_idx" ON "examination_types" USING btree ("university_id","code");--> statement-breakpoint
CREATE INDEX "important_questions_subject_idx" ON "important_questions" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "notification_broadcasts_announcement_idx" ON "notification_broadcasts" USING btree ("announcement_id");--> statement-breakpoint
CREATE INDEX "notifications_profile_idx" ON "notifications" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_profile_dedupe_idx" ON "notifications" USING btree ("profile_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "pyqs_subject_idx" ON "previous_year_papers" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "profiles_email_idx" ON "profiles" USING btree ("email");--> statement-breakpoint
CREATE INDEX "profiles_role_status_idx" ON "profiles" USING btree ("role","account_status");--> statement-breakpoint
CREATE INDEX "push_tokens_profile_idx" ON "push_tokens" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "push_tokens_active_idx" ON "push_tokens" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "recently_viewed_profile_idx" ON "recently_viewed" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_materials_unique_idx" ON "saved_materials" USING btree ("profile_id","material_id");--> statement-breakpoint
CREATE UNIQUE INDEX "semesters_course_num_idx" ON "semesters" USING btree ("course_id","semester_number");--> statement-breakpoint
CREATE INDEX "study_materials_subject_idx" ON "study_materials" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "study_materials_status_idx" ON "study_materials" USING btree ("publication_status");--> statement-breakpoint
CREATE INDEX "study_materials_hierarchy_status_idx" ON "study_materials" USING btree ("university_id","course_id","semester_id","publication_status");--> statement-breakpoint
CREATE UNIQUE INDEX "subject_branch_unique_idx" ON "subject_branch_mappings" USING btree ("subject_id","branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subjects_univ_course_sem_code_idx" ON "subjects" USING btree ("university_id","course_id","semester_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_profile_role_idx" ON "user_roles" USING btree ("profile_id","role");