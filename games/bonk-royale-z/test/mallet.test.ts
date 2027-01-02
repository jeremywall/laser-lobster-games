import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { HALF, MAP_KINDS, nearestFree, SHORE } from '../src/arena.ts';
import type { Box, MapKind } from '../src/arena.ts';
import { newTally, pickAwards } from '../src/awards.ts';
import type { Entrant } from '../src/awards.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor, WHOOSH_EARSHOT } from '../src/cues.ts';
import { newGait } from '../src/gait.ts';
import { GNOME_HP } from '../src/gnomes.ts';
import { ALIEN_HP } from '../src/invasion.ts';
import type { Kraken } from '../src/kraken.ts';
import { chopAt, MALLET_SHOVE_UP, malletTilt, STRIKE, SWING_LASTS, swingAt } from '../src/mallet.ts';
import { Match } from '../src/match.ts';
import { createPerson } from '../src/people.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { PIGEON_HP } from '../src/pigeon.ts';
import type { Pigeon } from '../src/pigeon.ts';
import { RUMBLE_BONK, rumbleFor } from '../src/rumble.ts';
import { Self } from '../src/self.ts';
import { hasGun, MALLET, MAX_ARMOR, MAX_HP, MAX_SHIELD, SPECS, TICK_MS, WEAPONS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { giveGuns } from './guns.ts';
import { mapOf } from './maps.ts';

const DT = TICK_MS / 1000;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on a map with everything solid taken away, and no surprises, just as the fight starts. */
function fight(ids: string[], kind: MapKind = 'city') {
  const match = new Match(ids, seeded(1));
  match.useMap(kind, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  const arena = match.arena!;
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.pickups = [];
  arena.loot = [];
  arena.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, past: [], lows: [], shove: [0, 0] });
}
/** One swing, straight ahead unless told otherwise. Returns the state it made. */
function swing(match: Match, id = 'a', aim: [number, number] = [0, 0]): State {
  who(match, id).nextShot = 0;
  match.input(id, [0, 0], aim, true, 0, match.madeAt);
  match.tick();
  match.input(id, [0, 0], aim, false, 0, match.madeAt);
  return match.view();
}
const run = (match: Match, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    each?.();
    match.tick();
  }
};

test('everyone drops in with only a mallet, bots too, in slot 1', () => {
  assert.equal(WEAPONS[0], 'mallet');
  assert.equal(MALLET, 0);
  const match = new Match(['a', 'bot'], seeded(1));
  match.bots.add('bot');
  match.useMap('forest', 3);
  for (const p of match.view().players) {
    assert.equal(p.weapon, MALLET);
    assert.equal(p.owned, 1 << MALLET);
    assert.equal(hasGun(p.owned), false);
  }
});

test('the mallet does 25 a swing, one every 0.8 s, and takes 4 to knock out someone with no shield', () => {
  assert.deepEqual([SPECS.mallet.damage, SPECS.mallet.every, SPECS.mallet.range], [25, 0.8, 3]);
  const match = fight(['a', 'b', 'c']);
  put(match, 'c', 80, 80);
  put(match, 'a', 0, 0);
  const b = who(match, 'b');
  let swings = 0;
  const landed: number[] = [];
  // Holding fire down, with b put back in front each time.
  for (let i = 0; i < 80 && b.alive; i++) {
    put(match, 'b', 0, 2);
    match.input('a', [0, 0], [0, 0], true, 0, match.madeAt);
    match.tick();
    const { swings: now, hits } = match.view();
    if (now.length === 0) continue;
    swings++;
    landed.push(i);
    assert.deepEqual(hits, [['a', 'b', 25]]);
  }
  assert.equal(b.alive, false);
  assert.equal(swings, 4);
  for (let i = 1; i < landed.length; i++) assert.equal(landed[i]! - landed[i - 1]!, 16, '0.8 s apart');
  assert.deepEqual(match.view().outs, [['a', 'b', MALLET]]);
  assert.equal(who(match, 'a').tally.shots, 0, 'swings are not shots');
});

