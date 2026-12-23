import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AGES } from '../src/history.ts';
import { LAST_LAP, stepAt, stepSeconds, STEPS } from '../src/music.ts';
import type { Note } from '../src/music.ts';

const notes = (i: number, age: number) => stepAt(i, age).filter((p): p is Note => 'half' in p);
/** The tune by itself, whatever octave it's in and whoever's playing it: which of the 12 notes each step is. */
const tune = (age: number) => Array.from({ length: STEPS }, (_, i) => {
  const lead = notes(i, age).filter((n) => n.lead).map((n) => ((Math.round(n.half) % 12) + 12) % 12);
  assert.ok(new Set(lead).size <= 1, `two tunes at once at ${i} in age ${age}`);
  return lead[0] ?? null;
});

test('it’s the same tune in every age', () => {
  const first = tune(0);
  assert.ok(first.filter((n) => n !== null).length > 24);
  assert.equal(first.at(-4), 0, 'it ends where it should, on a C');
  for (let age = 1; age < AGES.length; age++) assert.deepEqual(tune(age), first);
});

test('but no two ages play it the same way', () => {
  const styles = AGES.map((_, age) => JSON.stringify(Array.from({ length: STEPS }, (_, i) => stepAt(i, age))));
  assert.equal(new Set(styles).size, AGES.length);
});

test('the last lap is faster than all the others', () => {
  const seconds = AGES.map((_, age) => stepSeconds(age));
  for (const s of seconds.slice(0, -1)) assert.ok(Math.abs(s / seconds.at(-1)! - LAST_LAP) < 1e-9);
});

test('it never gets too loud, and every note is one you can hear', () => {
  for (let age = 0; age < AGES.length; age++) {
    for (let i = 0; i < STEPS; i++) {
      const parts = stepAt(i, age);
      assert.ok(parts.reduce((sum, p) => sum + p.loud, 0) < 1.4, `step ${i} of age ${age}`);
      for (const n of notes(i, age)) assert.ok(n.half >= -31 && n.half <= 40 && n.lasts > 0, `${n.half} at ${i} in age ${age}`);
    }
    assert.deepEqual(stepAt(STEPS + 5, age), stepAt(5, age), 'it goes round again');
  }
});
