import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { HostState, LeaderRow, ReviewItem } from '../shared/types';
import { RULES } from '../shared/types';
import { call, fmtClock, load, music, save, sfx, socket, OPTION_LETTERS, type MusicMode } from './lib';
import { ConnectionBanner, Masthead, MusicButton, MuteButton, StampMark, optionTone } from './components';
import { Guide, GuideIcon } from './Guide';
import { drawArena, gameNow, store, useStoreVersion, worldNow } from './arena';

interface HostSession {
  code: string;
  hostToken: string;
  createdAt: number;
}
const SESSIONS_KEY = 'dat:hostSessions';

export default function HostApp() {
  const [sessions, setSessions] = useState<HostSession[]>(() => load(SESSIONS_KEY, []));
  const [active, setActive] = useState<HostSession | null>(() => {
    const code = new URLSearchParams(location.search).get('room');
    return code ? load<HostSession[]>(SESSIONS_KEY, []).find((s) => s.code === code) ?? null : null;
  });
  const [host, setHost] = useState<HostState | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active) return;
    const attach = () =>
      call('host:attach', { code: active.code, hostToken: active.hostToken }).then((r) => {
        if (!r.ok) setError(r.error ?? 'Không mở được phòng.');
      });
    const onHost = (h: HostState) => setHost(h);
    socket.on('host', onHost);
    socket.on('connect', attach);
    if (socket.connected) attach();
    history.replaceState(null, '', `/host?room=${active.code}`);
    return () => {
      socket.off('host', onHost);
      socket.off('connect', attach);
    };
  }, [active]);

  const createRoom = async (password: string) => {
    setError('');
    sfx.unlock();
    const r = await call<{ ok: boolean; error?: string; code: string; hostToken: string }>('host:create', { password });
    if (!r.ok) return setError(r.error ?? 'Không tạo được phòng.');
    const s = { code: r.code, hostToken: r.hostToken, createdAt: Date.now() };
    const list = [s, ...sessions].slice(0, 20);
    setSessions(list);
    save(SESSIONS_KEY, list);
    setHost(null);
    setActive(s);
  };

  if (!active || !host || host.code !== active.code) {
    return (
      <HostSetup
        sessions={sessions}
        error={error}
        loading={!!active && !error}
        onCreate={createRoom}
        onOpen={(s) => {
          setError('');
          setHost(null);
          setActive(s);
        }}
        onForget={(code) => {
          const list = sessions.filter((s) => s.code !== code);
          setSessions(list);
          save(SESSIONS_KEY, list);
          if (active?.code === code) setActive(null);
        }}
      />
    );
  }
  return (
    <HostStage
      host={host}
      session={active}
      onNewRoom={() => {
        setActive(null);
        setHost(null);
        history.replaceState(null, '', '/host');
      }}
    />
  );
}

// ───────────── setup ─────────────

