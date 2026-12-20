import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIM_PUSH, BUTTON, DEADZONE, isActive, padPresses, readPads, shapeStick, stickAim } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';

function pad(axes: number[] = [0, 0, 0, 0], pressed: number[] = [], values: Record<number, number> = {}): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) || (values[i] ?? 0) > 0.5, value: values[i] ?? (pressed.includes(i) ? 1 : 0) })),
  };
}

test('the sticks ignore a little drift and reach full push; the right stick aims once pushed', () => {
  assert.deepEqual(shapeStick(DEADZONE * 0.9, 0), [0, 0]);
  assert.deepEqual(shapeStick(1, 0), [1, 0]);
  // Up on the stick is up the screen.
  assert.deepEqual(readPads([pad([0, -1, 0, 0])]).move, [0, 1]);
  assert.deepEqual(readPads([pad([0, 0, 0, 0], [BUTTON.right])]).move, [1, 0]);
  assert.equal(stickAim(readPads([pad([0, 0, AIM_PUSH * 0.5, 0])])), null);
  assert.ok(stickAim(readPads([pad([0, 0, 1, 0])]))![0] > 0.9);
  assert.equal(isActive(readPads([pad()])), false);
});

test('controller buttons: R2 throws (down and up), L2 catches, ○ dodges, Share is Quality', () => {
  const none = new Set<number>();
  const r2 = readPads([pad([], [], { [BUTTON.r2]: 0.8 })]).down;
  assert.deepEqual(padPresses(none, r2), ['throwDown']);
  assert.deepEqual(padPresses(r2, none), ['throwUp']);
  // A trigger only counts once squeezed a little.
  assert.deepEqual(padPresses(none, readPads([pad([], [], { [BUTTON.l2]: 0.1 })]).down), []);
  assert.deepEqual(padPresses(none, readPads([pad([], [], { [BUTTON.l2]: 0.9 })]).down), ['catch']);
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.circle])]).down), ['dodge']);
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.share])]).down), ['quality']);
  // ✕ (duck) and R3 (glance) are held, read from what's down, not presses.
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.cross, BUTTON.r3])]).down), []);
});

test('sounds: a whistle to start, a whoosh for fastballs, a smack for hits, and a cheer when a teammate comes back', () => {
  const match = new Match([{ id: 'p1', name: 'A', color: '#000' }], { teamSize: 2 });
  const before = structuredClone(match.view('p1'));
  match.events.push(
    { n: 1, kind: 'start', time: 0 }, { n: 2, kind: 'throw', time: 0, fast: true }, { n: 3, kind: 'hit', time: 0 },
    { n: 4, kind: 'back', time: 0, team: 0 }, { n: 5, kind: 'near', time: 0 },
  );
  const cues = cuesFor(before, match.view('p1'), 'p1');
  for (const c of ['longWhistle', 'whoosh', 'smack', 'cheer', 'ooh'] as const) assert.ok(cues.includes(c), c);
  // The other team's comeback isn't your cheer.
  match.events.push({ n: 6, kind: 'back', time: 0, team: 1 });
  const after = match.view('p1');
  assert.ok(!cuesFor({ ...after, events: after.events.slice(0, 5) }, after, 'p1').includes('cheer'));
});
