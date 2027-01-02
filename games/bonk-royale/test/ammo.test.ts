import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickOptions } from '@lobster/game-sdk';
import type { GameContext } from '@lobster/game-sdk';
import { AMMO, ammoModeOf, freshRounds, levelOf, LoadedGuess, loadsLeft, nextWeapon, noRounds, ReloadClock, SWITCH_AFTER } from '../src/ammo.ts';
import type { AmmoMode, Rounds } from '../src/ammo.ts';
import { AMMO_COUNT, buildArena, MAP_KINDS } from '../src/arena.ts';
import type { MapKind, PickupSpot } from '../src/arena.ts';
import { Bot, LOW_LOADS } from '../src/bot.ts';
import { ALIEN_HP } from '../src/invasion.ts';
import { manifest } from '../src/manifest.ts';
import { Match } from '../src/match.ts';
import { PIGEON_HP } from '../src/pigeon.ts';
import type { Pigeon } from '../src/pigeon.ts';
import { game } from '../src/server.ts';
import { hasWeapon, MALLET, PICKUPS, SPECS, TICK_MS, WEAPONS } from '../src/shared.ts';
import type { PickupKind, State, WeaponId } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

const DT = TICK_MS / 1000;
const slot = (w: WeaponId) => WEAPONS.indexOf(w);
const GUNS = ['smg', 'shotgun', 'sniper', 'rpg'] as const;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on an empty field with no surprises, just as the fight starts. */
function fight(ids: string[], mode?: AmmoMode, kind: MapKind = 'city') {
  const match = new Match(ids, seeded(1), {}, mode);
  match.useMap(kind, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  const arena = match.arena!;
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.valleys = [];
  arena.pickups = [];
  arena.loot = [];
  arena.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  match.players.forEach((p, i) => put(match, p.id, i * 60, i * 60));
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, past: [], lows: [], shove: [0, 0] });
}
const run = (match: Match, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    each?.();
    match.tick();
  }
};
/** Holds the trigger (or not) for some time, and says how many shots that was. */
function hold(match: Match, id: string, seconds: number, fire = true): number {
  const before = who(match, id).tally.shots;
  run(match, seconds, () => match.input(id, [0, 0], [0, 0.4], fire, 0, match.madeAt));
  return who(match, id).tally.shots - before;
}
const rounds = (match: Match, id: string, w: WeaponId): Rounds => [...who(match, id).ammo[slot(w)]!];
function lay(match: Match, kind: PickupKind, x = 0, z = 0) {
  match.arena!.pickups.push({ x, z, y: 0, kind } as PickupSpot);
  match.pickupBackAt.push(0);
}

test('the lobby offers Ammo on every site, starting on Limited', () => {
  const option = manifest.options?.find((o) => o.key === 'ammo');
  assert.equal(option?.label, 'Ammo');
  assert.deepEqual(option!.choices.map((c) => c.label), ['Limited', 'Endless']);
  assert.ok(!manifest.testOptions?.some((o) => o.key === 'ammo'));
  for (const people of [1, 4, 8]) assert.equal(pickOptions(manifest.options!, undefined, people).ammo, 'limited');
  assert.equal(pickOptions(manifest.options!, { ammo: 'endless' }, 3).ammo, 'endless');
  assert.deepEqual([{ ammo: 'limited' }, { ammo: 'endless' }, { ammo: 'silly' }, {}].map((o) => ammoModeOf(o as Record<string, string>)),
    ['limited', 'endless', 'limited', 'limited']);
});

test('the server plays with the ammo the host picked', () => {
  const limited = (options: Record<string, string>) => {
    const live = game.create({
      players: [{ id: 'a', name: 'A', color: '#f00' }], hostId: 'a', testOptions: {}, options,
      sync() {}, after: () => () => {}, every: () => () => {}, finish() {},
    } satisfies GameContext);
    return (live.view('a') as State).limited;
  };
  assert.deepEqual([limited({}), limited({ ammo: 'limited' }), limited({ ammo: 'endless' })], [true, true, false]);
});