function HostSetup(props: {
  sessions: HostSession[];
  error: string;
  loading: boolean;
  onCreate: (pw: string) => void;
  onOpen: (s: HostSession) => void;
  onForget: (code: string) => void;
}) {
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [guide, setGuide] = useState(false);
  return (
    <div className="page paper menu-page">
      <ConnectionBanner />
      <div>
        <main className="menu-poster">
          <span className="menu-eyebrow">MLN131 · Chủ nghĩa xã hội khoa học</span>
          <div className="menu-rule" />
          <h1 className="menu-title">Dấu Ấn Thời Đại</h1>
          <p className="menu-sub">Dân chủ XHCN & Nhà nước pháp quyền XHCN</p>
          <div className="menu-rule" />
          <div className="menu-deco" aria-hidden>
            <GuideIcon kind="walk" size={60} />
            <GuideIcon kind="card1" size={60} />
            <GuideIcon kind="card2" size={60} />
            <GuideIcon kind="card3" size={60} />
            <GuideIcon kind="patrol" size={60} />
          </div>
          <form
            className="menu-actions"
            onSubmit={(e) => {
              e.preventDefault();
              props.onCreate(pw);
            }}
          >
            <button className="btn primary menu-btn" type="submit" disabled={props.loading}>
              {props.loading ? 'Đang mở phòng…' : 'Tạo phòng mới'}
            </button>
            <button className="btn menu-btn" type="button" onClick={() => setGuide(true)}>
              Xem cách chơi
            </button>
            {showPw ? (
              <label className="field menu-pw">
                <span>Mật khẩu quản trò</span>
                <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" autoFocus />
              </label>
            ) : (
              <button className="link-btn" type="button" onClick={() => setShowPw(true)}>
                Máy chủ có đặt mật khẩu?
              </button>
            )}
            {props.error && <p className="error">{props.error}</p>}
          </form>
        </main>
        {props.sessions.length > 0 && (
          <section className="menu-sessions-box">
            <h3>Phiên trước trên máy này</h3>
            <ul className="session-list">
              {props.sessions.slice(0, 4).map((s) => (
                <li key={s.code}>
                  <span className="mono">{s.code}</span>
                  <span className="muted small">{new Date(s.createdAt).toLocaleString('vi-VN')}</span>
                  <span className="session-actions">
                    <button className="btn small" onClick={() => props.onOpen(s)}>Mở lại</button>
                    <a className="btn small ghost" href={`/api/rooms/${s.code}/results.csv?token=${encodeURIComponent(s.hostToken)}`}>CSV</a>
                    <button className="btn small ghost" onClick={() => props.onForget(s.code)} aria-label="Xóa khỏi danh sách">✕</button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {guide && (
        <div className="modal-backdrop fixed" onClick={() => setGuide(false)}>
          <div className="guide-modal" onClick={(e) => e.stopPropagation()}>
            <div className="guide-modal-head">
              <h2>Cách chơi</h2>
              <button className="icon-btn" onClick={() => setGuide(false)} aria-label="Đóng">✕</button>
            </div>
            <Guide />
          </div>
        </div>
      )}
    </div>
  );
}

// ───────────── stage ─────────────

function HostStage({ host, session, onNewRoom }: { host: HostState; session: HostSession; onNewRoom: () => void }) {
  useStoreVersion();
  const st = store.state;
  const phase = st?.phase ?? 'lobby';
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 250);
    return () => clearInterval(id);
  }, []);

  const act = useCallback(
    async (action: string, extra: Record<string, unknown> = {}) => {
      setBusy(true);
      sfx.unlock();
      const r = await call('host:action', { code: session.code, hostToken: session.hostToken, action, ...extra });
      setBusy(false);
      if (!r.ok) {
        setToast(r.error ?? 'Lỗi');
        setTimeout(() => setToast(''), 3500);
      }
    },
    [session],
  );

  const prevPhase = useRef(phase);
  useEffect(() => {
    if (prevPhase.current !== phase) {
      if (phase === 'playing' && prevPhase.current === 'countdown') sfx.go();
      if (phase === 'ended' && prevPhase.current === 'playing') sfx.fanfare();
      prevPhase.current = phase;
    }
  }, [phase]);

  const evKind = st?.event?.kind ?? '';
  useEffect(() => {
    if (evKind) sfx.alarm();
  }, [evKind]);

  // ticker sound for red cards
  const lastTicker = useRef(0);
  useEffect(() => {
    const t = host.ticker[host.ticker.length - 1];
    if (t && t.id !== lastTicker.current) {
      if (lastTicker.current !== 0 && t.tone === 'gold') sfx.select();
      lastTicker.current = t.id;
    }
  }, [host.ticker]);

  const primary = primaryAction(phase, host);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && primary && !busy) {
        e.preventDefault();
        void act(primary.action, primary.extra);
      } else if (e.key === ' ' && phase === 'playing') {
        // Space never scrolls the projector page; it only RESUMES a paused round (pausing needs the button)
        e.preventDefault();
        if (store.state?.paused && !busy) void act('resume');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [primary, busy, act, phase]);

  const g = gameNow();
  const remaining = st?.endG !== undefined ? st.endG - g : RULES.roundMs;

  // ── sound on the projector: background music by phase, 3-2-1 beeps, last-ten-seconds ticks
  const paused = !!st?.paused;
  const climax = phase === 'playing' && remaining <= RULES.climaxMs;
  const musicMode: MusicMode =
    phase === 'lobby' || phase === 'briefing' ? 'lobby' : phase === 'playing' ? (climax ? 'climax' : 'play') : phase === 'ended' || phase === 'review' ? 'finale' : 'off';
  useEffect(() => {
    // the podium track starts after the fanfare
    music.set(musicMode, musicMode === 'finale' ? 2600 : 0);
  }, [musicMode]);
  useEffect(() => music.duck(paused), [paused]);
  useEffect(() => {
    // browsers only start audio after a gesture: the first click or key on the projector page unlocks it
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      music.set('off');
    };
  }, []);
  const countdownSec = phase === 'countdown' && st?.countdownEndsAt ? Math.ceil((st.countdownEndsAt - Date.now()) / 1000) : 0;
  useEffect(() => {
    if (countdownSec > 0) sfx.count();
  }, [countdownSec]);
  const finalSec = phase === 'playing' && !paused && remaining > 0 && remaining <= 10_000 ? Math.ceil(remaining / 1000) : 0;
  useEffect(() => {
    if (finalSec > 0) sfx.tick(finalSec <= 3);
  }, [finalSec]);

  return (
    <div className={`page stage phase-${phase}`}>
      <ConnectionBanner />
      {phase === 'lobby' && <Lobby host={host} />}
      {phase === 'briefing' && <Briefing host={host} />}
      {(phase === 'countdown' || phase === 'playing') && <PlayingStage host={host} remaining={remaining} />}
      {phase === 'ended' && <Podium host={host} session={session} onNewRoom={onNewRoom} />}
      {phase === 'review' && host.review && <Review items={host.review} index={host.reviewIndex} />}

      <footer className="host-bar">
        <div className="host-bar-left">
          <span className="room-chip">
            Phòng <b className="mono">{host.code}</b>
          </span>
          <button className="chip-btn" onClick={() => setDrawer(!drawer)}>
            {host.online}/{host.players.length} trực tuyến
          </button>
        </div>
        <div className="host-bar-right">
          {phase === 'playing' && (
            <>
              <button className="btn ghost" disabled={busy} onClick={() => act(st?.paused ? 'resume' : 'pause')}>
                {st?.paused ? 'Tiếp tục' : 'Tạm dừng'}
              </button>
              <button className="btn ghost" disabled={busy} onClick={() => act('addTime')}>
                +1 phút
              </button>
              <button className="btn ghost danger" disabled={busy} onClick={() => confirm('Kết thúc vòng chơi ngay và chốt kết quả chính thức?') && act('finish')}>
                Kết thúc
              </button>
            </>
          )}
          {(phase === 'ended' || phase === 'review') && (
            <>
              <a className="btn ghost" href={`/api/rooms/${session.code}/results.csv?token=${encodeURIComponent(session.hostToken)}`}>
                Tải CSV
              </a>
              <button className="btn ghost" onClick={() => confirm('Mở phiên mới? Kết quả phiên này vẫn được lưu.') && onNewRoom()}>
                Phiên mới
              </button>
            </>
          )}
          {phase === 'briefing' && (
            <button className="btn ghost" disabled={busy} onClick={() => act('unbrief')}>
              ◂ Phòng chờ
            </button>
          )}
          {phase === 'review' && (
            <>
              <button className="btn ghost" disabled={busy || host.reviewIndex === 0} onClick={() => act('review', { index: host.reviewIndex - 1 })}>
                ◂ Hồ sơ trước
              </button>
              <button className="btn ghost" disabled={busy} onClick={() => act('podium')}>
                Bục vinh danh
              </button>
            </>
          )}
          <MusicButton />
          <MuteButton />
          <button
            className="icon-btn"
            aria-label="Toàn màn hình"
            title="Toàn màn hình"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}
          >
            <svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
          </button>
          {primary && (
            <button className="btn primary" disabled={busy || ((primary.action === 'start' || primary.action === 'brief') && host.players.length === 0)} onClick={() => act(primary.action, primary.extra)}>
              {primary.label}
            </button>
          )}
        </div>
      </footer>

      {drawer && <PlayersDrawer host={host} onClose={() => setDrawer(false)} onKick={(id) => act('kick', { playerId: id })} />}
      {st?.paused && phase === 'playing' && <div className="paused-overlay">TẠM DỪNG</div>}
      {toast && <div className="toast">{toast}</div>}
      {phase === 'playing' && remaining <= 10_000 && remaining > 0 && !st?.paused && <div className="final-seconds">{Math.ceil(remaining / 1000)}</div>}
    </div>
  );
}

