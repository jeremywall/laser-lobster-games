import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { AMMO } from '../src/ammo.ts';
import type { AmmoMode } from '../src/ammo.ts';
import { buildArena, isFree, isInside, LOOT_COUNT, MAP_KINDS } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor, HUM_EARSHOT, HUM_VOLUME, humAt } from '../src/cues.ts';
import { LOOT_AMMO, LOOT_OPEN_SECONDS, LOOT_OPEN_REACH, LOOT_THINGS, LOOT_WAIT, LOOT_WEIGHTS, lootInside, lootToUse } from '../src/loot.ts';
import { Match } from '../src/match.ts';
import { game } from '../src/server.ts';
import { PICKUPS, TICK_MS, WEAPONS } from '../src/shared.ts';
import type { PickupKind, State } from '../src/shared.ts';
import { canUse, USE_KINDS, usableNear, UseClock, usePrompt } from '../src/use.ts';
import type { Usable } from '../src/use.ts';
import { giveGuns } from './guns.ts';
import { mapOf } from './maps.ts';

const DT = TICK_MS / 1000;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on an empty field with no surprises and one loot box at (0, 2), just as the fight starts. */
function fight(ids: string[], mode?: AmmoMode, kind: MapKind = 'city') {
  const match = new Match(ids, seeded(1), {}, mode);
  match.useMap(kind, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], pickups: [], pads: [], loot: [{ x: 0, y: 0, z: 2, yaw: 0 }] });
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  match.players.forEach((p, i) => put(match, p.id, i * 60, i * 60));
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, past: [], lows: [], shove: [0, 0] });
}
const isOpen = (match: Match) => match.view().lootOpened.length > 0;
/** Holds Use (or not) for some time. */
function use(match: Match, id: string, seconds: number, on = true, { move = [0, 0] as [number, number], fire = false } = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    match.input(id, move, [0, 0], fire, 0, match.madeAt, false, 0, false, false, on);
    match.tick();
  }
}

test('every map has 12 loot boxes, in the open, spread out, and the same ones from the same seed', () => {
  assert.equal(LOOT_COUNT, 12);
  for (const kind of MAP_KINDS) {
    for (const seed of [1, 5, 99]) {
      const arena = mapOf(kind, seed);
      assert.equal(arena.loot.length, 12, `${kind} ${seed}`);
      assert.deepEqual(buildArena(kind, seed).loot, arena.loot);
      assert.deepEqual(buildArena(kind, seed, false).loot, arena.loot, 'ammo boxes or not');
      for (const box of arena.loot) {
        assert.ok(isInside(arena, box.x, box.z, 5) && isFree(arena, box.x, box.z, 2.5), kind);
        for (const o of [...arena.loot.filter((l) => l !== box), ...arena.pickups, ...arena.pads]) {
          assert.ok(Math.hypot(o.x - box.x, o.z - box.z) > 2.9, `${kind}: too close to something`);
        }
      }
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        assert.ok(arena.loot.some((b) => b.x * sx > 0 && b.z * sz > 0), `${kind} ${seed}: none in one quarter`);
      }
    }
    assert.notDeepEqual(mapOf(kind, 1).loot, mapOf(kind, 2).loot);
  }
});

test('holding Use next to a box for 1 s opens it, and 3 things pop out', () => {
  assert.equal(LOOT_OPEN_SECONDS, 1);
  const match = fight(['a']);
  use(match, 'a', 0.5);
  const [kind, id, share] = match.view().players[0]!.using!;
  assert.deepEqual([USE_KINDS[kind], id], ['loot', 0]);
  assert.ok(share > 0.4 && share < 0.55, `${share}`);
  assert.ok(!isOpen(match));
  use(match, 'a', 0.45);
  assert.ok(!isOpen(match));
  let burst: State | null = null;
  for (let i = 0; i < 3 && !burst; i++) {
    use(match, 'a', DT);
    if (match.view().unboxed.length > 0) burst = match.view();
  }
  assert.deepEqual(burst!.unboxed, [['a', 0]]);
  assert.deepEqual(burst!.lootOpened, [0]);
  assert.equal(burst!.players[0]!.using, null);
  assert.equal(burst!.drops.length, LOOT_THINGS);
  assert.equal(LOOT_THINGS, 3);
  // They fly out, and land apart, for anyone to pick up once they've been seen.
  const at = match.now;
  put(match, 'a', 40, 40);
  use(match, 'a', 1.2, false);
  assert.ok(match.now - at > LOOT_WAIT);
  const spots = match.drops.map((d) => [d.x, d.z, d.y] as const);
  assert.equal(spots.length, 3);
  for (const [x, z, y] of spots) {
    assert.equal(y, 0);
    assert.ok(Math.hypot(x, z - 2) > 1);
    assert.equal(spots.filter((o) => Math.hypot(o[0] - x, o[1] - z) < 1.7).length, 1);
  }
  // And it stays open.
  put(match, 'a', 0, 0);
  match.drops = [];
  use(match, 'a', 40);
  assert.equal(match.drops.length, 0);
  assert.deepEqual(match.view().lootOpened, [0]);
});

