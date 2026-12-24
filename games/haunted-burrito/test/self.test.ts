import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Self } from '../src/self.ts';
import { groundOf } from '../src/burrito.ts';
import { MEALS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { RADIUS, TICK_MS, TROUBLE_SECONDS } from '../src/tuning.ts';
import { calm, place, started, startedWith } from './help.ts';
import type { Match } from '../src/match.ts';

interface Hands { push: [number, number]; hop?: boolean; nudged?: boolean; trick?: boolean }

/**
 * Plays your own browser against the server, `delay` ms apart each way, drawing 60 times a second. Returns the
 * furthest any one answer moved you, and how far apart you ended up.
 */
function play(match: Match, delay: number, seconds: number, hands: (t: number) => Hands): { jump: number; apart: number } {
  const me = match.find('a')!;
  const mine = (state: State) => state.players.find((p) => p.id === 'a')!;
  let latest = match.view();
  const self = new Self(mine(latest));
  let up: { at: number; run: () => void }[] = [];
  let down: { at: number; view: State }[] = [];
  let [jump, sentAt, nextTick, hopped, tricked] = [0, -Infinity, TICK_MS, false, false];
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    const { push, hop, nudged, trick } = hands(now / 1000);
    for (const m of up.filter((u) => u.at <= now)) m.run();
    up = up.filter((u) => u.at > now);
    for (; nextTick <= now; nextTick += TICK_MS) {
      if (nudged) Object.assign(me, { vx: 16, vy: -8, flung: 1 });
      match.tick();
      down.push({ at: now + delay, view: match.view() });
    }
    for (const d of down.filter((u) => u.at <= now)) {
      const { x, y } = self.body;
      latest = d.view;
      self.correct(mine(latest), now - delay * 2 - TICK_MS / 2, latest);
      jump = Math.max(jump, Math.hypot(self.body.x - x, self.body.y - y));
      down = down.filter((u) => u !== d);
    }
    if (now - sentAt >= 60) {
      sentAt = now;
      up.push({ at: now + delay, run: () => match.steer('a', ...push, false, 1) });
    }
    if (hop && !hopped && self.canHop) {
      self.hop(latest);
      up.push({ at: now + delay, run: () => match.hop('a') });
    }
    hopped = hop === true;
    if (trick && !tricked) {
      tricked = true;
      up.push({ at: now + delay, run: () => match.trick('a') });
    }
    self.step(push, latest, [], 1 / 60, now, latest.slime.map(([, owner, x]) => ({ owner, x })));
  }
  return { jump, apart: Math.hypot(self.body.x - me.x, self.body.y - me.y) };
}

function alone(): Match {
  const match = calm(started(2));
  place(match.find('a')!, -8);
  place(match.find('b')!, 20);
  return match;
}

test('walking and hopping look the same in the browser as on the server, so its answers hardly move you', () => {
  const { jump, apart } = play(alone(), 60, 5, (t) => ({ push: [t < 1 ? 1 : t < 2 ? -1 : t < 3 ? 0.5 : 0, 0], hop: Math.abs(t - 0.6) < 0.1 || Math.abs(t - 2.4) < 0.1 }));
  assert.ok(jump < 0.8, `jumped ${jump.toFixed(2)}`);
  assert.ok(apart < 0.4, `ended ${apart.toFixed(2)} apart`);
});

test('so does sliding as the burrito tips', () => {
  const match = started(2);
  match.clock = match.plan.bites[0]!.warnAt - 0.5;
  place(match.find('a')!, 10);
  place(match.find('b')!, 20);
  const { jump, apart } = play(match, 60, 3.5, (t) => ({ push: [t > 1.5 && t < 2.2 ? 1 : 0, 0] }));
  assert.ok(jump < 0.8, `jumped ${jump.toFixed(2)}`);
  assert.ok(apart < 0.5, `ended ${apart.toFixed(2)} apart`);
});