function primaryAction(phase: string, host: HostState): { action: string; label: string; extra?: Record<string, unknown> } | null {
  switch (phase) {
    case 'lobby':
      return { action: 'brief', label: 'Vào trận ▸' };
    case 'briefing':
      return { action: 'start', label: 'Bắt đầu săn ▸' };
    case 'ended':
      return host.review && host.review.length ? { action: 'review', label: 'Hồ sơ khó nhất ▸', extra: { index: 0 } } : null;
    case 'review': {
      const n = host.review?.length ?? 0;
      return host.reviewIndex + 1 < n ? { action: 'review', label: 'Hồ sơ tiếp ▸', extra: { index: host.reviewIndex + 1 } } : { action: 'podium', label: 'Bục vinh danh ▸' };
    }
    default:
      return null;
  }
}

// ───────────── live map ─────────────

function LiveMap({ medals, showAllNames, named, className = '' }: { medals?: Map<number, number>; showAllNames?: boolean; named?: Set<number>; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const medalsRef = useRef(medals);
  medalsRef.current = medals;
  const namedRef = useRef(named);
  namedRef.current = named;
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const c = ref.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = worldNow();
      const scale = Math.min(w / (W.w + 40), h / (W.h + 40));
      drawArena(ctx, w, h, { cx: W.w / 2, cy: W.h / 2, scale }, { medals: medalsRef.current, showAllNames, named: namedRef.current, hideOrbs: store.state?.phase !== 'playing' });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [showAllNames]);
  return <canvas ref={ref} className={`live-map ${className}`} />;
}

