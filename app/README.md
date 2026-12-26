# Campus Life (Android)

**Study • Connect • Explore** — Native Android edition built with **Kotlin**, **Jetpack Compose**, **Material 3**, **Room Database**, and **DataStore Preferences**.

## Overview

Rewritten from the original React/Express/PostgreSQL `Campus-Life` web application into a self-contained Android app with offline pre-seeded AKTU academic data, adaptive phone/tablet navigation (`NavigationBar` / `NavigationRail`), custom brand typography (Fredoka, Outfit, Plus Jakarta Sans, JetBrains Mono), and local salted SHA-256 authentication.

## Demo Accounts

- **Student Demo:** `student@campuslife.edu` / `student123`
- **Admin Demo:** `admin@campuslife.edu` / `admin123`

## Key Features

- **Authentication & Onboarding:** Local login, registration, password change, email verification flag, and a 5-step academic onboarding wizard (University → College → Course → Branch → Academic Year & paired Semesters).
- **Dashboard:** Royal blue gradient welcome banner with gender-matched avatar, 6 Quick Access shortcuts (+ More Options sheet), nearest upcoming exam countdown, latest announcements, and Continue Studying history.
- **Study Hub:** Segmented **Syllabus** / **Notes & Materials** switcher, category filters, subject/exam filters, "Browse other semesters" toggle, bookmarking, download counter, and an offline **Document Reader** modal with zoom (60%–200%), fullscreen, and inline content reporting.
- **Exam Hub & PYQs:** Strictly scoped to **PUT** and **External** (`EXTERNAL`) examination types with schedules and past papers.
- **Important Questions:** Strictly organized into **2 Marks** and **7 Marks** with difficulty filters, bookmarking, and expandable answers/exam tips.
- **Subjects & Units:** Expandable subject cards displaying credits, resource counts, units, and topics.
- **Saved & Bookmarks:** Tabs for Saved Materials, Bookmarked Questions, and Recently Viewed items.
- **Alerts & Notices:** Unread badge synced across header bell and bottom nav, push alert preference toggle, category filter chips, mark read/all read, delete, and full announcement detail screen.
- **Profile & Settings:** Hero card, completion tracker, inline cascading academic editor (strict Year N → Semesters 2N-1 & 2N), notification preference switches, Appearance mode (Light / Calm Reading / System), Language strings (English / Hindi / Hinglish), and account management.
- **Role-Gated Admin Console:** Overview KPIs, Materials publisher, Questions creator (single + bulk `|`-delimited import), PYQs manager, Announcements publisher with in-app notification fan-out, Subjects manager, Content Reports queue, and Student role management.

## Architecture & Build

- **UI:** Jetpack Compose + Material 3 (`app/src/main/java/com/example/ui/`)
- **Persistence:** Room (`CampusDatabase`, 21 entities) + DataStore (`PreferencesStore`)
- **State:** `CampusViewModel` with `StateFlow` and `collectAsStateWithLifecycle`
- **Build:** `./gradlew :app:assembleDebug`

## Known Limitations (Offline Port)

Because direct PostgreSQL TCP connections, Express API routes, remote FCM push delivery, and Google OAuth web popups are unavailable in a standalone Android build without provisioned cloud backends, those remote services are replaced with local Room persistence and pre-seeded demo data. Document preview uses stored offline text content rather than streaming remote PDF binaries.
