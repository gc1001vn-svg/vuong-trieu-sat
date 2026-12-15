export type SfxType =
  | 'tap'
  | 'move'
  | 'sword'
  | 'arrow'
  | 'magic'
  | 'catapult'
  | 'crit'
  | 'knockback'
  | 'chest'
  | 'build'
  | 'capture'
  | 'heal'
  | 'horn'
  | 'victory'
  | 'defeat';

export class SfxPlayer {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private bgmEnabled = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopBattleDrums();
    } else if (this.bgmEnabled) {
      this.startBattleDrums();
    }
  }

  setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled || !this.enabled) {
      this.stopBattleDrums();
    } else {
      this.startBattleDrums();
    }
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  unlock(): void {
    if (!this.enabled) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.45);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
  }

  startBattleDrums(): void {
    if (!this.enabled || !this.bgmEnabled || this.bgmTimer !== null) return;
    this.unlock();
    const tick = () => {
      if (!this.enabled || !this.bgmEnabled) return;
      if (this.ctx && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const step = this.bgmStep % 8;
        if (step === 0 || step === 4) {
          // Deep war drum pulse
          this.tone(92, 46, 0.24, 'sine', 0.055, now);
          this.noiseBurst(0.06, 280, 1.2, 0.018, now);
        } else if (step === 3 || step === 6) {
          // Off-beat frame drum tap
          this.tone(138, 72, 0.12, 'triangle', 0.032, now);
        }
        if (step === 0) {
          // Subtle medieval fifth drone
          this.tone(110, 110, 0.9, 'triangle', 0.015, now);
        }
        this.bgmStep++;
      }
      this.bgmTimer = window.setTimeout(tick, 440);
    };
    tick();
  }

  stopBattleDrums(): void {
    if (this.bgmTimer !== null) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  play(type: SfxType): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    switch (type) {
      case 'tap':
        this.tone(540, 720, 0.045, 'triangle', 0.065, now);
        break;
      case 'move':
        this.tone(240, 320, 0.07, 'sine', 0.075, now);
        this.noiseBurst(0.05, 650, 1.4, 0.025, now + 0.02);
        break;
      case 'sword':
        // Metallic blade ring + filtered clash noise
        this.noiseBurst(0.11, 2400, 2.2, 0.11, now);
        this.tone(980, 380, 0.12, 'triangle', 0.1, now);
        this.tone(420, 130, 0.14, 'sawtooth', 0.11, now + 0.01);
        break;
      case 'arrow':
        this.noiseBurst(0.08, 3200, 1.8, 0.07, now);
        this.tone(1040, 380, 0.11, 'triangle', 0.095, now);
        break;
      case 'magic':
        this.tone(420, 980, 0.24, 'sine', 0.11, now);
        this.tone(660, 1320, 0.22, 'triangle', 0.085, now + 0.05);
        this.noiseBurst(0.2, 1600, 3.0, 0.045, now + 0.04);
        break;
      case 'catapult':
        this.tone(135, 42, 0.34, 'sawtooth', 0.16, now);
        this.noiseBurst(0.28, 360, 0.9, 0.16, now + 0.02);
        break;
      case 'crit':
        // High steel ring + sub bass slam
        this.tone(1320, 880, 0.22, 'triangle', 0.14, now);
        this.tone(180, 58, 0.24, 'sawtooth', 0.15, now);
        this.noiseBurst(0.14, 2900, 2.4, 0.12, now);
        break;
      case 'knockback':
        this.tone(160, 62, 0.19, 'sine', 0.14, now);
        this.noiseBurst(0.14, 520, 1.1, 0.1, now);
        break;
      case 'chest':
        [587, 740, 880, 1175].forEach((freq, idx) => {
          this.tone(freq, freq * 1.01, 0.16, 'triangle', 0.11, now + idx * 0.065);
        });
        break;
      case 'build':
        this.noiseBurst(0.07, 900, 1.4, 0.09, now);
        this.tone(220, 150, 0.09, 'square', 0.09, now);
        this.tone(280, 180, 0.09, 'square', 0.09, now + 0.09);
        break;
      case 'capture':
        this.tone(440, 440, 0.1, 'triangle', 0.11, now);
        this.tone(554, 554, 0.1, 'triangle', 0.11, now + 0.09);
        this.tone(659, 659, 0.18, 'triangle', 0.13, now + 0.18);
        break;
      case 'heal':
        this.tone(523, 784, 0.24, 'sine', 0.11, now);
        break;
      case 'horn':
        this.tone(220, 330, 0.36, 'sawtooth', 0.12, now);
        this.tone(440, 660, 0.34, 'triangle', 0.07, now + 0.04);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((freq, idx) => {
          this.tone(freq, freq, 0.24, 'triangle', 0.13, now + idx * 0.11);
        });
        break;
      case 'defeat':
        [392, 349, 311, 261].forEach((freq, idx) => {
          this.tone(freq, freq * 0.96, 0.24, 'sawtooth', 0.11, now + idx * 0.14);
        });
        break;
    }
  }

  private noiseBurst(
    duration: number,
    centerFreq: number,
    q: number,
    volume: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, volume), startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private tone(
    startFreq: number,
    endFreq: number,
    duration: number,
    wave: OscillatorType,
    volume: number,
    startTime: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
