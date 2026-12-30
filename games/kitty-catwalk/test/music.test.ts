import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stepAt, stepSeconds, STEPS } from '../src/music.ts';
import type { Band, Note } from '../src/music.ts';

const BANDS: Band[] = ['dress', 'strut', 'party'];
const notes = (i: number, band: Band) => stepAt(i, band).filter((p): p is Note => 'half' in p);
/** The tune by itself, whatever octave it's in. */
const tune = (band: Band, from = 0) => Array.from({ length: STEPS }, (_, i) => {
  const lead = new Set(notes(from + i, band).filter((n) => n.lead).map((n) => ((n.half % 12) + 12) % 12));
  assert.ok(lead.size <= 1, `two tunes at once at ${i}`);
  return [...lead][0] ?? null;
});

test('it’s the same tune for dressing, the runway and the party, played differently', () => {
  assert.ok(tune('strut').filter((n) => n !== null).length > 24);
  for (const band of BANDS) assert.deepEqual(tune(band), tune('strut'));
  assert.equal(new Set(BANDS.map((band) => JSON.stringify(Array.from({ length: STEPS }, (_, i) => stepAt(i, band))))).size, 3);
  assert.ok(stepSeconds('dress') > stepSeconds('strut'), 'slower for dressing');
});

test('while dressing the tune sits out every other time round', () => {
  assert.ok(tune('dress', STEPS).every((n) => n === null));
  assert.deepEqual(tune('dress', STEPS * 2), tune('dress'));
  assert.ok(notes(STEPS, 'dress').length > 0, 'the bass plays on');
});

test('it never gets too loud, and every note is one you can hear', () => {
  for (const band of BANDS) {
    for (let i = 0; i < STEPS; i++) {
      assert.ok(stepAt(i, band).reduce((sum, p) => sum + p.loud, 0) < 1.5, `${band} ${i}`);
      for (const n of notes(i, band)) assert.ok(n.half >= -32 && n.half <= 40 && n.lasts > 0, `${band} ${i} ${n.half}`);
    }
  }
});
