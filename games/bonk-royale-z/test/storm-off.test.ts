import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shownTestOptions } from '@lobster/game-sdk';
import { buildArena, HALF, isInside, MAP_KINDS, SHORE } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor, dancing } from '../src/cues.ts';
import { DISCO_HEAL, DISCO_LASTS, stageEnds } from '../src/disco.ts';
import { manifest } from '../src/manifest.ts';
import { GAME_SECONDS, Match, TEST_SOON, testPicks, ZONE_STAGES, ZONE_START } from '../src/match.ts';
import type { TestPicks } from '../src/match.ts';
import { emerge, moveSquatch } from '../src/sasquatch.ts';
import { MAX_HP, MAX_SHIELD } from '../src/shared.ts';
import { HELP_SECONDS } from '../src/teams.ts';
import type { TeamMode } from '../src/teams.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** No surprises, so nothing but the storm could hurt anyone. */
const QUIET: TestPicks = {
  ufos: 0, sasquatch: false, pigeon: false, pirates: false, gnomes: false, tsunami: false, kraken: false, chickens: false, disco: false,
  gravity: false, zoo: false, night: false, mushrooms: false,
};

/** A fight with the storm off, where `bot...` are bots and everyone else is a real person. */
function endless(ids: string[], test: TestPicks = {}, teams: TeamMode = 'none', seed = 1) {
  const match = new Match(ids, seeded(seed), { map: 'city', stormOff: true, ...QUIET, ...test }, 'limited', teams, ids.filter((id) => id.startsWith('bot')));
  while (match.phase !== 'play') match.tick();
  return match;
}
/** Runs the fight with everyone held where they are. */
function hold(match: Match, seconds: number, spots = match.players.map((p) => [p.x, p.z] as const)) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.players.forEach((p, n) => { if (p.alive) Object.assign(p, { x: spots[n]![0], z: spots[n]![1], y: 0, vy: 0, gliding: false, shove: [0, 0] }); });
    match.tick();
  }
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
/** Knocks someone out (or down), by nobody. */
function fell(match: Match, id: string) {
  (match as unknown as { fell(p: unknown, by: string, weapon: number): void }).fell(who(match, id), 'kraken', -1);
}

test('the option is second, right after Map, and there whatever map is picked', () => {
  const options = manifest.testOptions!;
  assert.deepEqual([options[0]!.key, options[1]!.key], ['map', 'storm']);
  assert.equal(options[1]!.label, 'Storm');
  assert.deepEqual(options[1]!.choices.map((c) => c.label), ['Normal', 'Off, and no time limit']);
  for (const { value } of options[0]!.choices) {
    assert.ok(shownTestOptions(options, { map: value }).some((o) => o.key === 'storm'), value);
  }
  assert.deepEqual(testPicks({ storm: 'off' }), { stormOff: true });
  assert.deepEqual(testPicks({ storm: 'normal' }), {});
  assert.deepEqual(testPicks({ storm: 'sideways' }), {});
});

test('without the option, or on Normal, there is a storm and a time limit as ever', () => {
  // With test tools off the lobby server passes no test options on at all.
  for (const picks of [{}, { storm: 'normal' }] as Record<string, string>[]) {
    const match = new Match(['a', 'b'], seeded(3), { ...testPicks(picks), ...QUIET, map: 'city' });
    assert.equal(match.stormOff, false);
    while (match.phase !== 'play') match.tick();
    const view = match.view();
    assert.equal(view.stormOff, false);
    assert.equal(view.zone!.r, ZONE_START);
    for (const [, to, after] of ZONE_STAGES) {
      match.playTime = to;
      assert.equal(match.zone().r, after);
    }
    match.playTime = 0;
    // Held in the very middle, time still runs out.
    match.zoneEnd = { x: 0, z: 0 };
    for (let t = 0; t < GAME_SECONDS + 1 && match.phase === 'play'; t++) {
      for (const p of match.players) p.hp = MAX_HP;
      hold(match, 1, [[0, 0], [1, 0]]);
    }
    assert.equal(match.phase, 'done');
    assert.ok(Math.abs(match.playTime - GAME_SECONDS) < 0.2, `ended at ${match.playTime}`);
  }
});

