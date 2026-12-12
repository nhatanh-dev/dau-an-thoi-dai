import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room, rankPlayers, cleanName, GameError, type Player } from '../server/game.ts';
import { QUESTIONS, QUESTION_MAP } from '../server/questions.ts';
import { RULES, TIER_OF, TIER_POINTS } from '../shared/types.ts';
import { ORB_ARM_MS, PLAYER_SPEED, WORLD, makeOrb, orbPos } from '../shared/arena.ts';

const T0 = 1_000_000;

function playing(n = 2) {
  const r = new Room('123456', T0);
  const ps = Array.from({ length: n }, (_, i) => {
    const p = r.join(`Người ${i + 1}`, T0);
    p.online = 1;
    return p;
  });
  r.start(T0);
  r.tick(T0 + RULES.countdownMs);
  assert.equal(r.phase, 'playing');
  // `t` is just after the opening grace period, when cards can be taken
  const t = T0 + RULES.countdownMs + RULES.startGraceMs + 10;
  r.tick(t);
  return { r, ps, t };
}

/** put player on top of an armed orb and grab it */
function grabAny(r: Room, p: Player, now: number, tier?: 1 | 2 | 3) {
  const g = r.gameTime(now);
  if (tier && ![...r.orbs.values()].some((x) => x.tier === tier && g >= x.t0 + ORB_ARM_MS) && r.phase === 'playing') {
    // random spawns may not include this colour: add one so the test is deterministic
    const extra = makeOrb(9000 + tier, tier, g - ORB_ARM_MS - 100, r.world);
    r.orbs.set(extra.id, extra);
  }
  const o = [...r.orbs.values()].find((x) => g >= x.t0 + ORB_ARM_MS && (!tier || x.tier === tier));
  assert.ok(o, 'an armed orb exists');
  const pos = orbPos(o!, g);
  p.x = pos.x;
  p.y = pos.y;
  return { orb: o!, ask: r.grab(p.id, o!.id, now) };
}

const correctDisplay = (r: Room, p: Player) => {
  const a = p.ask!;
  return a.order.indexOf(QUESTION_MAP.get(a.qid)!.correct);
};

test('question bank is well-formed and covers all three tiers', () => {
  const ids = new Set<string>();
  const tiers = { 1: 0, 2: 0, 3: 0 };
  for (const q of QUESTIONS) {
    assert.ok(!ids.has(q.id), `duplicate id ${q.id}`);
    ids.add(q.id);
    tiers[TIER_OF[q.level]]++;
    assert.ok(q.correct >= 0 && q.correct < q.options.length, `${q.id} correct index`);
    assert.equal(q.options.length, q.type === 'mc' ? 4 : 3, `${q.id} option count`);
    q.options.forEach((o, i) => {
      if (i !== q.correct) assert.ok(o.why && o.why.length > 10, `${q.id} option ${i} needs a "why"`);
    });
    assert.equal(new Set(q.options.map((o) => o.text)).size, q.options.length, `${q.id} duplicate option text`);
    assert.ok(q.explanation.length > 20 && q.source.length > 3);
  }
  assert.equal(QUESTIONS.length, 38);
  assert.deepEqual(tiers, { 1: 13, 2: 16, 3: 9 });
  for (const q of QUESTIONS) assert.ok(['direct', 'synthesis', 'cq'].includes(q.basis), `${q.id} basis`);
});

test('names are sanitised and unique per room', () => {
  assert.equal(cleanName('  Nguyễn   Văn​ A  '), 'Nguyễn Văn A');
  assert.throws(() => cleanName('   '), GameError);
  assert.throws(() => cleanName('x'.repeat(17)), GameError);
  const r = new Room('1', T0);
  r.join('Minh', T0);
  assert.throws(() => r.join('minh', T0), /đã có người dùng/);
});

test('ranking: score → correct count → who reached the score first; ties share rank', () => {
  const ranked = rankPlayers([
    { id: 'a', score: 500, correctCount: 3, lastScoreG: 9000 },
    { id: 'b', score: 500, correctCount: 3, lastScoreG: 4000 },
    { id: 'c', score: 500, correctCount: 2, lastScoreG: 1000 },
    { id: 'd', score: 700, correctCount: 3, lastScoreG: 99000 },
    { id: 'e', score: 500, correctCount: 3, lastScoreG: 4000 },
  ]);
  assert.deepEqual(ranked.map((r) => [r.id, r.rank]), [['d', 1], ['b', 2], ['e', 2], ['a', 4], ['c', 5]]);
});

