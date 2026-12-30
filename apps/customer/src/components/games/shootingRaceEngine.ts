import type { FootballTeamId } from '@/lib/game-engine/footballJerseyTextures';
import type { ShootoutDifficulty } from './penaltyEngine';

export type RaceTargetKind = 'blue' | 'red' | 'gold_moving';

export interface RaceTarget {
  id: string;
  kind: RaceTargetKind;
  points: number;
  normX: number; // [-0.78 .. 0.78]
  normY: number; // [0.24 .. 0.78]
  radius: number;
  moving?: boolean;
  moveSpeed?: number;
  movePhase?: number;
}

export interface ShootingRaceState {
  playerTeamId: FootballTeamId;
  opponentTeamId: FootballTeamId;
  difficulty: ShootoutDifficulty;
  timeLeft: number; // starts at 45s
  playerScore: number;
  aiScore: number;
  hits: number;
  streak: number;
  bestStreak: number;
  onFire: boolean; // activated at streak >= 3 -> 2x target points!
  targets: RaceTarget[];
  finished: boolean;
  winner: 'player' | 'opponent' | 'draw' | null;
  lastCallout: { label: string; points: number; onFire: boolean } | null;
}

export const RACE_DURATION_SEC = 45;

const KIND_POINTS: Record<RaceTargetKind, number> = {
  blue: 10,
  red: 25,
  gold_moving: 50,
};

let seqCounter = 0;

export function spawnRaceTarget(
  kind: RaceTargetKind,
  existing: readonly RaceTarget[],
  rng: () => number = Math.random
): RaceTarget {
  let normX = 0;
  let normY = 0.5;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    normX = kind === 'gold_moving' ? (rng() - 0.5) * 0.6 : (rng() - 0.5) * 1.44;
    normY = kind === 'gold_moving' ? 0.55 + (rng() - 0.5) * 0.28 : 0.28 + rng() * 0.46;
    const tooClose = existing.some(
      (t) => Math.hypot(t.normX - normX, t.normY - normY) < 0.42
    );
    if (!tooClose) break;
  }

  seqCounter += 1;
  return {
    id: `rt-${seqCounter}`,
    kind,
    points: KIND_POINTS[kind],
    normX,
    normY,
    radius: kind === 'gold_moving' ? 0.44 : kind === 'red' ? 0.48 : 0.54,
    moving: kind === 'gold_moving',
    moveSpeed: kind === 'gold_moving' ? 1.4 + rng() * 0.5 : 0,
    movePhase: rng() * Math.PI * 2,
  };
}

export function createShootingRaceState(
  playerTeamId: FootballTeamId,
  opponentTeamId: FootballTeamId,
  difficulty: ShootoutDifficulty,
  rng: () => number = Math.random
): ShootingRaceState {
  const t1 = spawnRaceTarget('blue', [], rng);
  const t2 = spawnRaceTarget('red', [t1], rng);
  const t3 = spawnRaceTarget('gold_moving', [t1, t2], rng);

  return {
    playerTeamId,
    opponentTeamId,
    difficulty,
    timeLeft: RACE_DURATION_SEC,
    playerScore: 0,
    aiScore: 0,
    hits: 0,
    streak: 0,
    bestStreak: 0,
    onFire: false,
    targets: [t1, t2, t3],
    finished: false,
    winner: null,
    lastCallout: null,
  };
}

export function resolveRaceShot(
  state: ShootingRaceState,
  hitTargetId: string | null,
  scoredGoal: boolean,
  rng: () => number = Math.random
): ShootingRaceState {
  if (state.finished) return state;

  if (hitTargetId) {
    const target = state.targets.find((t) => t.id === hitTargetId);
    if (target) {
      const nextStreak = state.streak + 1;
      const nextOnFire = nextStreak >= 3;
      const mult = state.onFire ? 2 : 1;
      const pts = target.points * mult;

      const others = state.targets.filter((t) => t.id !== hitTargetId);
      const replacement = spawnRaceTarget(target.kind, others, rng);

      return {
        ...state,
        playerScore: state.playerScore + pts,
        hits: state.hits + 1,
        streak: nextStreak,
        bestStreak: Math.max(state.bestStreak, nextStreak),
        onFire: nextOnFire,
        targets: [...others, replacement],
        lastCallout: {
          label:
            target.kind === 'gold_moving'
              ? nextOnFire
                ? 'GOLD ON FIRE!'
                : 'GOLD TARGET!'
              : target.kind === 'red'
                ? 'BULLSEYE!'
                : 'TARGET HIT!',
          points: pts,
          onFire: nextOnFire,
        },
      };
    }
  }

  if (scoredGoal) {
    return {
      ...state,
      playerScore: state.playerScore + 5,
      streak: 0,
      onFire: false,
      lastCallout: { label: 'GOAL!', points: 5, onFire: false },
    };
  }

  return {
    ...state,
    streak: 0,
    onFire: false,
    lastCallout: { label: 'MISS', points: 0, onFire: false },
  };
}

export function tickShootingRace(
  state: ShootingRaceState,
  dt: number,
  rng: () => number = Math.random
): ShootingRaceState {
  if (state.finished) return state;

  const nextTime = Math.max(0, state.timeLeft - dt);
  // AI rival paces realistically over 45s based on difficulty
  const hitProbPerSec =
    state.difficulty === 'easy' ? 0.14 : state.difficulty === 'pro' ? 0.24 : 0.34;
  let nextAiScore = state.aiScore;
  if (rng() < hitProbPerSec * dt) {
    const r = rng();
    nextAiScore += r < 0.2 ? 50 : r < 0.58 ? 25 : 10;
  }

  const finished = nextTime <= 0;
  let winner: ShootingRaceState['winner'] = null;
  if (finished) {
    winner =
      state.playerScore > nextAiScore
        ? 'player'
        : state.playerScore < nextAiScore
          ? 'opponent'
          : 'draw';
  }

  return {
    ...state,
    timeLeft: nextTime,
    aiScore: nextAiScore,
    finished,
    winner,
  };
}
