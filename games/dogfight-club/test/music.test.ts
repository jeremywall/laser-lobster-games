import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bakeDrum, DRUMS } from '../src/drums.ts';
import { AHEAD, MOST_NOTES, Music, nextVolume, readVolume } from '../src/music.ts';
import { Since } from '../src/speakers.ts';
import { barAt, FIRST, LAST_SECONDS, stepIn, writeTune } from '../src/tune.ts';
import type { Level } from '../src/tune.ts';
import { fakeAudio } from './fake-audio.ts';

/** Plays from `from` to `to`, in seconds since the last 30 s began, a frame at a time. */
function start(seed = 5, level: () => Level = () => 2) {
  const fake = fakeAudio();
  const tune = writeTune(seed);
  const music = new Music(fake.audio, tune, 'normal', level);
  let zero = 0;
  const play = (from: number, to: number, frame = 1 / 60, won: boolean | null = null) => {
    zero = fake.context.currentTime - from;
    for (let t = from; t < to; t += frame) {
      fake.context.currentTime = zero + t;
      music.update({ at: t, won });
    }
  };
  return { ...fake, tune, music, play, /** When everything played, in the game's time. */ heard: () => fake.played.map((p) => p.at - zero) };
}

test('a whole game never goes over the limit on notes, and nothing is left out', (t) => {
  let most = 0;
  for (let seed = 0; seed < 30; seed++) {
    const { music, play } = start(seed);
    play(FIRST, LAST_SECONDS, 1 / 20);
    play(LAST_SECONDS, LAST_SECONDS + 0.1, 1 / 20, true);
    most = Math.max(most, music.most);
  }
  t.diagnostic(`${most} at once`);
  assert.ok(most > 8 && most < MOST_NOTES, `${most} at once`);
});

test('the band only changes on a bar line', () => {
  let asked = 0;
  const { music, play, tune } = start(5, () => { asked++; return 1; });
  play(barAt(tune, -20) + 0.5, barAt(tune, -12) + 0.5);
  assert.equal(asked, 8);
  assert.equal(music.level, 1);
});

test('slow and uneven frames leave no gaps and play nothing late', () => {
  const { played, play, tune, context } = start();
  const early: number[] = [];
  const push = played.push.bind(played);
  played.push = (...p) => { early.push(...p.map((o) => o.at - context.currentTime)); return push(...p); };
  play(barAt(tune, -20), barAt(tune, -16), AHEAD * 0.8);
  assert.ok(Math.min(...early) > 0);
  const times = [...new Set(played.map((p) => p.at))].sort((a, b) => a - b);
  for (let i = 1; i < times.length; i++) assert.ok(times[i]! - times[i - 1]! < stepIn(tune, -20) * 4.1, `a gap of ${times[i]! - times[i - 1]!}`);
});

test('back from the background it picks up in the right place, without playing what it missed', () => {
  const { music, played, play, tune, context } = start();
  play(barAt(tune, -24), barAt(tune, -20));
  music.setHidden(true);
  played.length = 0;
  music.update({ at: barAt(tune, -19), won: null });
  assert.equal(played.length, 0);
  context.currentTime += 60;
  music.setHidden(false);
  const back = barAt(tune, -12) + 0.7;
  play(back, back + 0.01);
  assert.ok(played.length > 0 && played.length < 30, `${played.length} at once`);
  assert.ok(played.every((p) => p.at > context.currentTime), 'something was late');
});

test('the last 30 seconds land on time, and the ending starts as the game ends', () => {
  const { played, play, heard } = start();
  play(-10, 0.1);
  const close = Math.min(...heard().map((t) => Math.abs(t)));
  assert.ok(close < 0.01, `it was ${close} s off`);
  play(0.1, LAST_SECONDS);
  const before = played.length;
  assert.ok(Math.max(...heard()) < LAST_SECONDS, 'it went on past the end');
  play(LAST_SECONDS, LAST_SECONDS + 0.05, 1 / 60, true);
  const fanfare = heard().slice(before);
  assert.ok(fanfare.length > 0 && Math.min(...fanfare) < LAST_SECONDS + 0.1 && Math.max(...fanfare) < LAST_SECONDS + 6);
  const done = played.length;
  play(LAST_SECONDS + 0.05, LAST_SECONDS + 8, 1 / 60, true);
  assert.equal(played.length, done);
});

test('off means nothing is made, and finished notes are let go of', () => {
  const { music, played, play, tune, links } = start();
  const before = links();
  music.setVolume('off');
  play(barAt(tune, -20), barAt(tune, -18));
  assert.equal(played.length, 0);
  music.setVolume('low');
  play(barAt(tune, -18), barAt(tune, -16));
  assert.ok(played.length > 20);
  const during = links();
  for (const p of played) p.over();
  assert.ok(links() < during, `${before}, ${during}, ${links()}`);
  assert.ok(played.filter((p) => p.kind !== 'recording').every((p) => p.end < Infinity), 'a wave was left running');
});

test('the drums start and end at nothing, so they don’t click', () => {
  for (const drum of DRUMS) {
    const samples = bakeDrum(drum, 48000);
    const loudest = samples.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    assert.ok(loudest > 0.2 && loudest < 1.5, `${drum} peaks at ${loudest}`);
    assert.ok(Math.abs(samples[0]!) < 0.001 && Math.abs(samples.at(-1)!) < 0.001, drum);
  }
});

test('the music’s clock stays smooth when states come late', () => {
  const since = new Since();
  assert.equal(since.at(5), null);
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const sent = i * 0.05;
    since.hear(sent - 200, sent + 0.04 + (i % 7 === 0 ? 0.12 : 0) + (i % 3) * 0.01);
    if (i > 20) worst = Math.max(worst, Math.abs(since.at(sent + 0.04)! - (sent - 200)));
  }
  assert.ok(worst < 0.03, `${worst} s off`);
});

test('the setting goes round, and anything odd saved counts as normal', () => {
  assert.deepEqual([nextVolume('normal'), nextVolume('low'), nextVolume('off')], ['low', 'off', 'normal']);
  for (const saved of [null, '', 'loud', 'toString']) assert.equal(readVolume(saved), 'normal');
  assert.equal(readVolume('off'), 'off');
});
