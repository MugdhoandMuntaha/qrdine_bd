export type GameSfxKind =
  | 'cardPlay'
  | 'cardDraw'
  | 'action'
  | 'penalty'
  | 'uno'
  | 'win'
  | 'place'
  | 'drawMatch'
  | 'drop'
  | 'perfect'
  | 'gameOver'
  | 'whistle'
  | 'kick'
  | 'netGoal'
  | 'crowdCheer'
  | 'postClang'
  | 'saveThud';

/**
 * Procedural Web Audio synthesizer for snappy game SFX across all 3D arcade games.
 * Safely no-ops during SSR or on audio-restricted browsers.
 */
export function playGameSfx(kind: GameSfxKind, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      dur: number,
      type: OscillatorType = 'triangle',
      vol = 0.09
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + dur);
      }
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    const noiseBurst = (startOffset: number, dur: number, filterFreq: number, q: number, vol: number) => {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now + startOffset);
      filter.Q.setValueAtTime(q, now + startOffset);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + Math.min(0.08, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + startOffset);
      src.stop(now + startOffset + dur + 0.02);
    };

    switch (kind) {
      case 'cardPlay':
        tone(460, 650, 0, 0.08, 'sine', 0.09);
        break;
      case 'cardDraw':
        tone(310, 240, 0, 0.075, 'sine', 0.07);
        break;
      case 'place':
        tone(500, 680, 0, 0.09, 'sine', 0.1);
        break;
      case 'action':
        tone(520, 740, 0, 0.09, 'triangle', 0.1);
        tone(740, 610, 0.08, 0.09, 'triangle', 0.08);
        break;
      case 'penalty':
        tone(290, 200, 0, 0.12, 'sawtooth', 0.065);
        tone(220, 155, 0.11, 0.15, 'sawtooth', 0.055);
        break;
      case 'uno':
        tone(587.33, 587.33, 0, 0.08, 'triangle', 0.12);
        tone(880, 1046.5, 0.09, 0.18, 'triangle', 0.12);
        break;
      case 'drop':
        tone(240, 120, 0, 0.085, 'sine', 0.12);
        break;
      case 'perfect':
        tone(659.25, 659.25, 0, 0.08, 'triangle', 0.11);
        tone(987.77, 1174.66, 0.07, 0.16, 'triangle', 0.12);
        break;
      case 'drawMatch':
        tone(360, 310, 0, 0.14, 'sine', 0.08);
        tone(300, 260, 0.14, 0.18, 'sine', 0.07);
        break;
      case 'gameOver':
        tone(330, 260, 0, 0.14, 'sawtooth', 0.065);
        tone(240, 140, 0.12, 0.24, 'sawtooth', 0.06);
        break;
      case 'win':
        tone(523.25, 523.25, 0, 0.09, 'triangle', 0.11);
        tone(659.25, 659.25, 0.08, 0.09, 'triangle', 0.11);
        tone(783.99, 783.99, 0.16, 0.1, 'triangle', 0.11);
        tone(1046.5, 1046.5, 0.24, 0.24, 'triangle', 0.12);
        break;
      case 'whistle':
        tone(2650, 2550, 0, 0.18, 'sine', 0.08);
        tone(2740, 2620, 0.03, 0.15, 'sine', 0.045);
        break;
      case 'kick':
        tone(155, 52, 0, 0.11, 'sine', 0.22);
        noiseBurst(0, 0.07, 520, 1.4, 0.11);
        break;
      case 'netGoal':
        noiseBurst(0, 0.16, 1200, 0.7, 0.08);
        noiseBurst(0.05, 0.65, 680, 0.45, 0.11);
        tone(523.25, 659.25, 0.04, 0.18, 'triangle', 0.08);
        break;
      case 'crowdCheer':
        noiseBurst(0, 0.85, 760, 0.4, 0.12);
        noiseBurst(0.08, 0.75, 1450, 0.5, 0.06);
        break;
      case 'postClang':
        tone(890, 860, 0, 0.22, 'square', 0.085);
        tone(1340, 1290, 0, 0.18, 'triangle', 0.075);
        break;
      case 'saveThud':
        tone(180, 72, 0, 0.13, 'triangle', 0.16);
        noiseBurst(0, 0.09, 420, 1.2, 0.1);
        break;
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1050);
  } catch {
    // Ignore restricted audio environments
  }
}
