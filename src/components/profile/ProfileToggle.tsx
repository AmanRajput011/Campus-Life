import React from 'react';

interface ProfileToggleProps {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  description?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
}

export const ProfileToggle: React.FC<ProfileToggleProps> = ({
  id,
  checked,
  onChange,
  title,
  description,
  disabled = false,
  icon,
}) => {
  return (
    <div
      className={`flex min-h-[48px] items-center justify-between gap-3 py-2 transition-colors ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <label
        htmlFor={id}
        className={`flex min-w-0 flex-1 items-center gap-2.5 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      >
        {icon && (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
              checked ? 'bg-[#EAF2FF] text-[#1454E8]' : 'bg-slate-100 text-[#4A608A]'
            }`}
          >
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold leading-snug text-[#102A66]">{title}</span>
          {description && (
            <span className="mt-0.5 block text-[11px] leading-snug text-[#4A608A]">{description}</span>
          )}
        </span>
      </label>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1454E8] ${
          checked ? 'bg-[#1454E8]' : 'bg-[#CBD5E1]'
        } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
};