test('what pops out waits a moment before anyone can grab it', () => {
  const match = fight(['a']);
  match['openLoot'](who(match, 'a'), 0);
  match.drops = [{ ...match.drops[0]!, kind: 'shield', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }];
  use(match, 'a', LOOT_WAIT - 2 * DT, false);
  assert.equal(who(match, 'a').shield, 0);
  use(match, 'a', 3 * DT, false);
  assert.equal(who(match, 'a').shield, 25);
});

test('letting go, walking away, being hit or shooting stops the opening, and you must press again', () => {
  const stopped = (how: (match: Match) => void) => {
    const match = fight(['a', 'b']);
    use(match, 'a', 0.8);
    assert.ok(who(match, 'a').using);
    how(match);
    assert.equal(who(match, 'a').using, null);
    use(match, 'a', 0.8);
    assert.ok(!isOpen(match), 'it starts from nothing');
    return match;
  };
  const release = stopped((match) => use(match, 'a', DT, false));
  use(release, 'a', 0.4);
  assert.ok(isOpen(release), 'after letting go, a new press works');
  for (const how of [
    (match: Match) => match['hurt'](who(match, 'a'), 5, 'b', 1),
    (match: Match) => { use(match, 'a', 0.5, true, { move: [0, -1] }); put(match, 'a', 0, 0); },
    (match: Match) => use(match, 'a', DT, true, { fire: true }),
  ]) {
    const match = stopped(how);
    use(match, 'a', 2);
    assert.ok(!isOpen(match), 'still holding does nothing');
    use(match, 'a', DT, false);
    use(match, 'a', 1.1);
    assert.ok(isOpen(match));
  }
});

test('the zone is not a hit, and moving about next to the box is fine', () => {
  const match = fight(['a']);
  match.zone = () => ({ x: 150, z: 150, r: 5, nx: 150, nz: 150, nr: 5, shrinking: false, wait: 9, hurts: 1 });
  use(match, 'a', 0.2, true, { move: [0.5, 0] });
  use(match, 'a', 0.9);
  assert.ok(who(match, 'a').hp < 100);
  assert.ok(isOpen(match));
});

test('you must be close, still in, on the ground at its level and with your hands free', () => {
  for (const [name, change] of [
    ['far', { z: 2 - LOOT_OPEN_REACH - 0.2 }], ['above', { y: 30 }], ['floating down', { gliding: true, y: 1.5 }], ['tumbling', { washed: 2, tumbleUntil: 1e9 }],
    ['out', { alive: false }], ['ghost', { alive: false, ghost: true }],
  ] as const) {
    const match = fight(['a', 'b', 'c']);
    Object.assign(who(match, 'a'), change);
    use(match, 'a', 0.1);
    assert.equal(who(match, 'a').using, null, name);
  }
  const free = { alive: true, gliding: false, firing: false, dance: 0, washed: 0 };
  assert.ok(canUse(free));
  assert.ok(!canUse({ ...free, dance: 2 }));
  // Holding it on the way there starts once you arrive.
  const match = fight(['a']);
  put(match, 'a', 0, -10);
  use(match, 'a', 0.5);
  put(match, 'a', 0, 0);
  use(match, 'a', 1.1);
  assert.ok(isOpen(match));
});

