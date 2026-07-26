/**
 * All audio is synthesised with WebAudio — there are no sound files in the
 * project. Every effect is a short oscillator or noise burst shaped by an
 * envelope, plus a two-layer music bed scheduled a bar at a time.
 */
export type Sfx =
  | 'coin'
  | 'jump'
  | 'roll'
  | 'land'
  | 'crash'
  | 'powerup'
  | 'boost'
  | 'shieldBreak'
  | 'boardBreak'
  | 'click'
  | 'purchase'
  | 'denied'
  | 'nearMiss';

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  enabled = true;
  private musicPlaying = false;

  /** Browsers require a user gesture before audio can start. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.55;
    this.sfxGain.connect(this.master);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);

    // Pre-render one second of white noise for percussive effects.
    const length = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.master) this.master.gain.value = enabled ? 0.85 : 0;
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    slideTo?: number,
    delay = 0,
  ) {
    if (!this.ctx || !this.sfxGain || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + duration);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(env).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private noise(duration: number, gain: number, filterHz: number, delay = 0, sweepTo?: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, t);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + duration);
    filter.Q.value = 1.1;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(env).connect(this.sfxGain);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  play(sfx: Sfx) {
    if (!this.ctx) return;
    switch (sfx) {
      case 'coin':
        this.tone(1180, 0.09, 'triangle', 0.22);
        this.tone(1760, 0.09, 'triangle', 0.14, undefined, 0.045);
        break;
      case 'jump':
        this.tone(320, 0.18, 'sine', 0.2, 720);
        this.noise(0.12, 0.06, 900, 0, 2400);
        break;
      case 'roll':
        this.noise(0.22, 0.1, 400, 0, 160);
        break;
      case 'land':
        this.tone(120, 0.12, 'sine', 0.18, 60);
        this.noise(0.08, 0.05, 300);
        break;
      case 'crash':
        this.noise(0.55, 0.42, 1200, 0, 120);
        this.tone(120, 0.5, 'sawtooth', 0.3, 40);
        this.tone(72, 0.7, 'sine', 0.35, 34);
        break;
      case 'powerup':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'square', 0.14, undefined, i * 0.055));
        break;
      case 'boost':
        this.tone(180, 0.5, 'sawtooth', 0.22, 900);
        this.noise(0.5, 0.16, 500, 0, 3200);
        break;
      case 'shieldBreak':
        this.tone(880, 0.28, 'square', 0.18, 180);
        this.noise(0.3, 0.16, 2600, 0, 400);
        break;
      case 'boardBreak':
        this.noise(0.35, 0.24, 1600, 0, 200);
        this.tone(300, 0.3, 'triangle', 0.16, 90);
        break;
      case 'click':
        this.tone(660, 0.06, 'square', 0.1);
        break;
      case 'purchase':
        [392, 523, 659, 880].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.16, undefined, i * 0.07));
        break;
      case 'denied':
        this.tone(200, 0.18, 'square', 0.14, 120);
        break;
      case 'nearMiss':
        this.noise(0.25, 0.12, 2200, 0, 600);
        break;
    }
  }

  // --- music bed ----------------------------------------------------------

  private static readonly BASS = [55, 55, 73.42, 65.41];
  private static readonly ARP = [220, 261.63, 329.63, 392, 329.63, 261.63];

  startMusic() {
    if (!this.ctx || !this.musicGain || this.musicPlaying) return;
    this.musicPlaying = true;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    const tick = () => {
      if (!this.ctx || !this.musicPlaying) return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
        this.scheduleStep(this.nextNoteTime, this.step);
        this.nextNoteTime += 0.16;
        this.step++;
      }
      this.musicTimer = window.setTimeout(tick, 60);
    };
    tick();
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleStep(time: number, step: number) {
    if (!this.ctx || !this.musicGain) return;

    // Bass pulse on every second step.
    if (step % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = Audio.BASS[Math.floor(step / 8) % Audio.BASS.length];
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.exponentialRampToValueAtTime(0.5, time + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);
      osc.connect(filter).connect(env).connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.34);
    }

    // Arpeggio on top.
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = Audio.ARP[step % Audio.ARP.length] * (step % 16 < 8 ? 1 : 1.5);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(0.18, time + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(env).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);

    // Hat.
    if (this.noiseBuffer && step % 2 === 1) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      const env2 = this.ctx.createGain();
      env2.gain.setValueAtTime(0.16, time);
      env2.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
      src.connect(filter).connect(env2).connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.06);
    }
  }

  /** Music tempo/brightness lifts with the run speed. */
  setIntensity(normalised: number) {
    if (this.musicGain) this.musicGain.gain.value = 0.12 + normalised * 0.09;
  }
}
