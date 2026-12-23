import { describe, expect, it } from 'vitest';

import { isChristmasSeason } from './season';

const at = (iso: string) => isChristmasSeason(new Date(iso));

describe('the Christmas season', () => {
  it('opens at midnight on 1 December in Addis Ababa', () => {
    expect(at('2026-11-30T23:59:59+03:00')).toBe(false);
    expect(at('2026-12-01T00:00:00+03:00')).toBe(true);
  });

  it('runs across the new year', () => {
    expect(at('2026-12-25T12:00:00Z')).toBe(true);
    expect(at('2027-01-01T00:00:00Z')).toBe(true);
  });

  it('closes when Genna ends in Addis Ababa', () => {
    expect(at('2027-01-07T23:59:59+03:00')).toBe(true);
    expect(at('2027-01-08T00:00:00+03:00')).toBe(false);
  });

  it('is off for the rest of the year', () => {
    expect(at('2027-07-07T12:00:00Z')).toBe(false);
  });
});