test('with it off, nobody is hurt at the far corners or in the sea, and it is still going after 10 minutes', () => {
  for (const kind of MAP_KINDS) {
    const match = endless(['a', 'b', 'c', 'd'], { map: kind });
    const far = HALF - 1;
    // A normal game's over after 6.
    const long = kind === 'city' || kind === 'island' ? 600 : 420;
    hold(match, long, [[far, far], [-far, far], [far, -far], [-far, -far]]);
    assert.equal(match.phase, 'play', kind);
    assert.ok(match.playTime > long - 1);
    for (const p of match.players) {
      assert.ok(p.alive);
      assert.equal(p.hp, MAX_HP, `${p.id} on ${kind}`);
      assert.equal(p.tally.taken, 0);
    }
    assert.equal(match.view().zone, null);
    assert.equal(match.view().clock, 0);
  }
});

test('the last one in plays on, and it ends when they are out', () => {
  const match = endless(['a', 'bot1', 'b']);
  fell(match, 'bot1');
  fell(match, 'b');
  hold(match, 600);
  assert.equal(match.phase, 'play');
  assert.deepEqual(match.players.filter((p) => p.alive).map((p) => p.id), ['a']);
  fell(match, 'a');
  match.tick();
  assert.equal(match.phase, 'done');
  assert.equal(who(match, 'a').place, 1);
  assert.deepEqual(match.winnerIds(), ['a']);
});

test('it ends when the last real person is out, however many bots are left', () => {
  const match = endless(['a', 'bot1', 'bot2', 'b']);
  fell(match, 'a');
  hold(match, 5);
  assert.equal(match.phase, 'play');
  fell(match, 'b');
  match.tick();
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.players.filter((p) => p.alive).map((p) => p.id), ['bot1', 'bot2']);
  // And someone leaving the game is out too.
  const left = endless(['a', 'bot1', 'bot2', 'b']);
  fell(left, 'a');
  left.leave('b');
  left.tick();
  assert.equal(left.phase, 'done');
});

test('on your own it ends only when you are out', () => {
  const match = endless(['a']);
  hold(match, GAME_SECONDS + 60);
  assert.equal(match.phase, 'play');
  fell(match, 'a');
  match.tick();
  assert.equal(match.phase, 'done');
});

test('with teams, the last team plays on, and someone knocked down is still in until nobody can help them', () => {
  const match = endless(['a', 'b', 'bot1', 'bot2'], {}, 'bots');
  assert.equal(who(match, 'a').team, who(match, 'b').team);
  fell(match, 'bot1');
  fell(match, 'bot2');
  hold(match, 600);
  assert.equal(match.phase, 'play', 'only one team left');
  const apart = [[0, 0], [60, 0], [0, 60], [0, 90]] as const;
  fell(match, 'a');
  assert.ok(who(match, 'a').down);
  hold(match, 1, [...apart]);
  assert.equal(match.phase, 'play');
  // The last one standing goes, and the one who was down goes with them.
  fell(match, 'b');
  match.tick();
  assert.equal(match.phase, 'done');

  // With only a bot standing, a person who's down can still be helped up.
  const mixed = endless(['a', 'bot1', 'bot2', 'bot3'], {}, 'pairs');
  const mate = mixed.players.find((p) => p.id !== 'a' && p.team === who(mixed, 'a').team)!;
  const spots = mixed.players.map((p) => (p.id === 'a' ? [0, 0] : p === mate ? [1, 0] : [90, 90]) as [number, number]);
  hold(mixed, 0.1, spots);
  fell(mixed, 'a');
  hold(mixed, HELP_SECONDS / 2, spots);
  assert.equal(mixed.phase, 'play');
  assert.ok(who(mixed, 'a').down);
  hold(mixed, HELP_SECONDS, spots);
  assert.ok(who(mixed, 'a').alive, 'helped up');
  assert.equal(mixed.phase, 'play');
});

