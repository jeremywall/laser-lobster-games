import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAY_SECONDS, READY_SECONDS } from '@lobster/dogfight/tuning';
import { CALM_BARS, Mood } from '../src/mood.ts';
import { barAt, barOf, bounced, FIRST, LAST_BARS, LAST_PACE, LAST_SECONDS, MAJOR, MOST_LEAP, PACE, RANGE, scoreBar, scoreEnding, sinceLast, STEPS, STRAIN, writeTune } from '../src/tune.ts';
import type { Level, Part, Score, Tune } from '../src/tune.ts';

const TUNES = Array.from({ length: 300 }, (_, seed) => writeTune(seed * 104729));
const LEVELS: Level[] = [0, 1, 2];
const firstBar = (tune: Tune) => barOf(tune, FIRST);
const parts = ({ notes }: Score) => new Set(notes.map((n) => n.part));
/** Every bar of a game, and both endings. */
function* bars(tune: Tune): Generator<Score> {
  for (let bar = firstBar(tune); bar < LAST_BARS; bar++) for (const level of LEVELS) yield scoreBar(tune, bar, level);
  yield scoreEnding(tune, true);
  yield scoreEnding(tune, false);
}

test('the same seed gives the same tune, and others give others', () => {
  for (const seed of [0, 7, 2 ** 31 - 1]) {
    assert.deepEqual(writeTune(seed), writeTune(seed));
    for (const level of LEVELS) assert.deepEqual(scoreBar(writeTune(seed), -12, level), scoreBar(writeTune(seed), -12, level));
  }
  const sung = (t: Tune) => JSON.stringify(t.strains.t.sung.map((bar) => bar.map((n) => [n.step, n.pitch - t.key])));
  assert.ok(new Set(TUNES.map(sung)).size > TUNES.length * 0.97, 'tunes are alike');
  assert.equal(new Set(TUNES.map((t) => t.key)).size, 12);
  // Ones right next to each other too.
  assert.ok(new Set(Array.from({ length: 50 }, (_, i) => sung(writeTune(i)))).size > 47);
});

test('every note is in the key, in its part’s range, and makes sense', () => {
  for (const tune of TUNES) {
    for (const { notes, hits } of bars(tune)) {
      for (const n of notes) {
        assert.ok((MAJOR as readonly number[]).includes((((n.pitch - tune.key) % 12) + 12) % 12), `${n.part} plays ${n.pitch} in key ${tune.key}`);
        const [low, high] = RANGE[n.part];
        assert.ok(n.pitch >= low && n.pitch <= high, `${n.part} plays ${n.pitch}`);
        assert.ok(n.lasts > 0 && n.loud > 0 && n.loud <= 1 && n.step >= 0);
      }
      for (const h of hits) assert.ok(h.loud > 0 && h.loud <= 1, `${h.drum} at ${h.loud}`);
    }
  }
});

test('the tune can be hummed: small leaps, a good shape, and it comes home', () => {
  for (const { key, strains } of TUNES) {
    for (const { sung } of Object.values(strains)) {
      assert.equal(sung.length, STRAIN);
      const pitches = sung.flat().map((n) => n.pitch);
      for (let i = 1; i < pitches.length; i++) {
        const leap = Math.abs(pitches[i]! - pitches[i - 1]!);
        assert.ok(leap <= MOST_LEAP && leap !== 6, `a leap of ${leap}`);
      }
      assert.ok(new Set(pitches).size >= 5);
      assert.equal((pitches.at(-1)! - key) % 12, 0);
      // The first bars come round again.
      assert.deepEqual(sung.slice(4, 6), sung.slice(0, 2));
      for (const bar of sung) bar.forEach((n, i) => assert.ok(n.step + n.lasts <= (bar[i + 1]?.step ?? STEPS), 'two notes of it at once'));
    }
  }
});

test('the tuba only ever plays one note at a time', () => {
  for (const tune of TUNES) for (const { notes } of bars(tune)) {
    const tuba = notes.filter((n) => n.part === 'tuba').sort((a, b) => a.step - b.step);
    tuba.forEach((n, i) => assert.ok(n.step + n.lasts <= (tuba[i + 1]?.step ?? Infinity)));
  }
});