test('it reaches about 3 units, in front of you, and no further', () => {
  const hits = (x: number, z: number, aim: [number, number] = [0, 0], y = 0) => {
    const match = fight(['a', 'b', 'c']);
    put(match, 'c', 80, 80);
    put(match, 'a', 0, 0);
    put(match, 'b', x, z, y);
    return swing(match, 'a', aim).bonks.some(([, on]) => on === 'b');
  };
  assert.equal(hits(0, 3), true);
  assert.equal(hits(0, 3.6), true, 'the reach is to the near side of them');
  assert.equal(hits(0, 4), false);
  assert.equal(hits(1.2, 2), true, 'a bit to the side');
  assert.equal(hits(3, 0), false, 'right beside you');
  assert.equal(hits(0, -2), false, 'behind you');
  assert.equal(hits(0, -2, [Math.PI, 0]), true, 'until you turn round');
  assert.equal(hits(0, 0.3, [Math.PI, 0]), true, 'on top of you, any way will do');
  assert.equal(hits(0, 2, [0, 1.4]), false, 'swinging at the sky');
  assert.equal(hits(0, 1, [0, 0], 6), false, 'well above you');
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 10);
  const miss = swing(match);
  assert.deepEqual([miss.swings, miss.bonks, miss.hits, miss.shots], [['a'], [], [], []]);
});

test("it can't hit through walls, but can over a low fence", () => {
  const across = (h: number) => {
    const match = fight(['a', 'b']);
    match.arena!.boxes.push({ x0: -5, x1: 5, z0: 1, z1: 1.3, h, look: 'fence', tint: 0 } as Box);
    put(match, 'a', 0, 0);
    put(match, 'b', 0, 2.4);
    swing(match);
    return who(match, 'b').hp;
  };
  assert.equal(across(4), MAX_HP);
  assert.equal(across(1.1), MAX_HP - 25);
});

test('shields and armor take it like any other hit', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 2);
  Object.assign(who(match, 'b'), { shield: MAX_SHIELD, armor: MAX_ARMOR });
  swing(match);
  const b = who(match, 'b');
  assert.deepEqual([b.hp, b.shield, b.armor], [MAX_HP, MAX_SHIELD - 25, MAX_ARMOR]);
});

test('a hit sends them flying back, away from you and up', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 1, 2);
  swing(match);
  let top = 0;
  run(match, 1.5, () => { top = Math.max(top, who(match, 'b').y); });
  const b = who(match, 'b');
  const flown = Math.hypot(b.x - 1, b.z - 2);
  assert.ok(flown > 4 && flown < 9, `flew ${flown}`);
  assert.ok(Math.abs(Math.atan2(b.x - 1, b.z - 2) - Math.atan2(1, 2)) < 0.05, 'straight away from a');
  assert.ok(top > 0.6, `up ${top}`);
  assert.equal(b.y, 0, 'and back on the ground');
  assert.deepEqual([who(match, 'a').x, who(match, 'a').z], [0, 0]);
});

test('being sent flying never does fall damage, even off a roof', () => {
  const match = fight(['a', 'b']);
  match.arena!.boxes.push({ x0: -10, x1: 10, z0: -10, z1: 10, h: 20, look: 'building', tint: 0 } as Box);
  put(match, 'a', 0, 7, 20);
  put(match, 'b', 0, 9, 20);
  swing(match);
  run(match, 4);
  const b = who(match, 'b');
  assert.ok(b.z > 10 && b.y === 0, `at ${b.z}, ${b.y} up`);
  assert.equal(b.hp, MAX_HP - 25);
});

test("the mallet can't be dropped or lost, and an SMG is left behind like any gun", () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 2);
  put(match, 'c', 60, 0);
  match['hurt'](who(match, 'b'), 500, 'a', MALLET);
  assert.deepEqual(match.drops.map((d) => d.kind), ['health'], 'nothing but the mallet: no gun to leave');
  giveGuns([who(match, 'c')]);
  match.drops = [];
  match['hurt'](who(match, 'c'), 500, 'a', MALLET);
  assert.deepEqual(match.drops.map((d) => d.kind), ['smg', 'health']);
  // Picking up a gun switches to it, and the mallet's still there to swap to.
  const a = who(match, 'a');
  match.phase = 'play';
  match.drops = [{ id: 99, kind: 'smg', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, until: Infinity }];
  match['grabPickups']();
  assert.equal(WEAPONS[a.weapon], 'smg');
  match.pickWeapon('a', MALLET);
  assert.equal(a.weapon, MALLET);
});

