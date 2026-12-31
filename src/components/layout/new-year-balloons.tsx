'use client';

import { useEffect, useRef, useState } from 'react';

import { useNewYearArrived } from '@/components/motion/use-midnight';
import { useSeason } from '@/components/motion/use-season';
import { newYearParty } from '@/content/season';
import { incomingYear } from '@/lib/season';
import { cn } from '@/lib/utils';

/* Digits as one bent tube each, in a 24 x 34 box: drawn thick and round they
   read as foil balloons. */
const TUBES = [
  'M12 5C7 5 5 10 5 17s2 12 7 12 7-5 7-12-2-12-7-12Z',
  'M7 9l6-4v24',
  'M5.5 10C6 3 18.5 3 18.5 11 18.5 17 5 22 5 29H19',
  'M6 5H18L11 14C21 14 21 29 11 29 8 29 6 28 5 26',
  'M15 29V5L5 21H20',
  'M18 5H7L6 15C20 11 22 29 11 29 8 29 6 28 5 26',
  'M16 5C8 8 5 15 5 21 5 32 19 32 19 22 19 13 7 13 5 21',
  'M5 5H19L10 29',
  'M12 16C4 16 4 5 12 5s8 11 0 11C3 16 3 29 12 29s9-13 0-13Z',
  'M8 29C16 26 19 19 19 13 19 2 5 2 5 12 5 21 17 21 19 13',
];

function Balloon({ digit, className }: { digit: string; className?: string }) {
  const d = TUBES[Number(digit)];
  return (
    <svg viewBox="0 0 24 34" className={cn('balloon-digit', className)}>
      <path d={d} className="balloon-rim" />
      <path d={d} className="balloon-foil" />
      <path d={d} className="balloon-shine" transform="translate(-0.9 -1.3)" />
    </svg>
  );
}

/** How long a flip lasts once the pointer or the tap has gone, in ms. */
const LINGER = 2600;

/**
 * The year beside the logo, as foil balloons. Until midnight, on the visitor's
 * own clock, they spell the old year and turn over to the new one while pointed
 * at; at midnight they turn for good and the page celebrates. A click pops
 * paper and streamers over it.
 */
export function NewYearBalloons() {
  const on = useSeason() === 'new-year';
  const arrived = useNewYearArrived();
  const [peek, setPeek] = useState(false);
  const rest = useRef(0);
  const waiting = useRef(false);

  const show = () => {
    window.clearTimeout(rest.current);
    setPeek(true);
  };
  const settle = () => {
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => setPeek(false), LINGER);
  };
  useEffect(() => () => window.clearTimeout(rest.current), []);

  // Only for a page that was open when the year turned.
  useEffect(() => {
    if (!on) return;
    if (!arrived) waiting.current = true;
    else if (waiting.current) {
      waiting.current = false;
      void import('@/components/motion/party').then(({ party }) => party());
    }
  }, [on, arrived]);

  if (!on) return null;
  const year = incomingYear();
  const next = String(year);
  const last = String(year - 1);

  return (
    <button
      type="button"
      aria-label={newYearParty}
      className="balloons"
      data-turned={arrived || peek}
      data-lively={peek}
      onPointerEnter={show}
      onPointerLeave={settle}
      onFocus={show}
      onBlur={settle}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        show();
        settle();
        void import('@/components/motion/party').then(({ party }) =>
          party({ x: box.left + box.width / 2, y: box.top + box.height / 2 }),
        );
      }}
    >
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <linearGradient id="balloon-foil" gradientUnits="userSpaceOnUse" x1="4" y1="0" x2="18" y2="34">
          <stop offset="0" className="balloon-light" />
          <stop offset="0.45" className="balloon-gold" />
          <stop offset="1" className="balloon-deep" />
        </linearGradient>
      </svg>
      {[...next].map((digit, i) => (
        <span key={i} aria-hidden="true" className="balloon" style={{ '--i': i } as React.CSSProperties}>
          <span className={cn('balloon-turn', digit !== last[i] && 'balloon-flips')}>
            <Balloon digit={last[i]} />
            {digit !== last[i] && <Balloon digit={digit} className="balloon-back" />}
          </span>
          <svg viewBox="0 0 8 14" className="balloon-string">
            <path d="M4 0C1 4 7 7 4 14" />
          </svg>
        </span>
      ))}
    </button>
  );
}
