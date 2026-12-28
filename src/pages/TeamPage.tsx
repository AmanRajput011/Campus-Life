import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Sparkles } from 'lucide-react';
import { TeamShowcase } from '../components/team/TeamShowcase.tsx';
import { PublicSiteLayout } from '../components/layout/PublicSiteLayout.tsx';
import { OFFICIAL_ORG_ID, SITE_NAME, SITE_URL, useSeoMetadata } from '../lib/seo.ts';

export const TeamPage: React.FC = () => {
  useSeoMetadata({
    title: 'Team & Contributors – Campus Life',
    description:
      'Meet Aman Rajput (Founder & Developer) and the team and contributors supporting Campus Life, a student-focused academic platform at HCST Mathura.',
    canonicalPath: '/team',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: `${SITE_NAME} Team & Contributors`,
      url: `${SITE_URL}/team`,
      mainEntity: {
        '@id': OFFICIAL_ORG_ID,
      },
    },
  });

  return (
    <PublicSiteLayout>
      <div className="space-y-10">
        <section className="space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#1454E8] uppercase">
            <Sparkles className="h-4 w-4 text-[#FFC83D]" />
            <span>Our Team &amp; Contributors</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#102A66] sm:text-4xl">
            Meet the Team Behind Campus Life
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#4A608A] sm:text-base">
            Built together. Inspired by students. Every feature, guide, and update is crafted with
            care by our team and community helpers.
          </p>
        </section>

        <TeamShowcase variant="carousel" />

        <section className="rounded-3xl bg-gradient-to-br from-[#102A66] to-[#1454E8] px-6 py-8 text-center text-white sm:px-10 sm:py-10">
          <Heart className="mx-auto h-7 w-7 fill-[#FFC83D] text-[#FFC83D]" />
          <p className="mt-3 font-display text-xl font-bold sm:text-2xl">
            Every great idea becomes better when people build it together.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-white/85 sm:text-sm">
            Thank you to everyone who believed in this vision and helped bring Campus Life to
            reality.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              to="/founder"
              className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#102A66] transition hover:bg-[#EAF2FF]"
            >
              Founder Profile
            </Link>
            <Link
              to="/about"
              className="rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              About Campus Life
            </Link>
          </div>
        </section>
      </div>
    </PublicSiteLayout>
  );
};

