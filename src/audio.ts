// Sound for the game: short effects for everyone, background music for the projector (host) only.
// Everything is synthesised with Web Audio, so there are no audio files to load or license.
import { useSyncExternalStore } from 'react';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

const readFlag = (key: string, fallback: boolean) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
};
const writeFlag = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
};

let muted = readFlag('dat:muted', false);
let musicOn = readFlag('dat:music', true);
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

const MUSIC_LEVEL = 0.5;

function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** One enveloped oscillator note. `at` is an absolute AudioContext time. */
function voice(
  out: AudioNode,
  at: number,
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  opts: { attack?: number; glideFrom?: number; vibrato?: number; filter?: number; sustain?: boolean } = {},
) {
  const a = ctx!;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  if (opts.glideFrom) {
    o.frequency.setValueAtTime(opts.glideFrom, at);
    o.frequency.exponentialRampToValueAtTime(freq, at + 0.09);
  } else o.frequency.setValueAtTime(freq, at);
  if (opts.vibrato) {
    const lfo = a.createOscillator();
    const lg = a.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.value = freq * opts.vibrato;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(at + 0.12);
    lfo.stop(at + dur + 0.05);
  }
  const attack = opts.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  // sustained notes (pads, held melody notes) hold their level and release over the last 40%
  if (opts.sustain) g.gain.setValueAtTime(gain, at + Math.max(attack, dur * 0.6));
  g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, dur));
  let node: AudioNode = o;
  if (opts.filter) {
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = opts.filter;
    node = o.connect(f);
  }
  node.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.05);
}

/** Filtered noise burst: snare, hi-hat, paper rustle. */
function noise(out: AudioNode, at: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1) {
  const a = ctx!;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

function kick(out: AudioNode, at: number, gain = 0.5) {
  const a = ctx!;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(130, at);
  o.frequency.exponentialRampToValueAtTime(42, at + 0.14);
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + 0.25);
}

// ───────────── effects ─────────────

function fx(play: (a: AudioContext, out: AudioNode, t: number) => void, delay = 0) {
  if (muted) return;
  const a = ac();
  if (!a || !sfxBus) return;
  play(a, sfxBus, a.currentTime + 0.005 + delay);
}

const tone = (freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, delay = 0) =>
  fx((_, out, t) => voice(out, t, freq, dur, type, gain), delay);

export const sfx = {
  unlock: () => {
    ac();
  },
  /** quiet clock tick (last seconds of a question or of the round) */
  tick: (high = false) => tone(high ? 1320 : 990, 0.05, 'square', high ? 0.05 : 0.03),
  stamp: () => fx((_, out, t) => kick(out, t, 0.45)),
  select: () => tone(520, 0.08, 'triangle', 0.06),
  /** a card is picked up: paper rustle + small chime in the card's colour */
  card: (tier: 1 | 2 | 3) =>
    fx((_, out, t) => {
      noise(out, t, 0.12, 0.22, 'bandpass', 3200, 0.8);
      const base = tier === 3 ? 76 : tier === 2 ? 72 : 67;
      voice(out, t + 0.03, midi(base), 0.18, 'triangle', 0.06);
      voice(out, t + 0.09, midi(base + 7), 0.26, 'triangle', 0.05);
    }),
  correct: () =>
    fx((_, out, t) => {
      [72, 76, 79].forEach((n, i) => voice(out, t + i * 0.09, midi(n), 0.28, 'triangle', 0.08));
      voice(out, t + 0.27, midi(84), 0.5, 'sine', 0.05);
    }),
  wrong: () =>
    fx((_, out, t) => {
      voice(out, t, 220, 0.2, 'sawtooth', 0.04, { filter: 1400 });
      voice(out, t + 0.15, 185, 0.32, 'sawtooth', 0.04, { filter: 1200 });
    }),
  reveal: () =>
    fx((_, out, t) => {
      kick(out, t, 0.4);
      voice(out, t + 0.05, midi(67), 0.35, 'sine', 0.05);
    }),
  /** countdown beep: 3, 2, 1 — then `go` */
  count: () => tone(midi(69), 0.14, 'square', 0.05),
  go: () =>
    fx((_, out, t) => {
      kick(out, t, 0.5);
      [62, 69, 74].forEach((n) => voice(out, t, midi(n), 0.55, 'sawtooth', 0.035, { filter: 2400 }));
    }),
  slow: () => {
    tone(300, 0.35, 'sine', 0.06);
    tone(200, 0.45, 'sine', 0.06, 0.12);
  },
  splat: () =>
    fx((_, out, t) => {
      kick(out, t, 0.35);
      noise(out, t, 0.25, 0.25, 'lowpass', 900);
    }),
  whoosh: () =>
    fx((_, out, t) => {
      noise(out, t, 0.3, 0.12, 'bandpass', 1800, 0.6);
      [500, 700, 950].forEach((f, i) => voice(out, t + i * 0.05, f, 0.12, 'triangle', 0.05));
    }),
  alarm: () => {
    [880, 660, 880, 660].forEach((f, i) => tone(f, 0.16, 'square', 0.035, i * 0.18));
  },
  fanfare: () =>
    fx((_, out, t) => {
      kick(out, t, 0.5);
      [60, 64, 67, 72].forEach((n, i) => voice(out, t + i * 0.14, midi(n), 0.38, 'triangle', 0.08));
      [60, 64, 67, 72].forEach((n) => voice(out, t + 0.6, midi(n), 1.2, 'sawtooth', 0.025, { filter: 2600, attack: 0.04 }));
      noise(out, t + 0.6, 1.0, 0.08, 'highpass', 6000);
    }),
};

