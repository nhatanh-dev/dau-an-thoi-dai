import { useEffect, useRef, type ReactNode } from 'react';
import { PLAYER_COLORS } from '../shared/arena';
import { drawAvatar, drawBoost, drawCard, drawPatrol, drawPuddle } from './arena';

type IconKind = 'walk' | 'drag' | 'card1' | 'card2' | 'card3' | 'stunned' | 'patrol' | 'ink' | 'leaflet' | 'redwave';

/** Small animated canvas icon drawn with the same renderer as the game. */
export function GuideIcon({ kind, size = 64 }: { kind: IconKind; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const c = ref.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(size * dpr)) {
        c.width = Math.round(size * dpr);
        c.height = Math.round(size * dpr);
      }
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const t = performance.now() / 1000;
      const g = performance.now();
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.scale(size / 80, size / 80);
      switch (kind) {
        case 'walk':
          drawAvatar(ctx, Math.sin(t * 1.6) * 14, 6, 3, PLAYER_COLORS[3], { t, vx: Math.cos(t * 1.6) * 200, vy: 0, flags: 0, seed: 1 });
          break;
        case 'drag': {
          ctx.strokeStyle = 'rgba(36,35,31,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 6, 30, 0, Math.PI * 2);
          ctx.stroke();
          const kx = Math.cos(t * 2) * 16;
          const ky = 6 + Math.sin(t * 2) * 16;
          ctx.fillStyle = 'rgba(140,48,46,0.8)';
          ctx.beginPath();
          ctx.arc(kx, ky, 12, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'card1':
        case 'card2':
        case 'card3':
          drawCard(ctx, 0, 0, Number(kind.slice(-1)) as 1 | 2 | 3, g, 1);
          break;
        case 'stunned':
          drawAvatar(ctx, 0, 8, 1, PLAYER_COLORS[0], { t, vx: 0, vy: 0, flags: 2, seed: 2 });
          break;
        case 'patrol':
          drawPatrol(ctx, Math.sin(t) * 10, 8, Math.cos(t) * 10, 0.01, t);
          break;
        case 'ink':
          drawPuddle(ctx, 0, 0, 28, 0.9, 3);
          break;
        case 'leaflet':
          drawBoost(ctx, 0, 0, t, 1);
          break;
        case 'redwave':
          ctx.scale(0.8, 0.8);
          drawCard(ctx, -18, 4, 3, g, 1, 1);
          drawCard(ctx, 16, -6, 3, g, 2, 1);
          drawCard(ctx, 2, 12, 3, g, 3, 1);
          break;
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [kind, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} className="guide-icon" aria-hidden />;
}

let ICON = 72;

function Tile({ icon, big, title, children }: { icon?: IconKind; big?: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="g-tile">
      <div className="g-visual" style={{ height: ICON + 4 }}>
        {icon ? <GuideIcon kind={icon} size={ICON} /> : <span className="g-big">{big}</span>}
      </div>
      <b className="g-title">{title}</b>
      <span className="g-cap">{children}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="g-section">
      <h3>{title}</h3>
      <div className="g-row">{children}</div>
    </section>
  );
}

/** How to play — mostly pictures, very few words. */
export function Guide({ compact = false, iconSize }: { compact?: boolean; iconSize?: number }) {
  ICON = iconSize ?? (compact ? 52 : 72);
  return (
    <div className={`guide ${compact ? 'compact' : ''}`}>
      <Section title="Di chuyển">
        <Tile icon="walk" title="Laptop">
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> / mũi tên
        </Tile>
        <Tile icon="drag" title="Điện thoại">
          Chạm và kéo
        </Tile>
      </Section>
      <Section title="Chạm thẻ để trả lời">
        <Tile icon="card1" title="Dễ">
          100 điểm · 15 giây
        </Tile>
        <Tile icon="card2" title="Vừa">
          200 điểm · 20 giây
        </Tile>
        <Tile icon="card3" title="Khó">
          300 điểm · 25 giây
        </Tile>
        <Tile icon="stunned" title="Trả lời sai">
          0 điểm · đứng 3 giây
        </Tile>
      </Section>
      <Section title="Trên bản đồ">
        <Tile icon="patrol" title="Tham nhũng">
          Chạm → chậm lại
        </Tile>
        <Tile icon="ink" title="Thiếu minh bạch">
          Dính → mất thẻ
        </Tile>
        <Tile icon="leaflet" title="Cải cách">
          Nhặt → chạy nhanh
        </Tile>
      </Section>
      <Section title="5 phút">
        <Tile icon="redwave" title="Phút 2:30">
          Đợt hồ sơ đỏ
        </Tile>
        <Tile big="60s" title="Phút cuối">
          Nước rút
        </Tile>
        <Tile big="#1" title="Xếp hạng">
          Điểm → câu đúng
        </Tile>
      </Section>
      <p className="g-note">Ai chạm trước lấy thẻ · Câu sai gặp lại 1 lần để ôn, không tính điểm</p>
    </div>
  );
}
