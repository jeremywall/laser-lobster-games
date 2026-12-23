import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RUMBLE_GUST, RUMBLE_HEAVY, RUMBLE_TAP, RUMBLE_WASH, rumbleFor } from '../src/rumble.ts';
import type { State } from '../src/shared.ts';

function tick(parts: Partial<Pick<State, 'hits' | 'gusts' | 'washes' | 'bonks'>>): Pick<State, 'hits' | 'gusts' | 'washes' | 'bonks'> {
  return { hits: [], gusts: [], washes: [], bonks: [], ...parts };
}

test('nothing happening to you does not rumble', () => {
  assert.equal(rumbleFor(tick({}), 'me'), null);
  assert.equal(rumbleFor(tick({ hits: [['me', 'them', 90]], gusts: ['them'], washes: ['them'] }), 'me'), null);
});

test('being shot rumbles, even when it does no damage', () => {
  assert.deepEqual(rumbleFor(tick({ hits: [['them', 'me', 0]] }), 'me'), RUMBLE_TAP);
});

test('bigger hits rumble harder and longer, up to the most a pad can', () => {
  const smg = rumbleFor(tick({ hits: [['them', 'me', 8]] }), 'me')!;
  const egg = rumbleFor(tick({ hits: [['chicken', 'me', 25]] }), 'me')!;
  const sniper = rumbleFor(tick({ hits: [['them', 'me', 90]] }), 'me')!;
  assert.ok(smg.strong > RUMBLE_TAP.strong && smg.strong < egg.strong);
  assert.ok(smg.ms < egg.ms);
  assert.deepEqual(sniper, RUMBLE_HEAVY);
});

test('being blown or washed away rumbles, though neither hurts', () => {
  assert.deepEqual(rumbleFor(tick({ gusts: ['me'] }), 'me'), RUMBLE_GUST);
  assert.deepEqual(rumbleFor(tick({ washes: ['me'] }), 'me'), RUMBLE_WASH);
});

test('several things at once rumble as hard as the biggest of them', () => {
  const both = rumbleFor(tick({ hits: [['them', 'me', 8]], washes: ['me'] }), 'me')!;
  assert.deepEqual(both, RUMBLE_WASH);
});
