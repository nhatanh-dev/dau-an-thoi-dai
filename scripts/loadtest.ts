/**
 * End-to-end simulation of a class against a running server.
 *   npx tsx scripts/loadtest.ts [url] [players] [playSeconds] [serverPid]
 * Bots join, roam in the lobby, then chase cards, grab them and answer (≈65 % correct).
 * Also exercises abuse cases and verifies the final scores against what bots were told.
 */
import { readFileSync } from 'node:fs';
import { io, type Socket } from 'socket.io-client';
import { QUESTIONS } from '../server/questions.js';
import type { AskPayload, HostState, MeState, Orb, ResultPayload, RoomState, Snapshot } from '../shared/types.js';
import { HAZARD, ORB_ARM_MS, ORB_R, PLAYER_R, PLAYER_SPEED, orbPos } from '../shared/arena.js';

const URL = process.argv[2] ?? 'http://localhost:3100';
const N = Number(process.argv[3] ?? 60);
const PLAY_S = Number(process.argv[4] ?? 60);
const PID = process.argv[5] ? Number(process.argv[5]) : undefined;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const results: { name: string; pass: boolean; detail?: string }[] = [];
const check = (name: string, pass: boolean, detail?: string) => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};
const connect = () =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
const call = (s: Socket, ev: string, payload: unknown, ms = 8000): Promise<any> =>
  new Promise((resolve) => s.timeout(ms).emit(ev, payload, (err: unknown, res: unknown) => resolve(err ? { ok: false, error: 'timeout' } : res)));

const cpuTicks = () => {
  if (!PID) return 0;
  const f = readFileSync(`/proc/${PID}/stat`, 'utf8').split(') ')[1].split(' ');
  return Number(f[11]) + Number(f[12]); // utime + stime (clock ticks)
};

const keyOf = (prompt: string, card?: string) => prompt + '|' + (card ?? '');
const BANK = new Map(QUESTIONS.map((q) => [keyOf(q.prompt, q.card), q]));

interface Bot {
  i: number;
  name: string;
  s: Socket;
  token: string;
  id: string;
  me?: MeState;
  x: number;
  y: number;
  ask?: AskPayload;
  busy: boolean;
  gained: number;
  grabs: number;
  grabLat: number[];
  stunUntilG: number;
  paused: boolean;
}

