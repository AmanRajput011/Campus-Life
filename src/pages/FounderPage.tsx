import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
  Crown,
  ExternalLink,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  MapPin,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { PublicSiteLayout } from '../components/layout/PublicSiteLayout.tsx';
import {
  OFFICIAL_FOUNDER_CREDIT,
  OFFICIAL_FOUNDER_NAME,
  OFFICIAL_INSTITUTION,
  OFFICIAL_LOCATION,
  OFFICIAL_OG_IMAGE,
  OFFICIAL_ORG_ID,
  OFFICIAL_PERSON_ID,
  SITE_NAME,
  SITE_URL,
  useSeoMetadata,
} from '../lib/seo.ts';
import type { TeamMemberItem } from '../lib/types.ts';

const FOUNDER_COURSE_FULL = 'B.Tech Computer Science Engineering (AI/ML)';
const FOUNDER_COURSE_SHORT = 'B.Tech CSE (AI/ML)';
const FOUNDER_WEBSITE_URL = `${SITE_URL}/`;
const FOUNDER_LINKEDIN_URL = 'https://www.linkedin.com/in/aman-rajput-8956a7380';
const FOUNDER_GITHUB_URL = 'https://github.com/AmanRajput011';

const OFFICIAL_LINKS = [
  {
    label: SITE_NAME,
    subtitle: 'mycampuslife.ai.studio',
    href: FOUNDER_WEBSITE_URL,
    icon: Globe,
    tone: 'bg-[#EAF2FF] text-[#1454E8]',
  },
  {
    label: 'LinkedIn',
    subtitle: 'linkedin.com/in/aman-rajput-8956a7380',
    href: FOUNDER_LINKEDIN_URL,
    icon: Linkedin,
    tone: 'bg-[#EAF2FF] text-[#1454E8]',
  },
  {
    label: 'GitHub',
    subtitle: 'github.com/AmanRajput011',
    href: FOUNDER_GITHUB_URL,
    icon: Github,
    tone: 'bg-[#F4F8FF] text-[#102A66]',
  },
] as const;

