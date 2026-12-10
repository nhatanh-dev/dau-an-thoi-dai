import { useEffect, useRef } from 'react';
import { AVATARS, PLAYER_COLORS } from '../shared/arena';
import { drawAvatar } from './arena';

export interface Look {
  avatar: number;
  color: number;
}

/** Character + colour chooser with live idle animations. */
export function AvatarPicker({ value, onChange }: { value: Look; onChange: (l: Look) => void }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = performance.now() / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvases.current.forEach((c, i) => {
        if (!c) return;
        const size = c.clientWidth;
        if (c.width !== Math.round(size * dpr)) {
          c.width = Math.round(size * dpr);
          c.height = Math.round(size * dpr);
        }
        const ctx = c.getContext('2d')!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);
        const selected = valueRef.current.avatar === i;
        const k = size / 64;
        ctx.save();
        ctx.translate(size / 2, size / 2 + 6 * k);
        ctx.scale(k * 1.15, k * 1.15);
        // the selected one "walks" in place to show the animation
        const walk = selected ? { vx: Math.cos(t * 0.8) * 200, vy: Math.sin(t * 0.8) * 60 } : { vx: 0, vy: 0 };
        drawAvatar(ctx, 0, 0, i, PLAYER_COLORS[valueRef.current.color], { t, vx: walk.vx, vy: walk.vy, flags: 0, seed: i });
        ctx.restore();
      });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="picker">
      <div className="picker-grid" role="radiogroup" aria-label="Chọn nhân vật">
        {AVATARS.map((name, i) => (
          <button
            type="button"
            key={name}
            role="radio"
            aria-checked={value.avatar === i}
            aria-label={name}
            className={`picker-tile ${value.avatar === i ? 'on' : ''}`}
            onClick={() => onChange({ ...value, avatar: i })}
          >
            <canvas
              ref={(el) => {
                canvases.current[i] = el;
              }}
              className="picker-canvas"
            />
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="swatches" role="radiogroup" aria-label="Chọn màu">
        {PLAYER_COLORS.map((c, i) => (
          <button
            type="button"
            key={c}
            role="radio"
            aria-checked={value.color === i}
            aria-label={`Màu ${i + 1}`}
            className={`swatch ${value.color === i ? 'on' : ''}`}
            style={{ background: c }}
            onClick={() => onChange({ ...value, color: i })}
          />
        ))}
      </div>
    </div>
  );
}
