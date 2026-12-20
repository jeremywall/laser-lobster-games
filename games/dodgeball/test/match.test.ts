import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Player } from '@lobster/game-sdk';
import { aimThrow, chargeOf, FAST_SPEED, pickTarget, QUICK_SPEED } from '../src/aim.ts';
import { advance, BALL_RADIUS, ballAt, nextEvent, posAt, restAt, seg } from '../src/ball.ts';
import { Bot } from '../src/bot.ts';
import { CATCH_COOLDOWN, CATCH_GRACE, CATCH_WINDOW, Match } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { stepMove } from '../src/physics.ts';
import {
  BACK, PLAY_SECONDS, READY_SECONDS, ROUND_END_SECONDS, SHORT_PLAY_SECONDS, STALL_GRACE, STALL_WARN, SUDDEN_DEPTH,
  SUDDEN_SECONDS, TICK_S,
} from '../src/shared.ts';
import type { Seg, Vec3 } from '../src/shared.ts';
import { makeTeams, teamSize } from '../src/teams.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const people = (n: number, bots = 0): Player[] => [
  ...Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: `#00000${i}` })),
  ...Array.from({ length: bots }, (_, i) => ({ id: `bot-${i + 1}`, name: `B${i + 1}`, color: `#11111${i}`, isBot: true })),
];

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds / TICK_S); i++) match.tick();
}

/**
 * A 2v2 just after the start, with nobody moving: p1 and fill-1 on Red (z < 0), p2 and fill-2 on
 * Blue. The balls are moved out of the way, against the side wall. The opening rush is off unless
 * asked for (it has its own tests, in rush.test.ts).
 */
function started(options: Partial<MatchOptions> = {}, seed = 1) {
  const match = new Match(people(2), { teamSize: 2, rush: false, line: 'out', ...options }, seeded(seed));
  run(match, READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  match.balls.forEach((b, i) => { b.seg = restAt(6.2, -BACK + 1 + i * 0.4, match.time); });
  for (const b of match.bodies) put(match, b.id, b.x, b.z);
  return match;
}

function put(match: Match, id: string, x: number, z: number) {
  const b = match.body(id)!;
  Object.assign(b, { x, z, vx: 0, vz: 0, move: [0, 0] });
  return b;
}

/** Gives `id` a ball (the first free one). */
function give(match: Match, id: string) {
  const b = match.body(id)!;
  const ball = match.balls.find((x) => x.holder === null)!;
  ball.holder = id;
  ball.live = false;
  b.ball = ball.id;
  return ball;
}

/** Throws a ball at (x, y, z) from `from`, live, by `by`, now. */
function throwAt(match: Match, by: string, from: Vec3, to: Vec3, speed = 15) {
  const ball = match.balls.find((x) => x.holder === null && x.stuck === null)!;
  const thrower = match.body(by)!;
  const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const t = d / speed;
  const vy = (to[1] - from[1]) / t + (13 * t) / 2;
  ball.seg = seg(from, [((to[0] - from[0]) / d) * speed, vy, ((to[2] - from[2]) / d) * speed], match.time, 'air');
  ball.live = true;
  ball.thrower = by;
  ball.team = thrower.team;
  ball.thrownAt = match.time;
  ball.near = new Set();
  return ball;
}

test('people are spread evenly across the teams in lobby order, and bots fill the rest', () => {
  for (const size of [2, 3, 4]) {
    for (let n = 1; n <= size * 2; n++) {
      const roster = makeTeams(people(n), size);
      assert.equal(roster.length, size * 2);
      assert.equal(roster.filter((r) => r.team === 0).length, size);
      const red = roster.filter((r) => r.team === 0 && !r.bot).length;
      const blue = roster.filter((r) => r.team === 1 && !r.bot).length;
      assert.ok(Math.abs(red - blue) <= 1, `${n} people at ${size}v${size}`);
      assert.equal(roster.find((r) => r.id === 'p1')!.team, 0);
      if (n > 1) assert.equal(roster.find((r) => r.id === 'p2')!.team, 1);
      assert.equal(new Set(roster.map((r) => r.id)).size, size * 2);
    }
  }
  const roster = makeTeams(people(1, 2), 2);
  assert.deepEqual(roster.filter((r) => r.bot).map((r) => r.id).slice(0, 2), ['bot-1', 'bot-2']);
  assert.equal(teamSize('3'), 3);
  assert.equal(teamSize('4'), 4);
  assert.equal(teamSize('9'), 2);
  assert.equal(teamSize(undefined), 2);
});

test('a round starts with teams at their back walls and six balls on the center line', () => {
  const match = new Match(people(3), { teamSize: 3 }, seeded(1));
  assert.equal(match.phase, 'ready');
  assert.equal(match.balls.length, 6);
  for (const b of match.balls) assert.equal(b.seg.p[2], 0);
  for (const b of match.bodies) assert.ok(Math.abs(b.z) > BACK - 2 && Math.sign(b.z) === (b.team === 0 ? -1 : 1));
  // Nobody moves during the countdown.
  match.input('p1', 0, 1);
  run(match, 1);
  assert.ok(match.body('p1')!.z < -BACK + 2);
  run(match, READY_SECONDS);
  assert.equal(match.phase, 'play');
  assert.ok(match.events.some((e) => e.kind === 'start'));
});

test('the test option starts every player holding a ball', () => {
  const match = new Match(people(1), { teamSize: 4, startHolding: true }, seeded(1));
  assert.equal(match.balls.length, 8);
  for (const b of match.bodies) assert.notEqual(b.ball, null);
});

test('balls fly, bounce off the floor and walls, roll and stop, the same from any starting point', () => {
  const s = seg([0, 1.5, -5], [3, 4, 12], 0, 'air');
  let now: Seg = s;
  let kinds = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const e = nextEvent(now);
    if (!e) break;
    kinds.add(e.kind);
    assert.ok(e.t >= now.t0);
    now = e.seg;
  }
  assert.equal(now.mode, 'rest');
  assert.ok(kinds.has('floor') && kinds.has('wall') && kinds.has('stop'));
  // Always inside the gym and never below the floor.
  for (let t = 0; t < 8; t += 0.01) {
    const p = ballAt(s, t);
    assert.ok(p[1] >= BALL_RADIUS - 1e-6, `y ${p[1]} at ${t}`);
    assert.ok(Math.abs(p[2]) <= BACK, `z ${p[2]} at ${t}`);
  }
  // A browser picking up from any later segment lands on the same path.
  const mid = advance(s, 1.2);
  for (const t of [1.3, 2, 3.5, 6]) assert.deepEqual(ballAt(mid, t), ballAt(s, t));
  kinds = new Set();
});