test('every event set to Always still turns up', () => {
  const events: [keyof TestPicks, MapKind, (m: Match) => boolean][] = [
    ['ufos', 'city', (m) => m.ufos.length === 3],
    ['sasquatch', 'forest', (m) => !!m.squatch],
    ['night', 'forest', (m) => m.darkness() > 0],
    ['mushrooms', 'forest', (m) => m.shrooms.length > 0],
    ['pirates', 'island', (m) => !!m.ship],
    ['pigeon', 'city', (m) => !!m.pigeon],
    ['gnomes', 'suburbs', (m) => m.gnomes.length > 0],
    ['tsunami', 'island', (m) => !!m.tsunami],
    ['kraken', 'island', (m) => !!m.kraken],
    ['zoo', 'suburbs', (m) => m.animals.length === 3],
    ['zoo', 'city', (m) => m.animals.length === 3],
    ['chickens', 'island', (m) => m.chickens.length > 0],
    ['disco', 'city', (m) => m.discoLeft() > 0],
    ['gravity', 'suburbs', (m) => m.gravity() < 1],
  ];
  const keys = new Set(events.map(([key]) => key as string));
  for (const key of Object.keys(QUIET)) assert.ok(keys.has(key), `${key} isn't tried`);
  for (const [key, map, here] of events) {
    const match = endless(['a', 'b'], { map, [key]: key === 'ufos' ? 3 : true });
    hold(match, TEST_SOON - 0.5);
    assert.ok(!here(match), `${key} is early`);
    hold(match, 2);
    assert.ok(here(match), `no ${key} in the ${map}`);
  }
});

test('events use the whole map to pick their place', () => {
  /** How far out each one turned up, in many games, with someone in a far corner. */
  const spots = { ufos: [] as number[], sasquatch: [] as number[], zoo: [] as number[], mushrooms: [] as number[], pigeon: [] as number[] };
  const out = (p: { x: number; z: number }) => Math.hypot(p.x, p.z);
  // Until every one has been far enough out, in up to 40 games.
  for (let seed = 0; seed < 40 && Object.values(spots).some((far) => Math.max(...far) <= 190); seed++) {
    const city = endless(['a'], { map: 'city', ufos: 1, zoo: true, pigeon: true }, 'none', seed);
    const forest = endless(['a'], { map: 'forest', sasquatch: true, mushrooms: true }, 'none', seed);
    for (const match of [city, forest]) hold(match, TEST_SOON + 0.1, [[HALF - 15, HALF - 15]]);
    spots.ufos.push(out(city.ufos[0]!.spot));
    spots.zoo.push(out(city.animals[0]!));
    spots.pigeon.push(out(city.pigeon!.perch));
    spots.sasquatch.push(out(forest.squatch!));
    spots.mushrooms.push(out(forest.shrooms[0]!));
  }
  // The first circle a normal game closes to is 158 across from its middle, and these would have kept near it.
  for (const [name, far] of Object.entries(spots)) assert.ok(Math.max(...far) > 190, `${name} only got ${Math.max(...far).toFixed(0)} out`);
});

test('a sasquatch with nobody to chase never walks into the edge of the map for good', () => {
  const arena = buildArena('forest', 7);
  const random = seeded(4);
  const whole = endless(['a'], { map: 'forest' }).zone();
  const s = emerge(arena, whole, [], 0, random);
  for (let now = 0; now < 600; now += 0.05) {
    moveSquatch(arena, s, [], whole, now, random);
    if (s.wander) assert.ok(isInside(arena, s.wander.x, s.wander.z, 4), `off to ${s.wander.x}, ${s.wander.z}`);
  }
});

