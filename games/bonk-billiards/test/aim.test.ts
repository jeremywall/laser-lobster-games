import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASSIST_GRAZE, ASSIST_MISS, assistAim, Meter } from '../src/aim.ts';
import { BALL_RADIUS } from '../src/physics.ts';
import { chargeSeconds, dirOf, meterAt, METER_SECONDS } from '../src/shared.ts';

test('the quicker meter: a swing up and back takes 1 s, so full power takes half a second', () => {
  assert.equal(METER_SECONDS, 1);
  assert.equal(meterAt(0.5), 1);
  assert.ok(Math.abs(meterAt(0.25) - 0.5) < 1e-9);
  assert.ok(meterAt(0.99) < 0.05);
  assert.ok(Math.abs(meterAt(1.25) - 0.5) < 1e-9, 'and round again');
  assert.equal(chargeSeconds(1), 0.5);
  assert.equal(chargeSeconds(0.4), 0.2);
  for (const p of [0.1, 0.35, 0.8, 1]) assert.ok(Math.abs(meterAt(chargeSeconds(p)) - p) < 1e-9, 'charging that long reaches that power');
});

test('the meter can be held during the cooldown, and keeps swinging when the ball becomes ready', () => {
  const meter = new Meter();
  // Pressed at 10 s, during the cooldown.
  meter.press(10);
  assert.equal(meter.held, true);
  assert.ok(Math.abs(meter.power(10.2)! - 0.4) < 1e-9);
  // A second press (another button) doesn't restart it.
  meter.press(10.3);
  // Ready at 10.4 s; still held: it carries on from where it was, not from empty.
  assert.ok(Math.abs(meter.power(10.45)! - 0.9) < 1e-9);
  const power = meter.release(10.45, true);
  assert.ok(Math.abs(power! - 0.9) < 1e-9, 'let go once ready, it shoots with what it shows');
  assert.equal(meter.held, false);
  assert.equal(meter.power(11), null);
});

test('letting go of the meter before the ball is ready does not shoot', () => {
  const meter = new Meter();
  meter.press(3);
  assert.equal(meter.release(3.3, false), null);
  assert.equal(meter.held, false);
  meter.press(4);
  meter.cancel();
  assert.equal(meter.power(4.2), null);
});

/** How far a ball's middle is from the line along `yaw` from `from`, on which side. */
function offset(from: { x: number; z: number }, yaw: number, b: { x: number; z: number }) {
  const [dx, dz] = dirOf(yaw);
  return dx * (b.z - from.z) - dz * (b.x - from.x);
}

test('aim assist nudges a near miss into a hit, and a graze into a fuller one', () => {
  const from = { x: 0, z: 0 };
  const touch = BALL_RADIUS * 2;
  for (const side of [1, -1]) {
    // Missing by a little: helped into a (thin) hit.
    const target = { x: 5, z: side * (touch + 0.08) };
    const yaw = assistAim(from, 0, [target]);
    const off = Math.abs(offset(from, yaw, target));
    assert.ok(off < touch, `now it hits: ${off}`);
    assert.ok(Math.sign(offset(from, yaw, target)) === side, 'never past the middle');
    // A graze: fuller, but not past the middle.
    const graze = { x: 5, z: side * (touch - 0.1) };
    const g = Math.abs(offset(from, assistAim(from, 0, [graze]), graze));
    assert.ok(g < touch - 0.1 - 0.05 && g > 0, `fuller: ${g}`);
  }
});

test('aim assist leaves full hits, clear misses and balls behind alone', () => {
  const from = { x: 0, z: 0 };
  const touch = BALL_RADIUS * 2;
  assert.equal(assistAim(from, 0, [{ x: 5, z: 0.2 }]), 0, 'a full hit');
  assert.equal(assistAim(from, 0, [{ x: 5, z: touch - ASSIST_GRAZE - 0.01 }]), 0, 'a fairly full hit');
  assert.equal(assistAim(from, 0, [{ x: 5, z: touch + ASSIST_MISS + 0.01 }]), 0, 'a clear miss');
  assert.equal(assistAim(from, 0, [{ x: -5, z: touch }]), 0, 'behind');
  assert.equal(assistAim(from, 0, []), 0);
});

test('aim assist changes smoothly as you turn: no jumps', () => {
  const from = { x: 0, z: 0 };
  const target = { x: 5, z: 0 };
  let last = assistAim(from, -0.4, [target]);
  for (let yaw = -0.4; yaw <= 0.4; yaw += 0.0005) {
    const now = assistAim(from, yaw, [target]);
    assert.ok(now >= last - 1e-9, 'it only ever turns the way you do');
    assert.ok(now - last < 0.0005 * 2.5, 'and never jumps');
    last = now;
  }
});