// ───────────── lobby ─────────────

function Lobby({ host }: { host: HostState }) {
  const joinUrl = `${location.origin}/?code=${host.code}`;
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(joinUrl, { margin: 1, width: 520, color: { dark: '#24231F', light: '#F6EDD9' } }).then(setQr);
  }, [joinUrl]);
  return (
    <div className="lobby paper">
      <Masthead sub="Quét mã để vào phòng · Trong lúc chờ, hãy đi dạo tập điều khiển" />
      <div className="lobby-grid arena-lobby">
        <section className="lobby-left">
          <div className="join-card tall">
            {qr && <img className="qr" src={qr} alt="Mã QR tham gia" />}
            <div className="join-text">
              <span className="muted">Quét QR hoặc vào</span>
              <b className="join-url">{location.host}</b>
              <span className="muted">mã phòng</span>
              <span className="room-code mono">{host.code}</span>
            </div>
          </div>
        </section>
        <div className="map-frame">
          <LiveMap showAllNames={host.players.length <= 40} />
          <span className="map-count">{host.players.length} người trong phòng</span>
        </div>
      </div>
    </div>
  );
}

// ───────────── how to play ─────────────

function Briefing({ host }: { host: HostState }) {
  return (
    <div className="briefing paper">
      <div className="briefing-head">
        <h2>Cách chơi</h2>
        <span className="muted">{host.players.length} người sẵn sàng · Phòng {host.code}</span>
      </div>
      <Guide iconSize={Math.round(Math.min(110, Math.max(72, window.innerHeight / 9)))} />
    </div>
  );
}

// ───────────── playing ─────────────

