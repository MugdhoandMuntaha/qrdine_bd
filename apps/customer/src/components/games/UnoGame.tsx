'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Users,
  Bot,
  Volume2,
  VolumeX,
  Trophy,
  HelpCircle,
  ArrowDownUp,
  Settings2,
  ShieldAlert,
  Play,
  SkipForward,
  Check,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import {
  UNO_COLORS,
  canPlayCard,
  catchUno,
  chooseBotAction,
  createInitialMatch,
  drawFromDeck,
  getPlayableCards,
  getTopDiscard,
  passAfterDraw,
  playCard,
  resolveWild4Challenge,
  revealHandoff,
  shoutUno,
  sortPlayerHandInState,
  startNextRound,
  type UnoCard,
  type UnoColor,
  type UnoGameState,
  type UnoMode,
  type UnoRulesConfig,
} from './unoEngine';

const COLOR_STYLES: Record<
  UnoColor,
  { bg: string; dark: string; text: string; label: string; ring: string }
> = {
  red: { bg: '#D92D20', dark: '#9B1C1C', text: '#D92D20', label: 'Red', ring: 'ring-[#F97066]' },
  yellow: { bg: '#EAB308', dark: '#B45309', text: '#A16207', label: 'Yellow', ring: 'ring-[#FDE047]' },
  green: { bg: '#16A34A', dark: '#15803D', text: '#16A34A', label: 'Green', ring: 'ring-[#4ADE80]' },
  blue: { bg: '#2563EB', dark: '#1D4ED8', text: '#2563EB', label: 'Blue', ring: 'ring-[#60A5FA]' },
};

function playUnoSound(
  kind: 'play' | 'draw' | 'action' | 'penalty' | 'uno' | 'win',
  enabled: boolean
) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      dur: number,
      type: OscillatorType = 'triangle',
      vol = 0.09
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + dur);
      }
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (kind === 'play') {
      tone(460, 620, 0, 0.08, 'sine', 0.09);
    } else if (kind === 'draw') {
      tone(320, 260, 0, 0.07, 'sine', 0.07);
    } else if (kind === 'action') {
      tone(520, 740, 0, 0.09, 'triangle', 0.1);
      tone(740, 620, 0.09, 0.09, 'triangle', 0.08);
    } else if (kind === 'penalty') {
      tone(290, 210, 0, 0.12, 'sawtooth', 0.07);
      tone(220, 165, 0.12, 0.14, 'sawtooth', 0.06);
    } else if (kind === 'uno') {
      tone(587.33, 587.33, 0, 0.08, 'triangle', 0.12);
      tone(880, 987.77, 0.09, 0.16, 'triangle', 0.12);
    } else {
      tone(523.25, 523.25, 0, 0.09, 'triangle', 0.11);
      tone(659.25, 659.25, 0.08, 0.09, 'triangle', 0.11);
      tone(783.99, 783.99, 0.16, 0.1, 'triangle', 0.11);
      tone(1046.5, 1046.5, 0.25, 0.22, 'triangle', 0.12);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 750);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

function cornerSymbol(value: UnoCard['value']): string {
  if (value === 'skip') return '⊘';
  if (value === 'reverse') return '⇄';
  if (value === 'draw2') return '+2';
  if (value === 'wild') return '★';
  if (value === 'wild4') return '+4';
  return value;
}

