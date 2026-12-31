'use client';

import React from 'react';
import { Award, Crown, Shield, Sparkles } from 'lucide-react';

export type LoyaltyTierKey = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface TierMeta {
  key: LoyaltyTierKey;
  label: string;
  minPoints: number;
  nextTierLabel: string | null;
  nextThreshold: number | null;
  perk: string;
  badgeClass: string;
  barClass: string;
}

const TIER_MAP: Record<LoyaltyTierKey, TierMeta> = {
  bronze: {
    key: 'bronze',
    label: 'Bronze Member',
    minPoints: 0,
    nextTierLabel: 'Silver',
    nextThreshold: 500,
    perk: '1x points on every QR table order',
    badgeClass: 'bg-amber-900/35 text-amber-200 border border-amber-400/30',
    barClass: 'bg-amber-400',
  },
  silver: {
    key: 'silver',
    label: 'Silver Member',
    minPoints: 500,
    nextTierLabel: 'Gold',
    nextThreshold: 1500,
    perk: '1.25x points + priority table requests',
    badgeClass: 'bg-slate-200/20 text-slate-100 border border-slate-300/35',
    barClass: 'bg-slate-200',
  },
  gold: {
    key: 'gold',
    label: 'Gold Member',
    minPoints: 1500,
    nextTierLabel: 'Platinum',
    nextThreshold: 3500,
    perk: '1.5x points + complimentary birthday dessert',
    badgeClass: 'bg-[#FF943B]/25 text-[#FFD29D] border border-[#FF943B]/45',
    barClass: 'bg-[#FF943B]',
  },
  platinum: {
    key: 'platinum',
    label: 'Platinum VIP',
    minPoints: 3500,
    nextTierLabel: null,
    nextThreshold: null,
    perk: '2x points + exclusive chef specials & VIP seating',
    badgeClass: 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40',
    barClass: 'bg-emerald-400',
  },
};

export function normalizeTier(raw?: string | null, points = 0): LoyaltyTierKey {
  const lower = (raw || '').toLowerCase().trim();
  if (lower.includes('plat') || lower.includes('vip')) return 'platinum';
  if (lower.includes('gold')) return 'gold';
  if (lower.includes('silver')) return 'silver';
  if (lower.includes('bronze')) return 'bronze';
  if (points >= 3500) return 'platinum';
  if (points >= 1500) return 'gold';
  if (points >= 500) return 'silver';
  return 'bronze';
}

export function getTierMeta(raw?: string | null, points = 0): TierMeta {
  return TIER_MAP[normalizeTier(raw, points)];
}

export function TierBadge({
  tier,
  points = 0,
  compact = false,
  lightSurface = false,
}: {
  tier?: string | null;
  points?: number;
  compact?: boolean;
  lightSurface?: boolean;
}) {
  const meta = getTierMeta(tier, points);
  const Icon =
    meta.key === 'platinum'
      ? Crown
      : meta.key === 'gold'
        ? Sparkles
        : meta.key === 'silver'
          ? Award
          : Shield;

  const lightCls =
    meta.key === 'platinum'
      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
      : meta.key === 'gold'
        ? 'bg-amber-100 text-amber-900 border border-amber-300'
        : meta.key === 'silver'
          ? 'bg-slate-100 text-slate-800 border border-slate-300'
          : 'bg-orange-100 text-orange-900 border border-orange-300';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[12px]'
      } ${lightSurface ? lightCls : meta.badgeClass}`}
    >
      <Icon className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={2.2} />
      <span>{compact ? meta.label.replace(' Member', '').replace(' VIP', '') : meta.label}</span>
    </span>
  );
}

export function TierProgressCard({
  tier,
  points,
  lightSurface = false,
}: {
  tier?: string | null;
  points: number;
  lightSurface?: boolean;
}) {
  const meta = getTierMeta(tier, points);
  const nextThreshold = meta.nextThreshold;
  const pct = nextThreshold
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(((points - meta.minPoints) / Math.max(1, nextThreshold - meta.minPoints)) * 100)
        )
      )
    : 100;
  const remaining = nextThreshold ? Math.max(0, nextThreshold - points) : 0;

  return (
    <div
      className={`rounded-2xl p-4 ${
        lightSurface
          ? 'border border-black/10 bg-black/[0.03] text-[#1C1C1C]'
          : 'border border-white/15 bg-white/10 text-white'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TierBadge tier={meta.key} points={points} lightSurface={lightSurface} />
        <span className="text-[12px] font-bold tabular-nums opacity-85">
          {points.toLocaleString()} pts
        </span>
      </div>

      <p className="mt-2 text-[12px] opacity-80">{meta.perk}</p>

      <div className="mt-3">
        <div
          className={`h-2 w-full overflow-hidden rounded-full ${
            lightSurface ? 'bg-black/10' : 'bg-white/15'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${meta.barClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] font-medium opacity-75">
          {nextThreshold
            ? `${remaining.toLocaleString()} pts away from ${meta.nextTierLabel}`
            : 'Top tier unlocked — maximum rewards active'}
        </p>
      </div>
    </div>
  );
}
