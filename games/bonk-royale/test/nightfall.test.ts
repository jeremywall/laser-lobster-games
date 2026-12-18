import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { BOT_SIGHT, Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { darkness, NIGHT_CHANCE, NIGHT_DUSK, NIGHT_SIGHT, NIGHT_WINDOW, nightMoment, sightAt } from '../src/nightfall.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** An empty forest match, playing, with no other surprises. */
function playing(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('forest', 7);
  match.zoneEnd = { x: 0, z: 0 };
  match.ufoAt = match.chickenAt = match.squatchAt = match.pigeonAt = match.pirateAt = Infinity;
  match.discoAt = match.discoEnds = match.nightAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.pickups = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}

test('only the Forest has nightfall, in about 1 game in 3, within the window', () => {
  for (const kind of MAP_KINDS) {
    if (kind === 'forest') continue;
    for (let seed = 1; seed < 200; seed++) assert.equal(nightMoment(kind, seeded(seed)), Infinity, kind);
  }
  const random = seeded(11);
  let comes = 0;
  const games = 3000;
  for (let i = 0; i < games; i++) {
    const at = nightMoment('forest', random);
    if (at === Infinity) continue;
    comes++;
    assert.ok(at >= NIGHT_WINDOW[0] && at <= NIGHT_WINDOW[1], `${at}`);
  }
  assert.ok(Math.abs(comes / games - NIGHT_CHANCE) < 0.04, `${comes / games}`);
  assert.ok(NIGHT_WINDOW[0] >= 30 && NIGHT_WINDOW[1] <= 200);
});

test('a real Forest match rolls it; other maps never do', () => {
  let forest = 0;
  for (let seed = 1; seed <= 90; seed++) {
    const match = new Match(['a', 'b'], seeded(seed));
    match.useMap('forest', seed);
    if (match.nightAt !== Infinity) forest++;
  }
  assert.ok(forest > 12 && forest < 50, `${forest}`);
  for (const kind of MAP_KINDS.filter((k) => k !== 'forest')) {
    for (let seed = 1; seed <= 6; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      assert.equal(match.nightAt, Infinity);
    }
  }
});

test('darkness comes on over the dusk and then stays', () => {
  assert.equal(darkness(-5), 0);
  assert.equal(darkness(0), 0);
  assert.ok(darkness(NIGHT_DUSK / 2) > 0.4 && darkness(NIGHT_DUSK / 2) < 0.6);
  assert.equal(darkness(NIGHT_DUSK), 1);
  assert.equal(darkness(1000), 1);
  assert.equal(NIGHT_DUSK, 10);
});

test('once night falls it lasts to the end of the game, and never counts toward winning', () => {
  const match = playing('a', 'b');
  match.nightAt = 5;
  assert.equal(match.view().night, null);
  assert.equal(match.darkness(), 0);
  run(match, 5.5);
  assert.ok(match.view().night !== null);
  assert.ok(match.darkness() > 0 && match.darkness() < 1);
  run(match, 12);
  assert.equal(match.darkness(), 1);
  // Knock one out: the game ends and it's still night, the winner is the other.
  match.players[1]!.hp = 0;
  match.players[1]!.shield = 0;
  match.players[1]!.armor = 0;
  match.players[1]!.x = 1000;
  run(match, 40);
  const night = match.view().night!;
  assert.ok(night > NIGHT_DUSK);
  assert.equal(match.view().night !== null, true);
  // It doesn't end the game by itself.
  const solo = playing('a', 'b', 'c');
  solo.nightAt = 1;
  run(solo, 30);
  assert.equal(solo.phase, 'play');
});

test('browsers get a cue the moment night begins', () => {
  const match = playing('a', 'b');
  match.nightAt = 2;
  run(match, 1.9);
  const before = match.view();
  run(match, 0.3);
  const after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('nightfall'));
  run(match, 1);
  assert.ok(!cuesFor(after, match.view(), 'a').includes('nightfall'));
});

test('the test option: Random / Never / Always, Forest only, soon', () => {
  assert.deepEqual(testPicks({ night: 'always' }), { night: true });
  assert.deepEqual(testPicks({ night: 'never' }), { night: false });
  assert.deepEqual(testPicks({ night: 'random' }), {});
  assert.deepEqual(testPicks({ night: 'maybe' }), {});
  const option = manifest.testOptions!.find((o) => o.key === 'night')!;
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  assert.deepEqual(option.needs, { key: 'map', values: ['forest'] });
  const always = new Match(['a', 'b'], seeded(2), { map: 'forest', night: true });
  assert.equal(always.nightAt, TEST_SOON);
  const never = new Match(['a', 'b'], seeded(2), { map: 'forest', night: false });
  assert.equal(never.nightAt, Infinity);
  // Other maps ignore it.
  const city = new Match(['a', 'b'], seeded(2), { map: 'city', night: true });
  assert.equal(city.nightAt, Infinity);
});

test('bots see less far at night, but not nothing', () => {
  assert.equal(sightAt(0), 1);
  assert.equal(sightAt(1), NIGHT_SIGHT);
  assert.ok(NIGHT_SIGHT > 0.5 && NIGHT_SIGHT < 1);
  const distance = BOT_SIGHT * 0.85;
  const sees = (night: boolean) => {
    const match = playing('a', 'b');
    if (night) match.nightAt = -100;
    Object.assign(match.players[0]!, { x: 0, z: 0, y: 0, vy: 0, gliding: false, past: [] });
    Object.assign(match.players[1]!, { x: distance, z: 0, y: 0, vy: 0, gliding: false, past: [] });
    const bot = new Bot('a', seeded(3));
    bot.think(match);
    return (bot as unknown as { target: unknown }).target !== null;
  };
  assert.equal(sees(false), true);
  assert.equal(sees(true), false);
  // And close up, it still sees them at night.
  const match = playing('a', 'b');
  match.nightAt = -100;
  Object.assign(match.players[0]!, { x: 0, z: 0, y: 0, vy: 0, gliding: false, past: [] });
  Object.assign(match.players[1]!, { x: 20, z: 0, y: 0, vy: 0, gliding: false, past: [] });
  const bot = new Bot('a', seeded(3));
  bot.think(match);
  assert.ok((bot as unknown as { target: unknown }).target !== null);
});
