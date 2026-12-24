import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundFor, noHistory } from '../src/history.ts';
import { cellAt, CELLS, cellX, cellZ, Lawn, lawnMask, packCuts, unpackCuts } from '../src/lawn.ts';
import { PART_SQUARES, SET_SECONDS, STORM_SECONDS } from '../src/tuning.ts';
import { auto, course, put, racing, run, pond } from './help.ts';

const { track } = course;
const ground = groundFor(course, 0, noHistory(course));

test('a square counts once, for whoever cut it first', () => {
  const lawn = new Lawn(ground);
  const [from, to] = [track.pointAt(60, 0), track.pointAt(90, 0)];
  const first = lawn.mow(0, from.x, from.z, to.x, to.z, 2);
  assert.ok(first > 30, `only ${first}`);
  assert.equal(lawn.mow(1, from.x, from.z, to.x, to.z, 2), 0);
  assert.equal(lawn.cutBy[cellAt(from.x, from.z)], 1);
  // Going a bit wider finds fresh grass.
  const wide = [track.pointAt(60, 3), track.pointAt(90, 3)] as const;
  const fresh = lawn.mow(1, wide[0].x, wide[0].z, wide[1].x, wide[1].z, 2);
  assert.ok(fresh > 10 && fresh < first);
  assert.equal(lawn.log.length, first + fresh);
  assert.equal(new Set(lawn.log).size, lawn.log.length);
});

test('the pond, and everything off the track, is not grass', () => {
  const mask = lawnMask(ground);
  assert.equal(mask[cellAt(pond.x, pond.z)], 0);
  assert.equal(mask[cellAt(...xz(track.pointAt(50, 25)))], 0);
  assert.equal(mask[cellAt(...xz(track.pointAt(400, 0)))], 1);
  for (const cell of [0, 1234, CELLS - 1]) assert.equal(cellAt(cellX(cell), cellZ(cell)), cell);
});
const xz = (p: { x: number; z: number }): [number, number] => [p.x, p.z];

test('squares survive being packed for the trip', () => {
  const cells = [0, 1, 63, 64, 4095, 4096, 12_345, CELLS - 1];
  const packed = packCuts(cells, (cell) => cell % 3);
  const back = new Map<number, number>();
  assert.equal(unpackCuts(JSON.parse(JSON.stringify(packed)), (player, cell) => back.set(cell, player)), cells.length);
  assert.deepEqual([...back].sort((a, b) => a[0] - b[0]), cells.map((c) => [c, c % 3]));
});

test('driving cuts a stripe, and following in it cuts next to nothing', () => {
  const match = racing(['a', 'b', 'c']);
  put(match, 'a', 80, 0, 30);
  put(match, 'b', 72, 0, 30);
  put(match, 'c', 72, 8, 30);
  run(match, 1, undefined, () => ['a', 'b', 'c'].forEach((id) => match.steer(id, 0, 1, false, 1)));
  const [a, b, c] = ['a', 'b', 'c'].map((id) => match.mower(id)!.cut) as [number, number, number];
  // b still cuts the bit between where they each started.
  assert.ok(a > 45 && c > 45 && b < a * 0.6, `${a} ${b} ${c}`);
  assert.equal(match.lawn.log.length, a + b + c);
});

test('every age starts with a full lawn, and what you cut still counts', () => {
  const match = racing(['a', 'b']);
  run(match, 120, () => match.phase === 'storm', () => auto(match, { a: {} }));
  const cut = match.mower('a')!.cut;
  assert.ok(cut > 2000);
  run(match, STORM_SECONDS + SET_SECONDS + 1, () => match.phase === 'play');
  assert.equal(match.age, 1);
  assert.equal(match.lawn.log.length, 0);
  assert.equal(match.mower('a')!.cut, cut);
  match.steer('a', 0, 1, false, 1);
  run(match, 1);
  assert.ok(match.mower('a')!.cut > cut, 'there was nothing left to cut');
});

test('browsers are only sent new squares, and the whole lawn when they ask', () => {
  const match = racing(['a', 'b']);
  const mine = new Lawn(ground);
  let have = 0;
  let biggest = 0;
  const hear = (id: string) => {
    const { from, rev, cuts } = match.view(id).lawn;
    assert.equal(from, have);
    biggest = Math.max(biggest, JSON.stringify(cuts).length);
    unpackCuts(cuts, (player, cell) => { mine.cutBy[cell] = player + 1; });
    have = rev;
  };
  run(match, 5, undefined, () => {
    auto(match, { a: {}, b: {} });
    hear('a');
  });
  hear('a');
  assert.deepEqual(mine.cutBy, match.lawn.cutBy);
  assert.ok(biggest < 120, `${biggest} characters in one go`);
  // Opening the page again: b's browser has nothing, and says so.
  match.view('b');
  assert.deepEqual(match.view('b').lawn.cuts, []);
  match.missed('b', 0);
  const again = match.view('b').lawn;
  const back = new Uint8Array(CELLS);
  unpackCuts(again.cuts, (player, cell) => { back[cell] = player + 1; });
  assert.deepEqual(back, match.lawn.cutBy);
  // Nonsense is ignored.
  for (const have of [-1, 1.5, 1e9, NaN]) match.missed('b', have);
  assert.deepEqual(match.view('b').lawn.cuts, []);
});

test('every square has a number that fits in three characters', () => {
  assert.ok(CELLS <= 64 ** 3, `${CELLS} squares`);
});

test('a whole lawn cut by eight people comes in parts, none of them too big, within a second', () => {
  const match = racing(Array.from({ length: 8 }, (_, i) => `p${i}`));
  const mask = lawnMask(match.ground);
  for (let cell = 0; cell < CELLS; cell++) if (mask[cell]) match.lawn.mow(cell % 8, cellX(cell), cellZ(cell), cellX(cell), cellZ(cell), 0.1);
  assert.ok(match.lawn.log.length > PART_SQUARES * 3, `${match.lawn.log.length} squares`);
  match.missed('p0', 0);
  const back = new Uint8Array(CELLS);
  let have = 0;
  let states = 0;
  while (have < match.lawn.log.length) {
    const { from, rev, cuts } = match.view('p0').lawn;
    const size = JSON.stringify(cuts).length;
    assert.ok(size < 16_000, `${size} bytes`);
    // Each one carries straight on from the one before, as the browser needs it to.
    assert.equal(from, have);
    assert.equal(unpackCuts(cuts, (player, cell) => { back[cell] = player + 1; }), rev - from);
    have = rev;
    states++;
  }
  assert.ok(states < 20, `${states} states`);
  assert.deepEqual(back, match.lawn.cutBy);
  assert.deepEqual(match.view('p0').lawn.cuts, []);
});
