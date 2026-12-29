'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  Crosshair,
  Settings2,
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
  ALL_DIVE_ZONES,
  DIVE_ZONE_COORDS,
  chooseAiKeeperZone,
  chooseAiShot,
  countGoals,
  createShootout,
  evaluateShot,
  nearestDiveZone,
  recordKick,
  type DiveZone,
  type KickRecord,
  type ShootoutDifficulty,
  type ShootoutState,
} from './penaltyEngine';
import {
  PenaltyShootout3DScene,
  type PenaltyCameraMode,
} from './PenaltyShootout3DScene';
import { Jersey3DPreview } from './Jersey3DPreview';

function KickDots({ kicks, total }: { kicks: KickRecord[]; total: number }) {
  const slots = Math.max(total, kicks.length);
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: slots }).map((_, idx) => {
        const k = kicks[idx];
        const cls = !k
          ? 'bg-white/20 ring-1 ring-white/30'
          : k.outcome === 'goal'
            ? 'bg-[#22C55E] ring-1 ring-[#86EFAC]'
            : 'bg-[#EF4444] ring-1 ring-[#FCA5A5]';
        return <span key={idx} className={`h-2.5 w-2.5 rounded-full ${cls}`} />;
      })}
    </div>
  );
}

function JerseyCard({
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
      <div className="flex h-[74px] w-[68px] items-center justify-center">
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

export function PenaltyShootout3DGame({ theme }: { theme: CustomerThemeKey }) {
  const [playerTeamId, setPlayerTeamId] = useState<FootballTeamId>('argentina');
  const [opponentTeamId, setOpponentTeamId] = useState<FootballTeamId>('brazil');
  const [difficulty, setDifficulty] = useState<ShootoutDifficulty>('pro');
  const [pickingSide, setPickingSide] = useState<'player' | 'opponent'>('player');

  const [match, setMatch] = useState<ShootoutState | null>(null);
  const [busy, setBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraMode, setCameraMode] = useState<PenaltyCameraMode>('broadcast');
  const [aim, setAim] = useState({ x: 0.72, y: 0.74 });
  const [curve, setCurve] = useState<-1 | 0 | 1>(0);
  const [power, setPower] = useState(0.5);
  const powerDirRef = useRef(1);
  const powerRef = useRef(0.5);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PenaltyShootout3DScene | null>(null);
  const soundRef = useRef(true);
  soundRef.current = soundEnabled;

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const primaryBtnCls = isCrispy
    ? 'cf-flame-btn text-white'
    : isFresh
      ? 'fm-green-grad text-white'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  // Oscillating shooting power meter
  useEffect(() => {
    if (!match || match.winner || match.turn !== 'player_shoot' || busy) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = powerRef.current + powerDirRef.current * dt * 1.15;
      if (next >= 1) {
        next = 1;
        powerDirRef.current = -1;
      } else if (next <= 0.28) {
        next = 0.28;
        powerDirRef.current = 1;
      }
      powerRef.current = next;
      setPower(next);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [match, busy]);

  // Mount Three.js 3D Stadium Scene
  useEffect(() => {
    if (!match || !canvasMountRef.current) return;
    const scene = new PenaltyShootout3DScene(canvasMountRef.current, {
      playerTeamId: match.playerTeamId,
      opponentTeamId: match.opponentTeamId,
      onAimChange: (x, y) => setAim({ x, y }),
    });
    sceneRef.current = scene;
    scene.setAim(aim.x, aim.y);
    scene.setCameraMode(cameraMode);
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [Boolean(match)]);

  // Update camera preset smoothly
  useEffect(() => {
    sceneRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  // Sync kits & aim reticle visibility with current turn
  useEffect(() => {
    if (!match || !sceneRef.current) return;
    const isShooting = match.turn === 'player_shoot';
    sceneRef.current.applyKits(match.playerTeamId, match.opponentTeamId, isShooting);
    sceneRef.current.setShowAim(isShooting && !match.winner && !busy);
    if (!busy && !match.winner) {
      sceneRef.current.resetPositions();
    }
  }, [match?.turn, match?.playerTeamId, match?.opponentTeamId, match?.winner]);

  function startMatch() {
    setBusy(false);
    setMatch(createShootout(playerTeamId, opponentTeamId, difficulty));
    playGameSfx('whistle', soundRef.current);
  }

  function handleShoot() {
    if (!match || match.winner || match.turn !== 'player_shoot' || busy || !sceneRef.current) return;
    setBusy(true);
    const chosenPower = powerRef.current;
    const keeperZone = chooseAiKeeperZone(match.difficulty, aim.x, aim.y);
    const evaluated = evaluateShot({
      aimX: aim.x,
      aimY: aim.y,
      power: chosenPower,
      curve,
      keeperZone,
    });

    sceneRef.current.playKickAnimation(
      evaluated,
      () => playGameSfx('kick', soundRef.current),
      () => {
        if (evaluated.outcome === 'goal') {
          playGameSfx('netGoal', soundRef.current);
          playGameSfx('crowdCheer', soundRef.current);
        } else if (evaluated.outcome === 'post') {
          playGameSfx('postClang', soundRef.current);
        } else if (evaluated.outcome === 'saved') {
          playGameSfx('saveThud', soundRef.current);
        } else {
          playGameSfx('gameOver', soundRef.current);
        }

        const pKit = getTeamKit(match.playerTeamId);
        const oKit = getTeamKit(match.opponentTeamId);
        const msg =
          evaluated.outcome === 'goal'
            ? evaluated.topBins
              ? `🚀 TOP BINS! ${pKit.starName} scores for ${pKit.code}!`
              : `⚽ GOAL! ${pKit.starName} buries it!`
            : evaluated.outcome === 'saved'
              ? `🧤 SAVED by ${oKit.code} keeper!`
              : evaluated.outcome === 'post'
                ? `💥 Off the woodwork!`
                : `😬 Over the crossbar!`;

        setMatch((prev) =>
          prev
            ? recordKick(
                prev,
                {
                  outcome: evaluated.outcome,
                  zone: nearestDiveZone(aim.x, aim.y),
                  topBins: evaluated.topBins,
                },
                msg
              )
            : prev
        );
        setBusy(false);
        sceneRef.current?.resetPositions();
      }
    );
  }

  function handleKeeperDive(zone: DiveZone) {
    if (!match || match.winner || match.turn !== 'player_keep' || busy || !sceneRef.current) return;
    setBusy(true);
    const aiShot = chooseAiShot(match.difficulty);
    const evaluated = evaluateShot({
      aimX: aiShot.aimX,
      aimY: aiShot.aimY,
      power: aiShot.power,
      curve: aiShot.curve,
      keeperZone: zone,
    });

    sceneRef.current.playKickAnimation(
      evaluated,
      () => playGameSfx('kick', soundRef.current),
      () => {
        if (evaluated.outcome === 'saved') {
          playGameSfx('saveThud', soundRef.current);
          playGameSfx('crowdCheer', soundRef.current);
        } else if (evaluated.outcome === 'post') {
          playGameSfx('postClang', soundRef.current);
        } else if (evaluated.outcome === 'goal') {
          playGameSfx('netGoal', soundRef.current);
        }

        const pKit = getTeamKit(match.playerTeamId);
        const oKit = getTeamKit(match.opponentTeamId);
        const msg =
          evaluated.outcome === 'saved'
            ? `🧤 MASSIVE SAVE by ${pKit.code}!`
            : evaluated.outcome === 'post'
              ? `🍀 ${oKit.code} rattles the post!`
              : evaluated.outcome === 'over'
                ? `🙌 ${oKit.code} blazes it over!`
                : `⚽ ${oKit.starName} scores for ${oKit.code}`;

        setMatch((prev) =>
          prev
            ? recordKick(
                prev,
                { outcome: evaluated.outcome, zone: aiShot.zone, topBins: evaluated.topBins },
                msg
              )
            : prev
        );
        setBusy(false);
        sceneRef.current?.resetPositions();
      }
    );
  }

  // Spacebar shoot shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && match && !match.winner && match.turn === 'player_shoot' && !busy) {
        e.preventDefault();
        handleShoot();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pKit = getTeamKit(playerTeamId);
  const oKit = getTeamKit(opponentTeamId);

  const zoneButtons = useMemo(
    () =>
      ALL_DIVE_ZONES.map((z) => ({
        zone: z,
        ...DIVE_ZONE_COORDS[z],
        arrow:
          z === 'top_left'
            ? '↖'
            : z === 'center_high'
              ? '↑'
              : z === 'top_right'
                ? '↗'
                : z === 'bottom_left'
                  ? '↙'
                  : z === 'center_low'
                    ? '↓'
                    : '↘',
      })),
    []
  );

  // TEAM & JERSEY SELECTION SCREEN
  if (!match) {
    return (
      <div className="mx-auto max-w-[760px] space-y-5 rounded-[28px] border border-white/15 bg-gradient-to-b from-[#0C1D3B] to-[#071226] p-5 text-white shadow-2xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8]/20 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#7DD3FC]">
              Real 2025–2026 Kits · Three.js 3D
            </span>
            <h1 className="mt-1.5 text-[24px] font-black tracking-[-0.02em] sm:text-[28px]">
              Football Penalty Shootout 3D
            </h1>
            <p className="text-[13px] text-white/75">
              Authentic 2025/26 national &amp; club jerseys researched directly from Football Kit Archive.
            </p>
          </div>
        </div>

        {/* Live 3D Rotating Jersey Turntable */}
        <Jersey3DPreview
          teamId={pickingSide === 'player' ? playerTeamId : opponentTeamId}
        />

        {/* Selected Matchup Banner */}
        <div className="grid grid-cols-3 items-center gap-2 rounded-[20px] border border-white/12 bg-black/30 p-3 text-center">
          <button
            type="button"
            onClick={() => setPickingSide('player')}
            className={`rounded-[14px] p-2 transition ${
              pickingSide === 'player' ? 'bg-white/15 ring-2 ring-[#FDE047]' : 'hover:bg-white/5'
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#FDE047]">
              Your Team
            </p>
            <p className="mt-0.5 text-[15px] font-black">
              {pKit.flag} {pKit.name}
            </p>
            <p className="text-[10.5px] text-white/65">{pKit.kitYear}</p>
          </button>

          <span className="text-[20px] font-black italic text-white/45">VS</span>

          <button
            type="button"
            onClick={() => setPickingSide('opponent')}
            className={`rounded-[14px] p-2 transition ${
              pickingSide === 'opponent' ? 'bg-white/15 ring-2 ring-[#38BDF8]' : 'hover:bg-white/5'
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#38BDF8]">
              Opponent
            </p>
            <p className="mt-0.5 text-[15px] font-black">
              {oKit.flag} {oKit.name}
            </p>
            <p className="text-[10.5px] text-white/65">{oKit.kitYear}</p>
          </button>
        </div>

        {/* Real Jersey Picker Grid */}
        <div>
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-white/70">
            Select {pickingSide === 'player' ? 'Your' : 'Opponent'} 2025–2026 Jersey Kit
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {FOOTBALL_TEAMS.map((t) => {
              const selected =
                pickingSide === 'player' ? playerTeamId === t.id : opponentTeamId === t.id;
              return (
                <JerseyCard
                  key={t.id}
                  teamId={t.id}
                  selected={selected}
                  onClick={() => {
                    if (pickingSide === 'player') {
                      setPlayerTeamId(t.id);
                      if (opponentTeamId === t.id) {
                        const next = FOOTBALL_TEAMS.find((x) => x.id !== t.id);
                        if (next) setOpponentTeamId(next.id);
                      }
                    } else {
                      setOpponentTeamId(t.id);
                      if (playerTeamId === t.id) {
                        const next = FOOTBALL_TEAMS.find((x) => x.id !== t.id);
                        if (next) setPlayerTeamId(next.id);
                      }
                    }
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Difficulty */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'easy', label: 'Easy' },
                { id: 'pro', label: 'Pro' },
                { id: 'world_class', label: 'World Class' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDifficulty(d.id)}
                className={`rounded-full px-4 py-2 text-[12px] font-extrabold transition ${
                  difficulty === d.id
                    ? 'bg-[#FDE047] text-black'
                    : 'border border-white/20 bg-white/10 text-white'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={startMatch}
            className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full px-8 text-[14.5px] font-extrabold shadow-xl transition active:scale-[0.98] ${primaryBtnCls}`}
          >
            <Play className="h-4.5 w-4.5 fill-current" />
            Kick Off Shootout
          </button>
        </div>
      </div>
    );
  }

  const pScore = countGoals(match.playerKicks);
  const oScore = countGoals(match.opponentKicks);
  const pMatchKit = getTeamKit(match.playerTeamId);
  const oMatchKit = getTeamKit(match.opponentTeamId);
  const isShooting = match.turn === 'player_shoot';

  return (
    <div className="space-y-3.5">
      {/* Broadcast Scoreboard Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-white/15 bg-[#071226] px-3.5 py-2.5 text-white shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-start gap-1">
            <span className="text-[12px] font-black tracking-wide">
              {pMatchKit.flag} {pMatchKit.code}
            </span>
            <KickDots kicks={match.playerKicks} total={5} />
          </div>

          <div className="rounded-xl bg-white/12 px-3 py-1 text-[18px] font-black tabular-nums leading-none">
            {pScore} – {oScore}
          </div>

          <div className="flex flex-col items-end gap-1">
            <span className="text-[12px] font-black tracking-wide">
              {oMatchKit.code} {oMatchKit.flag}
            </span>
            <KickDots kicks={match.opponentKicks} total={5} />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {match.suddenDeath && (
            <span className="rounded-full bg-[#EF4444] px-2.5 py-1 text-[10px] font-black uppercase">
              Sudden Death
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              const order: PenaltyCameraMode[] = ['broadcast', 'striker_low', 'keeper_pov'];
              setCameraMode(order[(order.indexOf(cameraMode) + 1) % order.length]);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold"
          >
            <Camera className="h-3.5 w-3.5" />
            {cameraMode === 'broadcast' ? 'TV' : cameraMode === 'striker_low' ? 'Low' : 'GK'}
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMatch(null)}
            aria-label="Switch teams"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Three.js 3D Night Stadium Canvas */}
      <div className="relative overflow-hidden rounded-[26px] border border-white/15 bg-[#071226] shadow-2xl">
        <div
          ref={canvasMountRef}
          className="h-[340px] w-full sm:h-[430px] lg:h-[470px]"
          aria-label="3D Football Penalty Shootout Stadium"
        />

        {/* Role & Status Ticker */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-white backdrop-blur-md ${
              isShooting ? 'bg-[#EA580C]/85' : 'bg-[#0284C7]/85'
            }`}
          >
            {isShooting ? (
              <>
                <Crosshair className="h-3.5 w-3.5" />
                {pMatchKit.starName} Shooting
              </>
            ) : (
              <>
                <Shield className="h-3.5 w-3.5" />
                You Keep Goal
              </>
            )}
          </span>
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
          <div className="max-w-[94%] rounded-full border border-white/20 bg-black/65 px-4 py-1.5 text-center text-[12.5px] font-extrabold text-white backdrop-blur-md">
            {match.lastMessage}
          </div>
        </div>

        {/* Match Over Celebration Overlay */}
        {match.winner && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071226]/75 p-6 text-center text-white backdrop-blur-sm">
            <Trophy className="h-12 w-12 text-[#FDE047]" />
            <p className="mt-2 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#FDE047]">
              Full Time · Penalties
            </p>
            <h2 className="mt-1 text-[30px] font-black">
              {match.winner === 'player'
                ? `${pMatchKit.flag} ${pMatchKit.name} Win!`
                : `${oMatchKit.flag} ${oMatchKit.name} Win`}
            </h2>
            <p className="mt-1 text-[18px] font-black tabular-nums">
              {pMatchKit.code} {pScore} – {oScore} {oMatchKit.code}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={startMatch}
                className={`inline-flex min-h-[46px] items-center gap-2 rounded-full px-6 text-[14px] font-extrabold ${primaryBtnCls}`}
              >
                <RotateCcw className="h-4 w-4" />
                Rematch
              </button>
              <button
                type="button"
                onClick={() => setMatch(null)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-[14px] font-bold"
              >
                Switch Jerseys
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Turn-Specific Controls Dock */}
      {!match.winner && isShooting && (
        <div className="space-y-3 rounded-[22px] border border-white/15 bg-[#0B1B36] p-4 text-white shadow-xl">
          {/* Quick 6-zone aim buttons (works alongside tapping directly on the 3D goal) */}
          <div className="grid grid-cols-3 gap-1.5">
            {zoneButtons.map((zb) => {
              const active = nearestDiveZone(aim.x, aim.y) === zb.zone;
              return (
                <button
                  key={zb.zone}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setAim({ x: zb.x, y: zb.y });
                    sceneRef.current?.setAim(zb.x, zb.y);
                  }}
                  className={`rounded-xl py-2 text-[11.5px] font-extrabold transition ${
                    active
                      ? 'bg-[#FDE047] text-black shadow'
                      : 'border border-white/15 bg-white/8 text-white/85 hover:bg-white/15'
                  }`}
                >
                  {zb.arrow} {zb.label}
                </button>
              );
            })}
          </div>

          {/* Power Meter & Curve */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-white/80">
              <span>Shot Power</span>
              <span>
                {power > 0.92 ? '⚠️ Too High!' : power >= 0.72 ? '🔥 Top-Bins Sweet Spot' : 'Balanced'}
              </span>
            </div>
            <div className="relative h-4 overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${Math.round(power * 100)}%`,
                  background:
                    power > 0.92
                      ? 'linear-gradient(90deg,#22C55E 0%,#EAB308 72%,#EF4444 100%)'
                      : 'linear-gradient(90deg,#38BDF8 0%,#22C55E 65%,#FDE047 100%)',
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="grid flex-1 grid-cols-3 gap-1.5">
              {(
                [
                  { v: -1 as const, label: '↰ Left' },
                  { v: 0 as const, label: '↑ Straight' },
                  { v: 1 as const, label: '↱ Right' },
                ]
              ).map((c) => (
                <button
                  key={c.v}
                  type="button"
                  disabled={busy}
                  onClick={() => setCurve(c.v)}
                  className={`rounded-full py-2 text-[11.5px] font-bold transition ${
                    curve === c.v
                      ? 'bg-[#38BDF8] text-black'
                      : 'border border-white/15 bg-white/8 text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleShoot}
              className={`min-h-[48px] min-w-[140px] flex-1 rounded-full px-6 text-[15px] font-black shadow-lg transition active:scale-[0.98] disabled:opacity-50 ${primaryBtnCls}`}
            >
              {busy ? 'SHOOTING…' : 'SHOOT! (Space)'}
            </button>
          </div>
        </div>
      )}

      {!match.winner && !isShooting && (
        <div className="space-y-2.5 rounded-[22px] border border-white/15 bg-[#0B1B36] p-4 text-white shadow-xl">
          <p className="text-center text-[12.5px] font-extrabold text-[#7DD3FC]">
            🧤 Pick where your goalkeeper should dive to stop {oMatchKit.starName}!
          </p>
          <div className="grid grid-cols-3 gap-2">
            {zoneButtons.map((zb) => (
              <button
                key={zb.zone}
                type="button"
                disabled={busy}
                onClick={() => handleKeeperDive(zb.zone)}
                className="flex min-h-[48px] flex-col items-center justify-center rounded-[14px] border border-white/20 bg-[#0284C7]/25 px-2 py-2 text-[11.5px] font-extrabold text-white transition hover:bg-[#0284C7]/55 active:scale-95 disabled:opacity-45"
              >
                <span className="text-[16px] leading-none">{zb.arrow}</span>
                <span className="mt-1">{zb.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
