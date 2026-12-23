import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planBites } from '../src/burrito.ts';
import type { Side } from '../src/shared.ts';
import { HALF_HEIGHT, HALF_LENGTH, RADIUS } from '../src/tuning.ts';
import { aim, LIPS, middle, MOUTH_ROOM } from '../src/view.ts';

const SCREENS = [[366, 690, { top: 40, right: 2, bottom: 142, left: 2 }], [734, 280, { top: 28, right: 102, bottom: 34, left: 12 }], [1216, 640, { top: 40, right: 112, bottom: 34, left: 12 }]] as const;

test('all of the burrito and the mouth is on screen for every bite, level or tipped, on phones and computers', () => {
  for (const [width, height, insets] of SCREENS) {
    for (const first of [-1, 1] as const) {
      let [left, right] = [-HALF_LENGTH, HALF_LENGTH];
      planBites(first).bites.forEach((bite, bites) => {
        const camera = aim({ left, right, mouth: bite.side, bites }, width, height, insets);
        const [mx, my] = middle(width, height, insets);
        for (const tilt of [0, bite.tilt / 2, bite.tilt]) {
          const mouth = bite.side === -1 ? left - MOUTH_ROOM : right + MOUTH_ROOM;
          const lips = bite.side === -1 ? left - LIPS[0] : right + LIPS[0];
          for (const [x, y] of [[left, -HALF_HEIGHT], [left, HALF_HEIGHT], [right, -HALF_HEIGHT], [right, HALF_HEIGHT], [mouth, 0], [lips, -LIPS[1]], [lips, LIPS[1]]] as const) {
            const dx = x - camera.pivot;
            const sx = mx + (dx * Math.cos(tilt) - y * Math.sin(tilt) - camera.x) * camera.scale;
            const sy = my + (dx * Math.sin(tilt) + y * Math.cos(tilt) - camera.y) * camera.scale;
            assert.ok(sx >= insets.left - 1 && sx <= width - insets.right + 1 && sy >= insets.top - 1 && sy <= height - insets.bottom + 1, `${width} x ${height}, bite ${bites + 1}: ${sx}, ${sy}`);
          }
        }
        if (bite.side === -1) left = bite.to;
        else right = bite.from;
      });
    }
  }
});

test('people are big enough to see on a phone, and get bigger as the burrito gets smaller', () => {
  const [width, height, insets] = SCREENS[0];
  const across = (left: number, right: number, mouth: Side, bites: number) => aim({ left, right, mouth, bites }, width, height, insets).scale * RADIUS * 2;
  assert.ok(across(-26, 26, -1, 0) > 21, `${across(-26, 26, -1, 0)} pixels`);
  assert.ok(across(0, 10, 1, 8) > across(-26, 26, -1, 0) * 1.4);
});
