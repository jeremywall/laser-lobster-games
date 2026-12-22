import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import type { Cue } from '../src/cues.ts';
import { DOWN, FALLING, houseDuring, isMoving, momentAt, pack, unpack } from '../src/ghosts.ts';
import type { Run } from '../src/ghosts.ts';
import { inside } from '../src/house.ts';
import type { Spot } from '../src/house.ts';
import { BIG, MANSION_IDS, mansions } from '../src/mansions.ts';
import type { MansionId } from '../src/mansions.ts';
import { Match } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { layersFor, paceFor } from '../src/music.ts';
import { DT, TICK_MS } from '../src/shared.ts';
import type { State, Use } from '../src/shared.ts';
import { Spooks } from '../src/spooks.ts';
import { IDLE, isGoing, LASTS } from '../src/things.ts';
import type { Thing, ThingKind } from '../src/things.ts';
import {
  CHANDELIER_WARNS, DOWN_SECONDS, FALL_SECONDS, FIRST_READY_SECONDS, PLATE_REACH, ROUND_SECONDS, TRAP_CREAKS, VAULT_WORTH, WALK_SPEED,
} from '../src/tuning.ts';

/** The vault, the plates, everything that can be set off, and the bots. */

/** The spots in here are Creaky Manor's. */
const { bookcases, plates, things, vault } = mansions.creaky;
const start = (ids: string[], options: MatchOptions = {}) => new Match(ids, { mansion: 'creaky', ...options });

function run(match: Match, seconds: number, each?: () => void) {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    match.madeAt += TICK_MS;
    each?.();
    match.tick();
  }
}
function until(match: Match, phase: string, round: number, each?: () => void) {
  for (let i = 0; i < 20_000 && !(match.phase === phase && match.round === round); i++) run(match, DT, each);
  assert.equal(match.phase, phase);
  assert.equal(match.round, round);
}
/** A match in play, with no treasure about. */
function playing(ids: string[]) {
  const match = start(ids);
  run(match, FIRST_READY_SECONDS);
  assert.equal(match.phase, 'play');
  match.treasure = [];
  return match;
}
const of = (match: Match, id: string) => match.find(id)!;
const put = (match: Match, id: string, { x, z }: Spot) => Object.assign(of(match, id), { x, z, past: [{ x, z }] });
let lastId = 5000;
const give = (match: Match, id: string, ...worths: number[]) => {
  of(match, id).carrying = worths.map((worth) => ({ x: 0, z: 0, worth, id: ++lastId, freeAt: 0 }));
};
/** A made-up ghost that stands still, for as long as it's told, and sets things off. */
function ghost(owner: string, at: Spot, uses: Use[] = [], seconds = ROUND_SECONDS): Run {
  const ticks = Array.from({ length: Math.round(seconds / DT) + 1 }, () => at);
  return { id: ++lastId, owner, round: 0, x: ticks.map((t) => t.x * 100), z: ticks.map((t) => t.z * 100), yaw: ticks.map(() => 0), state: ticks.map(() => 0), uses };
}
type Of<K extends ThingKind> = Extract<Thing, { kind: K }>;
const thing = <K extends ThingKind>(kind: K): [number, Of<K>] => {
  const i = things.findIndex((t) => t.kind === kind);
  return [i, things[i] as Of<K>];
};
/** Nowhere near anything. */
const CORNER = { x: -11, z: -3.6 };
const MIDDLE = { x: 0, z: 0 };
const OUTSIDE = { x: 0, z: 1.9 };
/** Walks up the screen, from the kitchen side of the vault toward the dining room. */
const north = (match: Match, id: string) => () => match.steer(id, 0, -1, 1);

// --- The vault ---

test('the vault opens while two living players hold its plates, and shuts when one is let go', () => {
  const match = playing(['a', 'b', 'c']);
  put(match, 'c', OUTSIDE);
  put(match, 'a', plates[0]!);
  run(match, 1, north(match, 'c'));
  assert.deepEqual(match.view().house.plates, [true, false]);
  assert.equal(match.house.vault, false);
  assert.ok(!inside(of(match, 'c'), vault), 'still outside');

  put(match, 'b', plates[1]!);
  run(match, 0.3, north(match, 'c'));
  assert.equal(match.house.vault, true);
  assert.ok(inside(of(match, 'c'), vault), 'anyone can go in while it’s open');

  put(match, 'c', OUTSIDE);
  put(match, 'b', { x: plates[1]!.x + PLATE_REACH + 0.05, z: plates[1]!.z });
  run(match, 1, north(match, 'c'));
  assert.equal(match.house.vault, false);
  assert.ok(!inside(of(match, 'c'), vault));
});

