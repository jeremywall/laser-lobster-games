import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outputGain } from '../src/audio.ts';
import {
  controlsUseM, controlsUseT, createGameVoice, micLive, othersTalking, sameSet, talking,
} from '../src/gameVoice.ts';
import { games } from '../src/games.ts';

function fakeSource(start: string[] = []) {
  let now: ReadonlySet<string> = new Set(start);
  const fns = new Set<() => void>();
  return {
    source: {
      get: () => now,
      subscribe: (fn: () => void) => {
        fns.add(fn);
        return () => fns.delete(fn);
      },
    },
    set(ids: string[]) {
      now = new Set(ids);
      fns.forEach((fn) => fn());
    },
    listening: () => fns.size,
  };
}

test('the talking icons leave out anyone the host muted', () => {
  assert.deepEqual([...talking(new Set(['a', 'b']), ['b'])], ['a']);
  assert.deepEqual([...talking(new Set(['a']), [])], ['a']);
});

test('sameSet compares members, not order', () => {
  assert.ok(sameSet(new Set(['a', 'b']), new Set(['b', 'a'])));
  assert.ok(!sameSet(new Set(['a']), new Set(['a', 'b'])));
});

test('ctx.voice tells the game who is talking, now and on each change only', () => {
  const fake = fakeSource(['a']);
  let claims = 0;
  const { voice } = createGameVoice(fake.source, () => claims++);
  assert.deepEqual([...voice.speaking()], ['a']);
  assert.equal(claims, 0, 'reading who is talking does not hide the top bar list');
  const seen: string[][] = [];
  voice.onSpeaking((s) => seen.push([...s]));
  assert.equal(claims, 1);
  fake.set(['a']); // No change.
  fake.set(['a', 'b']);
  fake.set([]);
  assert.deepEqual(seen, [['a'], ['a', 'b'], []]);
  voice.onSpeaking(() => {});
  assert.equal(claims, 1, 'claimed once');
});

test('stopping, or the game ending, stops every listener', () => {
  const fake = fakeSource();
  const { voice, destroy } = createGameVoice(fake.source, () => {});
  const stop = voice.onSpeaking(() => {});
  voice.onSpeaking(() => {});
  assert.equal(fake.listening(), 2);
  stop();
  assert.equal(fake.listening(), 1);
  destroy();
  assert.equal(fake.listening(), 0);
});

test('M counts as a game key only when a control names it', () => {
  assert.ok(controlsUseM([{ action: 'Map', keys: 'M' }]));
  assert.ok(controlsUseM([{ action: 'Map', keys: 'Tab or M' }]));
  assert.ok(!controlsUseM([{ action: 'Move', keys: 'WASD or arrows' }]));
  assert.ok(!controlsUseM([{ action: 'Look', keys: 'Mouse' }]));
  assert.ok(!controlsUseM(undefined));
});

test('no game uses M today, so M is the mic in every game', () => {
  // If a game takes M, the mic key is left off there: say so in docs/CONTROLS.md.
  for (const g of games) assert.ok(!controlsUseM(g.manifest.controls), `${g.manifest.id} uses M`);
});

test('T counts as a game key only when a control names it', () => {
  assert.ok(controlsUseT([{ action: 'Taunt', keys: 'T' }]));
  assert.ok(controlsUseT([{ action: 'Talk', keys: 'Shift or T' }]));
  assert.ok(!controlsUseT([{ action: 'Throw', keys: 'Tab' }]));
  assert.ok(!controlsUseT(undefined));
});

test('T is push-to-talk in every game but Bonk Royale, X and Z, where it hides you in a disguise', () => {
  // If another game takes T, push-to-talk's key is left off there: say so in docs/CONTROLS.md.
  assert.deepEqual(games.filter((g) => controlsUseT(g.manifest.controls)).map((g) => g.manifest.id).sort(), ['bonk-royale', 'bonk-royale-x', 'bonk-royale-z']);
});

test('the mic is live with open mic, and with push-to-talk only while held', () => {
  assert.ok(micLive(true, false, false));
  assert.ok(!micLive(true, true, false));
  assert.ok(micLive(true, true, true));
  assert.ok(!micLive(false, true, true), 'no mic, nothing to send');
  assert.ok(!micLive(false, false, false));
});

test('game sounds duck only for someone else you can hear', () => {
  const none = new Set<string>();
  assert.ok(othersTalking(new Set(['b']), 'a', none, []));
  assert.ok(!othersTalking(new Set(['a']), 'a', none, []), 'not for your own voice');
  assert.ok(!othersTalking(new Set(['b']), 'a', new Set(['b']), []), 'not for someone you muted');
  assert.ok(!othersTalking(new Set(['b']), 'a', none, ['b']), 'not for someone the host muted');
  assert.ok(!othersTalking(none, 'a', none, []));
});

test('ducked game sounds play at 60% and mute still wins', () => {
  const full = outputGain(false, false);
  assert.ok(full > 0);
  assert.ok(Math.abs(outputGain(false, true) - full * 0.6) < 1e-9);
  assert.equal(outputGain(true, true), 0);
  assert.equal(outputGain(true, false), 0);
});
