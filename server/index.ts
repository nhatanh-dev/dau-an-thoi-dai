import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { GameError, Room, newRoomCode } from './game.js';
import { createStore } from './persist.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST_PASSWORD = process.env.HOST_PASSWORD ?? '';
const TICK_MS = 100; // game loop + position broadcast (10 Hz)
const HOST_EVERY_MS = 400;
const RANK_EVERY_MS = 1000;
const ROOM_TTL_MS = 48 * 3600 * 1000;

const rooms = new Map<string, Room>();
const store = createStore();
const needsSave = new Set<string>();

const app = express();
app.disable('x-powered-by');
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: process.env.CORS_ORIGIN?.split(',') ?? false },
  pingInterval: 10_000,
  pingTimeout: 8_000,
  maxHttpBufferSize: 10_000,
  perMessageDeflate: false,
});

// ───────────── HTTP ─────────────

const stats = { loopMs: 0, loopMax: 0 };
app.get('/healthz', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, store: store.kind, loopMs: +stats.loopMs.toFixed(2), loopMax: +stats.loopMax.toFixed(2), now: Date.now() });
});

app.get('/api/rooms/:code/results.csv', (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room || req.query.token !== room.hostToken) {
    res.status(403).send('Forbidden');
    return;
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ket-qua-${room.code}.csv"`);
  res.send(room.csv());
});

const here = dirname(fileURLToPath(import.meta.url));
const dist = [resolve(here, '../../dist'), resolve(here, '../dist'), resolve(process.cwd(), 'dist')].find((d) => existsSync(join(d, 'index.html')));
if (dist) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^\/(?!socket\.io|api|healthz).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(join(dist, 'index.html'));
  });
}

// ───────────── helpers ─────────────

type Ack = (res: unknown) => void;
const safeAck = (ack: unknown): Ack => (typeof ack === 'function' ? (ack as Ack) : () => {});

function limiter(limit: number, windowMs: number) {
  let count = 0;
  let start = Date.now();
  return () => {
    const now = Date.now();
    if (now - start > windowMs) {
      start = now;
      count = 0;
    }
    return ++count <= limit;
  };
}

function hostRoom(code: unknown, token: unknown): Room {
  const room = typeof code === 'string' ? rooms.get(code) : undefined;
  if (!room || typeof token !== 'string' || token !== room.hostToken) throw new GameError('Không có quyền quản trò.');
  return room;
}

/** Send everything a freshly attached socket needs. */
function sendFull(socket: Socket, room: Room) {
  const now = Date.now();
  socket.emit('state', room.roomState(now));
  socket.emit('roster', room.roster());
  socket.emit('orbs', room.orbList());
  socket.emit('hz', room.hazards());
  socket.emit('snap', room.snap(now));
}

function emitMe(room: Room, playerId: string, ranks?: Map<string, number>) {
  const p = room.players.get(playerId);
  if (p && !p.kicked) io.to(`p:${playerId}`).emit('me', room.meState(p, ranks ?? room.rankMap()));
}

function attachPlayer(socket: Socket, room: Room, playerId: string) {
  if (socket.data.playerId === playerId && socket.data.code === room.code) {
    // already attached (e.g. resume right after join): just resend the full state
    sendFull(socket, room);
    emitMe(room, playerId);
    return;
  }
  socket.data.code = room.code;
  socket.data.playerId = playerId;
  socket.join(`p:${playerId}`);
  socket.join(`r:${room.code}`);
  const p = room.players.get(playerId)!;
  p.online++;
  p.lastMoveAt = Date.now();
  room.hostDirty = true;
  sendFull(socket, room);
  emitMe(room, playerId);
}

// ───────────── sockets ─────────────

