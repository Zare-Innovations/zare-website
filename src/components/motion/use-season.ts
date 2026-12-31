'use client';

import { useSyncExternalStore } from 'react';

import { currentSeason, type Season } from '@/lib/season';

const never = () => () => {};

/** The season in the visitor's browser; null in the prerendered page. */
export function useSeason(): Season | null {
  return useSyncExternalStore(never, () => currentSeason(), () => null);
}
