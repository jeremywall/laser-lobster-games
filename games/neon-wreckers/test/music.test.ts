import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameAudio } from '@lobster/game-sdk';
import { AHEAD, MOST_NOTES, Music, nextVolume, readVolume } from '../src/music.ts';
import { barAt, stepIn, writeTune } from '../src/tune.ts';
import type { Level } from '../src/tune.ts';
import { DOUBLE_SECONDS, PLAY_SECONDS, READY_SECONDS } from '../src/tuning.ts';

/** What was played: when each wave or recording starts and stops. */
interface Played { kind: string; at: number; end: number; over: () => void }

/** A browser's sound, as far as the music needs it: it only writes down what's started. */
function pretend() {
  const context = { currentTime: 100, state: 'running', sampleRate: 8000, createBuffer: (_: number, length: number) => ({ duration: length / 8000, copyToChannel() {} }) };
  const played: Played[] = [];
  const param = () => new Proxy({}, { get: () => () => {} });
  const knobs = ['gain', 'frequency', 'detune', 'pan', 'delayTime'];
  let linked = 0;
  class Node {
    onended: (() => void) | null = null;
    private at = 0;
    private kind: string;
    constructor(_: unknown, options: { type?: string; playbackRate?: number; buffer?: { duration: number } } = {}) {
      for (const k of knobs) (this as Record<string, unknown>)[k] = param();
      this.kind = options.buffer ? 'drum' : options.type ?? 'sine';
    }
    connect(to: unknown) { linked++; return to; }
    disconnect() { linked--; }
    start(at = 0) { this.at = at; if (at > 0) played.push({ kind: this.kind, at, end: Infinity, over: () => this.onended?.() }); }
    stop(end: number) { const p = played.findLast((o) => o.at === this.at && o.end === Infinity); if (p) p.end = end; }
  }
  for (const name of ['GainNode', 'BiquadFilterNode', 'StereoPannerNode', 'DelayNode', 'OscillatorNode', 'AudioBufferSourceNode']) (globalThis as Record<string, unknown>)[name] = Node;
  return { context, played, audio: { context, output: new Node({}) } as unknown as GameAudio, linked: () => linked };
}

/** Plays from `from` to `to`, in seconds since the last 30 s began, a frame at a time. */
function start(seed = 5, level: () => Level = () => 2) {
  const fake = pretend();
  const tune = writeTune(seed);
  const music = new Music(fake.audio, tune, 'normal', level);
  const zero = { game: -DOUBLE_SECONDS, sound: fake.context.currentTime };
  const play = (from: number, to: number, frame = 1 / 60, won: boolean | null = null) => {
    zero.game = from;
    zero.sound = fake.context.currentTime;
    for (let t = from; t < to; t += frame) {
      fake.context.currentTime = zero.sound + t - from;
      music.update({ at: t, won });
    }
  };
  /** When something played, in the game's time. */
  const heard = () => fake.played.map((p) => p.at - zero.sound + zero.game);
  return { ...fake, tune, music, play, heard };
}

test('a whole game never goes over the limit on notes, and nothing is left out', () => {
  let most = 0;
  for (let seed = 0; seed < 25; seed++) {
    const { music, play } = start(seed);
    play(DOUBLE_SECONDS - PLAY_SECONDS - READY_SECONDS, DOUBLE_SECONDS, 1 / 20);
    play(DOUBLE_SECONDS, DOUBLE_SECONDS + 0.1, 1 / 20, true);
    most = Math.max(most, music.most);
  }
  assert.ok(most > 10 && most < MOST_NOTES, `${most} at once`);
});

test('the parts only change on a bar line', () => {
  let asked = 0;
  const { music, play, tune } = start(5, () => { asked++; return 1; });
  play(barAt(tune, -20) + 0.5, barAt(tune, -12) + 0.5);
  // Once for each bar that started, a little ahead.
  assert.equal(asked, 8);
  assert.equal(music.level, 1);
});

test('slow and uneven frames leave no gaps and play nothing late', () => {
  const { played, play, tune, context } = start();
  const late: number[] = [];
  const push = played.push.bind(played);
  played.push = (...p) => { late.push(...p.map((o) => context.currentTime - o.at)); return push(...p); };
  play(barAt(tune, -20), barAt(tune, -16), AHEAD * 0.8);
  assert.ok(Math.max(...late) < 0);
  const times = [...new Set(played.map((p) => p.at))].sort((a, b) => a - b);
  for (let i = 1; i < times.length; i++) assert.ok(times[i]! - times[i - 1]! < stepIn(tune, -20) * 2.1, `a gap of ${times[i]! - times[i - 1]!}`);
});

test('back from the background it picks up in the right place, without playing what it missed', () => {
  const { music, played, play, tune, context } = start();
  play(barAt(tune, -24), barAt(tune, -20));
  music.setHidden(true);
  music.update({ at: barAt(tune, -19), won: null });
  played.length = 0;
  context.currentTime += 60;
  music.setHidden(false);
  // Part way through a bar.
  const back = barAt(tune, -12) + 0.7;
  play(back, back + 0.01);
  assert.ok(played.length > 0 && played.length < 30, `${played.length} at once`);
  assert.ok(played.every((p) => p.at > context.currentTime), 'something was late');
  const at = (played.at(-1)!.at - context.currentTime + back - barAt(tune, -12)) / stepIn(tune, -12);
  assert.ok(Math.abs(at - Math.round(at)) < 0.2, `off the beat by ${at}`);
});

test('the last 30 seconds land on time, and the ending starts as the game ends', () => {
  const { played, play, heard } = start();
  play(-10, 0.1);
  const close = Math.min(...heard().map((t) => Math.abs(t)));
  assert.ok(close < 0.01, `it was ${close} s off`);
  play(0.1, DOUBLE_SECONDS);
  const before = played.length;
  // Nothing more until it's known who won.
  assert.ok(Math.max(...heard()) < DOUBLE_SECONDS);
  play(DOUBLE_SECONDS, DOUBLE_SECONDS + 0.05, 1 / 60, true);
  assert.ok(played.length > before);
  const fanfare = heard().slice(before);
  assert.ok(Math.min(...fanfare) < DOUBLE_SECONDS + 0.1 && Math.max(...fanfare) < DOUBLE_SECONDS + 8);
  const done = played.length;
  play(DOUBLE_SECONDS + 0.05, DOUBLE_SECONDS + 8, 1 / 60, true);
  assert.equal(played.length, done);
});

test('off means nothing is made, and finished notes are let go of', () => {
  const { music, played, play, tune, linked } = start();
  const before = linked();
  music.setVolume('off');
  play(barAt(tune, -20), barAt(tune, -18));
  assert.equal(played.length, 0);
  music.setVolume('low');
  play(barAt(tune, -18), barAt(tune, -16));
  assert.ok(played.length > 20);
  const during = linked();
  for (const p of played) p.over();
  assert.ok(linked() < during, `${before}, ${during}, ${linked()}`);
  assert.ok(played.filter((p) => p.kind !== 'drum').every((p) => p.end < Infinity), 'a wave was left running');
});

test('the setting goes round, and anything odd saved counts as normal', () => {
  assert.deepEqual([nextVolume('normal'), nextVolume('low'), nextVolume('off')], ['low', 'off', 'normal']);
  for (const saved of [null, '', 'loud', 'toString']) assert.equal(readVolume(saved), 'normal');
  assert.equal(readVolume('off'), 'off');
});
