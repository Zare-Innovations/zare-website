'use client';

import { useSeason } from '@/components/motion/use-season';
import { incomingYear } from '@/lib/season';

import { ZareLogo } from './logo';

/**
 * The header logo's New Year dress: a gold light that passes over the mark,
 * and the year beside it, rolling over from the old one. The mark underneath
 * is never altered. Decorative; the parent must be positioned.
 */
export function NewYearLogo() {
  if (useSeason() !== 'new-year') return null;
  const next = String(incomingYear());
  const last = String(incomingYear() - 1);

  return (
    <span aria-hidden="true" className="pointer-events-none">
      <span className="logo-gleam absolute inset-0">
        <ZareLogo className="h-full w-auto" />
      </span>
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