test('throws: quick or charged, locked onto the opponent nearest the aim, or auto-aimed at the nearest in front', () => {
  assert.equal(chargeOf(0.05), 0);
  assert.equal(chargeOf(0.3), 0.5);
  assert.equal(chargeOf(2), 1);
  const me = { id: 'a', team: 0 as const, x: 0, z: -5, yaw: 0 };
  const them = [
    { id: 'b', team: 1 as const, x: -3, z: 4, vx: 0, vz: 0, act: 'none' as const, ducking: false, out: false },
    { id: 'c', team: 1 as const, x: 2, z: 2, vx: 0, vz: 0, act: 'none' as const, ducking: false, out: false },
    { id: 'd', team: 0 as const, x: 0, z: -2, vx: 0, vz: 0, act: 'none' as const, ducking: false, out: false },
  ];
  assert.equal(pickTarget(me, null, them)?.id, 'c');
  assert.equal(pickTarget(me, Math.atan2(-3, 9) + 0.1, them)?.id, 'b');
  assert.equal(pickTarget(me, -Math.PI / 2, them), undefined);
  // The ball gets there: a fastball sooner than a quick throw.
  for (const charge of [0, 1]) {
    const shot = aimThrow(me, null, charge, them);
    const speed = Math.hypot(shot.v[0], shot.v[2]);
    assert.ok(Math.abs(speed - (charge ? FAST_SPEED : QUICK_SPEED)) < 1e-6);
    const t = Math.hypot(2 - shot.from[0], 2 - shot.from[2]) / speed;
    const p = posAt(seg(shot.from, shot.v, 0, 'air'), t);
    assert.ok(Math.hypot(p[0] - 2, p[2] - 2) < 0.05);
    assert.ok(p[1] > 0.8 && p[1] < 1.3, `chest height, ${p[1]}`);
  }
});

test('a live ball hitting an opponent puts them out', () => {
  const match = started();
  put(match, 'p1', 0, -4);
  put(match, 'p2', 0, 4);
  const ball = throwAt(match, 'p1', [0, 1.5, -3.5], [0, 1.0, 4]);
  run(match, 1);
  assert.equal(match.body('p2')!.out, true);
  assert.deepEqual(match.outQueue[1], ['p2']);
  assert.equal(match.stats.get('p1')!.hits, 1);
  assert.equal(ball.live, false);
  const hit = match.events.find((e) => e.kind === 'hit')!;
  assert.equal(hit.who, 'p2');
  assert.equal(hit.by, 'p1');
});

