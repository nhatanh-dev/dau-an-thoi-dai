// Arena geometry shared by server (validation) and clients (rendering / prediction).
import type { Orb, Patrol } from './types.js';

export interface World {
  w: number;
  h: number;
}

/** Base map size; grows with the number of players (see worldFor). */
export const WORLD: World = { w: 1600, h: 1000 };
export const PLAYER_SPEED = 270; // world units per second
export const PLAYER_R = 20;
export const ORB_R: Record<1 | 2 | 3, number> = { 1: 26, 2: 24, 3: 22 };
/** Cards become catchable a moment after appearing (fade-in). */
export const ORB_ARM_MS = 700;
const MARGIN = 60;

export const HAZARD = {
  patrolR: 24,
  puddleR: [70, 95] as [number, number],
  boostR: 18,
  slowFactor: 0.5,
  boostFactor: 1.4,
  slowMs: 2500,
  blindMs: 3000,
  boostMs: 4000,
  /** after an effect ends you cannot get the same one again right away */
  immuneMs: 1500,
} as const;

/** Map size for a given head count: same crowd density as ~50 players. */
export function worldFor(players: number): World {
  const k = Math.min(1.5, Math.max(1, Math.sqrt(players / 50)));
  return { w: Math.round(WORLD.w * k), h: Math.round(WORLD.h * k) };
}

/** Position at game time g (ms) of anything moving on a Lissajous path (cards, patrols). */
export function orbPos(o: Pick<Orb, 'cx' | 'cy' | 'ax' | 'ay' | 'wx' | 'wy' | 'px' | 'py' | 't0'>, g: number): { x: number; y: number } {
  const t = (g - o.t0) / 1000;
  return {
    x: o.cx + o.ax * Math.sin(o.wx * t + o.px),
    y: o.cy + o.ay * Math.sin(o.wy * t + o.py),
  };
}

/** Typical linear speed of a card per tier (units/s). Red cards are the fastest. */
const TIER_SPEED: Record<1 | 2 | 3, [number, number]> = {
  1: [55, 85],
  2: [90, 125],
  3: [140, 185],
};

function lissajous(world: World, speedLo: number, speedHi: number, rnd: () => number) {
  const ax = Math.min(120 + rnd() * 380, world.w / 2 - MARGIN - 10);
  const ay = Math.min(80 + rnd() * 260, world.h / 2 - MARGIN - 10);
  const cx = MARGIN + ax + rnd() * (world.w - 2 * (MARGIN + ax));
  const cy = MARGIN + ay + rnd() * (world.h - 2 * (MARGIN + ay));
  const speed = speedLo + rnd() * (speedHi - speedLo);
  const ratio = 0.6 + rnd() * 0.9;
  const wx = speed / Math.hypot(ax, ay * ratio);
  return {
    cx: Math.round(cx),
    cy: Math.round(cy),
    ax: Math.round(ax),
    ay: Math.round(ay),
    wx: +wx.toFixed(4),
    wy: +(wx * ratio).toFixed(4),
    px: +(rnd() * Math.PI * 2).toFixed(3),
    py: +(rnd() * Math.PI * 2).toFixed(3),
  };
}

export function makeOrb(id: number, tier: 1 | 2 | 3, g: number, world: World = WORLD, rnd: () => number = Math.random): Orb {
  const [lo, hi] = TIER_SPEED[tier];
  return { id, tier, ...lissajous(world, lo, hi, rnd), t0: Math.round(g) };
}

export function makePatrol(id: number, g: number, world: World = WORLD, rnd: () => number = Math.random): Patrol {
  return { id, ...lissajous(world, 95, 135, rnd), t0: Math.round(g) };
}

export function randomPoint(world: World, margin = 90, rnd: () => number = Math.random) {
  return { x: Math.round(margin + rnd() * (world.w - 2 * margin)), y: Math.round(margin + rnd() * (world.h - 2 * margin)) };
}

export function clampToWorld(x: number, y: number, world: World = WORLD) {
  return {
    x: Math.min(world.w - PLAYER_R, Math.max(PLAYER_R, x)),
    y: Math.min(world.h - PLAYER_R, Math.max(PLAYER_R, y)),
  };
}

export const PLAYER_COLORS = [
  '#8c302e', '#454838', '#7e6020', '#2f4858', '#6d3b5e', '#2e6b5a',
  '#a1532a', '#3d4f8a', '#5b6b2a', '#8a3d6f', '#4e3a2a', '#1f6f7a',
];

/** Playable characters — the social forces gathered by the movements (cosmetic only). */
export const AVATARS = ['Công nhân', 'Nông dân', 'Trí thức', 'Nhà báo', 'Học sinh', 'Tiểu thương', 'Thợ mỏ', 'Phụ nữ'] as const;