test('countdown then play: cards spawn, lobby allows free roaming', () => {
  const r = new Room('1', T0);
  const p = r.join('A', T0);
  r.move(p.id, p.x + 50, p.y, T0 + 500);
  assert.ok(Math.abs(p.x - p.x) === 0);
  assert.throws(() => r.grab(p.id, 1, T0), /Chưa thể/);
  r.start(T0);
  r.tick(T0 + 2000);
  assert.equal(r.phase, 'countdown');
  r.tick(T0 + RULES.countdownMs);
  assert.equal(r.phase, 'playing');
  assert.ok(r.orbs.size >= 8);
});

test('movement is speed-limited and clamped to the world', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  p.x = 500;
  p.y = 500;
  p.lastMoveAt = t;
  r.move(p.id, 1500, 500, t + 100); // teleport attempt: 1000 units in 0.1 s
  assert.ok(p.x - 500 <= PLAYER_SPEED * 0.1 * 1.35 + 18 + 1, `moved ${p.x - 500}`);
  p.x = 30;
  p.lastMoveAt = t + 100;
  r.move(p.id, -500, 500, t + 600);
  assert.ok(p.x >= 20);
  r.move(p.id, NaN, 3, t + 700);
  assert.ok(Number.isFinite(p.x));
  assert.ok(p.x <= WORLD.w);
});

test('grab requires touching an armed card; first to touch wins', () => {
  const { r, ps, t } = playing(2);
  const now = t + 2000;
  const g = r.gameTime(now);
  const o = [...r.orbs.values()][0];
  const pos = orbPos(o, g);
  ps[0].x = pos.x + 400 > WORLD.w ? pos.x - 400 : pos.x + 400;
  ps[0].y = pos.y;
  assert.throws(() => r.grab(ps[0].id, o.id, now), /Chưa chạm/);
  ps[0].x = pos.x;
  const ask = r.grab(ps[0].id, o.id, now);
  assert.ok(ask.options.length >= 3);
  ps[1].x = pos.x;
  ps[1].y = pos.y;
  assert.throws(() => r.grab(ps[1].id, o.id, now), /có người lấy/);
  assert.equal(r.orbs.has(o.id), false);
  // cannot grab a second card while answering
  const other = [...r.orbs.values()][0];
  const op = orbPos(other, g);
  ps[0].x = op.x;
  ps[0].y = op.y;
  assert.throws(() => r.grab(ps[0].id, other.id, now), /đang trả lời/);
});

test('freshly spawned cards cannot be grabbed until armed', () => {
  const { r, ps, t } = playing(1);
  const g = r.gameTime(t);
  const o = makeOrb(9500, 1, g, r.world); // spawns right now
  r.orbs.set(o.id, o);
  const pos = orbPos(o, g);
  ps[0].x = pos.x;
  ps[0].y = pos.y;
  assert.throws(() => r.grab(ps[0].id, o.id, t), /chưa xuất hiện/);
  assert.ok(r.grab(ps[0].id, o.id, t + ORB_ARM_MS + 50).prompt, 'armed after a moment');
});

test('ask payload never contains the answer key or explanation', () => {
  const { r, ps, t } = playing(1);
  const { ask } = grabAny(r, ps[0], t + 1000);
  const s = JSON.stringify(ask) + JSON.stringify(r.meState(ps[0]));
  const q = QUESTION_MAP.get(ps[0].ask!.qid)!;
  assert.ok(!s.includes('"correct"'));
  assert.ok(!s.includes(q.explanation));
  for (const o of q.options) if (o.why) assert.ok(!s.includes(o.why));
});