test('a forced disco storm lasts as long as it normally does, and heals everyone wherever they are', () => {
  assert.equal(DISCO_LASTS, stageEnds(ZONE_STAGES, TEST_SOON) - TEST_SOON);
  const match = endless(['a', 'b', 'c'], { disco: true });
  const spots = [[0, 0], [HALF - 2, HALF - 2], [60, 0]] as const;
  hold(match, TEST_SOON - 1, [...spots]);
  for (const p of match.players) Object.assign(p, { hp: 50, shield: 0 });
  assert.equal(match.view().disco, null);
  hold(match, 0.5, [...spots]);
  assert.ok(match.players.every((p) => p.hp === 50));
  hold(match, 2.5, [...spots]);
  for (const p of match.players) {
    assert.ok(Math.abs(p.hp - (50 + DISCO_HEAL * 2)) < 0.5, `${p.id} has ${p.hp}`);
    assert.ok(dancing(match.view(), p), `${p.id} dances`);
  }
  hold(match, DISCO_LASTS - 3, [...spots]);
  assert.ok(match.view().disco! > 0);
  assert.ok(match.players.every((p) => p.hp === MAX_HP && p.shield === MAX_SHIELD));
  hold(match, 2, [...spots]);
  assert.equal(match.view().disco, null);
  assert.ok(!dancing(match.view(), match.players[0]!));
  // And it's over for good, without hurting anyone.
  hold(match, 300, [...spots]);
  assert.ok(match.players.every((p) => p.hp === MAX_HP));
});

test('a disco storm that comes by chance heals everyone too', () => {
  const match = endless(['a', 'b'], { disco: undefined });
  [match.discoAt, match.discoEnds] = [20, 40];
  hold(match, 21, [[0, 0], [60, 0]]);
  for (const p of match.players) p.hp = 50;
  hold(match, 2, [[0, 0], [60, 0]]);
  assert.ok(match.players.every((p) => p.hp > 59));
});

test('nobody hears the storm closing in, and the state says it is off', () => {
  const match = endless(['a', 'b']);
  let before = match.view('a');
  for (let i = 0; i < 20 * 120; i++) {
    hold(match, 0.05);
    const after = match.view('a');
    assert.ok(!cuesFor(before, after, 'a').includes('zone'));
    assert.equal(after.zone, null);
    assert.equal(after.stormOff, true);
    before = after;
  }
});

test('bots wander the whole map, out of the corners as well as into them', () => {
  for (const kind of ['city', 'island'] as const) {
    const match = endless(['a', 'bot1'], { map: kind }, 'none', 9);
    const bot = new Bot('bot1', seeded(5));
    const seen = new Set<string>();
    const me = who(match, 'bot1');
    while (match.playTime < 1200) {
      bot.think(match);
      match.tick();
      // The person's out of the way, where it can't see them.
      Object.assign(who(match, 'a'), { x: 5000, z: 5000, y: 0, vy: 0, gliding: true, hp: MAX_HP });
      // Six squares by six.
      if (!me.gliding) seen.add(`${Math.floor((me.x + HALF) / (HALF / 3))},${Math.floor((me.z + HALF) / (HALF / 3))}`);
    }
    assert.equal(match.phase, 'play');
    assert.equal(me.hp, MAX_HP);
    assert.ok(seen.size >= 22, `on the ${kind} it only saw ${seen.size} of 36 squares`);
    const edge = [...seen].filter((s) => /^[05],|,[05]$/.test(s)).length;
    assert.ok(edge >= 8, `on the ${kind} it only saw ${edge} squares along the edge`);
  }
  assert.ok(SHORE < HALF);
});

test('whole games with bots: they keep at it long after a normal game would be over, until the last person is out', () => {
  for (const kind of ['forest', 'island'] as const) {
    const ids = ['a', 'bot1', 'bot2', 'bot3'];
    // Everyone's played by a bot, but a is a real person, and never runs out of health before the end.
    const match = new Match(ids, seeded(6), { map: kind, stormOff: true }, 'limited', 'none', ids.slice(1));
    const bots = ids.map((id) => new Bot(id, seeded(id.length + id.charCodeAt(id.length - 1))));
    const step = () => {
      for (const bot of bots) bot.think(match);
      match.tick();
    };
    while (match.playTime < 600) {
      step();
      who(match, 'a').hp = MAX_HP;
      assert.ok(match.phase !== 'done', `over at ${match.playTime} on the ${kind}`);
    }
    assert.ok(who(match, 'a').alive);
    assert.ok(match.players.every((p) => p.by !== 'zone'));
    fell(match, 'a');
    match.tick();
    assert.equal(match.phase, 'done');
  }
});