test('one player can open the vault with a ghost, or walk in with two ghosts holding it', () => {
  const match = playing(['a', 'b']);
  match.ghosts = [ghost('b', plates[0]!, [], 5)];
  run(match, 0.5);
  assert.equal(match.house.vault, false);
  put(match, 'a', plates[1]!);
  run(match, DT);
  assert.equal(match.house.vault, true, 'whoever’s ghost it is');

  match.ghosts.push(ghost('a', plates[1]!));
  put(match, 'a', OUTSIDE);
  run(match, 0.4, north(match, 'a'));
  assert.ok(inside(of(match, 'a'), vault));
  assert.equal(match.house.vault, true);
  run(match, 5);
  assert.equal(match.house.vault, false, 'one of the ghosts’ runs is over');
});

test('holding a plate in one round and the other in the next opens the vault in the third', () => {
  const match = start(['a', 'b']);
  for (const round of [1, 2]) {
    until(match, 'play', round);
    run(match, 5);
    put(match, 'a', plates[round - 1]!);
    run(match, 5);
    assert.equal(match.house.vault, round === 2);
  }
  until(match, 'play', 3);
  assert.equal(match.house.vault, false);
  run(match, 5.5);
  assert.equal(match.house.vault, true);
  put(match, 'a', MIDDLE);
  run(match, DT);
  assert.ok(of(match, 'a').carrying.length > 0 && of(match, 'a').carrying.every((t) => t.worth === VAULT_WORTH));
});

test('anyone shut in the vault can still walk out, but not back in', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', MIDDLE);
  run(match, 0.5, north(match, 'a'));
  const a = of(match, 'a');
  assert.ok(!inside(a, vault) && a.z < 0);
  run(match, 1, () => match.steer('a', 0, 1, 1));
  assert.ok(!inside(a, vault) && a.z < 0);
});

test('there are crowns in the vault every round, and more with more players', () => {
  for (const [players, crowns] of [[2, 2], [4, 3], [8, 5]] as const) {
    const match = start(Array.from({ length: players }, (_, i) => `p${i}`));
    for (const round of [1, 2]) {
      until(match, 'play', round);
      const inVault = match.treasure.filter((t) => inside(t, vault));
      assert.equal(inVault.length, crowns);
      assert.ok(inVault.every((t) => t.worth === VAULT_WORTH));
      assert.ok(match.treasure.every((t) => t.worth !== VAULT_WORTH || inside(t, vault)));
    }
  }
});

// --- Traps: set off by the living, then by their ghosts ---

test('a thing has to be in reach, and in the same room, to be used', () => {
  const [i, lever] = thing('trapdoor');
  const match = playing(['a', 'b']);
  match.use('a', i);
  run(match, DT);
  assert.equal(match.house.things[i], IDLE);
  // Through the wall, in the dining room or library.
  put(match, 'a', { x: lever.x, z: lever.z - 1.2 });
  assert.notEqual(mansions.creaky.roomAt(of(match, 'a')), 'hall');
  match.use('a', i);
  run(match, DT);
  assert.equal(match.house.things[i], IDLE);
  put(match, 'a', lever);
  match.use('a', i);
  run(match, DT);
  assert.ok(isGoing(match.house.things[i]));
  assert.deepEqual(of(match, 'a').run!.uses, [[match.played, i]]);
});

test('using something that’s already going off does nothing, and isn’t in your run', () => {
  for (const [i, t] of things.entries()) {
    const match = playing(['a', 'b']);
    const stand = t.kind === 'passage' ? { x: t.x, z: t.z + 1 } : t;
    put(match, 'a', stand);
    put(match, 'b', stand);
    match.use('a', i);
    run(match, 0.5);
    const going = match.house.things[i]!;
    match.use('b', i);
    run(match, DT);
    assert.equal(match.house.things[i], going + 1, t.kind);
    assert.equal(of(match, 'b').run!.uses.length, 0);
    run(match, LASTS[t.kind] * DT);
    assert.equal(match.house.things[i], IDLE);
    match.use('b', i);
    run(match, DT);
    assert.ok(isGoing(match.house.things[i]), 'it can be used again after');
  }
});

