import { describe, it, expect } from 'vitest';
import {
  createFreeKickState,
  applyFreeKickOutcome,
  generateStageConfig,
  scoreGoalPlacement,
} from '../apps/customer/src/components/games/freeKickEngine';

describe('Free Kick Classic Engine', () => {
  it('progressively scales defensive wall count (0 -> 2 -> 3 -> 4)', () => {
    expect(generateStageConfig(0, () => 0.5).wallCount).toBe(0);
    expect(generateStageConfig(1, () => 0.5).wallCount).toBe(0);
    expect(generateStageConfig(2, () => 0.5).wallCount).toBe(2);
    expect(generateStageConfig(4, () => 0.5).wallCount).toBe(3);
    expect(generateStageConfig(7, () => 0.5).wallCount).toBe(4);
  });

  it('scores Free Kick Classic zones accurately (15 / 40 / 70 / 90 + multiplier + bullseye)', () => {
    expect(
      scoreGoalPlacement({ normX: 0.1, normY: 0.3, hitPost: false, hitCrossbar: false, hitBullseye: false, streak: 0 })
        .basePoints
    ).toBe(15);

    expect(
      scoreGoalPlacement({ normX: 0.1, normY: 0.85, hitPost: false, hitCrossbar: false, hitBullseye: false, streak: 0 })
        .basePoints
    ).toBe(40);

    expect(
      scoreGoalPlacement({ normX: 0.82, normY: 0.35, hitPost: true, hitCrossbar: false, hitBullseye: false, streak: 0 })
        .basePoints
    ).toBe(70);

    expect(
      scoreGoalPlacement({ normX: 0.72, normY: 0.74, hitPost: false, hitCrossbar: false, hitBullseye: false, streak: 0 })
        .basePoints
    ).toBe(90);

    // Streak 2 => x2 multiplier, plus bullseye +100 & extra life
    const bull = scoreGoalPlacement({
      normX: 0.72,
      normY: 0.72,
      hitPost: false,
      hitCrossbar: false,
      hitBullseye: true,
      streak: 2,
    });
    expect(bull.multiplier).toBe(2);
    expect(bull.totalPoints).toBe(90 * 2 + 100);
    expect(bull.extraLife).toBe(true);
  });

  it('restores extra life on bullseye (capped at 3) and ends game after 3 misses', () => {
    let s = createFreeKickState('argentina', 'brazil', () => 0.5);
    expect(s.lives).toBe(3);

    // Lose 1 life
    s = applyFreeKickOutcome(
      s,
      { outcome: 'saved', normX: 0.1, normY: 0.3, hitPost: false, hitCrossbar: false, hitBullseye: false },
      () => 0.5
    );
    expect(s.lives).toBe(2);
    expect(s.gameOver).toBe(false);

    // Hit bullseye -> back to 3 lives
    s = applyFreeKickOutcome(
      s,
      { outcome: 'goal', normX: -0.65, normY: 0.7, hitPost: false, hitCrossbar: false, hitBullseye: true },
      () => 0.5
    );
    expect(s.lives).toBe(3);

    // Miss 3 times -> game over
    for (let i = 0; i < 3; i += 1) {
      s = applyFreeKickOutcome(
        s,
        { outcome: 'wall', normX: 0, normY: 0.5, hitPost: false, hitCrossbar: false, hitBullseye: false },
        () => 0.5
      );
    }
    expect(s.lives).toBe(0);
    expect(s.gameOver).toBe(true);
  });
});
