import { describe, it, expect } from 'vitest';
import { shouldPollNow, notifyLiveSync } from '../packages/ui/src/useLiveSync';

describe('useLiveSync helpers', () => {
  it('allows polling only when enabled, visible, and not in flight', () => {
    expect(shouldPollNow(true, false, false)).toBe(true);
    expect(shouldPollNow(false, false, false)).toBe(false);
    expect(shouldPollNow(true, true, false)).toBe(false);
    expect(shouldPollNow(true, false, true)).toBe(false);
    expect(shouldPollNow(true, true, true)).toBe(false);
  });

  it('safely no-ops notifyLiveSync outside browser environments', () => {
    expect(() => notifyLiveSync('qrdine-live-sync', 'refresh')).not.toThrow();
  });
});
