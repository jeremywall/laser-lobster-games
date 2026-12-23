import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lastsFor } from '../src/shared.ts';
import type { PlayerView } from '../src/shared.ts';
import { Self } from '../src/self.ts';
import { groundAt } from '../src/town.ts';
import { GUST_PUSH, GUST_SLIP, KNOCK_LIFT, KNOCK_SPEED } from '../src/tuning.ts';
import { build, place, started } from './help.ts';

/**
 * Plays your own browser against the server, `delay` ms apart each way, drawing 60 times a second. Returns the
 * furthest any one answer moved you, and how far apart they ended, in meters.
 */
function play(delay: number, seconds: number, steer: (t: number) => { move: [number, number]; hop?: boolean; knocked?: boolean; pushed?: boolean; roll?: boolean }): { jump: number; apart: number } {
  const match = started(['a', 'b']);
  build(match, [{ x: 3, z: 0, d: 3, floors: 2 }, { x: -7, z: -6 }]);
  const me = match.find('a')!;
  place(me, -4, 1);
  place(match.find('b')!, 7, 6);
  const view = () => match.view('a').players.find((p) => p.id === 'a')!;
  const self = new Self(view());
  let last = view();
  let up: { at: number; run: () => void }[] = [];
  let down: { at: number; view: PlayerView }[] = [];
  let [jump, sentAt, nextTick] = [0, -Infinity, 50];
  let hopped = false;
  let [knocked, pushed, rolls] = [false, false, Infinity];
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    const want = steer(now / 1000);
    for (const m of up.filter((u) => u.at <= now)) m.run();
    up = up.filter((u) => u.at > now);
    for (; nextTick <= now; nextTick += 50) {
      if (want.knocked && !knocked) {
        knocked = true;
        Object.assign(me, { vx: KNOCK_SPEED, vz: 0, vy: KNOCK_LIFT, downUntil: match.now + 1, flung: 1 });
      }
      if (want.pushed && !pushed) {
        pushed = true;
        match.push(me, 'b', 1, 0, GUST_PUSH, GUST_SLIP);
      }
      match.tick();
      down.push({ at: now + delay, view: view() });
    }
    for (const d of down.filter((u) => u.at <= now)) {
      const { x, y, z } = self.body;
      assert.ok(self.correct(d.view, now - delay * 2 - 25, match.town), 'a big miss');
      jump = Math.max(jump, Math.hypot(self.body.x - x, self.body.y - y, self.body.z - z));
      last = d.view;
      down = down.filter((u) => u !== d);
    }
    if (now - sentAt >= 50) {
      sentAt = now;
      up.push({ at: now + delay, run: () => match.steer('a', ...want.move, 1) });
    }
    if (want.hop && !hopped && self.canHop(match.town)) {
      self.hop();
      up.push({ at: now + delay, run: () => match.hop('a') });
    }
    if (want.roll && rolls === Infinity) {
      rolls = now + lastsFor('hamster') * 1000;
      me.kind = 'hamster';
      up.push({ at: now + delay, run: () => match.power('a') });
    }
    hopped = want.hop === true;
    self.step(want.move, 1 / 60, now, now < rolls && rolls !== Infinity ? 'roll' : last.down ? 'down' : last.slip ? 'slip' : 'walk', match.town);
    assert.ok(self.body.y >= groundAt(match.town, self.body.x, self.body.z) - 1e-6, 'inside a building');
  }
  assert.equal(match.phase, 'play');
  return { jump, apart: Math.hypot(self.body.x - me.x, self.body.z - me.z) };
}

test('your own monster moves the same in the browser as on the server, so answers hardly move it', () => {
  const { jump, apart } = play(60, 5, (t) => ({ move: t < 1 ? [1, 0] : t < 2 ? [0, -1] : t < 3 ? [-0.7, 0.7] : [0, 0], hop: Math.abs(t - 0.5) < 0.1 || Math.abs(t - 2.5) < 0.1 }));
  assert.ok(jump < 0.3, `jumped ${jump.toFixed(2)} m`);
  assert.ok(apart < 0.2, `ended ${apart.toFixed(2)} m apart`);
});

test('walking into a building looks the same on both', () => {
  const { jump, apart } = play(80, 3, (t) => ({ move: t < 2.2 ? [1, -0.1] : [0, 0] }));
  assert.ok(jump < 0.3, `jumped ${jump.toFixed(2)} m`);
  assert.ok(apart < 0.2, `ended ${apart.toFixed(2)} m apart`);
});

test('being knocked over shows up smoothly and ends in the right place', () => {
  const { jump, apart } = play(60, 4, (t) => ({ move: [0, 0], knocked: t > 1 }));
  assert.ok(jump < 0.6, `jumped ${jump.toFixed(2)} m`);
  assert.ok(apart < 0.25, `ended ${apart.toFixed(2)} m apart`);
});

test('being pushed along shows up smoothly too', () => {
  const { jump, apart } = play(60, 4, (t) => ({ move: [0, 0], pushed: t > 1 }));
  assert.ok(jump < 0.7, `jumped ${jump.toFixed(2)} m`);
  assert.ok(apart < 0.25, `ended ${apart.toFixed(2)} m apart`);
});

test('the ball rolls and steers the same on both', () => {
  const { jump, apart } = play(60, 4, (t) => ({ move: t < 1 ? [1, 0.2] : t < 2 ? [0.2, 1] : [0, 0], roll: t > 0.5 }));
  // It's quick, so an answer that's a tick out is this far.
  assert.ok(jump < 0.45, `jumped ${jump.toFixed(2)} m`);
  assert.ok(apart < 0.25, `ended ${apart.toFixed(2)} m apart`);
});
