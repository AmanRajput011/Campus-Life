import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  GraduationCap,
  MapPin,
  MessageSquare,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { PublicSiteLayout } from '../components/layout/PublicSiteLayout.tsx';
import {
  OFFICIAL_FOUNDER_CREDIT,
  OFFICIAL_FOUNDER_NAME,
  OFFICIAL_INSTITUTION,
  OFFICIAL_LOCATION,
  OFFICIAL_ORG_ID,
  SITE_NAME,
  SITE_URL,
  useSeoMetadata,
} from '../lib/seo.ts';

export const ContactPage: React.FC = () => {
  useSeoMetadata({
    title: 'Contact Campus Life – Support & Feedback',
    description:
      'Contact Campus Life for feedback, academic resource updates, or general inquiries. Founded by Aman Rajput at Hindustan College of Science and Technology (HCST), Mathura.',
    canonicalPath: '/contact',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      name: `Contact ${SITE_NAME}`,
      url: `${SITE_URL}/contact`,
      description:
        'Official contact and feedback information for the Campus Life student academic platform.',
      mainEntity: {
        '@id': OFFICIAL_ORG_ID,
      },
    },
  });

  return (
    <PublicSiteLayout>
      <article className="space-y-8">
        <header className="rounded-3xl border border-[#DCE5F5] bg-white p-6 shadow-xs sm:p-10">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1454E8]">
            <Sparkles className="h-4 w-4 text-[#FFC83D]" />
            <span>Contact &amp; Feedback</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#102A66] sm:text-4xl">
            Get in Touch with {SITE_NAME}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A608A] sm:text-base">
            Have feedback, a syllabus correction, or a question about {SITE_NAME}? Reach out through
            the official channels below.
          </p>
        </header>

        <section aria-labelledby="contact-details-heading" className="grid gap-5 md:grid-cols-2">
          <h2 id="contact-details-heading" className="sr-only">
            Official contact details and feedback options
          </h2>

          <div className="rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF2FF] text-[#1454E8]">
              <UserCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-heading text-lg font-bold text-[#102A66]">
              Project Leadership
            </h3>
            <p className="mt-2 text-sm font-semibold text-[#102A66]">{OFFICIAL_FOUNDER_CREDIT}</p>
            <div className="mt-4 space-y-2.5 text-sm text-[#4A608A]">
              <p className="flex items-start gap-2">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[#1454E8]" />
                <span>{OFFICIAL_INSTITUTION}</span>
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1454E8]" />
                <span>{OFFICIAL_LOCATION}</span>
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/founder"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-[#F8FAFF] px-4 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
              >
                <span>Founder Profile ({OFFICIAL_FOUNDER_NAME})</span>
              </Link>
              <Link
                to="/team"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-[#F8FAFF] px-4 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
              >
                <span>Team Directory</span>
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DCE5F5] bg-white p-6 sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF6DB] text-[#B77900]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-heading text-lg font-bold text-[#102A66]">
              Content Corrections &amp; Student Support
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A608A]">
              Signed-in students can report outdated PDFs, missing subjects, or broken links
              directly inside {SITE_NAME} so the team can review and resolve them quickly.
            </p>
            <p className="mt-3 text-xs leading-relaxed text-[#5A6E94]">
              For project inquiries or collaboration, visit the{' '}
              <Link to="/founder" className="font-semibold text-[#1454E8] hover:underline">
                Founder profile page
              </Link>{' '}
              or check our{' '}
              <Link to="/team" className="font-semibold text-[#1454E8] hover:underline">
                Team &amp; Contributors page
              </Link>
              .
            </p>
            <div className="mt-5">
              <Link
                to="/login"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#1454E8] px-5 text-xs font-bold text-white transition hover:bg-[#0E3EB5]"
              >
                <span>Sign In to {SITE_NAME}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </article>
    </PublicSiteLayout>
  );
};