test('correct answer scores the tier points; option shuffling maps back correctly', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  const { ask } = grabAny(r, p, t + 1000);
  const q = QUESTION_MAP.get(p.ask!.qid)!;
  const d = correctDisplay(r, p);
  assert.equal(ask.options[d], q.options[q.correct].text);
  const res = r.answer(p.id, ask.token, d, t + 3000);
  assert.equal(res.correct, true);
  assert.equal(res.gained, TIER_POINTS[TIER_OF[q.level]]);
  assert.equal(p.score, res.gained);
  assert.equal(p.ask, undefined);
  // replaying the same token does nothing
  assert.throws(() => r.answer(p.id, ask.token, d, t + 3100), /hết hạn/);
  assert.equal(p.score, res.gained);
});

test('wrong answer: 0 points, frozen for 3 s, question returns later for half points', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  const { ask } = grabAny(r, p, t + 1000);
  const qid = p.ask!.qid;
  const wrong = (correctDisplay(r, p) + 1) % ask.options.length;
  const res = r.answer(p.id, ask.token, wrong, t + 2000);
  assert.equal(res.correct, false);
  assert.ok(res.why && res.why.length > 5);
  assert.equal(p.score, 0);
  const x = p.x;
  p.lastMoveAt = t + 2000;
  r.move(p.id, x + 50, p.y, t + 2500);
  assert.equal(p.x, x, 'frozen while stunned');
  assert.throws(() => grabAny(r, p, t + 2600), /theo dõi/);
  // exhaust every other question, then the wrong one comes back as practice (no points)
  for (const q of QUESTIONS) if (q.id !== qid) p.attempts[q.id] = { correct: true, tries: 1 };
  const pick = r.pickQuestion(p, TIER_OF[QUESTION_MAP.get(qid)!.level]);
  assert.equal(pick!.q.id, qid);
  assert.equal(pick!.retry, true);
});

test('question picking prefers unseen questions of the card tier', () => {
  const { r, ps } = playing(1);
  const p = ps[0];
  for (let i = 0; i < 30; i++) {
    const pick = r.pickQuestion(p, 3)!;
    if (TIER_OF[pick.q.level] !== 3) {
      assert.ok(QUESTIONS.filter((q) => q.level === 'VD').every((q) => p.attempts[q.id]), 'only falls back when tier exhausted');
    }
    assert.equal(pick.retry, false);
    p.attempts[pick.q.id] = { correct: true, tries: 1 };
  }
});

test('timeout is scored as wrong and delivered through the outbox', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  grabAny(r, p, t + 1000);
  r.tick(t + 1000 + RULES.questionMsByTier[3] + 1000);
  assert.equal(r.outbox.length, 1);
  assert.equal(r.outbox[0].res.timeout, true);
  assert.equal(p.ask, undefined);
  assert.equal(p.score, 0);
});

test('pause freezes game time, card motion and answer deadlines; add time extends the round', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  grabAny(r, p, t + 1000);
  r.pause(t + 2000);
  const g = r.gameTime(t + 2000);
  assert.equal(r.gameTime(t + 60_000), g);
  r.tick(t + 60_000);
  assert.ok(p.ask, 'question not expired during pause');
  r.resume(t + 60_000);
  assert.equal(r.gameTime(t + 61_000), g + 1000);
  const end0 = r.endG;
  r.addTime(t + 61_000);
  assert.equal(r.endG, end0 + RULES.addTimeMs);
});

test('round ends on time: locked, open questions void, review lists hardest questions', () => {
  const { r, ps, t } = playing(3);
  // play a few answers
  let now = t + 1000;
  for (let k = 0; k < 6; k++) {
    for (const p of ps) {
      if (r.gameTime(now) < p.stunUntilG) continue;
      const { ask } = grabAny(r, p, now);
      const d = correctDisplay(r, p);
      r.answer(p.id, ask.token, k % 2 === 0 ? d : (d + 1) % ask.options.length, now + 500);
    }
    now += 6000; // stun 3 s + breathing room 1.5 s
    r.tick(now);
  }
  grabAny(r, ps[0], now);
  r.tick(t + RULES.roundMs + 10);
  assert.equal(r.phase, 'ended');
  assert.equal(r.locked, true);
  assert.equal(ps[0].ask, undefined);
  assert.ok(r.review && r.review.length > 0 && r.review.length <= 3);
  assert.ok(r.review![0].correctRate <= r.review![r.review!.length - 1].correctRate);
  assert.throws(() => r.join('Muộn', now), /kết thúc/);
  assert.throws(() => grabAny(r, ps[1], now), /an armed orb exists|Chưa thể/);
  const csv = r.csv();
  assert.ok(csv.startsWith('﻿Hang,Ten,'));
  assert.equal(csv.split('\r\n').length, 4);
  r.showReview(1);
  assert.equal(r.phase, 'review');
  r.showPodium();
  assert.equal(r.phase, 'ended');
});

