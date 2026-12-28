import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Bookmark,
  BookOpen,
  FileText,
  FolderKanban,
  HelpCircle,
  Search,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { PublicSiteLayout } from '../components/layout/PublicSiteLayout.tsx';
import { OFFICIAL_ORG_ID, SITE_NAME, SITE_URL, useSeoMetadata } from '../lib/seo.ts';

const FEATURE_ITEMS = [
  {
    icon: FileText,
    title: 'Official Syllabus PDFs',
    description:
      'Access combined and semester-wise syllabus PDFs directly in one clean view without hunting across downloads.',
    tone: 'bg-[#EAF2FF] text-[#1454E8]',
  },
  {
    icon: FolderKanban,
    title: 'Branch & Group-Wise Subjects',
    description:
      'Subjects adapt automatically to your university, course, branch, semester, and 1st-year group (Group A or Group B).',
    tone: 'bg-[#FFF6DB] text-[#B77900]',
  },
  {
    icon: BookOpen,
    title: 'Notes & Study Materials',
    description:
      'Read class notes, unit notes, practical files, and revision PDFs tailored to your enrolled semester.',
    tone: 'bg-emerald-50 text-emerald-700',
  },
  {
    icon: HelpCircle,
    title: 'Important Questions',
    description:
      'Review unit-wise 2-mark and 7-mark important questions structured for quick exam revision.',
    tone: 'bg-violet-50 text-violet-700',
  },
  {
    icon: FileText,
    title: 'PUT & External PYQ Papers',
    description:
      'Browse Pre-University Test (PUT) PDFs and External Semester previous-year question papers by subject.',
    tone: 'bg-sky-50 text-sky-700',
  },
  {
    icon: Bell,
    title: 'Academic Updates & Alerts',
    description:
      'Receive timely announcements, exam updates, and syllabus notices with optional browser push notifications.',
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    icon: Bookmark,
    title: 'Bookmarks & Global Search',
    description:
      'Save key materials and questions for later and search across your academic library instantly.',
    tone: 'bg-rose-50 text-rose-700',
  },
  {
    icon: Smartphone,
    title: 'Mobile-Friendly PWA',
    description:
      'Designed for phones and desktops alike, with installable Progressive Web App support and fast updates.',
    tone: 'bg-indigo-50 text-indigo-700',
  },
] as const;

export const FeaturesPage: React.FC = () => {
  useSeoMetadata({
    title: 'Features – Campus Life Academic Platform',
    description:
      'Explore Campus Life features including syllabus PDFs, branch-wise subjects, study notes, important questions, PUT and PYQ papers, alerts, and mobile PWA support.',
    canonicalPath: '/features',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${SITE_NAME} Features`,
      url: `${SITE_URL}/features`,
      description:
        'Overview of academic tools and features built into the Campus Life student platform.',
      isPartOf: {
        '@id': OFFICIAL_ORG_ID,
      },
    },
  });

  return (
    <PublicSiteLayout>
      <article className="space-y-10">
        <header className="rounded-3xl border border-[#DCE5F5] bg-white p-6 shadow-xs sm:p-10">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
            <Sparkles className="h-4 w-4 text-[#FFC83D]" />
            <span>Platform Features</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#102A66] sm:text-4xl">
            Everything You Need for Organized Semester Prep
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#4A608A] sm:text-base">
            {SITE_NAME} organizes essential college academic resources around your course profile so
            you can open syllabus PDFs, notes, important questions, and previous-year papers in
            seconds.
          </p>
        </header>

        <section aria-labelledby="features-grid-heading">
          <h2 id="features-grid-heading" className="sr-only">
            Key features of Campus Life
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_ITEMS.map(({ icon: Icon, title, description, tone }) => (
              <div
                key={title}
                className="flex flex-col rounded-2xl border border-[#DCE5F5] bg-white p-5 transition hover:border-[#1454E8]/30 hover:shadow-sm"
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-heading text-base font-bold text-[#102A66]">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4A608A]">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-6 rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:grid-cols-2 sm:p-8">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
              <Search className="h-4 w-4" />
              <span>Privacy By Design</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#102A66]">
              Private Student Dashboards Stay Protected
            </h2>
            <p className="text-sm leading-relaxed text-[#4A608A]">
              While pages like About, Features, Founder, Team, and Contact are open to visitors and
              search engines, individual student dashboards, profiles, bookmarks, and uploaded
              study materials remain protected behind authentication.
            </p>
          </div>
          <div className="flex flex-col items-start justify-center gap-3 sm:items-end">
            <Link
              to="/signup"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1454E8] px-6 text-xs font-bold text-white transition hover:bg-[#0E3EB5]"
            >
              <span>Create Student Account</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/about"
              className="text-xs font-semibold text-[#1454E8] hover:underline"
            >
              Learn more about {SITE_NAME}
            </Link>
          </div>
        </section>
      </article>
    </PublicSiteLayout>
  );
};