function WildWheel({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-2 border-white shadow-inner ${dim}`}
      style={{
        background:
          'conic-gradient(#D92D20 0deg 90deg, #2563EB 90deg 180deg, #EAB308 180deg 270deg, #16A34A 270deg 360deg)',
      }}
    />
  );
}

function UnoCardFace({
  card,
  size = 'md',
  playable = false,
  dimmed = false,
  selected = false,
  onClick,
  ariaLabel,
}: {
  card: UnoCard;
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const isWild = card.color === 'wild';
  const colorMeta = card.color === 'wild' ? null : COLOR_STYLES[card.color];
  const fillBg = colorMeta ? colorMeta.bg : '#18181B';
  const darkBg = colorMeta ? colorMeta.dark : '#09090B';
  const centerColor = colorMeta ? colorMeta.text : '#FFFFFF';
  const symbol = cornerSymbol(card.value);

  const dims =
    size === 'sm'
      ? 'h-[66px] w-[46px] rounded-[8px] p-[3px]'
      : size === 'lg'
        ? 'h-[112px] w-[76px] rounded-[13px] p-[5px]'
        : 'h-[94px] w-[64px] rounded-[11px] p-[4px]';

  const cornerCls =
    size === 'sm'
      ? 'text-[8.5px] leading-none'
      : size === 'lg'
        ? 'text-[13px] leading-none'
        : 'text-[11px] leading-none';

  const centerTextCls =
    size === 'sm'
      ? card.value.length > 2
        ? 'text-[14px]'
        : 'text-[19px]'
      : size === 'lg'
        ? card.value === 'draw2'
          ? 'text-[26px]'
          : 'text-[34px]'
        : card.value === 'draw2'
          ? 'text-[21px]'
          : 'text-[28px]';

  const interactiveCls = onClick
    ? playable
      ? 'cursor-pointer ring-2 ring-white/95 shadow-[0_8px_18px_rgba(0,0,0,0.32)] -translate-y-1.5 hover:-translate-y-3 active:scale-95'
      : dimmed
        ? 'cursor-not-allowed opacity-50 saturate-50'
        : 'cursor-pointer hover:-translate-y-1 active:scale-95'
    : '';

  const content = (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${
        size === 'sm' ? 'rounded-[6px]' : size === 'lg' ? 'rounded-[9px]' : 'rounded-[8px]'
      }`}
      style={{
        background: isWild
          ? 'linear-gradient(145deg, #27272A 0%, #09090B 100%)'
          : `linear-gradient(155deg, ${fillBg} 0%, ${darkBg} 100%)`,
      }}
    >
      {/* Classic tilted white oval */}
      <div
        className={`absolute flex items-center justify-center rounded-[50%] ${
          isWild
            ? 'h-[82%] w-[78%] -rotate-[22deg] bg-white/10 ring-1 ring-white/25'
            : 'h-[84%] w-[76%] -rotate-[22deg] bg-white shadow-inner'
        }`}
      />

      {/* Top-left corner pip */}
      <span
        className={`absolute left-1.5 top-1 font-black tracking-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] ${cornerCls}`}
      >
        {symbol}
      </span>

      {/* Bottom-right corner pip */}
      <span
        className={`absolute bottom-1 right-1.5 rotate-180 font-black tracking-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] ${cornerCls}`}
      >
        {symbol}
      </span>

      {/* Center artwork */}
      <div className="relative z-10 flex items-center justify-center">
        {card.value === 'wild' ? (
          <WildWheel size={size} />
        ) : card.value === 'wild4' ? (
          <div className="relative flex flex-col items-center justify-center">
            <div className="grid grid-cols-2 gap-[2px] -rotate-6">
              <span className="h-3 w-2.5 rounded-[2px] bg-[#D92D20] ring-1 ring-white" />
              <span className="h-3 w-2.5 rounded-[2px] bg-[#2563EB] ring-1 ring-white" />
              <span className="h-3 w-2.5 rounded-[2px] bg-[#EAB308] ring-1 ring-white" />
              <span className="h-3 w-2.5 rounded-[2px] bg-[#16A34A] ring-1 ring-white" />
            </div>
            <span className="mt-0.5 text-[10px] font-black leading-none text-white drop-shadow">
              +4
            </span>
          </div>
        ) : card.value === 'draw2' ? (
          <div className="relative flex flex-col items-center justify-center">
            <div className="relative h-6 w-7">
              <span
                className="absolute left-0 top-0.5 h-5 w-3.5 -rotate-12 rounded-[3px] border border-white shadow-sm"
                style={{ backgroundColor: fillBg }}
              />
              <span
                className="absolute right-0 top-0 h-5 w-3.5 rotate-12 rounded-[3px] border border-white shadow-sm"
                style={{ backgroundColor: fillBg }}
              />
            </div>
            <span
              className="mt-0.5 text-[11px] font-black leading-none"
              style={{ color: centerColor }}
            >
              +2
            </span>
          </div>
        ) : (
          <span
            className={`font-black italic tracking-[-0.04em] ${centerTextCls}`}
            style={{
              color: centerColor,
              textShadow: isWild ? '0 1px 2px rgba(0,0,0,0.5)' : '0 1px 0 rgba(0,0,0,0.08)',
            }}
          >
            {symbol}
          </span>
        )}
      </div>
    </div>
  );

  const sharedCls = `relative shrink-0 bg-white shadow-md transition-all duration-150 select-none ${dims} ${interactiveCls} ${
    selected ? 'ring-4 ring-[#FDE047] -translate-y-3' : ''
  }`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || `${card.color} ${card.value}`}
        disabled={dimmed}
        className={sharedCls}
      >
        {content}
      </button>
    );
  }

  return <div className={sharedCls}>{content}</div>;
}