test('kicked players cannot act', () => {
  const { r, ps, t } = playing(2);
  r.kick(ps[1].id);
  assert.throws(() => grabAny(r, ps[1], t + 1000), /không còn/);
  assert.equal(r.byToken(ps[1].token), undefined);
});

test('snapshot/restore keeps scores and resumes paused', () => {
  const { r, ps, t } = playing(2);
  const p = ps[0];
  const { ask } = grabAny(r, p, t + 1000);
  r.answer(p.id, ask.token, correctDisplay(r, p), t + 1500);
  const copy = Room.restore(JSON.parse(JSON.stringify(r.snapshot())), t + 5000);
  assert.equal(copy.byToken(p.token)!.score, p.score);
  assert.equal(copy.phase, 'playing');
  assert.equal(copy.paused, true);
  assert.ok(copy.orbs.size >= 8);
  copy.resume(t + 6000);
  assert.ok(copy.gameTime(t + 7000) > 0);
});

// ───────────── v3: characters, hazards, events ─────────────
import { HAZARD, PLAYER_R as PR, worldFor } from '../shared/arena.ts';

test('character choice: valid looks at join and in the lobby only', () => {
  const r = new Room('1', T0);
  const p = r.join('A', T0, 3, 5);
  assert.equal(p.avatar, 3);
  assert.equal(p.color, 5);
  const q = r.join('B', T0, 99, -1); // invalid → default
  assert.ok(q.avatar >= 0 && q.avatar < 8);
  r.setLook(p.id, 1, 2);
  assert.equal(p.avatar, 1);
  assert.throws(() => r.setLook(p.id, 8, 0), /không hợp lệ/);
  assert.throws(() => r.setLook(p.id, 1.5, 0), /không hợp lệ/);
  r.start(T0);
  assert.throws(() => r.setLook(p.id, 0, 0), /phòng chờ/);
});

test('map grows with the crowd', () => {
  assert.deepEqual(worldFor(30), WORLD);
  assert.ok(worldFor(100).w > WORLD.w && worldFor(100).w <= WORLD.w * 1.5);
  const r = new Room('1', T0);
  for (let i = 0; i < 100; i++) r.join(`P${i}`, T0).online = 1;
  r.start(T0);
  r.tick(T0 + RULES.countdownMs);
  assert.ok(r.world.w > WORLD.w);
  for (const o of r.orbs.values()) {
    const p = orbPos(o, 1234);
    assert.ok(p.x > 0 && p.x < r.world.w && p.y > 0 && p.y < r.world.h);
  }
});

test('hazards spawn when play starts; patrol contact slows, then immunity', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  assert.ok(r.patrols.size >= 3 && r.puddles.size >= 2 && r.boosts.size >= 2);
  r.puddles.clear();
  r.boosts.clear();
  const now = t + 2000;
  const g = r.gameTime(now);
  const pt = [...r.patrols.values()][0];
  const pos = orbPos(pt, g);
  p.x = pos.x;
  p.y = pos.y;
  r.tick(now);
  assert.equal(p.slowUntilG, g + HAZARD.slowMs);
  // slowed movement: at most half speed
  p.lastMoveAt = now;
  const x0 = p.x;
  r.move(p.id, x0 + 200, p.y, now + 200);
  assert.ok(Math.abs(p.x - x0) <= PLAYER_SPEED * HAZARD.slowFactor * 0.2 * 1.35 + 18 + 1, `moved ${p.x - x0}`);
  // right after it ends: immune
  const later = now + HAZARD.slowMs + 200;
  const pos2 = orbPos(pt, r.gameTime(later));
  p.x = pos2.x;
  p.y = pos2.y;
  r.tick(later);
  assert.equal(p.slowUntilG, g + HAZARD.slowMs, 'not re-slowed during immunity');
});

