'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Users, Bot, Volume2, VolumeX, Trophy, ArrowLeftRight } from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import { playGameSfx } from '@/lib/game-engine/soundEngine';
import type { GameMenuFood } from './FoodTicTacToe';
import { TicTacToe3DScene, type TicTacToeTokenVisual } from './TicTacToe3DScene';

type CellValue = 0 | 1 | null;
type GameMode = 'bot' | 'pvp';
type Difficulty = 'easy' | 'medium' | 'hard';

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

const CLASSIC_TOKENS: TicTacToeTokenVisual[] = [
  { id: 'classic-burger', name: 'Burger', emoji: 'BG' },
  { id: 'classic-pizza', name: 'Pizza', emoji: 'PZ' },
  { id: 'classic-chicken', name: 'Crispy Chicken', emoji: 'CK' },
  { id: 'classic-fries', name: 'Loaded Fries', emoji: 'FR' },
  { id: 'classic-taco', name: 'Taco', emoji: 'TC' },
  { id: 'classic-donut', name: 'Donut', emoji: 'DN' },
  { id: 'classic-boba', name: 'Boba Tea', emoji: 'BB' },
  { id: 'classic-cake', name: 'Cake', emoji: 'CA' },
];

function inferEmoji(name: string): string {
  const n = name.toLowerCase();
  if (/burger|slider/.test(n)) return 'BG';
  if (/pizza|flatbread/.test(n)) return 'PZ';
  if (/fries|fry|chips/.test(n)) return 'FR';
  if (/chicken|wing|crispy|roast|broast/.test(n)) return 'CK';
  if (/taco|burrito/.test(n)) return 'TC';
  if (/pasta|spaghetti/.test(n)) return 'PS';
  if (/noodle|ramen/.test(n)) return 'ND';
  if (/biryani|rice|kacchi|curry/.test(n)) return 'RC';
  if (/coffee|latte|mocha/.test(n)) return 'CF';
  if (/tea|boba|chai/.test(n)) return 'BB';
  if (/cake|brownie|dessert/.test(n)) return 'CA';
  if (/donut/.test(n)) return 'DN';
  return 'FD';
}

function checkWinner(board: CellValue[]): { winner: 0 | 1 | null; line: number[] | null; isDraw: boolean } {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c], isDraw: false };
    }
  }
  return { winner: null, line: null, isDraw: board.every((c) => c !== null) };
}

function minimax(board: CellValue[], depth: number, isMax: boolean): number {
  const res = checkWinner(board);
  if (res.winner === 1) return 10 - depth;
  if (res.winner === 0) return depth - 10;
  if (res.isDraw) return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === null) {
      board[i] = isMax ? 1 : 0;
      const val = minimax(board, depth + 1, !isMax);
      board[i] = null;
      best = isMax ? Math.max(best, val) : Math.min(best, val);
    }
  }
  return best;
}

function pickBotMove(board: CellValue[], difficulty: Difficulty): number {
  const empties = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empties.length === 0) return -1;
  if (difficulty === 'easy') return empties[Math.floor(Math.random() * empties.length)];
  if (difficulty === 'medium' && Math.random() < 0.45) {
    return empties[Math.floor(Math.random() * empties.length)];
  }
  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  for (const idx of empties) {
    const copy = [...board];
    copy[idx] = 1;
    const score = minimax(copy, 0, false);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empties[0];
}

