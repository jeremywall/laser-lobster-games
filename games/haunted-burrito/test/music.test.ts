import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHORDS, paceFor, TUNE, under } from '../src/music.ts';

test('the tune gets faster all the way down as the food shrinks', () => {
  let before = 0;
  for (let left = 1; left >= 0; left -= 0.1) {
    assert.ok(paceFor(left) > before);
    before = paceFor(left);
  }
  assert.ok(paceFor(0) > paceFor(1) * 1.5);
  assert.equal(paceFor(9), paceFor(1));
});

test('it’s sixteen bars in three, with a chord for every two', () => {
  assert.equal(TUNE.length, 16 * 6);
  assert.equal(CHORDS.length, 8);
  TUNE.forEach((pitch, i) => {
    if (!pitch) return;
    const low = under(pitch, CHORDS[Math.floor(i / 12)]!.notes);
    assert.ok(low < pitch * 0.95 && low >= pitch / 2, `${low} under ${pitch}`);
  });
});