test("a dead ball, a teammate's ball and a head-height hit don't put anyone out", () => {
  // Bounced first.
  let match = started();
  put(match, 'p2', 0, 4);
  throwAt(match, 'p1', [0, 1.5, -3.5], [0, 0, 1]);
  run(match, 1.5);
  assert.equal(match.body('p2')!.out, false);

  // A teammate's.
  match = started();
  put(match, 'p1', 0, -6);
  put(match, 'fill-1', 0, -2);
  throwAt(match, 'p1', [0, 1.5, -5.5], [0, 1, -2]);
  run(match, 1);
  assert.equal(match.body('fill-1')!.out, false);

  // Over the shoulders.
  match = started();
  put(match, 'p2', 0, 4);
  throwAt(match, 'p1', [0, 1.6, -3.5], [0, 1.65, 4], 22);
  run(match, 1);
  assert.equal(match.body('p2')!.out, false);
  assert.ok(match.events.some((e) => e.kind === 'high' && e.who === 'p2'));

  // Ducking under a throw at standing chest height: it sails over.
  match = started();
  put(match, 'p2', 0, 4);
  match.duck('p2', true);
  throwAt(match, 'p1', [0, 1.5, -3.5], [0, 1.25, 4], 22);
  run(match, 1);
  assert.equal(match.body('p2')!.out, false);
});

test('a catch puts the thrower out and brings back the teammate who went out first', () => {
  const match = started();
  put(match, 'p1', 0, -4);
  put(match, 'p2', 0, 4);
  // Blue's fill-2 went out first.
  const filler = match.body('fill-2')!;
  match['putOut'](filler, 'hit');
  assert.deepEqual(match.outQueue[1], ['fill-2']);
  throwAt(match, 'p1', [0, 1.5, -3.5], [0, 1.0, 4]);
  // Pressed just before it arrives (about 0.5 s away at 15 a second).
  run(match, 0.35);
  match.catchPress('p2');
  run(match, 0.6);
  assert.equal(match.body('p2')!.out, false);
  assert.notEqual(match.body('p2')!.ball, null);
  assert.equal(match.body('p1')!.out, true);
  assert.equal(filler.out, false);
  assert.ok(filler.z > BACK - 2, 'back in at the back wall');
  assert.equal(match.stats.get('p2')!.catches, 1);
  assert.ok(match.events.some((e) => e.kind === 'catch' && e.who === 'p2' && e.by === 'p1'));
  assert.ok(match.events.some((e) => e.kind === 'back' && e.who === 'fill-2'));
});

test('the catch window: too early leaves you open, and you must wait before trying again', () => {
  const match = started();
  put(match, 'p1', 0, -4);
  put(match, 'p2', 0, 4);
  match.catchPress('p2');
  const pressed = match.body('p2')!.catchReady;
  // Too early: the window closes before the ball comes.
  run(match, CATCH_WINDOW + 0.05);
  assert.equal(match.body('p2')!.act, 'fumble');
  throwAt(match, 'p1', [0, 1.5, -3.5], [0, 1.0, 4], 20);
  match.catchPress('p2');
  assert.equal(match.body('p2')!.catchReady, pressed, 'a second press in the cooldown does nothing');
  run(match, 0.6);
  assert.equal(match.body('p2')!.out, true);
  assert.equal(match.body('p1')!.out, false);
  assert.ok(Math.abs(pressed - (CATCH_WINDOW + CATCH_COOLDOWN) - (READY_SECONDS + 0.05)) < 0.06);
});

test('a catch press arriving just after the ball (within the lag grace) still catches it', () => {
  const match = started();
  put(match, 'p1', 0, -4);
  put(match, 'p2', 0, 4);
  const ball = throwAt(match, 'p1', [0, 1.5, -3.5], [0, 1.0, 4], 20);
  for (let i = 0; i < 40 && ball.stuck === null; i++) match.tick();
  assert.equal(ball.stuck, 'p2');
  assert.ok(CATCH_GRACE >= TICK_S);
  match.catchPress('p2');
  assert.equal(match.body('p2')!.ball, ball.id);
  assert.equal(match.body('p1')!.out, true);
});

test('holding a ball halves the catch window', () => {
  const match = started();
  const p2 = match.body('p2')!;
  assert.equal(match.windowOf(p2), CATCH_WINDOW);
  give(match, 'p2');
  assert.equal(match.windowOf(p2), CATCH_WINDOW / 2);
  // Pressed 0.25 s before it arrives: in time empty-handed, too early holding a ball.
  put(match, 'p1', 0, -4);
  put(match, 'p2', 0, 4);
  p2.yaw = Math.PI / 2;
  // Past the body's middle on the side away from the held ball.
  throwAt(match, 'p1', [0, 1.5, -3.5], [-0.25, 1.0, 4], 15);
  run(match, 0.25);
  match.catchPress('p2');
  run(match, 0.8);
  assert.equal(p2.out, true);
});

