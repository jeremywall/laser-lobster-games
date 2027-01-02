import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena, isFree, MAP_KINDS } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import {
  GNOME_AWAY, GNOME_COUNT, GNOME_DAMAGE, GNOME_HEIGHT, GNOME_HP, GNOME_LASTS, GNOME_SPEED, GNOME_WAKE, GNOME_WINDOW, gnomeMoment,
} from '../src/gnomes.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { EYE, WALK_SPEED } from '../src/physics.ts';
import { MAX_HP, WEAPONS } from '../src/shared.ts';
import { fillGuns, giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A Suburbs match on an empty lawn with gnomes standing in a ring, and no surprises unless a test asks. */
function suburbs(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('suburbs', 7);
  match.ufoAt = match.chickenAt = Infinity;
  match.gnomeAt = Infinity;
  match.discoAt = match.discoEnds = Infinity;
  match.lowGravityAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.arena!.pads = [];
  match.arena!.gnomes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { x: Math.sin(a) * 40, z: Math.cos(a) * 40, yaw: 0 };
  });
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
function put(match: Match, i: number, x: number, z: number, y = 0) {
  Object.assign(match.players[i]!, { x, z, y, vy: 0, gliding: false, past: [], shove: [0, 0] });
}
/** Wakes the gnomes now, and lets them finish hopping off their spots. Everyone stays put meanwhile. */
function wake(match: Match) {
  match.gnomeAt = match.playTime;
  const spots = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  for (let i = 0; i < Math.round((GNOME_WAKE + 0.1) * 20); i++) {
    match.tick();
    match.players.forEach((p, n) => Object.assign(p, spots[n], { vy: 0 }));
  }
  assert.ok(match.gnomes.length > 0, 'no gnomes woke');
  return match.gnomes;
}
/** Leaves just one gnome, at (x, z), awake and waddling. */
function only(match: Match, x: number, z: number) {
  const g = match.gnomes[0]!;
  match.gnomes = [g];
  Object.assign(g, { x, z, y: 0, vy: 0, past: [], mode: 1, nextThought: 0 });
  return g;
}
function aimAt(match: Match, id: string, at: { x: number; y: number; z: number }): [number, number] {
  const p = match.players.find((q) => q.id === id)!;
  const [dx, dy, dz] = [at.x - p.x, at.y + GNOME_HEIGHT / 2 - (p.y + EYE), at.z - p.z];
  return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))];
}

test('only Suburbs games have a gnome uprising, about one in three, never in the first 30 seconds', () => {
  const random = seeded(11);
  for (const kind of MAP_KINDS.filter((k) => k !== 'suburbs')) {
    for (let i = 0; i < 200; i++) assert.equal(gnomeMoment(kind, random), Infinity, kind);
  }
  let some = 0;
  for (let i = 0; i < 1000; i++) {
    const at = gnomeMoment('suburbs', random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= GNOME_WINDOW[0] && at <= GNOME_WINDOW[1], `at ${at}`);
  }
  assert.ok(some > 270 && some < 400, `${some} in 1000`);
  for (const kind of MAP_KINDS.filter((k) => k !== 'suburbs')) {
    for (let seed = 0; seed < 10; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      assert.equal(match.gnomeAt, Infinity, kind);
    }
  }
});

test('the Suburbs lawns have garden gnomes, the same in every browser, out of everything\'s way; other maps have none', () => {
  for (const seed of [1, 2, 3]) {
    const a = buildArena('suburbs', seed);
    assert.ok(a.gnomes.length >= 30, `${a.gnomes.length} gnomes`);
    assert.deepEqual(buildArena('suburbs', seed).gnomes, a.gnomes);
    for (const g of a.gnomes) assert.ok(isFree(a, g.x, g.z, 0.4), `gnome at ${g.x}, ${g.z} is inside something`);
  }
  for (const kind of MAP_KINDS.filter((k) => k !== 'suburbs')) assert.deepEqual(buildArena(kind, 1).gnomes, []);
});

test('the beta test option can force the uprising soon in the Suburbs, or keep it away', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'gnomes')!;
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  assert.deepEqual(testPicks({ gnomes: 'always' }), { gnomes: true });
  assert.deepEqual(testPicks({ gnomes: 'never' }), { gnomes: false });
  const match = new Match(['a'], seeded(5), { map: 'suburbs', gnomes: true });
  assert.equal(match.gnomeAt, TEST_SOON);
  while (match.phase !== 'play') match.tick();
  run(match, TEST_SOON - 0.5);
  assert.equal(match.gnomeSpots.length, 0);
  run(match, 1);
  assert.ok(match.gnomes.length >= GNOME_COUNT[0] && match.gnomes.length <= GNOME_COUNT[1], `${match.gnomes.length} gnomes`);
  assert.deepEqual(match.view().gnomeSpots, match.gnomes.map((g) => g.id));
  assert.equal(new Match(['a'], seeded(6), { map: 'city', gnomes: true }).gnomeAt, Infinity);
  for (let seed = 0; seed < 10; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'suburbs', gnomes: false }).gnomeAt, Infinity);
  }
});

