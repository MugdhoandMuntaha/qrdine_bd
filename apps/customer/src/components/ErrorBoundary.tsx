'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallbackTitle?: string },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; fallbackTitle?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <GracefulErrorCard
        title={this.props.fallbackTitle || 'Something went wrong'}
        message={this.state.message}
        onRetry={() => this.setState({ hasError: false, message: '' })}
      />
    );
  }
}

export function GracefulErrorCard({
  title = 'Could not load this view',
  message = 'A temporary network or rendering issue occurred. Your saved data is safe.',
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const handleHardReset = () => {
    try {
      window.sessionStorage.removeItem('qrdine_scroll_positions_v1');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <div className="mx-auto my-8 max-w-[520px] rounded-[24px] border border-red-400/30 bg-red-950/35 p-6 text-white shadow-lg">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-red-300">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-bold">{title}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-white/80">{message}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#FF943B] px-5 text-[13px] font-bold text-black transition hover:bg-[#FFA65C]"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
        )}
        <button
          type="button"
          onClick={handleHardReset}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-[13px] font-semibold text-white transition hover:bg-white/15"
        >
          Reload Page
        </button>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-[13px] font-semibold text-white transition hover:bg-white/15"
        >
          <Home className="h-4 w-4" />
          Home
        </Link>
      </div>
    </div>
  );
}