test('parts come in as the fight gets closer, and go out again', () => {
  for (const tune of TUNES.slice(0, 60)) {
    for (let bar = -2 * STRAIN; bar < -2; bar++) {
      const [stroll, company, fight] = LEVELS.map((l) => scoreBar(tune, bar, l)) as [Score, Score, Score];
      assert.equal(stroll.hits.length, 0);
      assert.ok(!parts(stroll).has('reeds') && parts(stroll).has('tuba'));
      assert.ok(company.hits.some((h) => h.drum === 'snare') && parts(company).has('whistle') && !parts(company).has('reeds'));
      assert.ok(fight.hits.some((h) => h.drum === 'clash') && parts(fight).has('reeds') && !parts(fight).has('bells'));
      assert.ok(stroll.notes.length < company.notes.length + company.hits.length && company.notes.length < fight.notes.length);
    }
    // Strolling, the whistle comes and goes.
    const whistles = [-1, -2].map((strain) => parts(scoreBar(tune, strain * STRAIN + 1, 0)).has('whistle'));
    assert.deepEqual(whistles, [true, false]);
  }
});

test('the last 30 s are quicker, with everybody in, whatever’s going on', () => {
  for (const tune of TUNES) {
    assert.ok(tune.pace >= PACE.slowest && tune.pace <= PACE.fastest && LAST_PACE > PACE.fastest * 1.1);
    for (let bar = 0; bar < LAST_BARS; bar++) assert.deepEqual(scoreBar(tune, bar, 0), scoreBar(tune, bar, 2));
    const all = parts(scoreBar(tune, 0, 0));
    for (const part of Object.keys(RANGE) as Part[]) assert.ok(all.has(part), part);
    // It starts and ends on a bar line.
    assert.equal(barAt(tune, 0), 0);
    assert.equal(barAt(tune, LAST_BARS), LAST_SECONDS);
    // A roll leads into it.
    const roll = scoreBar(tune, -1, 0).hits.filter((h) => h.drum === 'snare');
    assert.equal(roll.length, STEPS);
    assert.ok(roll.at(-1)!.loud > roll[0]!.loud);
  }
});

test('whoever won gets a fanfare with two woofs, and everyone else something gentler', () => {
  for (const tune of TUNES) {
    const [won, lost] = [scoreEnding(tune, true), scoreEnding(tune, false)];
    assert.equal(won.hits.filter((h) => h.drum === 'woof').length, 2);
    assert.equal(lost.hits.length, 0);
    assert.ok(Math.max(...lost.notes.map((n) => n.loud)) < 0.8 && won.notes.length > lost.notes.length);
    for (const { notes } of [won, lost]) {
      const last = notes.filter((n) => n.part === 'whistle').sort((a, b) => a.step - b.step).at(-1)!;
      assert.equal((last.pitch - tune.key) % 12, 0);
      assert.ok(Math.max(...notes.map((n) => n.step + n.lasts)) <= 2 * STEPS);
    }
  }
});

test('the bounce moves the steps between beats and never the beats, and keeps them in order', () => {
  for (const tune of TUNES.slice(0, 30)) {
    const at = Array.from({ length: STEPS + 1 }, (_, step) => bounced(tune, step));
    for (let step = 0; step <= STEPS; step += 4) assert.ok(Math.abs(at[step]! - step) < 1e-9);
    at.slice(1).forEach((t, i) => assert.ok(t - at[i]! > 0.5));
  }
});

test('the clock runs on evenly from the countdown to the end', () => {
  const states = [
    { phase: 'ready', clock: READY_SECONDS }, { phase: 'ready', clock: 0 }, { phase: 'play', clock: PLAY_SECONDS }, { phase: 'play', clock: LAST_SECONDS }, { phase: 'play', clock: 0 }, { phase: 'done', clock: 8 }, { phase: 'done', clock: 5 },
  ] as const;
  assert.deepEqual(states.map((s) => sinceLast(s, 8)), [FIRST, FIRST + READY_SECONDS, FIRST + READY_SECONDS, 0, LAST_SECONDS, LAST_SECONDS, LAST_SECONDS + 3]);
});

test('the mood rises at once and settles a step at a time', () => {
  const mood = new Mood();
  const bars = (near: number, chased: boolean, n: number, now = 100) => Array.from({ length: n }, () => { mood.see({ near, chased }); return mood.bar(now); });
  assert.deepEqual(bars(400, false, 2), [0, 0]);
  assert.deepEqual(bars(150, false, 2), [1, 1]);
  assert.deepEqual(bars(50, false, 1), [2]);
  // It drops a step only after a few calm bars.
  const calm = bars(400, false, CALM_BARS * 2 + 1);
  assert.deepEqual(calm, [2, 1, 1, 0, 0]);
  // A duck after you, or a hit, is a fight, however far off everyone is.
  assert.deepEqual(bars(400, true, 1), [2]);
  bars(400, false, 6);
  mood.sting(200);
  assert.deepEqual(bars(400, false, 1, 203), [2]);
  // Hovering round the edge of it doesn't make it flap about.
  bars(150, false, 6, 300);
  assert.deepEqual(new Set([...bars(185, false, 3, 300), ...bars(175, false, 3, 300), ...bars(200, false, 4, 300)]), new Set([1]));
});
