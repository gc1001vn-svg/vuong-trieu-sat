export type SfxType =
  | 'tap'
  | 'move'
  | 'sword'
  | 'arrow'
  | 'magic'
  | 'catapult'
  | 'build'
  | 'capture'
  | 'heal'
  | 'horn'
  | 'victory'
  | 'defeat';

export class SfxPlayer {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  unlock(): void {
    if (!this.enabled) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  play(type: SfxType): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    switch (type) {
      case 'tap':
        this.tone(520, 680, 0.05, 'triangle', 0.07, now);
        break;
      case 'move':
        this.tone(240, 320, 0.07, 'sine', 0.08, now);
        break;
      case 'sword':
        this.tone(440, 140, 0.14, 'sawtooth', 0.14, now);
        this.tone(880, 320, 0.09, 'triangle', 0.08, now + 0.02);
        break;
      case 'arrow':
        this.tone(920, 420, 0.11, 'triangle', 0.1, now);
        break;
      case 'magic':
        this.tone(420, 980, 0.25, 'sine', 0.12, now);
        this.tone(660, 1320, 0.22, 'triangle', 0.08, now + 0.05);
        break;
      case 'catapult':
        this.tone(140, 52, 0.28, 'sawtooth', 0.18, now);
        break;
      case 'build':
        this.tone(220, 160, 0.08, 'square', 0.1, now);
        this.tone(280, 190, 0.09, 'square', 0.1, now + 0.09);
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
        this.tone(293, 440, 0.35, 'sawtooth', 0.12, now);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((freq, idx) => {
          this.tone(freq, freq, 0.22, 'triangle', 0.14, now + idx * 0.11);
        });
        break;
      case 'defeat':
        [392, 349, 311, 261].forEach((freq, idx) => {
          this.tone(freq, freq * 0.96, 0.24, 'sawtooth', 0.11, now + idx * 0.14);
        });
        break;
    }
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