test('two people can go for the same box, and the first to finish opens it', () => {
  const match = fight(['a', 'b']);
  put(match, 'b', 0, 4);
  use(match, 'a', 0.3);
  for (let i = 0; i < 16; i++) {
    for (const id of ['a', 'b']) match.input(id, [0, 0], [0, 0], false, 0, match.madeAt, false, 0, false, false, true);
    match.tick();
    if (isOpen(match)) break;
  }
  assert.equal(match.view().unboxed[0]![0], 'a');
  use(match, 'b', 2);
  assert.equal(who(match, 'b').using, null);
  assert.deepEqual(match.view().lootOpened, [0]);
});

test('with limited ammo one thing is always a big ammo box, and endless ammo never has one', () => {
  const random = seeded(3);
  const seen = new Set<PickupKind>();
  for (let i = 0; i < 500; i++) {
    const limited = lootInside(true, random);
    const endless = lootInside(false, random);
    for (const things of [limited, endless]) {
      assert.equal(things.length, 3);
      assert.equal(new Set(things).size, 3, 'all different');
      for (const kind of things) assert.ok(PICKUPS.includes(kind));
    }
    assert.equal(limited.filter((k) => k === 'bigammo').length, 1);
    assert.ok(!endless.some((k) => k === 'bigammo' || k === 'ammo'));
    for (const kind of endless) seen.add(kind);
  }
  assert.deepEqual([...seen].sort(), LOOT_WEIGHTS.map(([k]) => k).sort());
  assert.ok(!seen.has('flame') && !seen.has('gift'));
  for (const kind of ['health', 'shield', 'armor'] as const) assert.ok(seen.has(kind));
  // And the match opens them that way.
  for (const [mode, count] of [['limited', 1], ['endless', 0]] as const) {
    const match = fight(['a'], mode);
    match['openLoot'](who(match, 'a'), 0);
    assert.equal(match.drops.filter((d) => d.kind === 'bigammo').length, count);
  }
});

test('a big ammo box gives every gun you carry more than an ordinary one, and nothing without a gun', () => {
  assert.ok(LOOT_AMMO > 1);
  const match = fight(['a']);
  const a = who(match, 'a');
  assert.ok(!match['take'](a, 'bigammo'));
  giveGuns([a], 'rpg');
  giveGuns([a]);
  assert.ok(match['take'](a, 'bigammo'));
  for (const gun of ['smg', 'rpg'] as const) {
    const { spare, box } = AMMO[gun]!;
    assert.equal(a.ammo[WEAPONS.indexOf(gun)]![1], spare + LOOT_AMMO * box);
  }
});

test('Use picks the nearest thing in reach, so other things can use it later', () => {
  const thing = (id: number, x: number, reach = 3): Usable => ({ kind: 'loot', id, x, y: 0, z: 0, reach, seconds: 1 });
  const at = { x: 0, y: 0, z: 0 };
  assert.equal(usableNear(at, [thing(1, 2.5), thing(2, -1.5), thing(3, 1, 0.5)])?.id, 2);
  assert.equal(usableNear(at, [thing(1, 3.1)]), null);
  assert.equal(usableNear({ ...at, y: 5 }, [thing(1, 1)]), null);
  const arena = buildArena('city', 3);
  assert.deepEqual(lootToUse(arena, [0, 4]).map((t) => t.id), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11]);
});

test('the server hears Use from the browser', () => {
  let tick = () => {};
  const live = game.create({
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#0f0' }], hostId: 'a', testOptions: {}, options: {},
    sync() {}, after: () => () => {}, every: (_ms, run) => { tick = run; return () => {}; }, finish() {},
  } satisfies GameContext);
  assert.ok(tick);
  const calls: unknown[] = [];
  const input = Match.prototype.input;
  Match.prototype.input = function (...args: Parameters<Match['input']>) { calls.push(args[10]); return input.apply(this, args); };
  try {
    for (const extra of [{ use: true }, {}, { use: 'yes' }]) live.onAction('a', { move: [0, 0], aim: [0, 0], fire: false, n: 1, view: 0, ...extra });
  } finally {
    Match.prototype.input = input;
  }
  assert.deepEqual(calls, [true, false, false]);
});