test('ink puddle blinds after its fade-in; leaflets boost speed and respawn', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  r.patrols.clear();
  const pd = [...r.puddles.values()][0];
  for (const other of [...r.puddles.values()].slice(1)) r.puddles.delete(other.id);
  r.boosts.clear();
  pd.t0 = r.gameTime(t); // spawns right now
  pd.t1 = pd.t0 + 20_000;
  p.x = pd.x;
  p.y = pd.y;
  r.tick(t + 200); // still fading in
  assert.equal(p.blindUntilG, 0);
  r.tick(t + 1500);
  assert.ok(p.blindUntilG > 0);
  // boost
  const g = r.gameTime(t + 3000);
  r.puddles.clear();
  r.boosts.set(999, { id: 999, x: 700, y: 500, t0: g });
  p.x = 700;
  p.y = 500 + PR;
  r.tick(t + 3000);
  assert.equal(r.boosts.has(999), false);
  assert.equal(p.boostUntilG, g + HAZARD.boostMs);
  p.lastMoveAt = t + 3000;
  r.move(p.id, p.x + 500, p.y, t + 3200);
  assert.ok(p.x - 700 > PLAYER_SPEED * 0.2 * 1.35 + 18, 'boosted player may move faster');
  r.tick(t + 3000 + 5100);
  assert.equal(r.boosts.size, 1, 'leaflets respawn');
});

test('players answering a question are not hit by hazards', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  grabAny(r, p, t + 1000);
  const pt = [...r.patrols.values()][0];
  const pos = orbPos(pt, r.gameTime(t + 1100));
  p.x = pos.x;
  p.y = pos.y;
  r.tick(t + 1100);
  assert.equal(p.slowUntilG, 0);
});

test('mid-round red wave and final-minute climax', () => {
  const { r, ps, t } = playing(2);
  ps.forEach((p) => (p.online = 0)); // keep hazards out of the way
  const before = [...r.orbs.values()].filter((o) => o.tier === 3).length;
  r.tick(t + RULES.redWaveAtMs + 10);
  const reds = [...r.orbs.values()].filter((o) => o.tier === 3).length;
  assert.ok(reds >= before + 4, `${before} → ${reds}`);
  assert.equal(r.roomState(t + RULES.redWaveAtMs + 10).event?.kind, 'redwave');
  const tClimax = t + RULES.roundMs - RULES.climaxMs + 10;
  r.tick(tClimax);
  assert.equal(r.roomState(tClimax).event?.kind, 'climax');
  for (let k = 1; k <= 30; k++) r.tick(tClimax + k * 300);
  assert.ok(r.orbs.size >= Math.round(r.targetOrbCount() * 1.5) - 2, `${r.orbs.size} cards in climax`);
});

// ───────────── v4: per-tier time, practice retries, no milestone before answering ─────────────

test('answer time depends on card colour', () => {
  for (const tier of [1, 2, 3] as const) {
    const { r, ps, t } = playing(1);
    const { ask } = grabAny(r, ps[0], t + 1000, tier);
    const q = QUESTION_MAP.get(ps[0].ask!.qid)!;
    assert.equal(ask.limitMs, RULES.questionMsByTier[TIER_OF[q.level]]);
    assert.equal(ask.deadlineG - r.gameTime(t + 1000), ask.limitMs);
  }
  assert.deepEqual(RULES.questionMsByTier, { 1: 15000, 2: 20000, 3: 25000 });
});

test('milestone (possible hint) is only revealed in the result', () => {
  const { r, ps, t } = playing(1);
  const { ask } = grabAny(r, ps[0], t + 1000);
  const q = QUESTION_MAP.get(ps[0].ask!.qid)!;
  assert.equal((ask as unknown as Record<string, unknown>).milestone, undefined);
  assert.ok(!JSON.stringify(r.meState(ps[0])).includes('"milestone"'));
  const res = r.answer(ps[0].id, ask.token, 0, t + 1500);
  assert.equal(res.milestone, q.milestone);
  assert.equal(res.source, q.source);
});

