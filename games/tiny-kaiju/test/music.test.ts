import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameAudio } from '@lobster/game-sdk';
import { createMusic, isMarching, paceFor, TUNE } from '../src/music.ts';
import { ROUND_SECONDS } from '../src/tuning.ts';
import { dadComes, run, started, until } from './help.ts';

test('the march stops the moment Dad’s footsteps start, and strikes up again once he’s gone', () => {
  for (const looks of [true, false]) {
    const match = started(['a', 'b']);
    assert.equal(isMarching(match.view()), true);
    dadComes(match, looks, 2);
    match.tick();
    assert.equal(match.view().dad?.stage, 'steps');
    until(match, () => {
      assert.equal(isMarching(match.view()), match.dad() === null);
      return match.dad() === null;
    });
  }
});

test('everything stops for Dad: the march, the train, the army, the cat, powers, and knocking people over', () => {
  const match = started(['a', 'b']);
  match.round = 2;
  match.train.reset();
  match.army.start(match);
  run(match, 13);
  match.cat.comesAt = match.now;
  until(match, () => match.cat.stage === 'plays');
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 0.11);
  Object.assign(match.find('a')!, { kind: 'dino', status: 'in', downUntil: 0, powerReadyAt: 0 });
  match.power('a');
  until(match, () => match.dad()?.stage === 'look');
  match.tick();
  const still = () => JSON.stringify([match.train.view(false), match.army.view(match.now).map(({ x, y, z, yaw }) => [x, y, z, yaw]), match.army.darts]);
  const before = still();
  const knocks = match.players.map((p) => p.knocks + p.batted);
  assert.deepEqual([isMarching(match.view()), match.cat.paw, match.cat.shooed, match.players.some((p) => p.doing)], [false, null, true, false]);
  run(match, 2);
  assert.equal(still(), before);
  assert.deepEqual(match.players.map((p) => p.knocks + p.batted), knocks);
});

test('it hurries at the end of a round, and leaves the end of the game to the winner’s jingle', () => {
  const pace = (clock: number) => paceFor({ phase: 'play', clock });
  assert.equal(pace(ROUND_SECONDS), pace(20));
  assert.ok(pace(1) > pace(8) && pace(8) > pace(20));
  assert.equal(isMarching({ phase: 'over', dad: null }), false);
  assert.equal(TUNE.length, 64);
});

test('its volume goes to nothing straight away, and nothing more is lined up', (t) => {
  let now = 0;
  let sounds = 0;
  const volumes: { value: number; within: number }[] = [];
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime: (value: number, _at: number, within: number) => { volumes.push({ value, within }); } };
  class Node { gain = param; frequency = param; connect(to: unknown) { return to; } disconnect() {} start() { sounds++; } stop() {} }
  for (const name of ['GainNode', 'OscillatorNode', 'BiquadFilterNode', 'AudioBufferSourceNode'] as const) {
    const was = globalThis[name];
    Object.assign(globalThis, { [name]: Node });
    t.after(() => { Object.assign(globalThis, { [name]: was }); });
  }
  const context = { get currentTime() { return now; }, state: 'running', sampleRate: 800, createBuffer: () => ({ getChannelData: () => new Float32Array(200) }) };
  const music = createMusic({ context, output: new Node() } as unknown as GameAudio);
  const state = { phase: 'play' as const, clock: 50, round: 3, dad: null };
  const play = (dad: Parameters<typeof music.update>[0]['dad']) => { for (let i = 0; i < 60; i++) { now += 1 / 60; music.update({ ...state, dad }); } };
  play(null);
  assert.ok(sounds > 20 && volumes.at(-1)!.value > 0);
  const played = sounds;
  play({ n: 1, stage: 'steps', left: 2 });
  assert.equal(sounds, played);
  assert.ok(volumes.at(-1)!.value === 0 && volumes.at(-1)!.within < 0.02);
  play(null);
  assert.ok(sounds > played);
});
