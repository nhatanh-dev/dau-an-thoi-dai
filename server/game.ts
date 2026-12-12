import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import type {
  AskPayload,
  Boost,
  Hazards,
  HostState,
  LeaderRow,
  MeState,
  Orb,
  Patrol,
  Phase,
  Puddle,
  Question,
  ResultPayload,
  ReviewItem,
  RoomState,
  RosterEntry,
  Snapshot,
} from '../shared/types.js';
import { NAME_MAX, RULES, TIER_OF, TIER_POINTS } from '../shared/types.js';
import {
  AVATARS,
  HAZARD,
  ORB_ARM_MS,
  ORB_R,
  PLAYER_COLORS,
  PLAYER_R,
  PLAYER_SPEED,
  WORLD,
  type World,
  clampToWorld,
  makeOrb,
  makePatrol,
  orbPos,
  randomPoint,
  worldFor,
} from '../shared/arena.js';
import { QUESTIONS, QUESTION_MAP } from './questions.js';

export const MAX_PLAYERS = 200;
export { NAME_MAX };
const SPAWN_CLEARANCE = 260;
const ANSWER_GRACE_MS = 600;
const GRAB_TOLERANCE = 34;
const RESPAWN_DELAY_MS = 1200;
const TIER_WEIGHTS: [number, number, number] = [0.4, 0.38, 0.22];

export class GameError extends Error {}

export const EXHAUSTED_MSG = 'Bạn đã giải mã hết kho tư liệu! Chờ kết quả chung cuộc nhé.';

type Tier = 1 | 2 | 3;

interface Ask {
  token: string;
  qid: string;
  /** order[displayIndex] = original option index */
  order: number[];
  tier: Tier;
  points: number;
  retry: boolean;
  deadlineG: number;
}

export interface Player {
  id: string;
  token: string;
  idx: number;
  name: string;
  color: number;
  joinedAt: number;
  online: number;
  kicked: boolean;
  x: number;
  y: number;
  lastMoveAt: number;
  score: number;
  correctCount: number;
  answered: number;
  reviewFixed: number;
  streak: number;
  /** game time when the score last changed (earlier = better tiebreak) */
  lastScoreG: number;
  attempts: Record<string, { correct: boolean; tries: number }>;
  ask?: Ask;
  stunUntilG: number;
  /** no new card can be taken before this game time (breathing room after a question) */
  graceUntilG: number;
  slowUntilG: number;
  blindUntilG: number;
  boostUntilG: number;
  avatar: number;
  collected: { 1: number; 2: number; 3: number };
  rank?: number;
}

const validLook = (avatar: unknown, color: unknown) =>
  Number.isInteger(avatar) && (avatar as number) >= 0 && (avatar as number) < AVATARS.length && Number.isInteger(color) && (color as number) >= 0 && (color as number) < PLAYER_COLORS.length;

interface QStat {
  attempts: number;
  correct: number;
  counts: number[];
}

export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') throw new GameError('Tên không hợp lệ.');
  const name = raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 1) throw new GameError('Bạn chưa nhập tên.');
  if (name.length > NAME_MAX) throw new GameError(`Tên tối đa ${NAME_MAX} ký tự.`);
  return name;
}

/** Competition ranking (1,1,3): score desc → correct count desc → reached score earlier. */
export function rankPlayers<T extends { score: number; correctCount: number; lastScoreG: number }>(list: T[]): (T & { rank: number })[] {
  const sorted = [...list].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || a.lastScoreG - b.lastScoreG);
  let rank = 0;
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.score !== p.score || prev.correctCount !== p.correctCount || prev.lastScoreG !== p.lastScoreG) rank = i + 1;
    return { ...p, rank };
  });
}

