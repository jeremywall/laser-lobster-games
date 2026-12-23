import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundOf, planBites } from '../src/burrito.ts';
import { MEALS } from '../src/shared.ts';
import type { Meal, Side } from '../src/shared.ts';
import { FLOOR_ROOM, RADIUS, SHAPES } from '../src/tuning.ts';
import { aim, LIPS, middle, MOUTH_ROOM } from '../src/view.ts';
import type { Camera } from '../src/view.ts';

const SCREENS = [[366, 690, { top: 40, right: 2, bottom: 142, left: 2 }], [734, 280, { top: 28, right: 102, bottom: 34, left: 12 }], [1216, 640, { top: 40, right: 112, bottom: 34, left: 12 }]] as const;

test('all of every food and the mouth is on screen for every bite, level or tipped, on phones and computers', () => {
  for (const [width, height, insets] of SCREENS) {
    for (const meal of MEALS) {
      const { half, high, rocks } = SHAPES[meal];
      for (const first of [-1, 1] as const) {
        let [left, right] = [-half, half];
        planBites(first, undefined, meal).bites.forEach((bite, bites) => {
          const [mx, my] = middle(width, height, insets);
          const check = (camera: Camera, tilt: number, spots: (readonly [number, number])[]) => {
            for (const [x, y] of spots) {
              const dx = x - camera.pivot;
              const sx = mx + (dx * Math.cos(tilt) - y * Math.sin(tilt) - camera.x) * camera.scale;
              const sy = my + (dx * Math.sin(tilt) + y * Math.cos(tilt) - camera.y) * camera.scale;
              assert.ok(sx >= insets.left - 1 && sx <= width - insets.right + 1 && sy >= insets.top - 1 && sy <= height - insets.bottom + 1, `${width} x ${height}, ${meal} bite ${bites + 1}: ${sx}, ${sy}`);
            }
          };
          const corners = [[left, -high], [left, high], [right, -high], [right, high]] as const;
          const camera = aim({ left, right, mouth: bite.side, bites, meal }, width, height, insets);
          const mouth = bite.side === -1 ? left - MOUTH_ROOM : right + MOUTH_ROOM;
          const lips = bite.side === -1 ? left - LIPS[0] : right + LIPS[0];
          for (const tilt of [-bite.tilt * rocks, 0, bite.tilt / 2, bite.tilt]) check(camera, tilt, [...corners, [mouth, 0], [lips, -LIPS[1]], [lips, LIPS[1]]]);
          // And everywhere people can be when it's on the floor.
          const dropped = aim({ left, right, mouth: bite.side, bites, meal, drop: { stage: 'floor', left: 3 } }, width, height, insets);
          check(dropped, 0, [...corners, [left - FLOOR_ROOM, groundOf(meal)], [right + FLOOR_ROOM, groundOf(meal)]]);
          if (bite.side === -1) left = bite.to;
          else right = bite.from;
        });
      }
    }
  }
});

test('people are big enough to see on a phone, and get bigger as the burrito gets smaller', () => {
  const [width, height, insets] = SCREENS[0];
  const across = (left: number, right: number, mouth: Side, bites: number, meal: Meal = 'burrito') => aim({ left, right, mouth, bites, meal }, width, height, insets).scale * RADIUS * 2;
  assert.ok(across(-26, 26, -1, 0) > 21, `${across(-26, 26, -1, 0)} pixels`);
  // A sub's the longest.
  assert.ok(across(-29, 29, -1, 0, 'sub') > 21, `${across(-29, 29, -1, 0, 'sub')} pixels`);
  assert.ok(across(0, 10, 1, 8) > across(-26, 26, -1, 0) * 1.4);
});