test('guns come with their ammo, loaded and spare, and the mallet needs none', () => {
  const match = fight(['a']);
  const expect: Record<(typeof GUNS)[number], Rounds> = { smg: [30, 60], shotgun: [6, 12], sniper: [4, 8], rpg: [1, 3] };
  assert.deepEqual(match.view().players[0]!.ammo, []);
  for (const gun of GUNS) {
    assert.ok(match['take'](who(match, 'a'), gun));
    assert.deepEqual(rounds(match, 'a', gun), expect[gun], gun);
    assert.equal(who(match, 'a').weapon, slot(gun), 'a new gun is switched to');
  }
  assert.deepEqual(match.view().players[0]!.ammo, GUNS.map((g) => [slot(g), ...expect[g]]));
  assert.deepEqual(freshRounds(MALLET), [0, 0]);
});

test('a gun fires what is loaded, then reloads by itself, and no more until it is done', () => {
  for (const gun of GUNS) {
    const match = fight(['a']);
    giveGuns(match.players, gun);
    const { clip, spare, reload } = AMMO[gun]!;
    // Long enough to empty it, but not to reload it as well.
    let shots = 0;
    let ticks = 0;
    while (who(match, 'a').reloadAt === 0) {
      shots += hold(match, 'a', DT);
      assert.ok(++ticks < 400, gun);
    }
    assert.equal(shots, clip, `${gun} fired ${shots}`);
    assert.deepEqual(rounds(match, 'a', gun), [0, spare]);
    const left = match.view().players[0]!.reload;
    assert.ok(left > reload - 2 * DT && left <= reload, `${gun}: ${left} left`);
    assert.equal(hold(match, 'a', reload - 2 * DT), 0, 'nothing fires while it reloads');
    hold(match, 'a', 4 * DT, false);
    assert.equal(match.view().players[0]!.reload, 0);
    assert.deepEqual(rounds(match, 'a', gun), [clip, spare - clip]);
    assert.equal(hold(match, 'a', DT) > 0, true, 'and it fires again');
  }
});

test('reloading takes 1.5 to 2.5 s, and each gun takes its own time', () => {
  const times = GUNS.map((g) => AMMO[g]!.reload);
  for (const t of times) assert.ok(t >= 1.5 && t <= 2.5);
  assert.equal(new Set(times).size, GUNS.length);
});

test('you can reload early, which keeps what was loaded, but not a full gun or with nothing spare', () => {
  const match = fight(['a']);
  giveGuns(match.players);
  const a = who(match, 'a');
  match.reload('a');
  assert.equal(a.reloadAt, 0, 'full');
  const shots = hold(match, 'a', 0.5);
  hold(match, 'a', DT, false);
  match.reload('a');
  assert.ok(a.reloadAt > 0);
  const due = a.reloadAt;
  run(match, 0.5);
  match.reload('a');
  assert.equal(a.reloadAt, due, 'asking again does not start it over');
  run(match, 1.1);
  assert.deepEqual(rounds(match, 'a', 'smg'), [30, 60 - shots]);
  a.ammo[slot('smg')] = [12, 5];
  match.reload('a');
  run(match, 1.6);
  assert.deepEqual(rounds(match, 'a', 'smg'), [17, 0], 'only what is spare');
  match.reload('a');
  assert.equal(a.reloadAt, 0, 'nothing spare');
  match.pickWeapon('a', MALLET);
  match.reload('a');
  assert.equal(a.reloadAt, 0, 'a mallet');
});

