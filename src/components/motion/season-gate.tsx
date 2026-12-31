'use client';

import { useEffect } from 'react';

import { currentSeason } from '@/lib/season';

/**
 * Stamps `data-season` ("christmas" or "new-year") on <html> while a season
 * runs. Every seasonal style in globals.css is gated on it, so out of season
 * (or without JS) the site is exactly its usual self. Rendered once, in the
 * site layout; the hero engine reads the same dates itself.
 */
export function SeasonGate() {
  useEffect(() => {
    const season = currentSeason();
    if (!season) return;
    const root = document.documentElement;
    root.dataset.season = season;
    return () => {
      delete root.dataset.season;
    };
  }, []);

  return null;
}
