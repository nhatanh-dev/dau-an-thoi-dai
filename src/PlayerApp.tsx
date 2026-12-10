import { useCallback, useEffect, useRef, useState } from 'react';
import type { AskPayload, MeState, ResultPayload } from '../shared/types';
import { NAME_MAX as NAME_LIMIT, RULES } from '../shared/types';
import { AVATARS, HAZARD, ORB_ARM_MS, ORB_R, PLAYER_COLORS, PLAYER_R, PLAYER_SPEED, clampToWorld, orbPos } from '../shared/arena';
import { call, fmtClock, load, save, sfx, socket, OPTION_LETTERS, TIER_COLOR, TIER_LABEL, TYPE_LABEL } from './lib';
import { ConnectionBanner, Masthead, MuteButton, StampMark } from './components';
import { drawArena, drawInkOverlay, drawMinimap, gameNow, store, useStoreVersion, worldNow } from './arena';
import { AvatarPicker, type Look } from './AvatarPicker';
import { Guide } from './Guide';

interface PlayerSession {
  code: string;
  token: string;
  name: string;
}
const KEY = 'dat:player';

export default function PlayerApp() {
  const [session, setSession] = useState<PlayerSession | null>(() => load<PlayerSession | null>(KEY, null));
  const [kicked, setKicked] = useState(false);
  const [notice, setNotice] = useState('');
  const [attached, setAttached] = useState(false);
  const urlCode = new URLSearchParams(location.search).get('code') ?? '';

  useEffect(() => {
    if (session && urlCode && urlCode !== session.code) {
      setSession(null);
      save(KEY, null);
    }
    const onKicked = () => {
      setKicked(true);
      save(KEY, null);
    };
    socket.on('player:kicked', onKicked);
    return () => {
      socket.off('player:kicked', onKicked);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!session) return;
    const resume = () =>
      call('player:resume', { code: session.code, token: session.token }).then((r) => {
        if (r.ok) setAttached(true);
        else if (r.error && !r.error.startsWith('Mất kết nối')) {
          setNotice(r.error);
          setSession(null);
          save(KEY, null);
        }
      });
    socket.on('connect', resume);
    if (socket.connected) resume();
    return () => {
      socket.off('connect', resume);
    };
  }, [session]);

  if (kicked) {
    return (
      <div className="page paper phone">
        <div className="center-card">
          <h2>Bạn đã được mời ra khỏi phòng</h2>
          <p className="muted">Liên hệ quản trò nếu có nhầm lẫn.</p>
          <button className="btn" onClick={() => location.assign('/')}>Về trang tham gia</button>
        </div>
      </div>
    );
  }
  if (!session) {
    return (
      <JoinScreen
        initialCode={urlCode}
        notice={notice}
        onJoined={(s) => {
          save(KEY, s);
          setNotice('');
          setAttached(true);
          setSession(s);
        }}
      />
    );
  }
  if (!attached) {
    return (
      <div className="page paper phone">
        <ConnectionBanner />
        <div className="center-card">
          <p className="muted">Đang vào phòng {session.code}…</p>
        </div>
      </div>
    );
  }
  return <PlayerGame />;
}

// ───────────── join ─────────────

