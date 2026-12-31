'use client';

import { useSyncExternalStore } from 'react';

import { newYearMoment } from '@/lib/season';

const tick = (changed: () => void) => {
  const id = window.setInterval(changed, 500);
  return () => window.clearInterval(id);
};
/** Whether the New Year has begun where the visitor is. */
export function useNewYearArrived(): boolean {
  return useSyncExternalStore(tick, () => Date.now() >= newYearMoment(), () => false);
}
