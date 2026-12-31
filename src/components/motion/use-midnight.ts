'use client';

import { useSyncExternalStore } from 'react';

import { newYearMoment } from '@/lib/season';

const tick = (changed: () => void) => {
  const id = window.setInterval(changed, 200);
  return () => window.clearInterval(id);
};
const secondsLeft = () => {
  const now = Date.now();
  return Math.max(0, Math.ceil((newYearMoment(new Date(now)) - now) / 1000));
};

/** Whole seconds to the New Year on the visitor's own clock, 0 once it is
 *  here; null in the prerendered page. */
export function useSecondsToNewYear(): number | null {
  return useSyncExternalStore(tick, secondsLeft, () => null);
}

/** Whether the New Year has begun where the visitor is. */
export function useNewYearArrived(): boolean {
  return useSyncExternalStore(tick, () => secondsLeft() === 0, () => false);
}
