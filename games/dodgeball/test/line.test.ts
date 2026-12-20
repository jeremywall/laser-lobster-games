/** The host's "Center line" option (#309): Wall (the default) or Out (the classic rule, with the opening rush). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Player } from '@lobster/game-sdk';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { manifest } from '../src/manifest.ts';
import { stepMove } from '../src/physics.ts';
import { BACK, lineRule, PLAY_SECONDS, READY_SECONDS, RUSH_PUSH_SECONDS, RUSH_SECONDS, RUSH_WALL, TICK_S } from '../src/shared.ts';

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

function playing(options: Partial<MatchOptions> = {}) {
  const match = new Match(people(2), { teamSize: 2, ...options }, seeded(1));
  run(match, READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  return match;
}

function put(match: Match, id: string, x: number, z: number) {
  const b = match.body(id)!;
  Object.assign(b, { x, z, vx: 0, vz: 0, move: [0, 0] });
  return b;
}

const lineOuts = (match: Match) => match.events.filter((e) => e.kind === 'line');

test('the option is a real game option, Wall first (the default), and anything unknown means Wall', () => {
  const option = manifest.options?.find((o) => o.key === 'line');
  assert.ok(option, 'in options');
  assert.equal(option.label, 'Center line');
  assert.deepEqual(option.choices.map((c) => c.value), ['wall', 'out']);
  assert.ok(!manifest.testOptions?.some((o) => o.key === 'line'), 'not a test option');
  assert.equal(lineRule('out'), 'out');
  assert.equal(lineRule('wall'), 'wall');
  assert.equal(lineRule(undefined), 'wall');
  assert.equal(lineRule('banana'), 'wall');
  assert.equal(new Match(people(2), { teamSize: 2 }).line, 'wall');
});

test('on Wall the line is a wall from the countdown on, with no rush and no "Line\'s live"', () => {
  const match = new Match(people(2), { teamSize: 2 }, seeded(1));
  assert.equal(match.wall, RUSH_WALL);
  assert.equal(match.view('p1').line, 'wall');
  run(match, READY_SECONDS + RUSH_SECONDS + RUSH_PUSH_SECONDS + 2);
  assert.equal(match.phase, 'play');
  assert.equal(match.rush, false);
  assert.equal(match.wall, RUSH_WALL);
  assert.ok(!match.events.some((e) => e.kind === 'lineLive'));
  assert.equal(match.view('p1').wall, RUSH_WALL);
});

for (const when of ['at the start', 'mid-round'] as const) {
  test(`on Wall, sprinting at the line ${when} stops you short of it, sliding along, never out`, () => {
    const match = playing();
    if (when === 'mid-round') run(match, 30);
    // Between two line balls, out of reach of both.
    const p1 = put(match, 'p1', 2, -3);
    match.input('p1', 0.3, 1);
    const p2 = put(match, 'p2', -2, 3);
    match.input('p2', 0, -1);
    run(match, 1.5);
    assert.equal(p1.out, false);
    assert.equal(p2.out, false);
    assert.ok(Math.abs(p1.z + RUSH_WALL) < 1e-9, `red stopped at ${p1.z}`);
    assert.ok(Math.abs(p2.z - RUSH_WALL) < 1e-9, `blue stopped at ${p2.z}`);
    assert.ok(p1.x > 2.5, 'slides along the wall');
    assert.equal(lineOuts(match).length, 0);
  });

  test(`on Wall, a dodge roll into the line ${when} stops at it too`, () => {
    const match = playing();
    if (when === 'mid-round') run(match, 30);
    const p1 = put(match, 'p1', 2, -0.4);
    p1.vz = 5.6;
    match.dodge('p1', 1);
    match.input('p1', 1, 1);
    run(match, 0.6);
    assert.equal(p1.out, false);
    assert.ok(p1.z <= -RUSH_WALL + 1e-9, `at ${p1.z}`);
    assert.equal(lineOuts(match).length, 0);
  });
}

test('on Wall, someone somehow over the line is never put out for it', () => {
  const match = playing();
  run(match, 20);
  const p1 = put(match, 'p1', 0, 0.05);
  run(match, 0.2);
  assert.equal(p1.out, false);
  assert.ok(p1.z <= -RUSH_WALL + 1e-9, 'put back on their side');
  assert.equal(lineOuts(match).length, 0);
});

test('on Wall, the line stays a wall in sudden death, with the back walls closing in', () => {
  const match = playing({ playSeconds: 1 });
  match.input('p1', 0, 0);
  run(match, 1.2);
  assert.equal(match.sudden, true);
  run(match, 12);
  assert.ok(match.backLimit < BACK);
  assert.equal(match.wall, RUSH_WALL);
});

test('on Out, crossing the line puts you out after the rush, as before', () => {
  const match = playing({ line: 'out' });
  assert.equal(match.rush, true);
  for (const ball of match.balls) ball.holder = 'fill-1';
  run(match, RUSH_PUSH_SECONDS + 0.3);
  assert.equal(match.wall, 0);
  assert.ok(match.events.some((e) => e.kind === 'lineLive'));
  const p1 = put(match, 'p1', 0, -1);
  match.input('p1', 0, 1);
  run(match, 0.5);
  assert.equal(p1.out, true);
  assert.equal(lineOuts(match).length, 1);
});

test('your browser stops you at the Wall rule\'s wall the same way', () => {
  const b = { team: 0 as const, x: 0, z: -2, vx: 0, vz: 0, yaw: 0 };
  for (let i = 0; i < 40; i++) stepMove(b, [0, 1], 5.6, TICK_S, BACK, null, RUSH_WALL);
  assert.ok(Math.abs(b.z + RUSH_WALL) < 1e-9);
});

test('bots play by either rule: on Wall right up to the line, and never out for it on either', () => {
  for (const line of ['wall', 'out'] as const) {
    let closest = Infinity;
    for (const size of [2, 4]) {
      const match = new Match([], { teamSize: size, roundsToWin: 1, line }, seeded(size * 31));
      const bots = match.bodies.map((b, i) => new Bot(b.id, seeded(size * 70 + i)));
      for (let i = 0; i < 20 * (READY_SECONDS + PLAY_SECONDS) && !match.finished; i++) {
        for (const bot of bots) bot.think(match);
        match.tick();
        if (match.phase !== 'play') continue;
        for (const b of match.bodies) {
          if (b.out) continue;
          closest = Math.min(closest, Math.abs(b.z));
          if (line === 'wall') assert.ok(Math.abs(b.z) >= RUSH_WALL - 1e-9, `${b.id} through the wall`);
        }
      }
      assert.equal(lineOuts(match).length, 0, `${line} ${size}v${size}: no line outs`);
      assert.ok([...match.stats.values()].some((s) => s.hits > 0), `${line} ${size}v${size}: someone was hit`);
    }
    if (line === 'wall') assert.ok(closest < RUSH_WALL + 0.05, `bots go right up to the wall (closest ${closest})`);
  }
});
