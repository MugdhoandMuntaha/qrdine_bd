'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Users,
  Bot,
  Sparkles,
  Volume2,
  VolumeX,
  ArrowLeftRight,
  UtensilsCrossed,
  Trophy,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';

export interface GameMenuFood {
  id: string;
  name: string;
  imageUrl?: string | null;
}

interface FoodToken {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  imageUrl?: string | null;
  fromMenu: boolean;
}

type CellValue = 0 | 1 | null; // 0 = Player 1, 1 = Player 2 / Chef Bot
type GameMode = 'bot' | 'pvp';
type BotDifficulty = 'easy' | 'medium' | 'hard';

const WIN_LINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const CLASSIC_FOODS: FoodToken[] = [
  { id: 'classic-burger', name: 'Burger', shortName: 'Burger', emoji: 'BG', fromMenu: false },
  { id: 'classic-pizza', name: 'Pizza', shortName: 'Pizza', emoji: 'PZ', fromMenu: false },
  { id: 'classic-chicken', name: 'Crispy Chicken', shortName: 'Chicken', emoji: 'CK', fromMenu: false },
  { id: 'classic-fries', name: 'Loaded Fries', shortName: 'Fries', emoji: 'FR', fromMenu: false },
  { id: 'classic-taco', name: 'Taco', shortName: 'Taco', emoji: 'TC', fromMenu: false },
  { id: 'classic-donut', name: 'Donut', shortName: 'Donut', emoji: 'DN', fromMenu: false },
  { id: 'classic-boba', name: 'Boba Tea', shortName: 'Boba', emoji: 'BB', fromMenu: false },
  { id: 'classic-cake', name: 'Cake', shortName: 'Cake', emoji: 'CA', fromMenu: false },
];

function inferFoodEmoji(name: string): string {
  const n = name.toLowerCase();
  if (/burger|slider|whopper/.test(n)) return 'BG';
  if (/pizza|flatbread|margherita/.test(n)) return 'PZ';
  if (/fries|fry|chips/.test(n)) return 'FR';
  if (/chicken|wing|tender|nugget|bucket|crispy|roast|broast/.test(n)) return 'CK';
  if (/taco|burrito|quesadilla/.test(n)) return 'TC';
  if (/sandwich|wrap|sub|roll|shawarma|panini/.test(n)) return 'SW';
  if (/pasta|spaghetti|macaroni|lasagna/.test(n)) return 'PS';
  if (/noodle|ramen|chowmein|maggi/.test(n)) return 'ND';
  if (/biryani|rice|polao|fried rice|curry|kacchi|khichuri/.test(n)) return 'RC';
  if (/kebab|grill|bbq|steak|tikka|tandoori|skew/.test(n)) return 'KB';
  if (/salad|soup|starter|appetizer|platter/.test(n)) return 'SL';
  if (/coffee|latte|espresso|cappuccino|mocha/.test(n)) return 'CF';
  if (/tea|boba|bubble|chai|matcha/.test(n)) return 'BB';
  if (/juice|shake|smoothie|mocktail|drink|cola|soda|mojito|lassi|cold/.test(n)) return 'DR';
  if (/donut|doughnut/.test(n)) return 'DN';
  if (/ice cream|gelato|sundae|scoop/.test(n)) return 'IC';
  if (/cake|brownie|pastry|sweet|dessert|cheesecake|waffle|pancake/.test(n)) return 'CA';
  if (/bread|croissant|bun|bakery|muffin|cookie/.test(n)) return 'BK';
  return 'FD';
}

function shortenLabel(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 12) return trimmed;
  return `${trimmed.slice(0, 11).trim()}…`;
}

function checkWinner(board: CellValue[]): { winner: 0 | 1 | null; line: number[] | null; isDraw: boolean } {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c], isDraw: false };
    }
  }
  const isDraw = board.every((cell) => cell !== null);
  return { winner: null, line: null, isDraw };
}