test('it works on whatever guns work on: aliens, gnomes, the sasquatch, zoo animals, the pigeon and tentacles', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 80, 80);
  who(match, 'a').yaw = 0;
  const at = { x: 0, y: 0, z: 2, past: [] };
  match.aliens = [{ ...at, id: 1, ufo: 1, mode: 1, hp: ALIEN_HP } as never];
  match['swing'](who(match, 'a'));
  assert.equal(match.aliens[0]!.hp, ALIEN_HP - 25);
  match.aliens = [];

  match.gnomes = [{ ...at, id: 4, mode: 1, hp: GNOME_HP } as never];
  match['swing'](who(match, 'a'));
  assert.equal(match.gnomes.length, 0, 'one bonk pops a gnome');
  assert.equal(who(match, 'a').tally.gnomes, 1);

  match.squatch = { ...at, yaw: 0, mode: 1 } as never;
  match['swing'](who(match, 'a'));
  assert.equal(match['shrugs'].length, 1, 'it does nothing to the sasquatch');
  match.squatch = null;

  match.animals = [{ ...at, id: 2, kind: 'gorilla', yaw: Math.PI, mode: 1 } as never];
  match['swing'](who(match, 'a'));
  assert.deepEqual(match['spooks'], [[2, 'a']]);
  match.animals = [];

  const pigeon = { ...at, yaw: 0, stage: 1, hp: PIGEON_HP } as unknown as Pigeon;
  match.pigeon = pigeon;
  match['swing'](who(match, 'a'));
  assert.equal(pigeon.hp, PIGEON_HP - 25);
  match.pigeon = null;

  const kraken = { since: 0, sleeping: false, tentacles: [{ id: 7, x: 0, z: 2, mode: 2, since: 0, until: 99, hp: 100, tx: 0, tz: 0 }] } as unknown as Kraken;
  match.kraken = kraken;
  match['swing'](who(match, 'a'));
  assert.equal(kraken.tentacles[0]!.hp, 75);
  match.kraken = null;

  assert.deepEqual(match['bonks'].map(([, on]) => on), ['alien:1', 'gnome:4', 'sasquatch', 'zoo:2', 'pigeon', 'tentacle:7']);
  assert.equal(who(match, 'a').tally.bonks, 6);
});

test("ghosts can't be bonked", () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'c', 60, 0);
  Object.assign(who(match, 'b'), { alive: false, ghost: true, x: 0, z: 2, y: 0 });
  assert.deepEqual(swing(match).bonks, []);
});

test('everyone near hears a whoosh for a miss and a squeaky bonk for a hit', () => {
  const match = fight(['a', 'b', 'c']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, WHOOSH_EARSHOT - 5);
  put(match, 'c', 0, WHOOSH_EARSHOT + 5);
  const before = match.view();
  const miss = swing(match);
  const heard = (after: State, id: string) => cuesFor(before, after, id).filter((c) => c === 'bonk' || c === 'whoosh' || c === 'hit');
  assert.deepEqual(heard(miss, 'a'), [], 'your own whoosh plays as you swing');
  assert.deepEqual(heard(miss, 'b'), ['whoosh']);
  assert.deepEqual(heard(miss, 'c'), []);
  put(match, 'b', 0, 2);
  const hit = swing(match);
  for (const id of ['a', 'b', 'c']) assert.deepEqual(heard(hit, id), ['bonk'], id);
});

test('your controller thunks when your mallet lands, and not when it misses', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 9);
  assert.equal(rumbleFor(swing(match), 'a'), null);
  put(match, 'b', 0, 2);
  const hit = swing(match);
  assert.deepEqual(rumbleFor(hit, 'a'), RUMBLE_BONK);
  assert.ok(rumbleFor(hit, 'b'), 'and theirs rumbles as they are hit');
});

test('your own browser pops you up off the ground as the server does', () => {
  const match = fight(['a', 'b']);
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 2);
  const self = new Self(match.arena!, match.view().players[1]!);
  self.pop(MALLET_SHOVE_UP);
  assert.equal(self.body.vy, MALLET_SHOVE_UP);
  self.body.y = 3;
  self.body.vy = -1;
  self.pop(MALLET_SHOVE_UP);
  assert.equal(self.body.vy, -1, 'not in the air');
});

