/** The opening rush, on the Out rule: the center line is a wall, not an out, until the balls on it are taken (#308). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Player } from '@lobster/game-sdk';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { stepMove } from '../src/physics.ts';
import {
  BACK, LINE_MARGIN, READY_SECONDS, ROUND_END_SECONDS, RUSH_CLEAR, RUSH_PUSH_SECONDS, RUSH_SECONDS, RUSH_WALL, TICK_S,
} from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const people = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: `#00000${i}` }));

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds / TICK_S); i++) match.tick();
}

/** A 2v2 on the Out rule just as play begins, the six balls still on the centre line (at x = -5, -3, -1, 1, 3, 5). */
function rushing(options: Partial<MatchOptions> = {}) {
  const match = new Match(people(2), { teamSize: 2, line: 'out', ...options }, seeded(1));
  run(match, READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  return match;
}

function put(match: Match, id: string, x: number, z: number) {
  const b = match.body(id)!;
  Object.assign(b, { x, z, vx: 0, vz: 0, move: [0, 0] });
  return b;
}

/** Everyone else picks up the line balls they can't reach, so only `leave` stay on it. */
function takeBalls(match: Match, leave = 0) {
  for (const ball of match.balls.slice(leave)) ball.holder = 'fill-1';
}

const lineOuts = (match: Match) => match.events.filter((e) => e.kind === 'line');

test('the rush begins with play, and the line is a wall', () => {
  const match = rushing();
  assert.equal(match.rush, true);
  assert.equal(match.wall, RUSH_WALL);
  const view = match.view('p1');
  assert.equal(view.rush, true);
  assert.equal(view.wall, RUSH_WALL);
});

test('sprinting at the line during the rush stops you short of it, sliding along, never out', () => {
  const match = rushing();
  // Between two balls, out of reach of both.
  const p1 = put(match, 'p1', 2, -3);
  match.input('p1', 0.3, 1);
  const p2 = put(match, 'p2', -2, 3);
  match.input('p2', 0, -1);
  run(match, 1.5);
  assert.equal(match.rush, true);
  assert.equal(p1.out, false);
  assert.equal(p2.out, false);
  assert.ok(Math.abs(p1.z + RUSH_WALL) < 1e-9, `red stopped at ${p1.z}`);
  assert.ok(Math.abs(p2.z - RUSH_WALL) < 1e-9, `blue stopped at ${p2.z}`);
  assert.ok(p1.x > 2.5, 'slides along the wall');
  assert.equal(lineOuts(match).length, 0);
});

test('a dodge roll into the line stops at it too', () => {
  const match = rushing();
  const p1 = put(match, 'p1', 2, -0.4);
  p1.vz = 5.6;
  match.dodge('p1', 1);
  match.input('p1', 1, 1);
  run(match, 0.6);
  assert.equal(p1.out, false);
  assert.ok(p1.z <= -RUSH_WALL + 1e-9, `at ${p1.z}`);
  assert.equal(lineOuts(match).length, 0);
});

test('the balls on the line can still be picked up from your own side', () => {
  const match = rushing();
  const p1 = put(match, 'p1', 1, -2);
  match.input('p1', 0, 1);
  run(match, 0.8);
  assert.notEqual(p1.ball, null);
  assert.equal(p1.out, false);
  assert.ok(p1.z < 0);
  const p2 = put(match, 'p2', -1, 2);
  match.input('p2', 0, -1);
  run(match, 0.8);
  assert.notEqual(p2.ball, null);
  assert.ok(p2.z > 0);
});

test('the rush ends once every line ball is taken, with a whistle and "Line\'s live"', () => {
  const match = rushing();
  takeBalls(match, 1);
  run(match, 0.5);
  assert.equal(match.rush, true, 'one ball still on the line');
  takeBalls(match);
  run(match, TICK_S);
  assert.equal(match.rush, false);
  assert.ok(match.events.some((e) => e.kind === 'lineLive'));
});

test('a line ball rolling off the line counts as taken', () => {
  const match = rushing();
  takeBalls(match, 1);
  const ball = match.balls[0]!;
  ball.seg = { ...ball.seg, p: [ball.seg.p[0], 0, -2] };
  run(match, TICK_S * 2);
  assert.equal(match.rush, false);
});

test(`left alone, the rush ends after ${RUSH_SECONDS} s`, () => {
  const match = rushing();
  run(match, RUSH_SECONDS - 0.2);
  assert.equal(match.rush, true);
  run(match, 0.3);
  assert.equal(match.rush, false);
  assert.ok(match.events.some((e) => e.kind === 'lineLive'));
});

test('when the rush ends, anyone against the line is pushed gently back, not put out', () => {
  const match = rushing();
  const p1 = put(match, 'p1', 2, -1);
  match.input('p1', 0, 1);
  const p2 = put(match, 'p2', -2, 1);
  match.input('p2', 0, -1);
  run(match, 0.5);
  assert.ok(Math.abs(p1.z + RUSH_WALL) < 1e-9);
  takeBalls(match);
  // Still pressing at the line all the while.
  run(match, RUSH_PUSH_SECONDS / 2);
  assert.ok(p1.z < -RUSH_WALL - 0.05 && p1.z > -RUSH_CLEAR, `partway back: ${p1.z}`);
  run(match, RUSH_PUSH_SECONDS / 2 + TICK_S);
  assert.ok(Math.abs(p1.z + RUSH_CLEAR) < 0.01, `pushed back to ${p1.z}`);
  assert.ok(Math.abs(p2.z - RUSH_CLEAR) < 0.01, `pushed back to ${p2.z}`);
  assert.equal(p1.out, false);
  assert.equal(p2.out, false);
  assert.equal(lineOuts(match).length, 0);
  // The line is live again: still pressing, and over they go.
  run(match, 0.2);
  assert.equal(match.wall, 0);
  assert.equal(p1.out, true);
  assert.ok(lineOuts(match).some((e) => e.who === 'p1'));
});

test('after the rush, touching the line puts you out as before', () => {
  const match = rushing();
  takeBalls(match);
  run(match, RUSH_PUSH_SECONDS + 0.2);
  assert.equal(match.wall, 0);
  const p1 = put(match, 'p1', 0, -1);
  match.input('p1', 0, 1);
  run(match, 0.5);
  assert.equal(p1.out, true);
  assert.ok(lineOuts(match).some((e) => e.who === 'p1'));
});

test('the test option turns the rush off: the line counts from the start', () => {
  const match = rushing({ rush: false });
  assert.equal(match.rush, false);
  assert.equal(match.wall, 0);
  const p1 = put(match, 'p1', 2, -1);
  match.input('p1', 0, 1);
  run(match, 0.5);
  assert.equal(p1.out, true);
});

test('every round starts with a rush', () => {
  const match = rushing();
  takeBalls(match);
  run(match, 1);
  assert.equal(match.rush, false);
  for (const b of match.bodies.filter((x) => x.team === 1)) match['putOut'](b, 'hit');
  assert.equal(match.phase, 'roundEnd');
  assert.equal(match.wall, 0);
  run(match, ROUND_END_SECONDS + READY_SECONDS + 0.1);
  assert.equal(match.phase, 'play');
  assert.equal(match.round, 2);
  assert.equal(match.rush, true);
});

test('your browser stops you at the wall the same way', () => {
  const a = { team: 0 as const, x: 0, z: -2, vx: 0, vz: 0, yaw: 0 };
  for (let i = 0; i < 40; i++) stepMove(a, [0, 1], 5.6, TICK_S, BACK, null, RUSH_WALL);
  assert.ok(Math.abs(a.z + RUSH_WALL) < 1e-9);
  assert.ok(-a.z > LINE_MARGIN);
  const b = { team: 1 as const, x: 0, z: 2, vx: 0, vz: 0, yaw: 0 };
  for (let i = 0; i < 40; i++) stepMove(b, [0, -1], 5.6, TICK_S, BACK, { left: 0.4, dir: 1 }, RUSH_WALL);
  assert.ok(b.z >= RUSH_WALL - 1e-9);
});

test('bots get the same wall: nobody is out for the line in the rush or as it ends', () => {
  for (const size of [2, 3, 4]) {
    for (let seed = 1; seed <= 3; seed++) {
      const match = new Match([], { teamSize: size, roundsToWin: 1, line: 'out' }, seeded(size * 13 + seed));
      const bots = match.bodies.map((b, i) => new Bot(b.id, seeded(size * 50 + seed * 7 + i)));
      let seen = 0;
      let rushEnded = -1;
      for (let i = 0; i < 20 * 30 && !match.finished; i++) {
        for (const bot of bots) bot.think(match);
        match.tick();
        for (const e of match.events) {
          if (e.n <= seen) continue;
          if (e.kind === 'lineLive') rushEnded = match.time;
          if (e.kind === 'line') {
            assert.ok(rushEnded >= 0 && e.time - rushEnded > 1, `${size}v${size}: ${e.who} out for the line at ${e.time}`);
          }
        }
        seen = match.events.at(-1)?.n ?? seen;
        if (match.wall > 0) {
          for (const b of match.bodies) if (!b.out) assert.ok(Math.abs(b.z) >= match.wall - 1e-9, `${b.id} through the wall`);
        }
      }
      assert.ok(rushEnded >= 0, `${size}v${size}: the rush ended`);
    }
  }
});