// ───────────── background music (host / projector only) ─────────────

export type MusicMode = 'off' | 'lobby' | 'play' | 'climax' | 'finale';

type Song = {
  bpm: number;
  /** semitone shift applied to every note */
  key: number;
  /** one chord per bar: [bass root, ...pad notes] as MIDI numbers */
  chords: number[][];
  /** melody: per bar, [eighth-step, midi, length in eighths] */
  melody: [number, number, number][][];
  /** play the melody on these 4-bar phrases (index in the loop of phrases) */
  melodyEvery: number;
  drums: 'brush' | 'march' | 'drive' | 'light';
  bass: 'half' | 'march' | 'drive';
};

// D minor pentatonic feel (D F G A C), progression i – VI – III – VII.
const MINOR = [
  [38, 62, 65, 69],
  [34, 58, 62, 65],
  [41, 60, 65, 69],
  [36, 60, 64, 67],
  [38, 62, 65, 69],
  [41, 60, 65, 69],
  [36, 60, 64, 67],
  [33, 61, 64, 69],
];
const MINOR_TUNE: [number, number, number][][] = [
  [[0, 74, 2], [2, 77, 1], [3, 79, 1], [4, 81, 3]],
  [[0, 79, 2], [2, 77, 2], [4, 74, 4]],
  [[0, 72, 2], [2, 74, 1], [3, 77, 1], [4, 79, 2], [6, 77, 2]],
  [[0, 76, 3], [4, 74, 4]],
  [[0, 81, 2], [2, 79, 1], [3, 81, 1], [4, 84, 3]],
  [[0, 81, 2], [2, 79, 2], [4, 77, 4]],
  [[0, 76, 2], [2, 77, 2], [4, 79, 2], [6, 76, 2]],
  [[0, 73, 3], [4, 69, 4]],
];
// D major for the podium: I – IV – I – V.
const MAJOR = [
  [38, 62, 66, 69],
  [43, 62, 67, 71],
  [38, 62, 66, 69],
  [45, 61, 64, 69],
];
const MAJOR_TUNE: [number, number, number][][] = [
  [[0, 74, 2], [2, 76, 1], [3, 78, 1], [4, 81, 4]],
  [[0, 83, 2], [2, 81, 2], [4, 79, 4]],
  [[0, 78, 2], [2, 81, 2], [4, 86, 3]],
  [[0, 85, 2], [2, 83, 2], [4, 81, 4]],
];

const SONGS: Record<Exclude<MusicMode, 'off'>, Song> = {
  lobby: { bpm: 84, key: 0, chords: MINOR, melody: MINOR_TUNE, melodyEvery: 2, drums: 'brush', bass: 'half' },
  play: { bpm: 108, key: 0, chords: MINOR, melody: MINOR_TUNE, melodyEvery: 2, drums: 'march', bass: 'march' },
  climax: { bpm: 128, key: 2, chords: MINOR, melody: MINOR_TUNE, melodyEvery: 1, drums: 'drive', bass: 'drive' },
  finale: { bpm: 96, key: 0, chords: MAJOR, melody: MAJOR_TUNE, melodyEvery: 1, drums: 'light', bass: 'half' },
};

let mode: MusicMode = 'off';
let song: Song | null = null;
let step = 0;
let nextAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let ducked = false;
let switchTimer: ReturnType<typeof setTimeout> | null = null;

const musicAudible = () => musicOn && !muted && mode !== 'off';

function setMusicLevel(fade = 0.6) {
  if (!ctx || !musicBus) return;
  const target = musicAudible() ? MUSIC_LEVEL * (ducked ? 0.3 : 1) : 0;
  const t = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(t);
  musicBus.gain.setValueAtTime(musicBus.gain.value, t);
  musicBus.gain.linearRampToValueAtTime(target, t + fade);
}