test('a swing winds up, comes down in front, and goes back to rest', () => {
  assert.equal(swingAt(-1), 0);
  assert.equal(swingAt(Infinity), 0);
  assert.equal(swingAt(SWING_LASTS), 0);
  assert.ok(swingAt(0.05) < 0, 'winding up');
  assert.equal(swingAt(0.2), 1);
  assert.ok(SWING_LASTS < SPECS.mallet.every, 'over before the next one');
  for (let t = 0; t < 0.6; t += 0.005) assert.ok(Math.abs(swingAt(t + 0.005) - swingAt(t)) < 0.2, `a jump at ${t}`);
  assert.ok(malletTilt(1).tip > 1.4 && malletTilt(0).tip < 0.5);
});

test('the whole body goes with a swing, and the mallet lands at just the moment it always did', (t) => {
  // As it was before anyone swung it from a recording (1.11.0).
  for (const [since, strike] of [[0, 0], [0.03, -0.15], [0.06, -0.3], [0.1, -0.0432], [0.13, 0.4864], [0.15, 1], [0.27, 1], [0.41, 0.5], [0.55, 0]] as const) {
    assert.ok(Math.abs(swingAt(since) - strike) < 1e-3, `${since}: ${swingAt(since)}`);
  }
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  for (const speed of [0, WALK_SPEED]) {
    const p = createPerson('#ff0000', 0, 'simple');
    const gait = { ...newGait(), speed, vz: speed, was: speed };
    const spot = new Vector3();
    const at = (name: string) => p.group.getObjectByName(name)!.getWorldPosition(spot).clone();
    const frame = (since: number) => {
      p.pose({ gait, pitch: 0, weapon: 'mallet', airborne: false, hurt: 0, swing: swingAt(since), swung: since });
      p.group.updateMatrixWorld(true);
      const [ax, , az] = at('ankle0').toArray();
      return { head: at('head'), hand: at('wrist0'), ankles: [ax, az] };
    };
    const rest = frame(Infinity);
    const seen: [number, ReturnType<typeof frame>][] = [];
    for (let since = 0; since < SWING_LASTS + 0.1; since += 0.005) {
      now += 5;
      const f = frame(since);
      // Both feet stay where they are.
      assert.ok(Math.hypot(f.ankles[0]! - rest.ankles[0]!, f.ankles[1]! - rest.ankles[1]!) < 0.03, `a foot moved at ${since}`);
      const was = seen.at(-1)?.[1];
      if (was) assert.ok(f.head.distanceTo(was.head) < 0.09 && f.hand.distanceTo(was.hand) < 0.16, `a jump at ${since}`);
      seen.push([since, f]);
    }
    // They fold over, and the hands come down, just as it lands: 95% of the way by then, and not half the way 0.04 s before.
    const lowest = Math.min(...seen.map(([, f]) => f.hand.y));
    const down = (since: number) => (rest.hand.y - seen.find(([s]) => s >= since - 1e-9)![1].hand.y) / (rest.hand.y - lowest);
    assert.ok(down(STRIKE) > 0.9 && down(STRIKE - 0.04) < 0.5, `${down(STRIKE)} ${down(STRIKE - 0.04)}`);
    const bow = seen.find(([s]) => s >= STRIKE + 0.02)![1];
    assert.ok(bow.head.z - rest.head.z > 0.15 && rest.head.y - bow.head.y > 0.12, `bent right over: ${bow.head.z - rest.head.z} ${rest.head.y - bow.head.y}`);
    // And they end up as someone who never swung it, who's shifted their weight a little meanwhile.
    const after = frame(Infinity);
    const end = seen.at(-1)![1];
    assert.ok(end.head.distanceTo(after.head) < 1e-6 && end.hand.distanceTo(after.hand) < 1e-6);
  }
  assert.deepEqual(chopAt(-1), { at: 0, shows: 0 });
  assert.equal(chopAt(SWING_LASTS).shows, 0);
});

test('there is an award for the most mallet hits, and nobody who bonked anyone is a Pacifist', () => {
  const entrant = (id: string, bonks: number): Entrant => ({ id, bot: false, kills: 0, alive: true, by: '', tally: { ...newTally(), bonks, lasted: 100 } });
  const awards = pickAwards([entrant('a', 3), entrant('b', 8), entrant('c', 0)], 100);
  assert.deepEqual(awards.find(([kind]) => kind === 'mallet'), ['mallet', 'b', 8]);
  assert.equal(awards.find(([kind]) => kind === 'pacifist')?.[1], 'c');
  assert.ok(!pickAwards([entrant('a', 1), entrant('b', 1)], 100).some(([kind]) => kind === 'pacifist'));
});

