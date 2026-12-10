/**
 * Fill a room with bot players (for rehearsals and screenshots).
 *   npx tsx scripts/bots.ts <url> <roomCode> [count] [seconds]
 */
import { io, type Socket } from 'socket.io-client';
import { QUESTIONS } from '../server/questions.js';
import type { AskPayload, Orb, RoomState, Snapshot } from '../shared/types.js';
import { HAZARD, ORB_ARM_MS, ORB_R, PLAYER_R, PLAYER_SPEED, WORLD, orbPos } from '../shared/arena.js';

const [url = 'http://localhost:3000', code = '', countArg = '20', secArg = '600'] = process.argv.slice(2);
const N = Number(countArg);
const until = Date.now() + Number(secArg) * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NAMES = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hạnh', 'Hiếu', 'Hoa', 'Huy', 'Khánh', 'Lan', 'Linh', 'Long', 'Mai', 'Minh', 'Nam', 'Ngọc', 'Phúc', 'Quân', 'Quỳnh', 'Sơn', 'Tâm', 'Thảo', 'Thịnh', 'Trang', 'Trung', 'Tú', 'Vy'];
const FAM = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Huỳnh'];
const BANK = new Map(QUESTIONS.map((q) => [q.prompt + '|' + (q.card ?? ''), q]));
const call = (s: Socket, ev: string, p: unknown): Promise<any> => new Promise((r) => s.timeout(6000).emit(ev, p, (e: unknown, x: unknown) => r(e ? { ok: false } : x)));

async function bot(i: number) {
  const s = io(url, { transports: ['websocket'], forceNew: true });
  await new Promise((r) => s.once('connect', r));
  let st: RoomState | undefined;
  let orbs: Orb[] = [];
  let snap: Snapshot | undefined;
  let x = 0;
  let y = 0;
  let got = false;
  let fx = { slowUntilG: 0, boostUntilG: 0 };
  s.on('state', (v: RoomState) => (st = v));
  s.on('orbs', (v: Orb[]) => (orbs = v));
  s.on('snap', (v: Snapshot) => (snap = v));
  s.on('me', (m: { x: number; y: number; slowUntilG: number; boostUntilG: number }) => {
    fx = m;
    if (!got) {
      x = m.x;
      y = m.y;
      got = true;
    }
  });
  const name = `${FAM[i % FAM.length]} ${NAMES[(i * 7) % NAMES.length]} ${i + 1}`;
  const r = await call(s, 'player:join', { code, name, avatar: i % 8, color: (i * 5) % 12 });
  if (!r.ok) return console.error('join failed', r);
  const skill = 0.45 + Math.random() * 0.45;
  let stunUntil = 0;
  let wander = { x: Math.random() * WORLD.w, y: Math.random() * WORLD.h };
  const world = () => st?.world ?? WORLD;
  while (Date.now() < until) {
    await sleep(70);
    if (!st || st.phase === 'ended' || st.phase === 'review') continue;
    if (st.paused) continue;
    const g = snap ? snap.g + (st.phase === 'playing' ? Date.now() - snap.t : 0) : 0;
    let tx = wander.x;
    let ty = wander.y;
    let target: Orb | undefined;
    if (st.phase === 'playing') {
      if (g < stunUntil) continue;
      let bd = Infinity;
      for (const o of orbs) {
        if (g - o.t0 < ORB_ARM_MS) continue;
        const p = orbPos(o, g);
        const d = Math.hypot(p.x - x, p.y - y) * (o.tier === 3 ? 0.8 : 1);
        if (d < bd) {
          bd = d;
          target = o;
        }
      }
      if (target) ({ x: tx, y: ty } = orbPos(target, g + 200));
    } else if (Math.hypot(tx - x, ty - y) < 20) wander = { x: Math.random() * world().w, y: Math.random() * world().h };
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy);
    const f = st.phase === 'playing' ? (g < fx.slowUntilG ? HAZARD.slowFactor : 1) * (g < fx.boostUntilG ? HAZARD.boostFactor : 1) : 1;
    const step = PLAYER_SPEED * f * 0.07 * (st.phase === 'playing' ? 0.85 : 0.4);
    if (d > 1) {
      x += (dx / d) * Math.min(step, d);
      y += (dy / d) * Math.min(step, d);
      s.volatile.emit('mv', [Math.round(x), Math.round(y)]);
    }
    if (target) {
      const p = orbPos(target, g);
      if (Math.hypot(p.x - x, p.y - y) <= PLAYER_R + ORB_R[target.tier]) {
        const gr = await call(s, 'grab', { orbId: target.id, pos: [Math.round(x), Math.round(y)] });
        if (!gr.ok) continue;
        const ask = gr.ask as AskPayload;
        await sleep(2000 + Math.random() * 5000);
        const q = BANK.get(ask.prompt + '|' + (ask.card ?? ''))!;
        const ci = ask.options.indexOf(q.options[q.correct].text);
        const pick = Math.random() < skill ? ci : (ci + 1 + Math.floor(Math.random() * (ask.options.length - 1))) % ask.options.length;
        const ar = await call(s, 'answer', { token: ask.token, option: pick });
        if (ar.ok) stunUntil = ar.result.stunUntilG;
      }
    }
  }
  s.disconnect();
}

if (!code) {
  console.error('usage: tsx scripts/bots.ts <url> <roomCode> [count] [seconds]');
  process.exit(1);
}
await Promise.all(Array.from({ length: N }, (_, i) => bot(i)));
process.exit(0);
