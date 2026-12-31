import assert from 'node:assert/strict';
import { test } from 'node:test';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

function untilPlay(match: Match) {
  while (match.phase !== 'play') match.tick();
}

test('every test option starts on normal play', () => {
  const defaults = Object.fromEntries(manifest.testOptions!.map((o) => [o.key, o.choices[0]!.value]));
  assert.deepEqual(testPicks(defaults), {});
  assert.deepEqual(testPicks({}), {});
});

test('the test options are read, and anything odd is ignored', () => {
  assert.deepEqual(testPicks({ map: 'forest', ufos: '2', sasquatch: 'always' }), { map: 'forest', ufos: 2, sasquatch: true });
  assert.deepEqual(testPicks({ ufos: 'never', sasquatch: 'never' }), { ufos: 0, sasquatch: false });
  assert.deepEqual(testPicks({ map: 'moon', ufos: '9', sasquatch: 'maybe' }), {});
});

test('with no test options the game plays exactly as normal', () => {
  const plain = new Match(['a', 'b'], seeded(3));
  const tested = new Match(['a', 'b'], seeded(3), {});
  run(plain, 20);
  run(tested, 20);
  assert.equal(plain.view().test, false);
  assert.deepEqual(tested.view(), plain.view());
  assert.equal(tested.ufoAt, plain.ufoAt);
  assert.equal(tested.squatchAt, plain.squatchAt);
});

test('a forced map skips the vote', () => {
  const match = new Match(['a', 'b'], seeded(4), { map: 'island' });
  assert.equal(match.phase, 'ready');
  assert.equal(match.arena?.kind, 'island');
  assert.equal(match.view().test, true);
});

test('the sasquatch can be forced to come out soon in the Forest', () => {
  const match = new Match(['a'], seeded(5), { map: 'forest', sasquatch: true });
  assert.equal(match.squatchAt, TEST_SOON);
  untilPlay(match);
  run(match, TEST_SOON - 0.5);
  assert.equal(match.squatch, null);
  run(match, 1);
  assert.ok(match.squatch);
});

test('a forced sasquatch still only lives in the Forest', () => {
  assert.equal(new Match(['a'], seeded(6), { map: 'city', sasquatch: true }).squatchAt, Infinity);
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'forest', sasquatch: false }).squatchAt, Infinity);
  }
});

test('UFOs can be forced, as many as asked for, or kept away', () => {
  for (const ufos of [1, 2, 3]) {
    const match = new Match(['a', 'b', 'c'], seeded(7), { map: 'suburbs', ufos });
    assert.equal(match.ufoAt, TEST_SOON);
    untilPlay(match);
    run(match, TEST_SOON + 0.5);
    assert.equal(match.ufos.length, ufos);
  }
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'city', ufos: 0 }).ufoAt, Infinity);
  }
});

test('a vote still picks the map when only events are forced', () => {
  const match = new Match(['a'], seeded(8), { ufos: 1 });
  assert.equal(match.phase, 'pick');
  untilPlay(match);
  assert.equal(match.ufoAt, TEST_SOON);
});
