import { describe, it, expect } from 'vitest';
import {
  createShootingRaceState,
  resolveRaceShot,
  tickShootingRace,
  RACE_DURATION_SEC,
} from '../apps/customer/src/components/games/shootingRaceEngine';

describe('Shooting Race Engine', () => {
  it('initializes a 45s timed race with 3 distinct targets (blue, red, gold_moving)', () => {
    const s = createShootingRaceState('argentina', 'brazil', 'pro', () => 0.4);
    expect(s.timeLeft).toBe(RACE_DURATION_SEC);
    expect(s.targets).toHaveLength(3);
    expect(s.targets.map((t) => t.kind).sort()).toEqual(['blue', 'gold_moving', 'red']);
  });

  it('activates ON FIRE 2x multiplier at streak 3 and resets on miss', () => {
    let s = createShootingRaceState('argentina', 'brazil', 'pro', () => 0.4);
    const blue = s.targets.find((t) => t.kind === 'blue')!;
    s = resolveRaceShot(s, blue.id, true, () => 0.5);
    expect(s.playerScore).toBe(10);
    expect(s.streak).toBe(1);
    expect(s.onFire).toBe(false);

    const red = s.targets.find((t) => t.kind === 'red')!;
    s = resolveRaceShot(s, red.id, true, () => 0.5);
    expect(s.playerScore).toBe(35);
    expect(s.streak).toBe(2);

    const gold = s.targets.find((t) => t.kind === 'gold_moving')!;
    s = resolveRaceShot(s, gold.id, true, () => 0.5);
    expect(s.playerScore).toBe(85);
    expect(s.onFire).toBe(true);

    // Next hit gets 2x!
    const blue2 = s.targets.find((t) => t.kind === 'blue')!;
    s = resolveRaceShot(s, blue2.id, true, () => 0.5);
    expect(s.playerScore).toBe(105); // 85 + 10*2

    // Miss resets streak and ON FIRE
    s = resolveRaceShot(s, null, false, () => 0.5);
    expect(s.streak).toBe(0);
    expect(s.onFire).toBe(false);
  });

  it('finishes match at timeLeft=0 and declares winner', () => {
    let s = createShootingRaceState('bangladesh', 'argentina', 'easy', () => 0.5);
    s = { ...s, playerScore: 120, aiScore: 40, timeLeft: 0.2 };
    s = tickShootingRace(s, 0.5, () => 0.99);
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('player');
  });
});
