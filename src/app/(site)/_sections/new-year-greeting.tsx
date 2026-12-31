'use client';

import { useSeason } from '@/components/motion/use-season';
import { newYearGreeting } from '@/content/season';

/**
 * The line under the year the particles write. globe-write.js places it
 * (--year-foot) and fades it with the year (--hero-year), so without the
 * engine it never shows.
 */
export function NewYearGreeting() {
  if (useSeason() !== 'new-year') return null;
  return (
    <p className="new-year-greeting font-display text-[clamp(24px,3vw,44px)] font-semibold text-on-dark-strong short:text-[22px]">
      {newYearGreeting}
    </p>
  );
}