test('swapping weapons cancels a reload, so swinging the mallet does too, and so does dancing', () => {
  const match = fight(['a']);
  giveGuns(match.players);
  const a = who(match, 'a');
  const begin = () => {
    match.pickWeapon('a', slot('smg'));
    a.ammo[slot('smg')] = [3, 60];
    match.reload('a');
    assert.ok(a.reloadAt > 0);
  };
  begin();
  match.pickWeapon('a', slot('smg'));
  assert.ok(a.reloadAt > 0, 'picking the same gun changes nothing');
  match.pickWeapon('a', MALLET);
  assert.equal(a.reloadAt, 0);
  let swings = 0;
  run(match, 2, () => {
    match.input('a', [0, 0], [0, 0], true, 0, match.madeAt);
    swings += match.view().swings.length;
  });
  assert.ok(swings > 1);
  assert.deepEqual(rounds(match, 'a', 'smg'), [3, 60], 'nothing went in');
  begin();
  match.input('a', [0, 0], [0, 0], false, 0, match.madeAt);
  match.dance('a', 1);
  assert.equal(a.reloadAt, 0);
  a.dance = 0;
  begin();
  // Finding a new gun switches to it.
  match['take'](a, 'shotgun');
  assert.equal(a.reloadAt, 0);
});

test('an empty gun you swap back to starts reloading by itself', () => {
  const match = fight(['a']);
  giveGuns(match.players);
  const a = who(match, 'a');
  a.ammo[slot('smg')] = [0, 40];
  a.weapon = MALLET;
  run(match, 0.5);
  assert.equal(a.reloadAt, 0, 'not while it is put away');
  match.pickWeapon('a', slot('smg'));
  run(match, 1.6);
  assert.deepEqual(rounds(match, 'a', 'smg'), [30, 10]);
});

test('out of ammo, you switch to a gun that has some, or to the mallet, and cannot pick the empty one', () => {
  const match = fight(['a']);
  giveGuns(match.players, 'shotgun');
  giveGuns(match.players);
  const a = who(match, 'a');
  a.ammo[slot('smg')] = [2, 0];
  assert.equal(hold(match, 'a', 0.25), 2);
  assert.equal(a.weapon, slot('smg'), 'a moment for the last shot');
  hold(match, 'a', SWITCH_AFTER, false);
  assert.equal(a.weapon, slot('shotgun'));
  match.pickWeapon('a', slot('smg'));
  assert.equal(a.weapon, slot('shotgun'), 'nothing in it');
  a.ammo[slot('shotgun')] = [0, 0];
  run(match, 0.5);
  assert.equal(a.weapon, MALLET);
});

test('the next weapon is the best loaded gun, then the best that needs reloading, then the mallet', () => {
  const owned = 0b11111;
  const have = (some: Partial<Record<WeaponId, Rounds>>) => {
    const ammo = noRounds();
    for (const [w, r] of Object.entries(some)) ammo[slot(w as WeaponId)] = r;
    return WEAPONS[nextWeapon(owned, ammo)];
  };
  assert.equal(have({ smg: [1, 0], shotgun: [6, 0], rpg: [0, 3] }), 'shotgun');
  assert.equal(have({ smg: [0, 60], sniper: [0, 8] }), 'sniper');
  assert.equal(have({}), 'mallet');
  assert.equal(nextWeapon(1, WEAPONS.map(() => [9, 9])), MALLET, 'only guns they have');
});

test('there is only ever one of each gun: another one adds its ammo to yours', () => {
  const match = fight(['a']);
  giveGuns(match.players);
  const a = who(match, 'a');
  a.ammo[slot('smg')] = [10, 5];
  a.weapon = MALLET;
  lay(match, 'smg');
  match.tick();
  assert.deepEqual(rounds(match, 'a', 'smg'), [10, 95]);
  assert.equal(a.weapon, MALLET, 'it does not swap you off what you are holding');
  assert.deepEqual(match.view().gone, [0], 'and it is gone');
  // With nothing left to shoot, more ammo brings your gun back out.
  a.ammo[slot('smg')] = [0, 0];
  match['take'](a, 'smg');
  assert.equal(a.weapon, slot('smg'));
});

