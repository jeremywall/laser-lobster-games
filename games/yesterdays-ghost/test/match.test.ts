import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext, Player } from '@lobster/game-sdk';
import { cuesFor } from '../src/cues.ts';
import { DOWN, momentAt, pack, RunPost, unpack } from '../src/ghosts.ts';
import type { Run } from '../src/ghosts.ts';
import type { Spot } from '../src/house.ts';
import { manifest } from '../src/manifest.ts';
import { MANSION_IDS, mansions, SMALL } from '../src/mansions.ts';
import { Match } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { game } from '../src/server.ts';
import { DT, roundsFor, TICK_MS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import {
  CARRY_MOST, CARRY_SLOWS, DASH_REACH, DASH_SECONDS, DASH_SPEED, DASH_WAIT, DOWN_SECONDS, DROP_WAIT, FIRST_READY_SECONDS, HARMLESS_SECONDS, OVER_SECONDS,
  READY_SECONDS, REPLAY_SECONDS, REWIND_SECONDS, ROUND_SECONDS, SAFE_SECONDS, SCORES_SECONDS, WALK_SPEED,
} from '../src/tuning.ts';

const { doors } = mansions.creaky;
/** The spots in here are Creaky Manor's. */
const start = (ids: string[], options: MatchOptions = {}) => new Match(ids, { mansion: 'creaky', ...options });

function run(match: Match, seconds: number, each?: () => void) {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    match.madeAt += TICK_MS;
    each?.();
    match.tick();
  }
}
/** Runs until this phase of this round starts. */
function until(match: Match, phase: string, round = match.round, each?: () => void) {
  for (let i = 0; i < 20_000 && !(match.phase === phase && match.round === round); i++) run(match, DT, each);
  assert.equal(match.phase, phase);
  assert.equal(match.round, round);
}
/** A match in play, with no treasure about. */
function playing(ids: string[], options = {}) {
  const match = start(ids, options);
  run(match, FIRST_READY_SECONDS);
  assert.equal(match.phase, 'play');
  match.treasure = [];
  return match;
}
const of = (match: Match, id: string) => match.find(id)!;
/** Puts someone somewhere, as if they'd been there a while. */
const put = (match: Match, id: string, { x, z }: Spot) => Object.assign(of(match, id), { x, z, past: [{ x, z }] });
let lastId = 1000;
const piece = (at: Spot, worth = 1) => ({ ...at, worth, id: ++lastId, freeAt: 0 });
const give = (match: Match, id: string, ...worths: number[]) => { of(match, id).carrying = worths.map((w) => piece({ x: 0, z: 0 }, w)); };
const near = (a: number, b: number, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);

/** Open floor in the greenhouse, and nobody's door with two players. */
const FLOOR = { x: -8, z: 5.3 };
/** A spot this far from there. */
const spot = (x: number, z = 0): Spot => ({ x: FLOOR.x + x, z: FLOOR.z + z });

/** A made-up run for a ghost: it walks back and forth across that floor for the whole round. */
function patrol(owner: string, at: (tick: number) => Spot & { state?: number }): Run {
  const ticks = Array.from({ length: ROUND_SECONDS / DT + 1 }, (_, i) => at(i));
  return {
    id: 900 + lastId++, owner, round: 0, x: ticks.map((t) => Math.round(t.x * 100)), z: ticks.map((t) => Math.round(t.z * 100)),
    yaw: ticks.map(() => 0), state: ticks.map((t) => t.state ?? 0), uses: [],
  };
}
const pacing = (tick: number) => spot(Math.sin(tick * 0.15) * 1.5);

// --- Ghosts ---

test('a ghost repeats its run exactly, tick for tick, whatever living players do', () => {
  const match = playing(['a', 'b'], { rounds: 3 });
  const path: { a: Spot; b: Spot }[] = [];
  let turn = 0;
  const wander = () => {
    turn += 0.13;
    match.steer('a', Math.sin(turn), Math.cos(turn * 0.7), 1);
    match.steer('b', Math.cos(turn * 1.3), Math.sin(turn), 1);
    if (Math.random() < 0.02) match.dash('a', 1, 0);
  };
  until(match, 'rewind', 1, () => {
    if (match.phase === 'play') path.push({ a: { ...of(match, 'a') }, b: { ...of(match, 'b') } });
    wander();
  });
  assert.equal(match.runs.length, 2);
  const before = structuredClone(match.runs);
  assert.equal(before[0]!.x.length, ROUND_SECONDS / DT + 1);
  path.forEach((was, tick) => {
    for (const [i, id] of (['a', 'b'] as const).entries()) {
      const ghost = momentAt(before[i]!, tick)!;
      near(ghost.x, was[id].x, 0.0051);
      near(ghost.z, was[id].z, 0.0051);
    }
  });
  until(match, 'play', 2);
  assert.deepEqual(match.ghosts.map((g) => g.owner), ['a', 'b']);
  until(match, 'play', 3, wander);
  // Nothing anybody did changed the first round's runs, and they start again from the first tick.
  assert.deepEqual(match.runs.slice(0, 2), before);
  assert.equal(match.played, 0);
  assert.equal(match.ghosts.length, 4);
});