function JoinScreen({ initialCode, notice, onJoined }: { initialCode: string; notice: string; onJoined: (s: PlayerSession) => void }) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState('');
  const [look, setLook] = useState<Look>(() => load<Look>('dat:look', { avatar: Math.floor(Math.random() * AVATARS.length), color: Math.floor(Math.random() * PLAYER_COLORS.length) }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const nameLen = name.normalize('NFC').replace(/\s+/g, ' ').trim().length;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    sfx.unlock();
    setBusy(true);
    setError('');
    save('dat:look', look);
    const r = await call<{ ok: boolean; error?: string; token: string; code: string }>('player:join', { code: code.trim(), name, avatar: look.avatar, color: look.color });
    setBusy(false);
    if (!r.ok) return setError(r.error ?? 'Không vào được phòng.');
    sfx.stamp();
    onJoined({ code: r.code, token: r.token, name: name.trim() });
  };
  return (
    <div className="page paper phone join">
      <ConnectionBanner />
      <Masthead sub="Săn tư liệu 1930 — 1939" />
      <form className="join-form" onSubmit={submit}>
        <label className="field">
          <span>Mã phòng</span>
          <input inputMode="numeric" pattern="[0-9]*" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="6 chữ số" className="mono big-input" required />
        </label>
        <label className="field">
          <span>
            Tên hiển thị <span className={`name-count${nameLen > NAME_LIMIT ? ' over' : ''}`}>{nameLen}/{NAME_LIMIT}</span>
          </span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_LIMIT * 2} placeholder={`Tên gọi ngắn, tối đa ${NAME_LIMIT} ký tự`} required autoComplete="nickname" />
        </label>
        <div className="field">
          <span>Chọn nhân vật: {AVATARS[look.avatar]}</span>
          <AvatarPicker value={look} onChange={setLook} />
        </div>
        <button className="btn primary big" disabled={busy || code.length !== 6 || !name.trim() || nameLen > NAME_LIMIT}>
          {busy ? 'Đang vào…' : 'Vào phòng'}
        </button>
        {error ? <p className="error">{error}</p> : notice && <p className="notice-note">{notice}</p>}
        <p className="muted small">
          Không cần tài khoản. Chơi được trên điện thoại hoặc laptop.{' '}
          <button type="button" className="link-btn" onClick={() => setGuide(true)}>
            Cách chơi?
          </button>
        </p>
      </form>
      {guide && (
        <div className="modal-backdrop fixed" onClick={() => setGuide(false)}>
          <div className="ask-card guide-card" onClick={(e) => e.stopPropagation()}>
            <div className="guide-card-head">
              <h3>Cách chơi</h3>
              <button type="button" className="icon-btn" onClick={() => setGuide(false)} aria-label="Đóng">
                ✕
              </button>
            </div>
            <Guide compact />
          </div>
        </div>
      )}
    </div>
  );
}

// ───────────── game ─────────────

const SEND_EVERY_MS = 66;
const RESULT_CLOSE_GRACE_MS = 500;
const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

