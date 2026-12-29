'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Gamepad2, Users, X, Box } from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import type { GameMenuFood } from './FoodTicTacToe';
import { GAME_CATALOG, saveGameLaunchContext } from './gameCatalog';

export function MiniGamesModal({
  open,
  onClose,
  theme,
  restaurantName,
  menuFoods,
}: {
  open: boolean;
  onClose: () => void;
  theme: CustomerThemeKey;
  restaurantName: string;
  menuFoods: GameMenuFood[];
}) {
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const shellCls = isCrispy
    ? 'bg-[#FDEFE2] text-[#140905]'
    : isFresh
      ? 'bg-[#F6F6F6] text-[#1C1C1C]'
      : 'bg-[#6D0D02] text-white';

  const headerCls = isCrispy
    ? 'border-b border-[#EEDBC9] bg-[#FDFCFA]'
    : isFresh
      ? 'border-b border-[#E2EBE1] bg-white'
      : 'border-b border-white/12 bg-[#530901]/60';

  const cardCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] hover:border-[#E3430C]/55'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C] hover:border-[#03A601]'
      : 'border border-white/14 bg-[#530901]/80 text-white hover:border-[#FF943B]/60';

  const closeCls = isCrispy
    ? 'cf-icon-btn flex h-9 w-9 items-center justify-center rounded-full'
    : isFresh
      ? 'flex h-9 w-9 items-center justify-center rounded-full bg-[#F2F2F2] text-[#1C1C1C]'
      : 'fd-icon-btn !h-9 !w-9';

  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black';

  const mutedCls = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';

  function launchRoute(targetPath: string) {
    const returnTo =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : null;
    saveGameLaunchContext({
      restaurantName,
      menuFoods,
      returnTo,
      theme,
    });
    onClose();
    router.push(`${targetPath}?theme=${encodeURIComponent(theme)}`);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3D Game Arcade"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[88dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[26px] shadow-2xl sm:rounded-[26px] ${shellCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`flex shrink-0 items-center justify-between gap-3 px-5 py-3.5 ${headerCls}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${primaryBtnCls}`}
            >
              <Gamepad2 className="h-4.5 w-4.5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-extrabold leading-tight tracking-[-0.02em]">
                3D Game Arcade
              </h2>
              <p className={`truncate text-[11.5px] ${mutedCls}`}>
                {restaurantName} · Opens full-screen 3D view
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Game Arcade"
            className={closeCls}
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Game App List */}
        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-4">
          {GAME_CATALOG.map((game) => (
            <button
              key={game.id}
              type="button"
              onClick={() => launchRoute(game.href)}
              className={`flex w-full items-center gap-3.5 rounded-[20px] p-3 text-left transition active:scale-[0.99] ${cardCls}`}
            >
              <div
                className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-[16px] bg-gradient-to-br ${game.accentGradient} text-[30px] shadow`}
              >
                {game.emoji}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[14.5px] font-extrabold">{game.title}</span>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase">
                    <Box className="h-2.5 w-2.5" />
                    3D
                  </span>
                </div>
                <p className={`mt-0.5 line-clamp-1 text-[12px] ${mutedCls}`}>{game.tagline}</p>
                <p className={`mt-1 inline-flex items-center gap-1 text-[11px] font-bold ${mutedCls}`}>
                  <Users className="h-3 w-3" />
                  {game.playersLabel} · {game.modeBadge}
                </p>
              </div>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${primaryBtnCls}`}
              >
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => launchRoute('/games')}
            className={`mt-1 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full text-[13px] font-extrabold shadow transition ${primaryBtnCls}`}
          >
            Explore Full 3D Game Arcade
            <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  );
}