test('browsers get exactly the path the server replays', () => {
  const match = playing(['a', 'b']);
  let turn = 0;
  until(match, 'rewind', 1, () => match.steer('a', Math.sin((turn += 0.2)), Math.cos(turn * 0.3), 1));
  for (const r of match.runs) assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(r, '#fff')))), r);
});

test('each browser is sent each run once, and again if it asks', () => {
  const match = playing(['a', 'b']);
  const post = new RunPost(new Map([['a', '#123456']]));
  assert.equal(post.take('a', match.finishedRuns), undefined);
  assert.equal(match.view().runs, 0);
  until(match, 'rewind', 1);
  assert.equal(match.view().runs, 2);
  assert.deepEqual(post.take('a', match.finishedRuns)?.map((p) => [p.id, p.color]), [[1, '#123456'], [2, '#ffffff']]);
  assert.equal(post.take('a', match.finishedRuns), undefined);
  assert.equal(post.take('b', match.finishedRuns)?.length, 2);
  post.has('a', 1);
  assert.deepEqual(post.take('a', match.finishedRuns)?.map((p) => p.id), [2]);
  post.has('a', 0);
  assert.equal(post.take('a', match.finishedRuns)?.length, 2);
});

test('a rival’s moving ghost knocks you down and you drop everything, and your own doesn’t', () => {
  const match = playing(['a', 'b']);
  match.ghosts = [patrol('a', pacing)];
  put(match, 'a', FLOOR);
  give(match, 'a', 1, 3);
  run(match, 10);
  assert.equal(of(match, 'a').downs, 0);
  assert.equal(of(match, 'a').carrying.length, 2);

  put(match, 'b', spot(0, 0.3));
  give(match, 'b', 1, 1, 3);
  while (of(match, 'b').downs === 0) run(match, DT);
  assert.equal(of(match, 'b').downs, 1);
  assert.equal(of(match, 'b').carrying.length, 0);
  assert.equal(of(match, 'b').score, 0);
  const pieces = [...match.treasure, ...of(match, 'a').carrying];
  assert.deepEqual(pieces.map((t) => t.worth).sort(), [1, 1, 1, 3, 3], 'nothing is lost');
});

test('you lie there for 1 second, and then you’re safe for 2', () => {
  const match = playing(['a', 'b']);
  match.ghosts = [patrol('a', pacing)];
  run(match, HARMLESS_SECONDS);
  put(match, 'b', FLOOR);
  const b = of(match, 'b');
  while (b.downs === 0) run(match, DT);
  let down = 0;
  let safe = 0;
  while (b.downs === 1) {
    match.steer('b', 0, 1, 1);
    const at = { x: b.x, z: b.z };
    run(match, DT);
    if (b.downs > 1) break;
    if (match.isDown(b)) {
      assert.deepEqual({ x: b.x, z: b.z }, at, 'no moving while down');
      down++;
    } else if (match.isSafe(b)) {
      put(match, 'b', FLOOR); // Right in the ghost's way.
      safe++;
    } else {
      put(match, 'b', FLOOR);
    }
  }
  near(down * DT, DOWN_SECONDS, DT + 1e-6);
  near(safe * DT, SAFE_SECONDS, DT + 1e-6);
  assert.equal(b.downs, 2, 'and after that it can happen again');
});

test('a dash can’t knock treasure off someone who’s safe', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', spot(-1.5));
  put(match, 'b', FLOOR);
  give(match, 'b', 1, 1);
  of(match, 'b').safeUntil = match.now + 1;
  match.dash('a', 1, 0);
  run(match, 0.5);
  assert.equal(of(match, 'b').bumps, 0);
  assert.equal(of(match, 'b').carrying.length, 2);
});

test('a ghost that’s standing still or lying down can’t knock anyone down', () => {
  for (const at of [() => ({ ...FLOOR }), (tick: number) => ({ ...pacing(tick), state: DOWN })]) {
    const match = playing(['a', 'b']);
    match.ghosts = [patrol('a', at)];
    put(match, 'b', FLOOR);
    run(match, 6);
    assert.equal(of(match, 'b').downs, 0);
  }
});

