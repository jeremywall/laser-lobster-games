import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIM_HEIGHT } from '../src/arena.ts';
import { Match } from '../src/match.ts';
import type { Drive } from '../src/physics.ts';
import { between, Playback } from '../src/playback.ts';
import { Self } from '../src/self.ts';
import { HELD } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { TICK_MS } from '../src/tuning.ts';
import { put } from './help.ts';

/**
 * Your browser at 60 frames a second and the server, with this many ms each way between them.
 * Returns the biggest gap between your car and where the server says it was at that moment.
 */
function online(oneWay: number, script: (t: number) => Drive, event: (m: Match, t: number) => void = () => {}, start: [x: number, z: number, yaw: number] = [50, -40, 0]) {
  const m = new Match(['a', 'b'], () => 0.5);
  while (m.phase === 'ready') m.tick();
  put(m.car('a')!, ...start);
  put(m.car('b')!, -50, 30, 0);
  const up: { at: number; d: Drive; n: number }[] = [];
  const down: { at: number; s: State }[] = [];
  const sent = new Map<number, number>();
  const self = new Self(m.view().cars[0]!);
  const trail: { at: number; x: number; y: number; z: number }[] = [];
  const truth: { at: number; x: number; y: number; z: number }[] = [];
  let lag = oneWay * 2;
  let n = 0;
  let lastTick = 0;
  for (let now = 0; now < 8000; now += 1000 / 60) {
    const d = script(now / 1000);
    self.step(d, 1 / 60, now, []);
    trail.push({ at: now, x: self.body.x, y: self.body.y, z: self.body.z });
    sent.set(++n, now);
    up.push({ at: now + oneWay, d, n });
    while (now - lastTick >= TICK_MS) {
      lastTick += TICK_MS;
      while (up.length > 0 && up[0]!.at <= lastTick) {
        const { d: want, n: seen } = up.shift()!;
        m.drive('a', want.steer, want.gas, (want.turbo ? HELD.turbo : 0) + (want.drift ? HELD.drift : 0), seen);
      }
      event(m, now / 1000);
      m.madeAt = lastTick;
      m.tick();
      const car = m.car('a')!;
      // The server is a one-way trip behind your hands.
      truth.push({ at: lastTick - oneWay, x: car.x, y: car.y, z: car.z });
      down.push({ at: lastTick + oneWay, s: m.view() });
    }
    while (down.length > 0 && down[0]!.at <= now) {
      const { s } = down.shift()!;
      const mine = s.cars[0]!;
      const at = sent.get(mine.seen);
      if (at !== undefined) lag += (now - at - lag) * 0.15;
      self.correct(mine, now - lag);
    }
  }
  const gaps = truth.filter((t) => t.at > 500 && t.at < 7900).map((t) => {
    const near = trail.reduce((p, q) => (Math.abs(q.at - t.at) < Math.abs(p.at - t.at) ? q : p));
    return Math.hypot(near.x - t.x, near.y - t.y, near.z - t.z);
  });
  return { worst: Math.max(...gaps), last: gaps.at(-1)!, high: Math.max(...truth.map((t) => t.y)) };
}

const weave = (t: number): Drive => ({ steer: Math.sin(t * 1.7), gas: 1, turbo: t % 3 > 2, drift: t % 4 > 3 });

test('your own car stays close to where the server has it, over ramps and on a slow connection', () => {
  for (const oneWay of [10, 60, 120]) {
    const { worst } = online(oneWay, weave);
    assert.ok(worst < 9, `${oneWay} ms each way: ${worst} units off`);
  }
});

test('it stays close over the rim too, up, round and back down', () => {
  for (const oneWay of [10, 60, 120]) {
    for (const yaw of [0, 0.5, -1]) {
      for (const turbo of [false, true]) {
        const script = (t: number): Drive => ({ steer: t > 5 ? Math.sin(t * 2) : 0, gas: 1, turbo: turbo && t > 0.5, drift: false });
        const { worst, high } = online(oneWay, script, () => {}, [0, 126, yaw]);
        assert.ok(high > RIM_HEIGHT, `it only got to ${high}`);
        assert.ok(worst < 4, `${oneWay} ms each way, ${yaw}, turbo ${turbo}: ${worst} units off`);
      }
    }
  }
});

test('a knock the browser didn\'t see coming is caught up with', () => {
  let done = false;
  const { last } = online(60, () => ({ steer: 0, gas: 0, turbo: false, drift: false }), (m, t) => {
    if (t < 4 || done) return;
    done = true;
    m.car('a')!.vx = -25;
  });
  assert.ok(last < 1, `${last} units off at the end`);
});

test('hairspray, a magnet and a boombox are caught up with too', () => {
  const cruise = (): Drive => ({ steer: 0, gas: 1, turbo: false, drift: false });
  const tricks: Record<string, (m: Match, t: number) => void> = {
    slick: (m, t) => { if (t < 0.1) m.puddles = [{ id: 1, by: 'b', x: 50, y: 0, z: 10, age: 1 }]; },
    magnet: (m, t) => {
      if (t < 1 || t > 2.5) return;
      const a = m.car('a')!;
      Object.assign(put(m.car('b')!, a.x + 20, a.z + 10, 0), { pulls: 'a', pullLeft: 1 });
    },
    blast: (m, t) => { if (t > 1 && t < 1.05) Object.assign(put(m.car('b')!, 44, m.car('a')!.z, 0), { charge: 0.05 }); },
  };
  for (const [name, trick] of Object.entries(tricks)) {
    let touched = false;
    const { worst, last } = online(60, cruise, (m, t) => {
      trick(m, t);
      const a = m.car('a')!;
      touched ||= a.slip > 0 || a.pullX !== 0 || a.shot > 0;
    });
    assert.ok(touched, `${name} never happened`);
    assert.ok(worst < 9 && last < 2, `${name}: ${worst} units off at worst, and ${last} at the end`);
  }
});

test('other cars glide between states, and a car that comes back doesn\'t slide across the arena', () => {
  const m = new Match(['a', 'b'], () => 0.5);
  const play = new Playback();
  const view = (at: number, x: number): State => {
    m.madeAt = at;
    m.car('b')!.x = x;
    return m.view();
  };
  for (let i = 0; i < 8; i++) play.push(view(i * 50, i), 1000 + i * 50);
  const f = play.at(1000 + 7 * 50, 0.016)!;
  const b = between(f.a.cars[1], f.b.cars[1]!, f.t);
  // 100 ms behind, which is two states.
  assert.ok(Math.abs(b.x - 5) < 0.2, `at ${b.x}`);
  const far = between({ ...b, x: -60 }, { ...b, x: 60 }, 0.5);
  assert.equal(far.x, 60);
});