test('a nudge shows up smoothly, and ends in the right place', () => {
  const { jump, apart } = play(alone(), 60, 3, (t) => ({ push: [0, 0], nudged: t > 1 && t < 1.05 }));
  assert.ok(jump < 1.2, `jumped ${jump.toFixed(2)}`);
  assert.ok(apart < 0.4, `ended ${apart.toFixed(2)} apart`);
});

test('rolling, floating and being washed along look the same too, once the browser’s heard', () => {
  for (const food of ['bean', 'lettuce'] as const) {
    const match = alone();
    match.find('a')!.food = food;
    const { jump, apart } = play(match, 60, 5, (t) => ({ push: [t < 1.4 ? 1 : 0, 0], trick: t > 0.4 }));
    assert.equal(match.find('a')!.tricks, 1);
    assert.ok(jump < 2, `${food} jumped ${jump.toFixed(2)}`);
    assert.ok(apart < 0.5, `${food} ended ${apart.toFixed(2)} apart`);
  }
  for (const kind of ['sauce', 'squeeze'] as const) {
    const match = alone();
    place(match.find('a')!, 6);
    Object.assign(match.tube, { left: -20, leftOpen: true });
    match.plan = { ...match.plan, troubles: [{ kind, side: -1, x: kind === 'sauce' ? 12 : 14, warnAt: 0, at: match.clock + 1, ends: match.clock + 3 }] };
    const { jump, apart } = play(match, 60, 5, (t) => ({ push: [t > 1.5 && t < 3 ? 1 : 0, 0] }));
    assert.ok(jump < 1, `${kind} jumped ${jump.toFixed(2)}`);
    assert.ok(apart < 0.6, `${kind} ended ${apart.toFixed(2)} apart`);
  }
});

test('so does being turned over, with a hop off the ceiling in the middle', () => {
  for (const meal of MEALS) {
    const match = calm(startedWith(meal, 2));
    place(match.find('a')!, -3, meal);
    place(match.find('b')!, 20, meal);
    match.plan = { ...match.plan, troubles: [{ kind: 'flip', side: -1, x: 0, warnAt: 0, at: match.clock + 1, ends: match.clock + 1 + TROUBLE_SECONDS }] };
    const { jump, apart } = play(match, 60, 5, (t) => ({ push: [t > 1.5 && t < 2.5 ? 1 : 0, 0], hop: Math.abs(t - 2.3) < 0.1 }));
    assert.equal(match.find('a')!.hops, 1);
    // Going over is quick, and the browser hears of it a moment late.
    assert.ok(jump < 1.6, `${meal} jumped ${jump.toFixed(2)}`);
    assert.ok(apart < 0.5, `${meal} ended ${apart.toFixed(2)} apart`);
  }
});

test('running and hopping on the floor look the same too, chilled or not', () => {
  for (const chilled of [false, true]) {
    const match = alone();
    Object.assign(match.tube, { left: -14, leftOpen: true });
    match.plan = { ...match.plan, drop: { warnAt: 0, falls: 0, lands: 0, picked: match.clock + 9, ends: match.clock + 10 } };
    Object.assign(match.find('a')!, { mode: 'floor', hangSide: -1, x: -28, y: groundOf('burrito') - RADIUS, chilledUntil: chilled ? 1e9 : 0 });
    const { jump, apart } = play(match, 60, 2, (t) => ({ push: [t < 1.2 ? 1 : 0, 0], hop: Math.abs(t - 0.6) < 0.1 }));
    assert.equal(match.find('a')!.mode, 'floor');
    assert.ok(jump < 0.6, `jumped ${jump.toFixed(2)}`);
    assert.ok(apart < 0.4, `ended ${apart.toFixed(2)} apart`);
  }
});

test('ghosts float the same way in the browser as on the server', () => {
  const match = calm(started(3));
  Object.assign(match.find('a')!, { mode: 'ghost', x: 0, y: 0 });
  const { jump, apart } = play(match, 60, 3, (t) => ({ push: t < 1 ? [0.7, -0.7] : t < 2 ? [-1, 0] : [0, 0] }));
  assert.ok(jump < 0.6, `jumped ${jump.toFixed(2)}`);
  assert.ok(apart < 0.3, `ended ${apart.toFixed(2)} apart`);
});
