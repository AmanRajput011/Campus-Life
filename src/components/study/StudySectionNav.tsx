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
      className="mt-4 grid w-full grid-cols-2 gap-1 rounded-xl border border-[#DCE5F5] bg-[#EEF4FF] p-1 sm:max-w-[360px]"
    >
      <Link
        to="/syllabus"
        aria-current={active === 'syllabus' ? 'page' : undefined}
        className={`flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] px-3 text-xs font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1955DC]/40 sm:min-h-[38px] sm:text-[13px] ${
          active === 'syllabus'
            ? 'bg-[#1955DC] text-white shadow-[0_4px_12px_-4px_rgba(25,85,220,0.5)]'
            : 'text-[#39517F] hover:bg-white/80 hover:text-[#1955DC]'
        }`}
      >
        <GraduationCap className="h-4 w-4 shrink-0" />
        <span className="truncate">Syllabus</span>
      </Link>

      <Link
        to="/materials"
        aria-current={active === 'materials' ? 'page' : undefined}
        className={`flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] px-3 text-xs font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1955DC]/40 sm:min-h-[38px] sm:text-[13px] ${
          active === 'materials'
            ? 'bg-[#1955DC] text-white shadow-[0_4px_12px_-4px_rgba(25,85,220,0.5)]'
            : 'text-[#39517F] hover:bg-white/80 hover:text-[#1955DC]'
        }`}
      >
        <BookOpen className="h-4 w-4 shrink-0" />
        <span className="truncate">Notes &amp; Materials</span>
      </Link>
    </nav>
  );
};