async function main() {
  console.log(`Target ${URL}, ${N} bots, ${PLAY_S}s of play`);
  const host = await connect();
  const created = await call(host, 'host:create', { password: process.env.HOST_PASSWORD ?? '' });
  check('host creates room', created.ok, created.code);
  const { code, hostToken } = created;
  let hs: HostState | undefined;
  let rs: RoomState | undefined;
  let orbs: Orb[] = [];
  let snap: Snapshot | undefined;
  host.on('host', (h: HostState) => (hs = h));
  host.on('state', (s: RoomState) => (rs = s));
  host.on('orbs', (o: Orb[]) => (orbs = o));
  host.on('snap', (s: Snapshot) => (snap = s));
  check('host attaches', (await call(host, 'host:attach', { code, hostToken })).ok);
  const g = () => (snap ? snap.g + (rs?.phase === 'playing' && !rs.paused ? Date.now() - snap.t : 0) : 0);

  const intruder = await connect();
  check('non-host cannot start the game', !(await call(intruder, 'host:action', { code, hostToken: 'x', action: 'start' })).ok);
  check('non-host cannot attach as host', !(await call(intruder, 'host:attach', { code, hostToken: hostToken.slice(0, -1) + 'x' })).ok);

  const t0 = Date.now();
  const bots: Bot[] = await Promise.all(
    Array.from({ length: N }, async (_, i) => {
      const s = await connect();
      const name = `SV ${String(i + 1).padStart(3, '0')} Đặng Thị Ánh`.slice(0, 24);
      const b: Bot = { i, name, s, token: '', id: '', x: 0, y: 0, busy: false, gained: 0, grabs: 0, grabLat: [], stunUntilG: 0, paused: false };
      s.on('me', (m: MeState) => {
        if (!b.me) {
          b.x = m.x;
          b.y = m.y;
        }
        b.me = m;
      });
      s.on('res', (res: ResultPayload) => {
        b.gained += res.gained;
        b.stunUntilG = res.stunUntilG;
        b.ask = undefined;
        b.busy = false;
      });
      const r = await call(s, 'player:join', { code, name, avatar: i % 8, color: i % 12 });
      if (!r.ok) throw new Error('join failed ' + r.error);
      b.token = r.token;
      b.id = r.playerId;
      return b;
    }),
  );
  check(`${N} players join concurrently`, bots.length === N, `${Date.now() - t0} ms`);
  check('duplicate name rejected', !(await call(intruder, 'player:join', { code, name: bots[0].name })).ok);
  await sleep(600);
  check('host sees all players', hs?.players.length === N, String(hs?.players.length));

  // ── lobby roaming + anti-teleport
  const b0 = bots[0];
  const startX = b0.x;
  b0.s.emit('mv', [startX + 900, b0.y]);
  await sleep(300);
  const p0 = () => {
    const s = snap!;
    for (let k = 0; k < s.p.length; k += 4) if (s.p[k] === b0.me!.idx) return { x: s.p[k + 1], y: s.p[k + 2] };
    return { x: NaN, y: NaN };
  };
  const moved = p0().x - startX;
  check('teleport attempt is clamped to legal speed', moved < 200, `moved ${moved} units`);
  b0.x = p0().x;

  // ── start
  const cpu0 = cpuTicks();
  const wall0 = Date.now();
  check('start', (await call(host, 'host:action', { code, hostToken, action: 'start' })).ok);
  while (rs?.phase !== 'playing') await sleep(50);
  await sleep(200);
  check('cards spawned for the class', orbs.length >= Math.min(48, Math.round(N * 0.45) + 6) - 1, `${orbs.length} cards`);

  // far grab (wait until cards are armed)
  await sleep(ORB_ARM_MS + 300);
  const far = orbs[0];
  const fp = orbPos(far, g());
  const farBot = bots[1];
  const fr = await call(farBot.s, 'grab', { orbId: far.id, pos: [fp.x > 800 ? 50 : 1550, fp.y > 500 ? 50 : 950] });
  check('grabbing a card out of reach is rejected', !fr.ok, fr.error);

  // ── bot behaviour loop
  let running = true;
  let contestDone = false;
  const tickBot = async (b: Bot) => {
    while (running) {
      await sleep(66);
      if (!running || b.busy || b.paused || rs?.paused) continue;
      const gn = g();
      if (gn < b.stunUntilG) continue;
      // chase nearest armed card
      let best: Orb | undefined;
      let bd = Infinity;
      for (const o of orbs) {
        if (gn - o.t0 < ORB_ARM_MS) continue;
        const p = orbPos(o, gn);
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      if (!best) continue;
      const tp = orbPos(best, gn + 150);
      const m = b.me;
      const f = m ? (gn < m.slowUntilG ? HAZARD.slowFactor : 1) * (gn < m.boostUntilG ? HAZARD.boostFactor : 1) : 1;
      const step = PLAYER_SPEED * f * 0.066;
      const dx = tp.x - b.x;
      const dy = tp.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        b.x += (dx / d) * Math.min(step, d);
        b.y += (dy / d) * Math.min(step, d);
      }
      b.s.volatile.emit('mv', [Math.round(b.x), Math.round(b.y)]);
      const cp = orbPos(best, g());
      if (Math.hypot(cp.x - b.x, cp.y - b.y) <= PLAYER_R + ORB_R[best.tier]) {
        b.busy = true;
        const ts = Date.now();
        const r = await call(b.s, 'grab', { orbId: best.id, pos: [Math.round(b.x), Math.round(b.y)] });
        b.grabLat.push(Date.now() - ts);
        if (!r.ok) {
          b.busy = false;
          continue;
        }
        b.grabs++;
        b.ask = r.ask as AskPayload;
        await sleep(800 + Math.random() * 3000);
        const q = BANK.get(keyOf(b.ask.prompt, b.ask.card));
        if (!q) throw new Error('question not found by prompt');
        const correctIdx = b.ask.options.indexOf(q.options[q.correct].text);
        const pick = Math.random() < 0.65 ? correctIdx : (correctIdx + 1) % b.ask.options.length;
        const ar = await call(b.s, 'answer', { token: b.ask.token, option: pick });
        if (ar.ok) {
          b.gained += ar.result.gained;
          b.stunUntilG = ar.result.stunUntilG;
          if (ar.result.correct !== (pick === correctIdx)) check('server agrees with answer key', false, b.name);
          // replay the same token must fail
          if (b.i % 7 === 0) {
            const again = await call(b.s, 'answer', { token: b.ask.token, option: correctIdx });
            if (again.ok) check('answer token cannot be reused', false, b.name);
          }
        }
        b.ask = undefined;
        b.busy = false;
      }
    }
  };

  // ── contest: two bots on the same card at the same moment (before the others start chasing)
  const loops: Promise<void>[] = [];
  {
    const [a, b] = [bots[0], bots[1]];
    a.paused = b.paused = true;
    const gn = g();
    const target = orbs.find((o) => gn - o.t0 > ORB_ARM_MS + 200)!;
    const tp = orbPos(target, g());
    // walk both there legally (server clamps speed), then grab simultaneously
    for (const bot of [a, b]) {
      for (let k = 0; k < 60; k++) {
        const p = orbPos(target, g());
        const dx = p.x - bot.x;
        const dy = p.y - bot.y;
        const d = Math.hypot(dx, dy);
        if (d < 5) break;
        bot.x += (dx / d) * Math.min(PLAYER_SPEED * 0.1, d);
        bot.y += (dy / d) * Math.min(PLAYER_SPEED * 0.1, d);
        bot.s.emit('mv', [Math.round(bot.x), Math.round(bot.y)]);
        await sleep(100);
      }
    }
    void tp;
    if (orbs.some((o) => o.id === target.id)) {
      const p = orbPos(target, g());
      const [ra, rb] = await Promise.all([
        call(a.s, 'grab', { orbId: target.id, pos: [Math.round(p.x), Math.round(p.y)] }),
        call(b.s, 'grab', { orbId: target.id, pos: [Math.round(p.x), Math.round(p.y)] }),
      ]);
      const wins = [ra, rb].filter((r) => r.ok).length;
      check('two players touching the same card: exactly one gets it', wins === 1, `wins=${wins}; ${ra.error ?? ''} ${rb.error ?? ''}`);
      // the winner reloads the page mid-question → question restored
      const winner = ra.ok ? a : b;
      const askBefore = (ra.ok ? ra : rb).ask as AskPayload;
      winner.s.disconnect();
      await sleep(200);
      winner.s = await connect();
      let restored: MeState | undefined;
      winner.s.on('me', (m: MeState) => (restored = m));
      const rr = await call(winner.s, 'player:resume', { code, token: winner.token });
      await sleep(300);
      check('reload mid-question restores the open question', rr.ok && restored?.ask?.token === askBefore.token);
      const bad = await call(winner.s, 'answer', { token: 'forged', option: 0 });
      check('answer with a forged token is rejected', !bad.ok, bad.error);
      const q = BANK.get(keyOf(askBefore.prompt, askBefore.card))!;
      const ci = askBefore.options.indexOf(q.options[q.correct].text);
      const ans = await call(winner.s, 'answer', { token: askBefore.token, option: ci });
      if (ans.ok) winner.gained += ans.result.gained;
      check('answer after reload is accepted and scored', ans.ok && ans.result.correct);
      winner.s.on('res', (res: ResultPayload) => (winner.gained += res.gained));
      contestDone = true;
    } else check('contest setup', false, 'card vanished before both arrived');
    a.paused = b.paused = false;
  }
  loops.push(...bots.map((b) => tickBot(b)));

  // ── pause / resume
  await sleep(5000);
  check('pause', (await call(host, 'host:action', { code, hostToken, action: 'pause' })).ok);
  await sleep(300);
  const gp1 = rs!.gameTime;
  const someOrb = orbs[0];
  const pr = await call(bots[3].s, 'grab', { orbId: someOrb.id, pos: [bots[3].x, bots[3].y] });
  check('no grabbing while paused', !pr.ok, pr.error);
  await sleep(1500);
  check('game clock frozen while paused', Math.abs(g() - gp1) < 50, `${g() - gp1} ms drift`);
  check('resume', (await call(host, 'host:action', { code, hostToken, action: 'resume' })).ok);

  // ── play
  const playUntil = Date.now() + PLAY_S * 1000;
  let maxLoop = 0;
  while (Date.now() < playUntil) {
    await sleep(2000);
    const h = await (await fetch(`${URL}/healthz`)).json();
    maxLoop = Math.max(maxLoop, h.loopMs);
  }
  const cpu1 = cpuTicks();
  const wall1 = Date.now();
  check('finish', (await call(host, 'host:action', { code, hostToken, action: 'finish' })).ok);
  running = false;
  await Promise.all(loops);
  await sleep(1200);

  // ── verify
  const board = hs!.leaderboard;
  let mismatch = '';
  for (const b of bots) {
    const row = board.find((r) => r.name === b.name);
    if (!row || row.score !== b.gained) {
      mismatch = `${b.name}: server ${row?.score} vs bot ${b.gained}`;
      break;
    }
  }
  check('every score equals the sum of points the server reported to that player', !mismatch, mismatch);
  const totalGrabs = bots.reduce((a, b) => a + b.grabs, 0);
  check('cards were caught and answered', totalGrabs > N, `${totalGrabs} grabs, ${hs!.stats.attempts} answers, ${Math.round((hs!.stats.correct / Math.max(1, hs!.stats.attempts)) * 100)}% correct`);
  const ordered = board.every((r, i, a) => i === 0 || a[i - 1].score > r.score || (a[i - 1].score === r.score && a[i - 1].correctCount >= r.correctCount));
  check('leaderboard ordered by score then correct count', ordered);
  check('review lists hardest questions', (hs!.review?.length ?? 0) > 0, `${hs!.review?.length} items`);
  check('contest scenario ran', contestDone);
  check('cannot join after the round ends', !(await call(intruder, 'player:join', { code, name: 'Muộn' })).ok);
  const late = await call(bots[5].s, 'grab', { orbId: 1, pos: [0, 0] });
  check('no grabbing after the round ends', !late.ok);

  const csvRes = await fetch(`${URL}/api/rooms/${code}/results.csv?token=${encodeURIComponent(hostToken)}`);
  const csv = await csvRes.text();
  check('CSV export with host token', csvRes.ok && csv.split('\r\n').length === N + 1, `${csv.split('\r\n').length - 1} rows`);
  check('CSV keeps Vietnamese text', csv.includes('Đặng Thị'));
  check('CSV without token forbidden', (await fetch(`${URL}/api/rooms/${code}/results.csv?token=nope`)).status === 403);

  const lat = bots.flatMap((b) => b.grabLat).sort((a, b) => a - b);
  const p = (x: number) => lat[Math.min(lat.length - 1, Math.floor(lat.length * x))];
  console.log(`grab ack latency: n=${lat.length} p50=${p(0.5)}ms p95=${p(0.95)}ms max=${lat[lat.length - 1]}ms`);
  check('grab ack p95 < 150 ms (same machine)', p(0.95) < 150, `${p(0.95)} ms`);
  console.log(`server tick loop avg (EWMA) max observed: ${maxLoop.toFixed(2)} ms per 100 ms tick`);
  if (PID) {
    const hz = 100;
    const cpuPct = ((cpu1 - cpu0) / hz / ((wall1 - wall0) / 1000)) * 100;
    console.log(`server CPU during play: ${cpuPct.toFixed(1)}% of one core (${N} players moving at ~15 Hz)`);
  }

  for (const b of bots) b.s.disconnect();
  host.disconnect();
  intruder.disconnect();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
