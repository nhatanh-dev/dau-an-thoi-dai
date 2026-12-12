import type { ReactNode } from 'react';
import type { QuestionType } from '../shared/types';
import { OPTION_LETTERS, useConnected, useMusicOn, useMuted } from './lib';

export function TimerRing({ ms, totalMs, size = 92, label, calm = false }: { ms: number; totalMs: number; size?: number; label?: string; calm?: boolean }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const frac = totalMs > 0 ? Math.max(0, Math.min(1, ms / totalMs)) : 0;
  const secs = Math.ceil(ms / 1000);
  const urgent = !calm && secs <= 5;
  return (
    <div className={`timer ${urgent ? 'urgent' : ''}`} style={{ width: size, height: size }} aria-label={`Còn ${secs} giây`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="timer-track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="timer-bar"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="timer-num" style={{ fontSize: size * 0.34 }}>{secs}</span>
      {label && size >= 80 && <span className="timer-label">{label}</span>}
    </div>
  );
}

export function Masthead({ issue, sub }: { issue?: number; sub?: ReactNode }) {
  return (
    <header className="masthead">
      <div className="masthead-rule" />
      <div className="masthead-row">
        <span className="masthead-side">MLN131 · CNXHKH</span>
        <h1 className="masthead-title">Dấu Ấn Thời Đại</h1>
        <span className="masthead-side right">{issue ? `Số ${issue}` : 'Dân chủ · Pháp quyền'}</span>
      </div>
      <div className="masthead-rule thin" />
      {sub && <div className="masthead-sub">{sub}</div>}
    </header>
  );
}

export function StampMark({ text, tone = 'red', className = '' }: { text: string; tone?: 'red' | 'olive' | 'gold' | 'ink'; className?: string }) {
  return <span className={`stamp-mark tone-${tone} ${className}`}>{text}</span>;
}

export const optionTone = (q: { type: QuestionType }, i: number): 'red' | 'olive' | 'gold' | 'ink' => {
  if (q.type === 'stamp') return (['red', 'olive', 'gold'] as const)[i];
  if (q.type === 'stance') return (['olive', 'gold', 'ink'] as const)[i];
  return (['red', 'olive', 'gold', 'ink'] as const)[i];
};

export const optionTag = (q: { type: QuestionType }, i: number) => (q.type === 'mc' ? OPTION_LETTERS[i] : '');

export function ConnectionBanner() {
  const ok = useConnected();
  if (ok) return null;
  return <div className="conn-banner" role="status">Mất kết nối — đang kết nối lại…</div>;
}

export function MuteButton() {
  const [muted, toggle] = useMuted();
  return (
    <button className="icon-btn" onClick={toggle} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
      {muted ? (
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
      )}
    </button>
  );
}

export function MusicButton() {
  const [on, toggle] = useMusicOn();
  const label = on ? 'Tắt nhạc nền' : 'Bật nhạc nền';
  return (
    <button className={`icon-btn ${on ? '' : 'off'}`} onClick={toggle} aria-label={label} title={label} aria-pressed={on}>
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path d="M9 17V6l10-2v11" stroke="currentColor" strokeWidth="2" fill="none" />
        <circle cx="6.5" cy="17.5" r="2.5" fill="currentColor" />
        <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" />
        {!on && <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2" />}
      </svg>
    </button>
  );
}

export function RulesCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`rules ${compact ? 'compact' : ''}`}>
      <h3>Luật chơi · 5 phút</h3>
      <ul>
        <li>
          Di chuyển: <b>W A S D / phím mũi tên</b> trên laptop, <b>chạm và kéo</b> trên điện thoại.
        </li>
        <li>
          Chạm vào thẻ tư liệu để trả lời: <span className="chip t1">xanh 100</span> <span className="chip t2">vàng 200</span>{' '}
          <span className="chip t3">đỏ 300</span> — thẻ càng khó càng chạy nhanh.
        </li>
        <li>Ai chạm trước người đó lấy thẻ. Thời gian trả lời: xanh 15 giây, vàng 20 giây, đỏ 25 giây.</li>
        <li>Sai hoặc hết giờ: 0 điểm, đứng im 3 giây, xem đáp án đúng. Câu sai có thể gặp lại <b>một lần</b> để ôn — không tính điểm.</li>
        <li>
          Né <b>tham nhũng</b> (chậm 2,5 giây) và <b>vũng thiếu minh bạch</b> (không thấy thẻ 3 giây); nhặt <b>cải cách hành chính</b> để chạy nhanh 4 giây.
        </li>
        <li>Giữa trận có <b>đợt hồ sơ đỏ</b>; 60 giây cuối là <b>nước rút</b>, thẻ xuất hiện dày đặc.</li>
        <li>Bằng điểm: xét số câu đúng, rồi ai đạt mức điểm đó sớm hơn.</li>
      </ul>
    </div>
  );
}
