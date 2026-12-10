class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.08
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playDig() {
    this.playTone(170, 95, 0.06, 'square', 0.045);
  }

  playBreak() {
    this.playTone(260, 120, 0.1, 'triangle', 0.08);
  }

  playPlace() {
    this.playTone(190, 240, 0.07, 'sine', 0.07);
  }

  playPickup() {
    this.playTone(520, 780, 0.09, 'sine', 0.06);
  }

  playDrop() {
    this.playTone(300, 170, 0.08, 'triangle', 0.055);
  }

  playTrash() {
    this.playTone(170, 65, 0.11, 'sawtooth', 0.055);
  }

  playSwing() {
    this.playTone(340, 130, 0.1, 'sawtooth', 0.05);
  }

  playHit() {
    this.playTone(150, 60, 0.12, 'sawtooth', 0.09);
  }

  playHurt() {
    this.playTone(130, 55, 0.2, 'square', 0.1);
  }

  playCraft() {
    this.playTone(440, 660, 0.14, 'triangle', 0.08);
  }

  playJump() {
    this.playTone(210, 380, 0.11, 'sine', 0.05);
  }

  playHeal() {
    this.playTone(480, 820, 0.16, 'sine', 0.07);
  }

  playChest() {
    this.playTone(220, 310, 0.09, 'triangle', 0.06);
  }

  playFuse() {
    this.playTone(320, 680, 0.14, 'sawtooth', 0.05);
  }

  playExplosion() {
    this.playTone(110, 28, 0.34, 'sawtooth', 0.15);
  }

  playColossalSlash() {
    this.playTone(190, 52, 0.22, 'sawtooth', 0.11);
  }

  playLavaBurn() {
    this.playTone(220, 75, 0.18, 'sawtooth', 0.09);
  }

  playScreamer(reducedIntensity = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = reducedIntensity ? 0.75 : 1.35;
    const volScale = reducedIntensity ? 0.45 : 1.0;

    // 1. Sub-bass impact roar
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(92, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + duration);
    subGain.gain.setValueAtTime(0.24 * volScale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + duration);

    // 2. Dissonant screeching harmonic pair
    const freqs: [number, number][] = [
      [620, 1480],
      [665, 1590],
      [1120, 420],
    ];
    for (const [fStart, fEnd] of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.linearRampToValueAtTime(fEnd, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(Math.max(120, fStart * 0.45), now + duration);

      gain.gain.setValueAtTime(0.09 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    // 3. White-noise static burst through bandpass filter
    const bufferSize = Math.floor(ctx.sampleRate * Math.min(0.85, duration));
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(1.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.18 * volScale, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.85, duration));

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + Math.min(0.85, duration));
  }
}

export const soundEngine = new SoundEngine();
