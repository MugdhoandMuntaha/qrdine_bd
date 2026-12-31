'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { GameBadgeIcon } from '@/components/FoodCategoryIcon';
import {
  GAME_CATALOG,
  readGameLaunchContext,
  type GameCategory,
  type GameLaunchContext,
} from '@/components/games/gameCatalog';
import { useCustomerTheme } from '@/lib/theme';

type FilterKey = 'all' | GameCategory | 'multiplayer';

const FILTERS: Array<{ id: FilterKey; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'card_board', label: 'Card & Board' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'multiplayer', label: 'Multiplayer' },
];

export default function GamesPage() {
  const theme = useCustomerTheme();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [ctx, setCtx] = useState<GameLaunchContext>({
    restaurantName: '',
    menuFoods: [],
    returnTo: null,
  });

  useEffect(() => {
    setCtx(readGameLaunchContext());
  }, []);

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C]'
      : 'border border-white/14 bg-[#530901] text-white';

  const iconBoxCls = isCrispy
    ? 'bg-[#FAE6D2] text-[#E3430C]'
    : isFresh
      ? 'bg-[#E4F7E3] text-[#03A601]'
      : 'bg-[#7F2A20] text-[#FF943B]';

  const mutedCls = isCrispy
    ? 'text-[#7B716A]'
    : isFresh
      ? 'text-[#545454]'
      : 'text-white/70';

  const primaryBtnCls = isCrispy
    ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
    : isFresh
      ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  const tabIdleCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#733F32] hover:bg-[#FAE6D2]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#545454] hover:bg-[#E4F7E3]'
      : 'border border-white/14 bg-[#7F2A20] text-white/85 hover:bg-[#923429]';

  const filtered = GAME_CATALOG.filter((g) => {
    if (filter === 'all') return true;
    if (filter === 'multiplayer') return g.multiplayer;
    return g.category === filter;
  });

  return (
    <div className="ct-shell min-h-screen pb-16">
      <CustomerTopBar
        title="Games"
        backHref={ctx.returnTo || '/'}
        backLabel={ctx.returnTo ? 'Back to Menu' : 'Home'}
      />

      <main className="mx-auto max-w-[920px] space-y-6 px-4 pt-6 sm:px-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em]">
              Games
            </h1>
            <p className={`mt-1 text-[14px] ${mutedCls}`}>
              Pick a quick game to play right in your browser.
            </p>
          </div>
          {ctx.returnTo && (
            <Link
              href={ctx.returnTo}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-current/15 px-4 text-[13px] font-semibold transition hover:opacity-80"
            >
              Back to {ctx.restaurantName || 'Menu'}
            </Link>
          )}
        </header>

        <nav
          aria-label="Filter games"
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
        >
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`min-h-[40px] shrink-0 rounded-full px-4 text-[13px] font-semibold transition ${
                  active ? primaryBtnCls : tabIdleCls
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filtered.map((game) => (
            <article
              key={game.id}
              className={`flex flex-col justify-between rounded-[20px] p-5 ${cardCls}`}
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconBoxCls}`}
                >
                  <GameBadgeIcon id={game.id} className="h-6 w-6" strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[17px] font-bold leading-snug tracking-[-0.01em]">
                    {game.title}
                  </h2>
                  <p className={`mt-0.5 text-[12px] font-medium ${mutedCls}`}>
                    {game.categoryLabel} · {game.playersLabel}
                  </p>
                </div>
              </div>

              <p className={`mt-3 text-[13.5px] leading-relaxed ${mutedCls}`}>
                {game.tagline}
              </p>

              <div className="mt-5">
                <Link
                  href={game.href}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-5 text-[13.5px] font-semibold transition active:scale-[0.99] ${primaryBtnCls}`}
                >
                  Play
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                </Link>
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
