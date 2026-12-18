import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { NIGHT_LOOKS, nightLookOf } from '../src/nightfall.ts';
import { TICK_MS } from '../src/shared.ts';

// Nightfall has two looks, Opus's and Sonnet's, so they can be compared in play. The gameplay is
// the same for both (nightfall.test.ts); these check how a game gets one and what it tells browsers.

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function tick(match: Match) {
  match.madeAt += TICK_MS;
  match.tick();
}

test('a game with nightfall gets one of the two looks, about half and half', () => {
  assert.deepEqual([...NIGHT_LOOKS], ['opus', 'sonnet']);
  const random = seeded(4);
  let sonnet = 0;
  for (let i = 0; i < 2000; i++) if (nightLookOf(random) === 'sonnet') sonnet++;
  assert.ok(Math.abs(sonnet / 2000 - 0.5) < 0.05, `${sonnet}`);
  const looks = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) looks.add(new Match(['a'], seeded(seed), { map: 'forest', night: true }).nightLook);
  assert.deepEqual([...looks].sort(), ['opus', 'sonnet']);
});

test('the beta test option picks the look', () => {
  assert.deepEqual(testPicks({ night: 'sonnet' }), { night: true, nightLook: 'sonnet' });
  assert.deepEqual(testPicks({ night: 'always' }), { night: true, nightLook: 'opus' });
  for (let seed = 1; seed <= 10; seed++) {
    const sonnet = new Match(['a'], seeded(seed), testPicks({ map: 'forest', night: 'sonnet' }));
    assert.equal(sonnet.nightLook, 'sonnet');
    assert.equal(sonnet.nightAt, TEST_SOON);
    assert.equal(new Match(['a'], seeded(seed), testPicks({ map: 'forest', night: 'always' })).nightLook, 'opus');
  }
});

test('states say which look it is, and each look has its own sound', () => {
  for (const look of NIGHT_LOOKS) {
    const match = new Match(['a', 'b'], seeded(2), testPicks({ map: 'forest', night: look === 'opus' ? 'always' : 'sonnet' }));
    while (match.phase !== 'play') tick(match);
    let before = match.view();
    const heard: string[] = [];
    for (let i = 0; i < (TEST_SOON + 2) * 20; i++) {
      tick(match);
      const after = match.view();
      heard.push(...cuesFor(before, after, 'a').filter((c) => c.startsWith('nightfall')));
      before = after;
    }
    assert.equal(match.view().nightLook, look);
    assert.ok(match.view().night !== null);
    assert.deepEqual(heard, [look === 'opus' ? 'nightfall' : 'nightfallSonnet']);
  }
});
