import type { FootballTeamId } from '@/lib/game-engine/footballJerseyTextures';

export interface BullseyeTarget {
  /** Normalized goal X in [-0.78, 0.78] */
  normX: number;
  /** Normalized goal Y in [0.28, 0.78] */
  normY: number;
  /** Hit radius in world meters */
  radius: number;
}

export interface FreeKickStageConfig {
  stageNumber: number;
  distanceMeters: number;
  ballX: number;
  ballZ: number;
  wallCount: number; // 0, 2, 3, or 4
  wallCenterX: number;
  wallZ: number;
  keeperSkill: number; // 0.35 .. 0.92
  bullseye: BullseyeTarget | null;
}

export type FreeKickOutcome = 'goal' | 'saved' | 'wall' | 'post' | 'miss';

export interface FreeKickShotResult {
  outcome: FreeKickOutcome;
  normX: number;
  normY: number;
  hitPost: boolean;
  hitCrossbar: boolean;
  hitBullseye: boolean;
}

export interface FreeKickScoreBreakdown {
  basePoints: number;
  multiplier: number;
  bullseyeBonus: number;
  totalPoints: number;
  label: string;
  extraLife: boolean;
}

export interface FreeKickState {
  playerTeamId: FootballTeamId;
  opponentTeamId: FootballTeamId;
  score: number;
  goals: number;
  streak: number;
  bestStreak: number;
  lives: number;
  maxLives: number;
  stage: FreeKickStageConfig;
  gameOver: boolean;
  lastResult: {
    outcome: FreeKickOutcome;
    label: string;
    points: number;
    extraLife: boolean;
  } | null;
}

export const GOAL_Z = -8.5;
export const GOAL_HALF_W = 2.8;
export const GOAL_H = 2.35;

export function generateStageConfig(
  goalsScored: number,
  rng: () => number = Math.random
): FreeKickStageConfig {
  const stageNumber = goalsScored + 1;
  let ballX = 0;
  let ballZ = 2.4;
  let wallCount = 0;
  let keeperSkill = 0.44;
  let bullseyeChance = 0;

  if (goalsScored <= 1) {
    // Easy opener: central or mild angle, no wall
    ballX = (rng() - 0.5) * 3.6;
    ballZ = 2.2 + rng() * 0.9;
    wallCount = 0;
    keeperSkill = 0.44;
    bullseyeChance = goalsScored === 1 ? 0.85 : 0.25;
  } else if (goalsScored <= 3) {
    // 2-man defensive wall
    const side = rng() < 0.5 ? -1 : 1;
    ballX = side * (1.8 + rng() * 3.1);
    ballZ = 3.1 + rng() * 1.1;
    wallCount = 2;
    keeperSkill = 0.6;
    bullseyeChance = 0.55;
  } else if (goalsScored <= 6) {
    // 3-man wall at mid-range arc
    const side = rng() < 0.5 ? -1 : 1;
    ballX = side * (2.6 + rng() * 4.2);
    ballZ = 4.0 + rng() * 1.4;
    wallCount = 3;
    keeperSkill = 0.74;
    bullseyeChance = 0.62;
  } else {
    // 4-man wall from wide & deep free-kick spots
    const side = rng() < 0.5 ? -1 : 1;
    ballX = side * (2.2 + rng() * 5.2);
    ballZ = 4.5 + rng() * 2.1;
    wallCount = 4;
    keeperSkill = Math.min(0.92, 0.8 + (goalsScored - 7) * 0.015);
    bullseyeChance = 0.68;
  }

  // Distance in realistic meters (goal line at GOAL_Z = -8.5)
  const distUnits = Math.hypot(ballX, ballZ - GOAL_Z);
  const distanceMeters = Math.round(Math.max(16, Math.min(28, distUnits * 1.55)));

  // Position the 3D defensive wall along the line between ball and goal center (~58% closer to goal)
  const tWall = 0.42;
  const nearPostX = ballX >= 0 ? 1.15 : -1.15;
  const targetRefX = ballX === 0 ? 0 : nearPostX * 0.65;
  const wallCenterX = ballX + (targetRefX - ballX) * tWall;
  const wallZ = ballZ + (GOAL_Z - ballZ) * tWall;

  let bullseye: BullseyeTarget | null = null;
  if (rng() < bullseyeChance) {
    const cornerSide = ballX >= 0 ? -1 : 1;
    bullseye = {
      normX: cornerSide * (0.58 + rng() * 0.16),
      normY: rng() < 0.6 ? 0.64 + rng() * 0.12 : 0.34 + rng() * 0.14,
      radius: 0.46,
    };
  }

  return {
    stageNumber,
    distanceMeters,
    ballX,
    ballZ,
    wallCount,
    wallCenterX,
    wallZ,
    keeperSkill,
    bullseye,
  };
}

