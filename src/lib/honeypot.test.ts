import { describe, expect, it } from 'vitest';

import { HONEYPOT, isBotSubmit } from './honeypot';

const form = (trap: string) => ({ name: 'Sara Alemu', email: 'Sara@Example.com', [HONEYPOT]: trap });

describe('the hidden anti-bot field', () => {
  it('lets an empty trap through', () => {
    expect(isBotSubmit(form(''))).toBe(false);
    expect(isBotSubmit({ name: 'Sara' })).toBe(false);
  });

  it('treats the visitor’s own details as browser autofill, not a bot', () => {
    expect(isBotSubmit(form('sara@example.com'))).toBe(false);
    expect(isBotSubmit(form(' Sara Alemu '))).toBe(false);
  });

  it('catches text the visitor never typed', () => {
    expect(isBotSubmit(form('https://cheap-pills.example'))).toBe(true);
  });
});
