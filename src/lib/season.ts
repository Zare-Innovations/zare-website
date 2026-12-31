export type Season = 'christmas' | 'new-year';

/**
 * The season the site is dressed for, or null for its usual self:
 *
 *   Christmas  1 December to 26 December
 *   New Year   27 December to 5 January
 *
 * Gregorian dates, both ends inclusive, every year. Read on Addis Ababa's
 * clock (UTC+3, no daylight saving) so every visitor sees a season start and
 * end at the same moment.
 *
 * Call this in the browser. The site is prerendered, so a server-side call
 * would freeze the answer at build time.
 */
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;

const inAddis = (now: Date) => new Date(now.getTime() + ADDIS_OFFSET_MS);

export function currentSeason(now: Date = new Date()): Season | null {
  const addis = inAddis(now);
  const month = addis.getUTCMonth();
  const day = addis.getUTCDate();
  if (month === 11) return day <= 26 ? 'christmas' : 'new-year';
  return month === 0 && day <= 5 ? 'new-year' : null;
}

/** The year being welcomed: the next one until midnight, then this one. */
export function incomingYear(now: Date = new Date()): number {
  const addis = inAddis(now);
  return addis.getUTCFullYear() + (addis.getUTCMonth() === 11 ? 1 : 0);
}

export function isChristmasSeason(now?: Date): boolean {
  return currentSeason(now) === 'christmas';
}

/** The New Year's first moment on the visitor's own clock, in ms: the year is
 *  welcomed when it reaches them, not when it reaches Addis Ababa. */
export function newYearMoment(now: Date = new Date()): number {
  return new Date(incomingYear(now), 0, 1).getTime();
}
