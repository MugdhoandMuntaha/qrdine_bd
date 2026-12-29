import type { FootballTeamId } from '@/lib/game-engine/footballJerseyTextures';

export type DiveZone =
  | 'top_left'
  | 'bottom_left'
  | 'center_high'
  | 'center_low'
  | 'top_right'
  | 'bottom_right';

export type ShotOutcome = 'goal' | 'saved' | 'post' | 'over';
export type ShootoutDifficulty = 'easy' | 'pro' | 'world_class';
export type ShootoutTurn = 'player_shoot' | 'player_keep';

export interface KickRecord {
  outcome: ShotOutcome;
  zone: DiveZone;
  topBins?: boolean;
}

export interface ShootoutState {
  playerTeamId: FootballTeamId;
  opponentTeamId: FootballTeamId;
  difficulty: ShootoutDifficulty;
  turn: ShootoutTurn;
  playerKicks: KickRecord[];
  opponentKicks: KickRecord[];
  suddenDeath: boolean;
  winner: 'player' | 'opponent' | null;
  lastOutcome: ShotOutcome | null;
  lastMessage: string;
}

export const DIVE_ZONE_COORDS: Record<DiveZone, { x: number; y: number; label: string }> = {
  top_left: { x: -0.78, y: 0.78, label: 'Top Left' },
  bottom_left: { x: -0.76, y: 0.24, label: 'Low Left' },
  center_high: { x: 0, y: 0.74, label: 'Center High' },
  center_low: { x: 0, y: 0.24, label: 'Center Low' },
  top_right: { x: 0.78, y: 0.78, label: 'Top Right' },
  bottom_right: { x: 0.76, y: 0.24, label: 'Low Right' },
};

export const ALL_DIVE_ZONES: readonly DiveZone[] = [
  'top_left',
  'center_high',
  'top_right',
  'bottom_left',
  'center_low',
  'bottom_right',
];

