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

// ───────────── sound: see audio.ts ─────────────

export { sfx, music, useMuted, useMusicOn, type MusicMode } from './audio';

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