function minimax(board: CellValue[], depth: number, isMaximizing: boolean): number {
  const { winner, isDraw } = checkWinner(board);
  if (winner === 1) return 10 - depth;
  if (winner === 0) return depth - 10;
  if (isDraw) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i += 1) {
      if (board[i] === null) {
        board[i] = 1;
        best = Math.max(best, minimax(board, depth + 1, false));
        board[i] = null;
      }
    }
    return best;
  }

  let best = Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === null) {
      board[i] = 0;
      best = Math.min(best, minimax(board, depth + 1, true));
      board[i] = null;
    }
  }
  return best;
}

function pickBotMove(board: CellValue[], difficulty: BotDifficulty): number {
  const empties = board
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i !== -1);
  if (empties.length === 0) return -1;

  if (difficulty === 'easy') {
    return empties[Math.floor(Math.random() * empties.length)];
  }

  if (difficulty === 'medium') {
    // Win if possible
    for (const i of empties) {
      const next = [...board];
      next[i] = 1;
      if (checkWinner(next).winner === 1) return i;
    }
    // Block player win
    for (const i of empties) {
      const next = [...board];
      next[i] = 0;
      if (checkWinner(next).winner === 0) return i;
    }
    // Take center sometimes, otherwise random
    if (board[4] === null && Math.random() < 0.7) return 4;
    if (Math.random() < 0.5) {
      return empties[Math.floor(Math.random() * empties.length)];
    }
  }

  // Optimal minimax (Master Chef)
  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  for (const i of empties) {
    const next = [...board];
    next[i] = 1;
    const score = minimax(next, 0, false);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [i];
    } else if (score === bestScore) {
      bestMoves.push(i);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empties[0];
}

function playGameSound(kind: 'place0' | 'place1' | 'win' | 'draw', enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'place0' || kind === 'place1') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'place0' ? 520 : 410, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'place0' ? 660 : 520, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.075);
        gain.gain.setValueAtTime(0.001, now + idx * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.075 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.22);
      });
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.setValueAtTime(300, now + 0.12);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore audio restrictions on mobile browsers
  }
}

