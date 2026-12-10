// BrainLah sound engine.
// Everything is synthesised live with the Web Audio API: no audio files, no network, no licences.
// Music is a small step sequencer (drums, bass, chords, arpeggios); effects are short synth voices.

export type Track = 'lobby' | 'question';

export interface SoundSettings {
  music: boolean;
  effects: boolean;
  /** 0..1 master volume. */
  volume: number;
}

const STORAGE_KEY = 'brainlah.sound';
const DEFAULTS: SoundSettings = { music: true, effects: true, volume: 0.7 };

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Song {
  bpm: number;
  /** One chord per bar: [bass root, ...chord tones] as MIDI notes. */
  bars: number[][];
  level: number;
  step: (s: Sound, bar: number[], step: number, t: number, sp: number) => void;
}

// Lobby / between questions: relaxed, bouncy, light percussion.
const LOBBY: Song = {
  bpm: 100,
  level: 0.55,
  bars: [
    [36, 60, 64, 67, 72], // C
    [33, 57, 60, 64, 69], // Am
    [29, 57, 60, 65, 69], // F
    [31, 55, 59, 62, 67], // G
  ],
  step(s, bar, i, t, sp) {
    const [root, ...tones] = bar;
    if (i === 0 || i === 8) s.kick(t, 0.5);
    if (i % 4 === 2) s.hat(t, 0.05);
    if (i === 0 || i === 6 || i === 8 || i === 14) s.bass(midi(root), t, sp * 1.6, 0.22);
    // Marimba-style broken chord on 8th notes.
    const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
    if (i % 2 === 0) s.marimba(midi(tones[pattern[i / 2]]), t, 0.09);
    if (i === 0) s.pad(tones.slice(0, 3).map(midi), t, sp * 16, 0.035);
  },
};

// Question: driving four-on-the-floor with a 16th-note arpeggio.
const QUESTION: Song = {
  bpm: 124,
  level: 0.5,
  bars: [
    [33, 57, 60, 64, 69], // Am
    [29, 57, 60, 65, 69], // F
    [36, 55, 60, 64, 67], // C
    [31, 55, 59, 62, 67], // G
  ],
  step(s, bar, i, t, sp) {
    const [root, ...tones] = bar;
    if (i % 4 === 0) s.kick(t, 0.8);
    if (i === 4 || i === 12) s.clap(t, 0.25);
    if (i % 2 === 1 || s.tension) s.hat(t, s.tension ? 0.06 : 0.05);
    if (i % 2 === 0) s.bass(midi(root + (i % 4 === 2 ? 12 : 0)), t, sp * 1.8, 0.2);
    const arp = [0, 1, 2, 3, 2, 1];
    s.blip(midi(tones[arp[i % arp.length]] + 12), t, sp * 0.9, s.tension ? 0.05 : 0.035);
  },
};

export const SONGS: Record<Track, Song> = { lobby: LOBBY, question: QUESTION };

