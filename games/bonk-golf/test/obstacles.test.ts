import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOLES } from '../src/holes.ts';
import type { Mover } from '../src/holes.ts';
import {
  cannonAim, crabAt, erupting, eruptionStarts, flipperAngle, goodAt, hazardShift, krakenAt, krakenSlams, KRAKEN_SLAM,
  tiltSlope, turntableBar, windmillShut,
} from '../src/obstacles.ts';
import { floorAt, newBall, STEP, stepBall } from '../src/physics.ts';

type Of<K extends Mover['kind']> = Extract<Mover, { kind: K }>;
const find = <K extends Mover['kind']>(kind: K): Of<K> => {
  for (const h of HOLES) for (const m of h.movers) if (m.kind === kind) return m as Of<K>;
  throw new Error(kind);
};
const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('the windmill shuts its tunnel for a part of each blade, on the clock', () => {
  const m = find('windmill');
  const between = m.period / 4;
  assert.equal(windmillShut(m, 0), true);
  assert.equal(windmillShut(m, between * 0.34), true);
  assert.equal(windmillShut(m, between * 0.36), false);
  assert.equal(windmillShut(m, between * 0.99), false);
  assert.equal(windmillShut(m, between * 1.1), true);
  assert.equal(windmillShut(m, 100 * between + 0.1), windmillShut(m, 0.1), 'it repeats');
});

test('the kraken picks the same spot for the same moment, and slams once a cycle', () => {
  const m = find('kraken');
  for (const t of [0.3, 5.2, 17.9, 100]) assert.deepEqual(krakenAt(m, t), krakenAt(m, t));
  const spots = new Set(Array.from({ length: 40 }, (_, n) => krakenAt(m, n * m.every + 1).spot.join()));
  assert.ok(spots.size > 1, 'it goes for different spots');
  assert.equal(krakenSlams(m, 0, KRAKEN_SLAM - 0.01), null);
  assert.deepEqual(krakenSlams(m, KRAKEN_SLAM - 0.01, KRAKEN_SLAM + 0.01), krakenAt(m, KRAKEN_SLAM).spot);
  assert.equal(krakenSlams(m, KRAKEN_SLAM + 0.01, m.every + KRAKEN_SLAM - 0.01), null);
});

test('the cannon sweeps back and forth', () => {
  const m = find('cannon');
  assert.ok(close(cannonAim(m, 0), m.yaw));
  assert.ok(close(cannonAim(m, m.period / 4), m.yaw + m.sweep));
  assert.ok(close(cannonAim(m, (3 * m.period) / 4), m.yaw - m.sweep));
});

test('flippers flick up and come back down', () => {
  const m = find('flipper');
  const at = (u: number) => flipperAngle(m, u - m.offset);
  assert.equal(at(0), m.rest);
  assert.equal(at(0.3), m.up);
  assert.equal(at(1.5), m.rest);
  assert.ok(Math.abs(at(0.6) - m.rest) < Math.abs(m.up - m.rest));
});

test('crabs walk between their two ends', () => {
  const m = find('crab');
  assert.deepEqual(crabAt(m, -m.offset), m.a);
  const half = crabAt(m, m.period / 2 - m.offset);
  assert.ok(close(half[0], m.b[0]) && close(half[1], m.b[1]));
});

test('the turntable bar turns at its spin', () => {
  const m = find('turntable');
  const [, end] = turntableBar(m, Math.PI / 2 / m.spin);
  assert.ok(close(end[0], m.x + m.r) && close(end[1], m.z));
});

test('the Tilt-a-Green seesaws, so the cup rises and falls', () => {
  const hole = HOLES.find((h) => h.name === 'The Tilt-a-Green')!;
  const green = hole.pads.find((p) => p.tilt)!;
  const period = green.tilt!.period;
  assert.equal(tiltSlope(green, 0), 0);
  assert.ok(close(tiltSlope(green, period / 4), green.tilt!.amp));
  const up = floorAt(hole, hole.cup.x, hole.cup.z, period / 4)!;
  const down = floorAt(hole, hole.cup.x, hole.cup.z, (3 * period) / 4)!;
  assert.ok(up > 0.5 && down < -0.5);
});

