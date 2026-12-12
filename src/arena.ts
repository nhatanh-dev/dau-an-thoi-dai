// Client-side game store (high-frequency data lives outside React) and the canvas renderer.
import { useSyncExternalStore } from 'react';
import type { Hazards, MeState, Orb, RoomState, RosterEntry, Snapshot } from '../shared/types';
import { HAZARD, ORB_ARM_MS, ORB_R, PLAYER_COLORS, PLAYER_R, WORLD, type World, orbPos } from '../shared/arena';
import { serverNow, socket, syncClock, TIER_COLOR } from './lib';

// ───────────── store ─────────────

interface Store {
  state?: RoomState;
  me?: MeState;
  roster: Map<number, RosterEntry>;
  orbs: Orb[];
  hazards: Hazards;
  snaps: Snapshot[];
  /** anchor to extrapolate game time between snapshots */
  anchor: { g: number; t: number; running: boolean };
}

export const store: Store = {
  roster: new Map(),
  orbs: [],
  hazards: { patrols: [], puddles: [], boosts: [] },
  snaps: [],
  anchor: { g: 0, t: 0, running: false },
};

const listeners = new Set<() => void>();
let version = 0;
const bump = () => {
  version++;
  listeners.forEach((f) => f());
};
/** Re-render on low-frequency store changes (state, roster). */
export function useStoreVersion() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
  );
}

socket.on('state', (s: RoomState) => {
  syncClock(s.serverNow);
  store.state = s;
  store.anchor = { g: s.gameTime, t: s.serverNow, running: s.phase === 'playing' && !s.paused };
  bump();
});
socket.on('me', (m: MeState) => {
  store.me = m;
});
socket.on('roster', (list: RosterEntry[]) => {
  store.roster = new Map(list.map((r) => [r.idx, r]));
  bump();
});
socket.on('orbs', (list: Orb[]) => {
  store.orbs = list;
});
socket.on('hz', (h: Hazards) => {
  store.hazards = h;
});
socket.on('snap', (s: Snapshot) => {
  store.snaps.push(s);
  if (store.snaps.length > 4) store.snaps.shift();
  const running = store.state?.phase === 'playing' && !store.state.paused;
  store.anchor = { g: s.g, t: s.t, running };
});

export const worldNow = (): World => store.state?.world ?? WORLD;

/** Current game time (ms of active play) estimated on the client. */
export function gameNow(): number {
  const a = store.anchor;
  return a.running ? a.g + Math.max(0, serverNow() - a.t) : a.g;
}

export interface PlayerPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  flags: number;
}

/** Interpolated positions (and direction of motion) of all players ~120 ms in the past. */
export function interpolatedPlayers(): Map<number, PlayerPose> {
  const out = new Map<number, PlayerPose>();
  const snaps = store.snaps;
  if (snaps.length === 0) return out;
  const renderT = serverNow() - 120;
  let a = snaps[snaps.length - 1];
  let b = a;
  for (let i = snaps.length - 1; i > 0; i--) {
    a = snaps[i - 1];
    b = snaps[i];
    if (snaps[i - 1].t <= renderT) break;
  }
  const span = b.t - a.t;
  const k = span > 0 ? Math.min(1, Math.max(0, (renderT - a.t) / span)) : 1;
  const prev = new Map<number, [number, number]>();
  for (let i = 0; i < a.p.length; i += 4) prev.set(a.p[i], [a.p[i + 1], a.p[i + 2]]);
  for (let i = 0; i < b.p.length; i += 4) {
    const idx = b.p[i];
    const pa = prev.get(idx);
    const bx = b.p[i + 1];
    const by = b.p[i + 2];
    const x = pa ? pa[0] + (bx - pa[0]) * k : bx;
    const y = pa ? pa[1] + (by - pa[1]) * k : by;
    const vx = pa && span > 0 ? ((bx - pa[0]) / span) * 1000 : 0;
    const vy = pa && span > 0 ? ((by - pa[1]) / span) * 1000 : 0;
    out.set(idx, { x, y, vx, vy, flags: b.p[i + 3] });
  }
  return out;
}

// ───────────── avatars ─────────────

export interface AvatarState {
  /** seconds, for animation */
  t: number;
  vx: number;
  vy: number;
  flags: number;
  seed: number;
}

