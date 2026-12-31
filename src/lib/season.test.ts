import { describe, expect, it } from 'vitest';

import { currentSeason, incomingYear, isChristmasSeason, newYearMoment } from './season';

const at = (iso: string) => currentSeason(new Date(iso));

describe('the seasons', () => {
  it('opens Christmas at midnight on 1 December in Addis Ababa', () => {
    expect(at('2026-11-30T23:59:59+03:00')).toBe(null);
    expect(at('2026-12-01T00:00:00+03:00')).toBe('christmas');
  });

  it('hands over to New Year when 26 December ends', () => {
    expect(at('2026-12-26T23:59:59+03:00')).toBe('christmas');
    expect(at('2026-12-27T00:00:00+03:00')).toBe('new-year');
  });

  it('keeps New Year up across midnight on 31 December', () => {
    expect(at('2026-12-31T23:59:59+03:00')).toBe('new-year');
    expect(at('2027-01-01T00:00:00+03:00')).toBe('new-year');
  });

  it('closes New Year when 5 January ends', () => {
    expect(at('2027-01-05T23:59:59+03:00')).toBe('new-year');
    expect(at('2027-01-06T00:00:00+03:00')).toBe(null);
  });

  it('is off for the rest of the year and repeats the next', () => {
    expect(at('2027-07-07T12:00:00Z')).toBe(null);
    expect(at('2027-12-25T12:00:00Z')).toBe('christmas');
    expect(at('2028-01-01T12:00:00Z')).toBe('new-year');
  });

  it('welcomes the same year on both sides of midnight', () => {
    expect(incomingYear(new Date('2026-12-27T00:00:00+03:00'))).toBe(2027);
    expect(incomingYear(new Date('2026-12-31T23:59:59+03:00'))).toBe(2027);
    expect(incomingYear(new Date('2027-01-01T00:00:00+03:00'))).toBe(2027);
    expect(incomingYear(new Date('2027-12-31T12:00:00Z'))).toBe(2028);
  });

  it("turns the year at the visitor's own midnight, and stays turned", () => {
    const midnight = new Date(2027, 0, 1).getTime();
    expect(newYearMoment(new Date(2026, 11, 31, 12))).toBe(midnight);
    expect(newYearMoment(new Date(2027, 0, 3, 12))).toBe(midnight);
  });

  it('counts only Christmas as Christmas', () => {
    expect(isChristmasSeason(new Date('2026-12-25T12:00:00Z'))).toBe(true);
    expect(isChristmasSeason(new Date('2026-12-31T12:00:00Z'))).toBe(false);
  });
});