export const FounderPage: React.FC = () => {
  const [founderPhoto, setFounderPhoto] = useState<string>('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/team', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { members: [] }))
      .then((data: { members?: TeamMemberItem[] }) => {
        if (!active) return;
        const founder = (data.members ?? []).find(
          (m) => m.memberGroup === 'founder',
        );
        if (founder?.avatarUrl) {
          setFounderPhoto(founder.avatarUrl);
          setImgFailed(false);
        }
      })
      .catch(() => {
        // Keep graceful AR fallback avatar if public team endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  useSeoMetadata({
    title: 'Aman Rajput – Founder & Developer of Campus Life',
    description:
      'Official profile of Aman Rajput, Founder & Developer of Campus Life and B.Tech CSE (AI/ML) student at Hindustan College of Science & Technology (HCST), Mathura.',
    canonicalPath: '/founder',
    ogType: 'profile',
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ProfilePage',
          '@id': `${SITE_URL}/founder#profilepage`,
          url: `${SITE_URL}/founder`,
          name: `${OFFICIAL_FOUNDER_NAME} – Founder & Developer of ${SITE_NAME}`,
          description:
            'Official founder profile of Aman Rajput, B.Tech CSE (AI/ML) student at Hindustan College of Science & Technology (HCST), Mathura, and creator of Campus Life.',
          mainEntity: {
            '@id': OFFICIAL_PERSON_ID,
          },
          isPartOf: {
            '@id': `${SITE_URL}/#website`,
          },
        },
        {
          '@type': 'Person',
          '@id': OFFICIAL_PERSON_ID,
          name: OFFICIAL_FOUNDER_NAME,
          jobTitle: 'Founder & Developer',
          url: `${SITE_URL}/founder`,
          description: `${OFFICIAL_FOUNDER_NAME} is a ${FOUNDER_COURSE_SHORT} student at HCST, Mathura, and the founder and developer of ${SITE_NAME}, a student-focused academic platform designed to make college resources and information more accessible.`,
          sameAs: [FOUNDER_LINKEDIN_URL, FOUNDER_GITHUB_URL],
          affiliation: {
            '@type': 'CollegeOrUniversity',
            name: OFFICIAL_INSTITUTION,
            address: {
              '@type': 'PostalAddress',
              addressLocality: 'Mathura',
              addressRegion: 'Uttar Pradesh',
              addressCountry: 'IN',
            },
          },
          founderOf: {
            '@id': OFFICIAL_ORG_ID,
          },
        },
        {
          '@type': 'Organization',
          '@id': OFFICIAL_ORG_ID,
          name: SITE_NAME,
          url: FOUNDER_WEBSITE_URL,
          logo: OFFICIAL_OG_IMAGE,
          description:
            'A student-focused academic platform providing syllabus PDFs, subjects, notes, study materials, important questions, previous-year question papers, and academic updates.',
          founder: {
            '@id': OFFICIAL_PERSON_ID,
          },
          creator: {
            '@id': OFFICIAL_PERSON_ID,
          },
        },
      ],
    },
  });

  return (
    <PublicSiteLayout>
      <article className="cl-enter space-y-8">
        {/* Founder Hero Card — Matches AboutPage, ContactPage & Campus Life theme */}
        <header className="rounded-3xl border border-[#DCE5F5] bg-white p-6 shadow-xs sm:p-10">
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:gap-8">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full border-4 border-[#FFC83D] bg-[#102A66] shadow-md sm:h-32 sm:w-32">
              {founderPhoto && !imgFailed ? (
                <img
                  src={founderPhoto}
                  alt={`${OFFICIAL_FOUNDER_NAME}, Founder & Developer of ${SITE_NAME}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-display text-3xl font-bold text-white">
                  AR
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF6DB] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#8A5A00]">
                <Crown className="h-3.5 w-3.5 text-[#D99100]" aria-hidden="true" />
                <span>Founder &amp; Developer</span>
              </div>

              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#102A66] sm:text-4xl">
                {OFFICIAL_FOUNDER_NAME}
              </h1>

              <p className="mt-1 text-sm font-semibold text-[#1454E8] sm:text-base">
                Founder &amp; Developer of {SITE_NAME}
              </p>

              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A608A]">
                {OFFICIAL_FOUNDER_NAME} is a {FOUNDER_COURSE_SHORT} student at HCST, Mathura, and
                the founder and developer of {SITE_NAME}, a student-focused academic platform
                designed to make college resources and information more accessible.
              </p>

              <div className="mt-4 flex flex-col items-center gap-2 text-xs text-[#4A608A] sm:flex-row sm:flex-wrap sm:items-start sm:gap-x-5 sm:gap-y-2 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 shrink-0 text-[#1454E8]" aria-hidden="true" />
                  <span>{OFFICIAL_INSTITUTION}, Mathura</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#1454E8]" aria-hidden="true" />
                  <span>{OFFICIAL_LOCATION}</span>
                </span>
              </div>

              <div className="mt-6 flex flex-wrap justify-center gap-3 sm:justify-start">
                <a
                  href={FOUNDER_WEBSITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#1454E8] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0E3EB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-2"
                >
                  <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Visit {SITE_NAME}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
                <a
                  href={FOUNDER_LINKEDIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-[#F8FAFF] px-5 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-2"
                >
                  <Linkedin className="h-3.5 w-3.5 shrink-0 text-[#1454E8]" aria-hidden="true" />
                  <span>LinkedIn</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                </a>
                <a
                  href={FOUNDER_GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-[#F8FAFF] px-5 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8] focus-visible:ring-offset-2"
                >
                  <Github className="h-3.5 w-3.5 shrink-0 text-[#102A66]" aria-hidden="true" />
                  <span>GitHub</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </header>

        {/* Education, Institution & Official Profiles */}
        <section
          aria-labelledby="founder-details-heading"
          className="grid gap-6 md:grid-cols-2"
        >
          <div className="rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:p-8">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>Education &amp; Identity</span>
            </div>
            <h2
              id="founder-details-heading"
              className="mt-2 font-display text-xl font-bold text-[#102A66] sm:text-2xl"
            >
              Academic Profile
            </h2>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex flex-col border-b border-[#EDF2FA] pb-3 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="font-semibold text-[#546B94]">Name</dt>
                <dd className="font-bold text-[#102A66] sm:text-right">{OFFICIAL_FOUNDER_NAME}</dd>
              </div>
              <div className="flex flex-col border-b border-[#EDF2FA] pb-3 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="font-semibold text-[#546B94]">Role</dt>
                <dd className="font-semibold text-[#102A66] sm:text-right">
                  {OFFICIAL_FOUNDER_CREDIT}
                </dd>
              </div>
              <div className="flex flex-col border-b border-[#EDF2FA] pb-3 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="font-semibold text-[#546B94]">Education</dt>
                <dd className="font-semibold text-[#102A66] sm:text-right">
                  {FOUNDER_COURSE_FULL}
                </dd>
              </div>
              <div className="flex flex-col pb-1 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="font-semibold text-[#546B94]">Institution</dt>
                <dd className="font-semibold text-[#102A66] sm:text-right">
                  {OFFICIAL_INSTITUTION}, Mathura
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:p-8">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Official Links</span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-[#102A66] sm:text-2xl">
              Connect &amp; Explore
            </h2>

            <ul className="mt-4 space-y-3">
              {OFFICIAL_LINKS.map(({ label, subtitle, href, icon: Icon, tone }) => (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[#DCE5F5] bg-[#F8FAFF] px-4 py-3 transition hover:border-[#1454E8]/35 hover:bg-[#EAF2FF]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-heading text-sm font-bold text-[#102A66] group-hover:text-[#1454E8]">
                          {label}
                        </span>
                        <span className="block truncate text-xs text-[#546B94]">{subtitle}</span>
                      </span>
                    </span>
                    <ExternalLink
                      className="h-4 w-4 shrink-0 text-[#546B94] transition group-hover:text-[#1454E8]"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Project Vision & Contributions */}
        <section
          aria-labelledby="founder-bio-heading"
          className="grid gap-6 md:grid-cols-2"
        >
          <div className="rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:p-8">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
              <Sparkles className="h-4 w-4 text-[#FFC83D]" aria-hidden="true" />
              <span>Vision</span>
            </div>
            <h2
              id="founder-bio-heading"
              className="mt-2 font-display text-xl font-bold text-[#102A66] sm:text-2xl"
            >
              Why {SITE_NAME} Was Created
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4A608A]">
              {OFFICIAL_FOUNDER_NAME} started {SITE_NAME} to solve an everyday college problem:
              essential academic resources—syllabus PDFs, subject notes, unit-wise important
              questions, and previous-year question papers—are often scattered across messaging
              groups and hard to find during exams.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#4A608A]">
              By organizing materials around each student&apos;s branch, semester, and academic
              group inside a fast, mobile-ready platform, {SITE_NAME} aims to keep exam preparation
              straightforward and accessible.
            </p>
            <p className="mt-3 text-xs leading-relaxed text-[#5A6E94]">
              {SITE_NAME} is an independent student-led project and is not an official
              administrative portal of any university or college.
            </p>
          </div>

          <div className="rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:p-8">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
              <Code2 className="h-4 w-4" aria-hidden="true" />
              <span>Role &amp; Focus</span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-[#102A66] sm:text-2xl">
              Key Contributions
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[#4A608A]">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1454E8]" />
                <span>Product vision and academic workflow design for college students.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1454E8]" />
                <span>Full-stack web application development, responsive UI/UX, and PWA support.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1454E8]" />
                <span>Database architecture, role-based access control, and security hardening.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1454E8]" />
                <span>Coordinating contributors who help keep academic content organized.</span>
              </li>
            </ul>
          </div>
        </section>

        {/* Matching Campus Life Gradient Banner */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#102A66] to-[#1454E8] p-6 text-white sm:flex-row sm:items-center sm:p-8">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">
              Meet Everyone Supporting {SITE_NAME}
            </h2>
            <p className="text-xs text-white/85 sm:text-sm">
              Explore the platform features, learn more about {SITE_NAME}, or view the full team.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/about"
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <span>About {SITE_NAME}</span>
            </Link>
            <Link
              to="/team"
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full bg-white px-5 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF]"
            >
              <span>View Team</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </article>
    </PublicSiteLayout>
  );
};