test('an ammo box gives some for every gun you carry, and you cannot take one with no gun', () => {
  const match = fight(['a']);
  const a = who(match, 'a');
  lay(match, 'ammo');
  run(match, 0.5);
  assert.deepEqual(match.view().gone, [], 'nothing to put it in');
  giveGuns([a], 'rpg');
  giveGuns([a]);
  match.tick();
  assert.deepEqual(match.view().gone, [0]);
  assert.deepEqual(rounds(match, 'a', 'smg'), [30, 60 + AMMO.smg!.box]);
  assert.deepEqual(rounds(match, 'a', 'rpg'), [1, 3 + AMMO.rpg!.box]);
  assert.deepEqual(rounds(match, 'a', 'sniper'), [0, 0], 'none for a gun you do not have');
  assert.ok(!hasWeapon(a.owned, slot('sniper')));
  // It comes back like any other pickup.
  put(match, 'a', 50, 50);
  run(match, 31);
  assert.deepEqual(match.view().gone, []);
});

test('ammo boxes are all around every map, but not with endless ammo, and nothing else moves', () => {
  for (const kind of MAP_KINDS) {
    const [limited, endless] = [buildArena(kind, 5), buildArena(kind, 5, false)];
    const boxes = limited.pickups.filter((p) => p.kind === 'ammo');
    assert.equal(boxes.length, AMMO_COUNT, kind);
    assert.deepEqual(limited.pickups.filter((p) => p.kind !== 'ammo'), endless.pickups);
    assert.deepEqual(limited.boxes, endless.boxes);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const here = boxes.filter((b) => b.x * sx > 0 && b.z * sz > 0).length;
      assert.ok(here >= 4, `${kind}: ${here} in one quarter`);
    }
  }
});

test('knocked out, you leave your best gun with what is left in it', () => {
  const match = fight(['a', 'b', 'c']);
  const [a, b] = [who(match, 'a'), who(match, 'b')];
  giveGuns([a], 'shotgun');
  giveGuns([a]);
  a.ammo[slot('shotgun')] = [2, 1];
  match['knockOut'](a, 'zone', -1);
  const gun = match.drops.find((d) => d.kind === 'shotgun')!;
  assert.deepEqual(gun.rounds, [2, 1]);
  assert.equal(match.drops.length, 2, 'the gun and some health');
  Object.assign(b, { x: gun.x, y: gun.y, z: gun.z });
  match['grabPickups']();
  assert.deepEqual(rounds(match, 'b', 'shotgun'), [2, 1]);
  // Someone who has one already gets those shots as spare.
  match.drops = [{ ...gun, id: 90 }];
  match['grabPickups']();
  assert.deepEqual(rounds(match, 'b', 'shotgun'), [2, 4]);
});

test('the best gun you leave is the best with anything in it, and an empty one is not switched to', () => {
  const match = fight(['a', 'b', 'c']);
  const [a, b, c] = match.players as [typeof match.players[0], typeof match.players[0], typeof match.players[0]];
  giveGuns([a], 'rpg');
  giveGuns([a]);
  a.ammo[slot('rpg')] = [0, 0];
  match['knockOut'](a, 'zone', -1);
  assert.deepEqual(match.drops.map((d) => d.kind), ['smg', 'health']);
  match.drops = [];
  giveGuns([b]);
  b.ammo[slot('smg')] = [0, 0];
  match['knockOut'](b, 'zone', -1);
  assert.deepEqual(match.drops.map((d) => [d.kind, d.rounds]), [['smg', [0, 0]], ['health', undefined]]);
  assert.ok(match['take'](c, 'smg', [0, 0]));
  assert.equal(c.weapon, MALLET);
  assert.ok(!match['take'](c, 'smg', [0, 0]), 'a second empty one is no use');
  assert.ok(match['take'](c, 'ammo'), 'but now an ammo box is');
  assert.equal(c.weapon, slot('smg'));
});

