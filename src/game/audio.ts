/**
 * Procedural Web Audio synthesizer for Timberline hunting audio.
 * Provides separate gain buses for Sound Effects (SFX) and Ambient Music / Nature.
 * Settings persist automatically in localStorage.
 * Zero external MP3/WAV dependencies.
 */

export interface AudioSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  muted: boolean;
}

const AUDIO_SETTINGS_KEY = 'timberline_audio_settings_v1';

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  sfxEnabled: true,
  sfxVolume: 0.8,
  musicEnabled: true,
  musicVolume: 0.55,
  muted: false,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? clamp01(parsed.sfxVolume)
          : DEFAULT_AUDIO_SETTINGS.sfxVolume,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_AUDIO_SETTINGS.musicEnabled,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? clamp01(parsed.musicVolume)
          : DEFAULT_AUDIO_SETTINGS.musicVolume,
      muted:
        typeof parsed.muted === 'boolean'
          ? parsed.muted
          : DEFAULT_AUDIO_SETTINGS.muted,
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

// Warm alpine acoustic progression: Dmaj9 -> Bm7 -> Gmaj7 -> A6sus4
const AMBIENT_CHORDS: number[][] = [
  [146.83, 220.0, 277.18, 329.63, 369.99], // Dmaj9
  [123.47, 185.0, 220.0, 293.66, 369.99], // Bm7
  [98.0, 146.83, 196.0, 246.94, 369.99], // Gmaj7
  [110.0, 164.81, 220.0, 293.66, 329.63], // A6sus4
];

