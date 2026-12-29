'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Trophy, Volume2, VolumeX, Flame } from 'lucide-react';
import type { CustomerThemeKey } from '@/lib/theme';
import { playGameSfx } from '@/lib/game-engine/soundEngine';
import { BurgerStack3DScene, type BurgerStackEvent } from './BurgerStack3DScene';

const BEST_SCORE_KEY = 'qrdine_burger_stack_best';

export function BurgerStack3DGame({ theme }: { theme: CustomerThemeKey }) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [layerName, setLayerName] = useState('Sesame Bun');
  const [flashMsg, setFlashMsg] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BurgerStack3DScene | null>(null);
  const soundRef = useRef(true);
  soundRef.current = soundEnabled;

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'rounded-[22px] border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-sm'
    : isFresh
      ? 'rounded-[22px] border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-sm'
      : 'rounded-[22px] border border-white/14 bg-[#530901]/80 text-white shadow-lg';
  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black';
  const softBtnCls = isCrispy
    ? 'border border-[#EEDBC9] bg-white text-[#733F32]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C]'
      : 'border border-white/15 bg-white/10 text-white';

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BEST_SCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!canvasMountRef.current) return;
    const handleEvent = (ev: BurgerStackEvent) => {
      setScore(ev.score);
      setStreak(ev.streak);
      setLayerName(ev.layerName);

      if (ev.type === 'reset') {
        setStatus('playing');
        setFlashMsg('');
      } else if (ev.type === 'perfect') {
        setFlashMsg(ev.streak >= 2 ? `PERFECT x${ev.streak}! ✨` : 'PERFECT! ✨');
        playGameSfx('perfect', soundRef.current);
      } else if (ev.type === 'score') {
        setFlashMsg('');
        playGameSfx('drop', soundRef.current);
      } else if (ev.type === 'miss') {
        setStatus('over');
        setFlashMsg('Tower Toppled!');
        playGameSfx('gameOver', soundRef.current);
        setBestScore((prev) => {
          const next = Math.max(prev, ev.score);
          try {
            window.localStorage.setItem(BEST_SCORE_KEY, String(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    };

    const scene = new BurgerStack3DScene(canvasMountRef.current, handleEvent);
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Spacebar drop shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (status === 'playing') sceneRef.current?.dropLayer();
        else sceneRef.current?.startGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status]);

  function handleAction() {
    if (status === 'playing') sceneRef.current?.dropLayer();
    else sceneRef.current?.startGame();
  }

  return (
    <div className="space-y-4">
      {/* Score Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`${cardCls} flex items-center gap-2 px-4 py-2`}>
            <span className="text-[11px] font-bold uppercase opacity-65">Score</span>
            <span className="text-[20px] font-black tabular-nums leading-none">{score}</span>
          </div>
          <div className={`${cardCls} flex items-center gap-1.5 px-3.5 py-2`}>
            <Trophy className="h-4 w-4 text-[#EAB308]" />
            <span className="text-[12px] font-bold tabular-nums">Best {bestScore}</span>
          </div>
          {streak >= 1 && status === 'playing' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EAB308] px-3 py-1.5 text-[11.5px] font-black text-black shadow">
              <Flame className="h-3.5 w-3.5" />
              x{streak}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled((s) => !s)}
          aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          className={`flex h-9 w-9 items-center justify-center rounded-full ${softBtnCls}`}
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
      </div>

      {/* Three.js 3D Tower Canvas */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleAction}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleAction();
        }}
        aria-label={status === 'playing' ? 'Drop burger layer' : 'Start Burger Stack 3D'}
        className="relative cursor-pointer overflow-hidden rounded-[26px] border border-white/15 shadow-2xl select-none"
        style={{
          background: isCrispy
            ? 'linear-gradient(180deg, #F59E0B 0%, #9A3412 52%, #29120A 100%)'
            : isFresh
              ? 'linear-gradient(180deg, #0EA5E9 0%, #0F766E 52%, #06281F 100%)'
              : 'linear-gradient(180deg, #C2410C 0%, #6D0D02 55%, #1E0502 100%)',
        }}
      >
        <div
          ref={canvasMountRef}
          className="h-[380px] w-full sm:h-[440px]"
          aria-label="3D Burger Stack Arena"
        />

        {/* Layer badge */}
        {status === 'playing' && (
          <div className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/50 px-3 py-1 text-[11.5px] font-bold text-white backdrop-blur-md">
            Next: {layerName}
          </div>
        )}

        {/* Perfect / Game Over banner */}
        {flashMsg && (
          <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center">
            <span className="rounded-full bg-[#FDE047] px-4 py-1 text-[13px] font-black text-black shadow-lg">
              {flashMsg}
            </span>
          </div>
        )}

        {status === 'idle' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/30 p-6 text-center text-white backdrop-blur-[1px]">
            <p className="text-[30px] font-black tracking-tight drop-shadow">Burger Stack 3D</p>
            <p className="mt-1 max-w-[280px] text-[13px] font-medium text-white/90">
              Tap or press Space to drop each patty, cheese, and bun layer right on center!
            </p>
          </div>
        )}

        {status === 'over' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45 p-6 text-center text-white backdrop-blur-[1px]">
            <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#FDE047]">
              Final Tower Score
            </p>
            <p className="text-[52px] font-black leading-none">{score}</p>
            <p className="mt-2 text-[13px] text-white/85">Best: {bestScore}</p>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={handleAction}
        className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold shadow-lg transition active:scale-[0.99] ${primaryBtnCls}`}
      >
        {status === 'playing' ? (
          'DROP LAYER (or Space)'
        ) : status === 'over' ? (
          <>
            <RotateCcw className="h-4.5 w-4.5" />
            Stack Again
          </>
        ) : (
          <>
            <Play className="h-4.5 w-4.5 fill-current" />
            Start Stacking
          </>
        )}
      </button>
    </div>
  );
}
