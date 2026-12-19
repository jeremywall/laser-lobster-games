import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controlsFor, startingTab } from '../src/controlsTab.ts';

test('starts on the controller tab when a controller has been used', () => {
  assert.equal(startingTab({ hasPad: true, coarse: false }), 'pad');
  assert.equal(startingTab({ hasPad: true, coarse: true }), 'pad');
});

test('starts on the touch tab on a touch-first device', () => {
  assert.equal(startingTab({ hasPad: false, coarse: true }), 'touch');
});

test('starts on the keyboard tab otherwise', () => {
  assert.equal(startingTab({ hasPad: false, coarse: false }), 'keys');
});

test('lists only the actions an input can do', () => {
  const controls = [
    { action: 'Move', keys: 'WASD', pad: 'Left stick', touch: 'Drag' },
    { action: 'Swap shoulders', keys: 'X' },
  ];
  assert.deepEqual(controlsFor(controls, 'keys'), [['Move', 'WASD'], ['Swap shoulders', 'X']]);
  assert.deepEqual(controlsFor(controls, 'pad'), [['Move', 'Left stick']]);
  assert.deepEqual(controlsFor([{ action: 'Jump', keys: 'Space' }], 'touch'), []);
});