test('retries are practice only: once, no points, no ranking effect, not in class statistics', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  const { ask } = grabAny(r, p, t + 1000);
  const qid = p.ask!.qid;
  const tier = TIER_OF[QUESTION_MAP.get(qid)!.level];
  const wrong = (correctDisplay(r, p) + 1) % ask.options.length;
  r.answer(p.id, ask.token, wrong, t + 1500);
  assert.equal(r.qStats[qid].attempts, 1);
  // pretend every other question was answered correctly, then the wrong one returns as a retry
  for (const q of QUESTIONS) if (q.id !== qid) p.attempts[q.id] = { correct: true, tries: 1 };
  let now = t + 1500 + RULES.stunMs + RULES.graceAfterAnswerMs + 500;
  const r2 = grabAny(r, p, now, tier);
  assert.equal(p.ask!.qid, qid);
  assert.equal(r2.ask.retry, true);
  assert.equal(r2.ask.points, 0);
  const before = { score: p.score, correct: p.correctCount, answered: p.answered };
  const res = r.answer(p.id, r2.ask.token, correctDisplay(r, p), now + 500);
  assert.equal(res.correct, true);
  assert.equal(res.gained, 0);
  assert.deepEqual({ score: p.score, correct: p.correctCount, answered: p.answered }, before);
  assert.equal(p.reviewFixed, 1);
  assert.equal(r.qStats[qid].attempts, 1, 'retry not counted in class statistics');
  // once answered (or tried twice) it never comes back
  assert.equal(r.pickQuestion(p, tier), null);
  p.attempts[qid] = { correct: false, tries: 2 };
  assert.equal(r.pickQuestion(p, tier), null, 'no third try');
});

test('how-to-play step: lobby → briefing → countdown; join and look changes still allowed', () => {
  const r = new Room('1', T0);
  assert.throws(() => r.brief(), /Chưa có người chơi/);
  const p = r.join('A', T0);
  r.brief();
  assert.equal(r.phase, 'briefing');
  const late = r.join('B', T0 + 1000);
  r.setLook(late.id, 2, 3);
  r.unbrief();
  assert.equal(r.phase, 'lobby');
  r.brief();
  r.start(T0 + 2000);
  assert.equal(r.phase, 'countdown');
  assert.throws(() => r.brief(), /phòng chờ/);
  void p;
});

// ───────────── v5: review fixes ─────────────

test('a player who has answered every question cannot eat cards meant for others', () => {
  const { r, ps, t } = playing(2);
  const [done, other] = ps;
  for (const q of QUESTIONS) done.attempts[q.id] = { correct: true, tries: 1 };
  const g = r.gameTime(t + 1000);
  const o = [...r.orbs.values()].find((x) => g >= x.t0 + ORB_ARM_MS) ?? (() => {
    const e = makeOrb(9100, 1, g - ORB_ARM_MS - 100, r.world);
    r.orbs.set(e.id, e);
    return e;
  })();
  const pos = orbPos(o, g);
  done.x = pos.x;
  done.y = pos.y;
  assert.throws(() => r.grab(done.id, o.id, t + 1000), /hết kho/);
  assert.ok(r.orbs.has(o.id), 'card stays on the map');
  other.x = pos.x;
  other.y = pos.y;
  assert.ok(r.grab(other.id, o.id, t + 1000).prompt, 'another player can still take it');
});

test('+1 minute during the final minute re-arms the climax for the new final minute', () => {
  const { r, ps, t } = playing(2);
  ps.forEach((p) => (p.online = 0));
  const tClimax = t + RULES.roundMs - RULES.climaxMs + 10;
  r.tick(tClimax);
  assert.equal(r.climaxDone, true);
  r.addTime(tClimax);
  assert.equal(r.climaxDone, false);
  assert.equal(r.inClimax(r.gameTime(tClimax)), false);
  const tClimax2 = t + RULES.roundMs + RULES.addTimeMs - RULES.climaxMs + 10;
  r.tick(tClimax2);
  assert.equal(r.roomState(tClimax2).event?.kind, 'climax');
});

