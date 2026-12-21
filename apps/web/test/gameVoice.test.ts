import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controlsUseM, createGameVoice, sameSet, talking } from '../src/gameVoice.ts';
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