test('lava streams slide from side to side', () => {
  const lava = HOLES.flatMap((h) => h.hazards).find((h) => h.sway)!;
  assert.equal(hazardShift(lava, 0), 0);
  assert.ok(close(hazardShift(lava, lava.sway!.period / 4), lava.sway!.dx));
});

test('the crater is calm, then erupts at the end of each cycle', () => {
  const { cup } = HOLES.find((h) => h.cup.erupt)!;
  const { every, lasts } = cup.erupt!;
  assert.equal(erupting(cup, 0.5), false);
  assert.equal(erupting(cup, every - lasts + 0.1), true);
  assert.equal(erupting(cup, every + 0.1), false);
  assert.equal(eruptionStarts(cup, every - lasts - 0.01, every - lasts + 0.01), true);
});

test('the bots time the windmill and the cannon', () => {
  const hole = HOLES.find((h) => h.name === 'The Windmill of Doom')!;
  const m = hole.movers[0] as Of<'windmill'>;
  assert.equal(goodAt(hole.movers, hole.cup, 0, 0.05), false, 'shut');
  assert.equal(goodAt(hole.movers, hole.cup, 0, m.period / 8), true, 'open in the middle of a gap');
  const alley = HOLES.find((h) => h.name === 'Cannon Alley')!;
  const cannon = alley.movers[0] as Of<'cannon'>;
  assert.equal(goodAt(alley.movers, alley.cup, 0, -0.6), true, 'aimed straight when it fires');
  assert.equal(goodAt(alley.movers, alley.cup, 0, cannon.period / 4 - 0.6), false, 'aimed off to the side');
});

test('a shut windmill swats a ball back down the ramp', () => {
  const hole = HOLES.find((h) => h.name === 'The Windmill of Doom')!;
  const m = hole.movers[0] as Of<'windmill'>;
  const ball = newBall(0, m.y, m.z - 0.4);
  ball.vz = 4;
  ball.still = false;
  const events: string[] = [];
  for (let t = 0; t < 0.1; t += STEP) stepBall(ball, hole, t, STEP, (kind) => events.push(kind));
  assert.ok(events.includes('swat'));
  assert.ok(ball.vz < 0);
});

test('a ball that rolls into the cannon is fired the way it points', () => {
  const hole = HOLES.find((h) => h.name === 'Cannon Alley')!;
  const m = hole.movers[0] as Of<'cannon'>;
  const ball = newBall(m.x, 0, m.z - 2);
  ball.vz = 3;
  ball.still = false;
  let fired = -1;
  let t = 0;
  for (; t < 2 && fired < 0; t += STEP) stepBall(ball, hole, t, STEP, (kind) => { if (kind === 'cannon') fired = t + STEP; });
  assert.ok(fired > 0);
  const aim = cannonAim(m, fired);
  assert.ok(Math.abs(Math.atan2(ball.vx, ball.vz) - aim) < 1e-6);
  assert.ok(ball.air);
});

test('the loop-de-loop: fast enough goes round, too slow rolls back', () => {
  const hole = HOLES.find((h) => h.name === 'Loop-de-Loop')!;
  const m = hole.movers[0] as Of<'loop'>;
  const go = (speed: number) => {
    const ball = newBall(0, 0, m.z - 0.5);
    ball.vz = speed;
    ball.still = false;
    let t = 0;
    let looped = false;
    for (; t < 4; t += STEP) {
      stepBall(ball, hole, t, STEP, () => {});
      if (ball.mode === 'loop') looped = true;
      else if (looped) break;
    }
    return ball;
  };
  assert.ok(go(m.minSpeed + 2).z > m.z && go(m.minSpeed + 2).vz > 0);
  const slow = go(m.minSpeed - 3);
  assert.ok(slow.z < m.z && slow.vz < 0);
});
