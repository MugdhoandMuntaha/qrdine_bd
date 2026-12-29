import { describe, it, expect } from 'vitest';
import {
  createShootout,
  evaluateShot,
  recordKick,
  countGoals,
  type KickRecord,
} from '../apps/customer/src/components/games/penaltyEngine';

const goal: KickRecord = { outcome: 'goal', zone: 'top_right', topBins: true };
const miss: KickRecord = { outcome: 'saved', zone: 'bottom_left' };

describe('FIFA Penalty Shootout Engine', () => {
  it('clinches early mathematically inside best-of-5', () => {
    let s = createShootout('argentina', 'brazil', 'pro');
    // Round 1: P score, O miss
    s = recordKick(s, goal, 'G');
    s = recordKick(s, miss, 'S');
    expect(s.winner).toBeNull();
    // Round 2: P score, O miss
    s = recordKick(s, goal, 'G');
    s = recordKick(s, miss, 'S');
    expect(s.winner).toBeNull();
    // Round 3: P score (3-0, O has 3 left -> still alive)
    s = recordKick(s, goal, 'G');
    expect(s.winner).toBeNull();
    // O misses round 3 (3-0, O has 2 left -> mathematically clinched!)
    s = recordKick(s, miss, 'S');
    expect(s.winner).toBe('player');
    expect(countGoals(s.playerKicks)).toBe(3);
    expect(countGoals(s.opponentKicks)).toBe(0);
  });

  it('enters Sudden Death when tied after 5 kicks each and resolves after equal pair', () => {
    let s = createShootout('bangladesh', 'argentina', 'world_class');
    for (let i = 0; i < 5; i += 1) {
      s = recordKick(s, goal, 'G');
      s = recordKick(s, goal, 'G');
    }
    expect(s.suddenDeath).toBe(true);
    expect(s.winner).toBeNull();

    // Round 6: P scores, O still gets to reply
    s = recordKick(s, goal, 'G');
    expect(s.winner).toBeNull();
    s = recordKick(s, miss, 'S');
    expect(s.winner).toBe('player');
  });

  it('accurately detects goal, saved, post, and over outcomes', () => {
    const scored = evaluateShot({
      aimX: -0.78,
      aimY: 0.78,
      power: 0.8,
      curve: 0,
      keeperZone: 'bottom_right',
      rng: () => 0.1,
    });
    expect(scored.outcome).toBe('goal');
    expect(scored.topBins).toBe(true);

    const saved = evaluateShot({
      aimX: 0.76,
      aimY: 0.24,
      power: 0.65,
      curve: 0,
      keeperZone: 'bottom_right',
      rng: () => 0.1,
    });
    expect(saved.outcome).toBe('saved');

    const post = evaluateShot({
      aimX: 0.99,
      aimY: 0.5,
      power: 0.7,
      curve: 0,
      keeperZone: 'bottom_left',
      rng: () => 0.1,
    });
    expect(post.outcome).toBe('post');

    const over = evaluateShot({
      aimX: 0.1,
      aimY: 1.0,
      power: 0.99,
      curve: 0,
      keeperZone: 'bottom_left',
      rng: () => 0.9,
    });
    expect(over.outcome).toBe('over');
  });
});
