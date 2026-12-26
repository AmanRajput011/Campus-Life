import React from 'react';
import { MascotImage } from './MascotImage.tsx';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  variant?: 'robot' | 'student';
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  variant = 'robot',
}) => (
  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#1454E8]/20 bg-[#F8FAFF] px-6 py-12 text-center">
    <MascotImage
      src={variant === 'robot' ? CAMPUS_ASSETS.robotHelper : CAMPUS_ASSETS.studentAvatar}
      alt="Campus Life mascot"
      className="h-24 w-24 rounded-2xl object-contain mix-blend-multiply"
    />
    <h3 className="mt-4 font-heading text-base font-bold text-[#102A66]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#4A608A]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="campus-btn-primary mt-5 rounded-full px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