test('a held ball deflects a throw: knocked away, but safe', () => {
  const match = started();
  put(match, 'p1', 0, -4);
  const p2 = put(match, 'p2', 0, 4);
  p2.yaw = Math.PI;
  const held = give(match, 'p2');
  // At the held ball, in front of the chest.
  const [hx, hy, hz] = match.heldPos(p2);
  throwAt(match, 'p1', [0, 1.5, -3.5], [hx, hy, hz], 20);
  run(match, 1);
  assert.equal(p2.out, false);
  assert.equal(p2.ball, null);
  assert.equal(held.holder, null);
  assert.ok(match.events.some((e) => e.kind === 'deflect' && e.who === 'p2'));
});

test('on the Out rule, touching or crossing the center line puts you out', () => {
  const match = started();
  put(match, 'p1', 0, -1);
  match.input('p1', 0, 1);
  run(match, 0.5);
  assert.equal(match.body('p1')!.out, true);
  assert.ok(match.events.some((e) => e.kind === 'line' && e.who === 'p1'));
  // Bots and people alike: Blue too.
  put(match, 'p2', 0, 0.1);
  run(match, 0.1);
  assert.equal(match.body('p2')!.out, true);
});

test('a team all out loses the round, and the best of 5 goes to the first to win 3', () => {
  const match = started();
  for (let round = 1; round <= 3; round++) {
    assert.equal(match.round, round);
    for (const b of match.bodies.filter((x) => x.team === 1)) match['putOut'](b, 'hit');
    assert.equal(match.phase, 'roundEnd');
    assert.equal(match.roundWinner, 0);
    assert.deepEqual(match.wins, [round, 0]);
    run(match, ROUND_END_SECONDS + 0.05);
    if (round < 3) {
      assert.equal(match.phase, 'ready');
      assert.ok(match.bodies.every((b) => !b.out), 'everyone is back in');
      run(match, READY_SECONDS + 0.05);
    }
  }
  assert.equal(match.phase, 'done');
  assert.equal(match.winner, 0);
  assert.deepEqual(match.winnerIds(), ['p1']);

  const one = started({ roundsToWin: 1 });
  for (const b of one.bodies.filter((x) => x.team === 0)) one['putOut'](b, 'hit');
  run(one, ROUND_END_SECONDS + 0.05);
  assert.equal(one.phase, 'done');
  assert.equal(one.winner, 1);
});

test('the last player standing on the winning team is a comeback', () => {
  const match = started();
  match['putOut'](match.body('fill-1')!, 'hit');
  for (const b of match.bodies.filter((x) => x.team === 1)) match['putOut'](b, 'hit');
  assert.equal(match.stats.get('p1')!.lastStanding, 1);
  assert.ok(match.events.some((e) => e.kind === 'comeback' && e.who === 'p1'));
});

test("time's up: the team with more players in wins, and a tie goes to sudden death on a shrinking court", () => {
  let match = started({ playSeconds: SHORT_PLAY_SECONDS });
  match['putOut'](match.body('fill-2')!, 'hit');
  run(match, SHORT_PLAY_SECONDS);
  assert.equal(match.phase, 'roundEnd');
  assert.equal(match.roundWinner, 0);

  match = started();
  run(match, PLAY_SECONDS - 0.5);
  assert.equal(match.phase, 'play');
  assert.equal(match.sudden, false);
  run(match, 1);
  assert.equal(match.sudden, true);
  assert.equal(match.phase, 'play');
  run(match, SUDDEN_SECONDS / 2);
  assert.ok(match.backLimit < BACK && match.backLimit > SUDDEN_DEPTH);
  // Players are pushed in by the closing walls.
  const p2 = match.body('p2')!;
  assert.ok(p2.z <= match.backLimit);
  run(match, SUDDEN_SECONDS);
  assert.equal(match.backLimit, SUDDEN_DEPTH);
  // The first team to lose a player loses the round, even with players left.
  match['putOut'](p2, 'hit');
  assert.equal(match.phase, 'roundEnd');
  assert.equal(match.roundWinner, 0);
});

