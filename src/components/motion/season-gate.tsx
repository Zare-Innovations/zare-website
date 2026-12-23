'use client';

import { useEffect } from 'react';

import { isChristmasSeason } from '@/lib/season';

/**
 * Stamps `data-season="christmas"` on <html> while the season runs. Every
 * seasonal style in globals.css is gated on it, so out of season (or without
 * JS) the site is exactly its usual self. Rendered once, in the site layout;
 * the hero engine reads the same dates itself.
 */
export function SeasonGate() {
  useEffect(() => {
    if (!isChristmasSeason()) return;
    const root = document.documentElement;
    root.dataset.season = 'christmas';
    return () => {
      delete root.dataset.season;
    };
  }, []);

  return null;
}
