import React from 'react';

interface DuoLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export const DuoLogo: React.FC<DuoLogoProps> = ({ size = 34, showWordmark = true }) => {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="48" height="48" rx="16" fill="#FFE2CE" />
        {/* Two small leaning characters whose curved silhouettes form a heart */}
        <path
          d="M24 37C16.5 32.2 11 26.8 11 20.4C11 16.2 14.2 13 18.2 13C20.8 13 22.9 14.3 24 16.3C25.1 14.3 27.2 13 29.8 13C33.8 13 37 16.2 37 20.4C37 26.8 31.5 32.2 24 37Z"
          fill="#FFF9F2"
          stroke="#2B2130"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Left character (Coral Peach) */}
        <circle cx="18.5" cy="21" r="4.8" fill="#FF7F6B" stroke="#2B2130" strokeWidth="1.8" />
        <circle cx="17.2" cy="20.6" r="0.9" fill="#2B2130" />
        <circle cx="19.8" cy="20.6" r="0.9" fill="#2B2130" />
        {/* Right character (Soft Plum Lavender) */}
        <circle cx="29.5" cy="21" r="4.8" fill="#8D72B5" stroke="#2B2130" strokeWidth="1.8" />
        <circle cx="28.2" cy="20.6" r="0.9" fill="#2B2130" />
        <circle cx="30.8" cy="20.6" r="0.9" fill="#2B2130" />
      </svg>
      {showWordmark && (
        <span className="font-display font-extrabold text-xl tracking-tight text-[#2B2130] whitespace-nowrap">
          DUO
        </span>
      )}
    </div>
  );
};
