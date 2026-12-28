import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Compass,
  GraduationCap,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { PublicSiteLayout } from '../components/layout/PublicSiteLayout.tsx';
import {
  OFFICIAL_FOUNDER_CREDIT,
  OFFICIAL_FOUNDER_NAME,
  OFFICIAL_INSTITUTION,
  OFFICIAL_LOCATION,
  OFFICIAL_ORG_ID,
  OFFICIAL_PERSON_ID,
  SITE_NAME,
  SITE_URL,
  useSeoMetadata,
} from '../lib/seo.ts';

export const AboutPage: React.FC = () => {
  useSeoMetadata({
    title: 'About Campus Life – Student Academic Platform',
    description:
      'Learn about Campus Life, a student-focused academic platform founded by Aman Rajput at HCST Mathura for syllabus PDFs, notes, important questions, and PYQs.',
    canonicalPath: '/about',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: 'About Campus Life',
      url: `${SITE_URL}/about`,
      description:
        'Information about the mission, academic resources, and creator behind Campus Life.',
      mainEntity: {
        '@id': OFFICIAL_ORG_ID,
        '@type': 'Organization',
        name: SITE_NAME,
        url: SITE_URL,
        founder: {
          '@id': OFFICIAL_PERSON_ID,
          '@type': 'Person',
          name: OFFICIAL_FOUNDER_NAME,
          jobTitle: 'Founder & Developer',
        },
      },
    },
  });

  return (
    <PublicSiteLayout>
      <article className="space-y-10">
        <header className="rounded-3xl border border-[#DCE5F5] bg-white p-6 shadow-xs sm:p-10">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
            <Sparkles className="h-4 w-4 text-[#FFC83D]" />
            <span>About {SITE_NAME}</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#102A66] sm:text-4xl">
            Built to Make College Academics Simpler and More Organized
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#4A608A] sm:text-base">
            <strong>{SITE_NAME}</strong> is a student-focused academic platform designed to bring
            syllabus PDFs, subjects, class notes, study materials, important questions,
            previous-year question papers (PYQs), and academic updates together in one clean,
            dependable workspace.
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#4A608A] sm:text-base">
            Conceived and built independently by <strong>{OFFICIAL_FOUNDER_NAME}</strong> at{' '}
            <strong>{OFFICIAL_INSTITUTION}</strong>, {OFFICIAL_LOCATION}, {SITE_NAME} helps
            students spend less time searching across scattered chats and folders and more time
            focusing on learning and exam preparation.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/features"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1454E8] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0E3EB5]"
            >
              <span>Explore Features</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/founder"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#DCE5F5] bg-[#F8FAFF] px-5 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
            >
              <span>Meet the Founder</span>
            </Link>
          </div>
        </header>

        <section aria-labelledby="about-mission-heading" className="grid gap-5 md:grid-cols-3">
          <h2 id="about-mission-heading" className="sr-only">
            Core principles of Campus Life
          </h2>

          <div className="rounded-2xl border border-[#DCE5F5] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
              <BookOpen className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-heading text-base font-bold text-[#102A66]">
              Focused Study Library
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
              Syllabus PDFs, subject notes, unit-wise important questions, PUT PDFs, and external
              PYQs are structured clearly by course, branch, semester, and 1st-year group.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5F5] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF6DB] text-[#B77900]">
              <Compass className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-heading text-base font-bold text-[#102A66]">
              Built for Real Semesters
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
              Students choose their academic profile once during onboarding so their dashboard,
              subjects, and exam resources stay relevant to what they actually study.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5F5] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-heading text-base font-bold text-[#102A66]">
              Protected Student Access
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
              Personal student dashboards, saved bookmarks, profiles, and administrative tools are
              kept private behind authenticated accounts and role-based permissions.
            </p>
          </div>
        </section>

        <section
          aria-labelledby="about-origin-heading"
          className="grid gap-6 rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:grid-cols-2 sm:p-8"
        >
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
              <GraduationCap className="h-4 w-4" />
              <span>Project Identity</span>
            </div>
            <h2
              id="about-origin-heading"
              className="font-display text-2xl font-bold text-[#102A66]"
            >
              Official Credit &amp; Institution
            </h2>
            <p className="text-sm leading-relaxed text-[#4A608A]">
              {SITE_NAME} is an independent student-led project developed to support college
              learners. It is not an official administrative portal of any university or college.
            </p>
            <dl className="space-y-2 pt-2 text-sm">
              <div className="flex flex-col border-b border-[#EDF2FA] pb-2 sm:flex-row sm:justify-between">
                <dt className="font-semibold text-[#546B94]">Official Credit</dt>
                <dd className="font-bold text-[#102A66]">{OFFICIAL_FOUNDER_CREDIT}</dd>
              </div>
              <div className="flex flex-col border-b border-[#EDF2FA] pb-2 sm:flex-row sm:justify-between">
                <dt className="font-semibold text-[#546B94]">Institution</dt>
                <dd className="font-semibold text-[#102A66]">{OFFICIAL_INSTITUTION}</dd>
              </div>
              <div className="flex flex-col pb-1 sm:flex-row sm:justify-between">
                <dt className="font-semibold text-[#546B94]">Location</dt>
                <dd className="font-semibold text-[#102A66]">{OFFICIAL_LOCATION}</dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col justify-between rounded-2xl bg-[#F4F8FF] p-6">
            <div className="space-y-2">
              <Layers className="h-6 w-6 text-[#1454E8]" />
              <h3 className="font-heading text-lg font-bold text-[#102A66]">
                Explore More of {SITE_NAME}
              </h3>
              <p className="text-xs leading-relaxed text-[#4A608A] sm:text-sm">
                Learn more about the developer behind the platform, see every study tool available,
                meet the team, or reach out with feedback.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                to="/founder"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-4 py-2 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
              >
                Founder Profile
              </Link>
              <Link
                to="/team"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-4 py-2 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
              >
                <Users className="h-3.5 w-3.5" />
                Team
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-4 py-2 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
              >
                Contact
              </Link>
            </div>
          </div>
        </section>
      </article>
    </PublicSiteLayout>
  );
};
