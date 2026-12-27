import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Heart, Sparkles } from 'lucide-react';
import { CAMPUS_LOGO_URL } from '../components/ui/BrandLogo.tsx';
import { TeamShowcase } from '../components/team/TeamShowcase.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';

export const TeamPage: React.FC = () => {
  const { profile } = useAuth();
  const backTarget = profile ? (profile.onboardingCompleted ? '/profile' : '/onboarding') : '/welcome';
  const backLabel = profile ? 'Back to Profile' : 'Back to Welcome';

  return (
    <div className="min-h-dvh w-full bg-[#F8FAFF] text-[#102A66]">
      <header className="safe-pt sticky top-0 z-30 border-b border-[#DCE5F5]/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={CAMPUS_LOGO_URL}
              alt="Campus Life"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm"
            />
            <span className="truncate font-display text-lg font-bold text-[#102A66]">
              Campus Life
            </span>
          </div>

          <Link
            to={backTarget}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-semibold text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </header>

      <main className="safe-pb mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <section className="space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#1454E8] uppercase">
            <Sparkles className="h-4 w-4 text-[#FFC83D]" />
            <span>Our Team & Contributors</span>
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
          <p className="mt-4 text-xs font-medium text-white/75">
            Made with <span aria-label="love">❤️</span> by the Campus Life Team
          </p>
        </section>
      </main>
    </div>
  );
};