test('they wake on lawns away from everyone, hop off, then waddle after the nearest person, slower than walking', () => {
  const match = suburbs('a', 'b');
  put(match, 0, 0, 45);
  put(match, 1, 0, -45);
  match.gnomeAt = match.playTime;
  match.tick();
  const woke = match.gnomes;
  assert.ok(woke.length >= GNOME_COUNT[0] && woke.length <= GNOME_COUNT[1]);
  for (const g of woke) {
    assert.equal(g.mode, 0);
    for (const p of match.players) assert.ok(Math.hypot(g.x - p.x, g.z - p.z) >= GNOME_AWAY);
    assert.ok(match.arena!.gnomes.some((o) => o.x === g.x && o.z === g.z), 'woke where an ornament stood');
  }
  // Both people get some.
  assert.ok(woke.some((g) => g.z > 0) && woke.some((g) => g.z < 0));
  run(match, GNOME_WAKE + 0.1);
  assert.ok(match.gnomes.every((g) => g.mode === 1));

  const g = only(match, 20, 45);
  put(match, 0, 0, 45);
  put(match, 1, 150, -150);
  const start = g.x;
  for (let i = 0; i < 40; i++) {
    match.input('a', [0, 0], [0, 0], false, 0, 0);
    match.tick();
  }
  const moved = start - g.x;
  assert.ok(moved > GNOME_SPEED * WALK_SPEED * 2 * 0.8, `moved ${moved}`);
  assert.ok(moved < WALK_SPEED * 2 * 0.7, `slower than walking: ${moved}`);
});

