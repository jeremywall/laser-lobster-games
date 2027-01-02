import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOUBLE_SECONDS, PLAY_SECONDS, READY_SECONDS } from '../src/tuning.ts';
import {
  barAt, barOf, ENDING_BARS, MOST_LEAP, PACE, placeOf, RANGE, SCALES, scoreBar, scoreEnding, SECTION, stepIn, STEPS, writeTune,
} from '../src/tune.ts';
import type { Level, Part, Score, Tune } from '../src/tune.ts';

const SEEDS = [...Array(300).keys(), 2 ** 31 - 1, 123456789];
const LEVELS: Level[] = [0, 1, 2];
const first = (t: Tune) => barOf(t, DOUBLE_SECONDS - PLAY_SECONDS - READY_SECONDS);
/** Every bar a game could play, at every level, and both endings. */
function* scores(t: Tune): Generator<[string, Score]> {
  for (let bar = first(t); bar < t.finaleBars; bar++) for (const level of LEVELS) yield [`bar ${bar} at ${level}`, scoreBar(t, bar, level, bar % 2 === 0)];
  for (const won of [true, false]) yield [`the ${won ? 'winning' : 'other'} ending`, scoreEnding(t, won)];
}
const parts = (s: Score) => [...new Set(s.notes.map((n) => n.part))].sort();

test('the same seed writes the same tune, and others write others', () => {
  const all = new Set<string>();
  for (const seed of SEEDS) {
    const play = (t: Tune) => JSON.stringify([...scores(t)]);
    const one = play(writeTune(seed));
    assert.equal(one, play(writeTune(seed)));
    all.add(one);
  }
  assert.equal(all.size, SEEDS.length);
});

test('every note is in the key and in its part’s range', () => {
  const keys = new Set<string>();
  for (const seed of SEEDS) {
    const t = writeTune(seed);
    keys.add(`${t.key} ${t.mode}`);
    const scale = SCALES[t.mode].map((s) => (s + t.key) % 12);
    for (const [where, { notes }] of scores(t)) {
      for (const n of notes) {
        assert.ok(scale.includes(n.pitch % 12), `seed ${seed}, ${where}: ${n.part} plays ${n.pitch}`);
        // The second voice under the lead goes a little lower.
        const [low, high] = RANGE[n.part];
        assert.ok(n.pitch >= low - (n.part === 'lead' ? 6 : 0) && n.pitch <= high, `seed ${seed}, ${where}: ${n.part} at ${n.pitch}`);
        assert.ok(n.step >= 0 && n.lasts > 0 && n.loud > 0 && n.loud <= 1);
      }
    }
  }
  assert.ok(keys.size > 25, `only ${keys.size} keys`);
});

test('the lead is a phrase that comes back with a different ending, and is easy to sing', () => {
  for (const seed of SEEDS) {
    const t = writeTune(seed);
    for (const { lead, chords } of [t.verse, t.chorus]) {
      assert.equal(lead.length, SECTION);
      assert.deepEqual(lead.slice(0, 3), lead.slice(4, 7), `seed ${seed}`);
      // Within the phrase, at least one bar's rhythm comes back too.
      const rhythms = lead.slice(0, 4).map((bar) => JSON.stringify(bar.map((n) => [n.step, n.lasts])));
      assert.ok(new Set(rhythms).size < 4, `seed ${seed}: four different rhythms`);
      const line = lead.flat();
      assert.ok(new Set(line.map((n) => n.pitch)).size >= 5, `seed ${seed} is dull`);
      line.forEach((n, i) => {
        const leap = Math.abs(n.pitch - line[(i + 1) % line.length]!.pitch);
        assert.ok(leap <= MOST_LEAP && leap !== 6, `seed ${seed} jumps ${leap}`);
      });
      // Long notes belong to the chord.
      lead.forEach((bar, i) => {
        const chord = [0, 2, 4].map((up) => (SCALES[t.mode][(chords[i]!.degree + up) % 7]! + t.key) % 12);
        for (const n of bar) if (n.lasts >= 4) assert.ok(chord.includes(n.pitch % 12), `seed ${seed}, bar ${i}`);
        // One note at a time, inside the bar.
        bar.forEach((n, k) => assert.ok(n.step + n.lasts <= (bar[k + 1]?.step ?? STEPS)));
      });
    }
  }
});

test('the big finish is a whole number of bars, and every tune is at a good speed', () => {
  for (const seed of SEEDS) {
    const t = writeTune(seed);
    assert.ok(t.pace >= PACE.slowest && t.pace <= PACE.fastest);
    assert.ok(t.finalePace >= t.pace && t.finalePace <= t.pace * 1.08, `from ${t.pace} to ${t.finalePace}`);
    assert.equal(barAt(t, 0), 0);
    assert.ok(Math.abs(barAt(t, t.finaleBars) - DOUBLE_SECONDS) < 1e-9);
    for (let bar = first(t); bar < t.finaleBars; bar++) {
      assert.equal(barOf(t, barAt(t, bar)), bar);
      assert.ok(Math.abs(barAt(t, bar) + STEPS * stepIn(t, bar) - barAt(t, bar + 1)) < 1e-9);
    }
  }
});

test('each level adds its parts, the build grows, and the last 30 seconds have everything', () => {
  const calm: Part[] = ['bass', 'chords'];
  for (const seed of SEEDS.slice(0, 60)) {
    const t = writeTune(seed);
    for (let bar = first(t); bar < -SECTION; bar++) {
      const [quiet, near, thick] = LEVELS.map((l) => scoreBar(t, bar, l)) as [Score, Score, Score];
      assert.deepEqual(parts(quiet), calm);
      assert.equal(quiet.hits.length, 0);
      assert.deepEqual(parts(near), ['arp', ...calm]);
      assert.ok(near.hits.some((h) => h.drum === 'kick') && near.hits.some((h) => h.drum === 'snare'));
      assert.deepEqual(parts(thick), ['arp', ...calm, 'lead']);
      assert.deepEqual(thick.hits, near.hits);
    }
    for (const level of LEVELS) {
      const snares = [-8, -4, -2, -1].map((bar) => scoreBar(t, bar, level).hits.filter((h) => h.drum === 'snare').length);
      assert.deepEqual(snares, [2, 4, 8, 16]);
      assert.ok(!scoreBar(t, -1, level).hits.some((h) => h.drum === 'kick'));
      for (let bar = 0; bar < t.finaleBars; bar++) {
        assert.deepEqual(parts(scoreBar(t, bar, level)), ['arp', ...calm, 'lead']);
        assert.equal(placeOf(t, bar).kind, 'finale');
      }
      assert.ok(scoreBar(t, 0, level).hits.some((h) => h.drum === 'crash'));
    }
    const [win, lose] = [scoreEnding(t, true), scoreEnding(t, false)];
    assert.ok(win.hits.length > 10 && win.notes.some((n) => n.part === 'lead'));
    assert.equal(lose.hits.length, 0);
    // Both end on the key's own chord, and don't go on longer than they should.
    for (const { notes } of [win, lose]) {
      const last = notes.filter((n) => n.part === 'bass').at(-1)!;
      assert.equal(last.pitch % 12, t.key);
      assert.ok(Math.max(...notes.map((n) => n.step + n.lasts)) <= (ENDING_BARS + 1) * STEPS);
    }
  }
});