const AMBIENT_MELODY_POOL: number[][] = [
  [293.66, 369.99, 440.0, 554.37, 587.33, 659.25], // Dmaj9 pentatonic
  [293.66, 329.63, 369.99, 440.0, 493.88, 587.33], // Bm7
  [293.66, 369.99, 392.0, 493.88, 587.33, 739.99], // Gmaj7
  [293.66, 329.63, 440.0, 493.88, 554.37, 659.25], // A6sus4
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private padBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private chordIndex = 0;
  private settings: AudioSettings = loadAudioSettings();
  private initialized = false;
  private disposed = false;

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public isSfxEnabled(): boolean {
    return this.settings.sfxEnabled;
  }

  public getSfxVolume(): number {
    return this.settings.sfxVolume;
  }

  public isMusicEnabled(): boolean {
    return this.settings.musicEnabled;
  }

  public getMusicVolume(): number {
    return this.settings.musicVolume;
  }

  private canPlaySfx(): boolean {
    return (
      !this.disposed &&
      this.ctx !== null &&
      this.sfxGain !== null &&
      !this.settings.muted &&
      this.settings.sfxEnabled &&
      this.settings.sfxVolume > 0.001
    );
  }

  private applyGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.settings.muted ? 0 : 0.92,
        now,
        0.035,
      );
    }
    if (this.sfxGain) {
      const targetSfx = this.settings.sfxEnabled
        ? this.settings.sfxVolume * 0.85
        : 0;
      this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.035);
    }
    if (this.musicGain) {
      const targetMusic = this.settings.musicEnabled
        ? this.settings.musicVolume * 0.72
        : 0;
      this.musicGain.gain.setTargetAtTime(targetMusic, now, 0.06);
    }
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setSfxEnabled(enabled: boolean): void {
    this.settings.sfxEnabled = enabled;
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setSfxVolume(volume: number): void {
    this.settings.sfxVolume = clamp01(volume);
    if (this.settings.sfxVolume > 0 && !this.settings.sfxEnabled) {
      this.settings.sfxEnabled = true;
    }
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.settings.musicEnabled = enabled;
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setMusicVolume(volume: number): void {
    this.settings.musicVolume = clamp01(volume);
    if (this.settings.musicVolume > 0 && !this.settings.musicEnabled) {
      this.settings.musicEnabled = true;
    }
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public ensureUnlocked(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.muted ? 0 : 0.92;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.settings.sfxEnabled
        ? this.settings.sfxVolume * 0.85
        : 0;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.settings.musicEnabled
        ? this.settings.musicVolume * 0.72
        : 0;
      this.musicGain.connect(this.masterGain);

      this.startAmbientWind();
      this.startAmbientMusic();
      this.initialized = true;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.windGain = null;
    this.padBus = null;
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.musicGain || this.initialized) return;
    const buf = this.createNoiseBuffer(4.0);
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.4;

    // Slow breathing breeze LFO modulating wind pitch
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.085;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 125;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.08;

    src.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.musicGain);
    src.start();
  }

  private startAmbientMusic(): void {
    if (!this.ctx || !this.musicGain || this.initialized) return;

    this.padBus = this.ctx.createGain();
    this.padBus.gain.value = 0.42;

    const warmLpf = this.ctx.createBiquadFilter();
    warmLpf.type = 'lowpass';
    warmLpf.frequency.value = 920;
    warmLpf.Q.value = 0.6;

    this.padBus.connect(warmLpf);
    warmLpf.connect(this.musicGain);

    const scheduleChordPhrase = () => {
      if (this.disposed || !this.ctx || !this.padBus || !this.musicGain) return;
      if (this.ctx.state !== 'running') return;
      if (this.settings.muted || !this.settings.musicEnabled) return;

      const idx = this.chordIndex % AMBIENT_CHORDS.length;
      const chord = AMBIENT_CHORDS[idx];
      const melody = AMBIENT_MELODY_POOL[idx];
      this.chordIndex++;

      const now = this.ctx.currentTime;
      const phraseLen = 7.4;

      // 1. Soft breathing alpine string/synth pad chord
      chord.forEach((freq, i) => {
        if (!this.ctx || !this.padBus) return;
        const osc = this.ctx.createOscillator();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((i % 2 === 0 ? -1 : 1) * 4.5, now);

        const g = this.ctx.createGain();
        const peak = i === 0 ? 0.12 : 0.052;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak, now + 2.2);
        g.gain.setValueAtTime(peak * 0.88, now + phraseLen - 2.3);
        g.gain.exponentialRampToValueAtTime(0.0001, now + phraseLen + 0.6);

        osc.connect(g);
        g.connect(this.padBus);
        osc.start(now);
        osc.stop(now + phraseLen + 0.7);
      });

      // 2. Delicate sparse acoustic-guitar / alpine harp plucks
      const pluckCount = 2 + Math.floor(Math.random() * 2);
      for (let p = 0; p < pluckCount; p++) {
        const delay = 0.6 + p * (2.0 + Math.random() * 0.9);
        const freq = melody[Math.floor(Math.random() * melody.length)];
        this.scheduleAmbientPluck(now + delay, freq, 0.095 + Math.random() * 0.045);
      }

      // 3. Occasional distant soft alpine bird note
      if (Math.random() > 0.42) {
        this.scheduleDistantBird(now + 1.8 + Math.random() * 3.6);
      }
    };

    scheduleChordPhrase();
    this.musicTimer = window.setInterval(scheduleChordPhrase, 7200);
  }

  private scheduleAmbientPluck(time: number, freq: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const harmonic = this.ctx.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.2, time);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.15, time + 1.6);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 2.4);

    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.28, time);
    hg.gain.exponentialRampToValueAtTime(0.001, time + 0.7);

    osc.connect(filter);
    harmonic.connect(hg);
    hg.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);

    osc.start(time);
    harmonic.start(time);
    osc.stop(time + 2.5);
    harmonic.stop(time + 0.8);
  }

  private scheduleDistantBird(time: number): void {
    if (!this.ctx || !this.musicGain) return;
    const base = 2400 + Math.random() * 900;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, time);
    osc.frequency.exponentialRampToValueAtTime(base * 1.24, time + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.94, time + 0.19);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.022, time + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  public playTestSfx(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.22);
    });
  }

  public playCoinLoot(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [987.77, 1318.51, 1567.98].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.15, now + i * 0.048);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.048 + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.048);
      osc.stop(now + i * 0.048 + 0.24);
    });
  }

  public playSafezoneChime(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.09);
      g.gain.linearRampToValueAtTime(0.085, now + i * 0.09 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.48);
    });
  }

  public playRifleShot(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 1. Sharp supersonic crack (noise burst)
    const crackBuf = this.createNoiseBuffer(0.95);
    if (crackBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = crackBuf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.55);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.95);
    }

    // 2. Low chest punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.85, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.23);

    // 3. Distant alpine canyon echo
    const echoBuf = this.createNoiseBuffer(0.7);
    if (echoBuf) {
      const echoSrc = this.ctx.createBufferSource();
      echoSrc.buffer = echoBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 1.2;

      const echoGain = this.ctx.createGain();
      echoGain.gain.setValueAtTime(0.001, now);
      echoGain.gain.setValueAtTime(0.16, now + 0.28);
      echoGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

      echoSrc.connect(bp);
      bp.connect(echoGain);
      echoGain.connect(this.sfxGain);
      echoSrc.start(now + 0.26);
      echoSrc.stop(now + 0.96);
    }
  }

  public playBoltCycle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const clicks = [0.22, 0.34, 0.48];
    clicks.forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 1 ? 1450 : 980, now + offset);
      osc.frequency.exponentialRampToValueAtTime(320, now + offset + 0.045);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.055);
    });
  }

  public playCrossbowShot(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.24);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);

    const click = this.ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(1150, now);
    click.frequency.exponentialRampToValueAtTime(260, now + 0.035);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.14, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    click.connect(cg);
    cg.connect(this.sfxGain);
    click.start(now);
    click.stop(now + 0.045);
  }

  public playBlowgunShot(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const buf = this.createNoiseBuffer(0.14);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1700, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.11);
    filter.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playReload(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const steps = [0.05, 0.42, 0.78, 1.05];
    steps.forEach((t, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420 + i * 180, now + t);
      osc.frequency.exponentialRampToValueAtTime(160, now + t + 0.07);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.08);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + t);
      osc.stop(now + t + 0.09);
    });
  }

  public playFootstep(
    crouching: boolean,
    inWater: boolean,
    onIce = false,
  ): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.09);
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = onIce ? 2100 : inWater ? 1150 : 720;
    filter.Q.value = onIce ? 3.2 : inWater ? 1.0 : 2.2;

    const g = this.ctx.createGain();
    const vol = crouching ? 0.045 : 0.11;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playElkCall(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(980, now + 0.25);
    osc.frequency.linearRampToValueAtTime(840, now + 0.68);
    osc.frequency.exponentialRampToValueAtTime(340, now + 1.05);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.12);
    g.gain.setValueAtTime(0.22, now + 0.62);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.08);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.1);
  }

  public playHitConfirm(isVital: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + 0.08;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isVital ? 740 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(isVital ? 1040 : 280, now + 0.12);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playHarvestChime(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.12, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.3);
    });
  }

  public playPurchaseChime(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.24);
    });
  }

  public playNpcGreet(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCastWhoosh(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.24);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(1950, now + 0.12);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.22);
    filter.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  public playWaterSplash(intensity = 0.8): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.32);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1350, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.28);
      filter.Q.value = 1.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.32);
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.09);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.14 * intensity, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playFishBite(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.playWaterSplash(0.95);
    [660, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.15, now + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.15);
    });
  }

  public playReelTick(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.018);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  public playLineSnap(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playRemoteShot(distanceMeters: number, isRifle: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const atten = Math.max(0.05, Math.min(0.6, 1 - distanceMeters / 160));
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(isRifle ? 0.55 : 0.14);
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      isRifle ? Math.max(480, 2600 - distanceMeters * 14) : 1200,
      now,
    );
    const g = this.ctx.createGain();
    g.gain.setValueAtTime((isRifle ? 0.45 : 0.14) * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isRifle ? 0.52 : 0.12));

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + (isRifle ? 0.54 : 0.13));
  }

  public playBearAttack(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 340;
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.32, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(lpf);
    lpf.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);

    const buf = this.createNoiseBuffer(0.16);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.Q.value = 1.1;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.35, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.16);
    }
  }

  public playHeal(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.25);
    });
  }

  public playPoacherShot(): void {
    this.ensureUnlocked();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const buf = this.createNoiseBuffer(0.48);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(360, now + 0.34);
      filter.Q.value = 0.7;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.62, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.48);
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}