/** window height that re-renders on resize: the sidebar must fit short laptop screens as well as a projector */
function useWindowHeight() {
  const [h, setH] = useState(window.innerHeight);
  useEffect(() => {
    const on = () => setH(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return h;
}

function PlayingStage({ host, remaining }: { host: HostState; remaining: number }) {
  const st = store.state;
  const winH = useWindowHeight();
  // how many race rows fit beside the map: ~4 on a 650 px laptop window, 8 on a tall screen
  const rows = Math.max(3, Math.min(8, Math.floor((winH - 490) / 41)));
  const top = host.leaderboard.slice(0, rows);
  const medals = useMemo(() => new Map(host.leaderboard.filter((r) => r.rank <= 3 && r.score > 0).map((r) => [r.idx, r.rank])), [host.leaderboard]);
  const lead = Math.max(1, top[0]?.score ?? 1);
  const named = useMemo(() => new Set(host.leaderboard.slice(0, 10).map((r) => r.idx)), [host.leaderboard]);
  const countdown = st?.phase === 'countdown' && st.countdownEndsAt ? Math.ceil((st.countdownEndsAt - Date.now()) / 1000) : 0;
  const rate = host.stats.attempts ? Math.round((host.stats.correct / host.stats.attempts) * 100) : 0;
  const g = gameNow();
  const climax = st?.phase === 'playing' && remaining <= RULES.climaxMs;
  const ev = st?.event && g < st.event.untilG ? st.event : undefined;
  return (
    <div className="play-stage paper">
      <div className={`map-frame big ${climax ? 'climax' : ''}`}>
        <LiveMap medals={medals} showAllNames={host.players.length <= 40} named={named} />
        {st?.phase === 'countdown' && <div className="big-countdown">{countdown > 0 ? countdown : 'Săn!'}</div>}
        {ev && <div className={`event-banner host ${ev.kind}`}>{ev.text}</div>}
        {climax && !ev && <span className="climax-tag">NƯỚC RÚT</span>}
      </div>
      <aside className="sidebar">
        <div className="side-timer">
          <span className="eyebrow">Thời gian còn lại</span>
          <span className={`clock ${remaining < 30_000 ? 'urgent' : ''}`}>{fmtClock(st?.phase === 'countdown' ? RULES.roundMs : remaining)}</span>
        </div>
        <div className="race">
          <div className="race-head">
            <span>Bảng xếp hạng</span>
            <b>Top {Math.max(top.length, 1)}</b>
          </div>
          <ol>
            {top.map((r) => (
              <RaceRow key={r.idx} r={r} frac={r.score / lead} />
            ))}
            {top.length === 0 && <li className="muted small">Chưa ai ghi điểm.</li>}
          </ol>
        </div>
        <div className="ticker">
          {[...host.ticker].reverse().slice(0, 5).map((t, i) => (
            <p key={t.id} className={`tick tone-${t.tone} ${i === 0 ? 'fresh' : ''}`}>
              {t.text}
            </p>
          ))}
        </div>
        <div className="side-stats">
          <span>
            <b>{host.stats.attempts}</b> lượt giải mã
          </span>
          <span>
            <b>{rate}%</b> chính xác
          </span>
        </div>
        <div className="legend">
          <span className="chip t1">Xanh 100</span>
          <span className="chip t2">Vàng 200</span>
          <span className="chip t3">Đỏ 300</span>
        </div>
        <div className="legend hz">
          <span>
            <i className="lg patrol" /> Tham nhũng: chậm
          </span>
          <span>
            <i className="lg ink" /> Thiếu minh bạch: che mắt
          </span>
          <span>
            <i className="lg leaflet" /> Cải cách: nhanh
          </span>
        </div>
      </aside>
    </div>
  );
}

function RaceRow({ r, frac }: { r: LeaderRow; frac: number }) {
  return (
    <li className="race-row">
      <span className="r-rank">{r.rank}</span>
      <div className="r-body">
        <div className="r-line">
          <span className="r-name">{r.name}</span>
          <span className="r-score">{r.score.toLocaleString('vi-VN')}</span>
        </div>
        <div className="r-track">
          <div className="r-fill" style={{ width: `${Math.max(3, frac * 100)}%` }} />
          <span className="r-dot" style={{ left: `${Math.max(3, frac * 100)}%` }} />
        </div>
      </div>
    </li>
  );
}

// ───────────── podium ─────────────

function Podium({ host, session, onNewRoom }: { host: HostState; session: HostSession; onNewRoom: () => void }) {
  const board = host.leaderboard;
  // only players who actually scored are honoured; exact ties share a step (competition ranking)
  const onPodium = (r: LeaderRow) => r.rank <= 3 && r.score > 0;
  const byRank = (n: number) => board.filter((r) => onPodium(r) && r.rank === n);
  const rest = board.filter((r) => !onPodium(r)).slice(0, 6);
  void session;
  void onNewRoom;
  const confetti = useMemo(
    () => Array.from({ length: 40 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 3, dur: 4 + Math.random() * 4, tone: i % 4 })),
    [],
  );
  return (
    <div className="podium-page paper">
      <div className="confetti" aria-hidden>
        {confetti.map((c, i) => (
          <span key={i} className={`conf c${c.tone}`} style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }} />
        ))}
      </div>
      <Masthead sub="Số đặc biệt — Vinh danh những nhà nghiên cứu xuất sắc" />
      <div className="podium">
        {[2, 1, 3].map((n) => (
          <div key={n} className={`pod pod-${n}`}>
            <div className="pod-names">
              {byRank(n).map((r) => (
                <div key={r.idx} className="pod-person">
                  <span className="pod-name">{r.name}</span>
                  <span className="pod-score">
                    {r.score.toLocaleString('vi-VN')} điểm · {r.correctCount} câu đúng
                  </span>
                </div>
              ))}
              {byRank(n).length === 0 && <span className="muted">—</span>}
            </div>
            <div className="pod-block">
              <StampMark text={`Hạng ${n}`} tone={n === 1 ? 'red' : n === 2 ? 'olive' : 'gold'} />
            </div>
          </div>
        ))}
      </div>
      {rest.length > 0 && (
        <ol className="board compact">
          {rest.map((r) => (
            <li key={r.idx} className="board-row">
              <span className="b-rank">{r.rank}</span>
              <span className="b-name">{r.name}</span>
              <span className="b-move">{r.correctCount} câu</span>
              <span />
              <span className="b-score">{r.score.toLocaleString('vi-VN')}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="moral">Dân giàu, nước mạnh, dân chủ, công bằng, văn minh.</p>
    </div>
  );
}

// ───────────── review ─────────────

function Review({ items, index }: { items: ReviewItem[]; index: number }) {
  const it = items[index];
  if (!it) return null;
  const max = Math.max(1, ...it.counts);
  const pct = (n: number) => Math.round((n / Math.max(1, it.attempts)) * 100);
  const tag = (i: number) => (it.type === 'mc' ? `${OPTION_LETTERS[i]}. ` : '');
  return (
    <div className="reveal paper">
      <div className="reveal-head">
        <span className="q-count">
          Hồ sơ khó {index + 1}/{items.length}
        </span>
        <span className="reveal-rate">
          <b>{Math.round(it.correctRate * 100)}%</b> lượt trả lời đúng ({it.attempts} lượt)
        </span>
      </div>
      <h2 className="q-prompt small">{it.prompt}</h2>
      {it.card && (
        <div className="doc-card">
          <p>{it.card}</p>
        </div>
      )}
      <div className="reveal-grid">
        <div className="reveal-opts">
          {it.options.map((o, i) => {
            const ok = i === it.correct;
            return (
              <div key={i} className={`ropt ${ok ? 'correct' : 'wrong'} tone-${optionTone({ type: it.type }, i)}`}>
                <div className="ropt-bar" style={{ width: `${(it.counts[i] / max) * 100}%` }} />
                <span className="ropt-text">
                  <b>{tag(i)}</b>
                  {o}
                </span>
                <span className="ropt-count">{it.counts[i]}</span>
                {ok && <StampMark text="Chính xác" tone="red" className="ropt-stamp" />}
              </div>
            );
          })}
        </div>
        <aside className="reveal-notes">
          <div className="note">
            <h4>Thẻ tư liệu</h4>
            <p>{it.explanation}</p>
            <p className="source">Nguồn: {it.source}</p>
          </div>
          {it.trap && (
            <div className="note trap">
              <h4>Bẫy kiến thức</h4>
              <p>
                <b>{pct(it.trap.count)}%</b> lượt chọn “{it.trap.text}”.
              </p>
              <p>{it.trap.why}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

// ───────────── drawer ─────────────

function PlayersDrawer({ host, onClose, onKick }: { host: HostState; onClose: () => void; onKick: (id: string) => void }) {
  return (
    <aside className="drawer">
      <div className="drawer-head">
        <h3>Người chơi ({host.players.length})</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Đóng">✕</button>
      </div>
      <ul className="drawer-list">
        {host.players.map((p) => (
          <li key={p.id}>
            <span className={`dot ${p.online ? 'on' : 'off'}`} />
            <span className="grow">{p.name}</span>
            <span className="muted small">{p.score}</span>
            <button className="btn small ghost danger" onClick={() => confirm(`Mời "${p.name}" ra khỏi phòng?`) && onKick(p.id)}>
              Mời ra
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