function TokenAvatar({
  token,
  size = 'md',
}: {
  token: FoodToken;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'xs'
      ? 'h-6 w-6 text-sm'
      : size === 'sm'
        ? 'h-8 w-8 text-lg'
        : size === 'lg'
          ? 'h-14 w-14 text-4xl sm:h-16 sm:w-16 sm:text-[42px]'
          : 'h-10 w-10 text-2xl';

  if (token.imageUrl) {
    return (
      <img
        src={token.imageUrl}
        alt={token.name}
        className={`${dim} shrink-0 rounded-full object-cover shadow-xs ring-2 ring-white/80`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${dim} inline-flex shrink-0 items-center justify-center leading-none`}
    >
      {token.emoji}
    </span>
  );
}

export function FoodTicTacToe({
  menuFoods,
  theme,
  restaurantName,
}: {
  menuFoods: GameMenuFood[];
  theme: CustomerThemeKey;
  restaurantName: string;
}) {
  const tokens = useMemo<FoodToken[]>(() => {
    const seen = new Set<string>();
    const fromRestaurant: FoodToken[] = [];
    for (const f of menuFoods) {
      const clean = f.name?.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      fromRestaurant.push({
        id: `menu-${f.id}`,
        name: clean,
        shortName: shortenLabel(clean),
        emoji: inferFoodEmoji(clean),
        imageUrl: f.imageUrl || null,
        fromMenu: true,
      });
      if (fromRestaurant.length >= 12) break;
    }

    const classics = CLASSIC_FOODS.filter((c) => !seen.has(c.name.toLowerCase()));
    return [...fromRestaurant, ...classics];
  }, [menuFoods]);

  const [p1Id, setP1Id] = useState<string>(() => tokens[0]?.id ?? CLASSIC_FOODS[0].id);
  const [p2Id, setP2Id] = useState<string>(() => tokens[1]?.id ?? CLASSIC_FOODS[1].id);
  const [mode, setMode] = useState<GameMode>('bot');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [board, setBoard] = useState<CellValue[]>(() => Array(9).fill(null));
  const [turn, setTurn] = useState<0 | 1>(0);
  const [startingPlayer, setStartingPlayer] = useState<0 | 1>(0);
  const [scores, setScores] = useState({ p1: 0, p2: 0, draws: 0 });
  const [soundOn, setSoundOn] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(true);
  const [pickingSlot, setPickingSlot] = useState<0 | 1>(0);
  const [botThinking, setBotThinking] = useState(false);

  const botTimerRef = useRef<number | null>(null);
  const scoredRoundRef = useRef(false);

  const p1Token = useMemo(
    () => tokens.find((t) => t.id === p1Id) ?? tokens[0] ?? CLASSIC_FOODS[0],
    [tokens, p1Id]
  );
  const p2Token = useMemo(
    () => tokens.find((t) => t.id === p2Id && t.id !== p1Token.id) ?? tokens[1] ?? CLASSIC_FOODS[1],
    [tokens, p2Id, p1Token.id]
  );

  // Sync valid defaults if restaurant menu foods arrive asynchronously
  useEffect(() => {
    if (tokens.length < 2) return;
    if (!tokens.some((t) => t.id === p1Id)) {
      setP1Id(tokens[0].id);
    }
    if (!tokens.some((t) => t.id === p2Id) || p2Id === p1Id) {
      const alt = tokens.find((t) => t.id !== p1Id) ?? tokens[1];
      setP2Id(alt.id);
    }
  }, [tokens, p1Id, p2Id]);

  const result = useMemo(() => checkWinner(board), [board]);
  const gameOver = result.winner !== null || result.isDraw;

  // Score update once per finished round
  useEffect(() => {
    if (!gameOver || scoredRoundRef.current) return;
    scoredRoundRef.current = true;
    if (result.winner === 0) {
      setScores((s) => ({ ...s, p1: s.p1 + 1 }));
      playGameSound('win', soundOn);
    } else if (result.winner === 1) {
      setScores((s) => ({ ...s, p2: s.p2 + 1 }));
      playGameSound('win', soundOn);
    } else {
      setScores((s) => ({ ...s, draws: s.draws + 1 }));
      playGameSound('draw', soundOn);
    }
  }, [gameOver, result.winner, soundOn]);

  // Clear pending bot timer on unmount
  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
      }
    };
  }, []);

  // Chef Bot automatic move
  useEffect(() => {
    if (mode !== 'bot' || turn !== 1 || gameOver) {
      setBotThinking(false);
      return;
    }
    setBotThinking(true);
    const timer = window.setTimeout(() => {
      const moveIdx = pickBotMove(board, difficulty);
      setBotThinking(false);
      if (moveIdx >= 0 && board[moveIdx] === null) {
        playGameSound('place1', soundOn);
        setBoard((prev) => {
          if (prev[moveIdx] !== null) return prev;
          const next = [...prev];
          next[moveIdx] = 1;
          return next;
        });
        setTurn(0);
      }
    }, 420);
    botTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      botTimerRef.current = null;
    };
  }, [mode, turn, gameOver, board, difficulty, soundOn]);

  function clearBotTimer() {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    setBotThinking(false);
  }

  function resetRound(nextStarter: 0 | 1 = startingPlayer) {
    clearBotTimer();
    scoredRoundRef.current = false;
    setBoard(Array(9).fill(null));
    setTurn(nextStarter);
  }

  function switchMode(nextMode: GameMode) {
    setMode(nextMode);
    setScores({ p1: 0, p2: 0, draws: 0 });
    setStartingPlayer(0);
    resetRound(0);
  }

  function swapStarter() {
    const nextStarter: 0 | 1 = startingPlayer === 0 ? 1 : 0;
    setStartingPlayer(nextStarter);
    resetRound(nextStarter);
  }

  function handleCellClick(idx: number) {
    if (gameOver || botThinking || board[idx] !== null) return;
    if (mode === 'bot' && turn === 1) return;
    playGameSound(turn === 0 ? 'place0' : 'place1', soundOn);
    setBoard((prev) => {
      if (prev[idx] !== null) return prev;
      const next = [...prev];
      next[idx] = turn;
      return next;
    });
    setTurn((t) => (t === 0 ? 1 : 0));
  }

  function selectToken(tokenId: string) {
    if (pickingSlot === 0) {
      if (tokenId === p2Token.id) {
        setP2Id(p1Token.id);
      }
      setP1Id(tokenId);
    } else {
      if (tokenId === p1Token.id) {
        setP1Id(p2Token.id);
      }
      setP2Id(tokenId);
    }
  }

  // Theme-specific styling tokens
  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardSurface = isCrispy
    ? 'bg-[#FDF9F5] border border-[#EEDBC9] text-[#140905] shadow-[0_6px_18px_rgba(140,75,30,0.08)]'
    : isFresh
      ? 'bg-white border border-[#E2EBE1] text-[#1C1C1C] shadow-[0_6px_18px_rgba(15,47,16,0.06)]'
      : 'bg-[#7F2A20] border border-white/12 text-white';

  const tileBase = isCrispy
    ? 'bg-[#FDF9F5] border border-[#EEDBC9] hover:border-[#E3430C]/55 shadow-[0_4px_12px_rgba(140,75,30,0.07)]'
    : isFresh
      ? 'bg-white border border-[#E2EBE1] hover:border-[#03A601]/55 shadow-[0_4px_12px_rgba(15,47,16,0.06)]'
      : 'bg-[#530901]/80 border border-white/15 hover:border-[#FF943B]/65';

  const winTile = isCrispy
    ? '!bg-[#FEC28E]/65 !border-[#E3430C] ring-2 ring-[#E3430C]/35 scale-[1.03]'
    : isFresh
      ? '!bg-[#E4F7E3] !border-[#03A601] ring-2 ring-[#03A601]/30 scale-[1.03]'
      : '!bg-[#DE950C] !border-white ring-2 ring-[#FF943B]/60 scale-[1.03]';

  const primaryBtn = isCrispy
    ? 'cf-flame-btn rounded-full font-bold'
    : isFresh
      ? 'fm-green-grad rounded-full font-semibold'
      : 'bg-[#FF943B] text-black font-bold rounded-full hover:brightness-105';

  const mutedText = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';
  const accentText = isCrispy ? 'text-[#E3430C]' : isFresh ? 'text-[#03A601]' : 'text-[#FF943B]';
  const p1Ring = isCrispy
    ? 'ring-2 ring-[#E3430C] bg-[#FEC28E]/35'
    : isFresh
      ? 'ring-2 ring-[#03A601] bg-[#E4F7E3]'
      : 'ring-2 ring-[#FF943B] bg-[#530901]';
  const p2Ring = isCrispy
    ? 'ring-2 ring-[#F6AE39] bg-[#FAE6D2]'
    : isFresh
      ? 'ring-2 ring-[#FFC10B] bg-[#FFF8E1]'
      : 'ring-2 ring-[#0C8FDE] bg-[#0C8FDE]/20';
  const pillTrack = isCrispy
    ? 'bg-[#FAE6D2]/85'
    : isFresh
      ? 'bg-[#E9EFE9]'
      : 'bg-[#530901]/80';

  const p2Label = mode === 'bot' ? 'Chef Bot' : 'Player 2';

  return (
    <div className="space-y-3.5">
      {/* Mode Switcher + Sound */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`inline-flex rounded-full p-1 ${pillTrack}`}>
          <button
            type="button"
            onClick={() => switchMode('bot')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition ${
              mode === 'bot' ? primaryBtn : mutedText
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Vs Chef Bot
          </button>
          <button
            type="button"
            onClick={() => switchMode('pvp')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition ${
              mode === 'pvp' ? primaryBtn : mutedText
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Pass &amp; Play
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSoundOn((v) => !v)}
          aria-label={soundOn ? 'Mute game sounds' : 'Enable game sounds'}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${cardSurface}`}
        >
          {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-60" />}
        </button>
      </div>

      {/* Difficulty Selector (1P mode) */}
      {mode === 'bot' && (
        <div className="flex items-center gap-1.5">
          <span className={`mr-1 text-[11px] font-semibold uppercase tracking-[0.04em] ${mutedText}`}>
            Bot:
          </span>
          {([
            { id: 'easy', label: 'Chill' },
            { id: 'medium', label: 'Chef' },
            { id: 'hard', label: 'Master Chef' },
          ] as const).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setDifficulty(d.id);
                resetRound(startingPlayer);
              }}
              className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                difficulty === d.id ? primaryBtn : `${cardSurface} opacity-85`
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      {/* Scoreboard Strip */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div
          className={`flex flex-col items-center justify-center rounded-[16px] px-2 py-2.5 transition ${cardSurface} ${
            !gameOver && turn === 0 ? p1Ring : ''
          }`}
        >
          <div className="flex items-center gap-1.5">
            <TokenAvatar token={p1Token} size="xs" />
            <span className="truncate text-[11px] font-bold">You (P1)</span>
          </div>
          <p className={`mt-1 text-[20px] font-extrabold leading-none tabular-nums ${accentText}`}>
            {scores.p1}
          </p>
        </div>

        <div className={`flex flex-col items-center justify-center rounded-[16px] px-2 py-2.5 ${cardSurface}`}>
          <span className={`text-[11px] font-semibold uppercase tracking-[0.04em] ${mutedText}`}>
            Draws
          </span>
          <p className="mt-1 text-[20px] font-extrabold leading-none tabular-nums">
            {scores.draws}
          </p>
        </div>

        <div
          className={`flex flex-col items-center justify-center rounded-[16px] px-2 py-2.5 transition ${cardSurface} ${
            !gameOver && turn === 1 ? p2Ring : ''
          }`}
        >
          <div className="flex items-center gap-1.5">
            <TokenAvatar token={p2Token} size="xs" />
            <span className="truncate text-[11px] font-bold">{p2Label}</span>
          </div>
          <p className="mt-1 text-[20px] font-extrabold leading-none tabular-nums">
            {scores.p2}
          </p>
        </div>
      </div>

      {/* Turn / Result Banner */}
      <div
        className={`flex items-center justify-center gap-2 rounded-[14px] px-3.5 py-2 text-[13px] font-bold ${
          result.winner !== null
            ? primaryBtn
            : cardSurface
        }`}
      >
        {result.winner !== null ? (
          <>
            <Trophy className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {(result.winner === 0 ? p1Token : p2Token).name} wins!
              {result.winner === 1 && mode === 'bot' ? ' (Chef Bot)' : ''}
            </span>
          </>
        ) : result.isDraw ? (
          <>
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Delicious Draw — rematch!</span>
          </>
        ) : botThinking ? (
          <>
            <TokenAvatar token={p2Token} size="xs" />
            <span>Chef Bot is cooking a move…</span>
          </>
        ) : (
          <>
            <TokenAvatar token={turn === 0 ? p1Token : p2Token} size="xs" />
            <span className="truncate">
              {turn === 0 ? `Your turn (${p1Token.shortName})` : `${p2Label} turn (${p2Token.shortName})`}
            </span>
          </>
        )}
      </div>

      {/* 3x3 Food Board */}
      <div className="mx-auto grid aspect-square w-full max-w-[332px] grid-cols-3 gap-2.5">
        {board.map((cell, idx) => {
          const isWinCell = Boolean(result.line?.includes(idx));
          const token = cell === 0 ? p1Token : cell === 1 ? p2Token : null;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              aria-label={
                token
                  ? `Cell ${idx + 1}: ${token.name}`
                  : `Place ${turn === 0 ? p1Token.name : p2Token.name} in cell ${idx + 1}`
              }
              disabled={cell !== null || gameOver || botThinking}
              className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-[20px] transition duration-150 active:scale-95 disabled:cursor-default ${tileBase} ${
                isWinCell ? winTile : ''
              }`}
            >
              {token ? (
                <>
                  <TokenAvatar token={token} size="lg" />
                  <span
                    className={`max-w-[90%] truncate text-[9.5px] font-bold leading-none ${
                      isWinCell && !isCrispy && !isFresh ? 'text-black' : mutedText
                    }`}
                  >
                    {token.shortName}
                  </span>
                </>
              ) : (
                <span className="text-[11px] opacity-20">•</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Quick Game Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => resetRound(startingPlayer)}
          className={`inline-flex h-10 items-center gap-1.5 px-4 text-[12.5px] ${primaryBtn}`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          New Round
        </button>
        <button
          type="button"
          onClick={swapStarter}
          className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold ${cardSurface}`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Swap First
        </button>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold ${cardSurface}`}
        >
          <UtensilsCrossed className="h-3.5 w-3.5" />
          Change Foods
          {pickerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Collapsible Food Piece Picker (Real Restaurant Menu Foods + Classics) */}
      {pickerOpen && (
        <div className={`space-y-2.5 rounded-[18px] p-3.5 ${cardSurface}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-[11.5px] font-bold uppercase tracking-[0.04em] ${mutedText}`}>
              Pick Your Food Piece
            </p>
            <div className={`inline-flex rounded-full p-0.5 ${pillTrack}`}>
              <button
                type="button"
                onClick={() => setPickingSlot(0)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  pickingSlot === 0 ? primaryBtn : mutedText
                }`}
              >
                <TokenAvatar token={p1Token} size="xs" />
                P1
              </button>
              <button
                type="button"
                onClick={() => setPickingSlot(1)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  pickingSlot === 1 ? primaryBtn : mutedText
                }`}
              >
                <TokenAvatar token={p2Token} size="xs" />
                {mode === 'bot' ? 'Bot' : 'P2'}
              </button>
            </div>
          </div>

          <p className={`text-[11px] ${mutedText}`}>
            Dishes from <strong>{restaurantName}</strong> + classics. Tap any food for{' '}
            <strong>{pickingSlot === 0 ? 'Player 1' : p2Label}</strong>:
          </p>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {tokens.map((tok) => {
              const isP1 = tok.id === p1Token.id;
              const isP2 = tok.id === p2Token.id;
              const ring = isP1 ? p1Ring : isP2 ? p2Ring : '';
              return (
                <button
                  key={tok.id}
                  type="button"
                  onClick={() => selectToken(tok.id)}
                  className={`flex w-[68px] shrink-0 flex-col items-center gap-1 rounded-[14px] px-1.5 py-2 text-center transition ${
                    ring ? ring : 'hover:bg-black/5'
                  }`}
                >
                  <div className="relative">
                    <TokenAvatar token={tok} size="md" />
                    {(isP1 || isP2) && (
                      <span
                        className={`absolute -right-1 -top-1 rounded-full px-1 text-[8px] font-extrabold leading-[14px] ${
                          isP1
                            ? isCrispy
                              ? 'bg-[#E3430C] text-white'
                              : isFresh
                                ? 'bg-[#03A601] text-white'
                                : 'bg-[#FF943B] text-black'
                            : 'bg-[#140905] text-white'
                        }`}
                      >
                        {isP1 ? 'P1' : mode === 'bot' ? 'B' : 'P2'}
                      </span>
                    )}
                  </div>
                  <span className="w-full truncate text-[10px] font-semibold leading-tight">
                    {tok.shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
