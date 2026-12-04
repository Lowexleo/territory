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
}

export const soundEngine = new SoundEngine();
