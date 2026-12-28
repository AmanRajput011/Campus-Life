import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, LogIn } from 'lucide-react';
import { CAMPUS_LOGO_URL } from '../ui/BrandLogo.tsx';
import { useAuth } from '../../contexts/AuthContext.tsx';
import {
  OFFICIAL_FOUNDER_CREDIT,
  OFFICIAL_INSTITUTION,
  OFFICIAL_LOCATION,
  SITE_NAME,
} from '../../lib/seo.ts';

const PUBLIC_NAV_LINKS = [
  { to: '/about', label: 'About' },
  { to: '/features', label: 'Features' },
  { to: '/founder', label: 'Founder' },
  { to: '/team', label: 'Team' },
  { to: '/contact', label: 'Contact' },
] as const;

interface PublicSiteLayoutProps {
  children: React.ReactNode;
}

export const PublicSiteLayout: React.FC<PublicSiteLayoutProps> = ({ children }) => {
  const { profile } = useAuth();
  const location = useLocation();

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[#F8FAFF] text-[#102A66]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[#1454E8] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="safe-pt sticky top-0 z-30 border-b border-[#DCE5F5]/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 focus-visible:outline-none">
            <img
              src={CAMPUS_LOGO_URL}
              alt="Campus Life logo"
              className="h-9 w-9 shrink-0 rounded-xl object-contain shadow-sm"
            />
            <span className="truncate font-display text-lg font-bold tracking-tight text-[#102A66]">
              {SITE_NAME}
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {PUBLIC_NAV_LINKS.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#EAF2FF] text-[#1454E8]'
                      : 'text-[#4A608A] hover:bg-[#F3F7FF] hover:text-[#102A66]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <Link
            to={profile ? (profile.onboardingCompleted ? '/dashboard' : '/onboarding') : '/login'}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#1454E8] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0E3EB5]"
          >
            {profile ? (
              <>
                <span>Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </>
            )}
          </Link>
        </div>

        {/* Compact mobile public nav */}
        <nav
          aria-label="Mobile section navigation"
          className="flex items-center gap-1 overflow-x-auto border-t border-[#EDF2FA] px-4 py-2 md:hidden"
        >
          {PUBLIC_NAV_LINKS.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#EAF2FF] text-[#1454E8]'
                    : 'text-[#4A608A] hover:bg-[#F3F7FF] hover:text-[#102A66]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 focus:outline-none sm:px-6 sm:py-12 lg:px-8"
      >
        {children}
      </main>

      <footer className="safe-pb border-t border-[#DCE5F5] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-md space-y-2">
              <div className="flex items-center gap-2.5">
                <img
                  src={CAMPUS_LOGO_URL}
                  alt="Campus Life"
                  className="h-8 w-8 rounded-lg object-contain"
                />
                <span className="font-display text-base font-bold text-[#102A66]">{SITE_NAME}</span>
              </div>
              <p className="text-xs leading-relaxed text-[#4A608A]">
                A student-focused academic platform providing syllabus PDFs, subjects, notes, study
                materials, important questions, previous-year question papers, and academic updates.
              </p>
              <p className="text-xs font-semibold text-[#102A66]">{OFFICIAL_FOUNDER_CREDIT}</p>
              <p className="text-[11px] text-[#5A6E94]">
                {OFFICIAL_INSTITUTION}, {OFFICIAL_LOCATION}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-10 gap-y-2 text-xs font-medium text-[#4A608A]">
              <Link to="/about" className="transition hover:text-[#1454E8]">
                About Campus Life
              </Link>
              <Link to="/features" className="transition hover:text-[#1454E8]">
                Platform Features
              </Link>
              <Link to="/founder" className="transition hover:text-[#1454E8]">
                Founder &amp; Developer
              </Link>
              <Link to="/team" className="transition hover:text-[#1454E8]">
                Team &amp; Contributors
              </Link>
              <Link to="/contact" className="transition hover:text-[#1454E8]">
                Contact
              </Link>
              <Link to="/login" className="transition hover:text-[#1454E8]">
                Student Sign In
              </Link>
            </div>
          </div>

          <div className="mt-6 border-t border-[#EDF2FA] pt-4 text-[11px] text-[#5A6E94]">
            &copy; {new Date().getFullYear()} {SITE_NAME}. Built for students at{' '}
            {OFFICIAL_INSTITUTION}.
          </div>
        </div>
      </footer>
    </div>
  );
};
