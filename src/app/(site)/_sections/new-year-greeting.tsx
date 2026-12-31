'use client';

import { useSecondsToNewYear } from '@/components/motion/use-midnight';
import { useSeason } from '@/components/motion/use-season';
import { MonoLabel } from '@/components/typography/mono-label';
import { newYearCountdown, newYearGreeting, newYearHint } from '@/content/season';

const DAY = 24 * 60 * 60;
const two = (n: number) => String(Math.floor(n)).padStart(2, '0');

/**
 * The lines under the year the particles write on the sphere: the greeting,
 * and through the year's last day the time left, on the visitor's clock.
 * globe-write.js places them (--year-x, --year-foot), fades them with the year
 * (--hero-year) and says when the new one is up (data-year-up), so without the engine they never show.
 */
export function NewYearGreeting() {
  const on = useSeason() === 'new-year';
  const left = useSecondsToNewYear();
  if (!on) return null;
  return (
    <div className="new-year-greeting">
      <p className="font-display text-[clamp(18px,2vw,30px)] font-semibold text-on-dark-strong short:text-[15px]">
        {newYearGreeting}
      </p>
      {left !== null && left > 0 && left <= DAY && (
        <MonoLabel as="p" className="mt-1.5 text-candle short:mt-0.5">
          {newYearCountdown} {two(left / 3600)}:{two((left / 60) % 60)}:{two(left % 60)}
        </MonoLabel>
      )}
      <p className="new-year-hint mt-2 text-caption text-on-dark short:mt-0.5">{newYearHint}</p>
    </div>
  );
}
