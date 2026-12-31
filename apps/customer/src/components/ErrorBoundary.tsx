'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircle, Home, RefreshCw } from 'lucide-react';
import { useCustomerTheme } from '@/lib/theme';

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
  const theme = useCustomerTheme();
  const isLight = theme === 'crispy_flame_cream' || theme === 'fresh_market_green';

  const handleHardReset = () => {
    try {
      window.sessionStorage.removeItem('qrdine_scroll_positions_v1');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <div
      className={`mx-auto my-8 max-w-[520px] rounded-[24px] border p-6 shadow-lg ${
        isLight
          ? 'border-red-200 bg-white text-[#1C1C1C]'
          : 'border-red-400/30 bg-red-950/35 text-white'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
            isLight ? 'bg-red-100 text-red-700' : 'bg-red-500/20 text-red-300'
          }`}
        >
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-bold">{title}</h3>
          <p
            className={`mt-1 text-[13px] leading-relaxed ${
              isLight ? 'text-[#545454]' : 'text-white/80'
            }`}
          >
            {message}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-[13px] font-bold transition ${
              theme === 'crispy_flame_cream'
                ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
                : theme === 'fresh_market_green'
                  ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
                  : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]'
            }`}
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
        )}
        <button
          type="button"
          onClick={handleHardReset}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition ${
            isLight
              ? 'border-black/15 bg-black/[0.04] text-[#1C1C1C] hover:bg-black/[0.08]'
              : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
          }`}
        >
          Reload Page
        </button>
        <Link
          href="/"
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition ${
            isLight
              ? 'border-black/15 bg-black/[0.04] text-[#1C1C1C] hover:bg-black/[0.08]'
              : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
          }`}
        >
          <Home className="h-4 w-4" />
          Home
        </Link>
      </div>
    </div>
  );
}
