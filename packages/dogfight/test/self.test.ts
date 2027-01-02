import assert from 'node:assert/strict';
import { test } from 'node:test';
import { angleTo, loopAngle, rollAngle, TRICK } from '../src/flight.ts';
import type { Plane, Stick } from '../src/flight.ts';
import { Match } from '../src/match.ts';
import { between, Playback } from '../src/playback.ts';
import { Self } from '../src/self.ts';
import { HELD } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { LOOP, TICK_MS } from '../src/tuning.ts';
import type { World } from '../src/world.ts';
import { BUSY, dice, EMPTY, stick } from './help.ts';

const heldFor = (s: Stick) => (s.boost ? HELD.boost : 0) + (s.brake ? HELD.brake : 0) + (s.trick === TRICK.loop ? HELD.loop : s.trick === TRICK.left ? HELD.left : s.trick === TRICK.right ? HELD.right : 0);
/** How much a plane is tipped over, tricks and all: where its belly points. */
const tip = (p: Plane): [number, number] => [p.pitch + loopAngle(p), p.bank + rollAngle(p)];

/**
 * Your browser at 60 frames a second and the server, with this many ms each way between them, plus
 * up to `vary` more. Messages go at most every 50 ms, like the real ones.
 * Returns how far your plane was from where the server says it was at that moment.
 */
function online(oneWay: number, script: (t: number) => Partial<Stick>, { vary = 0, world = EMPTY, start = [0, 90, 0, 0], seconds = 12 }: { vary?: number; world?: World; start?: [number, number, number, number]; seconds?: number } = {}) {
  const roll = dice(oneWay * 31 + 7);
  const m = new Match(['a'], world);
  while (m.phase === 'ready') m.tick();
  const [x, y, z, yaw] = start;
  Object.assign(m.plane('a')!, { x, y, z, yaw });
  const up: { at: number; s: Stick; n: number }[] = [];
  const down: { at: number; s: State }[] = [];
  const sent = new Map<number, number>();
  const self = new Self(m.view().planes[0]!, world);
  type Spot = { at: number; x: number; y: number; z: number; tip: [number, number]; tricking: boolean };
  const spot = (at: number, p: Plane): Spot => ({ at, x: p.x, y: p.y, z: p.z, tip: tip(p), tricking: p.trick !== TRICK.none });
  const trail: Spot[] = [];
  const truth: Spot[] = [];
  let lag = oneWay * 2;
  let n = 0;
  let lastTick = 0;
  let sentAt = -Infinity;
  const play = new Playback();
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    const s = stick(script(now / 1000));
    self.step(s, 1 / 60, now);
    trail.push(spot(now, self.body));
    if (now - sentAt >= 49) {
      sentAt = now;
      sent.set(++n, now);
      up.push({ at: Math.max(up.at(-1)?.at ?? 0, now + oneWay + roll() * vary), s, n });
    }
    while (now - lastTick >= TICK_MS) {
      lastTick += TICK_MS;
      while (up.length > 0 && up[0]!.at <= lastTick) {
        const { s: want, n: seen } = up.shift()!;
        m.steer('a', want.steer, want.climb, heldFor(want), seen);
      }
      m.madeAt = lastTick;
      m.tick();
      // The server is a one-way trip behind your hands.
      truth.push(spot(lastTick - oneWay - vary / 2, m.plane('a')!));
      down.push({ at: Math.max(down.at(-1)?.at ?? 0, lastTick + oneWay + roll() * vary), s: m.view() });
    }
    while (down.length > 0 && down[0]!.at <= now) {
      const { s: state } = down.shift()!;
      play.push(state, now);
      const mine = state.planes[0]!;
      const at = sent.get(mine.seen);
      if (at !== undefined) {
        lag += (now - at - lag) * 0.15;
        sent.delete(mine.seen);
      }
      self.correct(mine, play.arrival(state) - lag);
    }
  }
  const gaps = truth.filter((t) => t.at > 800 && t.at < seconds * 1000 - 100).map((t) => {
    const mine = trail.reduce((p, q) => (Math.abs(q.at - t.at) < Math.abs(p.at - t.at) ? q : p));
    return { far: Math.hypot(mine.x - t.x, mine.y - t.y, mine.z - t.z), tipped: Math.max(Math.abs(angleTo(mine.tip[0], t.tip[0])), Math.abs(angleTo(mine.tip[1], t.tip[1]))), tricking: t.tricking };
  });
  return { worst: Math.max(...gaps.map((g) => g.far)), tipped: Math.max(...gaps.map((g) => g.tipped)), tricks: gaps.filter((g) => g.tricking).length, bumps: m.plane('a')!.bumps };
}