/** Draws one round character (with face, accessory and status effects) centred at x,y. */
export function drawAvatar(ctx: CanvasRenderingContext2D, x: number, y: number, avatar: number, color: string, s: AvatarState, r = PLAYER_R) {
  const speed = Math.hypot(s.vx, s.vy);
  const moving = speed > 25;
  const dirx = moving ? s.vx / speed : 0;
  const diry = moving ? s.vy / speed : 0.15;
  const t = s.t + s.seed * 0.37;
  const stunned = (s.flags & 2) !== 0;
  const slowed = (s.flags & 8) !== 0;
  const blind = (s.flags & 16) !== 0;
  const boosted = (s.flags & 32) !== 0;
  const bob = moving ? Math.abs(Math.sin(t * (boosted ? 20 : slowed ? 7 : 13))) * -3 : Math.sin(t * 2.4) * 0.8;
  const squash = moving ? 1 + Math.sin(t * 26) * 0.045 : 1 + Math.sin(t * 2.4) * 0.02;

  ctx.save();
  ctx.translate(x, y + bob);

  // speed lines (boost)
  if (boosted && moving) {
    ctx.strokeStyle = 'rgba(176,125,34,0.8)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const ox = -dirx * (r + 6) + -diry * i * 9;
      const oy = -diry * (r + 6) + dirx * i * 9;
      const len = 10 + ((t * 40 + i * 7) % 8);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox - dirx * len, oy - diry * len);
      ctx.stroke();
    }
  }
  // shadow
  ctx.fillStyle = 'rgba(36,35,31,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, r - bob * 0.3 + 2, r * 0.8, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(1 / squash, squash);
  // body
  ctx.fillStyle = stunned ? '#8f8a7e' : color;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255,248,236,0.9)';
  ctx.stroke();
  // cheek highlight
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.4, r * 0.35, 0, Math.PI * 2);
  ctx.fill();

  drawAccessoryBack(ctx, avatar, r);

  // eyes
  const ex = r * 0.34;
  const ey = -r * 0.08;
  const blink = (t % 3.6) < 0.12;
  const look = { x: dirx * 2.4, y: diry * 2 };
  if (stunned) {
    ctx.strokeStyle = '#24231f';
    ctx.lineWidth = 2.2;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * ex - 3.5, ey - 3.5);
      ctx.lineTo(sx * ex + 3.5, ey + 3.5);
      ctx.moveTo(sx * ex + 3.5, ey - 3.5);
      ctx.lineTo(sx * ex - 3.5, ey + 3.5);
      ctx.stroke();
    }
  } else if (blink) {
    ctx.strokeStyle = '#24231f';
    ctx.lineWidth = 2;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * ex - 4, ey);
      ctx.lineTo(sx * ex + 4, ey);
      ctx.stroke();
    }
  } else {
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.ellipse(sx * ex, ey, 5.2, slowed ? 3.6 : 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#24231f';
      ctx.beginPath();
      ctx.arc(sx * ex + look.x, ey + look.y + (slowed ? 0.8 : 0), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // mouth
  ctx.strokeStyle = '#24231f';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (boosted) {
    ctx.fillStyle = '#24231f';
    ctx.arc(0, r * 0.36, 4.5, 0, Math.PI);
    ctx.fill();
  } else if (slowed || stunned) {
    ctx.moveTo(-5, r * 0.45);
    ctx.quadraticCurveTo(-2.5, r * 0.36, 0, r * 0.45);
    ctx.quadraticCurveTo(2.5, r * 0.54, 5, r * 0.45);
    ctx.stroke();
  } else {
    ctx.arc(0, r * 0.3, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  drawAccessoryFront(ctx, avatar, r, dirx, t);

  // ink on the face
  if (blind) {
    ctx.fillStyle = 'rgba(28,36,51,0.85)';
    for (const [bx, by, br] of [[-6, -3, 7], [5, -5, 6], [1, 4, 5], [9, 3, 3.5]] as const) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // status above the head
  if (stunned) {
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + (i * Math.PI * 2) / 3;
      drawStar(ctx, Math.cos(a) * 15, -r - 8 + Math.sin(a) * 5, 4, '#c3a36a');
    }
  } else if (slowed) {
    ctx.strokeStyle = '#2f4858';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 4; a += 0.3) {
      const rr = 1 + a * 1.1;
      const px = Math.cos(a + t * 3) * rr;
      const py = -r - 12 + Math.sin(a + t * 3) * rr * 0.6;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** Parts drawn behind the face (hair, scarf back…). */
function drawAccessoryBack(ctx: CanvasRenderingContext2D, avatar: number, r: number) {
  if (avatar === 7) {
    // Phụ nữ: dark hair cap
    ctx.fillStyle = '#2a211b';
    ctx.beginPath();
    ctx.arc(0, -2, r * 0.98, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(0, -r * 0.35, -r * 0.98 * Math.cos(Math.PI * 0.05), -2 - r * 0.98 * Math.sin(Math.PI * 0.05));
    ctx.fill();
  }
}

/** Hats, glasses and other identifying details. */
function drawAccessoryFront(ctx: CanvasRenderingContext2D, avatar: number, r: number, dirx: number, t: number) {
  const ink = '#24231f';
  switch (avatar) {
    case 0: {
      // Công nhân: flat cap with a brim toward the facing side
      ctx.fillStyle = '#3b3a35';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.62, r * 0.95, r * 0.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const side = dirx < -0.2 ? -1 : 1;
      ctx.ellipse(side * r * 0.55, -r * 0.62, r * 0.6, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 1: {
      // Nông dân: nón lá
      ctx.fillStyle = '#d8b56b';
      ctx.strokeStyle = '#9c7b39';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 1.35, -r * 0.5);
      ctx.lineTo(0, -r * 1.75);
      ctx.lineTo(r * 1.35, -r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (const k of [0.45, 0.75]) {
        ctx.moveTo(-r * 1.35 * k, -r * 0.5 - (1 - k) * 0.01 - r * 1.25 * (1 - k));
        ctx.lineTo(r * 1.35 * k, -r * 0.5 - r * 1.25 * (1 - k));
      }
      ctx.stroke();
      break;
    }
    case 2: {
      // Trí thức: round glasses
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      const ex = r * 0.34;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * ex, -r * 0.08, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-ex + 7, -r * 0.1);
      ctx.lineTo(ex - 7, -r * 0.1);
      ctx.stroke();
      // side part hair
      ctx.fillStyle = '#2a211b';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, -r * 0.82, r * 0.7, r * 0.3, -0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 3: {
      // Nhà báo: light felt hat (kept clearly different from the black patrol fedora)
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.72, r * 1.25, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.72);
      ctx.lineTo(-r * 0.5, -r * 1.45);
      ctx.quadraticCurveTo(0, -r * 1.25, r * 0.5, -r * 1.45);
      ctx.lineTo(r * 0.62, -r * 0.72);
      ctx.fill();
      ctx.fillStyle = '#f1e5cd';
      ctx.fillRect(-r * 0.6, -r * 0.95, r * 1.2, r * 0.18);
      // press card
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(r * 0.32, -r * 1.12, r * 0.32, r * 0.2);
      break;
    }
    case 4: {
      // Học sinh: beret
      ctx.fillStyle = '#2f4858';
      ctx.beginPath();
      ctx.ellipse(-r * 0.12, -r * 0.8, r * 0.95, r * 0.36, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.05, -r * 1.15, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 5: {
      // Tiểu thương: khăn vấn (wrapped head scarf)
      ctx.strokeStyle = '#7a2a28';
      ctx.lineWidth = r * 0.32;
      ctx.beginPath();
      ctx.arc(0, r * 0.15, r * 0.98, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,236,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, r * 0.15, r * 0.98, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
    case 6: {
      // Thợ mỏ: helmet with a lamp
      ctx.fillStyle = '#b07d22';
      ctx.beginPath();
      ctx.arc(0, -r * 0.45, r * 0.95, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-r * 1.1, -r * 0.5, r * 2.2, r * 0.18);
      const glow = 0.55 + 0.45 * Math.sin(t * 5);
      ctx.fillStyle = `rgba(255,224,130,${0.35 * glow})`;
      ctx.beginPath();
      ctx.arc(0, -r * 0.95, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9a6';
      ctx.beginPath();
      ctx.arc(0, -r * 0.95, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 7: {
      // Phụ nữ: hair bun
      ctx.fillStyle = '#2a211b';
      ctx.beginPath();
      ctx.arc(0, -r * 1.05, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c3a36a';
      ctx.fillRect(-r * 0.45, -r * 1.08, r * 0.9, r * 0.08);
      break;
    }
  }
}

// ───────────── renderer ─────────────

export interface Camera {
  cx: number;
  cy: number;
  scale: number;
}

export interface DrawOptions {
  selfIdx?: number;
  self?: { x: number; y: number; vx: number; vy: number; flags: number };
  showAllNames?: boolean;
  medals?: Map<number, number>; // idx -> rank 1..3
  named?: Set<number>; // always label these players
  hideOrbs?: boolean;
  /** viewer is blinded by ink: cards are not drawn */
  blind?: boolean;
}

const TIER_GLYPH = { 1: '100', 2: '200', 3: '300' } as const;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPuddle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, seed: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#1c2433';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = seed * 1.7 + i * 0.9;
    const d = r * (0.45 + ((seed * 13 + i * 7) % 10) / 30);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.22 + ((i * 3 + seed) % 5) / 40), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    const a = seed + i * 1.6;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05, 4 + (i % 3) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.25, r * 0.1, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawPatrol(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number, t: number) {
  const r = HAZARD.patrolR;
  const sp = Math.hypot(vx, vy) || 1;
  const dx = vx / sp;
  const dy = vy / sp;
  // searchlight cone
  ctx.save();
  const grad = ctx.createRadialGradient(x, y, r, x + dx * 110, y + dy * 110, 10);
  grad.addColorStop(0, 'rgba(255,230,150,0.28)');
  grad.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  const ang = Math.atan2(dy, dx);
  ctx.moveTo(x, y);
  ctx.arc(x, y, 130, ang - 0.38, ang + 0.38);
  ctx.closePath();
  ctx.fill();
  // body
  ctx.translate(x, y + Math.sin(t * 9) * 1.5);
  ctx.fillStyle = 'rgba(36,35,31,0.2)';
  ctx.beginPath();
  ctx.ellipse(0, r + 2, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1c19';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8c302e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // narrow eyes
  ctx.fillStyle = '#fffaf0';
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 8 + dx * 2.5, -2 + dy * 2, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // fedora
  ctx.fillStyle = '#0f0e0c';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.7, r * 1.25, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-r * 0.55, -r * 1.35, r * 1.1, r * 0.65);
  ctx.restore();
}

export function drawBoost(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + Math.sin(t * 3 + x) * 3);
  ctx.fillStyle = `rgba(195,163,106,${0.25 + 0.15 * Math.sin(t * 6)})`;
  ctx.beginPath();
  ctx.arc(0, 0, HAZARD.boostR + 10, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(-0.35 + i * 0.3);
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#24231f';
    ctx.lineWidth = 1;
    ctx.fillRect(-11, -14 + i * 2, 22, 28);
    ctx.strokeRect(-11, -14 + i * 2, 22, 28);
    ctx.fillStyle = '#8c302e';
    ctx.fillRect(-8, -10 + i * 2, 16, 4);
    ctx.fillStyle = 'rgba(36,35,31,0.5)';
    for (let l = 0; l < 3; l++) ctx.fillRect(-8, -3 + i * 2 + l * 5, 16, 1.5);
    ctx.restore();
  }
  ctx.restore();
}


/** One document card (the "?" cards players catch). */
export function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, tier: 1 | 2 | 3, g: number, id: number, alpha = 1) {
  const r = ORB_R[tier];
  const w = r * 1.7;
  const h = r * 2.1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(g / 600 + id) * 0.18);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (tier === 3) {
    const pulse = 0.5 + 0.5 * Math.sin(g / 180 + id);
    ctx.fillStyle = `rgba(140,48,46,${0.12 + 0.18 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  roundRect(ctx, -w / 2, -h / 2, w, h, 5);
  ctx.fillStyle = TIER_COLOR[tier];
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,248,236,0.85)';
  ctx.lineWidth = 2;
  roundRect(ctx, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 3);
  ctx.stroke();
  ctx.fillStyle = '#fff8ec';
  ctx.font = `900 ${Math.round(r * 0.95)}px "Playfair Display", serif`;
  ctx.fillText('?', 0, -r * 0.18);
  ctx.font = `700 ${Math.round(r * 0.42)}px "Be Vietnam Pro", sans-serif`;
  ctx.fillText(TIER_GLYPH[tier], 0, r * 0.62);
  ctx.restore();
}

export function drawArena(ctx: CanvasRenderingContext2D, wPx: number, hPx: number, cam: Camera, opt: DrawOptions) {
  const g = gameNow();
  const W = worldNow();
  const tSec = performance.now() / 1000;
  const { scale } = cam;
  ctx.save();
  ctx.fillStyle = '#d9c7a0';
  ctx.fillRect(0, 0, wPx, hPx);
  ctx.translate(wPx / 2 - cam.cx * scale, hPx / 2 - cam.cy * scale);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // floor
  ctx.fillStyle = '#f6edd9';
  ctx.fillRect(0, 0, W.w, W.h);
  ctx.strokeStyle = 'rgba(36,35,31,0.07)';
  ctx.lineWidth = 1 / scale;
  ctx.beginPath();
  for (let x = 100; x < W.w; x += 100) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, W.h);
  }
  for (let y = 100; y < W.h; y += 100) {
    ctx.moveTo(0, y);
    ctx.lineTo(W.w, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(36,35,31,0.05)';
  for (const [word, fx] of [['Dân chủ', 0.27], ['Pháp quyền', 0.73]] as const) {
    let size = 150 * (W.w / 1600);
    ctx.font = `900 ${Math.round(size)}px "Playfair Display", serif`;
    const w = ctx.measureText(word).width;
    if (w > W.w * 0.42) size *= (W.w * 0.42) / w;
    ctx.font = `900 ${Math.round(size)}px "Playfair Display", serif`;
    ctx.fillText(word, W.w * fx, W.h * 0.5);
  }
  ctx.strokeStyle = '#24231f';
  ctx.lineWidth = 6;
  ctx.strokeRect(-3, -3, W.w + 6, W.h + 6);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, 10, W.w - 20, W.h - 20);

  const playing = store.state?.phase === 'playing';
  // ink puddles (under everything)
  if (playing) {
    for (const pd of store.hazards.puddles) {
      const fadeIn = Math.min(1, Math.max(0, (g - pd.t0) / 800));
      const fadeOut = Math.min(1, Math.max(0, (pd.t1 - g) / 1200));
      drawPuddle(ctx, pd.x, pd.y, pd.r, 0.85 * Math.min(fadeIn, fadeOut), pd.id);
    }
    for (const b of store.hazards.boosts) drawBoost(ctx, b.x, b.y, tSec, Math.min(1, Math.max(0, (g - b.t0) / 500)));
  }

  // cards
  if (!opt.hideOrbs && !opt.blind) {
    for (const o of store.orbs) {
      const age = g - o.t0;
      if (age < 0) continue;
      const p = orbPos(o, g);
      drawCard(ctx, p.x, p.y, o.tier, g, o.id, 0.25 + 0.75 * Math.min(1, age / ORB_ARM_MS));
    }
  }

  // players
  const players = interpolatedPlayers();
  const nameSize = Math.max(11, 12 / Math.min(1, scale));
  // labels are placed after all avatars, most important first, and skipped when they would overlap one already placed
  const labelQueue: { pose: PlayerPose; label: string; rank: number }[] = [];
  const drawPlayer = (idx: number, pose: PlayerPose, isSelf: boolean) => {
    const entry = store.roster.get(idx);
    if (!entry) return;
    const color = PLAYER_COLORS[entry.color % PLAYER_COLORS.length];
    ctx.save();
    // 4 = offline (faded), 64 = breathing room after a question (pulsing)
    ctx.globalAlpha = pose.flags & 4 ? 0.35 : pose.flags & 64 ? 0.6 + 0.25 * Math.sin(tSec * 12) : 1;
    const medal = opt.medals?.get(idx);
    if (isSelf) {
      ctx.fillStyle = 'rgba(140,48,46,0.16)';
      ctx.beginPath();
      ctx.arc(pose.x, pose.y, PLAYER_R + 15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (medal) {
      ctx.strokeStyle = medal === 1 ? '#c3a36a' : medal === 2 ? '#9a9a9a' : '#a1532a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(pose.x, pose.y, PLAYER_R + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawAvatar(ctx, pose.x, pose.y, entry.avatar ?? 0, color, { t: tSec, vx: pose.vx, vy: pose.vy, flags: pose.flags, seed: idx });
    if (pose.flags & 1) {
      roundRect(ctx, pose.x + PLAYER_R * 0.5, pose.y - PLAYER_R * 2.3, 22, 18, 4);
      ctx.fillStyle = '#24231f';
      ctx.fill();
      ctx.fillStyle = '#f6edd9';
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.fillText('…', pose.x + PLAYER_R * 0.5 + 11, pose.y - PLAYER_R * 2.3 + 8);
    }
    const offline = (pose.flags & 4) !== 0;
    if (isSelf || (!offline && (opt.showAllNames || opt.named?.has(idx) || (opt.named === undefined && players.size <= 24)))) {
      labelQueue.push({ pose, label: isSelf ? 'Bạn' : entry.name, rank: isSelf ? 0 : opt.named?.has(idx) ? 1 : 2 });
    }
    ctx.restore();
  };
  for (const [idx, p] of players) {
    if (idx === opt.selfIdx) continue;
    drawPlayer(idx, p, false);
  }
  if (opt.self && opt.selfIdx !== undefined) drawPlayer(opt.selfIdx, opt.self, true);
  {
    ctx.font = `600 ${nameSize}px "Be Vietnam Pro", sans-serif`;
    const placed: [number, number, number, number][] = [];
    labelQueue.sort((a, b) => a.rank - b.rank);
    for (const { pose, label, rank } of labelQueue) {
      const tw = ctx.measureText(label).width;
      const x0 = pose.x - tw / 2 - 3;
      const y0 = pose.y + PLAYER_R + 5;
      const x1 = x0 + tw + 6;
      const y1 = y0 + nameSize + 4;
      if (rank > 0 && placed.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b)) continue;
      placed.push([x0, y0, x1, y1]);
      ctx.fillStyle = 'rgba(246,237,217,0.85)';
      ctx.fillRect(x0, y0, tw + 6, nameSize + 4);
      ctx.fillStyle = '#24231f';
      ctx.fillText(label, pose.x, pose.y + PLAYER_R + 7 + nameSize / 2);
    }
  }

  // patrols on top so they are always visible
  if (playing) {
    for (const pt of store.hazards.patrols) {
      const a = orbPos(pt, g);
      const b = orbPos(pt, g + 100);
      drawPatrol(ctx, a.x, a.y, b.x - a.x, b.y - a.y, tSec);
    }
  }
  ctx.restore();
}

/** Ink splashes over the whole screen while blinded. */
export function drawInkOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const m = Math.max(w, h);
  const splats: [number, number, number][] = [
    // around the edges, leaving the middle (where you are) visible
    [0.14, 0.3, 0.13],
    [0.8, 0.24, 0.12],
    [0.27, 0.82, 0.11],
    [0.86, 0.8, 0.12],
    [0.5, 0.1, 0.08],
    [0.6, 0.92, 0.07],
  ];
  splats.forEach(([x, y, r], i) => drawPuddle(ctx, x * w, y * h, r * m, 0.9 * Math.min(1, strength), i * 3 + 1));
}

/** Mini map for players (same information for everyone regardless of screen size). */
export function drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number, self: { x: number; y: number } | undefined, view: { x: number; y: number; w: number; h: number } | undefined, blind: boolean) {
  const g = gameNow();
  const W = worldNow();
  const sx = w / W.w;
  const sy = h / W.h;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(246,237,217,0.92)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#24231f';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);
  if (blind) {
    ctx.fillStyle = 'rgba(28,36,51,0.85)';
    ctx.fillRect(0, 0, w, h);
  } else {
    for (const o of store.orbs) {
      if (g - o.t0 < 0) continue;
      const p = orbPos(o, g);
      ctx.fillStyle = TIER_COLOR[o.tier];
      ctx.fillRect(p.x * sx - 2, p.y * sy - 2.5, 4, 5);
    }
    ctx.fillStyle = '#1d1c19';
    for (const pt of store.hazards.patrols) {
      const p = orbPos(pt, g);
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (view) {
    ctx.strokeStyle = blind ? 'rgba(246,237,217,0.6)' : 'rgba(36,35,31,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(view.x * sx, view.y * sy, view.w * sx, view.h * sy);
  }
  if (self) {
    ctx.fillStyle = blind ? '#f6edd9' : '#8c302e';
    ctx.beginPath();
    ctx.arc(self.x * sx, self.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Test hook for automated UI checks (only with ?debug in the URL; exposes nothing that is not already on screen).
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __dat: unknown }).__dat = { store, gameNow, orbPos };
}
