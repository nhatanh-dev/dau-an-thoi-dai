/**
 * Balance playtest with bots following different strategies.
 *   npx tsx scripts/balance.ts [url] [botsPerStrategy] [seconds]
 * Accuracy and thinking time per card colour are ASSUMPTIONS (see ACC / THINK below),
 * chosen to model "harder cards are answered correctly less often and more slowly".
 */
import { io, type Socket } from 'socket.io-client';
import { QUESTIONS } from '../server/questions.js';
import type { AskPayload, HostState, MeState, Orb, RoomState, Snapshot } from '../shared/types.js';
import { HAZARD, ORB_ARM_MS, ORB_R, PLAYER_R, PLAYER_SPEED, orbPos } from '../shared/arena.js';

const URL = process.argv[2] ?? 'http://localhost:3100';
const PER = Number(process.argv[3] ?? 12);
const SECONDS = Number(process.argv[4] ?? 120);
const ACC = { 1: 0.85, 2: 0.7, 3: 0.55 } as const;
const THINK: Record<1 | 2 | 3, [number, number]> = { 1: [3000, 6000], 2: [5000, 9000], 3: [7000, 12000] };
const STRATS = ['gần nhất (mọi màu)', 'chỉ săn thẻ đỏ', 'chỉ săn thẻ xanh', 'đứng yên (không di chuyển)'] as const;
const BANK = new Map(QUESTIONS.map((q) => [q.prompt + '|' + (q.card ?? ''), q]));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const call = (s: Socket, ev: string, p: unknown): Promise<any> => new Promise((r) => s.timeout(8000).emit(ev, p, (e: unknown, x: unknown) => r(e ? { ok: false } : x)));
const connect = () => new Promise<Socket>((res) => { const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false }); s.once('connect', () => res(s)); });

const host = await connect();
const { code, hostToken } = await call(host, 'host:create', {});
let hs: HostState | undefined;
let rs: RoomState | undefined;
let orbs: Orb[] = [];
let snap: Snapshot | undefined;
host.on('host', (h: HostState) => (hs = h));
host.on('state', (s: RoomState) => (rs = s));
host.on('orbs', (o: Orb[]) => (orbs = o));
host.on('snap', (s: Snapshot) => (snap = s));
await call(host, 'host:attach', { code, hostToken });
const g = () => (snap ? snap.g + (rs?.phase === 'playing' && !rs.paused ? Date.now() - snap.t : 0) : 0);

const bots: { name: string; strat: number; s: Socket; x: number; y: number; me?: MeState }[] = [];
for (let k = 0; k < STRATS.length * PER; k++) {
  const strat = k % STRATS.length;
  const s = await connect();
  const b = { name: `B${k} ${strat}`, strat, s, x: 0, y: 0, me: undefined as MeState | undefined };
  s.on('me', (m: MeState) => {
    if (!b.me) {
      b.x = m.x;
      b.y = m.y;
    }
    b.me = m;
  });
  await call(s, 'player:join', { code, name: b.name });
  bots.push(b);
}
await call(host, 'host:action', { code, hostToken, action: 'start' });
while (rs?.phase !== 'playing') await sleep(50);
let running = true;

async function run(b: (typeof bots)[number]) {
  while (running) {
    await sleep(66);
    const gn = g();
    const m = b.me;
    if (!m || gn < m.stunUntilG) continue;
    const f = (gn < m.slowUntilG ? HAZARD.slowFactor : 1) * (gn < m.boostUntilG ? HAZARD.boostFactor : 1);
    let best: Orb | undefined;
    let bd = Infinity;
    for (const o of orbs) {
      if (gn - o.t0 < ORB_ARM_MS) continue;
      if (b.strat === 1 && o.tier !== 3) continue;
      if (b.strat === 2 && o.tier !== 1) continue;
      const p = orbPos(o, gn);
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (!best) continue;
    if (b.strat !== 3) {
      // strategy 3 never walks: it only answers cards that happen to drift over it
      const tp = orbPos(best, gn + 150);
      const dx = tp.x - b.x;
      const dy = tp.y - b.y;
      const d = Math.hypot(dx, dy);
      const step = PLAYER_SPEED * f * 0.066;
      if (d > 1) {
        b.x += (dx / d) * Math.min(step, d);
        b.y += (dy / d) * Math.min(step, d);
      }
      b.s.volatile.emit('mv', [Math.round(b.x), Math.round(b.y)]);
    }
    const cp = orbPos(best, g());
    if (Math.hypot(cp.x - b.x, cp.y - b.y) > PLAYER_R + ORB_R[best.tier]) continue;
    const gr = await call(b.s, 'grab', { orbId: best.id, pos: [Math.round(b.x), Math.round(b.y)] });
    if (!gr.ok) continue;
    const ask = gr.ask as AskPayload;
    const q = BANK.get(ask.prompt + '|' + (ask.card ?? ''))!;
    const [lo, hi] = THINK[ask.tier];
    await sleep(Math.min(ask.limitMs - 500, lo + Math.random() * (hi - lo)));
    const ci = ask.options.indexOf(q.options[q.correct].text);
    const pick = Math.random() < ACC[ask.tier] ? ci : (ci + 1) % ask.options.length;
    await call(b.s, 'answer', { token: ask.token, option: pick });
  }
}
const loops = bots.map(run);
await sleep(SECONDS * 1000);
await call(host, 'host:action', { code, hostToken, action: 'finish' });
running = false;
await Promise.all(loops);
await sleep(800);

const board = hs!.leaderboard;
console.log(`\n${bots.length} bots, ${SECONDS}s of play. Assumed accuracy: xanh 85%, vàng 70%, đỏ 55%`);
STRATS.forEach((name, i) => {
  const rows = board.filter((r) => r.name.endsWith(` ${i}`));
  const avg = rows.reduce((a, r) => a + r.score, 0) / rows.length;
  const avgC = rows.reduce((a, r) => a + r.correctCount, 0) / rows.length;
  const bestRank = Math.min(...rows.map((r) => r.rank));
  console.log(`${name.padEnd(22)} avg ${avg.toFixed(0).padStart(5)} điểm · ${avgC.toFixed(1)} câu đúng · hạng tốt nhất ${bestRank}`);
});
for (const b of bots) b.s.disconnect();
host.disconnect();
process.exit(0);
