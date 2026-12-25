'use client';

import { useEffect, useRef } from 'react';

import { isChristmasSeason } from '@/lib/season';

/** Seconds for one full trip there and back. */
const PERIOD = 18;
/** The second skater follows this many seconds behind. */
const FOLLOW = 0.85;
/** Heading while gliding: along the card, turned a little to the viewer. */
const HEADING = 1.15;

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const ease = (n: number) => n * n * (3 - 2 * n);

/**
 * Two 3D skaters gliding along the snow on top of the hero cards, jumping the
 * gap between them and pirouetting at each end. Decorative, Christmas only.
 * Sits inside the hero's card layer, so it leaves with the cards on scroll.
 * Under reduced motion, like the hero itself, it never loads.
 */
export function HeroSkaters() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const row = canvas?.parentElement;
    if (!canvas || !row || !isChristmasSeason()) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let cancelled = false;
    let stop = () => {};

    (async () => {
      const T = await import('three');
      const { addWinterLights, createContactShadow, createSkater, SKATERS } =
        await import('@/components/three/skater');
      if (cancelled) return;

      const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      const scene = new T.Scene();
      addWinterLights(T, scene);
      // One world unit is one CSS pixel; tipped down a little for depth.
      const camera = new T.OrthographicCamera();
      camera.position.set(0, 60, 280);
      camera.lookAt(0, 0, 0);
      camera.near = 1;
      camera.far = 800;

      const pair = SKATERS.slice(0, 2).map((look) => {
        const skater = createSkater(T, look);
        const shadow = createContactShadow(T);
        scene.add(skater.root, shadow);
        return { skater, shadow };
      });

      let width = 0;
      let gap: number | null = null; // centre of the gap; null when stacked
      const measure = () => {
        width = canvas.clientWidth;
        const height = canvas.clientHeight;
        renderer.setSize(width, height, false);
        camera.left = -width / 2;
        camera.right = width / 2;
        camera.bottom = -5;
        camera.top = height - 5;
        camera.updateProjectionMatrix();
        // offset*, not rects: the cards translate sideways on scroll.
        const [a, b] = row.querySelectorAll<HTMLElement>('[data-hero-card]');
        gap =
          a && b && a.offsetTop === b.offsetTop
            ? (a.offsetLeft + a.offsetWidth + b.offsetLeft) / 2 - width / 2
            : null;
      };

      const draw = (seconds: number) => {
        const tall = width < 560 || window.innerHeight <= 500 ? 29 : 58;
        const reach = width / 2 - tall * 0.7;
        pair.forEach(({ skater, shadow }, i) => {
          const t = seconds - i * FOLLOW;
          const size = i ? tall * 0.82 : tall;
          const w = (t / PERIOD) * Math.PI * 2;
          const x = Math.sin(w) * reach;

          // 0 heading right, 1 heading left; in between, the pirouette.
          const turn = clamp01(0.5 - Math.cos(w) / 0.8);
          const spin = Math.sin(turn * Math.PI) ** 0.7;
          let yaw = HEADING - ease(turn) * (2 * HEADING + Math.PI * 4);

          // The jump: one full rotation in the air over the gap.
          let hop = 0;
          if (gap !== null) {
            const q = clamp01((x - gap) / 120 + 0.5);
            hop = Math.sin(q * Math.PI) ** 2 * 0.42;
            yaw += ease(q) * Math.PI * 2;
          }

          skater.root.position.set(x, 0, 0);
          skater.root.scale.setScalar(size);
          skater.pose({
            stride: t * 3.3,
            spin: Math.max(spin, Math.min(1, hop * 2.2)),
            yaw,
            lean: 0,
            hop,
          });
          shadow.position.set(x, 0.3, 0);
          shadow.scale.setScalar(size * (0.6 - hop * 0.7));
        });
        renderer.render(scene, camera);
      };

      let frame = 0;
      const tick = (now: number) => {
        draw(now / 1000);
        frame = requestAnimationFrame(tick);
      };
      const resize = new ResizeObserver(measure);
      resize.observe(row);
      const seen = new IntersectionObserver(([entry]) => {
        cancelAnimationFrame(frame);
        if (entry.isIntersecting) frame = requestAnimationFrame(tick);
      });
      seen.observe(canvas);
      measure();

      stop = () => {
        resize.disconnect();
        seen.disconnect();
        cancelAnimationFrame(frame);
        pair.forEach(({ skater }) => skater.dispose());
        renderer.dispose();
      };
    })().catch(() => {
      // No WebGL: the cards simply have no skaters.
    });

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-full h-[92px] w-full"
    />
  );
}