test('ghosts can’t knock anyone down in the first 2 seconds', () => {
  const match = playing(['a', 'b']);
  match.ghosts = [patrol('a', pacing)];
  put(match, 'b', FLOOR);
  run(match, HARMLESS_SECONDS - DT);
  assert.equal(of(match, 'b').downs, 0);
  run(match, 2);
  assert.equal(of(match, 'b').downs, 1);
});

test('being knocked down is in the run, so your ghost lies there too', () => {
  const match = playing(['a', 'b']);
  match.ghosts = [patrol('a', pacing)];
  put(match, 'b', FLOOR);
  run(match, 5);
  const states = of(match, 'b').run!.state;
  assert.equal(states.filter((s) => s === DOWN).length, DOWN_SECONDS / DT);
});

test('ghosts never pick up treasure or score', () => {
  const match = playing(['a', 'b']);
  match.ghosts = [patrol('a', pacing)];
  match.treasure = [piece(FLOOR)];
  run(match, 5);
  assert.equal(match.treasure.length, 1);
  assert.equal(of(match, 'a').score, 0);
});

test('with 4 players every ghost stays; with 5 only each player’s last three do, with a warning', () => {
  const four = start(['a', 'b', 'c', 'd']);
  until(four, 'scores', 4);
  assert.deepEqual(four.view().fading, []);
  until(four, 'play', 5);
  assert.equal(four.ghosts.length, 16);

  const five = start(['a', 'b', 'c', 'd', 'e']);
  until(five, 'scores', 3);
  assert.deepEqual(five.view().fading, []);
  until(five, 'play', 4);
  assert.equal(five.ghosts.length, 15);
  until(five, 'scores', 4);
  assert.deepEqual(five.view().fading, [1, 2, 3, 4, 5], 'everyone’s first one');
  until(five, 'play', 5);
  assert.equal(five.ghosts.length, 15);
  assert.ok(five.ghosts.every((g) => g.round >= 2));
  assert.deepEqual(five.view().fading, []);
});

test('if someone leaves, their ghosts stay to the end', () => {
  const match = start(['a', 'b', 'c', 'd', 'e']);
  until(match, 'play', 3);
  run(match, 10);
  match.leave('e');
  assert.equal(match.players.length, 4);
  assert.equal(match.ghosts.filter((g) => g.owner === 'e').length, 2);
  until(match, 'play', 5);
  // Their last three: two whole runs, and the one they left partway through, which just ends.
  const theirs = match.ghosts.filter((g) => g.owner === 'e');
  assert.deepEqual(theirs.map((g) => g.round), [1, 2, 3]);
  assert.equal(momentAt(theirs[2]!, 11 / DT), null);
  assert.ok(match.ghosts.filter((g) => g.owner === 'a').every((g) => g.round >= 2));
  until(match, 'over', 5);
  assert.ok(!match.winners.includes('e'));
});

// --- Treasure ---

test('you pick up treasure by walking over it, up to three pieces', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', FLOOR);
  match.treasure = [0, 0.1, 0.2, 0.3].map((x) => piece(spot(x)));
  run(match, 1);
  assert.equal(of(match, 'a').carrying.length, CARRY_MOST);
  assert.equal(match.treasure.length, 1);
});

test('each piece slows you down', () => {
  const speeds = [0, 1, 2, 3].map((n) => {
    const match = playing(['a', 'b']);
    put(match, 'a', spot(-3));
    give(match, 'a', ...Array<number>(n).fill(1));
    match.steer('a', 1, 0, 1);
    run(match, 1);
    return of(match, 'a').x - spot(-3).x;
  });
  speeds.forEach((s, n) => near(s, WALK_SPEED * (1 - CARRY_SLOWS * n), 1e-6));
});

test('treasure scores at your own door, and nobody else’s', () => {
  const match = playing(['a', 'b']);
  const [a, b] = [of(match, 'a'), of(match, 'b')];
  give(match, 'a', 1, 3);
  put(match, 'a', doors[b.door]!);
  run(match, 1);
  assert.equal(a.score, 0);
  assert.equal(a.carrying.length, 2);
  put(match, 'a', doors[a.door]!);
  run(match, DT);
  assert.equal(a.score, 4);
  assert.equal(a.gained, 4);
  assert.equal(a.carrying.length, 0);
});