type Listener = () => void;

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private fxBus!: GainNode;
  private noise!: AudioBuffer;
  settings: SoundSettings;
  tension = false;

  private track: Track | null = null;
  private duck = 1;
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();

  constructor() {
    this.settings = { ...DEFAULTS };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved) this.settings = { ...DEFAULTS, ...saved };
    } catch {
      /* ignore */
    }
    if (typeof window !== 'undefined') {
      // Browsers only allow sound after a user gesture: unlock on the first one.
      const unlock = () => this.unlock();
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock);
    }
  }

  // ───────────── state ─────────────

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  get blocked(): boolean {
    return !this.ctx || this.ctx.state !== 'running';
  }

  update(patch: Partial<SoundSettings>) {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.applyLevels();
    this.emit();
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    // Gentle limiter so stacked voices never clip.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 8;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.fxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.fxBus.connect(this.master);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    ctx.onstatechange = () => this.emit();
    this.applyLevels();
    return ctx;
  }

  unlock() {
    const ctx = this.ensure();
    if (ctx && ctx.state !== 'running') void ctx.resume().then(() => this.emit());
  }

  private applyLevels() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const v = this.settings.volume;
    this.master.gain.setTargetAtTime(v, now, 0.05);
    const song = this.track ? SONGS[this.track] : null;
    this.musicBus.gain.setTargetAtTime(this.settings.music && song ? song.level * this.duck : 0, now, 0.15);
    this.fxBus.gain.setTargetAtTime(this.settings.effects ? 1 : 0, now, 0.05);
  }

  // ───────────── music ─────────────

  /** Start a looping track (no-op if it is already playing). `duck` lowers its volume. */
  playMusic(track: Track | null, duck = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (track === this.track && duck === this.duck) return;
    const changed = track !== this.track;
    this.track = track;
    this.duck = duck;
    if (changed) {
      this.tension = false;
      this.step = 0;
      this.nextTime = ctx.currentTime + 0.08;
    }
    this.applyLevels();
    if (!track) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      return;
    }
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    this.playMusic(null);
  }

  setTension(on: boolean) {
    this.tension = on;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.track) return;
    if (ctx.state !== 'running') {
      this.nextTime = ctx.currentTime + 0.05;
      return;
    }
    const song = SONGS[this.track];
    const sp = 60 / song.bpm / 4;
    // Skip ahead if the tab was asleep.
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.12) {
      const bar = song.bars[Math.floor(this.step / 16) % song.bars.length];
      song.step(this, bar, this.step % 16, this.nextTime, sp);
      this.nextTime += sp;
      this.step++;
    }
  }

  // ───────────── voices (used by songs and effects) ─────────────

  private env(t: number, peak: number, attack: number, decay: number, bus: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(bus);
    return g;
  }

  private osc(type: OscillatorType, freq: number, t: number, dur: number, dest: AudioNode, glideTo?: number) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    o.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private noiseHit(t: number, dur: number, filter: BiquadFilterType, freq: number, gain: number, bus: AudioNode) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx!.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    src.connect(f).connect(this.env(t, gain, 0.002, dur, bus));
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  kick(t: number, gain: number) {
    this.osc('sine', 150, t, 0.18, this.env(t, gain, 0.003, 0.22, this.musicBus), 45);
  }
  hat(t: number, gain: number) {
    this.noiseHit(t, 0.04, 'highpass', 7500, gain, this.musicBus);
  }
  clap(t: number, gain: number) {
    this.noiseHit(t, 0.13, 'bandpass', 1600, gain, this.musicBus);
  }
  bass(freq: number, t: number, dur: number, gain: number) {
    const f = this.ctx!.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500;
    f.connect(this.env(t, gain, 0.01, dur, this.musicBus));
    this.osc('sawtooth', freq, t, dur, f);
  }
  marimba(freq: number, t: number, gain: number) {
    const g = this.env(t, gain, 0.004, 0.35, this.musicBus);
    this.osc('sine', freq, t, 0.4, g);
    this.osc('sine', freq * 4, t, 0.08, this.env(t, gain * 0.25, 0.002, 0.06, this.musicBus));
  }
  blip(freq: number, t: number, dur: number, gain: number) {
    const f = this.ctx!.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = this.tension ? 3200 : 2200;
    f.connect(this.env(t, gain, 0.003, dur, this.musicBus));
    this.osc('square', freq, t, dur, f);
  }
  pad(freqs: number[], t: number, dur: number, gain: number) {
    for (const fr of freqs) {
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + dur * 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      g.connect(this.musicBus);
      this.osc('triangle', fr, t, dur, g);
    }
  }

  // Effects -----------------------------------------------------------

  private fx(play: (t: number) => void) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running' || !this.settings.effects) return;
    play(ctx.currentTime + 0.01);
  }

  private tone(type: OscillatorType, note: number, t: number, dur: number, gain: number, glide?: number) {
    this.osc(type, midi(note), t, dur, this.env(t, gain, 0.005, dur, this.fxBus), glide ? midi(glide) : undefined);
  }

  /** A player joined the lobby. */
  join() {
    this.fx((t) => {
      this.tone('sine', 76, t, 0.09, 0.25);
      this.tone('sine', 81, t + 0.07, 0.16, 0.25);
    });
  }
  /** Someone locked in an answer (TV). */
  pop() {
    this.fx((t) => this.tone('sine', 84, t, 0.07, 0.3, 91));
  }
  /** Phone button tap. */
  tap() {
    this.fx((t) => this.tone('triangle', 79, t, 0.06, 0.4));
  }
  /** "3, 2, 1" beeps before the first question; `go` is the higher final one. */
  countdown(go = false) {
    this.fx((t) => this.tone('square', go ? 84 : 72, t, go ? 0.35 : 0.14, 0.3));
  }
  /** Game starting whoosh. */
  start() {
    this.fx((t) => {
      const f = this.ctx!.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(5000, t + 0.6);
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noise;
      src.connect(f).connect(this.env(t, 0.35, 0.3, 0.35, this.fxBus));
      src.start(t);
      src.stop(t + 0.8);
    });
  }
  /** Clock tick for the last seconds; `urgent` for the final ones. */
  tick(urgent = false) {
    this.fx((t) => {
      this.osc('sine', urgent ? 1760 : 1320, t, 0.05, this.env(t, urgent ? 0.8 : 0.6, 0.001, 0.05, this.fxBus));
    });
  }
  /** Time ran out before everyone answered. */
  timeUp() {
    this.fx((t) => {
      [67, 66, 65].forEach((n, i) => this.tone('sawtooth', n, t + i * 0.2, 0.18, 0.22));
      this.tone('sawtooth', 64, t + 0.6, 0.6, 0.22, 62);
    });
  }
  /** Everyone answered before the timer. */
  allAnswered() {
    this.fx((t) => [72, 76, 79].forEach((n, i) => this.tone('triangle', n, t + i * 0.06, 0.15, 0.2)));
  }
  /** Correct answer revealed (TV). */
  reveal() {
    this.fx((t) => {
      [72, 76, 79, 84].forEach((n, i) => {
        this.tone('sine', n, t + i * 0.08, 0.6, 0.18);
        this.tone('triangle', n + 12, t + i * 0.08, 0.25, 0.05);
      });
    });
  }
  correct() {
    this.fx((t) => {
      this.tone('triangle', 79, t, 0.12, 0.3);
      this.tone('triangle', 84, t + 0.1, 0.35, 0.3);
    });
  }
  wrong() {
    this.fx((t) => {
      this.tone('square', 52, t, 0.16, 0.25);
      this.tone('square', 47, t + 0.15, 0.35, 0.25);
    });
  }
  /** Final results fanfare. */
  fanfare() {
    this.fx((t) => {
      const brass = (notes: number[], at: number, dur: number) =>
        notes.forEach((n) => {
          const f = this.ctx!.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.setValueAtTime(800, at);
          f.frequency.linearRampToValueAtTime(3000, at + 0.08);
          f.connect(this.env(at, 0.12, 0.02, dur, this.fxBus));
          this.osc('sawtooth', midi(n), at, dur, f);
        });
      brass([67, 72], t, 0.14);
      brass([67, 72], t + 0.16, 0.14);
      brass([67, 72], t + 0.32, 0.14);
      brass([64, 67, 72, 76], t + 0.5, 0.35);
      brass([65, 69, 74], t + 0.9, 0.25);
      brass([67, 72, 76, 79], t + 1.2, 1.2);
      // Cymbal swell.
      this.noiseHit(t + 1.2, 1.2, 'highpass', 5000, 0.12, this.fxBus);
    });
  }
}

export const sound = new Sound();

// Exposed for automated browser checks.
if (typeof window !== 'undefined') (window as unknown as { __brainlahSound?: Sound }).__brainlahSound = sound;
