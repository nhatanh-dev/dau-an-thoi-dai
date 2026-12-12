// Shared types between server and client.
// The client never receives `correct`, `why` or `explanation` of a question it has not answered yet.

export type QuestionType = 'mc' | 'stamp' | 'stance';
export type Level = 'NB' | 'TH' | 'VD';

export interface QuestionOption {
  text: string;
  /** Why this option is wrong (used for feedback and the "Bẫy kiến thức" review). */
  why?: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  level: Level;
  /** Short content label, e.g. "Đặc điểm thứ năm" (only revealed after answering). */
  milestone: string;
  prompt: string;
  /** Card text for stamp / stance questions. */
  card?: string;
  options: QuestionOption[];
  correct: number;
  explanation: string;
  source: string;
  /**
   * Basis of the correct answer:
   * direct = stated directly in the textbook; synthesis = combines/infers from textbook facts;
   * cq = relies on the lecturer's content hint (Gợi ý CQ).
   */
  basis: 'direct' | 'synthesis' | 'cq';
  /** Note for the content verification pass (not shown in game). */
  verify?: string;
  /** Changelog note for the review document (not shown in game). */
  change?: string;
}

// ───────────── game constants ─────────────

export const TIER_OF: Record<Level, 1 | 2 | 3> = { NB: 1, TH: 2, VD: 3 };
export const TIER_POINTS = { 1: 100, 2: 200, 3: 300 } as const;
export const TIER_NAME = { 1: 'Xanh · dễ', 2: 'Vàng · vừa', 3: 'Đỏ · khó' } as const;

/** Longest display name (characters after NFC). Short enough for map labels and the podium. */
export const NAME_MAX = 16;

export const RULES = {
  roundMs: 5 * 60 * 1000,
  countdownMs: 3000,
  /** answer time per card colour: green 15 s, gold 20 s, red 25 s */
  questionMsByTier: { 1: 15_000, 2: 20_000, 3: 25_000 } as Record<1 | 2 | 3, number>,
  stunMs: 3000,
  /** breathing room: no card can be taken during the first seconds of the round ... */
  startGraceMs: 2000,
  /** ... nor for this long after a player finishes a question (after any stun) */
  graceAfterAnswerMs: 1500,
  /**
   * A question answered wrong may come back once, only after the player has seen every question.
   * The retry is practice: it never adds leaderboard points.
   */
  retryFactor: 0,
  maxTries: 2,
  addTimeMs: 60_000,
  /** "Đợt hồ sơ đỏ": a wave of red cards at this point of the round (game time) */
  redWaveAtMs: 150_000,
  /** "Nước rút": the last minute spawns more cards */
  climaxMs: 60_000,
} as const;

/** lobby → briefing (how to play) → countdown → playing → ended ⇄ review */
export type Phase = 'lobby' | 'briefing' | 'countdown' | 'playing' | 'ended' | 'review';

/** Questions as sent to a player who grabbed a card (no answer key). */
export interface AskPayload {
  token: string;
  tier: 1 | 2 | 3;
  points: number;
  retry: boolean;
  type: QuestionType;
  prompt: string;
  card?: string;
  options: string[];
  /** game-time ms when the question expires */
  deadlineG: number;
  /** answer time for this card colour (ms) */
  limitMs: number;
}

export interface ResultPayload {
  token: string;
  correct: boolean;
  timeout: boolean;
  gained: number;
  chosen?: number;
  correctOption: number;
  explanation: string;
  why?: string;
  /** revealed only after answering (could hint the answer before) */
  milestone: string;
  source: string;
  retry: boolean;
  /** game-time ms until which the player is frozen (wrong answer) */
  stunUntilG: number;
}

export interface LeaderRow {
  idx: number;
  name: string;
  score: number;
  correctCount: number;
  rank: number;
}

export interface ReviewItem {
  questionId: string;
  prompt: string;
  card?: string;
  type: QuestionType;
  options: string[];
  correct: number;
  counts: number[];
  attempts: number;
  correctRate: number;
  explanation: string;
  source: string;
  trap?: { option: number; text: string; why: string; count: number };
}

/** Room state for everyone (players + projector). Positions travel in `snap`. */
export interface RoomState {
  code: string;
  phase: Phase;
  world: { w: number; h: number };
  /** banner-worthy event currently running */
  event?: { kind: 'redwave' | 'climax'; text: string; untilG: number };
  paused: boolean;
  /** server epoch ms at the time of this message */
  serverNow: number;
  /** game time (ms of active play, pauses excluded) at serverNow */
  gameTime: number;
  /** game-time ms when the round ends (playing) */
  endG?: number;
  /** server epoch ms when the countdown ends */
  countdownEndsAt?: number;
  locked: boolean;
}

export interface RosterEntry {
  idx: number;
  name: string;
  color: number;
  avatar: number;
}

export interface Orb {
  id: number;
  tier: 1 | 2 | 3;
  /** motion parameters (see orbPos) */
  cx: number;
  cy: number;
  ax: number;
  ay: number;
  wx: number;
  wy: number;
  px: number;
  py: number;
  /** game-time ms when it appeared */
  t0: number;
}

/** "Tham nhũng" patrol: moves like a card, touching it slows you down. */
export type Patrol = Omit<Orb, 'tier'>;

/** "Thiếu minh bạch" puddle: stepping in it hides the cards on your screen for a while. */
export interface Puddle {
  id: number;
  x: number;
  y: number;
  r: number;
  t0: number;
  t1: number;
}

/** "Cải cách hành chính": pick it up for a short speed boost. */
export interface Boost {
  id: number;
  x: number;
  y: number;
  t0: number;
}

export interface Hazards {
  patrols: Patrol[];
  puddles: Puddle[];
  boosts: Boost[];
}

/** Personal state of a player. */
export interface MeState {
  idx: number;
  name: string;
  score: number;
  correctCount: number;
  answered: number;
  /** wrong answers later corrected in practice retries (no points) */
  reviewFixed: number;
  rank?: number;
  totalPlayers: number;
  x: number;
  y: number;
  stunUntilG: number;
  /** no new card can be taken before this game time */
  graceUntilG: number;
  slowUntilG: number;
  blindUntilG: number;
  boostUntilG: number;
  avatar: number;
  color: number;
  ask?: AskPayload;
  collected: { 1: number; 2: number; 3: number };
}

/** Extra state for the host / projector. */
export interface HostState {
  code: string;
  online: number;
  players: { idx: number; id: string; name: string; online: boolean; score: number }[];
  leaderboard: LeaderRow[];
  ticker: { id: number; text: string; tone: 'red' | 'gold' | 'olive' | 'ink' }[];
  stats: { attempts: number; correct: number };
  review?: ReviewItem[];
  reviewIndex: number;
  questionCount: number;
}

/**
 * Snapshot of positions, broadcast ~10x/second.
 * g = game time ms, p = flat array [idx, x, y, flags, idx, x, y, flags, ...]
 * flags: 1 = answering a question, 2 = frozen (wrong answer), 4 = offline,
 *        8 = slowed (patrol), 16 = blinded (ink), 32 = boosted (leaflets)
 */
export interface Snapshot {
  g: number;
  t: number;
  p: number[];
}
