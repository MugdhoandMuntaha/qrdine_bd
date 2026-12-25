import React from 'react';
import { cn } from './utils';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

const TONE_STYLE: Record<Tone, React.CSSProperties> = {
  neutral: {
    backgroundColor: 'var(--badge-neutral-bg)',
    color: 'var(--badge-neutral-text)',
    borderColor: 'var(--badge-neutral-border)',
  },
  success: {
    backgroundColor: 'var(--badge-success-bg)',
    color: 'var(--badge-success-text)',
    borderColor: 'var(--badge-success-border)',
  },
  warning: {
    backgroundColor: 'var(--badge-warning-bg)',
    color: 'var(--badge-warning-text)',
    borderColor: 'var(--badge-warning-border)',
  },
  danger: {
    backgroundColor: 'var(--badge-danger-bg)',
    color: 'var(--badge-danger-text)',
    borderColor: 'var(--badge-danger-border)',
  },
  info: {
    backgroundColor: 'var(--badge-info-bg)',
    color: 'var(--badge-info-text)',
    borderColor: 'var(--badge-info-border)',
  },
  accent: {
    backgroundColor: 'var(--badge-accent-bg)',
    color: 'var(--badge-accent-text)',
    borderColor: 'var(--badge-accent-border)',
  },
};

export function StatusBadge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      style={TONE_STYLE[tone]}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-4',
        className
      )}
    >
      {children}
    </span>
  );
}

export function orderStatusTone(status: string): Tone {
  switch (status) {
    case 'completed':
    case 'collected':
    case 'paid':
    case 'approved':
    case 'active':
    case 'open':
    case 'in_stock':
      return 'success';
    case 'ready':
    case 'accepted':
      return 'info';
    case 'preparing':
    case 'busy':
    case 'trial':
    case 'low_stock':
    case 'awaiting_verification':
      return 'warning';
    case 'delayed':
    case 'cancelled':
    case 'rejected':
    case 'failed':
    case 'suspended':
    case 'paused':
    case 'sold_out':
    case 'disputed':
      return 'danger';
    default:
      return 'neutral';
  }
}