const weave = (t: number): Partial<Stick> => ({ steer: Math.sin(t * 1.7), climb: Math.cos(t * 1.1) * 0.8, boost: t % 4 > 2.5, brake: t % 7 > 6 });
/** The button counts for a moment after it's pressed, as in controls.ts. */
const press = (t: number, every: number) => t % every > 0.6 && t % every < 0.85;
const tricky = (t: number): Partial<Stick> => ({
  ...weave(t), trick: press(t, 3) ? (Math.floor(t / 3) % 2 ? TRICK.loop : Math.floor(t / 3) % 4 ? TRICK.left : TRICK.right) : TRICK.none,
});

test('your own plane stays close to where the server has it, near and far', () => {
  for (const oneWay of [10, 60, 120, 200]) {
    const { worst } = online(oneWay, weave);
    assert.ok(worst < 4, `${oneWay} ms each way: ${worst} units off`);
  }
});

test('in rolls and loops too', () => {
  for (const oneWay of [10, 60, 120, 200]) {
    const { worst, tipped, tricks } = online(oneWay, tricky);
    assert.ok(tricks > 60, `only ${tricks} ticks of tricks`);
    assert.ok(worst < 5, `${oneWay} ms each way: ${worst} units off`);
    assert.ok(tipped < 0.8, `${oneWay} ms each way: ${tipped} radians off`);
  }
});

test('on a bumpy connection', () => {
  for (const [oneWay, vary] of [[40, 60], [100, 100]] as const) {
    const { worst } = online(oneWay, tricky, { vary });
    assert.ok(worst < 6, `${oneWay} to ${oneWay + vary} ms each way: ${worst} units off`);
  }
});

test('skimming off things as well', () => {
  for (const oneWay of [10, 60, 120]) {
    for (const [x, y, z, yaw] of [[2, 60, 60, 0], [120, 12, -120, 0], [-60, 91, -130, 0], [26, 20, -120, Math.PI]] as [number, number, number, number][]) {
      const { worst, bumps } = online(oneWay, (t) => ({ steer: t > 4 ? Math.sin(t) : 0 }), { world: BUSY, start: [x, y, z, yaw], seconds: 8 });
      assert.ok(bumps > 0, `nothing in the way from ${x}, ${z}`);
      assert.ok(worst < 4, `${oneWay} ms each way from ${x}, ${z}: ${worst} units off after ${bumps} bumps`);
    }
  }
});

test('other planes glide between states, and through tricks', () => {
  const m = new Match(['a', 'b'], EMPTY);
  while (m.phase === 'ready') m.tick();
  const b = m.plane('b')!;
  const play = new Playback();
  m.steer('b', 0, 0, HELD.loop, 1);
  let before: { x: number; y: number; z: number; up: number } | null = null;
  let over = false;
  let at = 0;
  for (let now = 0; now < 3000; now += 1000 / 60) {
    while (at + TICK_MS <= now) {
      at += TICK_MS;
      m.madeAt = at;
      m.tick();
      m.steer('b', 0, 0, 0, 2);
      play.push(m.view(), at);
    }
    const shown = play.at(now, 1 / 60);
    if (!shown || now < 300) continue;
    const p = between(shown.a.planes[1], shown.b.planes[1]!, shown.t);
    const up = loopAngle(p);
    over ||= Math.cos(up) < -0.9;
    if (before) {
      assert.ok(Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z) < 1.3, 'it jumped');
      assert.ok(Math.abs(angleTo(before.up, up)) < ((Math.PI * 2) / LOOP.lasts / 60) * 1.8, `it jerked from ${before.up} to ${up}`);
    }
    before = { x: p.x, y: p.y, z: p.z, up };
  }
  assert.ok(over);
  // One that's suddenly far away doesn't slide there.
  const view = m.view().planes[1]!;
  assert.equal(between({ ...view, x: b.x - 100 }, view, 0.5).x, view.x);
});