test("guns from aliens, the pigeon and the pirates' chest come with ammo", () => {
  const match = fight(['a']);
  const a = who(match, 'a');
  // An alien's drop, with the dice loaded for a gun.
  match['random'] = () => 0.95;
  match.aliens = [{ id: 1, ufo: 1, mode: 1, hp: ALIEN_HP, x: 0, y: 0, z: 0, past: [] } as never];
  match['hurtAlien'](match.aliens[0]!, 500, 'a');
  const pigeon = { x: 30, y: 0, z: 0, yaw: 0, stage: 1, hp: PIGEON_HP, loot: { x: 30, y: 0, z: 0 }, past: [] } as unknown as Pigeon;
  match.pigeon = pigeon;
  match['hurtPigeon'](PIGEON_HP, 'a');
  const guns = match.drops.filter((d) => (WEAPONS as string[]).includes(d.kind));
  assert.ok(guns.length >= 2);
  for (const d of guns) {
    a.owned = 1;
    a.ammo = noRounds();
    assert.ok(match['take'](a, d.kind, d.rounds));
    assert.deepEqual(a.ammo[slot(d.kind as WeaponId)], freshRounds(slot(d.kind as WeaponId)));
  }
  a.owned = 1;
  a.ammo = noRounds();
  match['openChest'](a);
  assert.deepEqual(a.ammo[a.weapon], freshRounds(a.weapon));
  assert.notEqual(a.weapon, MALLET);
  // And if you have them all, it's more ammo for one of them.
  a.owned = 0b111111;
  a.ammo = WEAPONS.map((): Rounds => [1, 0]);
  match['openChest'](a);
  const { clip, spare } = AMMO[WEAPONS[a.weapon]!]!;
  assert.deepEqual(a.ammo[a.weapon], [1, clip + spare]);
});

test('endless ammo plays as it always has: no reloading, no numbers, no boxes, and a second gun stays put', () => {
  const match = fight(['a'], 'endless');
  const a = who(match, 'a');
  assert.ok(match['take'](a, 'smg'));
  const shots = hold(match, 'a', 20);
  assert.ok(Math.abs(shots - 20 / SPECS.smg.every) <= 2, `${shots} shots without a break`);
  match.reload('a');
  assert.equal(a.reloadAt, 0);
  const [view] = match.view().players;
  assert.deepEqual([view!.ammo, view!.reload, match.view().limited], [[], 0, false]);
  assert.equal(match['take'](a, 'smg'), false);
  assert.equal(match['take'](a, 'ammo'), false);
  const whole = new Match(['a'], seeded(1), {}, 'endless');
  whole.useMap('forest', 3);
  assert.ok(!whole.arena!.pickups.some((p) => p.kind === 'ammo'));
  match['knockOut'](a, 'zone', -1);
  assert.ok(match.drops.every((d) => d.rounds === undefined));
  assert.ok(PICKUPS.includes('ammo'));
});

test('the ammo sign: time to reload, nearly out, or empty', () => {
  assert.equal(levelOf(slot('smg'), [30, 60]), 'full');
  assert.equal(levelOf(slot('smg'), [20, 60]), 'fine');
  assert.equal(levelOf(slot('smg'), [10, 60]), 'reload');
  assert.equal(levelOf(slot('smg'), [20, 0]), 'fine');
  assert.equal(levelOf(slot('smg'), [15, 0]), 'low');
  assert.equal(levelOf(slot('smg'), [0, 0]), 'empty');
  assert.equal(levelOf(slot('rpg'), [1, 3]), 'full');
  assert.equal(levelOf(slot('rpg'), [1, 0]), 'low');
  assert.equal(levelOf(MALLET, [0, 0]), 'full');
});

