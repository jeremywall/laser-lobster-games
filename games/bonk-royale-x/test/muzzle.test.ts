import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimedPitch, HAND_FOV, lensScale, SCOPE_MUZZLE, viewPoint } from '../src/camera.ts';
import { aimDirection } from '../src/shared.ts';

const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

test('a point straight ahead of the view is along the way you are looking', () => {
  const eye = { x: 1, y: 2, z: 3 };
  for (const [yaw, pitch] of [[0, 0], [1.2, 0.3], [-2, -0.5]] as const) {
    const [x, y, z] = viewPoint(eye, yaw, pitch, 0, 0, 5);
    const [dx, dy, dz] = aimDirection(yaw, pitch);
    assert.ok(near(x, eye.x + dx * 5) && near(y, eye.y + dy * 5) && near(z, eye.z + dz * 5));
  }
});

test('up and right in the view are up and right of where you look', () => {
  // Facing +z, your right is the world's -x.
  const [x, y, z] = viewPoint({ x: 0, y: 0, z: 0 }, 0, 0, 1, 2, 3);
  assert.ok(near(x, -1) && near(y, 2) && near(z, 3), `${x}, ${y}, ${z}`);
  // Looking up, "up" in the view tips back over you.
  const [, , z2] = viewPoint({ x: 0, y: 0, z: 0 }, 0, Math.PI / 2, 0, 1, 0);
  assert.ok(near(z2, -1));
});

test('the scope shows the tracer starting just below the middle, straight ahead', () => {
  assert.equal(SCOPE_MUZZLE.right, 0);
  assert.ok(SCOPE_MUZZLE.up < 0 && SCOPE_MUZZLE.up > -0.1);
  assert.ok(SCOPE_MUZZLE.ahead > 0);
});

test('a zoomed view moves the gun by less, to stay in the same spot on screen', () => {
  assert.ok(near(lensScale(HAND_FOV), 1));
  assert.ok(lensScale(20) < 0.4);
});

test('a shot goes where the crosshair was, not up by its own kick', () => {
  // Aiming level, then the first shot kicks the view up by 0.05: the shot is still level.
  assert.equal(aimedPitch(0.05, 0.05), 0);
  // A burst: the view is up by what's built up, and the aim is the same under it.
  assert.ok(near(aimedPitch(0.1 + 0.04, 0.04), 0.1));
  // Nothing kicked: it's just the view.
  assert.equal(aimedPitch(0.3, 0), 0.3);
});