function playStep(s: Song, at: number, n: number) {
  const out = musicBus!;
  const beat = 60 / s.bpm / 2; // one eighth note
  const bar = Math.floor(n / 8);
  const pos = n % 8;
  const chord = s.chords[bar % s.chords.length].map((m) => m + s.key);
  const [root, ...pad] = chord;

  // pad: soft chord at the start of every bar
  if (pos === 0) pad.forEach((m) => voice(out, at, midi(m), beat * 8, 'triangle', 0.026, { attack: 0.3, filter: 1600, sustain: true }));

  // bass
  if (s.bass === 'half' && (pos === 0 || pos === 4)) voice(out, at, midi(root), beat * 3.5, 'sine', 0.1, { attack: 0.02, sustain: true });
  if (s.bass === 'march') {
    const pattern = [0, 0, 7, 0, 0, 0, 7, 12];
    voice(out, at, midi(root + pattern[pos]), beat * 0.9, 'triangle', 0.18, { filter: 900 });
  }
  if (s.bass === 'drive') voice(out, at, midi(root + (pos % 2 ? 12 : 0)), beat * 0.8, 'sawtooth', 0.09, { filter: 700 });

  // drums
  const fill = bar % 8 === 7 && pos >= 4;
  switch (s.drums) {
    case 'brush':
      if (pos === 2 || pos === 6) noise(out, at, 0.18, 0.05, 'bandpass', 2500, 0.7);
      break;
    case 'light':
      if (pos === 0) kick(out, at, 0.25);
      if (pos % 2 === 1) noise(out, at, 0.05, 0.04, 'highpass', 7000);
      break;
    case 'march':
      if (pos === 0 || pos === 4) kick(out, at, 0.4);
      if (pos === 2 || pos === 6) noise(out, at, 0.14, 0.13, 'bandpass', 1900, 1.2);
      if (pos % 2 === 1) noise(out, at, 0.04, 0.025, 'highpass', 7000);
      if (fill) noise(out, at + beat / 2, 0.08, 0.09, 'bandpass', 2100, 1.2);
      break;
    case 'drive':
      if (pos % 2 === 0) kick(out, at, 0.45);
      if (pos === 2 || pos === 6) noise(out, at, 0.15, 0.15, 'bandpass', 1900, 1.2);
      noise(out, at, 0.03, 0.03, 'highpass', 8000);
      noise(out, at + beat / 2, 0.03, 0.02, 'highpass', 8000);
      if (fill) noise(out, at + beat / 2, 0.08, 0.1, 'bandpass', 2100, 1.2);
      break;
  }

  // melody, on alternate 4-bar phrases (every phrase in the climax and the finale)
  const phrase = Math.floor(bar / 4);
  if (phrase % s.melodyEvery === s.melodyEvery - 1 || s.melodyEvery === 1) {
    const line = s.melody[bar % s.melody.length];
    for (const [st, m, len] of line) {
      if (st !== pos) continue;
      const f = midi(m + s.key);
      voice(out, at, f, beat * len * 0.95, 'sine', 0.12, { attack: 0.02, glideFrom: f * 0.94, vibrato: 0.012, sustain: len >= 3 });
      voice(out, at, f * 2, beat * len * 0.5, 'triangle', 0.02, { attack: 0.02 });
    }
  }
}

function scheduler() {
  if (!ctx || !song) return;
  const s = song;
  const beat = 60 / s.bpm / 2;
  // schedule a little ahead so timer jitter does not make the beat stumble
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.15) {
    if (musicAudible()) playStep(s, nextAt, step);
    step++;
    nextAt += beat;
  }
}

function startLoop() {
  if (timer) return;
  timer = setInterval(scheduler, 40);
}
function stopLoop() {
  if (timer) clearInterval(timer);
  timer = null;
}

export const music = {
  /** Switch the background track. A change fades out, then starts the new track from its first bar. */
  set(next: MusicMode, delayMs = 0) {
    if (next === mode && !switchTimer) return;
    if (switchTimer) clearTimeout(switchTimer);
    const a = ac();
    if (!a) return;
    const wasPlaying = mode !== 'off';
    mode = next;
    setMusicLevel(0.35);
    switchTimer = setTimeout(
      () => {
        switchTimer = null;
        if (mode === 'off') {
          stopLoop();
          song = null;
          return;
        }
        song = SONGS[mode];
        step = 0;
        nextAt = a.currentTime + 0.05;
        startLoop();
        setMusicLevel(1.2);
      },
      (wasPlaying ? 400 : 0) + delayMs,
    );
  },
  current: () => mode,
  /** quieter while the round is paused */
  duck(on: boolean) {
    if (ducked === on) return;
    ducked = on;
    setMusicLevel(0.5);
  },
};

// ───────────── toggles ─────────────

export function useMuted(): [boolean, () => void] {
  const m = useSyncExternalStore(subscribe, () => muted);
  return [
    m,
    () => {
      muted = !muted;
      writeFlag('dat:muted', muted);
      ac();
      if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
      setMusicLevel(0.3);
      notify();
      if (!muted) sfx.select();
    },
  ];
}

export function useMusicOn(): [boolean, () => void] {
  const m = useSyncExternalStore(subscribe, () => musicOn);
  return [
    m,
    () => {
      musicOn = !musicOn;
      writeFlag('dat:music', musicOn);
      ac();
      setMusicLevel(0.6);
      notify();
    },
  ];
}

// Test hook for automated checks (only with ?debug in the URL).
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __datAudio: unknown }).__datAudio = { music, sfx };
}
