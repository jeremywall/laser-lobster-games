import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newJunk } from '../src/junk.ts';
import { Match } from '../src/match.ts';
import { groundAt, HALF_X, HALF_Z, outside, STARTS } from '../src/purse.ts';
import { JUNK_COUNT, JUNK_MOST } from '../src/tuning.ts';
import { place, reach, run, seeded, started, until, untilPhase } from './help.ts';

/** 'a' faces +x in the middle, with one tissue this far in front. */
function ready(gap: number) {
  const match = started(['a', 'b', 'c'], ['a']);
  const a = match.find('a')!;
  place(a, 0, 1);
  a.yaw = Math.PI / 2;
  place(match.find('b')!, 5, -2);
  match.junk = [newJunk(99, 'tissue', { x: gap, z: 1 }, 0)];
  return { match, a, junk: match.junk[0]! };
}

test('each round starts with junk scattered about, clear of where people start', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const { junk } = new Match(['a', 'b'], { random: seeded(seed) });
    assert.equal(junk.length, JUNK_COUNT);
    assert.equal(new Set(junk.map((j) => j.kind)).size, 3);
    for (const j of junk) {
      assert.equal(outside(j.x, j.z, 0.4), null);
      for (const s of STARTS) assert.ok(Math.hypot(s.x - j.x, s.z - j.z) > 0.5);
    }
  }
});

test('walking into junk pushes it along, and a shove sends it flying', () => {
  const pushed = ready(1.5);
  pushed.match.steer('a', 1, 0, 1);
  run(pushed.match, 0.7);
  assert.ok(pushed.junk.x > 2.5, `only pushed to ${pushed.junk.x}`);
  assert.equal(pushed.junk.on, null);

  const { match, junk } = ready(1.2);
  match.shove('a');
  run(match, 0.2);
  assert.ok(junk.y > groundAt(junk.x, junk.z) + 0.3);
  run(match, 1.5);
  assert.ok(junk.x > 3);
  assert.equal(junk.y, groundAt(junk.x, junk.z));
});

test('coming down from a hop onto junk puts you under it, and it goes where you go until you hop or shove', () => {
  for (const off of ['hop', 'shove'] as const) {
    const { match, a, junk } = ready(0.3);
    match.hop('a');
    run(match, 1);
    assert.equal(junk.on, 'a');
    match.steer('a', 1, 0, 1);
    run(match, 0.5);
    assert.ok(a.x > 1.5);
    assert.deepEqual([junk.x, junk.z], [a.x, a.z]);
    assert.equal(match.view().junk[0]!.on, 'a');
    match[off]('a');
    match.tick();
    assert.equal(junk.on, null);
  }
});

test('being shoved knocks the junk off, and shoved junk can land on someone', () => {
  const { match, a, junk } = ready(0.3);
  junk.on = 'a';
  const b = match.find('b')!;
  place(b, 1.2, 1);
  b.yaw = -Math.PI / 2;
  match.shove('b');
  match.tick();
  assert.equal(junk.on, null);
  assert.equal(a.shoved, 1, 'only the pack’s own tissue takes a shove for you');

  const other = ready(1.2);
  const under = other.match.find('b')!;
  other.match.shove('a');
  other.match.tick();
  until(other.match, () => {
    // Wherever it's coming down.
    place(under, other.junk.x + 0.2, 1);
    return other.junk.on !== null || other.junk.vy === 0;
  });
  assert.equal(other.junk.on, 'b');
});

test('junk on top of you doesn’t stop the hand', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  match.junk = [newJunk(99, 'receipt', { x: 0, z: 0 }, 0)];
  match.junk[0]!.on = 'b';
  reach(match, ['b']);
  assert.equal(match.hand!.caught, 'b');
  assert.equal(match.junk[0]!.on, null, 'and it’s left behind');
});

test('someone leaving drops what was on them, and there’s never too much junk', () => {
  const { match, junk } = ready(0);
  junk.on = 'a';
  match.leave('a');
  assert.equal(junk.on, null);

  const many = started(['a', 'b', 'c'], ['a']);
  const b = many.find('b')!;
  b.kind = 'tissues';
  for (let i = 0; i < 12; i++) {
    b.trickReadyAt = 0;
    many.trick('b');
    many.tick();
    many.hop('b');
    run(many, 0.9);
    many.hand = null;
    many.startedAt = many.now;
  }
  assert.equal(b.tricks, 12);
  assert.ok(many.junk.length <= JUNK_MOST);
  assert.equal(new Set(many.junk.map((j) => j.n)).size, many.junk.length);
});

test('junk stays in the purse however it’s knocked about', () => {
  const random = seeded(8);
  const match = new Match(['a', 'b', 'c', 'd', 'e', 'f'], { random });
  untilPhase(match, 'play');
  while (match.phase === 'play') {
    for (const p of match.players) {
      if (random() < 0.1) match.steer(p.id, random() * 2 - 1, random() * 2 - 1, 1);
      if (random() < 0.1) match.hop(p.id);
      if (random() < 0.1) match.shove(p.id);
      if (random() < 0.1) match.trick(p.id);
    }
    match.tick();
    for (const j of match.junk) {
      assert.ok(Math.abs(j.x) <= HALF_X && Math.abs(j.z) <= HALF_Z && j.y >= groundAt(j.x, j.z) - 1e-6 && j.y < 8, `${j.x}, ${j.y}, ${j.z}`);
    }
  }
});