test('one that reaches you pops in confetti, does a little damage and knocks you back', () => {
  const match = suburbs('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  wake(match);
  only(match, 3, 0);
  let popped = false;
  for (let i = 0; i < 40 && !popped; i++) {
    match.tick();
    popped = match.view().confetti.length > 0;
  }
  const view = match.view();
  assert.ok(popped, 'it never reached them');
  assert.deepEqual(view.confetti.map(([by]) => by), ['gnome']);
  assert.ok(view.hits.some(([by, on, damage]) => by === 'gnome' && on === 'a' && damage === GNOME_DAMAGE));
  const a = match.players[0]!;
  assert.equal(a.hp, MAX_HP - GNOME_DAMAGE);
  assert.ok(a.shove[0] < 0, 'knocked away from it');
  assert.equal(match.gnomes.length, 0);
  assert.equal(match.phase, 'play');
});

test('shots pop them in confetti, sometimes leaving a pickup; rockets and flames do too', () => {
  const match = suburbs('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, -150, -150);
  wake(match);
  const g = only(match, 0, 15);
  const pistol = { x: g.x, y: g.y, z: g.z };
  match.players[0]!.owned = 0b111111;
  fillGuns([match.players[0]!]);
  match.pickWeapon('a', WEAPONS.indexOf('smg'));
  let view = match.view();
  for (let i = 0; i < 20 && match.gnomes.length > 0; i++) {
    g.x = pistol.x;
    g.z = pistol.z;
    g.past = [];
    match.input('a', [0, 0], aimAt(match, 'a', g), true, 0, 0);
    match.tick();
    view = match.view();
  }
  assert.equal(match.gnomes.length, 0, 'it never popped');
  assert.deepEqual(view.confetti.map(([by]) => by), ['a']);
  assert.ok(view.hits.some(([by, on]) => by === 'a' && on === `gnome:${g.id}`));
  assert.equal(match.players[0]!.kills, 0, 'a gnome is not a knockout');
  assert.ok(g.hp <= 0 && GNOME_HP > 0);

  // Over lots of them, some leave a pickup and some don't.
  let drops = 0;
  for (let n = 0; n < 40; n++) {
    match.input('a', [0, 0], [0, 0], false, 0, 0);
    match.tick();
    match.gnomes = [{ ...g, id: 100 + n, hp: 1, mode: 1, x: 0, z: 15, y: 0, past: [] }];
    const before = match.drops.length;
    match.input('a', [0, 0], aimAt(match, 'a', match.gnomes[0]!), true, 0, 0);
    match.tick();
    assert.equal(match.gnomes.length, 0);
    if (match.drops.length > before) drops++;
  }
  assert.ok(drops > 5 && drops < 35, `${drops} drops in 40`);

  for (const weapon of ['rpg', 'flame'] as const) {
    match.input('a', [0, 0], [0, 0], false, 0, 0);
    run(match, 2);
    match.gnomes = [{ ...g, id: 200, hp: GNOME_HP, mode: 1, x: 0, z: 8, y: 0, past: [], nextThought: Infinity, heading: null }];
    match.pickWeapon('a', WEAPONS.indexOf(weapon));
    for (let i = 0; i < 40 && match.gnomes.length > 0; i++) {
      match.input('a', [0, 0], aimAt(match, 'a', match.gnomes[0]!), true, 0, 0);
      match.tick();
    }
    assert.equal(match.gnomes.length, 0, `${weapon} didn't pop it`);
  }
});

test('after a while the rest freeze back into ornaments: still, harmless, and shots pass by; the game goes on', () => {
  const match = suburbs('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  wake(match);
  // Out of its sight, so it waits rather than reaching anyone.
  const g = only(match, 100, 0);
  run(match, 1);
  assert.equal(g.mode, 1);
  run(match, GNOME_LASTS - GNOME_WAKE);
  assert.equal(g.mode, 2);
  assert.deepEqual(match.view().gnomes.map((v) => v[5]), [2]);
  const [x, z] = [g.x, g.z];
  put(match, 0, g.x + 0.5, g.z);
  run(match, 3);
  assert.deepEqual([g.x, g.z], [x, z], 'it stays put');
  assert.equal(match.players[0]!.hp, MAX_HP, 'and pops on nobody');
  put(match, 0, g.x, g.z - 10);
  match.input('a', [0, 0], aimAt(match, 'a', g), true, 0, 0);
  match.tick();
  assert.equal(match.gnomes.length, 1);
  assert.equal(match.view().hits.length, 0);
  assert.equal(match.phase, 'play');
});

test('a knockout by a gnome shows in the feed, and never counts toward winning', () => {
  const match = suburbs('a', 'b', 'c');
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  put(match, 2, -150, -150);
  wake(match);
  only(match, 3, 0);
  Object.assign(match.players[0]!, { hp: 5, shield: 0, armor: 0 });
  let outs = match.view().outs;
  for (let i = 0; i < 40 && outs.length === 0; i++) {
    match.tick();
    outs = match.view().outs;
  }
  assert.deepEqual(outs, [['gnome', 'a', -1]]);
  assert.equal(match.players[0]!.by, 'gnome');
  assert.ok(match.players.every((p) => p.kills === 0));
});

test('bots shoot gnomes coming for them, and a whole Suburbs game with an uprising plays to the end', () => {
  const match = suburbs('bot', 'b');
  const bot = new Bot('bot', seeded(3));
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  match.players[0]!.owned = 0b111;
  fillGuns([match.players[0]!]);
  match.players[0]!.weapon = WEAPONS.indexOf('shotgun');
  // Bots hold their fire for the first stretch of the fight.
  while (match.playTime < 26) {
    bot.think(match);
    match.tick();
  }
  match.gnomeAt = match.playTime;
  let popped = 0;
  for (let i = 0; i < 20 * 20; i++) {
    bot.think(match);
    match.tick();
    popped += match.view().confetti.filter(([by]) => by === 'bot').length;
  }
  assert.ok(popped > 0, 'the bot popped none');

  const game = new Match(['x', 'y', 'z'], seeded(9), { map: 'suburbs', gnomes: true });
  const bots = game.players.map((p, i) => new Bot(p.id, seeded(20 + i)));
  let woke = false;
  for (let i = 0; i < 20 * 400 && !game.finished; i++) {
    for (const b of bots) b.think(game);
    game.tick();
    woke ||= game.gnomeSpots.length > 0;
  }
  assert.ok(woke);
  assert.ok(game.phase === 'done' || game.finished);
});

test('cues: a giggle for everyone when they wake, a boop when one pops near you, and a clunk when they freeze', () => {
  const match = suburbs('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, -150, -150);
  let before = match.view();
  match.gnomeAt = match.playTime;
  match.tick();
  assert.ok(cuesFor(before, match.view(), 'b').includes('gnomes'));
  run(match, GNOME_WAKE + 0.1);
  only(match, 3, 0);
  let heard = { a: false, b: false };
  for (let i = 0; i < 40; i++) {
    before = match.view();
    match.tick();
    const after = match.view();
    if (cuesFor(before, after, 'a').includes('boop')) heard.a = true;
    if (cuesFor(before, after, 'b').includes('boop')) heard.b = true;
  }
  assert.deepEqual(heard, { a: true, b: false });

  const again = suburbs('a');
  put(again, 0, 0, 0);
  wake(again);
  only(again, 100, 0);
  run(again, GNOME_LASTS - GNOME_WAKE - 0.5);
  before = again.view();
  let froze = false;
  for (let i = 0; i < 40 && !froze; i++) {
    again.tick();
    froze = cuesFor(before, again.view(), 'a').includes('freeze');
    before = again.view();
  }
  assert.ok(froze);
});
