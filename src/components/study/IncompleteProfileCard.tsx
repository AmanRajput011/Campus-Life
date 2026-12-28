import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ArrowRight } from 'lucide-react';

interface IncompleteProfileCardProps {
  title?: string;
  description?: string;
  buttonLabel?: string;
}

export const IncompleteProfileCard: React.FC<IncompleteProfileCardProps> = ({
  title = 'Complete your academic profile to access personalized study materials.',
  description = 'Save your university, degree/course, branch, academic year, and current semester once in Profile Settings so Campus Life automatically loads your syllabus, notes, subjects, important questions, and PYQs.',
  buttonLabel = 'Update Academic Profile',
}) => {
  return (
    <section
      aria-label="Incomplete academic profile notice"
      className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-[#DCE5F5] bg-white px-5 py-10 text-center shadow-[0_10px_28px_-20px_rgba(23,54,111,0.2)] sm:py-12"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF2FF] text-[#1955DC]">
        <GraduationCap className="h-7 w-7" />
      </div>
      <h2 className="mt-4 max-w-lg font-heading text-base font-bold text-[#17366F] sm:text-lg">
        {title}
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#526A94] sm:text-sm">
        {description}
      </p>
      <Link
        to="/profile#academic"
        className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1955DC] px-5 text-xs font-semibold text-white shadow-[0_6px_16px_-8px_rgba(25,85,220,0.6)] transition hover:bg-[#1447BC] sm:text-sm"
      >
        <span>{buttonLabel}</span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
};
