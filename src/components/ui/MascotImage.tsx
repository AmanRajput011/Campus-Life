import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface MascotImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackSrc?: string;
  fallbackLabel?: string;
}

export const MascotImage: React.FC<MascotImageProps> = ({
  src,
  alt,
  className = '',
  fallbackSrc,
  fallbackLabel,
}) => {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(src);
    setFailed(false);
  }, [src, fallbackSrc]);

  const handleError = () => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
      return;
    }
    setFailed(true);
  };

  if (failed || !currentSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF2FF] to-[#D8E7FF] text-[#1454E8] ${className}`}
        role="img"
        aria-label={alt}
      >
        <GraduationCap className="h-8 w-8 opacity-80" />
        {fallbackLabel && <span className="mt-1 text-xs font-medium">{fallbackLabel}</span>}
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleError}
      className={className}
    />
  );
};
