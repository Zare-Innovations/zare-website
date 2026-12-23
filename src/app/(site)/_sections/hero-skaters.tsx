'use client';

import { useEffect, useRef } from 'react';

import { drawSkater, glide, SKATERS } from '@/components/three/skater';
import { isChristmasSeason } from '@/lib/season';

/** Seconds for one full trip there and back. */
const PERIOD = 17;
/** The second skater follows this many seconds behind. */
const FOLLOW = 0.75;

/**
 * Two skaters gliding along the snow on top of the hero cards, jumping the
 * gap between them. Decorative, Christmas only. Sits inside the hero's card
 * layer, so it leaves with the cards on scroll. Under reduced motion they
 * stand still.
 */
export function HeroSkaters() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const row = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !row || !ctx || !isChristmasSeason()) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let gap = 0; // centre of the gap between side-by-side cards; 0 if stacked
    let frame = 0;
    let inView = false;

    const draw = (seconds: number) => {
      const size = width < 560 ? 34 : 50;
      const ground = height - 2;
      const reach = width / 2 - size * 0.9;
      const at = (t: number) => {
        const g = glide(t, PERIOD);
        const x = width / 2 + g.x * reach;
        const near = gap ? 1 - Math.abs(x - gap) / 70 : 0;
        const lift = near > 0 ? Math.sin((near * Math.PI) / 2) ** 2 : 0;
        return { ...g, x, y: ground - lift * size * 0.5, lift };
      };

      ctx.clearRect(0, 0, width, height);
      SKATERS.forEach((look, i) => {
        const t = seconds - i * FOLLOW;
        const p = at(t);

        // The blade's trail: the same path, sampled backwards in time.
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = look.scarf;
        for (let k = 0; k < 22; k++) {
          const a = at(t - k * 0.045);
          const b = at(t - (k + 1) * 0.045);
          if (a.lift > 0.02 || b.lift > 0.02) continue;
          ctx.globalAlpha = 0.5 * (1 - k / 22);
          ctx.beginPath();
          ctx.moveTo(a.x, ground);
          ctx.lineTo(b.x, ground);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        ctx.save();
        ctx.translate(p.x, p.y);
        drawSkater(ctx, i ? size * 0.78 : size, look, t * 3.1, p);
        ctx.restore();
      });
    };

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cards = row.querySelectorAll<HTMLElement>('[data-hero-card]');
      const [a, b] = [cards[0], cards[1]];
      // offset*, not rects: the cards translate sideways on scroll.
      gap =
        a && b && a.offsetTop === b.offsetTop && box.width
          ? (a.offsetLeft + a.offsetWidth + b.offsetLeft) / 2
          : 0;
      if (still) draw(1.5);
    };

    const tick = (now: number) => {
      draw(now / 1000);
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      const run = inView && !still;
      if (run && !frame) frame = requestAnimationFrame(tick);
      if (!run && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const resize = new ResizeObserver(measure);
    resize.observe(row);
    const seen = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    seen.observe(canvas);
    measure();

    return () => {
      resize.disconnect();
      seen.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-full h-[84px] w-full"
    />
  );
}
