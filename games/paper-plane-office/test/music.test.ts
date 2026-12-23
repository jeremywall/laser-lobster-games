import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HURRY, stepAt, stepSeconds, STEPS } from '../src/music.ts';
import type { Mood, Note } from '../src/music.ts';

const MOODS: Mood[] = ['hush', 'race'];
const notes = (i: number, mood: Mood) => stepAt(i, mood).filter((p): p is Note => 'half' in p);
/** The tune by itself, whatever octave it's in: which of the 12 notes each step is. */
const tune = (mood: Mood) => Array.from({ length: STEPS }, (_, i) => {
  const lead = new Set(notes(i, mood).filter((n) => n.lead).map((n) => ((n.half % 12) + 12) % 12));
  assert.ok(lead.size <= 1, `two tunes at once at ${i}`);
  return [...lead][0] ?? null;
});

test('it is the same tune while you pick and in a race, with more going on in a race', () => {
  assert.ok(tune('hush').filter((n) => n !== null).length > 30);
  assert.equal(tune('hush').findLast((n) => n !== null), 0, 'it ends where it began');
  assert.deepEqual(tune('race'), tune('hush'));
  const parts = MOODS.map((mood) => Array.from({ length: STEPS }, (_, i) => stepAt(i, mood).length).reduce((a, b) => a + b, 0));
  assert.ok(parts[1]! > parts[0]! * 1.5);
});

test('it hurries for the last 20 seconds', () => {
  for (const mood of MOODS) assert.ok(Math.abs(stepSeconds(mood, false) / stepSeconds(mood, true) - HURRY) < 1e-9);
});

test('it never gets too loud, every note is one you can hear, and it goes round again', () => {
  for (const mood of MOODS) {
    for (let i = 0; i < STEPS; i++) {
      assert.ok(stepAt(i, mood).reduce((sum, p) => sum + p.loud, 0) < 1.3, `step ${i}`);
      for (const n of notes(i, mood)) assert.ok(n.half >= -31 && n.half <= 50 && n.lasts > 0);
    }
    assert.deepEqual(stepAt(STEPS + 5, mood), stepAt(5, mood));
  }
});
