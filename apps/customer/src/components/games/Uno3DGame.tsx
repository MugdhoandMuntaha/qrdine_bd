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
  Camera,
} from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import { playGameSfx } from '@/lib/game-engine/soundEngine';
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
import { Uno3DScene, type UnoCameraPreset } from './Uno3DScene';

const COLOR_STYLES: Record<
  UnoColor,
  { bg: string; dark: string; text: string; label: string }
> = {
  red: { bg: '#D92D20', dark: '#9B1C1C', text: '#D92D20', label: 'Red' },
  yellow: { bg: '#EAB308', dark: '#B45309', text: '#A16207', label: 'Yellow' },
  green: { bg: '#16A34A', dark: '#15803D', text: '#16A34A', label: 'Green' },
  blue: { bg: '#2563EB', dark: '#1D4ED8', text: '#2563EB', label: 'Blue' },
};

function cornerSymbol(value: UnoCard['value']): string {
  if (value === 'skip') return '⊘';
  if (value === 'reverse') return '⇄';
  if (value === 'draw2') return '+2';
  if (value === 'wild') return '★';
  if (value === 'wild4') return '+4';
  return value;
}

function HandCardButton({
  card,
  playable,
  dimmed,
  selected,
  onClick,
}: {
  card: UnoCard;
  playable: boolean;
  dimmed: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  const isWild = card.color === 'wild';
  const colorMeta = card.color === 'wild' ? null : COLOR_STYLES[card.color];
  const fillBg = colorMeta ? colorMeta.bg : '#18181B';
  const darkBg = colorMeta ? colorMeta.dark : '#09090B';
  const centerColor = colorMeta ? colorMeta.text : '#FFFFFF';
  const symbol = cornerSymbol(card.value);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={dimmed}
      aria-label={`${card.color} ${card.value}`}
      className={`relative h-[106px] w-[72px] shrink-0 rounded-[12px] bg-white p-[4px] shadow-lg transition-all duration-150 select-none ${
        playable
          ? 'cursor-pointer ring-2 ring-[#FDE047] -translate-y-2 hover:-translate-y-4 active:scale-95'
          : dimmed
            ? 'cursor-not-allowed opacity-45 saturate-50'
            : 'cursor-pointer hover:-translate-y-1'
      } ${selected ? 'ring-4 ring-[#FDE047] -translate-y-4' : ''}`}
    >
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[8px]"
        style={{
          background: isWild
            ? 'linear-gradient(145deg, #27272A 0%, #09090B 100%)'
            : `linear-gradient(155deg, ${fillBg} 0%, ${darkBg} 100%)`,
        }}
      >
        <div
          className={`absolute h-[84%] w-[76%] -rotate-[22deg] rounded-[50%] ${
            isWild ? 'bg-white/10 ring-1 ring-white/25' : 'bg-white shadow-inner'
          }`}
        />
        <span className="absolute left-1.5 top-1 text-[11.5px] font-black leading-none text-white drop-shadow">
          {symbol}
        </span>
        <span className="absolute bottom-1 right-1.5 rotate-180 text-[11.5px] font-black leading-none text-white drop-shadow">
          {symbol}
        </span>
        <div className="relative z-10 flex items-center justify-center">
          {card.value === 'wild' ? (
            <span
              className="h-9 w-9 rounded-full border-2 border-white shadow-inner"
              style={{
                background:
                  'conic-gradient(#D92D20 0deg 90deg, #2563EB 90deg 180deg, #EAB308 180deg 270deg, #16A34A 270deg 360deg)',
              }}
            />
          ) : card.value === 'wild4' ? (
            <div className="flex flex-col items-center">
              <div className="grid -rotate-6 grid-cols-2 gap-[2px]">
                <span className="h-3 w-2.5 rounded-[2px] bg-[#D92D20] ring-1 ring-white" />
                <span className="h-3 w-2.5 rounded-[2px] bg-[#2563EB] ring-1 ring-white" />
                <span className="h-3 w-2.5 rounded-[2px] bg-[#EAB308] ring-1 ring-white" />
                <span className="h-3 w-2.5 rounded-[2px] bg-[#16A34A] ring-1 ring-white" />
              </div>
              <span className="mt-0.5 text-[10px] font-black leading-none text-white">+4</span>
            </div>
          ) : (
            <span
              className={`font-black italic tracking-[-0.04em] ${
                card.value === 'draw2' ? 'text-[22px]' : 'text-[30px]'
              }`}
              style={{ color: centerColor }}
            >
              {symbol}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export function Uno3DGame({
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
  const [cameraPreset, setCameraPreset] = useState<UnoCameraPreset>('table');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [showScores, setShowScores] = useState(false);
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const [webglError, setWebglError] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<Uno3DScene | null>(null);
  const lastMoveSeqRef = useRef<number>(-1);
  const drawClickRef = useRef<() => void>(() => {});

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'rounded-[22px] border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-sm'
    : isFresh
      ? 'rounded-[22px] border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-sm'
      : 'rounded-[22px] border border-white/14 bg-[#530901]/80 text-white shadow-lg';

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

  // Mount Three.js 3D Tabletop scene whenever an active match is visible
  const isTableMounted = Boolean(game && game.phase !== 'handoff' && game.phase !== 'round_over');

  useEffect(() => {
    if (!isTableMounted || !canvasMountRef.current) return;
    const variant = isCrispy ? 'warm' : isFresh ? 'emerald' : 'crimson';
    let scene: Uno3DScene | null = null;
    try {
      scene = new Uno3DScene(canvasMountRef.current, {
        tableVariant: variant,
        onDrawClick: () => drawClickRef.current(),
      });
      sceneRef.current = scene;
      scene.setCameraPreset(cameraPreset);
      setWebglError(false);
    } catch {
      setWebglError(true);
    }

    return () => {
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [isTableMounted, isCrispy, isFresh]);

  // Smooth camera angle switches
  useEffect(() => {
    sceneRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  // Sync game state to Three.js scene
  const activePlayer = game ? game.players[game.currentPlayerIndex] : null;
  const viewerIndex = game ? (game.mode === 'bots' ? 0 : game.currentPlayerIndex) : 0;
  const viewer = game ? game.players[viewerIndex] : null;
  const isViewerTurn = Boolean(
    game &&
      game.phase === 'playing' &&
      activePlayer &&
      !activePlayer.isBot &&
      game.currentPlayerIndex === viewerIndex
  );
  const canDrawOn3D = Boolean(
    game &&
      isViewerTurn &&
      !game.drawnPlayableCardId &&
      !(game.wild4Challenge && game.wild4Challenge.targetIndex === viewerIndex)
  );

  useEffect(() => {
    if (!game || !sceneRef.current || !isTableMounted) return;
    sceneRef.current.syncState(game, viewerIndex, canDrawOn3D);
  }, [game, viewerIndex, canDrawOn3D, isTableMounted]);

  // Keep draw click callback fresh for raycaster
  useEffect(() => {
    drawClickRef.current = () => {
      if (!game || !canDrawOn3D) return;
      setPendingWildCardId(null);
      setGame(drawFromDeck(game, viewerIndex));
    };
  }, [game, canDrawOn3D, viewerIndex]);

  // Sound effects
  useEffect(() => {
    if (!game) {
      lastMoveSeqRef.current = -1;
      return;
    }
    if (game.moveSeq === lastMoveSeqRef.current) return;
    lastMoveSeqRef.current = game.moveSeq;
    if (game.moveSeq === 0) return;

    if (game.lastActionTone === 'win') playGameSfx('win', soundEnabled);
    else if (game.lastActionTone === 'uno') playGameSfx('uno', soundEnabled);
    else if (game.lastActionTone === 'penalty') playGameSfx('penalty', soundEnabled);
    else if (game.lastActionTone === 'action') playGameSfx('action', soundEnabled);
    else if (game.statusMessage.includes('drew')) playGameSfx('cardDraw', soundEnabled);
    else playGameSfx('cardPlay', soundEnabled);
  }, [game, soundEnabled]);

  // Bot turn automation
  useEffect(() => {
    if (!game || game.phase !== 'playing') return;
    const current = game.players[game.currentPlayerIndex];
    if (!current?.isBot) return;
    const delayMs = game.unoVulnerablePlayerIndex !== null ? 1400 : 850;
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

  function handleCardClick(card: UnoCard) {
    if (!game || !isViewerTurn || !canPlayCard(card, game)) return;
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

  // SETUP SCREEN
  if (!game) {
    return (
      <div className={`${cardCls} mx-auto max-w-[560px] space-y-5 p-6`}>
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#D92D20] to-[#18181B] shadow-lg">
            <span className="-rotate-[16deg] rounded-full bg-[#D92D20] px-2.5 py-1 text-[13px] font-black italic text-[#FDE047] ring-2 ring-white/40">
              UNO
            </span>
          </div>
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EAB308]/20 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#D97706]">
              Three.js 3D Tabletop
            </span>
            <h1 className="mt-1 text-[22px] font-extrabold tracking-[-0.02em]">UNO 3D Arena</h1>
            <p className={`text-[13px] ${mutedCls}`}>
              Official 108-card tabletop · {restaurantName}
            </p>
          </div>
        </div>

        <div>
          <p className={`mb-2 text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Game Mode
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSetupMode('bots')}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] text-[13.5px] font-bold transition ${
                setupMode === 'bots' ? primaryBtnCls : softBtnCls
              }`}
            >
              <Bot className="h-4.5 w-4.5" />
              Vs Chef Bots
            </button>
            <button
              type="button"
              onClick={() => setSetupMode('pass_and_play')}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] text-[13.5px] font-bold transition ${
                setupMode === 'pass_and_play' ? primaryBtnCls : softBtnCls
              }`}
            >
              <Users className="h-4.5 w-4.5" />
              Pass &amp; Play
            </button>
          </div>
        </div>

        <div>
          <p className={`mb-2 text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Players
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {([2, 3, 4] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setSetupCount(cnt)}
                className={`min-h-[44px] rounded-[14px] text-[13.5px] font-bold transition ${
                  setupCount === cnt ? primaryBtnCls : softBtnCls
                }`}
              >
                {cnt} Players
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Table Rules
          </p>
          {[
            {
              key: 'stacking' as const,
              title: 'Stack +2 & Wild +4',
              desc: 'Chain matching draw cards to push the penalty forward.',
            },
            {
              key: 'allowChallengeWild4' as const,
              title: 'Wild +4 Bluff Challenge',
              desc: 'Call out a bluff if they secretly held the active color.',
            },
            {
              key: 'drawUntilPlayable' as const,
              title: 'Draw Until Playable',
              desc: 'Keep drawing instead of classic single-card Draw-1.',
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
                className={`flex w-full items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-left transition ${softBtnCls}`}
              >
                <div>
                  <p className="text-[13px] font-bold">{rule.title}</p>
                  <p className={`text-[11.5px] ${mutedCls}`}>{rule.desc}</p>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    on ? 'border-transparent bg-[#16A34A] text-white' : 'border-current/30 opacity-40'
                  }`}
                >
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={startMatch}
          className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold shadow-lg transition active:scale-[0.99] ${primaryBtnCls}`}
        >
          <Play className="h-4.5 w-4.5 fill-current" />
          Launch 3D Tabletop
        </button>
      </div>
    );
  }

  // ROUND OVER
  if (game.phase === 'round_over' && game.winnerIndex !== null) {
    const winner = game.players[game.winnerIndex];
    const ranked = [...game.players].sort((a, b) => b.score - a.score);
    return (
      <div className={`${cardCls} mx-auto max-w-[520px] space-y-4 p-6 text-center`}>
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAB308]/20 text-[#EAB308]">
          <Trophy className="h-8 w-8" />
        </div>
        <div>
          <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Round {game.roundNumber} Champion
          </p>
          <h2 className="mt-1 text-[26px] font-extrabold">
            {winner.avatar} {winner.name}
          </h2>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#16A34A]/15 px-3.5 py-1 text-[13px] font-extrabold text-[#16A34A]">
            <Sparkles className="h-4 w-4" />+{game.lastRoundPoints} points
          </span>
        </div>

        <div className="space-y-2 text-left">
          {ranked.map((p, idx) => (
            <div
              key={p.id}
              className={`flex items-center justify-between rounded-[14px] px-4 py-3 text-[13px] ${
                idx === 0 ? 'bg-[#EAB308]/18 font-extrabold' : 'bg-black/5'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span className="w-4 text-center opacity-60">{idx + 1}</span>
                <span>{p.avatar}</span>
                <span>{p.name}</span>
              </span>
              <span className="tabular-nums">
                {p.score} pts · {p.roundsWon}W
              </span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              setPendingWildCardId(null);
              setGame(startNextRound(game));
            }}
            className={`min-h-[48px] rounded-full text-[14px] font-extrabold ${primaryBtnCls}`}
          >
            Next Round
          </button>
          <button
            type="button"
            onClick={() => setGame(null)}
            className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-full text-[14px] font-bold ${softBtnCls}`}
          >
            <Settings2 className="h-4 w-4" />
            Setup
          </button>
        </div>
      </div>
    );
  }

  // PASS & PLAY HANDOFF CURTAIN
  if (game.phase === 'handoff' && activePlayer) {
    return (
      <div className={`${cardCls} mx-auto max-w-[480px] space-y-5 p-8 text-center`}>
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#18181B] text-4xl shadow-xl">
          {activePlayer.avatar}
        </div>
        <div>
          <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${mutedCls}`}>
            Pass &amp; Play · Round {game.roundNumber}
          </p>
          <h2 className="mt-1 text-[24px] font-extrabold">
            Pass phone to {activePlayer.name}
          </h2>
          <p className={`mt-2 text-[13px] ${mutedCls}`}>{game.statusMessage}</p>
        </div>
        <button
          type="button"
          onClick={() => setGame(revealHandoff(game))}
          className={`flex min-h-[50px] w-full items-center justify-center rounded-full text-[14.5px] font-extrabold ${primaryBtnCls}`}
        >
          Tap to Reveal {activePlayer.name}&apos;s Hand
        </button>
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
  const canShoutUno = Boolean(
    viewer && viewer.hand.length <= 2 && !viewer.saidUno && game.phase === 'playing'
  );
  const vulnerableOpponentIdx =
    game.unoVulnerablePlayerIndex !== null && game.unoVulnerablePlayerIndex !== viewerIndex
      ? game.unoVulnerablePlayerIndex
      : null;

  const camLabels: Record<UnoCameraPreset, string> = {
    table: 'Table',
    overhead: 'Top',
    dramatic: 'Low',
  };

  return (
    <div className="space-y-3.5">
      {/* HUD Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-extrabold text-white shadow-xs"
            style={{ backgroundColor: activeColorMeta.bg }}
          >
            R{game.roundNumber} · {activeColorMeta.label} · {game.direction === 1 ? '↻' : '↺'}
          </span>
          <button
            type="button"
            onClick={() => setShowScores((s) => !s)}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-bold transition ${softBtnCls}`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Scores
          </button>
          <button
            type="button"
            onClick={() => {
              const order: UnoCameraPreset[] = ['table', 'overhead', 'dramatic'];
              const next = order[(order.indexOf(cameraPreset) + 1) % order.length];
              setCameraPreset(next);
            }}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-bold transition ${softBtnCls}`}
          >
            <Camera className="h-3.5 w-3.5" />
            {camLabels[cameraPreset]} View
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => viewer && setGame(sortPlayerHandInState(game, viewerIndex))}
            title="Sort hand"
            aria-label="Sort hand"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            <ArrowDownUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowRules((s) => !s)}
            title="Rules"
            aria-label="Quick rules"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setGame(null)}
            title="New setup"
            aria-label="Game setup"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${softBtnCls}`}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showScores && (
        <div className={`${cardCls} grid grid-cols-2 gap-2 p-3 text-[12px]`}>
          {game.players.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-xl bg-black/5 px-3 py-2">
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

      {showRules && (
        <div className={`${cardCls} p-3.5 text-[12px] leading-relaxed`}>
          <strong>3D Tabletop Rules:</strong> Click/tap the <strong>3D Draw Pile</strong> on the table
          (or tap Draw below) when you have no playable card. Shout <strong>UNO!</strong> at 1–2 cards.
          Catch opponents who forget for <strong>+2</strong>. Use the Camera button to switch angles!
        </div>
      )}

      {/* Opponent Status Bar */}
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
              className={`flex items-center justify-between gap-2 rounded-[14px] border px-3 py-2 transition ${
                isTurn
                  ? 'border-[#EAB308] bg-[#EAB308]/16 ring-2 ring-[#EAB308]/55'
                  : isCrispy
                    ? 'border-[#EEDBC9] bg-[#FDFCFA]'
                    : isFresh
                      ? 'border-[#DCE9DB] bg-white'
                      : 'border-white/14 bg-black/20'
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-[16px] leading-none">{player.avatar}</span>
                <span className="truncate text-[12px] font-extrabold">{player.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {canCatch && (
                  <button
                    type="button"
                    onClick={() => setGame(catchUno(game, viewerIndex))}
                    className="animate-bounce rounded-full bg-[#D92D20] px-2 py-0.5 text-[10px] font-black text-white shadow"
                  >
                    CATCH +2!
                  </button>
                )}
                {player.saidUno && player.hand.length === 1 && (
                  <span className="rounded-full bg-[#D92D20] px-1.5 py-0.5 text-[9.5px] font-black italic text-[#FDE047]">
                    UNO!
                  </span>
                )}
                <span className="rounded-full bg-black/15 px-2 py-0.5 text-[11px] font-extrabold tabular-nums">
                  {player.hand.length}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Three.js 3D Tabletop Arena */}
      <div
        className="relative overflow-hidden rounded-[26px] border border-white/15 shadow-2xl"
        style={{
          background: isCrispy
            ? 'radial-gradient(ellipse at top, #5A2213 0%, #240D07 100%)'
            : isFresh
              ? 'radial-gradient(ellipse at top, #135332 0%, #072213 100%)'
              : 'radial-gradient(ellipse at top, #5F0E05 0%, #1F0401 100%)',
        }}
      >
        <div
          ref={canvasMountRef}
          className="h-[290px] w-full sm:h-[360px] lg:h-[420px]"
          aria-label="3D UNO Tabletop Arena"
        />

        {webglError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 p-6 text-center text-white">
            <p className="text-[15px] font-extrabold">WebGL unavailable on this browser</p>
            <p className="mt-1 text-[12px] text-white/75">
              Top card: <strong>{topDiscard.color} {topDiscard.value}</strong> · Active:{' '}
              <strong>{activeColorMeta.label}</strong>
            </p>
          </div>
        )}

        {/* Overlay Ticker & Deck Counter */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-black/55 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
            Deck: {game.drawPile.length}
          </span>
          {game.pendingDraw > 0 && (
            <span className="animate-pulse rounded-full bg-[#D92D20] px-3 py-1 text-[11.5px] font-black text-white ring-1 ring-white/70">
              +{game.pendingDraw} Pending!
            </span>
          )}
          <span className="rounded-full bg-black/55 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
            {isViewerTurn ? 'Your Turn' : `${activePlayer?.name}'s Turn`}
          </span>
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
          <div className="max-w-[92%] truncate rounded-full border border-white/15 bg-black/60 px-4 py-1.5 text-[12px] font-bold text-white backdrop-blur-md">
            {game.statusMessage}
          </div>
        </div>
      </div>

      {/* Inline Wild Color Picker */}
      {pendingWildCardId && isViewerTurn && (
        <div className={`${cardCls} space-y-2.5 p-4`}>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-extrabold">Pick the active color:</p>
            <button
              type="button"
              onClick={() => setPendingWildCardId(null)}
              className="text-[11.5px] font-bold opacity-70 hover:opacity-100"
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
                className="min-h-[44px] rounded-[14px] text-[12.5px] font-extrabold text-white shadow transition active:scale-95"
                style={{ backgroundColor: COLOR_STYLES[c].bg }}
              >
                {COLOR_STYLES[c].label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Inline Wild +4 Challenge Prompt */}
      {challengeInfo && isViewerTurn && (
        <div className={`${cardCls} space-y-2.5 border-2 border-[#D92D20]/45 p-4`}>
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#D92D20]" />
            <p className="text-[12.5px] font-bold leading-snug">
              {game.players[challengeInfo.offenderIndex].name} dropped Wild +4! Challenge if they
              had <strong>{COLOR_STYLES[challengeInfo.previousColor].label}</strong> (Win: they draw
              4 · Lose: you draw 6).
              {game.rules.stacking && playableIds.size > 0 && ' Or stack your own Wild +4 below!'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setGame(resolveWild4Challenge(game, true))}
              className="min-h-[42px] rounded-full bg-[#D92D20] text-[12.5px] font-extrabold text-white shadow"
            >
              Challenge Bluff!
            </button>
            <button
              type="button"
              onClick={() => setGame(resolveWild4Challenge(game, false))}
              className={`min-h-[42px] rounded-full text-[12.5px] font-bold ${softBtnCls}`}
            >
              Accept +{game.pendingDraw}
            </button>
          </div>
        </div>
      )}

      {/* Inline Drawn Card Prompt */}
      {drawnCard && (
        <div className={`${cardCls} flex flex-wrap items-center justify-between gap-2 p-3.5`}>
          <p className="text-[12.5px] font-bold">
            You drew a playable card! Play it now or keep &amp; pass.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleCardClick(drawnCard)}
              className={`rounded-full px-4 py-2 text-[12px] font-extrabold ${primaryBtnCls}`}
            >
              Play Card
            </button>
            <button
              type="button"
              onClick={() => setGame(passAfterDraw(game, viewerIndex))}
              className={`inline-flex items-center gap-1 rounded-full px-4 py-2 text-[12px] font-bold ${softBtnCls}`}
            >
              <SkipForward className="h-3.5 w-3.5" />
              Pass
            </button>
          </div>
        </div>
      )}

      {/* Interactive Hand Dock */}
      {viewer && (
        <div className={`${cardCls} p-4`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[17px] leading-none">{viewer.avatar}</span>
              <span className="text-[13.5px] font-extrabold">
                {game.mode === 'bots' ? 'Your Hand' : `${viewer.name}'s Hand`} ({viewer.hand.length})
              </span>
              {viewer.saidUno && viewer.hand.length <= 2 && (
                <span className="rounded-full bg-[#D92D20] px-2 py-0.5 text-[10px] font-black italic text-[#FDE047]">
                  UNO!
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canDrawOn3D && (mustDrawPenalty || noPlayableNormal) && (
                <button
                  type="button"
                  onClick={() => setGame(drawFromDeck(game, viewerIndex))}
                  className="animate-pulse rounded-full bg-[#EAB308] px-3.5 py-1.5 text-[12px] font-extrabold text-black shadow"
                >
                  {mustDrawPenalty ? `Draw +${game.pendingDraw}` : 'Draw Card'}
                </button>
              )}
              <button
                type="button"
                disabled={!canShoutUno}
                onClick={() => setGame(shoutUno(game, viewerIndex))}
                className={`rounded-full px-4 py-1.5 text-[12px] font-black italic tracking-wide transition ${
                  canShoutUno
                    ? 'animate-pulse bg-[#D92D20] text-[#FDE047] shadow-md ring-2 ring-[#FDE047] active:scale-95'
                    : 'cursor-not-allowed bg-black/10 opacity-40'
                }`}
              >
                UNO!
              </button>
            </div>
          </div>

          <div className="no-scrollbar flex items-end overflow-x-auto overscroll-x-contain pb-2 pt-4 pl-1 pr-4">
            <div className="flex items-end">
              {viewer.hand.map((card, idx) => (
                <div
                  key={card.id}
                  className={idx === 0 ? '' : '-ml-5 sm:-ml-3'}
                  style={{ zIndex: pendingWildCardId === card.id ? 40 : idx + 1 }}
                >
                  <HandCardButton
                    card={card}
                    playable={isViewerTurn && playableIds.has(card.id)}
                    dimmed={isViewerTurn && !playableIds.has(card.id)}
                    selected={pendingWildCardId === card.id}
                    onClick={() => handleCardClick(card)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
