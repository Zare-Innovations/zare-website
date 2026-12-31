'use client';

import { useEffect, useRef } from 'react';

import { useSeason } from '@/components/motion/use-season';
import { incomingYear } from '@/lib/season';

import { Z_PATH, ZareLogo } from './logo';

/** One turn of the show, in seconds. Everything below is a time within it. */
const LOOP = 10;
const TRACE = [0.5, 2.3] as const; // the sparkler runs round the Z
const LIT = [2.2, 2.6, 4.2, 5.6] as const; // gold in, held, cooled to teal

/** `values` at `times` seconds, held flat to the ends of the loop. */
const beat = (times: readonly number[], values: readonly (string | number)[]) => ({
  dur: `${LOOP}s`,
  repeatCount: 'indefinite',
  keyTimes: [0, ...times.map((t) => +(t / LOOP).toFixed(4)), 1].join(';'),
  values: [values[0], ...values, values[values.length - 1]].join(';'),
});

/* Shells round the logo, in its own units (about 21 to a pixel). */
const SHELLS = [
  { x: 900, y: 130, r: 400, at: 2.35, tint: 'var(--color-candle)', rays: 14 },
  { x: 2700, y: 260, r: 640, at: 2.85, tint: 'var(--color-accent-bright)', rays: 16 },
  { x: 1750, y: 960, r: 460, at: 3.3, tint: 'var(--color-festive-snow)', rays: 12 },
  { x: -120, y: 640, r: 480, at: 3.7, tint: 'var(--color-candle)', rays: 12 },
] as const;

function Shell({ x, y, r, at, tint, rays }: (typeof SHELLS)[number]) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={tint} strokeLinecap="round" opacity="0">
      <animate attributeName="opacity" {...beat([at, at + 0.05, at + 0.7, at + 1.5], [0, 1, 1, 0])} />
      {Array.from({ length: rays * 2 }, (_, i) => {
        // Long and short rays by turns, each a streak that leaves the middle.
        const long = i % 2 === 0;
        const a = (i / (rays * 2)) * Math.PI * 2 + 0.2;
        const reach = r * (long ? 1 : 0.56);
        const to = (k: number, drop = 0) => ({
          x: +(Math.cos(a) * reach * k).toFixed(1),
          y: +(Math.sin(a) * reach * k + drop).toFixed(1),
        });
        const [head, tail] = [
          [to(0.05), to(0.8), to(1, r * 0.14)],
          [to(0), to(0.3), to(0.94, r * 0.1)],
        ];
        const times = [at, at + 0.35, at + 1.5];
        return (
          <line key={i} strokeWidth={long ? 30 : 22} x1={0} y1={0} x2={0} y2={0}>
            <animate attributeName="x1" {...beat(times, tail.map((p) => p.x))} />
            <animate attributeName="y1" {...beat(times, tail.map((p) => p.y))} />
            <animate attributeName="x2" {...beat(times, head.map((p) => p.x))} />
            <animate attributeName="y2" {...beat(times, head.map((p) => p.y))} />
          </line>
        );
      })}
    </g>
  );
}

/**
 * The header logo's New Year show, drawn over the logo in its own SVG units:
 * a sparkler runs round the Z, the Z lights gold, shells open around it, and
 * it cools back to teal. The year beside it rolls over from the old one. The
 * mark underneath is never altered. Pointing at the logo replays the show.
 * Decorative; the parent must be positioned.
 */
export function NewYearLogo() {
  const on = useSeason() === 'new-year';
  const show = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = show.current;
    const link = svg?.closest('a');
    if (!svg || !link) return;
    const replay = () => {
      // Mid-show, let it finish.
      if (svg.getCurrentTime() % LOOP > 5.6) svg.setCurrentTime(TRACE[0]);
    };
    svg.setCurrentTime(0);
    link.addEventListener('pointerenter', replay);
    return () => link.removeEventListener('pointerenter', replay);
  }, [on]);

  if (!on) return null;
  const next = String(incomingYear());
  const last = String(incomingYear() - 1);
  const [t0, t1] = TRACE;

  return (
    <span aria-hidden="true" className="pointer-events-none">
      <span className="logo-gleam absolute inset-0">
        <ZareLogo className="h-full w-auto" />
      </span>

      <svg
        ref={show}
        viewBox="0 0 2589.4 947.34"
        className="logo-show absolute inset-0 h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id="logo-gold" x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="var(--color-festive-snow)" />
            <stop offset="0.35" stopColor="var(--color-candle)" />
            <stop offset="1" stopColor="var(--color-candle)" />
          </linearGradient>
          <radialGradient id="logo-spark">
            <stop offset="0" stopColor="var(--color-festive-snow)" />
            <stop offset="0.25" stopColor="var(--color-candle)" stopOpacity="0.8" />
            <stop offset="1" stopColor="var(--color-candle)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <path d={Z_PATH} fill="url(#logo-gold)" opacity="0">
          <animate attributeName="opacity" {...beat(LIT, [0, 1, 1, 0])} />
        </path>
        <path
          d={Z_PATH}
          pathLength={1}
          fill="none"
          stroke="var(--color-candle)"
          strokeWidth="34"
          strokeLinejoin="round"
          strokeDasharray="1 1"
          strokeDashoffset="1"
          opacity="0"
        >
          <animate attributeName="stroke-dashoffset" {...beat([t0, t1], [1, 0])} />
          <animate attributeName="opacity" {...beat([t0, t0 + 0.05, LIT[2], LIT[3]], [0, 1, 1, 0])} />
        </path>

        {/* The sparkler's head: a glow, and needles that never sit still. */}
        <g opacity="0">
          <animate attributeName="opacity" {...beat([t0, t0 + 0.05, t1, t1 + 0.15], [0, 1, 1, 0])} />
          <animateMotion
            path={Z_PATH}
            dur={`${LOOP}s`}
            repeatCount="indefinite"
            calcMode="linear"
            keyPoints="0;0;1;1"
            keyTimes={`0;${t0 / LOOP};${t1 / LOOP};1`}
          />
          <circle r="210" fill="url(#logo-spark)" />
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * Math.PI * 2;
            const at = (k: number) => `${(Math.cos(a) * k).toFixed(0)}`;
            const down = (k: number) => `${(Math.sin(a) * k).toFixed(0)}`;
            const dur = `${0.17 + (i % 4) * 0.05}s`;
            return (
              <line
                key={i}
                x1={at(50)}
                y1={down(50)}
                x2={at(260)}
                y2={down(260)}
                stroke="var(--color-festive-snow)"
                strokeWidth="16"
                strokeLinecap="round"
              >
                <animate attributeName="x2" dur={dur} repeatCount="indefinite" values={`${at(90)};${at(330)};${at(140)}`} />
                <animate attributeName="y2" dur={dur} repeatCount="indefinite" values={`${down(90)};${down(330)};${down(140)}`} />
              </line>
            );
          })}
        </g>

        {SHELLS.map((shell) => (
          <Shell key={shell.at} {...shell} />
        ))}
      </svg>

      <span className="logo-year absolute left-full top-1/2 ml-4 flex items-center font-display font-semibold">
        {[...next].map((digit, i) => (
          <span key={i} className="logo-year-digit">
            {digit === last[i] ? (
              digit
            ) : (
              <span className="logo-year-roll">
                <span>{last[i]}</span>
                <span>{digit}</span>
              </span>
            )}
          </span>
        ))}
      </span>
    </span>
  );
}
