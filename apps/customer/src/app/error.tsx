'use client';

import React, { useEffect } from 'react';
import { GracefulErrorCard } from '@/components/ErrorBoundary';

export default function CustomerGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Customer route error:', error);
  }, [error]);

  return (
    <div className="ct-shell flex min-h-screen items-center justify-center px-4 py-12">
      <GracefulErrorCard
        title="We hit a snag loading this page"
        message={error?.message || 'Please retry or return to the home screen.'}
        onRetry={reset}
      />
    </div>
  );
}