test('the ring fills smoothly between updates, and empties when you stop', () => {
  const clock = new UseClock();
  assert.equal(clock.at(0), null);
  clock.note([0, 3, 0.1], 1, 1000);
  assert.ok(Math.abs(clock.at(1200)! - 0.3) < 0.01);
  clock.note([0, 3, 0.35], 1, 1200);
  assert.ok(clock.at(1200)! > 0.29 && clock.at(1200)! < 0.33, 'no jumps');
  assert.equal(clock.at(9000), 1);
  clock.note([0, 4, 0], 1, 1300);
  assert.equal(clock.at(1300), 0, 'another thing starts over');
  clock.note(null, 1, 1400);
  assert.equal(clock.at(1400), null);
});

test('the prompt names the right button for what you are playing with', () => {
  assert.deepEqual((['keys', 'pad', 'touch'] as const).map((d) => usePrompt('loot', d).text), ['Hold G to open', 'Hold □ to open', 'Hold the Open button']);
  assert.match(usePrompt('loot', 'touch').button, /Open/);
});

test('boxes hum softly, louder the closer you are, and not from far off', () => {
  assert.equal(humAt(0), HUM_VOLUME);
  assert.ok(humAt(5) > humAt(15) && humAt(15) > 0);
  assert.equal(humAt(HUM_EARSHOT), 0);
  assert.equal(humAt(Infinity), 0);
});

test('a box bursting open is heard by whoever opened it and anyone near', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'b', 5, 5);
  put(match, 'c', 190, 190);
  const before = match.view();
  match['openLoot'](who(match, 'a'), 0);
  const after = match.view();
  assert.deepEqual(['a', 'b', 'c'].map((id) => cuesFor(before, after, id).includes('unbox')), [true, true, false]);
});

// --- Bots ---

/** How long a bot takes to open the box at (0, 2), or Infinity. */
function bother(from: [number, number], seconds: number, other: [number, number], change: (match: Match) => void = () => {}) {
  const match = fight(['bot', 'b']);
  giveGuns([who(match, 'bot')]);
  put(match, 'bot', ...from);
  change(match);
  const bot = new Bot('bot', seeded(5));
  for (let t = 0; t < seconds; t += DT) {
    put(match, 'b', ...other);
    bot.think(match);
    match.tick();
    if (isOpen(match)) return t;
  }
  return Infinity;
}

test('bots walk up to a loot box near them and open it', () => {
  assert.ok(bother([0, 30], 8, [190, 190]) < 6);
  assert.ok(bother([-20, -25], 8, [190, 190]) < 7);
});

test('but not one out of the zone, or with somebody about', () => {
  assert.equal(bother([0, 30], 10, [10, 20]), Infinity);
  const shut = bother([0, 30], 10, [190, 190], (match) => {
    match.zone = () => ({ x: 0, z: 60, r: 40, nx: 0, nz: 60, nr: 40, shrinking: false, wait: 5, hurts: 1 });
  });
  assert.equal(shut, Infinity);
});

test('a bot that is hit while opening one tries again', () => {
  const match = fight(['bot', 'b']);
  giveGuns([who(match, 'bot')]);
  put(match, 'b', 190, 190);
  const bot = new Bot('bot', seeded(5));
  let hits = 0;
  for (let t = 0; t < 10 && !isOpen(match); t += DT) {
    bot.think(match);
    match.tick();
    const me = who(match, 'bot');
    if (hits < 2 && me.using && match.now - me.using.since > 0.4) {
      match['hurt'](me, 1, 'chicken', -1);
      hits++;
    }
  }
  assert.equal(hits, 2);
  assert.ok(isOpen(match));
});

test('bots open loot boxes in whole games on every map, with either kind of ammo', () => {
  for (const [i, kind] of MAP_KINDS.entries()) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(31);
    const match = new Match(ids, random, {}, i % 2 ? 'endless' : 'limited');
    match.useMap(kind, 9);
    const bots = ids.map((id) => new Bot(id, random));
    for (let n = 0; n < 20 * 420 && !match.finished; n++) {
      for (const bot of bots) bot.think(match);
      match.tick();
    }
    assert.ok(match.finished, kind);
    assert.ok(match.lootOpened.length >= 1, `${kind}: ${match.lootOpened.length} opened`);
    assert.equal(new Set(match.lootOpened).size, match.lootOpened.length);
  }
});