test('stalling: a whistle after 8 s holding without throwing, and the balls drop 2 s later', () => {
  const match = started();
  give(match, 'p1');
  run(match, STALL_WARN - 0.2);
  assert.ok(!match.events.some((e) => e.kind === 'stallWarn'));
  run(match, 0.3);
  assert.ok(match.events.some((e) => e.kind === 'stallWarn' && e.team === 0));
  assert.notEqual(match.body('p1')!.ball, null);
  run(match, STALL_GRACE);
  assert.equal(match.body('p1')!.ball, null);
  assert.ok(match.events.some((e) => e.kind === 'stall' && e.team === 0));
  assert.equal(match.stall[0], 0);

  // Throwing resets the team's clock.
  const again = started();
  give(again, 'p1');
  run(again, STALL_WARN - 1);
  again.throwStart('p1');
  again.throwRelease('p1', 0, null);
  assert.equal(again.stall[0], 0);
});

test('a throw from the browser: hold to charge, and the server never counts more hold than it saw', () => {
  const match = started();
  give(match, 'p1');
  put(match, 'p1', 0, -4);
  match.throwStart('p1');
  run(match, 0.1);
  match.throwRelease('p1', 5, null);
  const ball = match.balls.find((b) => b.thrower === 'p1')!;
  assert.equal(ball.live, true);
  assert.equal(ball.fast, false, 'a 5 s hold after 0.1 s counts as about 0.35 s');
  assert.ok(match.events.some((e) => e.kind === 'throw' && e.who === 'p1'));
});

test('walking over a dead ball picks it up', () => {
  const match = started();
  const ball = match.balls[0]!;
  ball.seg = restAt(1, -3, match.time);
  put(match, 'p1', 1.3, -3);
  run(match, 0.1);
  assert.equal(ball.holder, 'p1');
});

test('dodging moves you sideways fast, then needs a rest', () => {
  const match = started();
  const p1 = put(match, 'p1', 0, -4);
  match.dodge('p1', 1);
  run(match, 0.4);
  assert.ok(p1.x > 2.5, `dove to ${p1.x}`);
  const x = p1.x;
  match.dodge('p1', -1);
  run(match, 0.2);
  assert.ok(p1.x >= x, 'no second dodge yet: just sliding to a stop');
});

test('your browser moves you the same way as the server', () => {
  const a = { team: 0 as const, x: 0, z: -5, vx: 0, vz: 0, yaw: 0 };
  const b = { ...a };
  for (let i = 0; i < 20; i++) stepMove(a, [1, 0.5], 5, TICK_S, BACK);
  for (let i = 0; i < 20; i++) stepMove(b, [1, 0.5], 5, TICK_S, BACK);
  assert.deepEqual(a, b);
  // The walls stop you; without a wall, the center line doesn't.
  for (let i = 0; i < 100; i++) stepMove(a, [0, 1], 5, TICK_S, BACK);
  assert.ok(a.z > 0);
});

test('bots play whole matches at every size and on both line rules without getting stuck, and knock each other out', () => {
  for (const line of ['out', 'wall'] as const) for (const size of [2, 3, 4]) {
    const match = new Match(people(0, 0), { teamSize: size, line }, seeded(size * 7));
    const bots = match.bodies.map((b, i) => new Bot(b.id, seeded(size * 100 + i)));
    let ticks = 0;
    const still = new Map<string, number>();
    while (!match.finished && ticks < 20 * 60 * 15) {
      for (const bot of bots) bot.think(match);
      match.tick();
      ticks++;
      if (match.phase === 'play') {
        for (const b of match.bodies) {
          if (b.out) continue;
          const moving = Math.hypot(b.vx, b.vz) > 0.1 || b.act !== 'none';
          still.set(b.id, moving ? 0 : (still.get(b.id) ?? 0) + 1);
          assert.ok((still.get(b.id) ?? 0) < 20 * 6, `${b.id} stood still 6 s`);
        }
      }
    }
    assert.ok(match.finished, `${line} ${size}v${size} finished`);
    assert.ok(Math.max(...match.wins) === 3);
    const hits = [...match.stats.values()].reduce((n, s) => n + s.hits, 0);
    const lines = match.events.filter((e) => e.kind === 'line').length;
    assert.ok(hits >= 3, `${line} ${size}v${size}: ${hits} knock-outs`);
    assert.equal(lines, 0, 'bots never cross the line');
  }
});

test("bots that never throw don't", () => {
  const match = new Match(people(1), { teamSize: 2, botsThrow: false }, seeded(3));
  const bots = match.bodies.map((b, i) => new Bot(b.id, seeded(40 + i)));
  for (let i = 0; i < 20 * 40; i++) {
    for (const bot of bots) bot.think(match);
    match.tick();
  }
  assert.ok(!match.events.some((e) => e.kind === 'throw' && e.who !== 'p1'));
});
