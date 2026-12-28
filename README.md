# Campus Life

**Study • Connect • Explore**

Campus Life is a student-focused college platform designed to simplify campus activities, improve student connectivity, and provide a centralized digital college experience.

- **Official Website:** [https://mycampuslife.ai.studio/](https://mycampuslife.ai.studio/)
- **Founder & Developer:** Aman Rajput
- **Education:** B.Tech Computer Science Engineering (AI/ML)
- **Institution:** Hindustan College of Science & Technology (HCST), Mathura, Uttar Pradesh, India
- **Version:** `1.1.0`

---

## Project Overview

Campus Life organizes everyday college academic resources—syllabus PDFs, subjects, class notes, study materials, unit-wise important questions, Pre-University Test (PUT) PDFs, previous-year question papers (PYQs), and academic updates—inside one fast, mobile-friendly Progressive Web App (PWA).

It is an independent student-led project and is not an official administrative portal of any university or college.

---

## Key Features

- **Public SEO-Ready Pages:** Crawl-friendly public pages including Homepage (`/` / `/welcome`), About (`/about`), Founder Profile (`/founder`), Features (`/features`), Team & Contributors (`/team`), and Contact (`/contact`), complete with canonical URLs, Open Graph/Twitter cards, Schema.org JSON-LD (`Organization`, `Person`, `WebSite`, `ProfilePage`), validated `sitemap.xml`, `robots.txt`, and Google Search Console verification.
- **Semester-Integrated Student Groups:** Group assignments (`Group A` / `Group B`) are stored directly on semesters in PostgreSQL so selecting a semester automatically filters subjects, syllabus, notes, important questions, and PYQs—configurable from Admin Subject Management.
- **Study Library & Exam Hub:** Branch- and semester-filtered syllabus PDFs, notes, unit-wise 2-mark and 7-mark important questions, PUT PDFs, external PYQ papers, bookmarks, and search.
- **Authentication & Role-Based Access Control:** Firebase Authentication integration combined with PostgreSQL-backed sessions and multi-tier admin roles (`super_admin`, `vice_admin`, `assistant_admin`) protecting dashboards, uploads, and administrative actions.
- **Admin Console & Immutable Audit Logs:** Academic management (universities, courses, branches, years, semesters, subjects), team showcase management, announcement publishing, and append-only audit logs with a Super Admin–only **Clear Activity View** cutoff timestamp (original audit records remain untouched in PostgreSQL).
- **Responsive Mobile UX & PWA Support:** Installable web app with versioned Service Worker updates, Web Push notification support, and a compact responsive welcome page footer (`flex-wrap` 2-row centered layout on mobile, single horizontal row on tablet/desktop).

---

## Technologies Used

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, React Router 7, Tailwind CSS v4, Lucide Icons, Recharts |
| **Backend** | Node.js, Express 4, TypeScript (`tsx`), Multer, Zod |
| **Database** | Cloud SQL for PostgreSQL, Drizzle ORM (`drizzle-orm`, `drizzle-kit`) |
| **Authentication** | Firebase Authentication (ID token verification), HMAC-signed email/password sessions |
| **Notifications & PWA** | Web Push (`web-push` VAPID), Service Worker (`public/sw.js`), Web App Manifest |
| **Email Delivery (Optional)** | Resend, SendGrid, or SMTP (`nodemailer`) |

---

## Screenshots

No new screenshot files are bundled in this repository yet. Add PNG or WebP captures under `docs/screenshots/` and link them here once captured across mobile (320px–430px), tablet (768px), and desktop (1024px+).

---

## Project Architecture & Structure

```text
.
├── server.ts                  # Express server, static/SEO routes, Vite middleware, auth file serving
├── index.html                 # HTML shell, Google verification meta, OG/Twitter tags, JSON-LD graph
├── vite.config.ts             # Vite build config, SW/version stamping plugin
├── version.json               # Active release metadata
├── .env.example               # Safe template of required/optional environment variables
├── public/
│   ├── sitemap.xml            # Canonical public URLs only (/, /about, /founder, /features, /contact)
│   ├── robots.txt             # Crawl rules allowing public pages and disallowing private/admin routes
│   ├── sw.js                  # Versioned Service Worker + Web Push handler
│   ├── manifest.webmanifest   # PWA manifest
│   └── google*.html           # Google Search Console verification file
├── drizzle/                   # Generated SQL migrations
├── docs/                      # Audit/testing reports and database recovery notes
├── scripts/                   # Version bump/stamp utilities
└── src/
    ├── App.tsx                # Routes, auth/admin guards, LaunchIntroGate, AppErrorBoundary
    ├── index.css              # Tailwind v4 import and Campus Life design tokens
    ├── main.tsx               # Client entry point
    ├── contexts/              # AuthContext and shared state
    ├── db/                    # Drizzle schema (schema.ts) and PostgreSQL pool setup
    ├── lib/                   # Shared types, SEO helper (seo.ts), client utilities
    ├── middleware/            # Auth & role-checking Express middleware
    ├── routes/                # Backend API routers (auth, academic, admin, notifications)
    ├── components/            # Layout (PublicSiteLayout, CampusShell), UI, PWA, Admin, Team modules
    └── pages/
        ├── WelcomePage.tsx    # Onboarding welcome screen with responsive flex-wrap footer
        ├── AboutPage.tsx      # Public About page
        ├── FounderPage.tsx    # Public /founder profile (matches Campus Life theme)
        ├── FeaturesPage.tsx   # Public Features page
        ├── TeamPage.tsx       # Public Team & Contributors page
        ├── ContactPage.tsx    # Public Contact page
        ├── DashboardPage.tsx  # Student dashboard (authenticated)
        ├── SubjectsPage.tsx   # Subjects view filtered by semester/group
        ├── SyllabusPage.tsx   # Syllabus PDFs
        ├── MaterialsPage.tsx  # Notes & study materials
        ├── ExamsPage.tsx      # Exam Hub (important questions, PUT PDFs, PYQs)
        ├── AdminConsolePage.tsx # Role-gated admin console & audit logs
        └── auth/              # Login, signup, reset, and verification pages
```

---

## Installation & Setup

### Prerequisites
- Node.js 20+ (or Bun)
- A PostgreSQL database (Cloud SQL for PostgreSQL or local Postgres)
- A Firebase project configured for Authentication

### Steps

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values (never commit `.env` or private keys):
   ```bash
   cp .env.example .env
   ```
   Key variables:
   - `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` — PostgreSQL connection details
   - `SESSION_SECRET` — strong random 32+ character secret (required in production)
   - `APP_URL` — public app URL for verification/reset links
   - `ADMIN_EMAILS` — optional comma-separated initial Super Admin emails
   - `EMAIL_FROM` + one of `RESEND_API_KEY`, `SENDGRID_API_KEY`, or `SMTP_*` — optional email delivery
   - `WEB_PUSH_PUBLIC_KEY` / `WEB_PUSH_PRIVATE_KEY` — optional VAPID overrides (auto-generated and persisted in PostgreSQL if omitted)

3. **Run in development mode:**
   ```bash
   npm run dev
   ```
   The Express + Vite server listens on `http://localhost:3000`.

4. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Security Practices

- `.env*` (except `.env.example`), `node_modules/`, `dist/`, `build/`, `uploads/`, `*.pem`, `*.key`, `*service-account*.json`, and `*firebase-adminsdk*.json` are excluded in `.gitignore`.
- Privileged credentials stay strictly server-side via environment variables.
- Private student dashboards, profiles, uploaded study files, and admin routes are protected behind authentication, role checks, and `robots.txt` / `noindex` rules.

---

## Recent Updates

- **`feat: update Campus Life onboarding and footer UI`** — Replaced the welcome page footer grid with a compact, centered `flex-wrap` layout (`28px` column gap, `12px` row gap, `18px` top spacing, `auto` height) keeping **About · Features · Founder** and **Team · Contact** cleanly aligned on mobile and horizontal on desktop.
- **`feat: improve founder profile section`** — Updated `/founder` using the existing `PublicSiteLayout` and Campus Life light theme with verified education details (**B.Tech CSE (AI/ML)**, **HCST Mathura**), official links (Website, LinkedIn, GitHub), and connected `ProfilePage` / `Person` / `Organization` JSON-LD.
- **`feat: integrate student groups into semester selection`** — Moved Group A/B mapping onto `semesters.assigned_group` in PostgreSQL so students filter automatically by semester.
- **`feat: add Super Admin Clear Activity View`** — Added per-admin cutoff timestamps (`profiles.activity_view_cleared_at`) preserving immutable append-only audit logs.
- **`feat: add Google Search Console verification, sitemap.xml, and robots.txt`** — Served verification HTML, validated XML sitemap (5 canonical public URLs), and robots directives cleanly from Express.
- **`fix: harden stale lazy-module error recovery`** — Prevented stale ES module export mismatches in `FounderPage` and added guarded single-reload recovery in `AppErrorBoundary`.

---

## Future Improvements

- Add captured responsive screenshots under `docs/screenshots/` for mobile, tablet, and desktop views.
- Add automated end-to-end tests covering public SEO routes, semester-group filtering, and role-based access rules.
- Expand contributor submission and review workflows for new academic materials.

---

## Founder Information

- **Name:** Aman Rajput
- **Role:** Founder & Developer
- **Education:** B.Tech CSE (AI/ML)
- **Institution:** Hindustan College of Science & Technology (HCST), Mathura, Uttar Pradesh, India
- **Campus Life:** [https://mycampuslife.ai.studio/](https://mycampuslife.ai.studio/)
- **LinkedIn:** [https://www.linkedin.com/in/aman-rajput-8956a7380](https://www.linkedin.com/in/aman-rajput-8956a7380)
- **GitHub:** [https://github.com/AmanRajput011](https://github.com/AmanRajput011)

---

## Contributing

Contributions that improve academic organization, accessibility, security, or documentation are welcome:

1. Fork or branch from your existing repository branch.
2. Keep changes focused and run `npm run lint` and `npm run build` before committing.
3. Never commit `.env` files, API keys, service account JSON files, or private student data.
4. Open a pull request describing what changed and how it was verified.
