import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveFocus, turnPart } from '../src/focus.ts';
import type { Focus, Screen } from '../src/focus.ts';
import { BUTTON, PadMenu, readPads, REPEAT_AFTER_MS, REPEAT_MS } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

const screen: Screen = { parts: 3, items: 6, columns: 3, canFinish: false };
const at = (row: Focus['row'], item = 0, part = 0): Focus => ({ row, item, part });

test('arrows go round the six items and stop at the edges', () => {
  assert.equal(moveFocus(at('items', 0), 'right', screen).item, 1);
  assert.equal(moveFocus(at('items', 2), 'right', screen).item, 2);
  assert.equal(moveFocus(at('items', 3), 'left', screen).item, 3);
  assert.equal(moveFocus(at('items', 1), 'down', screen).item, 4);
  assert.equal(moveFocus(at('items', 4), 'up', screen).item, 1);
  assert.deepEqual(moveFocus(at('items', 4), 'down', { ...screen, columns: 2 }), at('items', 4));
});

test('down from above a gap in the last row goes to the last item, and then to the button', () => {
  const shoes = { ...screen, items: 11, columns: 4, canFinish: true };
  assert.equal(moveFocus(at('items', 6), 'down', shoes).item, 10);
  assert.deepEqual(moveFocus(at('items', 7), 'down', shoes), at('items', 10));
  assert.equal(moveFocus(at('items', 10), 'right', shoes).item, 10);
  assert.equal(moveFocus(at('items', 10), 'down', shoes).row, 'done');
});

test('up goes to your parts, where left and right change which one, and down goes to Done! once it’s ready', () => {
  assert.equal(moveFocus(at('items', 1), 'up', screen).row, 'parts');
  assert.equal(moveFocus(at('items', 1), 'up', { ...screen, parts: 1 }).row, 'items');
  assert.equal(moveFocus(at('parts'), 'right', screen).part, 1);
  assert.equal(moveFocus(at('parts', 0, 2), 'right', screen).part, 2);
  assert.deepEqual(moveFocus(at('parts', 4, 1), 'down', screen), at('items', 1, 1));
  assert.equal(moveFocus(at('items', 5), 'down', screen).row, 'items');
  const ready = { ...screen, canFinish: true };
  assert.equal(moveFocus(at('items', 5), 'down', ready).row, 'done');
  assert.deepEqual(moveFocus(at('done', 5), 'up', ready), at('items', 5));
});

test('L1 and R1 go round your parts', () => {
  assert.equal(turnPart(at('items', 0, 2), 1, 3).part, 0);
  assert.equal(turnPart(at('items', 0, 0), -1, 3).part, 2);
  assert.equal(turnPart(at('done', 0, 0), 1, 3).row, 'items');
});

const pad = (held: number[] = [], axes = [0, 0]): PadLike => ({
  axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })),
});

test('the d-pad and a firm push of the stick give a direction', () => {
  assert.equal(readPads([pad()]).direction, null);
  assert.equal(readPads([pad([], [0.4, 0.3])]).direction, null);
  assert.equal(readPads([pad([], [0.8, 0.3])]).direction, 'right');
  assert.equal(readPads([pad([], [0.1, -0.9])]).direction, 'up');
  assert.equal(readPads([null, pad([BUTTON.down], [1, 0])]).direction, 'down');
});

test('a direction steps once, then repeats while it’s held', () => {
  const menu = new PadMenu();
  const right = readPads([pad([BUTTON.right])]);
  menu.read(readPads([pad()]), 0);
  assert.equal(menu.read(right, 10).step, 'right');
  assert.equal(menu.read(right, 100).step, null);
  assert.equal(menu.read(right, 10 + REPEAT_AFTER_MS).step, 'right');
  assert.equal(menu.read(right, 20 + REPEAT_AFTER_MS).step, null);
  assert.equal(menu.read(right, 10 + REPEAT_AFTER_MS + REPEAT_MS).step, 'right');
});

test('✕ presses once, L1 and R1 turn, and a button held since before the game started doesn’t count', () => {
  const menu = new PadMenu();
  const cross = readPads([pad([BUTTON.cross])]);
  assert.equal(menu.read(cross, 0).press, false);
  assert.equal(menu.read(cross, 16).press, false);
  menu.read(readPads([pad()]), 32);
  assert.equal(menu.read(cross, 48).press, true);
  assert.equal(menu.read(cross, 64).press, false);
  assert.equal(menu.read(readPads([pad([BUTTON.r1])]), 80).turn, 1);
  assert.equal(menu.read(readPads([pad([BUTTON.l1])]), 96).turn, -1);
});