test('the SMG is the most common gun on every map, and there is nearly always a gun near where you land', () => {
  for (const kind of MAP_KINDS) {
    const walks: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const arena = mapOf(kind, seed * 101);
      const count = (gun: string) => arena.pickups.filter((p) => p.kind === gun).length;
      for (const gun of ['shotgun', 'sniper', 'rpg']) assert.ok(count('smg') > count(gun), `${kind} ${seed}: ${count('smg')} SMGs, ${count(gun)} ${gun}s`);
      assert.equal(count('flame'), 0);
      const guns = arena.pickups.filter((p) => (WEAPONS as string[]).includes(p.kind));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const ring = (arena.round ? SHORE : HALF) * 0.62;
        const spot = nearestFree(arena, Math.sin(a) * ring, Math.cos(a) * ring, 1);
        walks.push(Math.min(...guns.map((g) => Math.hypot(g.x - spot.x, g.z - spot.z))));
      }
    }
    walks.sort((a, b) => a - b);
    // Walking is 9 units a second, so most are within 3 seconds, and nearly all within 5.
    assert.ok(walks[Math.floor(walks.length * 0.6)]! < 27, `${kind}: ${walks[Math.floor(walks.length * 0.6)]}`);
    assert.ok(walks[Math.floor(walks.length * 0.95)]! < 45, `${kind}: ${walks[Math.floor(walks.length * 0.95)]}`);
  }
});

// --- Bots ---

test('a bot looks for a gun before anything else, even with someone in sight', () => {
  const match = fight(['bot', 'b']);
  put(match, 'bot', 0, 0);
  put(match, 'b', 0, 40);
  who(match, 'bot').hp = 60;
  match.arena!.pickups = [{ x: 0, z: -40, y: 0, kind: 'smg' }, { x: 8, z: 0, y: 0, kind: 'health' }];
  match.pickupBackAt = [0, 0];
  const bot = new Bot('bot', seeded(4));
  run(match, 7, () => {
    put(match, 'b', 0, 40);
    bot.think(match);
  });
  assert.ok(hasGun(who(match, 'bot').owned), `at ${who(match, 'bot').z}`);
});

test('with no gun about, a bot closes in and bonks people with its mallet', () => {
  for (const skill of ['easy', 'normal', 'hard'] as const) {
    const match = fight(['bot', 'b']);
    put(match, 'bot', 0, 0);
    put(match, 'b', 0, 40);
    who(match, 'b').hp = 1e6;
    const bot = new Bot('bot', seeded(4), skill);
    run(match, 50, () => {
      match.playTime = Math.min(match.playTime, 30);
      bot.think(match);
    });
    const { bonks } = who(match, 'bot').tally;
    assert.ok(bonks >= 4, `${skill}: ${bonks} bonks`);
    assert.equal(who(match, 'bot').weapon, MALLET);
  }
});

test('a bot with a gun swaps to its mallet when someone is right up close, and back when they are not', () => {
  const match = fight(['bot', 'b']);
  giveGuns([who(match, 'bot')]);
  const bot = new Bot('bot', seeded(4));
  const stand = (z: number) => run(match, 0.5, () => {
    put(match, 'bot', 0, 0);
    put(match, 'b', 0, z);
    bot.think(match);
  });
  stand(20);
  assert.equal(WEAPONS[who(match, 'bot').weapon], 'smg');
  stand(2.5);
  assert.equal(WEAPONS[who(match, 'bot').weapon], 'mallet');
  stand(20);
  assert.equal(WEAPONS[who(match, 'bot').weapon], 'smg');
});

test('bots with only mallets still play a whole game to the end', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const match = fight(ids);
  const bots = ids.map((id, i) => new Bot(id, seeded(i + 2)));
  run(match, 370, () => {
    if (match.phase === 'play') for (const bot of bots) bot.think(match);
  });
  assert.notEqual(match.phase, 'play');
  assert.ok(match.players.some((p) => p.tally.bonks > 0));
});
