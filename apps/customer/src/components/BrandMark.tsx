import React from 'react';

/**
 * Stylized flaming frying-pan mark matching the Dribbble Food Ordering App identity.
 */
export function BrandMark({ className = 'h-9 w-9 text-[#FF943B]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Flames */}
      <path
        d="M19.5 23.5c-2.2-1.8-3.4-4.7-2.4-8.1 1 2 2.4 2.4 2.4 2.4-.5-3.4 1.3-7.3 4.3-9.3-.4 3 .9 4.7 2.2 6 .5-1.3.7-2.5.4-3.7 2.5 2.1 3.7 5.6 2.3 9.2-.7 1.8-2 3-3.4 3.7 1.2-1.4 1.3-3.4.3-4.9-.3 1.5-1.2 2.4-2.1 2.9-.8-1.4-1.3-2.9-.8-4.5-1.6 1.5-2.6 3.7-1.6 6.3h-1.6z"
        fill="currentColor"
      />
      {/* Skillet body */}
      <path
        d="M9 28.5c0-1.1.9-2 2-2h22.5c1.1 0 2 .9 2 2v1.2c0 5.4-4.4 9.8-9.8 9.8h-6.9C13.4 39.5 9 35.1 9 29.7v-1.2z"
        fill="currentColor"
      />
      {/* Rim shine */}
      <rect x="11.5" y="29" width="21" height="2" rx="1" fill="#6D0D02" fillOpacity="0.45" />
      {/* Handle */}
      <path
        d="M34 27.6l9.6-4.2a2 2 0 0 1 1.6 3.66l-9.6 4.2a2 2 0 0 1-1.6-3.66z"
        fill="currentColor"
      />
      <circle cx="43.2" cy="25.5" r="0.9" fill="#6D0D02" />
    </svg>
  );
}
