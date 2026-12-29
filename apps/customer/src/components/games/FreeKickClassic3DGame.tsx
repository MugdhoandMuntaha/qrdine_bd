'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  Sun,
  Moon,
  Trophy,
  Volume2,
  VolumeX,
  Settings2,
  Flame,
  Target,
} from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import {
  FOOTBALL_TEAMS,
  getTeamKit,
  renderJerseyPreviewDataUrl,
  type FootballTeamId,
} from '@/lib/game-engine/footballJerseyTextures';
import { playGameSfx } from '@/lib/game-engine/soundEngine';
import {
  applyFreeKickOutcome,
  createFreeKickState,
  type FreeKickShotResult,
  type FreeKickState,
} from './freeKickEngine';
import { FreeKick3DScene, type StadiumTimeOfDay } from './FreeKick3DScene';
import { Jersey3DPreview } from './Jersey3DPreview';
import { PenaltyShootout3DGame } from './PenaltyShootout3DGame';

const BEST_SCORE_KEY = 'qrdine_free_kick_best';

function JerseyMiniButton({
  teamId,
  selected,
  onClick,
}: {
  teamId: FootballTeamId;
  selected: boolean;
  onClick: () => void;
}) {
  const kit = getTeamKit(teamId);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    setPreview(renderJerseyPreviewDataUrl(teamId));
  }, [teamId]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center rounded-[16px] border p-2.5 text-center transition active:scale-[0.97] ${
        selected
          ? 'border-[#FDE047] bg-[#FDE047]/16 ring-2 ring-[#FDE047]'
          : 'border-white/15 bg-black/25 hover:border-white/40'
      }`}
    >
      <div className="flex h-[70px] w-[64px] items-center justify-center">
        {preview ? (
          <img
            src={preview}
            alt={`${kit.name} ${kit.kitYear} jersey`}
            className="h-full w-full object-contain drop-shadow-md"
          />
        ) : (
          <span className="text-3xl">{kit.flag}</span>
        )}
      </div>
      <p className="mt-1 text-[11.5px] font-extrabold leading-tight text-white">
        {kit.flag} {kit.name}
      </p>
      <p className="text-[9.5px] font-medium text-white/65">
        {kit.brand} · #{kit.starNumber} {kit.starName}
      </p>
    </button>
  );
}

export function FreeKickClassic3DGame({ theme }: { theme: CustomerThemeKey }) {
  const [gameMode, setGameMode] = useState<'free_kick' | 'penalty'>('free_kick');
  const [playerTeamId, setPlayerTeamId] = useState<FootballTeamId>('argentina');
  const [opponentTeamId, setOpponentTeamId] = useState<FootballTeamId>('brazil');
  const [pickingSide, setPickingSide] = useState<'player' | 'opponent'>('player');
  const [timeOfDay, setTimeOfDay] = useState<StadiumTimeOfDay>('day');

  const [fkState, setFkState] = useState<FreeKickState | null>(null);
  const [bestScore, setBestScore] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showSwipeHint, setShowSwipeHint] = useState(true);
  const [afterTouchDir, setAfterTouchDir] = useState<-1 | 0 | 1>(0);
  const [popup, setPopup] = useState<{ label: string; points: number; extraLife: boolean; tone: 'goal' | 'miss' } | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FreeKick3DScene | null>(null);
  const soundRef = useRef(true);
  soundRef.current = soundEnabled;

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';
  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BEST_SCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved);
    } catch {
      // ignore
    }
  }, []);

  // Mount Three.js Free Kick Classic 3D Scene
  useEffect(() => {
    if (gameMode !== 'free_kick' || !fkState || !mountRef.current) return;

    const scene = new FreeKick3DScene(mountRef.current, {
      playerTeamId: fkState.playerTeamId,
      opponentTeamId: fkState.opponentTeamId,
      stage: fkState.stage,
      timeOfDay,
      callbacks: {
        onShotStart: () => {
          setShowSwipeHint(false);
          setPopup(null);
          playGameSfx('kick', soundRef.current);
        },
        onWallBlock: () => {
          playGameSfx('saveThud', soundRef.current);
        },
        onKeeperSave: () => {
          playGameSfx('saveThud', soundRef.current);
        },
        onPostHit: () => {
          playGameSfx('postClang', soundRef.current);
        },
        onBullseyeHit: () => {
          playGameSfx('perfect', soundRef.current);
        },
        onGoalNet: () => {
          playGameSfx('netGoal', soundRef.current);
          playGameSfx('crowdCheer', soundRef.current);
        },
        onAfterTouch: (dir) => {
          setAfterTouchDir(dir);
        },
        onShotComplete: (result: FreeKickShotResult) => {
          setAfterTouchDir(0);
          setFkState((prev) => {
            if (!prev) return prev;
            const next = applyFreeKickOutcome(prev, result);
            if (next.lastResult) {
              setPopup({
                label: next.lastResult.label,
                points: next.lastResult.points,
                extraLife: next.lastResult.extraLife,
                tone: next.lastResult.outcome === 'goal' ? 'goal' : 'miss',
              });
            }
            if (next.score > 0) {
              setBestScore((b) => {
                if (next.score > b) {
                  setNewRecord(true);
                  try {
                    window.localStorage.setItem(BEST_SCORE_KEY, String(next.score));
                  } catch {
                    // ignore
                  }
                  return next.score;
                }
                return b;
              });
            }
            if (!next.gameOver) {
              sceneRef.current?.loadStage(next.stage, next.playerTeamId, next.opponentTeamId);
            }
            return next;
          });
        },
      },
    });
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [gameMode, Boolean(fkState)]);

  // Update lighting live
  useEffect(() => {
    sceneRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  function startFreeKick() {
    setPopup(null);
    setNewRecord(false);
    setShowSwipeHint(true);
    setAfterTouchDir(0);
    setFkState(createFreeKickState(playerTeamId, opponentTeamId));
    playGameSfx('whistle', soundRef.current);
  }

  // If user switches to FIFA Penalty Shootout mode
  if (gameMode === 'penalty') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setGameMode('free_kick')}
            className="rounded-full border border-white/20 bg-black/25 px-4 py-2 text-[12.5px] font-extrabold text-white/85"
          >
            ⚡ Free Kick Classic
          </button>
          <button
            type="button"
            onClick={() => setGameMode('penalty')}
            className={`rounded-full px-4 py-2 text-[12.5px] font-extrabold shadow ${primaryBtnCls}`}
          >
            🏆 Penalty Shootout
          </button>
        </div>
        <PenaltyShootout3DGame theme={theme} />
      </div>
    );
  }

  const pKit = getTeamKit(playerTeamId);
  const oKit = getTeamKit(opponentTeamId);

  // TEAM & REAL 2025/26 JERSEY SELECTION SCREEN
  if (!fkState) {
    return (
      <div className="mx-auto max-w-[780px] space-y-5">
        {/* Mode Switcher */}
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setGameMode('free_kick')}
            className={`rounded-full px-5 py-2 text-[12.5px] font-extrabold shadow ${primaryBtnCls}`}
          >
            ⚡ Free Kick Classic
          </button>
          <button
            type="button"
            onClick={() => setGameMode('penalty')}
            className="rounded-full border border-white/20 bg-black/25 px-5 py-2 text-[12.5px] font-extrabold text-white/85"
          >
            🏆 Penalty Shootout
          </button>
        </div>

        <div className="space-y-5 rounded-[28px] border border-white/15 bg-gradient-to-b from-[#0C1D3B] to-[#071226] p-5 text-white shadow-2xl sm:p-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8]/20 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#7DD3FC]">
              Swipe &amp; Curve 3D · Real 2025–2026 Kits
            </span>
            <h1 className="mt-1.5 text-[24px] font-black tracking-[-0.02em] sm:text-[28px]">
              Free Kick Classic 3D
            </h1>
            <p className="text-[13px] text-white/75">
              Swipe upward to kick, bend the ball mid-air around the 3D jumping wall, and smash Bullseye targets for extra balls!
            </p>
          </div>

          {/* Live 360° 3D Jersey Turntable */}
          <Jersey3DPreview teamId={pickingSide === 'player' ? playerTeamId : opponentTeamId} />

          {/* Matchup Selector */}
          <div className="grid grid-cols-3 items-center gap-2 rounded-[20px] border border-white/12 bg-black/30 p-3 text-center">
            <button
              type="button"
              onClick={() => setPickingSide('player')}
              className={`rounded-[14px] p-2 transition ${
                pickingSide === 'player' ? 'bg-white/15 ring-2 ring-[#FDE047]' : 'hover:bg-white/5'
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#FDE047]">
                Your Striker
              </p>
              <p className="mt-0.5 text-[15px] font-black">
                {pKit.flag} {pKit.name}
              </p>
              <p className="text-[10.5px] text-white/65">{pKit.kitYear}</p>
            </button>
            <span className="text-[19px] font-black italic text-white/45">VS</span>
            <button
              type="button"
              onClick={() => setPickingSide('opponent')}
              className={`rounded-[14px] p-2 transition ${
                pickingSide === 'opponent' ? 'bg-white/15 ring-2 ring-[#38BDF8]' : 'hover:bg-white/5'
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#38BDF8]">
                Wall &amp; Keeper
              </p>
              <p className="mt-0.5 text-[15px] font-black">
                {oKit.flag} {oKit.name}
              </p>
              <p className="text-[10.5px] text-white/65">{oKit.kitYear}</p>
            </button>
          </div>

          {/* 8 Real Team Jerseys */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {FOOTBALL_TEAMS.map((t) => {
              const selected =
                pickingSide === 'player' ? playerTeamId === t.id : opponentTeamId === t.id;
              return (
                <JerseyMiniButton
                  key={t.id}
                  teamId={t.id}
                  selected={selected}
                  onClick={() => {
                    if (pickingSide === 'player') {
                      setPlayerTeamId(t.id);
                      if (opponentTeamId === t.id) {
                        const alt = FOOTBALL_TEAMS.find((x) => x.id !== t.id);
                        if (alt) setOpponentTeamId(alt.id);
                      }
                    } else {
                      setOpponentTeamId(t.id);
                      if (playerTeamId === t.id) {
                        const alt = FOOTBALL_TEAMS.find((x) => x.id !== t.id);
                        if (alt) setPlayerTeamId(alt.id);
                      }
                    }
                  }}
                />
              );
            })}
          </div>

          {/* Stadium Day/Night + Kick Off */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTimeOfDay('day')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-extrabold transition ${
                  timeOfDay === 'day'
                    ? 'bg-[#FDE047] text-black'
                    : 'border border-white/20 bg-white/10 text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Daylight
              </button>
              <button
                type="button"
                onClick={() => setTimeOfDay('night')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-extrabold transition ${
                  timeOfDay === 'night'
                    ? 'bg-[#38BDF8] text-black'
                    : 'border border-white/20 bg-white/10 text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Night
              </button>
            </div>

            <button
              type="button"
              onClick={startFreeKick}
              className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full px-8 text-[14.5px] font-extrabold shadow-xl transition active:scale-[0.98] ${primaryBtnCls}`}
            >
              <Play className="h-4.5 w-4.5 fill-current" />
              Kick Off Free Kick
            </button>
          </div>
        </div>
      </div>
    );
  }

  const multiplier = 1 + Math.min(3, Math.floor(fkState.streak / 2));

  return (
    <div className="space-y-3">
      {/* Full-Viewport Free Kick Classic 3D Arena */}
      <div className="relative overflow-hidden rounded-[26px] border border-white/15 bg-[#071226] shadow-2xl">
        <div
          ref={mountRef}
          className="h-[460px] w-full touch-none select-none sm:h-[540px] lg:h-[600px]"
          aria-label="Free Kick Classic 3D Stadium"
        />

        {/* Floating Broadcast HUD */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
          {/* Lives & Stage */}
          <div className="flex flex-col gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-[14px] backdrop-blur-md">
              {Array.from({ length: fkState.maxLives }).map((_, i) => (
                <span key={i} className={i < fkState.lives ? 'opacity-100' : 'opacity-25 grayscale'}>
                  ⚽
                </span>
              ))}
            </div>
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10.5px] font-bold text-white backdrop-blur-md">
              Stage {fkState.stage.stageNumber} · {fkState.stage.distanceMeters}m
              {fkState.stage.wallCount > 0 && ` · ${fkState.stage.wallCount}-Man Wall`}
            </span>
          </div>

          {/* Live Score & Streak */}
          <div className="flex flex-col items-center rounded-2xl bg-black/60 px-4 py-1.5 text-center text-white backdrop-blur-md">
            <span className="text-[24px] font-black leading-none tabular-nums">
              {fkState.score}
            </span>
            <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white/70">
              Best {bestScore}
            </span>
            {fkState.streak >= 2 && (
              <span className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-[#FDE047] px-2 py-0.5 text-[9.5px] font-black text-black">
                <Flame className="h-2.5 w-2.5" />x{multiplier} Streak
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTimeOfDay((t) => (t === 'day' ? 'night' : 'day'))}
              aria-label="Toggle day or night stadium"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75"
            >
              {timeOfDay === 'day' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setFkState(null)}
              aria-label="Change jerseys"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75"
            >
              <Settings2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bullseye active hint */}
        {fkState.stage.bullseye && !fkState.gameOver && (
          <div className="pointer-events-none absolute left-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#EF4444]/90 px-3 py-1 text-[11px] font-extrabold text-white shadow">
            <Target className="h-3.5 w-3.5" />
            Bullseye +100 &amp; +1 ⚽
          </div>
        )}

        {/* First-Kick Swipe Onboarding */}
        {showSwipeHint && !fkState.gameOver && (
          <div className="pointer-events-none absolute inset-x-0 bottom-14 flex flex-col items-center">
            <div className="animate-bounce rounded-full bg-black/65 px-4 py-1.5 text-[12.5px] font-extrabold text-[#FDE047] backdrop-blur-md">
              ↑ Swipe Up &amp; Curve to Shoot!
            </div>
          </div>
        )}

        {/* Mid-Air After-Touch Curve Indicator */}
        {afterTouchDir !== 0 && !fkState.gameOver && (
          <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center">
            <span className="rounded-full bg-[#38BDF8] px-3.5 py-1 text-[11.5px] font-black text-black shadow">
              {afterTouchDir < 0 ? '↰ CURVING LEFT' : 'CURVING RIGHT ↱'}
            </span>
          </div>
        )}

        {/* Shot Result Popup */}
        {popup && !fkState.gameOver && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 flex flex-col items-center">
            <div
              className={`rounded-2xl px-6 py-2.5 text-center shadow-2xl ${
                popup.tone === 'goal'
                  ? 'bg-[#22C55E] text-white'
                  : 'bg-[#EF4444] text-white'
              }`}
            >
              <p className="text-[22px] font-black tracking-tight">{popup.label}</p>
              {popup.points > 0 && (
                <p className="text-[14px] font-extrabold text-[#FDE047]">
                  +{popup.points} pts{popup.extraLife ? ' · +1 ⚽' : ''}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {fkState.gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071226]/78 p-6 text-center text-white backdrop-blur-sm">
            <Trophy className="h-12 w-12 text-[#FDE047]" />
            {newRecord && (
              <span className="mt-2 rounded-full bg-[#FDE047] px-3 py-0.5 text-[10.5px] font-black uppercase text-black">
                New Record!
              </span>
            )}
            <p className="mt-2 text-[12px] font-bold uppercase tracking-[0.06em] text-white/70">
              Full Time · Free Kick Classic
            </p>
            <p className="text-[52px] font-black leading-none tabular-nums">{fkState.score}</p>
            <p className="mt-2 text-[13px] text-white/85">
              {fkState.goals} Goals · Best Streak {fkState.bestStreak} · Best {bestScore}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={startFreeKick}
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-full px-7 text-[14.5px] font-extrabold shadow-lg ${primaryBtnCls}`}
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={() => setFkState(null)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-[14px] font-bold"
              >
                Switch Jerseys
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Compact Scoring Guide Strip */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-2xl bg-black/20 px-4 py-2 text-[11px] font-bold text-white/85">
        <span>⚽ Goal +15</span>
        <span>⬆️ Under Bar +40</span>
        <span>🎯 Post +70</span>
        <span>🔥 Top Corner +90</span>
        <span>🔴 Bullseye +100 &amp; +1 Life</span>
      </div>
    </div>
  );
}