/**
 * Official Free Kick Classic (Famobi) zone scoring:
 * - Regular goal: 15 pts
 * - Crossbar / under the bar: 40 pts
 * - Goal post / tight corner: 70 pts
 * - Top Corner: 90 pts
 * Plus streak multiplier & Bullseye bonus (+100 pts + extra ball life!)
 */
export function scoreGoalPlacement(opts: {
  normX: number;
  normY: number;
  hitPost: boolean;
  hitCrossbar: boolean;
  hitBullseye: boolean;
  streak: number;
}): FreeKickScoreBreakdown {
  const ax = Math.abs(opts.normX);
  const ny = opts.normY;

  let basePoints = 15;
  let label = 'GOAL!';

  if (ax >= 0.62 && ny >= 0.64) {
    basePoints = 90;
    label = 'TOP CORNER!';
  } else if (opts.hitPost || ax >= 0.76) {
    basePoints = 70;
    label = opts.hitPost ? 'POST & IN!' : 'CORNER SNIPE!';
  } else if (opts.hitCrossbar || ny >= 0.76) {
    basePoints = 40;
    label = opts.hitCrossbar ? 'BAR DOWN!' : 'UNDER THE BAR!';
  }

  const multiplier = 1 + Math.min(3, Math.floor(opts.streak / 2));
  const bullseyeBonus = opts.hitBullseye ? 100 : 0;
  const totalPoints = basePoints * multiplier + bullseyeBonus;

  if (opts.hitBullseye) {
    label = 'BULLSEYE!';
  }

  return {
    basePoints,
    multiplier,
    bullseyeBonus,
    totalPoints,
    label,
    extraLife: opts.hitBullseye,
  };
}

export function createFreeKickState(
  playerTeamId: FootballTeamId,
  opponentTeamId: FootballTeamId,
  rng: () => number = Math.random
): FreeKickState {
  return {
    playerTeamId,
    opponentTeamId,
    score: 0,
    goals: 0,
    streak: 0,
    bestStreak: 0,
    lives: 3,
    maxLives: 3,
    stage: generateStageConfig(0, rng),
    gameOver: false,
    lastResult: null,
  };
}

export function applyFreeKickOutcome(
  state: FreeKickState,
  result: FreeKickShotResult,
  rng: () => number = Math.random
): FreeKickState {
  if (state.gameOver) return state;

  if (result.outcome === 'goal') {
    const nextStreak = state.streak + 1;
    const breakdown = scoreGoalPlacement({
      normX: result.normX,
      normY: result.normY,
      hitPost: result.hitPost,
      hitCrossbar: result.hitCrossbar,
      hitBullseye: result.hitBullseye,
      streak: state.streak,
    });
    const nextGoals = state.goals + 1;
    const nextLives = breakdown.extraLife
      ? Math.min(state.maxLives, state.lives + 1)
      : state.lives;

    return {
      ...state,
      score: state.score + breakdown.totalPoints,
      goals: nextGoals,
      streak: nextStreak,
      bestStreak: Math.max(state.bestStreak, nextStreak),
      lives: nextLives,
      stage: generateStageConfig(nextGoals, rng),
      gameOver: false,
      lastResult: {
        outcome: 'goal',
        label: breakdown.label,
        points: breakdown.totalPoints,
        extraLife: breakdown.extraLife && nextLives > state.lives,
      },
    };
  }

  const nextLives = Math.max(0, state.lives - 1);
  const label =
    result.outcome === 'saved'
      ? 'SAVED!'
      : result.outcome === 'wall'
        ? 'WALL BLOCK!'
        : result.outcome === 'post'
          ? 'OFF THE POST!'
          : 'WIDE!';

  return {
    ...state,
    streak: 0,
    lives: nextLives,
    gameOver: nextLives <= 0,
    stage: nextLives > 0 ? generateStageConfig(state.goals, rng) : state.stage,
    lastResult: {
      outcome: result.outcome,
      label,
      points: 0,
      extraLife: false,
    },
  };
}
