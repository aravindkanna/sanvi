function playTone(
  freqs: number[],
  durationMs: number,
  type: OscillatorType = 'sine',
  volume = 0.12
): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now + idx * 0.13);
      gain.gain.setValueAtTime(0.001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(volume, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + idx * 0.13 + durationMs / 1000
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + durationMs / 1000 + 0.05);
    });
  } catch {
    // Audio playback is optional and may be blocked before user interaction
  }
}

export const examSounds = {
  tenMinWarning: () => playTone([523.25, 659.25], 260, 'triangle', 0.1),
  fiveMinWarning: () => playTone([587.33, 493.88, 587.33], 240, 'triangle', 0.12),
  timesUp: () => playTone([659.25, 523.25, 392.0], 420, 'sine', 0.14),
  celebrate: () => playTone([523.25, 659.25, 783.99, 1046.5], 300, 'triangle', 0.12),
};

