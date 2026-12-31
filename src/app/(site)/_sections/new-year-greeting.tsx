'use client';

import { useSeason } from '@/components/motion/use-season';
import { MonoLabel } from '@/components/typography/mono-label';
import { newYearGreeting } from '@/content/season';

/**
 * The line under the year the particles write. globe-write.js places it
 * (--year-foot) and fades it with the year (--hero-year), so without the
 * engine it never shows.
 */
export function NewYearGreeting() {
  if (useSeason() !== 'new-year') return null;
  return (
    <div className="new-year-greeting">
      <p className="font-display text-[clamp(22px,2.6vw,38px)] font-semibold text-on-dark-strong short:text-[20px]">
        {newYearGreeting.title}
      </p>
      <MonoLabel className="text-candle">{newYearGreeting.from}</MonoLabel>
    </div>
  );
}
