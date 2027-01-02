import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS, seeded } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { CHICKEN_WINDOW } from '../src/chickens.ts';
import { stageEnds } from '../src/disco.ts';
import { GNOME_WINDOW } from '../src/gnomes.ts';
import { LOW_GRAVITY_WINDOW } from '../src/gravity.ts';
import { UFO_WINDOW } from '../src/invasion.ts';
import { KRAKEN_WINDOW } from '../src/kraken.ts';
import { Match, TEST_SOON, ZONE_STAGES } from '../src/match.ts';
import type { TestPicks } from '../src/match.ts';
import { MUSHROOM_WINDOW } from '../src/mushrooms.ts';
import { NIGHT_WINDOW } from '../src/nightfall.ts';
import { PIGEON_WINDOW } from '../src/pigeon.ts';
import { PIRATE_WINDOW } from '../src/pirates.ts';
import { SQUATCH_WINDOW } from '../src/sasquatch.ts';
import { TSUNAMI_WINDOW } from '../src/tsunami.ts';
import { ZOO_MAPS, ZOO_WINDOW } from '../src/zoo.ts';
import { once } from './maps.ts';

/**
 * Which games each surprise comes to, and when: all of them on the same real games, as setting one up builds its
 * whole map. Each surprise's own file checks the chance itself, and what it does once it's there.
 */
const SURPRISES = {
  ufos: { at: 'ufoAt', window: UFO_WINDOW, maps: MAP_KINDS },
  sasquatch: { at: 'squatchAt', window: SQUATCH_WINDOW, maps: ['forest'] },
  pigeon: { at: 'pigeonAt', window: PIGEON_WINDOW, maps: ['city'] },
  pirates: { at: 'pirateAt', window: PIRATE_WINDOW, maps: ['island'] },
  gnomes: { at: 'gnomeAt', window: GNOME_WINDOW, maps: ['suburbs'] },
  tsunami: { at: 'tsunamiAt', window: TSUNAMI_WINDOW, maps: ['island'] },
  kraken: { at: 'krakenAt', window: KRAKEN_WINDOW, maps: ['island'] },
  chickens: { at: 'chickenAt', window: CHICKEN_WINDOW, maps: MAP_KINDS },
  zoo: { at: 'zooAt', window: ZOO_WINDOW, maps: ZOO_MAPS as readonly MapKind[] },
  night: { at: 'nightAt', window: NIGHT_WINDOW, maps: ['forest'] },
  mushrooms: { at: 'mushroomAt', window: MUSHROOM_WINDOW, maps: ['forest'] },
  disco: { at: 'discoAt', window: [105, 180], maps: MAP_KINDS },
  gravity: { at: 'lowGravityAt', window: LOW_GRAVITY_WINDOW, maps: MAP_KINDS },
} as const satisfies Partial<Record<keyof TestPicks, { at: keyof Match; window: readonly [number, number]; maps: readonly MapKind[] }>>;
type Surprise = keyof typeof SURPRISES;
const ALL = Object.keys(SURPRISES) as Surprise[];

const GAMES = 10;
const play = (map: MapKind, game: number, picks: TestPicks = {}) => new Match(['a', 'b'], seeded(game * 7919 + 1), { map, ...picks });
/** When each surprise comes in this many games on every map: Infinity if it doesn't. */
const games = once(() => MAP_KINDS.flatMap((map) => Array.from({ length: GAMES }, (_, game) => {
  const match = play(map, game);
  return { map, game, discoEnds: match.discoEnds, times: Object.fromEntries(ALL.map((name) => [name, match[SURPRISES[name].at]])) as Record<Surprise, number> };
})));

test('every surprise comes in some games on its own maps, inside its window, and never on another map', () => {
  for (const name of ALL) {
    const { window: [from, to], maps } = SURPRISES[name];
    for (const map of MAP_KINDS) {
      const came = games().filter((g) => g.map === map && g.times[name] !== Infinity);
      if (!(maps as readonly MapKind[]).includes(map)) {
        assert.equal(came.length, 0, `${name} came to the ${map}`);
        continue;
      }
      assert.ok(came.length > 0, `no ${name} on the ${map}`);
      for (const { times } of came) assert.ok(times[name] >= from && times[name] <= to, `${name} on the ${map} at ${times[name]}`);
      // The ones with a chance of about 1 in 3.
      if (['night', 'mushrooms', 'gravity'].includes(name)) assert.ok(came.length > GAMES / 10 && came.length < (GAMES * 2) / 3, `${name} on the ${map}: ${came.length} of ${GAMES}`);
    }
  }
  // The disco storm is for one whole zone stage.
  for (const { times: { disco }, discoEnds } of games()) {
    if (disco === Infinity) continue;
    assert.ok(disco === 105 || disco === 180, `${disco}`);
    assert.equal(discoEnds, stageEnds(ZONE_STAGES, disco));
  }
});

test('the beta test options keep each one away from a game it would have come to, and force it only on its own maps', () => {
  for (const name of ALL) {
    for (const map of SURPRISES[name].maps) {
      const { game } = games().find((g) => g.map === map && g.times[name] !== Infinity)!;
      const never = name === 'ufos' ? 0 : false;
      assert.equal(play(map, game, { [name]: never })[SURPRISES[name].at], Infinity, `${name} on the ${map}`);
    }
  }
  // All of them forced at once, on every map.
  const always = Object.fromEntries(ALL.map((name) => [name, name === 'ufos' ? 1 : true])) as TestPicks;
  for (const map of MAP_KINDS) {
    const match = play(map, 1, always);
    for (const name of ALL) assert.equal(match[SURPRISES[name].at], (SURPRISES[name].maps as readonly MapKind[]).includes(map) ? TEST_SOON : Infinity, `${name} on the ${map}`);
  }
});