/** Runs a match where thing `i` is set off at a tick by a living player, or by a rival's ghost. Everyone else starts at CORNER. */
function setOff(i: number, by: 'player' | 'ghost', at: number) {
  const t = things[i]!;
  const stand = t.kind === 'passage' ? { x: t.x, z: t.z + 1 } : { x: t.x, z: t.z };
  const match = playing(['a', 'b', 'c']);
  for (const id of ['a', 'b', 'c']) put(match, id, CORNER);
  if (by === 'ghost') match.ghosts = [ghost('b', stand, [[at, i]])];
  else put(match, 'b', stand);
  run(match, (at - 1) * DT);
  assert.equal(match.house.things[i], IDLE);
  if (by === 'player') match.use('b', i);
  return match;
}

for (const by of ['player', 'ghost'] as const) {
  test(`a trapdoor set off by a ${by} drops the living in another room, with their treasure left at the edge`, () => {
    const [i, trap] = thing('trapdoor');
    const match = setOff(i, by, 40);
    const a = of(match, 'a');
    put(match, 'a', { x: trap.hole.x1 - 0.1, z: 0 });
    give(match, 'a', 1, 3, 5);
    run(match, TRAP_CREAKS - DT);
    assert.equal(a.falls, 0, 'a moment to get off it');
    run(match, DT);
    assert.equal(a.falls, 1);
    assert.equal(a.carrying.length, 0);
    assert.deepEqual(match.treasure.map((t) => t.worth).sort(), [1, 3, 5]);
    for (const t of match.treasure) {
      assert.ok(!inside(t, trap.hole) && Math.hypot(t.x - a.x, t.z - a.z) < 2.5, 'by the hole, not in it');
    }
    const { x, z } = a;
    run(match, FALL_SECONDS - DT, () => match.steer('a', 1, 0, 1));
    assert.deepEqual({ x: a.x, z: a.z }, { x, z }, 'no walking while falling');
    match.steer('a', 0, 0, 1);
    run(match, DT * 2);
    assert.deepEqual({ x: a.x, z: a.z }, trap.out);
    assert.notEqual(mansions.creaky.roomAt(a), 'hall');
    assert.equal(a.downs, 0);
    run(match, 1, () => match.steer('a', 0, 1, 1));
    assert.notDeepEqual({ x: a.x, z: a.z }, trap.out);
    // And it shuts again.
    run(match, LASTS.trapdoor * DT);
    put(match, 'a', { x: trap.hole.x1 - 0.1, z: 0 });
    run(match, 1);
    assert.equal(a.falls, 1);
  });

  test(`a chandelier set off by a ${by} knocks down whoever’s under it, after a warning`, () => {
    const [i, { at }] = thing('chandelier');
    const match = setOff(i, by, 40);
    put(match, 'a', at);
    give(match, 'a', 1, 1);
    put(match, 'c', { x: at.x, z: at.z - 2 });
    run(match, CHANDELIER_WARNS - DT);
    assert.equal(of(match, 'a').downs, 0);
    run(match, DT);
    const a = of(match, 'a');
    assert.deepEqual([a.downs, a.crushed, a.carrying.length, match.treasure.length], [1, true, 0, 2]);
    assert.equal(of(match, 'c').downs, 0);
    run(match, LASTS.chandelier * DT);
    assert.equal(a.downs, 1, 'only as it lands');
    assert.equal(match.house.things[i], IDLE);
  });

  test(`a bookcase set off by a ${by} opens a way through for a few seconds`, () => {
    const [i, { passage }] = thing('passage');
    const b = bookcases[passage]!;
    const match = setOff(i, by, 40);
    const a = of(match, 'a');
    const start = { x: (b.x0 + b.x1) / 2, z: b.z0 - 0.5 };
    put(match, 'a', start);
    run(match, 0.6, () => match.steer('a', 0, 1, 1));
    assert.ok(a.z > b.z1, 'through');
    run(match, LASTS.passage * DT);
    put(match, 'a', start);
    run(match, 0.6, () => match.steer('a', 0, 1, 1));
    assert.ok(a.z < b.z0, 'shut');
  });

  test(`a switch thrown by a ${by} puts the lights out for a few seconds, and that’s all`, () => {
    const [i, { room }] = thing('lights');
    const match = setOff(i, by, 40);
    put(match, 'a', things[i]!);
    assert.equal(mansions.creaky.roomAt(of(match, 'a')), room);
    run(match, 0.5, () => match.steer('a', 0, 1, 1));
    assert.ok(isGoing(match.view().house.things[i]));
    assert.ok(Math.abs(of(match, 'a').z - things[i]!.z - WALK_SPEED / 2) < 0.1);
    run(match, LASTS.lights * DT);
    assert.equal(match.house.things[i], IDLE);
  });
}

