import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, GraduationCap } from 'lucide-react';

interface StudySectionNavProps {
  active: 'syllabus' | 'materials';
}

export const StudySectionNav: React.FC<StudySectionNavProps> = ({ active }) => {
  return (
    <nav
      aria-label="Study sections"
      className="mt-3 grid w-full grid-cols-2 gap-1 rounded-2xl border border-[#DCE5F5]/90 bg-[#EAF2FF] p-1 sm:mt-4 sm:max-w-[392px]"
    >
      <Link
        to="/syllabus"
        aria-current={active === 'syllabus' ? 'page' : undefined}
        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all duration-200 ease-out active:scale-[0.985] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]/40 sm:min-h-[40px] sm:text-[13px] ${
          active === 'syllabus'
            ? 'bg-[#1955DC] text-white shadow-[0_6px_14px_-6px_rgba(25,85,220,0.65)]'
            : 'text-[#39517F] hover:bg-white/85 hover:text-[#1454E8]'
        }`}
      >
        <GraduationCap className="h-4 w-4 shrink-0" strokeWidth={active === 'syllabus' ? 2.2 : 1.85} />
        <span>Syllabus</span>
      </Link>

      <Link
        to="/materials"
        aria-current={active === 'materials' ? 'page' : undefined}
        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-all duration-200 ease-out active:scale-[0.985] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]/40 sm:min-h-[40px] sm:text-[13px] ${
          active === 'materials'
            ? 'bg-[#1955DC] text-white shadow-[0_6px_14px_-6px_rgba(25,85,220,0.65)]'
            : 'text-[#39517F] hover:bg-white/85 hover:text-[#1454E8]'
        }`}
      >
        <BookOpen className="h-4 w-4 shrink-0" strokeWidth={active === 'materials' ? 2.2 : 1.85} />
        <span>Unit-wise Notes</span>
      </Link>
    </nav>
  );
};