export function FoodTicTacToe3D({
  menuFoods,
  theme,
  restaurantName,
}: {
  menuFoods: GameMenuFood[];
  theme: CustomerThemeKey;
  restaurantName: string;
}) {
  const tokenPool = useMemo<TicTacToeTokenVisual[]>(() => {
    const fromMenu: TicTacToeTokenVisual[] = menuFoods.slice(0, 8).map((m) => ({
      id: `menu-${m.id}`,
      name: m.name,
      emoji: inferEmoji(m.name),
      imageUrl: m.imageUrl,
    }));
    const merged: TicTacToeTokenVisual[] = [...fromMenu];
    for (const c of CLASSIC_TOKENS) {
      if (merged.length >= 10) break;
      if (!merged.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) {
        merged.push(c);
      }
    }
    return merged;
  }, [menuFoods]);

  const [p1Token, setP1Token] = useState<TicTacToeTokenVisual>(tokenPool[0]);
  const [p2Token, setP2Token] = useState<TicTacToeTokenVisual>(tokenPool[1] ?? CLASSIC_TOKENS[1]);
  const [editingSide, setEditingSide] = useState<0 | 1 | null>(null);
  const [mode, setMode] = useState<GameMode>('bot');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [board, setBoard] = useState<CellValue[]>(() => Array(9).fill(null));
  const [turn, setTurn] = useState<0 | 1>(0);
  const [scores, setScores] = useState({ p1: 0, p2: 0, draw: 0 });
  const [soundEnabled, setSoundEnabled] = useState(true);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TicTacToe3DScene | null>(null);
  const cellPickRef = useRef<(idx: number) => void>(() => {});
  const lastOutcomeRef = useRef<string>('');

  const result = useMemo(() => checkWinner(board), [board]);
  const gameOver = result.winner !== null || result.isDraw;
  const isHumanTurn = !gameOver && (mode === 'pvp' || turn === 0);

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'rounded-[22px] border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-sm'
    : isFresh
      ? 'rounded-[22px] border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-sm'
      : 'rounded-[22px] border border-white/14 bg-[#530901]/80 text-white shadow-lg';
  const softBtnCls = isCrispy
    ? 'border border-[#EEDBC9] bg-white text-[#733F32]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C]'
      : 'border border-white/15 bg-white/10 text-white';
  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black';
  const mutedCls = isCrispy ? 'text-[#7B716A]' : isFresh ? 'text-[#545454]' : 'text-white/75';

  // Mount Three.js 3D board scene
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const variant = isCrispy ? 'warm' : isFresh ? 'emerald' : 'crimson';
    const scene = new TicTacToe3DScene(canvasMountRef.current, {
      themeVariant: variant,
      onCellPick: (idx) => cellPickRef.current(idx),
    });
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [isCrispy, isFresh]);

  function placeAt(idx: number, player: 0 | 1) {
    setBoard((prev) => {
      if (prev[idx] !== null) return prev;
      const r = checkWinner(prev);
      if (r.winner !== null || r.isDraw) return prev;
      const next = [...prev];
      next[idx] = player;
      playGameSfx('place', soundEnabled);
      return next;
    });
    setTurn(player === 0 ? 1 : 0);
  }

  useEffect(() => {
    cellPickRef.current = (idx: number) => {
      if (!isHumanTurn || board[idx] !== null) return;
      placeAt(idx, turn);
    };
  });

  // Sync board & tokens to Three.js
  useEffect(() => {
    sceneRef.current?.syncBoard({
      board,
      tokens: [p1Token, p2Token],
      winLine: result.line,
      canPlay: isHumanTurn,
    });
  }, [board, p1Token, p2Token, result.line, isHumanTurn]);

  // Update scores & sound on game over
  useEffect(() => {
    const key = result.winner !== null ? `w${result.winner}-${board.join('')}` : result.isDraw ? `d-${board.join('')}` : '';
    if (!key || key === lastOutcomeRef.current) return;
    lastOutcomeRef.current = key;
    if (result.winner === 0) {
      setScores((s) => ({ ...s, p1: s.p1 + 1 }));
      playGameSfx('win', soundEnabled);
    } else if (result.winner === 1) {
      setScores((s) => ({ ...s, p2: s.p2 + 1 }));
      playGameSfx('win', soundEnabled);
    } else if (result.isDraw) {
      setScores((s) => ({ ...s, draw: s.draw + 1 }));
      playGameSfx('drawMatch', soundEnabled);
    }
  }, [result, board, soundEnabled]);

  // Bot turn
  useEffect(() => {
    if (mode !== 'bot' || turn !== 1 || gameOver) return;
    const timer = window.setTimeout(() => {
      const move = pickBotMove(board, difficulty);
      if (move !== -1) placeAt(move, 1);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [mode, turn, gameOver, board, difficulty]);

  function resetRound() {
    lastOutcomeRef.current = '';
    setBoard(Array(9).fill(null));
    setTurn(0);
  }

  return (
    <div className="space-y-4">
      {/* Mode & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('bot');
              resetRound();
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition ${
              mode === 'bot' ? primaryBtnCls : softBtnCls
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Chef Bot
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pvp');
              resetRound();
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition ${
              mode === 'pvp' ? primaryBtnCls : softBtnCls
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            2P Local
          </button>
          {mode === 'bot' && (
            <select
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value as Difficulty);
                resetRound();
              }}
              aria-label="Bot difficulty"
              className={`h-8 rounded-full px-2.5 text-[11.5px] font-bold ${softBtnCls}`}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Unbeatable</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`flex h-8 w-8 items-center justify-center rounded-full ${softBtnCls}`}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={resetRound}
            aria-label="New round"
            className={`flex h-8 w-8 items-center justify-center rounded-full ${softBtnCls}`}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Player Token Cards & Scoreboard */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setEditingSide(editingSide === 0 ? null : 0)}
          className={`${cardCls} flex flex-col items-center p-2.5 text-center transition ${
            turn === 0 && !gameOver ? 'ring-2 ring-[#FF943B]' : ''
          }`}
        >
          <span className="text-2xl">{p1Token.emoji}</span>
          <span className="mt-0.5 max-w-full truncate text-[11px] font-extrabold">You · {p1Token.name}</span>
          <span className="text-[11px] font-bold opacity-75">{scores.p1} Wins</span>
        </button>

        <div className={`${cardCls} flex flex-col items-center justify-center p-2.5 text-center`}>
          <Trophy className="h-4 w-4 text-[#EAB308]" />
          <span className="mt-0.5 text-[11px] font-extrabold">{scores.draw} Draws</span>
          <button
            type="button"
            onClick={() => {
              const tmp = p1Token;
              setP1Token(p2Token);
              setP2Token(tmp);
            }}
            className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold opacity-70 hover:opacity-100"
          >
            <ArrowLeftRight className="h-3 w-3" /> Swap
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditingSide(editingSide === 1 ? null : 1)}
          className={`${cardCls} flex flex-col items-center p-2.5 text-center transition ${
            turn === 1 && !gameOver ? 'ring-2 ring-[#0C8FDE]' : ''
          }`}
        >
          <span className="text-2xl">{p2Token.emoji}</span>
          <span className="mt-0.5 max-w-full truncate text-[11px] font-extrabold">
            {mode === 'bot' ? 'Bot' : 'P2'} · {p2Token.name}
          </span>
          <span className="text-[11px] font-bold opacity-75">{scores.p2} Wins</span>
        </button>
      </div>

      {/* Dish Token Picker */}
      {editingSide !== null && (
        <div className={`${cardCls} space-y-2 p-3.5`}>
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-extrabold">
              Choose dish for {editingSide === 0 ? 'Player 1' : mode === 'bot' ? 'Chef Bot' : 'Player 2'} ({restaurantName}):
            </p>
            <button
              type="button"
              onClick={() => setEditingSide(null)}
              className="text-[11px] font-bold opacity-70"
            >
              Done
            </button>
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {tokenPool.map((tok) => (
              <button
                key={tok.id}
                type="button"
                onClick={() => {
                  if (editingSide === 0) setP1Token(tok);
                  else setP2Token(tok);
                  setEditingSide(null);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold ${softBtnCls}`}
              >
                <span>{tok.emoji}</span>
                <span>{tok.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Three.js 3D Cafe Serving Board */}
      <div
        className="relative overflow-hidden rounded-[26px] border border-white/15 shadow-2xl"
        style={{
          background: isCrispy
            ? 'radial-gradient(ellipse at top, #5A2B18 0%, #241008 100%)'
            : isFresh
              ? 'radial-gradient(ellipse at top, #175B37 0%, #092415 100%)'
              : 'radial-gradient(ellipse at top, #641106 0%, #220502 100%)',
        }}
      >
        <div
          ref={canvasMountRef}
          className="h-[340px] w-full sm:h-[420px]"
          aria-label="3D Food Tic-Tac-Toe Board"
        />

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
          <div className="rounded-full border border-white/15 bg-black/60 px-4 py-1.5 text-[12.5px] font-extrabold text-white backdrop-blur-md">
            {result.winner === 0
              ? `${p1Token.emoji} You win! Tap New Round`
              : result.winner === 1
                ? `${p2Token.emoji} ${mode === 'bot' ? 'Chef Bot' : 'Player 2'} wins!`
                : result.isDraw
                  ? 'It’s a delicious draw!'
                  : isHumanTurn
                    ? `Tap any 3D tile to drop ${turn === 0 ? p1Token.emoji : p2Token.emoji}`
                    : `${p2Token.emoji} Chef Bot is thinking…`}
          </div>
        </div>
      </div>

      {gameOver ? (
        <button
          type="button"
          onClick={resetRound}
          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-[14px] font-extrabold shadow-md ${primaryBtnCls}`}
        >
          <RotateCcw className="h-4 w-4" />
          Play Next Round
        </button>
      ) : (
        <p className={`text-center text-[12px] ${mutedCls}`}>
          Tap your dish card above to swap tokens anytime.
        </p>
      )}
    </div>
  );
}
