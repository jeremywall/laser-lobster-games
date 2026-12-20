import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Player } from '@lobster/game-sdk';
import { Match } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { manifest } from '../src/manifest.ts';
import {
  LONG_PLAY_SECONDS, matchLength, PLAY_SECONDS, playSecondsFor, READY_SECONDS, ROUND_END_SECONDS, ROUNDS_TO_WIN,
  roundsToWinFor, TICK_S,
} from '../src/shared.ts';

const people = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: `#00000${i}` }));

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds / TICK_S); i++) match.tick();
}

function started(options: Partial<MatchOptions> = {}) {
  const match = new Match(people(2), { teamSize: 2, rush: false, line: 'out', ...options }, () => 0.5);
  run(match, READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  return match;
}

test('Rounds: best of 5, 3 or 1 means first to 3, 2 or 1', () => {
  assert.equal(roundsToWinFor('5'), 3);
  assert.equal(roundsToWinFor('3'), 2);
  assert.equal(roundsToWinFor('1'), 1);
});

test('Round timer: 90 seconds or 3 minutes', () => {
  assert.equal(playSecondsFor('90'), 90);
  assert.equal(playSecondsFor('180'), 180);
  assert.equal(LONG_PLAY_SECONDS, 180);
});

test('an unknown or missing value means the default: best of 5, 90 s', () => {
  for (const v of [undefined, '', 'five', 'one', '2', 'short', 3, null]) {
    assert.equal(roundsToWinFor(v), ROUNDS_TO_WIN);
    assert.equal(playSecondsFor(v), PLAY_SECONDS);
  }
  assert.equal(ROUNDS_TO_WIN, 3);
  assert.equal(PLAY_SECONDS, 90);
});

test('the manifest offers both to the host, defaults first, and not as test options', () => {
  const rounds = manifest.options?.find((o) => o.key === 'rounds');
  const timer = manifest.options?.find((o) => o.key === 'timer');
  assert.deepEqual(rounds?.choices.map((c) => c.value), ['5', '3', '1']);
  assert.deepEqual(timer?.choices.map((c) => c.value), ['90', '180']);
  assert.deepEqual(rounds!.choices.map((c) => roundsToWinFor(c.value)), [3, 2, 1]);
  assert.deepEqual(timer!.choices.map((c) => playSecondsFor(c.value)), [90, 180]);
  const tests = (manifest.testOptions ?? []).map((o) => o.key);
  assert.ok(!tests.includes('rounds') && !tests.includes('timer'));
  assert.ok(tests.includes('bots') && tests.includes('holding'));
});

test('the match length in words', () => {
  assert.equal(matchLength(3), 'first to 3');
  assert.equal(matchLength(2), 'first to 2');
  assert.equal(matchLength(1), '1 round');
});

for (const [pick, need] of [['5', 3], ['3', 2], ['1', 1]] as const) {
  test(`a ${pick === '1' ? 'one-round' : `best of ${pick}`} match ends when a team has won ${need}`, () => {
    const match = started({ roundsToWin: roundsToWinFor(pick) });
    assert.equal(match.roundsToWin, need);
    for (let round = 1; round <= need; round++) {
      assert.equal(match.round, round);
      for (const b of match.bodies.filter((x) => x.team === 1)) match['putOut'](b, 'hit');
      assert.deepEqual(match.wins, [round, 0]);
      run(match, ROUND_END_SECONDS + 0.05);
      if (round < need) {
        assert.equal(match.phase, 'ready');
        run(match, READY_SECONDS + 0.05);
      }
    }
    assert.equal(match.phase, 'done');
    assert.equal(match.winner, 0);
  });
}

test('a 3-minute round runs its full 3 minutes before time is up', () => {
  const match = started({ playSeconds: playSecondsFor('180') });
  assert.equal(match.playSeconds, 180);
  run(match, 179);
  assert.equal(match.phase, 'play');
  assert.equal(match.sudden, false);
  run(match, 1.5);
  assert.equal(match.sudden, true, 'a tie at 3 minutes goes to sudden death');
});
