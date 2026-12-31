'use client';

import { useSeason } from '@/components/motion/use-season';
import { newYearGreeting } from '@/content/season';

/**
 * The line under the year the particles write on the sphere. globe-write.js
 * places it (--year-x, --year-foot) and fades it with the year (--hero-year), so without the
 * engine it never shows.
 */
export function NewYearGreeting() {
  if (useSeason() !== 'new-year') return null;
  return (
    <p className="new-year-greeting font-display text-[clamp(18px,2vw,30px)] font-semibold text-on-dark-strong short:text-[15px]">
      {newYearGreeting}
    </p>
  );
}