const shuffle = (n: number) => {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const pickTier = (): Tier => {
  const r = Math.random();
  return r < TIER_WEIGHTS[0] ? 1 : r < TIER_WEIGHTS[0] + TIER_WEIGHTS[1] ? 2 : 3;
};

export const SNAPSHOT_VERSION = 3;

export interface RoomSnapshot {
  v: number;
  code: string;
  hostToken: string;
  createdAt: number;
  phase: Phase;
  paused: boolean;
  gameAccum: number;
  endG: number;
  world: World;
  redWaveDone: boolean;
  climaxDone: boolean;
  players: Player[];
  nextIdx: number;
  qStats: Record<string, QStat>;
  review?: ReviewItem[];
  reviewIndex: number;
  locked: boolean;
}

export class Room {
  code: string;
  hostToken: string;
  createdAt: number;
  phase: Phase = 'lobby';
  paused = false;
  /** game time accumulated up to `resumedAt` */
  gameAccum = 0;
  resumedAt?: number;
  endG: number = RULES.roundMs;
  countdownEndsAt?: number;
  players = new Map<string, Player>();
  nextIdx = 0;
  orbs = new Map<number, Orb>();
  nextOrbId = 1;
  world: World = { ...WORLD };
  patrols = new Map<number, Patrol>();
  puddles = new Map<number, Puddle>();
  boosts = new Map<number, Boost>();
  boostRespawns: number[] = [];
  nextHazId = 1;
  redWaveDone = false;
  climaxDone = false;
  event?: RoomState['event'];
  pendingSpawns: { tier: Tier; atG: number }[] = [];
  qStats: Record<string, QStat> = {};
  ticker: HostState['ticker'] = [];
  tickerId = 0;
  leaderId?: string;
  review?: ReviewItem[];
  reviewIndex = 0;
  locked = false;
  /** results produced by timeouts in tick(), drained by the network layer */
  outbox: { playerId: string; res: ResultPayload }[] = [];
  /** bumps whenever any score changes */
  scoreVersion = 0;

  // dirty flags for the network layer
  stateDirty = true;
  rosterDirty = true;
  orbsDirty = true;
  hazardsDirty = true;
  hostDirty = true;
  meDirty = new Set<string>();

  constructor(code: string, now: number) {
    this.code = code;
    this.hostToken = randomBytes(24).toString('base64url');
    this.createdAt = now;
  }

  // ───────────── persistence ─────────────

  snapshot(): RoomSnapshot {
    return {
      v: SNAPSHOT_VERSION,
      code: this.code,
      hostToken: this.hostToken,
      createdAt: this.createdAt,
      phase: this.phase,
      paused: this.paused,
      gameAccum: this.gameTime(Date.now()),
      endG: this.endG,
      world: this.world,
      redWaveDone: this.redWaveDone,
      climaxDone: this.climaxDone,
      players: [...this.players.values()].map((p) => ({ ...p, ask: undefined })),
      nextIdx: this.nextIdx,
      qStats: this.qStats,
      review: this.review,
      reviewIndex: this.reviewIndex,
      locked: this.locked,
    };
  }

  static restore(s: RoomSnapshot, now: number): Room {
    if (s?.v !== SNAPSHOT_VERSION) throw new Error(`incompatible snapshot (v=${s?.v})`);
    const r = new Room(s.code, s.createdAt);
    r.hostToken = s.hostToken;
    r.phase = s.phase === 'countdown' ? 'lobby' : s.phase;
    r.gameAccum = s.gameAccum;
    r.endG = s.endG;
    r.world = s.world ?? { ...WORLD };
    r.redWaveDone = !!s.redWaveDone;
    r.climaxDone = !!s.climaxDone;
    r.nextIdx = s.nextIdx;
    r.qStats = s.qStats ?? {};
    r.review = s.review;
    r.reviewIndex = s.reviewIndex;
    r.locked = s.locked;
    for (const p of s.players) r.players.set(p.id, { ...p, online: 0, ask: undefined, lastMoveAt: now });
    if (r.phase === 'playing') {
      // A round interrupted by a restart comes back paused; the host resumes it.
      r.paused = true;
      r.resumedAt = undefined;
      r.topUpOrbs(r.gameAccum, true);
      r.spawnHazards(r.gameAccum);
    }
    return r;
  }

  // ───────────── time ─────────────

  gameTime(now: number): number {
    if (this.phase === 'playing' && !this.paused && this.resumedAt !== undefined) return this.gameAccum + (now - this.resumedAt);
    return this.gameAccum;
  }

  activePlayers(): Player[] {
    return [...this.players.values()].filter((p) => !p.kicked);
  }

  // ───────────── players ─────────────

  join(rawName: string, now: number, avatar?: unknown, color?: unknown): Player {
    if (this.locked || this.phase === 'ended' || this.phase === 'review') throw new GameError('Phiên chơi đã kết thúc.');
    const name = cleanName(rawName);
    const active = this.activePlayers();
    if (active.length >= MAX_PLAYERS) throw new GameError('Phòng đã đủ người.');
    const key = name.toLocaleLowerCase('vi');
    if (active.some((p) => p.name.toLocaleLowerCase('vi') === key)) throw new GameError('Tên này đã có người dùng, hãy chọn tên khác.');
    const pos = randomPoint(this.world, 100);
    const idx = this.nextIdx++;
    const look = validLook(avatar, color) ? { avatar: avatar as number, color: color as number } : { avatar: idx % AVATARS.length, color: idx % PLAYER_COLORS.length };
    const p: Player = {
      id: randomUUID(),
      token: randomBytes(18).toString('base64url'),
      idx,
      name,
      color: look.color,
      avatar: look.avatar,
      joinedAt: now,
      online: 0,
      kicked: false,
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      lastMoveAt: now,
      score: 0,
      correctCount: 0,
      answered: 0,
      reviewFixed: 0,
      streak: 0,
      lastScoreG: 0,
      attempts: {},
      stunUntilG: 0,
      graceUntilG: 0,
      slowUntilG: 0,
      blindUntilG: 0,
      boostUntilG: 0,
      collected: { 1: 0, 2: 0, 3: 0 },
    };
    this.players.set(p.id, p);
    this.rosterDirty = this.hostDirty = true;
    if (this.phase === 'playing') this.topUpOrbs(this.gameTime(now));
    return p;
  }

  byToken(token: unknown): Player | undefined {
    if (typeof token !== 'string') return undefined;
    for (const p of this.players.values()) if (p.token === token && !p.kicked) return p;
    return undefined;
  }

  /** Change character / color (lobby only). */
  setLook(playerId: string, avatar: unknown, color: unknown) {
    const p = this.players.get(playerId);
    if (!p || p.kicked) throw new GameError('Bạn không còn trong phòng.');
    if (this.phase !== 'lobby' && this.phase !== 'briefing') throw new GameError('Chỉ đổi nhân vật được trong phòng chờ.');
    if (!validLook(avatar, color)) throw new GameError('Nhân vật không hợp lệ.');
    p.avatar = avatar as number;
    p.color = color as number;
    this.rosterDirty = true;
    this.meDirty.add(p.id);
  }

  speedFactor(p: Player, g: number): number {
    if (this.phase !== 'playing') return 1;
    return (g < p.slowUntilG ? HAZARD.slowFactor : 1) * (g < p.boostUntilG ? HAZARD.boostFactor : 1);
  }

  kick(playerId: string) {
    const p = this.players.get(playerId);
    if (!p) throw new GameError('Không tìm thấy người chơi.');
    p.kicked = true;
    p.ask = undefined;
    this.rosterDirty = this.hostDirty = true;
  }

  canMove(p: Player, now: number): boolean {
    if (p.kicked || this.locked) return false;
    if (this.phase === 'ended' || this.phase === 'review') return false;
    if (this.phase === 'playing') {
      if (this.paused || p.ask) return false;
      if (this.gameTime(now) < p.stunUntilG) return false;
    }
    return true;
  }

  /** Client-reported position. The server only accepts moves a legit player could make. */
  move(playerId: string, x: unknown, y: unknown, now: number) {
    const p = this.players.get(playerId);
    if (!p || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!this.canMove(p, now)) {
      p.lastMoveAt = now;
      return;
    }
    const dt = Math.min(0.25, Math.max(0, (now - p.lastMoveAt) / 1000));
    const g = this.gameTime(now);
    // allow the faster of "now" and "a moment ago" so effects starting/ending do not snap players back
    const f = Math.max(this.speedFactor(p, g), this.speedFactor(p, g - 250));
    const maxD = PLAYER_SPEED * f * dt * 1.35 + 18;
    let dx = x - p.x;
    let dy = y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > maxD) {
      dx = (dx / d) * maxD;
      dy = (dy / d) * maxD;
    }
    const c = clampToWorld(p.x + dx, p.y + dy, this.world);
    p.x = Math.round(c.x);
    p.y = Math.round(c.y);
    p.lastMoveAt = now;
  }

  // ───────────── flow ─────────────

  /** Show the how-to-play screen to everyone before the round starts. */
  brief() {
    if (this.phase !== 'lobby') throw new GameError('Chỉ mở phần cách chơi từ phòng chờ.');
    if (this.activePlayers().length === 0) throw new GameError('Chưa có người chơi nào.');
    this.phase = 'briefing';
    this.stateDirty = this.hostDirty = true;
  }

  /** Back from the how-to-play screen to the lobby (e.g. waiting for latecomers). */
  unbrief() {
    if (this.phase !== 'briefing') return;
    this.phase = 'lobby';
    this.stateDirty = this.hostDirty = true;
  }

  start(now: number) {
    if (this.phase !== 'lobby' && this.phase !== 'briefing') throw new GameError('Trò chơi đã bắt đầu.');
    if (this.activePlayers().length === 0) throw new GameError('Chưa có người chơi nào.');
    this.phase = 'countdown';
    this.countdownEndsAt = now + RULES.countdownMs;
    this.stateDirty = this.hostDirty = true;
  }

  private beginPlay(now: number) {
    this.phase = 'playing';
    this.paused = false;
    this.gameAccum = 0;
    this.resumedAt = now;
    this.endG = RULES.roundMs;
    this.countdownEndsAt = undefined;
    this.orbs.clear();
    this.pendingSpawns = [];
    this.world = worldFor(this.activePlayers().length);
    this.redWaveDone = false;
    this.climaxDone = false;
    this.event = undefined;
    this.topUpOrbs(0, true);
    this.spawnHazards(0);
    this.rosterDirty = true;
    this.pushTicker('Phòng lưu trữ mở cửa — bắt đầu săn tư liệu!', 'ink');
    this.stateDirty = this.hostDirty = true;
  }

  pause(now: number) {
    if (this.phase !== 'playing') throw new GameError('Chỉ tạm dừng được khi đang chơi.');
    if (this.paused) return;
    this.gameAccum = this.gameTime(now);
    this.resumedAt = undefined;
    this.paused = true;
    this.stateDirty = this.hostDirty = true;
  }

  resume(now: number) {
    if (this.phase !== 'playing' || !this.paused) return;
    this.paused = false;
    this.resumedAt = now;
    for (const p of this.players.values()) p.lastMoveAt = now;
    this.stateDirty = this.hostDirty = true;
  }

  addTime(now: number) {
    if (this.phase !== 'playing') throw new GameError('Chỉ cộng giờ được khi đang chơi.');
    this.endG += RULES.addTimeMs;
    // pushed back out of the last minute: the climax should fire again at the new final minute
    if (this.climaxDone && this.endG - this.gameTime(now) > RULES.climaxMs) this.climaxDone = false;
    this.stateDirty = this.hostDirty = true;
  }

  finish(now: number) {
    if (this.phase === 'ended' || this.phase === 'review') return;
    if (this.phase === 'playing') this.gameAccum = this.gameTime(now);
    this.resumedAt = undefined;
    this.paused = false;
    this.phase = 'ended';
    this.locked = true;
    this.countdownEndsAt = undefined;
    for (const p of this.players.values()) {
      if (p.ask) this.meDirty.add(p.id);
      p.ask = undefined; // unanswered questions at the bell do not count
    }
    this.orbs.clear();
    this.pendingSpawns = [];
    this.patrols.clear();
    this.puddles.clear();
    this.boosts.clear();
    this.boostRespawns = [];
    this.event = undefined;
    this.hazardsDirty = true;
    this.review = this.buildReview();
    this.reviewIndex = 0;
    this.stateDirty = this.hostDirty = this.orbsDirty = true;
    for (const p of this.players.values()) this.meDirty.add(p.id);
  }

  showReview(index: number) {
    if (this.phase !== 'ended' && this.phase !== 'review') throw new GameError('Chỉ xem lại sau khi kết thúc.');
    const n = this.review?.length ?? 0;
    if (n === 0) throw new GameError('Chưa có dữ liệu để xem lại.');
    this.phase = 'review';
    this.reviewIndex = Math.max(0, Math.min(n - 1, index));
    this.stateDirty = this.hostDirty = true;
  }

  showPodium() {
    if (this.phase !== 'review' && this.phase !== 'ended') throw new GameError('Chưa kết thúc.');
    this.phase = 'ended';
    this.stateDirty = this.hostDirty = true;
  }

  /** Time-driven work; call often (e.g. every 100 ms). */
  tick(now: number) {
    if (this.phase === 'countdown' && this.countdownEndsAt !== undefined && now >= this.countdownEndsAt) {
      this.beginPlay(now);
      return;
    }
    if (this.phase !== 'playing' || this.paused) return;
    const g = this.gameTime(now);
    if (g >= this.endG) {
      this.finish(now);
      return;
    }
    for (const p of this.players.values()) {
      if (p.ask && g > p.ask.deadlineG + ANSWER_GRACE_MS) this.outbox.push({ playerId: p.id, res: this.resolve(p, undefined, g) });
    }
    this.runEvents(g);
    this.topUpOrbs(g);
    this.updateHazards(g);
    this.applyHazards(g);
  }

  // ───────────── events ─────────────

  private runEvents(g: number) {
    if (!this.redWaveDone && g >= RULES.redWaveAtMs && this.endG - g > 20_000) {
      this.redWaveDone = true;
      const n = Math.max(4, Math.min(14, 4 + Math.floor(this.activePlayers().length / 8)));
      for (let i = 0; i < n; i++) this.spawn(3, g);
      this.event = { kind: 'redwave', text: 'Đợt hồ sơ đỏ! Thẻ 300 điểm xuất hiện hàng loạt', untilG: g + 5000 };
      this.pushTicker('ĐỢT HỒ SƠ ĐỎ — thẻ đỏ xuất hiện hàng loạt!', 'red');
      this.stateDirty = true;
    }
    if (!this.climaxDone && this.endG - g <= RULES.climaxMs) {
      this.climaxDone = true;
      this.event = { kind: 'climax', text: 'Nước rút! 60 giây cuối — thẻ xuất hiện dày đặc', untilG: g + 5000 };
      this.pushTicker('NƯỚC RÚT — 60 giây cuối!', 'red');
      this.stateDirty = true;
    }
    if (this.event && g > this.event.untilG) {
      this.event = undefined;
      this.stateDirty = true;
    }
  }

  inClimax(g: number) {
    return this.phase === 'playing' && this.endG - g <= RULES.climaxMs;
  }

  // ───────────── hazards ─────────────

  hazardCounts() {
    const n = this.activePlayers().length;
    return {
      patrols: Math.min(8, 3 + Math.floor(n / 20)),
      puddles: Math.min(5, 2 + Math.floor(n / 30)),
      boosts: Math.min(6, 2 + Math.floor(n / 25)),
    };
  }

  spawnHazards(g: number) {
    const c = this.hazardCounts();
    this.patrols.clear();
    this.puddles.clear();
    this.boosts.clear();
    this.boostRespawns = [];
    for (let i = 0; i < c.patrols; i++) {
      const pt = makePatrol(this.nextHazId++, g, this.world);
      this.patrols.set(pt.id, pt);
    }
    for (let i = 0; i < c.puddles; i++) this.addPuddle(g, i * 4000);
    for (let i = 0; i < c.boosts; i++) this.addBoost(g);
    this.hazardsDirty = true;
  }

  private addPuddle(g: number, stagger = 0) {
    const [lo, hi] = HAZARD.puddleR;
    const r = Math.round(lo + Math.random() * (hi - lo));
    // try not to drop ink right on top of someone
    let p = randomPoint(this.world, r + 40);
    for (let k = 0; k < 12; k++) {
      const clear = [...this.players.values()].every((pl) => pl.kicked || Math.hypot(pl.x - p.x, pl.y - p.y) > r + 90);
      if (clear) break;
      p = randomPoint(this.world, r + 40);
    }
    const pd: Puddle = { id: this.nextHazId++, x: p.x, y: p.y, r, t0: Math.round(g), t1: Math.round(g + 18_000 + stagger + Math.random() * 10_000) };
    this.puddles.set(pd.id, pd);
  }

  private addBoost(g: number) {
    const p = randomPoint(this.world, 80);
    const b: Boost = { id: this.nextHazId++, x: p.x, y: p.y, t0: Math.round(g) };
    this.boosts.set(b.id, b);
  }

  private updateHazards(g: number) {
    for (const pd of [...this.puddles.values()]) {
      if (g >= pd.t1) {
        this.puddles.delete(pd.id);
        this.addPuddle(g);
        this.hazardsDirty = true;
      }
    }
    const due = this.boostRespawns.filter((t) => t <= g);
    if (due.length) {
      this.boostRespawns = this.boostRespawns.filter((t) => t > g);
      for (let i = 0; i < due.length; i++) this.addBoost(g);
      this.hazardsDirty = true;
    }
  }

  private applyHazards(g: number) {
    for (const p of this.players.values()) {
      if (p.kicked || p.online === 0 || p.ask || g < p.stunUntilG) continue;
      // patrols → slow
      if (g >= p.slowUntilG + HAZARD.immuneMs) {
        for (const pt of this.patrols.values()) {
          const q = orbPos(pt, g);
          if (Math.hypot(q.x - p.x, q.y - p.y) <= PLAYER_R + HAZARD.patrolR) {
            p.slowUntilG = g + HAZARD.slowMs;
            this.meDirty.add(p.id);
            break;
          }
        }
      }
      // ink puddles → blind (active after a short fade-in)
      if (g >= p.blindUntilG + HAZARD.immuneMs) {
        for (const pd of this.puddles.values()) {
          if (g < pd.t0 + 800) continue;
          if (Math.hypot(pd.x - p.x, pd.y - p.y) <= pd.r * 0.85) {
            p.blindUntilG = g + HAZARD.blindMs;
            this.meDirty.add(p.id);
            break;
          }
        }
      }
      // leaflets → speed boost
      for (const b of this.boosts.values()) {
        if (Math.hypot(b.x - p.x, b.y - p.y) <= PLAYER_R + HAZARD.boostR + 6) {
          this.boosts.delete(b.id);
          this.boostRespawns.push(g + 5000);
          p.boostUntilG = g + HAZARD.boostMs;
          this.meDirty.add(p.id);
          this.hazardsDirty = true;
          break;
        }
      }
    }
  }

  hazards(): Hazards {
    return { patrols: [...this.patrols.values()], puddles: [...this.puddles.values()], boosts: [...this.boosts.values()] };
  }

  // ───────────── cards ─────────────

  targetOrbCount(): number {
    const n = this.activePlayers().length;
    return Math.max(8, Math.min(48, Math.round(n * 0.45) + 6));
  }

  topUpOrbs(g: number, immediate = false) {
    // scheduled respawns first
    const due = this.pendingSpawns.filter((s) => s.atG <= g);
    if (due.length) this.pendingSpawns = this.pendingSpawns.filter((s) => s.atG > g);
    for (const s of due) this.spawn(s.tier, g);
    const target = this.inClimax(g) ? Math.round(this.targetOrbCount() * 1.5) : this.targetOrbCount();
    const missing = target - this.orbs.size - this.pendingSpawns.length;
    for (let i = 0; i < missing; i++) {
      if (immediate) this.spawn(pickTier(), g);
      else this.pendingSpawns.push({ tier: pickTier(), atG: g + 300 + i * 250 });
    }
  }

  /**
   * A new card must not appear on top of someone: while it fades in it is hard to see, so when it
   * arms it would open a question the player never chose. Try a few paths and keep the first one that
   * stays clear of every online player until shortly after it arms (else the clearest one found).
   */
  private spawn(tier: Tier, g: number) {
    const id = this.nextOrbId++;
    const players = [...this.players.values()].filter((p) => !p.kicked && p.online > 0);
    let best = makeOrb(id, tier, g, this.world);
    let bestGap = -Infinity;
    for (let i = 0; i < 12 && players.length; i++) {
      const cand = i === 0 ? best : makeOrb(id, tier, g, this.world);
      let gap = Infinity;
      for (const dt of [0, ORB_ARM_MS / 2, ORB_ARM_MS, ORB_ARM_MS + 600]) {
        const c = orbPos(cand, g + dt);
        for (const p of players) gap = Math.min(gap, Math.hypot(c.x - p.x, c.y - p.y));
      }
      if (gap > bestGap) {
        best = cand;
        bestGap = gap;
      }
      if (gap >= SPAWN_CLEARANCE) break;
    }
    const o = best;
    this.orbs.set(o.id, o);
    this.orbsDirty = true;
  }

  /** Player touched a card. Returns the question to answer. */
  grab(playerId: string, orbId: unknown, now: number): AskPayload {
    const p = this.players.get(playerId);
    if (!p || p.kicked) throw new GameError('Bạn không còn trong phòng.');
    if (this.phase !== 'playing' || this.paused) throw new GameError('Chưa thể săn thẻ lúc này.');
    if (p.ask) throw new GameError('Bạn đang trả lời một câu hỏi.');
    const g = this.gameTime(now);
    if (g < p.stunUntilG) throw new GameError('Bạn đang bị theo dõi, chờ chút!');
    if (g < RULES.startGraceMs || g < (p.graceUntilG ?? 0)) throw new GameError('Nghỉ một nhịp, chưa săn được.');
    const o = typeof orbId === 'number' ? this.orbs.get(orbId) : undefined;
    if (!o) throw new GameError('Thẻ đã có người lấy.');
    if (g < o.t0 + ORB_ARM_MS) throw new GameError('Thẻ chưa xuất hiện hẳn.');
    const reach = PLAYER_R + ORB_R[o.tier] + GRAB_TOLERANCE;
    // allow for network delay: check the card's position now and a moment ago
    const near = [0, 150, 300, 450].some((lag) => {
      const op = orbPos(o, g - lag);
      return Math.hypot(op.x - p.x, op.y - p.y) <= reach;
    });
    if (!near) throw new GameError('Chưa chạm tới thẻ.');

    const pick = this.pickQuestion(p, o.tier);
    // a player with nothing left to answer must not eat cards meant for others
    if (!pick) throw new GameError(EXHAUSTED_MSG);
    this.orbs.delete(o.id);
    this.orbsDirty = true;
    this.pendingSpawns.push({ tier: pickTier(), atG: g + RESPAWN_DELAY_MS });
    const { q, retry } = pick;
    const tier = TIER_OF[q.level];
    const order = q.type === 'mc' ? shuffle(q.options.length) : q.options.map((_, i) => i);
    const base = TIER_POINTS[tier];
    p.ask = {
      token: randomBytes(9).toString('base64url'),
      qid: q.id,
      order,
      tier,
      points: retry ? Math.round(base * RULES.retryFactor) : base,
      retry,
      deadlineG: g + RULES.questionMsByTier[tier],
    };
    this.meDirty.add(p.id);
    return this.askPayload(p)!;
  }

  pickQuestion(p: Player, tier: Tier): { q: Question; retry: boolean } | null {
    const choose = (list: Question[]) => list[randomInt(list.length)];
    const unseen = QUESTIONS.filter((q) => !p.attempts[q.id]);
    // a wrong question may come back once (practice, no points)
    const wrong = QUESTIONS.filter((q) => p.attempts[q.id] && !p.attempts[q.id].correct && p.attempts[q.id].tries < RULES.maxTries);
    const sameTier = (q: Question) => TIER_OF[q.level] === tier;
    // order: unseen of the card's colour → unseen of any colour → practice retries (same colour first).
    // A retry scores nothing, so it only comes back once the whole bank has been seen.
    const tiers: [Question[], boolean][] = [
      [unseen.filter(sameTier), false],
      [unseen, false],
      [wrong.filter(sameTier), true],
      [wrong, true],
    ];
    for (const [list, retry] of tiers) if (list.length) return { q: choose(list), retry };
    return null;
  }

  askPayload(p: Player): AskPayload | undefined {
    const a = p.ask;
    if (!a) return undefined;
    const q = QUESTION_MAP.get(a.qid)!;
    return {
      token: a.token,
      tier: a.tier,
      points: a.points,
      retry: a.retry,
      type: q.type,
      prompt: q.prompt,
      card: q.card,
      options: a.order.map((i) => q.options[i].text),
      deadlineG: a.deadlineG,
      limitMs: RULES.questionMsByTier[a.tier],
    };
  }

  answer(playerId: string, token: unknown, option: unknown, now: number): ResultPayload {
    const p = this.players.get(playerId);
    if (!p || p.kicked) throw new GameError('Bạn không còn trong phòng.');
    if (!p.ask || p.ask.token !== token) throw new GameError('Câu hỏi đã hết hạn.');
    if (this.phase !== 'playing') throw new GameError('Vòng chơi đã kết thúc.');
    if (!Number.isInteger(option) || (option as number) < 0 || (option as number) >= p.ask.order.length) throw new GameError('Đáp án không hợp lệ.');
    const g = this.gameTime(now);
    if (g > p.ask.deadlineG + ANSWER_GRACE_MS) return this.resolve(p, undefined, g);
    return this.resolve(p, option as number, g);
  }

  /** Score an answer (displayOption undefined = timeout). */
  private resolve(p: Player, displayOption: number | undefined, g: number): ResultPayload {
    const a = p.ask!;
    const q = QUESTION_MAP.get(a.qid)!;
    const orig = displayOption === undefined ? undefined : a.order[displayOption];
    const correct = orig === q.correct;
    const gained = correct ? a.points : 0;
    // class statistics (review of the hardest questions) only count first attempts
    if (!a.retry) {
      const stat = (this.qStats[q.id] ??= { attempts: 0, correct: 0, counts: q.options.map(() => 0) });
      stat.attempts++;
      if (orig !== undefined) stat.counts[orig]++;
      if (correct) stat.correct++;
    }
    const prev = p.attempts[q.id];
    p.attempts[q.id] = { correct: correct || !!prev?.correct, tries: (prev?.tries ?? 0) + 1 };
    if (a.retry) {
      // practice retry: never changes score, correct count or ranking
      if (correct) p.reviewFixed++;
      else p.stunUntilG = g + RULES.stunMs;
    } else {
      p.answered++;
    }
    if (correct && !a.retry) {
      p.score += gained;
      p.correctCount++;
      p.lastScoreG = g;
      p.collected[a.tier]++;
      p.streak++;
      this.scoreVersion++;
      if (a.tier === 3) this.pushTicker(`${p.name} giải mã thẻ đỏ +${gained}`, 'red');
      if (p.streak === 3 || p.streak === 6) this.pushTicker(`${p.name} đúng ${p.streak} câu liên tiếp!`, 'olive');
      this.checkLeader();
    } else if (!a.retry) {
      p.streak = 0;
      p.stunUntilG = g + RULES.stunMs;
    }
    p.ask = undefined;
    p.graceUntilG = Math.max(g, p.stunUntilG) + RULES.graceAfterAnswerMs;
    this.meDirty.add(p.id);
    this.hostDirty = true;
    return {
      token: a.token,
      correct,
      timeout: displayOption === undefined,
      gained,
      chosen: displayOption,
      correctOption: a.order.indexOf(q.correct),
      explanation: q.explanation,
      why: orig !== undefined && !correct ? q.options[orig].why : undefined,
      milestone: q.milestone,
      source: q.source,
      retry: a.retry,
      stunUntilG: p.stunUntilG,
    };
  }

  private checkLeader() {
    const top = rankPlayers(this.activePlayers())[0];
    if (top && top.score > 0 && top.id !== this.leaderId) {
      if (this.leaderId) this.pushTicker(`${top.name} vươn lên dẫn đầu!`, 'gold');
      this.leaderId = top.id;
    }
  }

  private pushTicker(text: string, tone: HostState['ticker'][number]['tone']) {
    this.ticker = [...this.ticker, { id: ++this.tickerId, text, tone }].slice(-8);
    this.hostDirty = true;
  }

  private buildReview(): ReviewItem[] {
    const items = Object.entries(this.qStats)
      .filter(([, s]) => s.attempts >= 1)
      .map(([id, s]) => ({ id, s, rate: s.correct / s.attempts }))
      .sort((a, b) => a.rate - b.rate || b.s.attempts - a.s.attempts);
    const withEnough = items.filter((x) => x.s.attempts >= 3);
    const chosen = (withEnough.length >= 3 ? withEnough : items).slice(0, 3);
    return chosen.map(({ id, s, rate }) => {
      const q = QUESTION_MAP.get(id)!;
      let trap: ReviewItem['trap'];
      s.counts.forEach((c, i) => {
        if (i === q.correct || c === 0) return;
        if (!trap || c > trap.count) trap = { option: i, text: q.options[i].text, why: q.options[i].why ?? '', count: c };
      });
      return {
        questionId: id,
        prompt: q.prompt,
        card: q.card,
        type: q.type,
        options: q.options.map((o) => o.text),
        correct: q.correct,
        counts: s.counts,
        attempts: s.attempts,
        correctRate: rate,
        explanation: q.explanation,
        source: q.source,
        trap,
      };
    });
  }

  // ───────────── views ─────────────

  leaderboard(): LeaderRow[] {
    return rankPlayers(this.activePlayers()).map((r) => ({
      idx: r.idx,
      name: r.name,
      score: r.score,
      correctCount: r.correctCount,
      rank: r.rank,
    }));
  }

  roomState(now: number): RoomState {
    return {
      code: this.code,
      phase: this.phase,
      world: this.world,
      event: this.event,
      paused: this.paused,
      serverNow: now,
      gameTime: this.gameTime(now),
      endG: this.phase === 'playing' ? this.endG : undefined,
      countdownEndsAt: this.countdownEndsAt,
      locked: this.locked,
    };
  }

  roster(): RosterEntry[] {
    return this.activePlayers().map((p) => ({ idx: p.idx, name: p.name, color: p.color, avatar: p.avatar }));
  }

  orbList(): Orb[] {
    return [...this.orbs.values()];
  }

  meState(p: Player, ranks?: Map<string, number>): MeState {
    return {
      idx: p.idx,
      name: p.name,
      score: p.score,
      correctCount: p.correctCount,
      answered: p.answered,
      reviewFixed: p.reviewFixed,
      rank: this.phase === 'lobby' || this.phase === 'briefing' || this.phase === 'countdown' ? undefined : ranks?.get(p.id),
      totalPlayers: this.activePlayers().length,
      x: p.x,
      y: p.y,
      stunUntilG: p.stunUntilG,
      graceUntilG: p.graceUntilG ?? 0,
      slowUntilG: p.slowUntilG,
      blindUntilG: p.blindUntilG,
      boostUntilG: p.boostUntilG,
      avatar: p.avatar,
      color: p.color,
      ask: this.askPayload(p),
      collected: p.collected,
    };
  }

  rankMap(): Map<string, number> {
    return new Map(rankPlayers(this.activePlayers()).map((r) => [r.id, r.rank]));
  }

  hostState(): HostState {
    const totals = Object.values(this.qStats).reduce((a, s) => ({ attempts: a.attempts + s.attempts, correct: a.correct + s.correct }), { attempts: 0, correct: 0 });
    const active = this.activePlayers();
    return {
      code: this.code,
      online: active.filter((p) => p.online > 0).length,
      players: active.sort((a, b) => a.joinedAt - b.joinedAt).map((p) => ({ idx: p.idx, id: p.id, name: p.name, online: p.online > 0, score: p.score })),
      leaderboard: this.leaderboard(),
      ticker: this.ticker,
      stats: totals,
      review: this.phase === 'ended' || this.phase === 'review' ? this.review : undefined,
      reviewIndex: this.reviewIndex,
      questionCount: QUESTIONS.length,
    };
  }

  snap(now: number): Snapshot {
    const g = this.gameTime(now);
    const p: number[] = [];
    for (const pl of this.players.values()) {
      if (pl.kicked) continue;
      const playing = this.phase === 'playing';
      const flags =
        (pl.ask ? 1 : 0) |
        (playing && g < pl.stunUntilG ? 2 : 0) |
        (playing && g >= pl.stunUntilG && g < (pl.graceUntilG ?? 0) ? 64 : 0) |
        (pl.online > 0 ? 0 : 4) |
        (playing && g < pl.slowUntilG ? 8 : 0) |
        (playing && g < pl.blindUntilG ? 16 : 0) |
        (playing && g < pl.boostUntilG ? 32 : 0);
      p.push(pl.idx, pl.x, pl.y, flags);
    }
    return { g, t: now, p };
  }

  csv(): string {
    const ranked = rankPlayers(this.activePlayers());
    const esc = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['Hang', 'Ten', 'Diem', 'So cau dung', 'So cau da tra loi', 'The xanh', 'The vang', 'The do', 'Moc dat diem cuoi (giay)', 'On lai dung (khong tinh diem)'];
    const rows = ranked.map((r) => [
      r.rank,
      r.name,
      r.score,
      r.correctCount,
      r.answered,
      r.collected[1],
      r.collected[2],
      r.collected[3],
      (r.lastScoreG / 1000).toFixed(1),
      r.reviewFixed,
    ]);
    return '﻿' + [header, ...rows].map((row) => row.map(esc).join(',')).join('\r\n');
  }
}

export function newRoomCode(existing: Set<string>): string {
  for (let i = 0; i < 1000; i++) {
    const code = String(100000 + randomInt(900000));
    if (!existing.has(code)) return code;
  }
  throw new Error('Cannot allocate room code');
}
