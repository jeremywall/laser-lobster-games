import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASSIST_GRAZE, ASSIST_MISS, assistAim, Meter } from '../src/aim.ts';
import { BALL_RADIUS } from '../src/physics.ts';
import { dirOf, holdFor, METER_FILL, meterAt } from '../src/shared.ts';

test('the meter fills steadily over METER_FILL, then stays full: holding longer never makes it weaker', () => {
  assert.equal(METER_FILL, 1.2);
  assert.equal(meterAt(0), 0);
  assert.ok(Math.abs(meterAt(0.6) - 0.5) < 1e-9);
  assert.equal(meterAt(METER_FILL), 1);
  assert.equal(meterAt(5), 1, 'stays full');
  let last = 0;
  for (let t = 0; t <= 4; t += 0.01) {
    const now = meterAt(t);
    assert.ok(now >= last - 1e-12, `never goes down: ${t}`);
    if (t < METER_FILL - 0.02) assert.ok(Math.abs(now - last - 0.01 / METER_FILL) < 1e-9 || t === 0, 'at a steady speed');
    last = now;
  }
});

test('holdFor matches the meter', () => {
  assert.equal(holdFor(1), METER_FILL);
  assert.ok(Math.abs(holdFor(0.4) - 0.48) < 1e-9);
  assert.equal(holdFor(2), METER_FILL);
  for (const p of [0, 0.1, 0.35, 0.8, 1]) assert.ok(Math.abs(meterAt(holdFor(p)) - p) < 1e-9, 'holding that long reaches that power');
});

test('the meter can be held during the cooldown, and keeps filling when the ball becomes ready', () => {
  const meter = new Meter();
  meter.press(10);
  assert.equal(meter.held, true);
  assert.ok(Math.abs(meter.power(10.24)! - 0.2) < 1e-9);
  // A second press (another button) doesn't restart it.
  meter.press(10.3);
  assert.ok(Math.abs(meter.power(10.6)! - 0.5) < 1e-9);
  const power = meter.release(10.6, true);
  assert.ok(Math.abs(power! - 0.5) < 1e-9, 'let go once ready, it shoots with what it shows');
  assert.equal(meter.held, false);
  assert.equal(meter.power(11), null);
});

test('the shot uses the power drawn on the last frame, within 0.05 of what was seen at 30 fps', () => {
  const frame = 1 / 30;
  for (const letGo of [0.13, 0.4, 0.71, 1.05]) {
    const meter = new Meter();
    meter.press(0);
    let seen = 0;
    // Frames drawn until the player lets go, somewhere between two of them.
    for (let t = 0; t <= letGo; t += frame) seen = meter.draw(t)!;
    // A controller's release is only noticed at the next frame's poll, before it's drawn.
    const noticed = Math.ceil(letGo / frame) * frame + 0.001;
    const power = meter.release(noticed, true)!;
    assert.equal(power, seen, 'exactly what was drawn');
    assert.ok(Math.abs(power - meterAt(letGo)) <= 0.05, `${letGo}: ${power} vs ${meterAt(letGo)}`);
  }
  // Pressed and let go before a frame was drawn: read at the release.
  const quick = new Meter();
  quick.press(2);
  assert.ok(Math.abs(quick.release(2.06, true)! - 0.05) < 1e-9);
});

test('letting go before the ball is ready keeps the shot, and it goes once, when the ball is ready', () => {
  const meter = new Meter();
  meter.press(3);
  meter.draw(3.6);
  assert.equal(meter.release(3.62, false), null, 'not shot yet');
  assert.equal(meter.held, false);
  assert.ok(Math.abs(meter.waiting! - 0.5) < 1e-9, 'waiting, with what was shown');
  assert.equal(meter.draw(3.8), meter.waiting, 'and still shown');
  assert.equal(meter.fire(false), null, 'not while the ball is not ready');
  assert.ok(Math.abs(meter.fire(true)! - 0.5) < 1e-9, 'goes when ready');
  assert.equal(meter.fire(true), null, 'only once');
  assert.equal(meter.waiting, null);
});

test('a waiting shot can be cancelled, or replaced by pressing again', () => {
  const meter = new Meter();
  meter.press(3);
  meter.release(3.3, false);
  assert.notEqual(meter.waiting, null);
  meter.cancel();
  assert.equal(meter.waiting, null);
  assert.equal(meter.fire(true), null);
  // Pressing again starts a new charge instead.
  meter.press(4);
  meter.release(4.6, false);
  meter.press(5);
  assert.equal(meter.waiting, null);
  assert.equal(meter.fire(true), null, 'nothing fires while charging again');
  assert.ok(Math.abs(meter.release(5.12, true)! - 0.1) < 1e-9);
  // Cancelling a charge drops it too.
  meter.press(6);
  meter.cancel();
  assert.equal(meter.power(6.2), null);
  assert.equal(meter.release(6.3, true), null);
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
