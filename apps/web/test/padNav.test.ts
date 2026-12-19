import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickNext, shelfStep } from '../src/padNav.ts';
import type { Rect } from '../src/padNav.ts';

const box = (left: number, top: number, width = 100, height = 50): Rect =>
  ({ left, top, right: left + width, bottom: top + height });

// A 3 x 2 grid of buttons, 20 px apart:
//   0 1 2
//   3 4 5
const grid = [box(0, 0), box(120, 0), box(240, 0), box(0, 70), box(120, 70), box(240, 70)];

test('moves to the neighbour each way in a grid', () => {
  const middle = grid[4]!;
  const others = grid.filter((r) => r !== middle);
  const at = (dir: Parameters<typeof pickNext>[1]) => others[pickNext(middle, dir, others)];
  assert.equal(at('up'), grid[1]);
  assert.equal(at('left'), grid[3]);
  assert.equal(at('right'), grid[5]);
  assert.equal(pickNext(middle, 'down', others), -1);
});

test('nothing that way gives -1', () => {
  assert.equal(pickNext(grid[0]!, 'left', grid.slice(1)), -1);
  assert.equal(pickNext(grid[0]!, 'up', grid.slice(1)), -1);
  assert.equal(pickNext(box(0, 0), 'right', []), -1);
});

test('it goes by place on screen, not list order', () => {
  // Listed far first, near second: the near one still wins.
  const far = box(500, 0);
  const near = box(200, 0);
  assert.equal(pickNext(box(0, 0), 'right', [far, near]), 1);
});

test('lined-up things beat nearer things off to the side', () => {
  const from = box(0, 0);
  const offToTheSide = box(0, 70, 100, 50); // Straight below: lined up.
  const nearButAside = box(300, 60, 100, 50);
  assert.equal(pickNext(from, 'down', [nearButAside, offToTheSide]), 1);
});

test('ties go to the first in page order', () => {
  // Two the same distance below, one each side of the middle.
  const from = box(100, 0);
  const left = box(40, 100);
  const right = box(160, 100);
  assert.equal(pickNext(from, 'down', [left, right]), 0);
  assert.equal(pickNext(from, 'down', [right, left]), 0);
});

test('going down from a wide box picks the best-lined-up of the row below', () => {
  const nickname = box(0, 0, 400, 50);
  const swatches = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => box(i * 52, 80, 44, 44));
  assert.equal(pickNext(nickname, 'down', swatches), 3); // Nearest the middle: its center is 178, against 200.
  assert.equal(pickNext(swatches[6]!, 'up', [nickname]), 0);
});

test('shelves that scroll sideways: off-screen tiles are still next in their row', () => {
  // A shelf scrolled so its first tile is off to the left, and its fourth off to the right of an
  // 800 px window. Below it, a shelf that isn't scrolled.
  const top = [box(-260, 0, 240, 160), box(0, 0, 240, 160), box(260, 0, 240, 160), box(520, 0, 240, 160), box(780, 0, 240, 160)];
  const below = [box(0, 200, 240, 160), box(260, 200, 240, 160), box(520, 200, 240, 160)];
  const all = [...top, ...below];
  const from = top[3]!;
  const others = all.filter((r) => r !== from);
  // Right goes on along the shelf, onto the tile off-screen (which then scrolls into view).
  assert.equal(others[pickNext(from, 'right', others)], top[4]);
  // Down goes to the tile below, not the scrolled-away one of the shelf.
  assert.equal(others[pickNext(from, 'down', others)], below[2]);
  // From the second shelf's first tile, up goes to the tile above it, not the one scrolled off the left.
  const fromBelow = below[0]!;
  const rest = all.filter((r) => r !== fromBelow);
  assert.equal(rest[pickNext(fromBelow, 'up', rest)], top[1]);
  // And left along the shelf reaches the tile scrolled off the left.
  const fromTop = top[1]!;
  const rest2 = all.filter((r) => r !== fromTop);
  assert.equal(rest2[pickNext(fromTop, 'left', rest2)], top[0]);
});

test('something only partly past still counts when nothing is wholly past', () => {
  // A small button sitting inside a line of text, overlapping the box above it.
  const from = box(0, 0, 300, 60);
  const overlapping = box(200, 40, 80, 40);
  assert.equal(pickNext(from, 'down', [overlapping]), 0);
  assert.equal(pickNext(from, 'up', [overlapping]), -1);
});

test('L1 and R1 step through shelves, and stop at the ends', () => {
  assert.equal(shelfStep(0, 3, 1), 1);
  assert.equal(shelfStep(1, 3, -1), 0);
  assert.equal(shelfStep(2, 3, 1), -1);
  assert.equal(shelfStep(0, 3, -1), -1);
  assert.equal(shelfStep(-1, 3, 1), 0, 'from outside the shelves, R1 goes to the first');
  assert.equal(shelfStep(-1, 3, -1), 2, 'and L1 to the last');
  assert.equal(shelfStep(-1, 0, 1), -1);
});
