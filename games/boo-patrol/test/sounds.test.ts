import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import { nearness } from '../src/hotel.ts';
import { Match } from '../src/match.ts';
import { paceOf, partsAt } from '../src/music.ts';
import type { State } from '../src/shared.ts';
import { ROUNDS } from '../src/tuning.ts';
import { linesFor } from '../src/voices.ts';
import type { Line } from '../src/voices.ts';
import type { Cue } from '../src/cues.ts';
import { PEOPLE, Kid, seeded } from './helpers.ts';

test('the sneaking music gets busier and faster as the fright meter rises', () => {
  const calm = partsAt(0);
  assert.deepEqual(calm, { tune: 0, tick: 0, busy: 0, drum: 0 });
  assert.deepEqual(partsAt(1), { tune: 1, tick: 1, busy: 1, drum: 1 });
  let parts = 0;
  let pace = 0;
  for (let scare = 0; scare <= 1; scare += 0.05) {
    const now = Object.values(partsAt(scare)).reduce((a, b) => a + b, 0);
    assert.ok(now >= parts && paceOf('sneak', scare) > pace);
    [parts, pace] = [now, paceOf('sneak', scare)];
  }
  assert.ok(paceOf('boss', 1) > paceOf('boss', 0));
});

test('beams crackle as they get close to crossing, but not side by side', () => {
  const [a, a2] = [{ x: 0, z: 0 }, { x: 0, z: 8 }];
  assert.equal(nearness(a, a2, { x: 1.2, z: 0 }, { x: 1.2, z: 8 }), 0, 'side by side');
  assert.ok(nearness(a, a2, { x: 3, z: 0 }, { x: 0.3, z: 5 }) > 0.5, 'nearly touching');
  assert.equal(nearness(a, a2, { x: 0, z: -5 }, { x: 0, z: -9 }), 0, 'behind');
});

test('the third floor and the boss have all their sounds and voices', () => {
  const m = new Match(['a', 'b'], 'normal', seeded(5));
  Object.assign(m, { round: ROUNDS, phase: 'lost', phaseEnds: m.now });
  const kids = m.players.map((p, i) => new Kid(p.id, i, PEOPLE));
  const heard = new Set<Cue>();
  const said = new Set<Line>();
  let before: State | null = null;
  while (!m.finished && m.now < 900) {
    for (const kid of kids) kid.think(m);
    m.tick();
    const state = m.view('a');
    if (before) {
      for (const cue of cuesFor(before, state, 'a')) heard.add(cue);
      for (const { kind, line } of linesFor(before, state)) if (kind === 'boss') said.add(line);
    }
    before = state;
  }
  assert.equal(m.won, true);
  for (const cue of ['rumble', 'spit', 'splat', 'stomp', 'thud', 'bonk', 'daze', 'gulped', 'bank', 'win'] as const) assert.ok(heard.has(cue), cue);
  for (const line of ['yawn', 'gulp', 'roar', 'snore', 'caught'] as const) assert.ok(said.has(line), line);
});
