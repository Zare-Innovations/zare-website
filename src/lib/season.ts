/**
 * The Christmas season, 1 December to 7 January inclusive. It closes on
 * Genna, Ethiopian Christmas, not on 25 December. Read on Addis Ababa's
 * calendar (UTC+3, no daylight saving) so every visitor sees it start and
 * end at the same moment.
 *
 * Call this in the browser. The site is prerendered, so a server-side call
 * would freeze the answer at build time.
 */
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;

export function isChristmasSeason(now: Date = new Date()): boolean {
  const addis = new Date(now.getTime() + ADDIS_OFFSET_MS);
  const month = addis.getUTCMonth();
  return month === 11 || (month === 0 && addis.getUTCDate() <= 7);
}