export function nearestDiveZone(aimX: number, aimY: number): DiveZone {
  let best: DiveZone = 'center_low';
  let bestDist = Infinity;
  for (const z of ALL_DIVE_ZONES) {
    const pt = DIVE_ZONE_COORDS[z];
    const d = Math.hypot(aimX - pt.x, aimY - pt.y);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

export function createShootout(
  playerTeamId: FootballTeamId,
  opponentTeamId: FootballTeamId,
  difficulty: ShootoutDifficulty
): ShootoutState {
  return {
    playerTeamId,
    opponentTeamId,
    difficulty,
    turn: 'player_shoot',
    playerKicks: [],
    opponentKicks: [],
    suddenDeath: false,
    winner: null,
    lastOutcome: null,
    lastMessage: 'Aim your shot & time the power bar!',
  };
}

export function countGoals(kicks: readonly KickRecord[]): number {
  return kicks.filter((k) => k.outcome === 'goal').length;
}

export interface EvaluatedShot {
  outcome: ShotOutcome;
  targetX: number;
  targetY: number;
  curveX: number;
  keeperDiveZone: DiveZone;
  topBins: boolean;
}

/**
 * Evaluates a penalty shot in normalized goal coordinates:
 * - X in [-1, 1] is inside the posts
 * - Y in [0, 1] is between turf and crossbar
 */
export function evaluateShot(opts: {
  aimX: number;
  aimY: number;
  power: number; // 0.25 .. 1.0
  curve: -1 | 0 | 1;
  keeperZone: DiveZone;
  rng?: () => number;
}): EvaluatedShot {
  const rng = opts.rng ?? Math.random;
  const power = Math.max(0.25, Math.min(1, opts.power));

  // Over-powered kicks spray slightly higher
  const sprayLift = power > 0.92 ? (power - 0.9) * 2.1 + rng() * 0.12 : 0;
  const targetX = opts.aimX + opts.curve * 0.08 * power;
  const targetY = Math.max(0.05, opts.aimY + sprayLift);
  const curveX = opts.curve * (0.45 + power * 0.35);
  const topBins = Math.abs(targetX) >= 0.58 && Math.abs(targetX) <= 0.95 && targetY >= 0.66 && targetY <= 0.94;

  // Over the crossbar or wide of post
  if (targetY > 1.06 || Math.abs(targetX) > 1.08) {
    return { outcome: 'over', targetX, targetY, curveX, keeperDiveZone: opts.keeperZone, topBins: false };
  }

  // Hit the goalpost or crossbar!
  const hitPost = Math.abs(targetX) >= 0.95 && Math.abs(targetX) <= 1.08;
  const hitBar = targetY >= 0.95 && targetY <= 1.06;
  if (hitPost || hitBar) {
    return { outcome: 'post', targetX, targetY, curveX, keeperDiveZone: opts.keeperZone, topBins: false };
  }

  // Check keeper dive reach
  const keeperPt = DIVE_ZONE_COORDS[opts.keeperZone];
  const dist = Math.hypot((targetX - keeperPt.x) * 0.95, (targetY - keeperPt.y) * 1.1);
  // Rocket top-corner shots shrink effective keeper reach slightly
  const powerBonus = power >= 0.72 && power <= 0.9 ? 0.07 : 0;
  const reach = 0.44 - powerBonus;

  if (dist <= reach) {
    return { outcome: 'saved', targetX, targetY, curveX, keeperDiveZone: opts.keeperZone, topBins: false };
  }

  return { outcome: 'goal', targetX, targetY, curveX, keeperDiveZone: opts.keeperZone, topBins };
}

export function chooseAiKeeperZone(
  difficulty: ShootoutDifficulty,
  aimX: number,
  aimY: number,
  rng: () => number = Math.random
): DiveZone {
  const trueZone = nearestDiveZone(aimX, aimY);
  const smartChance = difficulty === 'easy' ? 0.16 : difficulty === 'pro' ? 0.34 : 0.52;
  if (rng() < smartChance) return trueZone;
  return ALL_DIVE_ZONES[Math.floor(rng() * ALL_DIVE_ZONES.length)] ?? 'center_low';
}

export function chooseAiShot(
  difficulty: ShootoutDifficulty,
  rng: () => number = Math.random
): { aimX: number; aimY: number; power: number; curve: -1 | 0 | 1; zone: DiveZone } {
  const zone = ALL_DIVE_ZONES[Math.floor(rng() * ALL_DIVE_ZONES.length)] ?? 'bottom_right';
  const pt = DIVE_ZONE_COORDS[zone];
  const powerBase = difficulty === 'easy' ? 0.56 : difficulty === 'pro' ? 0.72 : 0.82;
  const power = Math.min(0.98, powerBase + (rng() - 0.35) * 0.18);
  const curve: -1 | 0 | 1 = rng() < 0.33 ? -1 : rng() < 0.66 ? 1 : 0;
  return {
    aimX: pt.x + (rng() - 0.5) * 0.14,
    aimY: pt.y + (rng() - 0.5) * 0.1,
    power,
    curve,
    zone,
  };
}

/**
 * Advances FIFA best-of-5 + Sudden Death penalty shootout rules, including early mathematical clinches.
 */
export function recordKick(
  state: ShootoutState,
  record: KickRecord,
  message: string
): ShootoutState {
  if (state.winner) return state;

  const isPlayerKick = state.turn === 'player_shoot';
  const playerKicks = isPlayerKick ? [...state.playerKicks, record] : state.playerKicks;
  const opponentKicks = !isPlayerKick ? [...state.opponentKicks, record] : state.opponentKicks;

  const pGoals = countGoals(playerKicks);
  const oGoals = countGoals(opponentKicks);
  const pTaken = playerKicks.length;
  const oTaken = opponentKicks.length;

  let winner: ShootoutState['winner'] = null;
  let suddenDeath = state.suddenDeath;

  if (pTaken <= 5 && oTaken <= 5 && !suddenDeath) {
    const pLeft = 5 - pTaken;
    const oLeft = 5 - oTaken;
    if (pGoals > oGoals + oLeft) {
      winner = 'player';
    } else if (oGoals > pGoals + pLeft) {
      winner = 'opponent';
    } else if (pTaken === 5 && oTaken === 5 && pGoals === oGoals) {
      suddenDeath = true;
    }
  } else if (pTaken === oTaken && pGoals !== oGoals) {
    winner = pGoals > oGoals ? 'player' : 'opponent';
  }

  return {
    ...state,
    playerKicks,
    opponentKicks,
    suddenDeath,
    winner,
    turn: isPlayerKick ? 'player_keep' : 'player_shoot',
    lastOutcome: record.outcome,
    lastMessage: message,
  };
}