test('your browser counts your shots off before the server hears about them', () => {
  const guess = new LoadedGuess();
  assert.equal(guess.left(5, 1000, 100), 5);
  guess.shot(1000);
  guess.shot(1050);
  assert.equal(guess.left(5, 1060, 100), 3);
  // The server's count has the first of them in it by now.
  assert.equal(guess.left(4, 1120, 100), 3);
  assert.equal(guess.left(3, 1200, 100), 3);
  guess.shot(1200);
  guess.shot(1201);
  assert.equal(guess.left(1, 1202, 100), 0, 'never less than nothing');
  guess.clear();
  assert.equal(guess.left(1, 1202, 100), 1);
});

test('a reload runs smoothly between updates, sounds each step once, and stops when the server says', () => {
  const smg = slot('smg');
  const clock = new ReloadClock();
  const marks = [[0.2, 'out'], [0.6, 'in'], [0.9, 'rack']] as const;
  assert.equal(clock.at(smg, 0), null);
  clock.note(smg, 1.5, 0);
  assert.equal(clock.at(smg, 0), 0);
  assert.equal(clock.at(slot('rpg'), 0), null, 'only the gun it is for');
  const heard: string[] = [];
  let was = -1;
  for (let now = 0; now <= 1600; now += 16) {
    // Updates that come unevenly.
    if (now % 48 === 0) clock.note(smg, Math.max(0.01, 1.5 - (now - (now % 96 ? 20 : 0)) / 1000), now);
    const at = clock.at(smg, now)!;
    assert.ok(at >= was - 0.03 && at <= 1, `${was} to ${at}`);
    was = at;
    heard.push(...clock.steps(smg, now, marks));
  }
  assert.deepEqual(heard, ['out', 'in', 'rack']);
  clock.note(smg, 0, 1700);
  assert.equal(clock.at(smg, 1700), null);
  assert.deepEqual(clock.steps(smg, 1700, marks), []);
  clock.note(smg, 1.5, 2000);
  assert.ok(clock.at(smg, 2000)! < 0.01, 'and starts over next time');
});

// --- Bots ---

/** A bot at the origin facing b, who's too tough to be knocked out. */
function duel(distance: number, seconds: number, setUp: (match: Match) => void = () => {}) {
  const match = fight(['bot', 'b']);
  who(match, 'b').hp = 1e9;
  giveGuns([who(match, 'bot')]);
  setUp(match);
  const bot = new Bot('bot', seeded(5));
  let reloads = 0;
  let was = 0;
  run(match, seconds, () => {
    match.playTime = 30;
    put(match, 'bot', 0, 0);
    put(match, 'b', 0, distance);
    bot.think(match);
    const { reloadAt } = who(match, 'bot');
    if (reloadAt > 0 && was === 0) reloads++;
    was = reloadAt;
  });
  return { match, reloads, me: who(match, 'bot'), damage: 1e9 - who(match, 'b').hp };
}

test('bots reload, and fight on to their last shot, then get their mallet out', () => {
  const { me, reloads, damage } = duel(20, 90);
  assert.deepEqual(me.ammo[slot('smg')], [0, 0]);
  assert.ok(reloads >= 2, `${reloads} reloads`);
  assert.equal(me.tally.shots, 90);
  assert.equal(me.weapon, MALLET);
  assert.ok(damage > 200, `${damage}`);
});

test('bots save ammo for when they can hit', () => {
  const shots = (d: number) => duel(d, 40).me.tally.shots;
  assert.equal(shots(65), 0, 'too far for an SMG');
  assert.ok(shots(25) > 30);
  // More of what they fire lands than with endless ammo, when there's no need to save any.
  const share = (mode: AmmoMode) => {
    const match = fight(['bot', 'b'], mode);
    who(match, 'b').hp = 1e9;
    giveGuns([who(match, 'bot')]);
    const bot = new Bot('bot', seeded(5), 'easy');
    run(match, 60, () => {
      match.playTime = 30;
      put(match, 'bot', 0, 0);
      put(match, 'b', 0, 30);
      bot.think(match);
    });
    return (1e9 - who(match, 'b').hp) / SPECS.smg.damage / who(match, 'bot').tally.shots;
  };
  assert.ok(share('limited') > share('endless') * 1.2, `${share('limited')} against ${share('endless')}`);
});

