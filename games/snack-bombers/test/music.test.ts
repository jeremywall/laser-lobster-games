import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandFor, HURRY, stepAt, stepSeconds, STEPS } from '../src/music.ts';
import type { Band, Note } from '../src/music.ts';

const BANDS: Band[] = [0, 1, 2];
const notes = (i: number, band: Band) => stepAt(i, band).filter((p): p is Note => 'half' in p);
/** The tune by itself, whatever octave it's in: which of the 12 notes each step is. */
const tune = (band: Band) => Array.from({ length: STEPS }, (_, i) => {
  const lead = new Set(notes(i, band).filter((n) => n.lead).map((n) => ((Math.round(n.half) % 12) + 12) % 12));
  assert.ok(lead.size <= 1, `two tunes at once at ${i}`);
  return [...lead][0] ?? null;
});

test('it is the same tune all day, played differently', () => {
  assert.ok(tune(0).filter((n) => n !== null).length > 24);
  assert.equal(tune(0).findLast((n) => n !== null), 0, 'it ends on a C');
  for (const band of BANDS) assert.deepEqual(tune(band), tune(0));
  assert.equal(new Set(BANDS.map((band) => JSON.stringify(Array.from({ length: STEPS }, (_, i) => stepAt(i, band))))).size, 3);
  assert.deepEqual([0, 0.5, 1].map(bandFor), BANDS);
});

test('it hurries up for the double points', () => {
  for (const band of BANDS) assert.ok(Math.abs(stepSeconds(band, false) / stepSeconds(band, true) - HURRY) < 1e-9);
});

test('it never gets too loud, every note is one you can hear, and it goes round again', () => {
  for (const band of BANDS) {
    for (let i = 0; i < STEPS; i++) {
      assert.ok(stepAt(i, band).reduce((sum, p) => sum + p.loud, 0) < 1.3, `step ${i}`);
      for (const n of notes(i, band)) assert.ok(n.half >= -31 && n.half <= 40 && n.lasts > 0);
    }
    assert.deepEqual(stepAt(STEPS + 5, band), stepAt(5, band));
  }
});