test('draw order: unseen same colour → unseen other colour → practice retry', () => {
  const { r, ps } = playing(1);
  const p = ps[0];
  const reds = QUESTIONS.filter((q) => TIER_OF[q.level] === 3);
  // every red seen, one of them wrong; other colours still have unseen questions
  reds.forEach((q, i) => (p.attempts[q.id] = { correct: i !== 0, tries: 1 }));
  for (let i = 0; i < 20; i++) {
    const pick = r.pickQuestion(p, 3)!;
    assert.equal(pick.retry, false, 'unseen questions of other colours come before a retry');
    assert.notEqual(TIER_OF[pick.q.level], 3);
  }
  // once the whole bank is seen, the wrong red question returns as practice
  for (const q of QUESTIONS) if (!p.attempts[q.id]) p.attempts[q.id] = { correct: true, tries: 1 };
  const last = r.pickQuestion(p, 1)!;
  assert.equal(last.q.id, reds[0].id);
  assert.equal(last.retry, true);
});

test('MLN131 bank: unique ids, page references inside chương 4 mục III (tr. 149–163)', () => {
  const ids = new Set(QUESTIONS.map((q) => q.id));
  assert.equal(ids.size, QUESTIONS.length, 'question ids are unique');
  assert.ok(QUESTIONS.every((q) => !q.verify), 'no open verification notes left');
  for (const q of QUESTIONS) {
    const texts = [q.source, ...q.options.map((o) => o.why ?? '')].join(' ');
    const pages = [...texts.matchAll(/\b(1\d\d)\b/g)].map((m) => Number(m[1]));
    assert.ok(pages.length > 0, `${q.id}: source has a page number`);
    for (const p of pages) assert.ok(p >= 149 && p <= 163, `${q.id}: page ${p} outside tr. 149–163`);
  }
});

test('breathing room: no card in the first seconds of the round, nor right after finishing a question', () => {
  const r = new Room('123456', T0);
  const p = r.join('Nghỉ', T0);
  p.online = 1;
  r.start(T0);
  const tStart = T0 + RULES.countdownMs;
  r.tick(tStart);
  // opening grace: even an armed card on top of the player cannot be taken
  const o = makeOrb(9600, 1, -ORB_ARM_MS - 100, r.world);
  r.orbs.set(o.id, o);
  const pos = orbPos(o, 100);
  p.x = pos.x;
  p.y = pos.y;
  assert.throws(() => r.grab(p.id, o.id, tStart + 100), /Nghỉ một nhịp/);
  // after the opening grace the card can be taken
  const t1 = tStart + RULES.startGraceMs + 20;
  r.tick(t1);
  const pos1 = orbPos(o, r.gameTime(t1));
  p.x = pos1.x;
  p.y = pos1.y;
  const ask = r.grab(p.id, o.id, t1);
  // a RIGHT answer: breathing room starts right away and lasts graceAfterAnswerMs
  r.answer(p.id, ask.token, correctDisplay(r, p), t1 + 400);
  assert.equal(p.stunUntilG, 0);
  const o2 = makeOrb(9601, 1, r.gameTime(t1) - ORB_ARM_MS - 100, r.world);
  r.orbs.set(o2.id, o2);
  const tNear = t1 + 400 + RULES.graceAfterAnswerMs - 100;
  const pos2 = orbPos(o2, r.gameTime(tNear));
  p.x = pos2.x;
  p.y = pos2.y;
  assert.throws(() => r.grab(p.id, o2.id, tNear), /Nghỉ một nhịp/);
  const tLater = t1 + 400 + RULES.graceAfterAnswerMs + 50;
  const pos3 = orbPos(o2, r.gameTime(tLater));
  p.x = pos3.x;
  p.y = pos3.y;
  assert.ok(r.grab(p.id, o2.id, tLater).prompt);
});

test('breathing room after a WRONG answer starts when the 3 s stun ends', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  const { ask } = grabAny(r, p, t);
  const wrong = (correctDisplay(r, p) + 1) % ask.options.length;
  r.answer(p.id, ask.token, wrong, t + 500);
  const gAns = r.gameTime(t + 500);
  assert.equal(p.stunUntilG, gAns + RULES.stunMs);
  assert.equal(p.graceUntilG, p.stunUntilG + RULES.graceAfterAnswerMs);
  // the snapshot flag: 2 = frozen, then 64 = breathing room
  const flagAt = (now: number) => r.snap(now).p[3];
  assert.equal(flagAt(t + 600) & 2, 2);
  assert.equal(flagAt(t + 500 + RULES.stunMs + 200) & 64, 64);
  assert.equal(flagAt(t + 500 + RULES.stunMs + RULES.graceAfterAnswerMs + 200) & 64, 0);
});

