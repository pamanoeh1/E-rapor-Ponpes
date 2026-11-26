import React from 'react';

interface EmblemLogoProps {
  className?: string;
  src?: string | null;
  alt?: string;
}

export const EmblemLogo: React.FC<EmblemLogoProps> = ({
  className = 'w-14 h-14',
  src,
  alt = 'Logo Pondok Pesantren',
}) => {
  if (src && src.trim()) {
    return (
      <img
        src={src.trim()}
        alt={alt}
        className={`${className} object-contain`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer Octagram (Rub el Hizb) */}
      <rect
        x="16"
        y="16"
        width="48"
        height="48"
        rx="3"
        stroke="#065F46"
        strokeWidth="2.5"
        fill="#ECFDF5"
      />
      <rect
        x="16"
        y="16"
        width="48"
        height="48"
        rx="3"
        transform="rotate(45 40 40)"
        stroke="#065F46"
        strokeWidth="2.5"
        fill="#ECFDF5"
        fillOpacity="0.85"
      />
      <circle cx="40" cy="40" r="20" fill="#064E3B" />
      {/* Open Kitab */}
      <path
        d="M27 34C27 32.8954 27.8954 32 29 32H39V49C36.2 47.5 32.8 47.2 28.6 47.8C27.6 47.9 27 47.1 27 46.1V34Z"
        fill="#FFFFFF"
      />
      <path
        d="M53 34C53 32.8954 52.1046 32 51 32H41V49C43.8 47.5 47.2 47.2 51.4 47.8C52.4 47.9 53 47.1 53 46.1V34Z"
        fill="#F8FAFC"
      />
      <line x1="40" y1="31" x2="40" y2="50" stroke="#D97706" strokeWidth="1.5" />
      {/* Top Crescent */}
      <path
        d="M40 24C38.4 24 37.1 25.2 37.1 26.8C37.1 28.4 38.4 29.6 40 29.6C40.9 29.6 41.7 29.2 42.2 28.5C41.2 28.7 40.1 28 40.1 26.8C40.1 25.6 41.2 24.9 42.2 25.1C41.7 24.4 40.9 24 40 24Z"
        fill="#FBBF24"
      />
    </svg>
  );
};
