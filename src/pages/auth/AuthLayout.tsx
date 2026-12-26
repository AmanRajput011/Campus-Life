import React, { useState } from 'react';
import { Bell, BookOpen, CalendarDays, FileText, X } from 'lucide-react';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';
import { MascotImage } from '../../components/ui/MascotImage.tsx';

interface AuthLayoutProps {
  children: React.ReactNode;
  showSideProps?: boolean;
}

const SIGNPOST_INFO: Record<string, { title: string; desc: string }> = {
  Notes: {
    title: 'Verified Unit-wise Notes',
    desc: 'Browse class notes, PDFs, revision sheets, practical files, and official syllabi organized by semester and subject.',
  },
  Exams: {
    title: 'PUT & External Semester Exams',
    desc: 'Dedicated exam hubs for PUT (Pre-University Test) and External Semester Examination (AKTU) with schedules and revision checklists.',
  },
  PYQs: {
    title: 'Previous-Year Papers',
    desc: 'Find university question papers filtered by year, session, branch, and examination type.',
  },
  Notifications: {
    title: 'Campus Announcements',
    desc: 'Get timely notices for exam schedules, new material uploads, and syllabus revisions.',
  },
};

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, showSideProps = true }) => {
  const [activeSign, setActiveSign] = useState<string | null>(null);

  return (
    <div className="safe-pt safe-pb relative flex min-h-dvh w-full items-center justify-center overflow-x-clip px-3 py-5 sm:px-6 sm:py-8">
      {/* Sunny 3D Cartoon Campus Backdrop */}
      <div className="fixed inset-0 -z-10 overflow-hidden bg-[#5BA8FF]">
        <MascotImage
          src={CAMPUS_ASSETS.backdrop}
          alt="Sunny 3D college campus backdrop"
          className="h-full w-full object-cover object-center scale-[1.01]"
        />
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(20, 84, 232, 0.12) 0%, rgba(255, 255, 255, 0.04) 45%, rgba(16, 42, 102, 0.16) 100%)',
          }}
        />
      </div>

      {/* Main Reference Composition Container */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1180px] items-center justify-center gap-6 lg:gap-10">
        {/* Left Decorative Campus Elements (Desktop) */}
        {showSideProps && (
          <div className="hidden lg:flex w-[250px] shrink-0 flex-col items-start justify-between self-stretch py-6">
            {/* Wooden Signpost matching reference image */}
            <div className="relative ml-2 mt-10 flex flex-col items-start gap-2.5">
              {/* Wooden Post */}
              <div
                className="pointer-events-none absolute -bottom-16 left-7 top-[-16px] w-4 rounded-t-md"
                style={{
                  background: 'linear-gradient(90deg, #7A4722 0%, #A96E42 50%, #6D3D1C 100%)',
                  boxShadow: '2px 4px 10px rgba(0,0,0,0.28)',
                }}
              />
              {[
                { key: 'Notes', label: 'Notes', Icon: BookOpen },
                { key: 'Exams', label: 'Exams', Icon: CalendarDays },
                { key: 'PYQs', label: 'PYQs', Icon: FileText },
                { key: 'Notifications', label: 'Notifications', Icon: Bell },
              ].map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveSign(activeSign === key ? null : key)}
                  className="wood-sign-btn relative flex min-w-[172px] items-center gap-3 rounded-l-lg rounded-r-[1.25rem] px-4 py-2.5 text-left text-sm font-semibold text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFC83D]"
                  style={{
                    clipPath: 'polygon(0% 0%, 88% 0%, 100% 50%, 88% 100%, 0% 100%)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#FFE8B6]" />
                  <span className="pr-2 whitespace-nowrap">{label}</span>
                </button>
              ))}

              {activeSign && SIGNPOST_INFO[activeSign] && (
                <div className="mt-4 w-[228px] rounded-2xl border border-white/70 bg-white/95 p-3.5 text-left shadow-xl backdrop-blur-sm">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading text-xs font-bold text-[#102A66]">
                      {SIGNPOST_INFO[activeSign].title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSign(null)}
                      aria-label="Close info"
                      className="text-[#4A608A] hover:text-[#102A66]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A608A]">
                    {SIGNPOST_INFO[activeSign].desc}
                  </p>
                </div>
              )}
            </div>

            {/* Colorful Books Stack & Campus Life Pencil Mug */}
            <div className="mt-auto overflow-hidden rounded-3xl border-2 border-white/75 bg-[#EAF2FF] p-1 shadow-[0_18px_36px_-10px_rgba(16,42,102,0.35)]">
              <MascotImage
                src={CAMPUS_ASSETS.booksMug}
                alt="Stack of B.Tech, BCA, BBA, and more textbooks with Campus Life pencil mug"
                className="h-44 w-44 rounded-2xl object-cover"
              />
            </div>
          </div>
        )}

        {/* Center Warm-White Rounded Card Panel */}
        <div className="relative w-full max-w-[440px] min-w-0">
          {/* Arched top crest accent matching reference */}
          <div
            aria-hidden="true"
            className="mx-auto -mb-8 h-12 w-[78%] rounded-t-[2.5rem] bg-[#FFFDF9] shadow-[0_-10px_25px_-12px_rgba(16,42,102,0.2)] sm:h-14 sm:rounded-t-[3rem]"
          />
          <div className="campus-login-panel relative overflow-hidden rounded-[1.75rem] border border-white/90 px-4 pb-5 pt-5 sm:rounded-[2.25rem] sm:px-7 sm:pb-7">
            {children}
          </div>
        </div>

        {/* Right Decorative Laptop Element (Desktop) */}
        {showSideProps && (
          <div className="hidden lg:flex w-[250px] shrink-0 flex-col items-end justify-end self-stretch py-6">
            <div className="overflow-hidden rounded-3xl border-2 border-white/80 bg-[#102A66] shadow-[0_20px_40px_-10px_rgba(16,42,102,0.45)]">
              <MascotImage
                src={CAMPUS_ASSETS.laptopDesk}
                alt="Laptop displaying Dream Big Achieve More"
                className="h-40 w-[236px] object-cover"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