function PlayerGame() {
  useStoreVersion();
  const st = store.state;
  const phase = st?.phase ?? 'lobby';
  const [me, setMe] = useState<MeState | null>(() => store.me ?? null);
  const [ask, setAsk] = useState<AskPayload | null>(() => store.me?.ask ?? null);
  const [result, setResult] = useState<(ResultPayload & ResultExtras) | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);

  // mutable game refs (no re-render per frame)
  const pos = useRef<{ x: number; y: number } | null>(null);
  const keys = useRef(new Set<string>());
  const stick = useRef<{ id: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  const grabbing = useRef(false);
  const exhausted = useRef(false);
  const [allDone, setAllDone] = useState(false);
  const blocked = useRef(new Map<number, number>()); // orbId -> until (ms)
  const lastSent = useRef({ at: 0, x: -1, y: -1 });
  const meRef = useRef<MeState | null>(store.me ?? null);
  const askRef = useRef<AskPayload | null>(null);
  askRef.current = ask;
  // no card is touched while the result panel is open (it covers the map), nor right after it closes
  const resultOpen = useRef(false);
  const resultClosedAt = useRef(0);
  useEffect(() => {
    if (result) resultOpen.current = true;
    else if (resultOpen.current) {
      resultOpen.current = false;
      resultClosedAt.current = Date.now();
    }
  }, [result]);

  // ── socket: personal state + timeout results
  useEffect(() => {
    const onMe = (m: MeState) => {
      const prev = meRef.current;
      if (prev && store.state?.phase === 'playing') {
        if (m.slowUntilG > prev.slowUntilG) {
          sfx.slow();
          navigator.vibrate?.(60);
          setToast({ text: 'Bị mật thám bám theo — chậm lại!', tone: 'ink' });
        }
        if (m.blindUntilG > prev.blindUntilG) {
          sfx.splat();
          navigator.vibrate?.([30, 40, 30]);
          setToast({ text: 'Dính mực kiểm duyệt — không thấy thẻ!', tone: 'ink' });
        }
        if (m.boostUntilG > prev.boostUntilG) {
          sfx.whoosh();
          setToast({ text: 'Nhặt được truyền đơn — tăng tốc!', tone: 'gold' });
        }
      }
      meRef.current = m;
      setMe(m);
      if (!pos.current || Math.hypot(pos.current.x - m.x, pos.current.y - m.y) > 160) pos.current = { x: m.x, y: m.y };
      if (m.ask && !askRef.current) setAsk(m.ask);
      if (!m.ask && askRef.current && store.state?.phase !== 'playing') setAsk(null);
    };
    const onRes = (r: ResultPayload) => showResult(r);
    socket.on('me', onMe);
    socket.on('res', onRes);
    return () => {
      socket.off('me', onMe);
      socket.off('res', onRes);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showResult = useCallback((res: ResultPayload) => {
    const a0 = askRef.current;
    const mine = a0 && a0.token === res.token ? a0 : undefined;
    const r = {
      ...res,
      correctText: mine?.options[res.correctOption],
      promptText: mine?.prompt,
      cardText: mine?.card,
      chosenText: mine && res.chosen !== undefined ? mine.options[res.chosen] : undefined,
    };
    askRef.current = null;
    setAsk((a) => (a && a.token === r.token ? null : a));
    if (r.correct) {
      sfx.correct();
      navigator.vibrate?.(50);
      setResult(r);
    } else {
      sfx.wrong();
      navigator.vibrate?.([40, 60, 40]);
      setResult(r);
    }
  }, []);

  // ── keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keys.current.add(k);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // ── joystick (touch / drag anywhere on the map)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const R = 56;
    const show = (on: boolean) => {
      if (baseRef.current) baseRef.current.style.display = on ? 'block' : 'none';
    };
    const place = () => {
      const s = stick.current;
      if (!s || !baseRef.current || !knobRef.current) return;
      baseRef.current.style.transform = `translate(${s.ox - R}px, ${s.oy - R}px)`;
      knobRef.current.style.transform = `translate(${s.dx * R}px, ${s.dy * R}px)`;
    };
    const onDown = (e: PointerEvent) => {
      if (stick.current || (e.target as HTMLElement).closest('.no-stick')) return;
      sfx.unlock();
      el.setPointerCapture(e.pointerId);
      const rect = el.getBoundingClientRect();
      stick.current = { id: e.pointerId, ox: e.clientX - rect.left, oy: e.clientY - rect.top, dx: 0, dy: 0 };
      show(true);
      place();
    };
    const onMove = (e: PointerEvent) => {
      const s = stick.current;
      if (!s || s.id !== e.pointerId) return;
      const rect = el.getBoundingClientRect();
      let dx = (e.clientX - rect.left - s.ox) / R;
      let dy = (e.clientY - rect.top - s.oy) / R;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      s.dx = dx;
      s.dy = dy;
      place();
    };
    const onUp = (e: PointerEvent) => {
      if (stick.current?.id !== e.pointerId) return;
      stick.current = null;
      show(false);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // ── main loop: move, send, detect touches, draw
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const canvas = canvasRef.current;
      const m = meRef.current;
      const s = store.state;
      if (!canvas || !m || !s) return;
      if (!pos.current) pos.current = { x: m.x, y: m.y };
      const g = gameNow();
      const stunned = s.phase === 'playing' && g < m.stunUntilG;
      const busy = !!askRef.current;
      const reading = resultOpen.current || Date.now() - resultClosedAt.current < RESULT_CLOSE_GRACE_MS;
      const canMove = (s.phase === 'lobby' || s.phase === 'briefing' || s.phase === 'countdown' || s.phase === 'playing') && !s.paused && !busy && !stunned;
      const playingNow = s.phase === 'playing';
      const slowed = playingNow && g < m.slowUntilG;
      const blind = playingNow && g < m.blindUntilG;
      const boosted = playingNow && g < m.boostUntilG;
      const factor = (slowed ? HAZARD.slowFactor : 1) * (boosted ? HAZARD.boostFactor : 1);
      const W = worldNow();

      // input → velocity
      let vx = 0;
      let vy = 0;
      const k = keys.current;
      if (k.has('a') || k.has('arrowleft')) vx -= 1;
      if (k.has('d') || k.has('arrowright')) vx += 1;
      if (k.has('w') || k.has('arrowup')) vy -= 1;
      if (k.has('s') || k.has('arrowdown')) vy += 1;
      const kl = Math.hypot(vx, vy);
      if (kl > 0) {
        vx /= kl;
        vy /= kl;
      } else if (stick.current) {
        vx = stick.current.dx;
        vy = stick.current.dy;
      }
      if (canMove && (vx || vy)) {
        const c = clampToWorld(pos.current.x + vx * PLAYER_SPEED * factor * dt, pos.current.y + vy * PLAYER_SPEED * factor * dt, W);
        pos.current = c;
      }
      const vel = canMove ? { vx: vx * PLAYER_SPEED * factor, vy: vy * PLAYER_SPEED * factor } : { vx: 0, vy: 0 };
      const p = pos.current;
      const now = Date.now();
      if (canMove && now - lastSent.current.at >= SEND_EVERY_MS && (Math.abs(p.x - lastSent.current.x) > 0.5 || Math.abs(p.y - lastSent.current.y) > 0.5)) {
        lastSent.current = { at: now, x: p.x, y: p.y };
        socket.volatile.emit('mv', [Math.round(p.x), Math.round(p.y)]);
      }

      // touch detection
      if (s.phase === 'playing' && !s.paused && canMove && !grabbing.current && !exhausted.current && !reading && g >= RULES.startGraceMs && g >= m.graceUntilG) {
        // touch the NEAREST card (several can overlap the player)
        let target: (typeof store.orbs)[number] | undefined;
        let best = Infinity;
        for (const o of store.orbs) {
          if (g - o.t0 < ORB_ARM_MS) continue;
          const until = blocked.current.get(o.id);
          if (until && until > now) continue;
          const op = orbPos(o, g);
          const gap = Math.hypot(op.x - p.x, op.y - p.y) - (PLAYER_R + ORB_R[o.tier] + 4);
          if (gap <= 0 && gap < best) {
            best = gap;
            target = o;
          }
        }
        if (target) {
          const o = target;
          grabbing.current = true;
          call<{ ok: boolean; error?: string; ask: AskPayload }>('grab', { orbId: o.id, pos: [Math.round(p.x), Math.round(p.y)] }, 4000).then((r) => {
            grabbing.current = false;
            if (r.ok && r.ask) {
              askRef.current = r.ask;
              sfx.card(r.ask.tier);
              navigator.vibrate?.(25);
              setResult(null);
              setAsk(r.ask);
            } else {
              if (r.error && /hết kho/.test(r.error)) {
                // nothing left to answer: stop touching cards (they stay for others)
                exhausted.current = true;
                setAllDone(true);
                return;
              }
              blocked.current.set(o.id, Date.now() + (r.error?.includes('có người lấy') ? 60_000 : 700));
            }
          });
        }
      }

      // draw
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const wCss = canvas.clientWidth;
      const hCss = canvas.clientHeight;
      if (canvas.width !== Math.round(wCss * dpr) || canvas.height !== Math.round(hCss * dpr)) {
        canvas.width = Math.round(wCss * dpr);
        canvas.height = Math.round(hCss * dpr);
      }
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // same amount of world for everyone (~640 units across the short side); phones in portrait zoom to fill the height
      const scale = Math.max(0.5, Math.min(1.4, Math.max(Math.min(wCss, hCss) / 640, hCss / W.h, wCss / W.w)));
      const vw = wCss / scale;
      const vh = hCss / scale;
      const cx = vw >= W.w ? W.w / 2 : Math.min(W.w - vw / 2, Math.max(vw / 2, p.x));
      const cy = vh >= W.h ? W.h / 2 : Math.min(W.h - vh / 2, Math.max(vh / 2, p.y));
      const flags = (busy ? 1 : 0) | (stunned ? 2 : 0) | (playingNow && !stunned && !busy && (reading || g < RULES.startGraceMs || g < m.graceUntilG) ? 64 : 0) | (slowed ? 8 : 0) | (blind ? 16 : 0) | (boosted ? 32 : 0);
      drawArena(ctx, wCss, hCss, { cx, cy, scale }, { selfIdx: m.idx, self: { x: p.x, y: p.y, ...vel, flags }, hideOrbs: !playingNow, blind });
      if (blind) drawInkOverlay(ctx, wCss, hCss, Math.min(1, (m.blindUntilG - g) / 600));
      const mini = miniRef.current;
      if (mini && s.phase === 'playing') {
        const mctx = mini.getContext('2d')!;
        if (mini.width !== mini.clientWidth * dpr) {
          mini.width = mini.clientWidth * dpr;
          mini.height = mini.clientHeight * dpr;
        }
        mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawMinimap(mctx, mini.clientWidth, mini.clientHeight, p, { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh }, blind);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // countdown / timer ticking for HUD
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);

  const eventKey = st?.event ? `${st.event.kind}` : '';
  useEffect(() => {
    if (eventKey) {
      sfx.alarm();
      navigator.vibrate?.([80, 60, 80]);
    }
  }, [eventKey]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(id);
  }, [toast]);

  // auto-close the correct-answer panel; wrong answers close when the freeze ends
  useEffect(() => {
    if (!result) return;
    const g = gameNow();
    // wrong answers stay open longer so the explanation can be read (player can close after the freeze)
    const ms = result.correct ? 2200 : Math.max(10_000, result.stunUntilG - g + 300);
    const id = setTimeout(() => setResult(null), ms);
    return () => clearTimeout(id);
  }, [result]);

  const answer = async (i: number) => {
    const a = askRef.current;
    if (!a) return;
    sfx.select();
    const r = await call<{ ok: boolean; error?: string; result: ResultPayload }>('answer', { token: a.token, option: i }, 5000);
    if (r.ok) showResult(r.result);
    else {
      setAsk(null);
      if (r.error) setToast({ text: r.error, tone: 'ink' });
    }
  };

  if (phase === 'ended' || phase === 'review') return <EndScreen me={me} phase={phase} />;

  const g = gameNow();
  const remaining = st?.endG !== undefined ? st.endG - g : RULES.roundMs;
  const countdown = phase === 'countdown' && st?.countdownEndsAt ? Math.ceil((st.countdownEndsAt - Date.now()) / 1000) : 0;
  const stunLeft = me && phase === 'playing' ? me.stunUntilG - g : 0;

  return (
    <div className="game-wrap" ref={wrapRef}>
      <ConnectionBanner />
      <canvas ref={canvasRef} className="arena-canvas" />
      <div className="hud no-stick">
        <div className="hud-left">
          <span className="hud-name">{me?.name}</span>
          <span className="hud-score">
            <b>{(me?.score ?? 0).toLocaleString('vi-VN')}</b> điểm{me?.rank ? ` · #${me.rank}/${me.totalPlayers}` : ''}
          </span>
        </div>
        <div className="hud-right">
          {phase === 'playing' && <span className={`hud-timer ${remaining < 30_000 ? 'urgent' : ''}`}>{fmtClock(remaining)}</span>}
          <MuteButton />
        </div>
      </div>
      {phase === 'playing' && <canvas ref={miniRef} className="minimap no-stick" />}
      <div className="stick-base" ref={baseRef}>
        <div className="stick-knob" ref={knobRef} />
      </div>

      {phase === 'lobby' && (
        <div className="lobby-hint no-stick">
          <StampMark text="Đã vào phòng" tone="olive" className="pop" />
          <p>Chờ quản trò bắt đầu…</p>
          <p className="small">
            Tập di chuyển: {isTouch ? <b>chạm và kéo</b> : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></>}
          </p>
          <button className="btn small" onClick={() => setPicking(true)}>
            Đổi nhân vật
          </button>
        </div>
      )}
      {phase === 'briefing' && (
        <div className="modal-backdrop no-stick">
          <div className="ask-card guide-card">
            <div className="guide-card-head">
              <h3>Cách chơi</h3>
              <span className="muted small">Nhìn lên màn hình lớn</span>
            </div>
            <Guide compact />
          </div>
        </div>
      )}
      {picking && (phase === 'lobby' || phase === 'briefing') && me && (
        <LookModal
          initial={{ avatar: me.avatar, color: me.color }}
          onDone={async (l) => {
            setPicking(false);
            save('dat:look', l);
            const r = await call('player:look', l);
            if (!r.ok && r.error) setToast({ text: r.error, tone: 'ink' });
          }}
        />
      )}
      {st?.event && g < st.event.untilG && <div className={`event-banner ${st.event.kind}`}>{st.event.text}</div>}
      {phase === 'countdown' && <div className="big-countdown">{countdown > 0 ? countdown : 'Săn!'}</div>}
      {st?.paused && <div className="paused-overlay small">TẠM DỪNG</div>}
      {allDone && phase === 'playing' && !result && <div className="stun-banner done-banner">Bạn đã giải hết kho tư liệu — chờ kết quả chung cuộc!</div>}
      {stunLeft > 0 && !result && <div className="stun-banner">Trả lời sai — đứng lại {Math.ceil(stunLeft / 1000)}s</div>}
      {toast && <div className={`toast tone-${toast.tone}`}>{toast.text}</div>}
      {ask && <AskModal ask={ask} onAnswer={answer} />}
      {result && <ResultPanel result={result} ask={null} onClose={() => setResult(null)} />}
    </div>
  );
}

function AskModal({ ask, onAnswer }: { ask: AskPayload; onAnswer: (i: number) => void }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [, force] = useState(0);
  // a key still held (or a thumb still down) when the card pops up must not answer by accident
  const armedAt = useRef(Date.now() + 450);
  useEffect(() => {
    armedAt.current = Date.now() + 450;
    setChosen(null);
    const id = setInterval(() => force((x) => x + 1), 100);
    return () => clearInterval(id);
  }, [ask.token]);
  const pick = useCallback(
    (i: number) => {
      if (chosen !== null || Date.now() < armedAt.current) return;
      setChosen(i);
      onAnswer(i);
    },
    [chosen, onAnswer],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // only the digit keys answer: W A S D are the movement keys and may still be held down
      if (e.repeat) return;
      const i = '1234'.indexOf(e.key);
      if (i >= 0 && i < ask.options.length) {
        e.preventDefault();
        pick(i);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ask, pick]);
  const left = Math.max(0, ask.deadlineG - gameNow());
  const frac = left / ask.limitMs;
  // soft tick for each of the last five seconds while no answer is chosen
  const lastSec = chosen === null && left > 0 && left <= 5000 ? Math.ceil(left / 1000) : 0;
  useEffect(() => {
    if (lastSec > 0) sfx.tick(lastSec <= 2);
  }, [lastSec]);
  const tones = ask.type === 'stamp' ? ['red', 'olive', 'gold'] : ask.type === 'stance' ? ['olive', 'gold', 'ink'] : ['red', 'olive', 'gold', 'ink'];
  return (
    <div className="modal-backdrop no-stick">
      <div className="ask-card" style={{ borderTopColor: TIER_COLOR[ask.tier] }}>
        <div className="ask-head">
          <span className="ask-tier" style={{ background: TIER_COLOR[ask.tier] }}>
            {ask.retry ? `${TIER_LABEL[ask.tier]} · Ôn lại, không tính điểm` : `${TIER_LABEL[ask.tier]} · ${ask.points} điểm`}
          </span>
          <span className="eyebrow">{TYPE_LABEL[ask.type]}</span>
        </div>
        <div className="ask-timer">
          <div className={`ask-timer-bar ${left < 5000 ? 'urgent' : ''}`} style={{ width: `${frac * 100}%` }} />
        </div>
        <p className="pad-prompt">{ask.prompt}</p>
        {ask.card && (
          <div className="doc-card">
            <p>{ask.card}</p>
          </div>
        )}
        <div className={`pad-opts type-${ask.type}`}>
          {ask.options.map((o, i) => (
            <button key={i} className={`opt tone-${tones[i]} ${chosen === i ? 'chosen' : ''} ${chosen !== null && chosen !== i ? 'faded' : ''}`} disabled={chosen !== null} onClick={() => pick(i)}>
              {ask.type === 'mc' && <span className="opt-tag">{OPTION_LETTERS[i]}</span>}
              <span className="opt-text">{o}</span>
              <kbd className="key-hint">{i + 1}</kbd>
            </button>
          ))}
        </div>
        <p className="pad-status">{chosen !== null ? 'Đang chấm…' : `Còn ${Math.ceil(left / 1000)} giây`}</p>
      </div>
    </div>
  );
}

type ResultExtras = { correctText?: string; promptText?: string; cardText?: string; chosenText?: string };

function ResultPanel({ result, onClose }: { result: ResultPayload & ResultExtras; ask: AskPayload | null; onClose: () => void }) {
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 200);
    return () => clearInterval(id);
  }, []);
  const stunLeft = Math.max(0, result.stunUntilG - gameNow());
  const canClose = result.correct || stunLeft <= 0;
  // laptop: Enter or Space closes the panel (cards cannot be touched while it is open)
  useEffect(() => {
    if (!canClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canClose, onClose]);
  if (result.correct) {
    return (
      <div className="result-toast ok no-stick" onClick={onClose}>
        <StampMark text={result.retry ? 'Đã sửa sai' : 'Chính xác'} tone="olive" className="pop" />
        <span className="gain small-gain">{result.retry ? 'Ôn lại' : `+${result.gained}`}</span>
        <p className="expl small">
          <span className="ms-tag">{result.milestone}</span> {result.explanation}
        </p>
      </div>
    );
  }
  return (
    <div className="modal-backdrop no-stick">
      <div className="ask-card result-card bad">
        <StampMark text={result.timeout ? 'Hết giờ' : 'Chưa đúng'} tone="red" className="pop big" />
        {result.promptText && (
          <p className="asked">
            {result.cardText && <b>«{result.cardText}» · </b>}
            {result.promptText}
          </p>
        )}
        {result.chosenText && (
          <div className="answer-line mine">
            <span className="muted small">Bạn đã chọn</span>
            <b>{result.chosenText}</b>
          </div>
        )}
        {result.correctText && (
          <div className="answer-line">
            <span className="muted small">Đáp án đúng</span>
            <b>{result.correctText}</b>
          </div>
        )}
        {result.why && <p className="why">{result.why}</p>}
        <p className="expl">
          <span className="ms-tag">{result.milestone}</span> {result.explanation}
        </p>
        <p className="source small">Nguồn: {result.source}</p>
        {!result.retry && <p className="muted small">Câu này có thể gặp lại để ôn sau khi bạn đã gặp hết kho câu hỏi (không tính điểm).</p>}
        {stunLeft > 0 ? (
          <p className="pad-status">Đứng lại {Math.ceil(stunLeft / 1000)}s…</p>
        ) : (
          <button className="btn primary big" onClick={onClose}>
            Săn tiếp ▸ <span className="key-tip btn-key">Enter</span>
          </button>
        )}
      </div>
    </div>
  );
}

function EndScreen({ me, phase }: { me: MeState | null; phase: string }) {
  return (
    <div className="page paper phone">
      <ConnectionBanner />
      <div className="phone-top">
        <span className="brand">Dấu Ấn Thời Đại</span>
        <MuteButton />
      </div>
      <div className="phone-rule" />
      <div className="center-card">
        <span className="eyebrow">Kết quả chính thức</span>
        <div className="big-rank">#{me?.rank ?? '—'}</div>
        <p>
          <b>{(me?.score ?? 0).toLocaleString('vi-VN')}</b> điểm · {me?.correctCount ?? 0}/{me?.answered ?? 0} câu đúng
        </p>
        {!!me?.reviewFixed && <p className="muted small">Ôn lại và sửa đúng {me.reviewFixed} câu đã sai (không tính điểm).</p>}
        <div className="collected">
          <span className="chip t1">{me?.collected[1] ?? 0} thẻ xanh</span>
          <span className="chip t2">{me?.collected[2] ?? 0} thẻ vàng</span>
          <span className="chip t3">{me?.collected[3] ?? 0} thẻ đỏ</span>
        </div>
        {me?.rank !== undefined && me.rank <= 3 && me.score > 0 && <StampMark text="Vinh danh" tone="red" className="pop big" />}
        <p className="muted">{phase === 'review' ? 'Nhìn lên màn hình lớn: cùng xem lại những hồ sơ khó nhất.' : 'Nhìn lên màn hình lớn để xem bục vinh danh.'}</p>
        <p className="moral small">Kiên định mục tiêu chiến lược — linh hoạt sách lược đấu tranh.</p>
      </div>
    </div>
  );
}

function LookModal({ initial, onDone }: { initial: Look; onDone: (l: Look) => void }) {
  const [look, setLook] = useState<Look>(initial);
  return (
    <div className="modal-backdrop no-stick">
      <div className="ask-card look-card">
        <h3 className="look-title">Chọn nhân vật: {AVATARS[look.avatar]}</h3>
        <AvatarPicker value={look} onChange={setLook} />
        <button className="btn primary big" onClick={() => onDone(look)}>
          Xong
        </button>
      </div>
    </div>
  );
}
