import { io, type Socket } from 'socket.io-client';
import { useEffect, useState, useSyncExternalStore } from 'react';

// ───────────── socket ─────────────

export const socket: Socket = io({
  transports: ['websocket', 'polling'],
  reconnectionDelay: 500,
  reconnectionDelayMax: 3000,
  timeout: 10000,
});

export interface AckRes {
  ok: boolean;
  error?: string;
  [k: string]: unknown;
}

/** emit with acknowledgement + timeout. Retries once if the socket is reconnecting. */
export function call<T extends AckRes = AckRes>(event: string, payload: unknown, timeoutMs = 6000): Promise<T> {
  return new Promise((resolve) => {
    socket.timeout(timeoutMs).emit(event, payload, (err: unknown, res: T) => {
      if (err) resolve({ ok: false, error: 'Mất kết nối tới máy chủ, đang thử lại…' } as T);
      else resolve(res ?? ({ ok: false, error: 'Không có phản hồi.' } as T));
    });
  });
}

/** Connection status as a React hook. */
let connected = socket.connected;
const connListeners = new Set<() => void>();
socket.on('connect', () => {
  connected = true;
  connListeners.forEach((f) => f());
});
socket.on('disconnect', () => {
  connected = false;
  connListeners.forEach((f) => f());
});
export function useConnected() {
  return useSyncExternalStore(
    (cb) => {
      connListeners.add(cb);
      return () => connListeners.delete(cb);
    },
    () => connected,
  );
}

// ───────────── clock (server offset) ─────────────

let offset = 0; // serverNow - Date.now()
export function syncClock(serverNow: number) {
  const o = serverNow - Date.now();
  // Smooth to avoid jitter; first sample wins outright.
  offset = offset === 0 ? o : offset * 0.7 + o * 0.3;
}
export const serverNow = () => Date.now() + offset;

/** Remaining ms until `target` (server clock), ticking every 100ms. Frozen when `frozenMs` given. */
export function useRemaining(target: number | undefined, frozenMs?: number): number {
  const [, force] = useState(0);
  useEffect(() => {
    if (target === undefined || frozenMs !== undefined) return;
    const id = setInterval(() => force((x) => x + 1), 100);
    return () => clearInterval(id);
  }, [target, frozenMs]);
  if (frozenMs !== undefined) return frozenMs;
  if (target === undefined) return 0;
  return Math.max(0, target - serverNow());
}

// ───────────── sound (WebAudio synth, no assets) ─────────────

let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem('dat:muted') === '1';
  } catch {
    return false;
  }
})();
const muteListeners = new Set<() => void>();

function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.08, delay = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function thump(delay = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + 0.2);
}

export const sfx = {
  unlock: () => ac(),
  tick: () => tone(880, 0.05, 'square', 0.025),
  stamp: () => thump(),
  select: () => tone(520, 0.08, 'triangle', 0.06),
  correct: () => {
    tone(523, 0.14, 'triangle', 0.08);
    tone(659, 0.14, 'triangle', 0.08, 0.1);
    tone(784, 0.28, 'triangle', 0.08, 0.2);
  },
  wrong: () => {
    tone(220, 0.2, 'sawtooth', 0.04);
    tone(185, 0.3, 'sawtooth', 0.04, 0.15);
  },
  reveal: () => {
    thump();
    tone(392, 0.3, 'sine', 0.05, 0.05);
  },
  slow: () => {
    tone(300, 0.35, 'sine', 0.06);
    tone(200, 0.45, 'sine', 0.06, 0.12);
  },
  splat: () => {
    thump();
    tone(120, 0.25, 'sawtooth', 0.04, 0.03);
  },
  whoosh: () => {
    [500, 700, 950].forEach((f, i) => tone(f, 0.12, 'triangle', 0.05, i * 0.05));
  },
  alarm: () => {
    [880, 660, 880, 660].forEach((f, i) => tone(f, 0.16, 'square', 0.035, i * 0.18));
  },
  fanfare: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, i * 0.14));
    tone(1047, 0.8, 'sine', 0.05, 0.6);
  },
};

export function useMuted(): [boolean, () => void] {
  const m = useSyncExternalStore(
    (cb) => {
      muteListeners.add(cb);
      return () => muteListeners.delete(cb);
    },
    () => muted,
  );
  return [
    m,
    () => {
      muted = !muted;
      try {
        localStorage.setItem('dat:muted', muted ? '1' : '0');
      } catch {
        /* storage unavailable */
      }
      muteListeners.forEach((f) => f());
      if (!muted) sfx.select();
    },
  ];
}

// ───────────── storage helpers ─────────────

export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
export const TYPE_LABEL: Record<string, string> = {
  mc: 'Giải mã tư liệu',
  stamp: 'Đóng dấu hồ sơ',
  stance: 'Kiên định hay linh hoạt',
};
export const TIER_COLOR = { 1: '#3f6b4a', 2: '#b07d22', 3: '#8c302e' } as const;
export const TIER_LABEL = { 1: 'Thẻ xanh', 2: 'Thẻ vàng', 3: 'Thẻ đỏ' } as const;

/** Clamp to [0, max]; formats ms as m:ss */
export function fmtClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
