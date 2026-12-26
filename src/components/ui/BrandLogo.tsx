import React from 'react';

export const CAMPUS_LOGO_URL = '/assets/aistudio/file_00000000148c9211af43b181ac798264_49bfc25e.png';

export const BrandLogo: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  if (size === 'sm') {
    return (
      <div className="flex min-w-0 items-center gap-2 whitespace-nowrap sm:gap-2.5">
        <img
          src={CAMPUS_LOGO_URL}
          alt="Campus Life logo"
          className="h-8.5 w-8.5 rounded-xl object-contain shadow-sm shrink-0 sm:h-9 sm:w-9"
        />
        <span className="truncate font-display text-[17px] font-bold tracking-tight text-[#1454E8] sm:text-lg">
          Campus Life
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center">
      <img
        src={CAMPUS_LOGO_URL}
        alt="Campus Life — Study • Connect • Explore"
        className={`object-contain drop-shadow-md select-none ${
          size === 'lg' ? 'h-30 w-30 sm:h-34 sm:w-34' : 'h-24 w-24 sm:h-28 sm:w-28'
        }`}
      />
    </div>
  );
};

export const GoogleLogo: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);