test('anything still carried when time runs out is lost', () => {
  const match = playing(['a', 'b']);
  run(match, ROUND_SECONDS - DT * 2);
  put(match, 'a', FLOOR);
  give(match, 'a', 3, 3);
  run(match, DT * 2);
  assert.equal(match.phase, 'rewind');
  assert.equal(of(match, 'a').score, 0);
  assert.equal(of(match, 'a').carrying.length, 0);
});

// --- Dashing ---

test('dashing into a rival knocks loose exactly one piece, and both keep going', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', spot(-2));
  put(match, 'b', spot(-0.8));
  give(match, 'b', 3, 1, 1);
  give(match, 'a', 1, 1, 1); // Full, so they can't take it.
  match.steer('b', 1, 0, 1);
  match.dash('a', 1, 0);
  run(match, DASH_SECONDS);
  const b = of(match, 'b');
  assert.equal(b.bumps, 1);
  assert.equal(b.downs, 0);
  assert.equal(b.carrying.length, 2);
  assert.equal(match.treasure.length, 1);
  assert.ok(b.x > spot(-0.8).x + WALK_SPEED * DASH_SECONDS * 0.6, 'still running');
  near(of(match, 'a').x, spot(-2).x + DASH_SPEED * DASH_SECONDS, 1e-6);
  assert.equal(of(match, 'a').carrying.length, 3);
});

test('a loose piece can’t be picked straight back up', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', spot(-1.5));
  put(match, 'b', FLOOR);
  give(match, 'b', 1);
  match.dash('a', 1, 0);
  while (of(match, 'b').bumps === 0) run(match, DT);
  const [loose] = match.treasure;
  put(match, 'b', loose!);
  run(match, DROP_WAIT - DT);
  assert.equal(of(match, 'b').carrying.length, 0);
  run(match, DT * 2);
  assert.equal(of(match, 'a').carrying.length + of(match, 'b').carrying.length, 1);
});

test('walking into each other does nothing, and there’s a wait between dashes', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', spot(-1.5));
  put(match, 'b', FLOOR);
  give(match, 'b', 1, 1, 1);
  match.steer('a', 1, 0, 1);
  run(match, 0.5);
  near(of(match, 'a').x, spot(-1.5).x + WALK_SPEED * 0.5);
  assert.equal(of(match, 'b').x, FLOOR.x);
  assert.equal(of(match, 'b').carrying.length, 3);
  match.dash('a', 0, 1);
  run(match, DASH_WAIT - 0.5);
  match.dash('a', 0, 1);
  run(match, 0.3);
  assert.equal(of(match, 'a').dashes, 1);
  run(match, 0.5);
  match.dash('a', 0, 1);
  run(match, DT);
  assert.equal(of(match, 'a').dashes, 2);
});

test('a dash is judged by what the dasher’s screen showed', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', FLOOR);
  give(match, 'b', 1);
  run(match, 0.5);
  put(match, 'a', spot(-2));
  match.steer('b', 0, 1, 1);
  run(match, 0.3);
  assert.ok(of(match, 'b').z > spot(0, DASH_REACH).z, 'gone from there now');
  match.dash('a', 1, 0, match.madeAt - 300);
  run(match, DASH_SECONDS);
  assert.equal(of(match, 'b').bumps, 1);
});

// --- Rounds and winning ---

test('the host picks 3 or 5 rounds, and 5 is the default', () => {
  assert.deepEqual(manifest.options?.[0]?.choices.map((c) => c.value), ['5', '3']);
  assert.equal(roundsFor('3'), 3);
  for (const pick of ['5', undefined, '99', null]) assert.equal(roundsFor(pick), 5);
  for (const rounds of [3, 5]) {
    const match = start(['a', 'b'], { rounds });
    const seconds = FIRST_READY_SECONDS + (rounds - 1) * (READY_SECONDS + REWIND_SECONDS + SCORES_SECONDS) + rounds * ROUND_SECONDS;
    run(match, seconds);
    assert.equal(match.phase, 'over');
    assert.equal(match.round, rounds);
    run(match, OVER_SECONDS);
    assert.equal(match.finished, true);
  }
});

test('everyone starts every round at their own door, the same one each time', () => {
  const match = start(['a', 'b', 'c'], { rounds: 3 });
  const homes = match.players.map((p) => p.door);
  assert.equal(new Set(homes).size, 3);
  for (const round of [1, 2, 3]) {
    until(match, 'play', round);
    match.players.forEach((p, i) => {
      assert.equal(p.door, homes[i]);
      near(Math.hypot(p.x - doors[p.door]!.x, p.z - doors[p.door]!.z), 0);
    });
    run(match, 1, () => { for (const p of match.players) match.steer(p.id, 0.3, 0.9, 1); });
  }
});