test('with one gun empty a bot swaps to a loaded one, and it reloads the rest once nobody is about', () => {
  const { me } = duel(18, 0.5, (match) => {
    giveGuns([who(match, 'bot')], 'shotgun');
    who(match, 'bot').ammo[slot('shotgun')] = [0, 12];
  });
  assert.equal(me.weapon, slot('smg'), 'the shotgun suits 18 better, but it is empty');
  const match = fight(['bot', 'b']);
  const bot = who(match, 'bot');
  giveGuns([bot], 'shotgun');
  giveGuns([bot]);
  bot.ammo[slot('shotgun')] = [0, 12];
  bot.ammo[slot('smg')] = [9, 60];
  put(match, 'b', 150, 150);
  const brain = new Bot('bot', seeded(5));
  run(match, 6, () => brain.think(match));
  assert.deepEqual(rounds(match, 'bot', 'smg'), [30, 39]);
  assert.deepEqual(rounds(match, 'bot', 'shotgun'), [6, 6]);
});

test('running low, a bot goes for an ammo box before other gear, and with plenty it does not need one', () => {
  const visit = (have: Rounds) => {
    const match = fight(['bot', 'b']);
    const bot = who(match, 'bot');
    giveGuns([bot]);
    bot.ammo[slot('smg')] = have;
    put(match, 'b', 180, 180);
    put(match, 'bot', 0, 0);
    lay(match, 'ammo', 0, 50);
    lay(match, 'shield', 0, -20);
    const brain = new Bot('bot', seeded(5));
    let first = '';
    run(match, 15, () => {
      brain.think(match);
      if (!first && match.view().gone.length > 0) first = match.arena!.pickups[match.view().gone[0]!]!.kind;
    });
    return { first, box: match.view().gone.includes(0) };
  };
  assert.ok(loadsLeft(0b11, [[0, 0], [10, 10]]) < LOW_LOADS);
  assert.equal(visit([10, 10]).first, 'ammo');
  assert.equal(visit([30, 60]).first, 'shield');
  assert.equal(visit([30, 300]).box, false);
});

test('with nothing left to shoot, a bot heads for the nearest ammo, even with someone in sight', () => {
  const match = fight(['bot', 'b']);
  const bot = who(match, 'bot');
  giveGuns([bot]);
  bot.ammo[slot('smg')] = [0, 0];
  put(match, 'bot', 0, 0);
  lay(match, 'ammo', 0, -50);
  const brain = new Bot('bot', seeded(5));
  run(match, 9, () => {
    put(match, 'b', 0, 40);
    brain.think(match);
  });
  assert.ok(bot.ammo[slot('smg')]![0] > 0, `at ${bot.z}`);
  assert.equal(bot.weapon, slot('smg'));
});

test('whole bot games with limited ammo play to the end on every map', () => {
  for (const kind of MAP_KINDS) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(22);
    const match = new Match(ids, random);
    match.useMap(kind, 9);
    const bots = ids.map((id) => new Bot(id, random));
    let reloads = 0;
    let boxes = 0;
    for (let i = 0; i < 20 * 420 && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      const view = match.view();
      reloads += view.players.filter((p) => p.reload > 0).length;
      boxes += view.gone.filter((n) => match.arena!.pickups[n]!.kind === 'ammo').length;
      for (const p of match.players) for (const [loaded, spare] of p.ammo) assert.ok(loaded >= 0 && spare >= 0);
    }
    assert.ok(match.finished, kind);
    assert.ok(reloads > 0, `${kind}: nobody reloaded`);
    assert.ok(boxes > 0, `${kind}: nobody took an ammo box`);
  }
});