function UnoCardBack({
  size = 'lg',
  badge,
  onClick,
  pulse = false,
  ariaLabel,
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  badge?: string | number;
  onClick?: () => void;
  pulse?: boolean;
  ariaLabel?: string;
}) {
  const dims =
    size === 'xs'
      ? 'h-[26px] w-[18px] rounded-[4px] p-[1.5px]'
      : size === 'sm'
        ? 'h-[66px] w-[46px] rounded-[8px] p-[3px]'
        : size === 'lg'
          ? 'h-[112px] w-[76px] rounded-[13px] p-[5px]'
          : 'h-[94px] w-[64px] rounded-[11px] p-[4px]';

  const inner = (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#18181B] ${
        size === 'xs'
          ? 'rounded-[3px]'
          : size === 'sm'
            ? 'rounded-[6px]'
            : size === 'lg'
              ? 'rounded-[9px]'
              : 'rounded-[8px]'
      }`}
    >
      <div className="flex h-[82%] w-[78%] -rotate-[22deg] items-center justify-center rounded-[50%] bg-[#D92D20] shadow-inner">
        {size !== 'xs' && (
          <span
            className={`font-black italic tracking-[-0.04em] text-[#FDE047] drop-shadow-[0_1.5px_0_rgba(0,0,0,0.65)] ${
              size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-[18px]' : 'text-[14px]'
            }`}
          >
            UNO
          </span>
        )}
      </div>
    </div>
  );

  const cls = `relative shrink-0 bg-white shadow-md transition-all duration-150 select-none ${dims} ${
    onClick ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : ''
  } ${pulse ? 'ring-3 ring-[#FDE047] animate-pulse' : ''}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={ariaLabel || 'Draw card'} className={cls}>
        {inner}
        {badge !== undefined && (
          <span className="absolute -bottom-2 -right-2 rounded-full bg-[#18181B] px-1.5 py-0.5 text-[10px] font-extrabold text-white ring-2 ring-white">
            {badge}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className={cls}>
      {inner}
      {badge !== undefined && (
        <span className="absolute -bottom-2 -right-2 rounded-full bg-[#18181B] px-1.5 py-0.5 text-[10px] font-extrabold text-white ring-2 ring-white">
          {badge}
        </span>
      )}
    </div>
  );
}

export function UnoGame({
  theme,
  restaurantName,
}: {
  theme: CustomerThemeKey;
  restaurantName: string;
}) {
  const [setupMode, setSetupMode] = useState<UnoMode>('bots');
  const [setupCount, setSetupCount] = useState<2 | 3 | 4>(3);
  const [setupRules, setSetupRules] = useState<UnoRulesConfig>({
    stacking: true,
    allowChallengeWild4: true,
    drawUntilPlayable: false,
  });

  const [game, setGame] = useState<UnoGameState | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [showScores, setShowScores] = useState(false);
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const lastMoveSeqRef = useRef<number>(-1);

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'rounded-[18px] border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905]'
    : isFresh
      ? 'rounded-[18px] border border-[#DCE9DB] bg-white text-[#1C1C1C]'
      : 'rounded-[18px] border border-white/14 bg-[#530901]/75 text-white';

  const softBtnCls = isCrispy
    ? 'border border-[#EEDBC9] bg-white text-[#733F32] hover:border-[#E3430C]/50'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C] hover:border-[#03A601]'
      : 'border border-white/15 bg-white/10 text-white hover:bg-white/18';

  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  const mutedCls = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';

  // Sound feedback when game state advances
  useEffect(() => {
    if (!game) {
      lastMoveSeqRef.current = -1;
      return;
    }
    if (game.moveSeq === lastMoveSeqRef.current) return;
    lastMoveSeqRef.current = game.moveSeq;
    if (game.moveSeq === 0) return;

    if (game.lastActionTone === 'win') playUnoSound('win', soundEnabled);
    else if (game.lastActionTone === 'uno') playUnoSound('uno', soundEnabled);
    else if (game.lastActionTone === 'penalty') playUnoSound('penalty', soundEnabled);
    else if (game.lastActionTone === 'action') playUnoSound('action', soundEnabled);
    else if (game.statusMessage.includes('drew')) playUnoSound('draw', soundEnabled);
    else playUnoSound('play', soundEnabled);
  }, [game, soundEnabled]);

  // Bot turn automation with safe cleanup
  useEffect(() => {
    if (!game || game.phase !== 'playing') return;
    const current = game.players[game.currentPlayerIndex];
    if (!current?.isBot) return;

    // Give human a little extra moment to catch a bot who forgot to say UNO
    const delayMs = game.unoVulnerablePlayerIndex !== null ? 1350 : 780;

    const timer = window.setTimeout(() => {
      setGame((prev) => {
        if (!prev || prev.phase !== 'playing') return prev;
        const bot = prev.players[prev.currentPlayerIndex];
        if (!bot?.isBot) return prev;

        const action = chooseBotAction(prev);
        if (action.type === 'play') {
          return playCard(prev, prev.currentPlayerIndex, action.cardId, action.chosenColor);
        }
        if (action.type === 'challenge') {
          return resolveWild4Challenge(prev, action.challenge);
        }
        if (action.type === 'pass') {
          return passAfterDraw(prev, prev.currentPlayerIndex);
        }
        return drawFromDeck(prev, prev.currentPlayerIndex);
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [game]);

  function startMatch() {
    setPendingWildCardId(null);
    setShowScores(false);
    setGame(
      createInitialMatch({
        mode: setupMode,
        playerCount: setupCount,
        rules: setupRules,
      })
    );
  }

  function handleNextRound() {
    if (!game) return;
    setPendingWildCardId(null);
    setGame(startNextRound(game));
  }

  const activePlayer = game ? game.players[game.currentPlayerIndex] : null;
  // In bots mode, viewer is always player 0. In pass & play, viewer is the active player.
  const viewerIndex = game ? (game.mode === 'bots' ? 0 : game.currentPlayerIndex) : 0;
  const viewer = game ? game.players[viewerIndex] : null;
  const isViewerTurn = Boolean(
    game && game.phase === 'playing' && activePlayer && !activePlayer.isBot && game.currentPlayerIndex === viewerIndex
  );

  const playableIds = useMemo(() => {
    if (!game || !isViewerTurn) return new Set<string>();
    return new Set(getPlayableCards(game, viewerIndex).map((c) => c.id));
  }, [game, isViewerTurn, viewerIndex]);

  const opponents = useMemo(() => {
    if (!game) return [];
    const list: Array<{ index: number; player: UnoGameState['players'][number] }> = [];
    for (let offset = 1; offset < game.players.length; offset += 1) {
      const idx = (viewerIndex + offset) % game.players.length;
      list.push({ index: idx, player: game.players[idx] });
    }
    return list;
  }, [game, viewerIndex]);

  function handleCardClick(card: UnoCard) {
    if (!game || !isViewerTurn) return;
    if (!canPlayCard(card, game)) return;

    if (card.color === 'wild') {
      setPendingWildCardId(card.id);
      return;
    }

    setPendingWildCardId(null);
    setGame(playCard(game, viewerIndex, card.id));
  }

  function handlePickWildColor(color: UnoColor) {
    if (!game || !pendingWildCardId || !isViewerTurn) return;
    const cardId = pendingWildCardId;
    setPendingWildCardId(null);
    setGame(playCard(game, viewerIndex, cardId, color));
  }

  function handleDrawClick() {
    if (!game || !isViewerTurn) return;
    if (game.drawnPlayableCardId) return;
    if (game.wild4Challenge && game.wild4Challenge.targetIndex === viewerIndex) return;
    setPendingWildCardId(null);
    setGame(drawFromDeck(game, viewerIndex));
  }

  function handleShoutUno() {
    if (!game || !viewer) return;
    setGame(shoutUno(game, viewerIndex));
  }

  function handleCatchUno() {
    if (!game || game.unoVulnerablePlayerIndex === null) return;
    setGame(catchUno(game, viewerIndex));
  }

  // SETUP SCREEN
  if (!game) {
    return (
      <div className="space-y-3.5">
        <div className={`${cardCls} p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#18181B] shadow-md">
              <div className="-rotate-[16deg] rounded-full bg-[#D92D20] px-2 py-0.5 text-[11px] font-black italic text-[#FDE047]">
                UNO
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="text-[16px] font-extrabold tracking-[-0.02em]">
                Classic 108-Card UNO
              </h3>
              <p className={`text-[12px] ${mutedCls}`}>
                Play while waiting at {restaurantName}
              </p>
            </div>
          </div>

          {/* Mode Selector */}
          <div className="mt-4">
            <p className={`mb-1.5 text-[11px] font-bold uppercase tracking-[0.05em] ${mutedCls}`}>
              Game Mode
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSetupMode('bots')}
                className={`flex items-center justify-center gap-1.5 rounded-[12px] px-3 py-2.5 text-[12.5px] font-bold transition ${
                  setupMode === 'bots' ? primaryBtnCls : softBtnCls
                }`}
              >
                <Bot className="h-4 w-4" />
                Vs Chef Bots
              </button>
              <button
                type="button"
                onClick={() => setSetupMode('pass_and_play')}
                className={`flex items-center justify-center gap-1.5 rounded-[12px] px-3 py-2.5 text-[12.5px] font-bold transition ${
                  setupMode === 'pass_and_play' ? primaryBtnCls : softBtnCls
                }`}
              >
                <Users className="h-4 w-4" />
                Pass &amp; Play
              </button>
            </div>
          </div>

          {/* Player Count */}
          <div className="mt-3.5">
            <p className={`mb-1.5 text-[11px] font-bold uppercase tracking-[0.05em] ${mutedCls}`}>
              Players
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setSetupCount(cnt)}
                  className={`rounded-[12px] py-2 text-[12.5px] font-bold transition ${
                    setupCount === cnt ? primaryBtnCls : softBtnCls
                  }`}
                >
                  {cnt} Players
                </button>
              ))}
            </div>
          </div>

          {/* Rule Toggles */}
          <div className="mt-3.5 space-y-2">
            <p className={`text-[11px] font-bold uppercase tracking-[0.05em] ${mutedCls}`}>
              Table Rules
            </p>
            {[
              {
                key: 'stacking' as const,
                title: 'Stack +2 & Wild +4',
                desc: 'Counter +2 with +2, or +4 with +4 to pass the penalty.',
              },
              {
                key: 'allowChallengeWild4' as const,
                title: 'Wild +4 Bluff Challenge',
                desc: 'Challenge if you think they had the matching color.',
              },
              {
                key: 'drawUntilPlayable' as const,
                title: 'Draw Until Playable',
                desc: 'Keep drawing instead of classic Draw-1.',
              },
            ].map((rule) => {
              const on = setupRules[rule.key];
              return (
                <button
                  key={rule.key}
                  type="button"
                  onClick={() =>
                    setSetupRules((prev) => ({ ...prev, [rule.key]: !prev[rule.key] }))
                  }
                  className={`flex w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-left transition ${softBtnCls}`}
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-bold">{rule.title}</p>
                    <p className={`text-[11px] leading-snug ${mutedCls}`}>{rule.desc}</p>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                      on
                        ? 'border-transparent bg-[#16A34A] text-white'
                        : 'border-current/30 opacity-45'
                    }`}
                  >
                    {on && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={startMatch}
            className={`mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-extrabold shadow-md transition active:scale-[0.99] ${primaryBtnCls}`}
          >
            <Play className="h-4 w-4 fill-current" />
            Deal Cards
          </button>
        </div>
      </div>
    );
  }

  // ROUND OVER SCREEN
  if (game.phase === 'round_over' && game.winnerIndex !== null) {
    const winner = game.players[game.winnerIndex];
    const ranked = [...game.players].sort((a, b) => b.score - a.score);
    return (
      <div className="space-y-3.5">
        <div className={`${cardCls} p-5 text-center`}>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EAB308]/20 text-[#EAB308]">
            <Trophy className="h-7 w-7" />
          </div>
          <p className={`mt-2 text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Round {game.roundNumber} Winner
          </p>
          <h3 className="mt-0.5 text-[22px] font-extrabold tracking-[-0.02em]">
            {winner.avatar} {winner.name}
          </h3>
          <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#16A34A]/15 px-3 py-1 text-[12.5px] font-extrabold text-[#16A34A]">
            <Sparkles className="h-3.5 w-3.5" />+{game.lastRoundPoints} points earned
          </p>

          <div className="mt-4 space-y-1.5 text-left">
            {ranked.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-[12px] px-3.5 py-2.5 text-[12.5px] ${
                  idx === 0 ? 'bg-[#EAB308]/16 font-extrabold' : 'bg-black/5'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="w-4 text-center opacity-70">{idx + 1}</span>
                  <span>{p.avatar}</span>
                  <span>{p.name}</span>
                </span>
                <span className="tabular-nums">
                  {p.score} pts · {p.roundsWon}W
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleNextRound}
              className={`min-h-[44px] rounded-full text-[13px] font-extrabold ${primaryBtnCls}`}
            >
              Next Round
            </button>
            <button
              type="button"
              onClick={() => setGame(null)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-[13px] font-bold ${softBtnCls}`}
            >
              <Settings2 className="h-4 w-4" />
              Setup
            </button>
          </div>
        </div>
      </div>
    );
  }

  // PASS & PLAY HANDOFF CURTAIN
  if (game.phase === 'handoff' && activePlayer) {
    return (
      <div className={`${cardCls} space-y-4 p-6 text-center`}>
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#18181B] text-3xl shadow-lg">
          {activePlayer.avatar}
        </div>
        <div>
          <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Pass &amp; Play · Round {game.roundNumber}
          </p>
          <h3 className="mt-1 text-[21px] font-extrabold">
            Pass phone to {activePlayer.name}
          </h3>
          <p className={`mt-1.5 text-[12.5px] ${mutedCls}`}>{game.statusMessage}</p>
        </div>
        <button
          type="button"
          onClick={() => setGame(revealHandoff(game))}
          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-extrabold ${primaryBtnCls}`}
        >
          Tap to Reveal {activePlayer.name}&apos;s Hand
        </button>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setGame(null)}
            className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-bold ${softBtnCls}`}
          >
            Back to Setup
          </button>
        </div>
      </div>
    );
  }

  const topDiscard = getTopDiscard(game);
  const activeColorMeta = COLOR_STYLES[game.activeColor];
  const challengeInfo =
    game.wild4Challenge && game.wild4Challenge.targetIndex === viewerIndex
      ? game.wild4Challenge
      : null;
  const drawnCard =
    isViewerTurn && game.drawnPlayableCardId
      ? viewer?.hand.find((c) => c.id === game.drawnPlayableCardId) ?? null
      : null;
  const mustDrawPenalty =
    isViewerTurn && game.pendingDraw > 0 && playableIds.size === 0 && !challengeInfo;
  const noPlayableNormal =
    isViewerTurn && game.pendingDraw === 0 && !game.drawnPlayableCardId && playableIds.size === 0;
  const canShoutUno =
    Boolean(viewer && viewer.hand.length <= 2 && !viewer.saidUno && game.phase === 'playing');
  const vulnerableOpponentIdx =
    game.unoVulnerablePlayerIndex !== null && game.unoVulnerablePlayerIndex !== viewerIndex
      ? game.unoVulnerablePlayerIndex
      : null;

  const tickerToneCls =
    game.lastActionTone === 'penalty'
      ? 'bg-[#D92D20]/14 text-[#D92D20] border-[#D92D20]/30'
      : game.lastActionTone === 'uno'
        ? 'bg-[#EAB308]/20 text-[#A16207] border-[#EAB308]/40'
        : game.lastActionTone === 'action'
          ? 'bg-[#2563EB]/12 text-[#2563EB] border-[#2563EB]/30'
          : isCrispy
            ? 'bg-[#FAE6D2]/60 text-[#733F32] border-[#EEDBC9]'
            : isFresh
              ? 'bg-[#E4F7E3]/70 text-[#1C1C1C] border-[#DCE9DB]'
              : 'bg-white/10 text-white border-white/15';

  return (
    <div className="space-y-3">
      {/* Compact Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
              isCrispy
                ? 'bg-[#FAE6D2] text-[#733F32]'
                : isFresh
                  ? 'bg-[#E4F7E3] text-[#03A601]'
                  : 'bg-white/14 text-white'
            }`}
          >
            R{game.roundNumber} · {game.direction === 1 ? '↻ CW' : '↺ CCW'}
          </span>
          <button
            type="button"
            onClick={() => setShowScores((s) => !s)}
            aria-label="Toggle scoreboard"
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition ${softBtnCls}`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Scores
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => viewer && setGame(sortPlayerHandInState(game, viewerIndex))}
            title="Sort your hand"
            aria-label="Sort hand"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowRules((s) => !s)}
            title="Quick rules"
            aria-label="Quick rules"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setGame(null)}
            title="New setup"
            aria-label="Game setup"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Scoreboard */}
      {showScores && (
        <div className={`${cardCls} grid grid-cols-2 gap-1.5 p-2.5 text-[11.5px]`}>
          {game.players.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg bg-black/5 px-2.5 py-1.5">
              <span className="truncate font-bold">
                {p.avatar} {p.name}
              </span>
              <span className="shrink-0 tabular-nums opacity-80">
                {p.score}p · {p.roundsWon}W
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Collapsible Quick Rules */}
      {showRules && (
        <div className={`${cardCls} space-y-1 p-3 text-[11.5px] leading-snug`}>
          <p className="font-extrabold">Quick UNO Rules</p>
          <p className={mutedCls}>
            Match the top card&apos;s <strong>color</strong> or <strong>number/symbol</strong>, or play a{' '}
            <strong>Wild</strong>. Shout <strong>UNO!</strong> before dropping to 1 card — opponents can{' '}
            <strong>Catch +2</strong> if you forget! In 2-player, Reverse acts as Skip.
          </p>
        </div>
      )}

      {/* Opponents Row */}
      <div
        className={`grid gap-2 ${
          opponents.length === 1
            ? 'grid-cols-1'
            : opponents.length === 2
              ? 'grid-cols-2'
              : 'grid-cols-3'
        }`}
      >
        {opponents.map(({ index, player }) => {
          const isTurn = game.currentPlayerIndex === index;
          const canCatch = vulnerableOpponentIdx === index;
          return (
            <div
              key={player.id}
              className={`relative flex flex-col items-center rounded-[14px] border p-2 text-center transition ${
                isTurn
                  ? 'border-[#EAB308] bg-[#EAB308]/14 ring-2 ring-[#EAB308]/60'
                  : isCrispy
                    ? 'border-[#EEDBC9] bg-white/80'
                    : isFresh
                      ? 'border-[#DCE9DB] bg-white'
                      : 'border-white/12 bg-black/20'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className="text-[15px] leading-none">{player.avatar}</span>
                <span className="max-w-[74px] truncate text-[11px] font-extrabold">{player.name}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-1.5">
                <div className="flex -space-x-2.5">
                  {Array.from({ length: Math.min(4, player.hand.length) }).map((_, i) => (
                    <UnoCardBack key={i} size="xs" />
                  ))}
                </div>
                <span className="rounded-full bg-black/15 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                  {player.hand.length}
                </span>
              </div>

              {player.saidUno && player.hand.length === 1 && (
                <span className="mt-1 rounded-full bg-[#D92D20] px-2 py-0.5 text-[9.5px] font-black italic text-[#FDE047]">
                  UNO!
                </span>
              )}

              {canCatch && (
                <button
                  type="button"
                  onClick={handleCatchUno}
                  className="mt-1 animate-bounce rounded-full bg-[#D92D20] px-2 py-0.5 text-[9.5px] font-black text-white shadow"
                >
                  CATCH +2!
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Center Table Arena */}
      <div
        className="relative overflow-hidden rounded-[22px] border border-white/15 px-4 py-4 shadow-inner"
        style={{
          background: isCrispy
            ? 'radial-gradient(circle at center, #7F2A20 0%, #4A120A 100%)'
            : isFresh
              ? 'radial-gradient(circle at center, #147A3A 0%, #0B4A22 100%)'
              : 'radial-gradient(circle at center, #8B1C10 0%, #3F0702 100%)',
        }}
      >
        {/* Active color & pending draw pills */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-extrabold text-white">
            <span
              className="h-3 w-3 rounded-full ring-2 ring-white/90"
              style={{ backgroundColor: activeColorMeta.bg }}
            />
            {activeColorMeta.label}
          </span>

          <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-bold text-white/90">
            <RefreshCw className={`h-3 w-3 ${game.direction === -1 ? '-scale-x-100' : ''}`} />
            {isViewerTurn ? 'Your Turn' : `${activePlayer?.name}'s Turn`}
          </span>

          {game.pendingDraw > 0 && (
            <span className="animate-pulse rounded-full bg-[#D92D20] px-2.5 py-1 text-[11px] font-black text-white ring-1 ring-white/60">
              +{game.pendingDraw} Pending!
            </span>
          )}
        </div>

        {/* Draw Pile + Discard Pile */}
        <div className="flex items-center justify-center gap-6 py-1">
          <div className="flex flex-col items-center gap-1.5">
            <UnoCardBack
              size="lg"
              badge={game.drawPile.length}
              onClick={isViewerTurn && !game.drawnPlayableCardId && !challengeInfo ? handleDrawClick : undefined}
              pulse={mustDrawPenalty || noPlayableNormal}
              ariaLabel={mustDrawPenalty ? `Draw ${game.pendingDraw} penalty cards` : 'Draw a card'}
            />
            <span className="text-[10.5px] font-bold text-white/80">
              {mustDrawPenalty
                ? `Take +${game.pendingDraw}`
                : noPlayableNormal
                  ? 'Tap to Draw'
                  : 'Draw Pile'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div className={`rounded-[15px] ring-3 ${activeColorMeta.ring}`}>
              <UnoCardFace card={topDiscard} size="lg" />
            </div>
            <span className="text-[10.5px] font-bold text-white/80">Top Card</span>
          </div>
        </div>
      </div>

      {/* Live Action Ticker */}
      <div
        className={`rounded-[12px] border px-3 py-2 text-center text-[12px] font-bold ${tickerToneCls}`}
      >
        {game.statusMessage}
      </div>

      {/* Wild Color Picker (inline) */}
      {pendingWildCardId && isViewerTurn && (
        <div className={`${cardCls} space-y-2 p-3`}>
          <div className="flex items-center justify-between">
            <p className="text-[12.5px] font-extrabold">Choose the next color:</p>
            <button
              type="button"
              onClick={() => setPendingWildCardId(null)}
              className="text-[11px] font-bold opacity-70 hover:opacity-100"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {UNO_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handlePickWildColor(c)}
                className="flex flex-col items-center gap-1 rounded-[12px] py-2.5 text-[11px] font-extrabold text-white shadow transition active:scale-95"
                style={{ backgroundColor: COLOR_STYLES[c].bg }}
              >
                {COLOR_STYLES[c].label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Wild +4 Challenge Prompt (inline) */}
      {challengeInfo && isViewerTurn && (
        <div className={`${cardCls} space-y-2 border-2 border-[#D92D20]/40 p-3`}>
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D92D20]" />
            <p className="text-[12px] font-bold leading-snug">
              {game.players[challengeInfo.offenderIndex].name} played Wild +4! Challenge if you
              think they had a <strong>{COLOR_STYLES[challengeInfo.previousColor].label}</strong> card
              (Win: they draw 4 · Lose: you draw 6).
              {game.rules.stacking && playableIds.size > 0 && ' Or tap your Wild +4 below to stack!'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setGame(resolveWild4Challenge(game, true))}
              className="min-h-[38px] rounded-full bg-[#D92D20] text-[12px] font-extrabold text-white shadow"
            >
              Challenge Bluff!
            </button>
            <button
              type="button"
              onClick={() => setGame(resolveWild4Challenge(game, false))}
              className={`min-h-[38px] rounded-full text-[12px] font-bold ${softBtnCls}`}
            >
              Accept +{game.pendingDraw}
            </button>
          </div>
        </div>
      )}

      {/* Drawn Playable Card Prompt */}
      {drawnCard && (
        <div className={`${cardCls} flex items-center justify-between gap-2 p-3`}>
          <p className="text-[12px] font-bold">
            You drew a playable card! Play it or keep &amp; pass.
          </p>
          <div className="flex shrink-0 gap-1.5">
            <button
              type="button"
              onClick={() => handleCardClick(drawnCard)}
              className={`rounded-full px-3 py-1.5 text-[11.5px] font-extrabold ${primaryBtnCls}`}
            >
              Play
            </button>
            <button
              type="button"
              onClick={() => setGame(passAfterDraw(game, viewerIndex))}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-bold ${softBtnCls}`}
            >
              <SkipForward className="h-3 w-3" />
              Pass
            </button>
          </div>
        </div>
      )}

      {/* Player Hand Dock */}
      {viewer && (
        <div className={`${cardCls} p-3`}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-[15px] leading-none">{viewer.avatar}</span>
              <p className="truncate text-[12.5px] font-extrabold">
                {game.mode === 'bots' ? 'Your Hand' : `${viewer.name}'s Hand`} ({viewer.hand.length})
              </p>
              {viewer.saidUno && viewer.hand.length <= 2 && (
                <span className="rounded-full bg-[#D92D20] px-2 py-0.5 text-[9.5px] font-black italic text-[#FDE047]">
                  UNO!
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!canShoutUno}
              onClick={handleShoutUno}
              className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-black italic tracking-wide transition ${
                canShoutUno
                  ? 'animate-pulse bg-[#D92D20] text-[#FDE047] shadow-md ring-2 ring-[#FDE047] active:scale-95'
                  : 'bg-black/10 opacity-40 cursor-not-allowed'
              }`}
            >
              UNO!
            </button>
          </div>

          <div className="no-scrollbar flex items-end overflow-x-auto overscroll-x-contain pb-2 pt-3 pl-1 pr-3">
            <div className="flex items-end">
              {viewer.hand.map((card, idx) => {
                const isPlayable = isViewerTurn && playableIds.has(card.id);
                const isDimmed = isViewerTurn && !isPlayable;
                return (
                  <div
                    key={card.id}
                    className={idx === 0 ? '' : '-ml-5 sm:-ml-4'}
                    style={{ zIndex: pendingWildCardId === card.id ? 40 : idx + 1 }}
                  >
                    <UnoCardFace
                      card={card}
                      size="md"
                      playable={isPlayable}
                      dimmed={isDimmed}
                      selected={pendingWildCardId === card.id}
                      onClick={() => handleCardClick(card)}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Catch if human forgets? Also helpful turn hint */}
          <p className={`mt-1 text-center text-[11px] ${mutedCls}`}>
            {isViewerTurn
              ? challengeInfo
                ? 'Challenge the Wild +4 bluff, stack a +4, or accept the draw.'
                : mustDrawPenalty
                  ? `Tap the Draw Pile to take +${game.pendingDraw} penalty cards.`
                  : noPlayableNormal
                    ? 'No matching card — tap the Draw Pile to draw.'
                    : 'Tap any highlighted card to play.'
              : `${activePlayer?.name} is thinking…`}
          </p>
        </div>
      )}
    </div>
  );
}