test('a ghost sets things off at the very tick its player did, round after round', () => {
  const [i, lever] = thing('trapdoor');
  const match = start(['a', 'b']);
  until(match, 'play', 1);
  run(match, 7);
  put(match, 'a', lever);
  match.use('a', i);
  run(match, DT);
  const tick = match.played;
  for (const round of [2, 3]) {
    until(match, 'play', round);
    assert.ok(match.house.things.every((t) => t === IDLE), 'everything starts the round as it was');
    while (match.house.things[i] === IDLE) run(match, DT);
    assert.equal(match.played, tick);
  }
  // Nobody pulled it in rounds 2 and 3, so it's only in the first run.
  assert.equal(match.runs.reduce((n, r) => n + r.uses.length, 0), 1);
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(match.runs[0]!, '#fff')))), match.runs[0]);
});

test('traps leave ghosts alone', () => {
  const [lever, trap] = thing('trapdoor');
  const [rope, { at }] = thing('chandelier');
  const spots = [{ x: (trap.hole.x0 + trap.hole.x1) / 2, z: 0 }, at];
  const match = playing(['a', 'b']);
  match.ghosts = spots.map((s) => ghost('b', s));
  const before = structuredClone(match.ghosts);
  put(match, 'a', trap);
  match.use('a', lever);
  run(match, 0.5);
  put(match, 'a', things[rope]!);
  match.use('a', rope);
  run(match, 3);
  assert.deepEqual(match.ghosts, before);
  spots.forEach((s, i) => assert.deepEqual({ x: momentAt(match.ghosts[i]!, 70)!.x, z: momentAt(match.ghosts[i]!, 70)!.z }, s));
});

test('falling is in your run, and your ghost can’t knock anyone down on its way across the house', () => {
  const [i, trap] = thing('trapdoor');
  const match = playing(['a', 'b']);
  run(match, 3);
  put(match, 'b', trap);
  put(match, 'a', { x: -2.85, z: 0 });
  match.use('b', i);
  run(match, 2);
  const mine = of(match, 'a').run!;
  const falling = mine.state.flatMap((s, t) => (s === FALLING ? [t] : []));
  assert.equal(falling.length, Math.round(FALL_SECONDS / DT));
  for (let t = falling[0]!; t <= falling.at(-1)! + 1; t++) assert.equal(isMoving(mine, t), false);
});

test('a bookcase never shuts on anyone', () => {
  const [i, t] = thing('passage');
  const match = playing(['a', 'b']);
  put(match, 'b', { x: t.x, z: t.z + 1 });
  match.use('b', i);
  run(match, 0.5);
  put(match, 'b', CORNER);
  put(match, 'a', t);
  run(match, LASTS.passage * DT + 1);
  assert.ok(isGoing(match.house.things[i]));
  assert.deepEqual({ x: of(match, 'a').x, z: of(match, 'a').z }, { x: t.x, z: t.z });
  put(match, 'a', CORNER);
  run(match, DT * 2);
  assert.equal(match.house.things[i], IDLE);
});

test('you can’t use anything while you’re lying down', () => {
  const [i, rope] = thing('chandelier');
  const match = playing(['a', 'b']);
  put(match, 'a', rope);
  of(match, 'a').downUntil = match.now + DOWN_SECONDS;
  match.use('a', i);
  run(match, DOWN_SECONDS / 2);
  assert.equal(match.house.things[i], IDLE);
  assert.ok(of(match, 'a').run!.state.includes(DOWN));
});

test('each part of the house makes its own sounds', () => {
  const heard = (kind: ThingKind) => {
    const [i] = thing(kind);
    const match = setOff(i, 'player', 10);
    if (kind === 'trapdoor') put(match, 'a', { x: -2.85, z: 0 });
    let before: State = match.view();
    const cues = new Set<Cue>();
    run(match, 3, () => {
      const after = match.view();
      for (const cue of cuesFor(before, after, 'a')) cues.add(cue);
      before = after;
    });
    return [...cues];
  };
  assert.deepEqual(heard('trapdoor'), ['trapdoor', 'fall']);
  assert.deepEqual(heard('chandelier'), ['rattle', 'crash']);
  assert.deepEqual(heard('passage'), ['bookcase']);
  assert.deepEqual(heard('lights'), ['lights']);
});