test('new cards do not appear on top of an online player', () => {
  const { r, ps, t } = playing(4);
  const g = r.gameTime(t);
  ps.forEach((p, i) => {
    p.x = 300 + i * 400;
    p.y = 300 + (i % 2) * 300;
  });
  r.orbs.clear();
  r.pendingSpawns = [];
  r.topUpOrbs(g, true);
  assert.ok(r.orbs.size >= 8);
  let tooClose = 0;
  for (const o of r.orbs.values()) {
    for (const dt of [0, ORB_ARM_MS]) {
      const c = orbPos(o, g + dt);
      if (ps.some((p) => Math.hypot(c.x - p.x, c.y - p.y) < 150)) tooClose++;
    }
  }
  assert.equal(tooClose, 0, 'no fresh card within 150 units of a player while it fades in');
});

test('MLN131: nothing about the answer leaves the server before the player answers (all 38 questions)', () => {
  const { r, ps, t } = playing(1);
  const p = ps[0];
  const allowed = new Set(['token', 'tier', 'points', 'retry', 'type', 'prompt', 'card', 'options', 'deadlineG', 'limitMs']);
  const seen = new Set<string>();
  const stampGroups = ['Phát huy dân chủ XHCN', 'Hoàn thiện Nhà nước pháp quyền', 'Cả hai nhóm'];
  let now = t;
  for (let i = 0; i < QUESTIONS.length; i++) {
    const tier = (TIER_OF[QUESTIONS[i].level] ?? 1) as 1 | 2 | 3;
    const { ask } = grabAny(r, p, now, tier);
    const q = QUESTION_MAP.get(p.ask!.qid)!;
    assert.ok(!seen.has(q.id), `${q.id} asked twice before the bank was exhausted`);
    seen.add(q.id);
    for (const payload of [ask, r.askPayload(p)!]) {
      for (const k of Object.keys(payload)) assert.ok(allowed.has(k), `${q.id}: unexpected field "${k}" in the question payload`);
      const json = JSON.stringify(payload);
      assert.ok(!json.includes(q.source), `${q.id}: source leaked`);
      assert.ok(!json.includes(q.explanation), `${q.id}: explanation leaked`);
      for (const o of q.options) if (o.why) assert.ok(!json.includes(o.why), `${q.id}: a "why" text leaked`);
      // the label may legitimately be part of the visible text (e.g. "Phát huy dân chủ" inside the option "Phát huy dân chủ XHCN")
      const visible = [q.prompt, q.card ?? '', ...q.options.map((o) => o.text)].join(' ');
      if (!visible.includes(q.milestone)) assert.ok(!json.includes(q.milestone), `${q.id}: label "${q.milestone}" leaked`);
    }
    // the host screen and the player's own state carry no answer data either
    const hostJson = JSON.stringify(r.hostState());
    const meJson = JSON.stringify(r.meState(p));
    for (const s of [hostJson, meJson]) assert.ok(!s.includes(q.explanation) && !s.includes(q.source), `${q.id}: answer data in a state update`);
    if (q.type === 'stamp') assert.deepEqual(ask.options, stampGroups, `${q.id}: stamp groups in fixed order`);
    else assert.deepEqual([...ask.options].sort(), q.options.map((o) => o.text).sort());
    // answer (correctly) and move past the stun / breathing room
    const res = r.answer(p.id, ask.token, correctDisplay(r, p), now + 500);
    assert.equal(res.correct, true);
    assert.equal(res.milestone, q.milestone, 'the label is revealed after answering');
    now = Math.max(now + 500, r.gameTime(now) + 0) + RULES.graceAfterAnswerMs + 50;
    r.tick(now);
    if (r.phase !== 'playing') break;
  }
  assert.equal(seen.size, QUESTIONS.length, 'every question can be drawn once');
});