test('the last round is worth double', () => {
  const match = start(['a', 'b'], { rounds: 3 });
  for (const [round, score] of [[1, 4], [2, 8], [3, 16]] as const) {
    until(match, 'play', round);
    give(match, 'a', 1, 3);
    run(match, DT);
    assert.equal(of(match, 'a').score, score);
  }
});

test('the most points wins, and a tie is a shared win', () => {
  const match = start(['a', 'b', 'c'], { rounds: 3 });
  until(match, 'play', 3);
  Object.assign(of(match, 'a'), { score: 7 });
  Object.assign(of(match, 'b'), { score: 7 });
  Object.assign(of(match, 'c'), { score: 5 });
  until(match, 'over', 3);
  assert.deepEqual(match.winners, ['a', 'b']);
});

test('when only one player is left the game ends and they win', () => {
  const match = playing(['a', 'b']);
  match.leave('a');
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['b']);
});

// --- Sounds and the server ---

test('sounds go with what happens', () => {
  const match = playing(['a', 'b']);
  let before = match.view();
  const cues = () => {
    const after = match.view();
    const list = cuesFor(before, after, 'a');
    before = after;
    return list;
  };
  put(match, 'a', FLOOR);
  match.treasure = [piece(FLOOR)];
  run(match, DT);
  assert.deepEqual(cues(), ['pick']);
  put(match, 'a', doors[of(match, 'a').door]!);
  run(match, DT);
  assert.deepEqual(cues(), ['score']);
  match.ghosts = [patrol('b', pacing)];
  run(match, HARMLESS_SECONDS);
  put(match, 'a', FLOOR);
  while (of(match, 'a').downs === 0) run(match, DT);
  assert.deepEqual(cues(), ['down', 'giggle'], 'the ghost thinks it’s funny');
  match.ghosts = [];
  until(match, 'rewind', 1);
  assert.deepEqual(cues(), ['strike', 'rewind']);
  until(match, 'ready', 2);
  cues();
  run(match, READY_SECONDS);
  assert.deepEqual(cues(), ['go', 'giggle'], 'and they’re off');
});

test('the final screen gets every run of the game, the last round’s too', () => {
  const match = start(['a', 'b'], { rounds: 3 });
  until(match, 'play', 3);
  assert.equal(match.view().runs, 4);
  until(match, 'over', 3);
  assert.equal(match.view().runs, 6);
  assert.deepEqual(match.finishedRuns.map((r) => r.round), [1, 1, 2, 2, 3, 3]);
  assert.ok(OVER_SECONDS > REPLAY_SECONDS);
});

test('the server can always use one mansion, for testing', () => {
  const mansionWith = (testOptions: Record<string, string>) => {
    const players: Player[] = ['a', 'b'].map((id) => ({ id, name: id, color: '#fff' }));
    const ctx = { players, hostId: 'a', testOptions, options: {}, sync() {}, finish() {}, after: () => () => {}, every: () => () => {} } satisfies GameContext;
    return (game.create(ctx).view('a') as State).mansion;
  };
  assert.equal(mansionWith({ mansion: 'midnight' }), 'midnight');
  assert.ok(SMALL.includes(mansionWith({ mansion: 'any' })));
  const [option] = manifest.testOptions!;
  assert.deepEqual(option!.choices.slice(1).map((c) => c.value), MANSION_IDS);
});

test('the server sends everyone the paths, and ignores nonsense', () => {
  const players: Player[] = ['a', 'b'].map((id) => ({ id, name: id, color: '#fff' }));
  let check = () => {};
  const ctx = {
    players, hostId: 'a', testOptions: {}, options: { rounds: '3' }, sync() {}, finish() {},
    after: () => () => {},
    every: (_: number, fn: () => void) => { check = fn; return () => {}; },
  } satisfies GameContext;
  const instance = game.create(ctx);
  check();
  for (const junk of [null, 3, 'x', {}, { move: [1] }, { move: ['a', 2], n: 1 }, { dash: [NaN, 1], at: 0 }, { dash: [1, 0] }, { use: 'x' }, { use: 99 }, { use: -1 }, { have: 'x' }, { have: -5 }]) {
    instance.onAction('a', junk);
  }
  const state = instance.view('a') as { rounds: number; runs: number; paths?: unknown };
  assert.equal(state.rounds, 3);
  assert.equal(state.runs, 0);
  assert.equal(state.paths, undefined);
});