test('the replay at the end sets everything off again, and holds the plates', () => {
  const [lever] = thing('trapdoor');
  const runs = [ghost('a', plates[0]!, [[40, lever]], 5), ghost('b', plates[1]!, [[50, lever]])];
  const at = (tick: number) => houseDuring(mansions.creaky, runs, tick);
  assert.equal(at(39).things[lever], IDLE);
  assert.equal(at(40).things[lever], 0);
  assert.equal(at(60).things[lever], 20, 'it was already going when the other one pulled it');
  assert.deepEqual([at(60).plates, at(60).vault], [[true, true], true]);
  assert.deepEqual([at(110).plates, at(110).vault], [[false, true], false], 'one of the runs is over');
});

// --- Music, creaks and giggles ---

test('the music gets busier and quicker as more ghosts join', () => {
  const layers = [0, 2, 4, 8, 16, 24].map(layersFor);
  assert.deepEqual(layers, [1, 2, 3, 4, 5, 5]);
  assert.ok(paceFor(5) > paceFor(1));
});

test('floorboards creak as you walk, but not tiles, and rivals’ ghosts giggle as they go by', () => {
  const walk = (onWood: boolean, ghostAway: number) => {
    const spooks = new Spooks(() => 0.5);
    const heard: Cue[] = [];
    for (let i = 0; i < 600; i++) {
      const at = { x: Math.sin(i * 0.05) * 4, z: 0 };
      heard.push(...spooks.update({ at, onWood, ghosts: [{ x: at.x + ghostAway, z: 0, onWood }] }, DT));
    }
    return (cue: Cue) => heard.filter((c) => c === cue).length;
  };
  const wood = walk(true, 20);
  assert.ok(wood('creak') > 3 && wood('creak') < 20, `${wood('creak')}`);
  assert.equal(wood('creakFar') + wood('giggleFar'), 0);
  assert.equal(walk(false, 20)('creak'), 0);
  const close = walk(true, 2);
  assert.ok(close('giggleFar') >= 3 && close('giggleFar') <= 9, `${close('giggleFar')}`);
  assert.ok(close('creakFar') > 3);
  // Jumping across the house isn't walking.
  const spooks = new Spooks(() => 0);
  for (let i = 0; i < 50; i++) assert.deepEqual(spooks.update({ at: { x: i % 2 ? 9 : -9, z: 0 }, onWood: true, ghosts: [] }, DT), []);
});

// --- Bots ---

/** Plays a whole game of bots, with the same luck every time. */
function botGame(players: number, seed: number, mansion: MansionId = 'creaky') {
  let n = seed;
  const random = () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const match = start(Array.from({ length: players }, (_, i) => `bot-${i}`), { random, mansion });
  const bots = match.players.map((p) => new Bot(p.id, random));
  for (let i = 0; i < 10_000 && !match.finished; i++) {
    for (const bot of bots) bot.think(match);
    match.tick();
  }
  assert.equal(match.finished, true);
  return match;
}

test('bots finish a full game, bring treasure home and leave ghosts', () => {
  for (const players of [2, 8]) {
    const match = botGame(players, players);
    assert.equal(match.round, 5);
    assert.equal(match.runs.length, players * 5);
    assert.ok(match.winners.length > 0);
    for (const p of match.players) assert.ok(p.score >= 15, `${p.id} scored ${p.score}`);
    // Each run went somewhere.
    for (const r of match.runs) assert.ok(r.x.some((x, t) => Math.hypot(x - r.x[0]!, r.z[t]! - r.z[0]!) > 300));
  }
});

test('bots dash into rivals and use the house, and make mistakes', () => {
  const games = [1, 2, 3].map((seed) => botGame(5, seed));
  const all = games.flatMap((g) => g.players);
  const kinds = new Set(games.flatMap((g) => g.runs.flatMap((r) => r.uses.map(([, i]) => things[i]!.kind))));
  assert.deepEqual([...kinds].sort(), ['chandelier', 'lights', 'passage', 'trapdoor']);
  assert.ok(all.reduce((n, p) => n + p.bumps, 0) > 10);
  assert.ok(all.reduce((n, p) => n + p.downs, 0) > 10);
});

test('bots play a full game in every mansion, and use all of it', () => {
  for (const id of MANSION_IDS) {
    const match = botGame(BIG.includes(id) ? 8 : 4, 7, id);
    assert.equal(match.mansion.id, id);
    for (const p of match.players) assert.ok(p.score >= 10, `${id}: ${p.id} scored ${p.score}`);
    const used = new Set(match.runs.flatMap((r) => r.uses.map(([, i]) => match.mansion.things[i]!.kind)));
    assert.ok(used.size >= 3, id);
  }
});
