import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../src/items.ts';
import type { ItemKind } from '../src/items.ts';
import { groundAt } from '../src/purse.ts';
import { Self } from '../src/self.ts';
import type { PlayerView } from '../src/shared.ts';
import { choose, place, started } from './help.ts';

/**
 * Plays your own browser against the server, `delay` ms apart each way, drawing 60 times a second. Returns the
 * furthest any one answer moved you, in meters.
 */
function play(kind: ItemKind, delay: number, seconds: number, steer: (t: number) => { move: [number, number]; hop?: boolean; trick?: boolean; shoved?: boolean }): { jump: number; apart: number } {
  const match = started(['a', 'b'], ['a']);
  const me = match.find('a')!;
  choose(match, ['a'], kind);
  place(me, -4, 1);
  place(match.find('b')!, 5, -2);
  const view = () => match.view().players.find((p) => p.id === 'a')!;
  const self = new Self(view());
  let up: { at: number; run: () => void }[] = [];
  let down: { at: number; view: PlayerView }[] = [];
  let [jump, sentAt, nextTick] = [0, -Infinity, 50];
  let [hopped, tricked] = [false, false];
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    const { move, hop, trick, shoved } = steer(now / 1000);
    for (const m of up.filter((u) => u.at <= now)) m.run();
    up = up.filter((u) => u.at > now);
    for (; nextTick <= now; nextTick += 50) {
      if (shoved) Object.assign(me, { vx: 8, vz: 0, vy: 3, dizzyUntil: match.now + 0.4, shoved: 1 });
      match.tick();
      down.push({ at: now + delay, view: view() });
    }
    for (const d of down.filter((u) => u.at <= now)) {
      const { x, y, z } = self.body;
      assert.ok(self.correct(d.view, now - delay * 2 - 25), 'a big miss');
      jump = Math.max(jump, Math.hypot(self.body.x - x, self.body.y - y, self.body.z - z));
      down = down.filter((u) => u !== d);
    }
    if (now - sentAt >= 50) {
      sentAt = now;
      up.push({ at: now + delay, run: () => match.steer('a', ...move, 1) });
    }
    if (hop && !hopped && self.canHop) {
      self.hop(kind);
      up.push({ at: now + delay, run: () => match.hop('a') });
    }
    hopped = hop === true;
    if (trick && !tricked) {
      self.trick(kind, move, now);
      up.push({ at: now + delay, run: () => match.trick('a') });
      tricked = true;
    }
    self.step(move, 1 / 60, now, view(), []);
    assert.ok(self.body.y >= groundAt(self.body.x, self.body.z) - 1e-6);
  }
  assert.equal(match.phase, 'play');
  return { jump, apart: Math.hypot(self.body.x - me.x, self.body.z - me.z) };
}

test('your own item moves the same in the browser as on the server, so answers hardly move it', () => {
  for (const kind of KINDS) {
    const { jump, apart } = play(kind, 60, 5, (t) => ({ move: t < 1 ? [1, 0] : t < 2 ? [0, -1] : t < 3 ? [-0.7, 0.7] : [0, 0], hop: Math.abs(t - 0.5) < 0.1 || Math.abs(t - 2.5) < 0.1 }));
    assert.ok(jump < 0.3, `${kind} jumped ${jump.toFixed(2)} m`);
    assert.ok(apart < 0.35, `${kind} ended ${apart.toFixed(2)} m apart`);
  }
});

test('tricks that move you start at once in the browser, and end up where the server says', () => {
  for (const kind of ['coin', 'button', 'lipstick', 'coupon', 'hairpin', 'dentures', 'phone'] as const) {
    const { jump, apart } = play(kind, 60, 4.5, (t) => ({ move: t < 1.8 ? [1, 0] : [0, 0], trick: t > 0.5 }));
    assert.ok(jump < 0.5, `${kind} jumped ${jump.toFixed(2)} m`);
    assert.ok(apart < 0.35, `${kind} ended ${apart.toFixed(2)} m apart`);
  }
});

test('being shoved shows up smoothly and ends in the right place', () => {
  const { jump, apart } = play('mint', 60, 4, (t) => ({ move: [0, 0], shoved: t > 1 && t < 1.05 }));
  assert.ok(jump < 0.5, `jumped ${jump.toFixed(2)} m`);
  assert.ok(apart < 0.2, `ended ${apart.toFixed(2)} m apart`);
});

test('being shaken takes on all of the new speed at once, the same as a shove', () => {
  const match = started(['a', 'b'], ['a']);
  const view = () => match.view().players.find((p) => p.id === 'a')!;
  const self = new Self(view());
  for (let now = 0; now <= 200; now += 50) self.step([0, 0], 0.05, now, view(), []);
  assert.ok(self.correct({ ...view(), vx: 5, vy: 4.5, jolted: 1 }, 100));
  assert.ok(Math.abs(self.body.vx - 5) < 0.2 && self.body.vy > 4);
});
