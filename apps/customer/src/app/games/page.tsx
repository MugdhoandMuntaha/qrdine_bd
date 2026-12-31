'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Gamepad2, Users, Sparkles, Box } from 'lucide-react';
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

export default function GamesArcadePage() {
  const theme = useCustomerTheme();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [ctx, setCtx] = useState<GameLaunchContext>({
    restaurantName: 'QR Dine Arcade',
    menuFoods: [],
    returnTo: null,
  });

  useEffect(() => {
    setCtx(readGameLaunchContext());
  }, []);

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'rounded-[24px] border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-[0_6px_22px_rgba(20,9,5,0.06)]'
    : isFresh
      ? 'rounded-[24px] border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-[0_6px_22px_rgba(0,0,0,0.05)]'
      : 'rounded-[24px] border border-white/14 bg-[#530901]/85 text-white shadow-xl';

  const mutedCls = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';
  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';
  const chipInactiveCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#733F32]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#545454]'
      : 'border border-white/15 bg-white/10 text-white/85';

  const filtered = GAME_CATALOG.filter((g) => {
    if (filter === 'all') return true;
    if (filter === 'multiplayer') return g.multiplayer;
    return g.category === filter;
  });

  const backHref = ctx.returnTo || '/';
  const backLabel = ctx.returnTo ? 'Back to Restaurant' : 'Home';

  return (
    <div className="ct-shell min-h-screen pb-16">
      <CustomerTopBar
        title="3D Game Arcade"
        backHref={backHref}
        backLabel={backLabel}
        rightSlot={
          <span className="inline-flex h-8 items-center gap-1 rounded-full bg-black/10 px-2.5 text-[11px] font-extrabold">
            <Box className="h-3.5 w-3.5" />
            3D
          </span>
        }
      />

      <main className="mx-auto max-w-[980px] space-y-6 px-4 pt-5 sm:px-5">
        {/* Hero Banner */}
        <section
          className={`relative overflow-hidden rounded-[28px] p-6 sm:p-8 ${
            isCrispy
              ? 'bg-gradient-to-br from-[#140905] via-[#4A170A] to-[#A41305] text-white'
              : isFresh
                ? 'bg-gradient-to-br from-[#06281F] via-[#0F5132] to-[#03A601] text-white'
                : 'bg-gradient-to-br from-[#3D0702] via-[#7F2A20] to-[#C2410C] text-white'
          } shadow-xl`}
        >
          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-[560px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.06em] backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-[#FDE047]" />
                Powered by Three.js 3D Engine
              </span>
              <h1 className="mt-3 text-[30px] font-black leading-tight tracking-[-0.025em] sm:text-[38px]">
                Play 3D Mini Games
              </h1>
              <p className="mt-1.5 text-[14px] leading-relaxed text-white/85">
                Explore every game freely — no QR scan or active order required. Launch any title into
                its own full-screen 3D WebGL arena.
              </p>
            </div>

            {ctx.returnTo && (
              <Link
                href={ctx.returnTo}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-[12.5px] font-extrabold text-[#140905] shadow"
              >
                Return to {ctx.restaurantName}
              </Link>
            )}
          </div>
        </section>

        {/* Category Filter Strip */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all' as const, label: 'All Games' },
            { id: 'card_board' as const, label: 'Card & Board' },
            { id: 'arcade' as const, label: 'Arcade' },
            { id: 'multiplayer' as const, label: 'Multiplayer' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-[12.5px] font-extrabold transition ${
                filter === pill.id ? primaryBtnCls : chipInactiveCls
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Game App List */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filtered.map((game) => (
            <article
              key={game.id}
              className={`${cardCls} flex flex-col overflow-hidden transition hover:-translate-y-1`}
            >
              {/* Visual Cover Banner */}
              <div
                className={`relative flex h-[156px] items-center justify-center bg-gradient-to-br ${game.accentGradient} p-5 text-white`}
              >
                <GameBadgeIcon
                  id={game.id}
                  className="h-14 w-14 text-white drop-shadow-[0_12px_20px_rgba(0,0,0,0.35)]"
                />
                <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.04em] backdrop-blur-md">
                  <Gamepad2 className="h-3 w-3 text-[#FDE047]" />
                  {game.engineBadge}
                </span>
                <span className="absolute bottom-3 right-3.5 inline-flex items-center gap-1 rounded-full bg-white/18 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md">
                  <Users className="h-3 w-3" />
                  {game.playersLabel}
                </span>
              </div>

              {/* Card Details */}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10.5px] font-extrabold uppercase tracking-[0.05em] ${mutedCls}`}
                  >
                    {game.categoryLabel} · {game.modeBadge}
                  </span>
                </div>

                <h2 className="mt-1.5 text-[19px] font-extrabold tracking-[-0.02em]">
                  {game.title}
                </h2>
                <p className={`mt-1 text-[13px] leading-relaxed ${mutedCls}`}>
                  {game.description}
                </p>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {game.features.map((f) => (
                    <span
                      key={f}
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        isCrispy
                          ? 'bg-[#FAE6D2] text-[#733F32]'
                          : isFresh
                            ? 'bg-[#E4F7E3] text-[#0E6B32]'
                            : 'bg-white/12 text-white/90'
                      }`}
                    >
                      {f}
                    </span>
                  ))}
                </div>

                <div className="mt-auto pt-5">
                  <Link
                    href={game.href}
                    className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full text-[13.5px] font-extrabold shadow transition active:scale-[0.99] ${primaryBtnCls}`}
                  >
                    Play Now
                    <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