io.on('connection', (socket) => {
  const generalLimit = limiter(60, 5000);
  const moveLimit = limiter(40, 1000);
  const joinLimit = limiter(8, 60_000);
  const createLimit = limiter(5, 60_000);

  socket.use(([event], next) => {
    if (event === 'mv') return moveLimit() ? next() : undefined; // silently drop excess moves
    return generalLimit() ? next() : next(new Error('rate limited'));
  });

  const guard = (fn: (payload: Record<string, unknown>, ack: Ack) => void) => (payload: unknown, ack: unknown) => {
    const reply = safeAck(ack);
    try {
      fn((payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>, reply);
    } catch (e) {
      reply({ ok: false, error: e instanceof GameError ? e.message : 'Lỗi máy chủ.' });
      if (!(e instanceof GameError)) console.error(e);
    }
  };

  // ── host
  socket.on('host:create', guard((payload, ack) => {
    if (!createLimit()) throw new GameError('Thao tác quá nhanh, thử lại sau.');
    if (HOST_PASSWORD && payload.password !== HOST_PASSWORD) throw new GameError('Sai mật khẩu quản trò.');
    const room = new Room(newRoomCode(new Set(rooms.keys())), Date.now());
    rooms.set(room.code, room);
    needsSave.add(room.code);
    ack({ ok: true, code: room.code, hostToken: room.hostToken });
  }));

  socket.on('host:attach', guard((payload, ack) => {
    const room = hostRoom(payload.code, payload.hostToken);
    socket.data.hostOf = room.code;
    socket.join(`h:${room.code}`);
    socket.join(`r:${room.code}`);
    ack({ ok: true });
    sendFull(socket, room);
    socket.emit('host', room.hostState());
  }));

  socket.on('host:action', guard((payload, ack) => {
    const room = hostRoom(payload.code, payload.hostToken);
    const now = Date.now();
    switch (payload.action) {
      case 'brief': room.brief(); break;
      case 'unbrief': room.unbrief(); break;
      case 'start': room.start(now); break;
      case 'pause': room.pause(now); break;
      case 'resume': room.resume(now); break;
      case 'addTime': room.addTime(now); break;
      case 'finish': room.finish(now); break;
      case 'review': room.showReview(Number(payload.index ?? 0)); break;
      case 'podium': room.showPodium(); break;
      case 'kick': {
        const id = String(payload.playerId ?? '');
        room.kick(id);
        io.to(`p:${id}`).emit('player:kicked');
        io.in(`p:${id}`).socketsLeave([`p:${id}`, `r:${room.code}`]);
        break;
      }
      default: throw new GameError('Thao tác không hợp lệ.');
    }
    flush(room, now, true);
    ack({ ok: true });
  }));

  // ── player
  socket.on('room:check', guard((payload, ack) => {
    const room = typeof payload.code === 'string' ? rooms.get(payload.code.trim()) : undefined;
    ack({ ok: true, exists: !!room, joinable: !!room && !room.locked });
  }));

  socket.on('player:join', guard((payload, ack) => {
    if (!joinLimit()) throw new GameError('Thao tác quá nhanh, thử lại sau ít phút.');
    const code = typeof payload.code === 'string' ? payload.code.trim() : '';
    const room = rooms.get(code);
    if (!room) throw new GameError('Không tìm thấy phòng. Kiểm tra lại mã phòng.');
    const p = room.join(String(payload.name ?? ''), Date.now(), payload.avatar, payload.color);
    ack({ ok: true, token: p.token, playerId: p.id, code: room.code });
    attachPlayer(socket, room, p.id);
    needsSave.add(room.code);
  }));

  socket.on('player:resume', guard((payload, ack) => {
    const room = typeof payload.code === 'string' ? rooms.get(payload.code) : undefined;
    const p = room?.byToken(payload.token);
    if (!room || !p) {
      ack({ ok: false, error: 'Ván chơi trước đã kết thúc hoặc phòng đã đóng. Nhập mã phòng mới để vào chơi.' });
      return;
    }
    ack({ ok: true, playerId: p.id, name: p.name });
    attachPlayer(socket, room, p.id);
  }));

  socket.on('player:look', guard((payload, ack) => {
    const room = rooms.get(socket.data.code);
    const pid = socket.data.playerId as string | undefined;
    if (!room || !pid) throw new GameError('Bạn chưa vào phòng.');
    room.setLook(pid, payload.avatar, payload.color);
    ack({ ok: true });
  }));

  socket.on('mv', (payload: unknown) => {
    const room = rooms.get(socket.data.code);
    const pid = socket.data.playerId as string | undefined;
    if (!room || !pid || !Array.isArray(payload)) return;
    room.move(pid, payload[0], payload[1], Date.now());
  });

  socket.on('grab', guard((payload, ack) => {
    const room = rooms.get(socket.data.code);
    const pid = socket.data.playerId as string | undefined;
    if (!room || !pid) throw new GameError('Bạn chưa vào phòng.');
    if (Array.isArray(payload.pos)) room.move(pid, payload.pos[0], payload.pos[1], Date.now());
    const ask = room.grab(pid, payload.orbId, Date.now());
    ack({ ok: true, ask });
  }));

  socket.on('answer', guard((payload, ack) => {
    const room = rooms.get(socket.data.code);
    const pid = socket.data.playerId as string | undefined;
    if (!room || !pid) throw new GameError('Bạn chưa vào phòng.');
    const result = room.answer(pid, payload.token, payload.option, Date.now());
    ack({ ok: true, result });
    needsSave.add(room.code);
  }));

  socket.on('disconnect', () => {
    const room = rooms.get(socket.data.code);
    const pid = socket.data.playerId as string | undefined;
    if (room && pid) {
      const p = room.players.get(pid);
      if (p) p.online = Math.max(0, p.online - 1);
      room.hostDirty = true;
    }
  });
});

// ───────────── loop ─────────────

const lastHost = new Map<string, number>();
const lastRank = new Map<string, { at: number; version: number }>();

function flush(room: Room, now: number, forceHost = false) {
  const r = `r:${room.code}`;
  if (room.stateDirty) {
    room.stateDirty = false;
    io.to(r).emit('state', room.roomState(now));
    needsSave.add(room.code);
  }
  if (room.rosterDirty) {
    room.rosterDirty = false;
    io.to(r).emit('roster', room.roster());
  }
  if (room.orbsDirty) {
    room.orbsDirty = false;
    io.to(r).emit('orbs', room.orbList());
  }
  if (room.hazardsDirty) {
    room.hazardsDirty = false;
    io.to(r).emit('hz', room.hazards());
  }
  for (const { playerId, res } of room.outbox.splice(0)) io.to(`p:${playerId}`).emit('res', res);

  // ranks shown on each phone refresh at most once per second
  const lr = lastRank.get(room.code);
  if (!lr || (lr.version !== room.scoreVersion && now - lr.at >= RANK_EVERY_MS)) {
    lastRank.set(room.code, { at: now, version: room.scoreVersion });
    for (const p of room.players.values()) if (p.online > 0) room.meDirty.add(p.id);
  }
  if (room.meDirty.size) {
    const ranks = room.rankMap();
    for (const id of room.meDirty) emitMe(room, id, ranks);
    room.meDirty.clear();
  }
  if (room.hostDirty && (forceHost || now - (lastHost.get(room.code) ?? 0) >= HOST_EVERY_MS)) {
    room.hostDirty = false;
    lastHost.set(room.code, now);
    io.to(`h:${room.code}`).emit('host', room.hostState());
    needsSave.add(room.code);
  }
}

setInterval(() => {
  const t0 = performance.now();
  const now = Date.now();
  for (const room of rooms.values()) {
    // one broken room must never take the whole server down
    try {
      room.tick(now);
      flush(room, now);
      if (room.phase === 'lobby' || room.phase === 'briefing' || room.phase === 'countdown' || room.phase === 'playing') {
        io.to(`r:${room.code}`).volatile.emit('snap', room.snap(now));
      }
    } catch (e) {
      console.error(`room ${room.code} tick failed`, e);
    }
  }
  const dt = performance.now() - t0;
  stats.loopMs = stats.loopMs * 0.95 + dt * 0.05;
  stats.loopMax = Math.max(stats.loopMax * 0.999, dt);
}, TICK_MS);

let saving = false;
setInterval(async () => {
  if (saving || needsSave.size === 0) return;
  saving = true;
  const codes = [...needsSave];
  needsSave.clear();
  try {
    const list = store.kind === 'file' ? [...rooms.values()] : codes.map((c) => rooms.get(c)).filter((r): r is Room => !!r);
    await store.save(list.map((r) => r.snapshot()));
  } catch (e) {
    console.error('persist failed', e);
    codes.forEach((c) => needsSave.add(c));
  } finally {
    saving = false;
  }
}, 2000);

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) if (now - room.createdAt > ROOM_TTL_MS) rooms.delete(code);
}, 3600 * 1000);

// ───────────── boot ─────────────

(async () => {
  try {
    const snaps = await store.loadAll();
    let n = 0;
    for (const s of snaps) {
      try {
        rooms.set(s.code, Room.restore(s, Date.now()));
        n++;
      } catch (e) {
        console.warn(`skipped room ${s?.code}: ${(e as Error).message}`);
      }
    }
    if (n) console.log(`restored ${n} room(s) from ${store.kind}`);
  } catch (e) {
    console.error('restore failed', e);
  }
  httpServer.listen(PORT, () => {
    console.log(`Dấu Ấn Thời Đại server on :${PORT} (store: ${store.kind}, static: ${dist ?? 'none'})`);
  });
})();
