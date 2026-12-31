'use client';

import React from 'react';

export function MenuSkeleton() {
  return (
    <div className="mx-auto max-w-[520px] space-y-6 px-4 pt-5 md:max-w-[920px]" aria-busy="true" aria-label="Loading menu">
      <div className="flex items-center justify-between gap-3">
        <div className="ct-skeleton h-10 w-44 rounded-full" />
        <div className="flex gap-2">
          <div className="ct-skeleton h-10 w-10 rounded-full" />
          <div className="ct-skeleton h-10 w-10 rounded-full" />
        </div>
      </div>

      <div className="ct-skeleton h-36 w-full rounded-[28px]" />

      <div className="flex gap-2 overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="ct-skeleton h-10 w-24 shrink-0 rounded-full" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="ct-skeleton h-44 rounded-[26px]" />
        ))}
      </div>
    </div>
  );
}

export function OrdersSkeleton() {
  return (
    <div className="mx-auto max-w-[520px] space-y-5 px-4 pt-5 md:max-w-[920px]" aria-busy="true" aria-label="Loading orders">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="ct-skeleton h-24 rounded-2xl" />
        ))}
      </div>
      <div className="ct-skeleton h-12 w-full rounded-2xl" />
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="ct-skeleton h-28 w-full rounded-[24px]" />
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading table">
      <div className="ct-skeleton h-11 w-full rounded-xl" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="ct-skeleton h-14 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[920px] space-y-6 px-4 pt-6" aria-busy="true" aria-label="Loading page">
      <div className="ct-skeleton h-10 w-56 rounded-xl" />
      <div className="ct-skeleton h-40 w-full rounded-[24px]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="ct-skeleton h-32 rounded-[20px]" />
        <div className="ct-skeleton h-32 rounded-[20px]" />
      </div>
    </div>
  );
}
