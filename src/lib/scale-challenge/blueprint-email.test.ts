import { describe, expect, it } from 'vitest';

import { EVENTS, MISSIONS } from '@/content/scale-challenge';
import { blueprintEmailHtml, blueprintEmailText, buildBlueprint, parsePlay } from './blueprint-email';

const roles = MISSIONS[0].roles;
const play = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    mi: 0,
    team: Object.fromEntries(roles.map((r, i) => [r, i === 0 ? 0 : 2])),
    events: EVENTS.map(() => 0),
    ...over,
  });

describe('reading the player’s choices', () => {
  it('accepts a finished game', () => {
    expect(parsePlay(play())).toMatchObject({ mi: 0, events: EVENTS.map(() => 0) });
  });

  it('rejects anything the game could not have sent', () => {
    expect(parsePlay('not json')).toBeNull();
    expect(parsePlay(play({ mi: 99 }))).toBeNull();
    expect(parsePlay(play({ team: { ceo: 2 } }))).toBeNull();
    expect(parsePlay(play({ team: { [roles[0]]: 7 } }))).toBeNull();
    expect(parsePlay(play({ team: {} }))).toBeNull();
    expect(parsePlay(play({ events: [0] }))).toBeNull();
    expect(parsePlay(play({ events: EVENTS.map(() => 9) }))).toBeNull();
  });
});

describe('the blueprint email', () => {
  const b = buildBlueprint(parsePlay(play())!);

  it('recomputes the result on the server', () => {
    expect(b.mission).toBe(MISSIONS[0].name);
    expect(b.team).toHaveLength(roles.length);
    expect(b.score).toBeGreaterThan(0);
    expect(b.bars.map((x) => x.label)).toEqual(['All in-house', 'All agency', 'All Zare embedded', 'Your mix']);
  });

  it('escapes the visitor’s name in the HTML', () => {
    const html = blueprintEmailHtml('<b>Sara</b>', b);
    expect(html).toContain('Hi &lt;b&gt;Sara&lt;/b&gt;');
    expect(html).not.toContain('<b>Sara</b>');
  });

  it('carries the same result in the plain-text version', () => {
    const text = blueprintEmailText('Sara', b);
    expect(text).toContain(b.title);
    expect(text).toContain('Book a call:');
  });
});
