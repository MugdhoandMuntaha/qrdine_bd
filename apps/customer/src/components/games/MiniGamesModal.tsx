'use client';

import React, { useEffect, useState } from 'react';
import { Gamepad2, X } from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import { FoodTicTacToe, type GameMenuFood } from './FoodTicTacToe';
import { UnoGame } from './UnoGame';

export type MiniGameKey = 'ttt' | 'uno';

export function MiniGamesModal({
  open,
  onClose,
  theme,
  restaurantName,
  menuFoods,
  initialGame = 'ttt',
}: {
  open: boolean;
  onClose: () => void;
  theme: CustomerThemeKey;
  restaurantName: string;
  menuFoods: GameMenuFood[];
  initialGame?: MiniGameKey;
}) {
  const [activeGame, setActiveGame] = useState<MiniGameKey>(initialGame);

  useEffect(() => {
    if (open) setActiveGame(initialGame);
  }, [open, initialGame]);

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

  const closeCls = isCrispy
    ? 'cf-icon-btn flex h-9 w-9 items-center justify-center rounded-full'
    : isFresh
      ? 'flex h-9 w-9 items-center justify-center rounded-full bg-[#F2F2F2] text-[#1C1C1C]'
      : 'fd-icon-btn !h-9 !w-9';

  const activePillCls = isCrispy
    ? 'cf-flame-btn'
    : isFresh
      ? 'fm-green-grad'
      : 'bg-[#FF943B] text-black';

  const inactivePillCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#733F32] hover:border-[#E3430C]/50'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#545454] hover:border-[#03A601]'
      : 'border border-white/15 bg-white/10 text-white/85 hover:bg-white/18';

  const mutedCls = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mini Games Lounge"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[92dvh] w-full ${
          activeGame === 'uno' ? 'max-w-[500px]' : 'max-w-[460px]'
        } flex-col overflow-hidden rounded-t-[26px] shadow-2xl transition-[max-width] duration-200 sm:rounded-[26px] ${shellCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`flex shrink-0 items-center justify-between gap-3 px-5 py-3.5 ${headerCls}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${activePillCls}`}
            >
              <Gamepad2 className="h-4.5 w-4.5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-extrabold leading-tight tracking-[-0.02em]">
                Mini Games Lounge
              </h2>
              <p className={`truncate text-[11.5px] ${mutedCls}`}>
                {restaurantName} · Play while you wait
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mini Games"
            className={closeCls}
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Game Selector Strip */}
        <div
          role="tablist"
          aria-label="Select a mini game"
          className="no-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto px-5 pb-1 pt-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'ttt'}
            onClick={() => setActiveGame('ttt')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
              activeGame === 'ttt' ? activePillCls : inactivePillCls
            }`}
          >
            🍔 Food Tic-Tac-Toe
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeGame === 'uno'}
            onClick={() => setActiveGame('uno')}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
              activeGame === 'uno' ? activePillCls : inactivePillCls
            }`}
          >
            🃏 UNO
          </button>
        </div>

        {/* Active Game */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(18px+env(safe-area-inset-bottom))] pt-3">
          {activeGame === 'ttt' ? (
            <FoodTicTacToe
              menuFoods={menuFoods}
              theme={theme}
              restaurantName={restaurantName}
            />
          ) : (
            <UnoGame theme={theme} restaurantName={restaurantName} />
          )}
        </div>
      </div>
    </div>
  );
}
