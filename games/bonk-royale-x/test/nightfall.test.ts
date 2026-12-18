import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { Bot, sightOf } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { darkAt, DUSK, NIGHT_CHANCE, NIGHT_SIGHT, NIGHT_WINDOW, nightMoment, sightIn, sunsetAt } from '../src/nightfall.ts';
import { TICK_MS } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A tick, with the server's clock going along like the real one. */
function tick(match: Match) {
  match.madeAt += TICK_MS;
  match.tick();
}
function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) tick(match);
}

/** A Forest fight on bare flat ground with no surprises unless a test asks. */
function clearing(...ids: string[]) {
  const match = new Match(ids, seeded(3));
  match.useMap('forest', 11);
  for (const key of ['ufoAt', 'squatchAt', 'lowGravityAt', 'chickenAt', 'discoAt', 'nightAt'] as const) match[key] = Infinity;
  match.nightLook = 'opus';
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], pickups: [], pads: [] });
  match.pickupBackAt = [];
  while (match.phase !== 'play') tick(match);
  return match;
}

test('dusk eases from day to night over DUSK seconds, then stays night', () => {
  assert.equal(darkAt(-5), 0);
  assert.equal(darkAt(0), 0);
  assert.equal(darkAt(NaN), 0);
  assert.equal(darkAt(-Infinity), 0);
  let last = 0;
  for (let t = 0.5; t < DUSK; t += 0.5) {
    const dark = darkAt(t);
    assert.ok(dark > last && dark < 1, `${t}: ${dark}`);
    last = dark;
  }
  for (const t of [DUSK, DUSK + 1, 100, 1000]) assert.equal(darkAt(t), 1);
});

test('the sky goes orange early in dusk and the orange is gone by night', () => {
  assert.equal(sunsetAt(0), 0);
  assert.equal(sunsetAt(-1), 0);
  assert.ok(Math.abs(sunsetAt(DUSK / 3) - 1) < 1e-9);
  assert.ok(sunsetAt(DUSK / 6) > 0.5);
  // Orange comes before it's properly dark.
  assert.ok(darkAt(DUSK / 3) < 0.5);
  assert.ok(sunsetAt(DUSK * 0.9) < 0.3);
  assert.equal(sunsetAt(DUSK), 0);
  assert.equal(sunsetAt(500), 0);
});

test('nightfall only comes to the Forest, in about 1 game in 3, inside its window', () => {
  const random = seeded(17);
  for (const kind of MAP_KINDS.filter((k) => k !== 'forest')) {
    for (let i = 0; i < 300; i++) assert.equal(nightMoment(kind, random), Infinity, kind);
  }
  let came = 0;
  const games = 3000;
  for (let i = 0; i < games; i++) {
    const at = nightMoment('forest', random);
    if (at === Infinity) continue;
    came++;
    assert.ok(at >= NIGHT_WINDOW[0] && at <= NIGHT_WINDOW[1], `${at}`);
  }
  assert.equal(NIGHT_CHANCE, 1 / 3);
  assert.ok(came > games * 0.28 && came < games * 0.39, `${came} of ${games}`);
  // And Match rolls it, for the Forest only.
  let forest = 0;
  for (let seed = 0; seed < 30; seed++) {
    for (const kind of seed < 5 ? MAP_KINDS : ['forest' as const]) {
      const match = new Match(['a'], seeded(seed * 7919 + 1));
      match.useMap(kind, seed);
      if (kind !== 'forest') assert.equal(match.nightAt, Infinity, kind);
      else if (match.nightAt !== Infinity) forest++;
    }
  }
  assert.ok(forest > 3 && forest < 20, `${forest} of 30`);
});

test('once night falls it lasts to the end of the game, through the end screen', () => {
  const match = clearing('a', 'b');
  match.nightAt = match.playTime + 2;
  assert.equal(match.darkness(), 0);
  assert.equal(match.view().night, null);
  run(match, 2.5);
  const began = match.view().night;
  assert.ok(began !== null);
  assert.ok(match.darkness() > 0 && match.darkness() < 0.1);
  // The state says when dusk began, the same every tick, so browsers can work out the rest.
  run(match, DUSK);
  assert.equal(match.darkness(), 1);
  assert.equal(match.view().night, began);
  run(match, 60);
  assert.equal(match.darkness(), 1);
  // It never ends the game by itself, nor does it hurt anyone.
  assert.equal(match.phase, 'play');
  for (const p of match.players) assert.equal(p.hp, 100);
  // Knock one out: the game ends, and it's still night on the end screen.
  match.players[1]!.alive = false;
  tick(match);
  assert.equal(match.phase, 'done');
  assert.equal(match.darkness(), 1);
  assert.equal(match.view().night, began);
});

test('it can be forced soon in the Forest, or kept away, from the beta test options', () => {
  const option = manifest.testOptions!.find((o) => o.key === 'night');
  assert.ok(option);
  assert.equal(option.label, 'Nightfall');
  assert.equal(option.choices.map((c) => c.value).join(), 'random,never,always,sonnet');
  assert.deepEqual(option.needs, { key: 'map', values: ['forest'] });
  assert.deepEqual(testPicks({ night: 'always' }), { night: true, nightLook: 'opus' });
  assert.deepEqual(testPicks({ night: 'never' }), { night: false });
  assert.deepEqual(testPicks({ night: 'sometimes' }), {});
  assert.equal(new Match(['a'], seeded(1), { map: 'forest', night: true }).nightAt, TEST_SOON);
  for (const map of ['city', 'island', 'suburbs'] as const) {
    assert.equal(new Match(['a'], seeded(1), { map, night: true }).nightAt, Infinity, map);
  }
  for (let seed = 0; seed < 20; seed++) assert.equal(new Match(['a'], seeded(seed), { map: 'forest', night: false }).nightAt, Infinity);
  const match = new Match(['a'], seeded(5), { map: 'forest', night: true });
  while (match.phase !== 'play') tick(match);
  run(match, TEST_SOON - 0.1);
  assert.equal(match.view().night, null);
  run(match, 0.2);
  assert.ok(match.view().night !== null);
  run(match, DUSK);
  assert.equal(match.darkness(), 1);
});

test('cues: an owl and crickets for everyone as dusk begins, and only then', () => {
  const match = clearing('a', 'b');
  match.nightAt = match.playTime + 1;
  let heard = 0;
  let before = match.view();
  for (let i = 0; i < 20 * 20; i++) {
    tick(match);
    const after = match.view();
    // Even a knocked-out player watching hears it.
    if (cuesFor(before, after, 'nobody').includes('nightfall')) heard++;
    before = after;
  }
  assert.equal(heard, 1);
});

test('it can come with the sasquatch and the other surprises', () => {
  const match = new Match(['a', 'b'], seeded(8), { map: 'forest', night: true, sasquatch: true, ufos: 1, chickens: true, disco: true, gravity: true });
  while (match.phase !== 'play') tick(match);
  run(match, TEST_SOON + DUSK + 1);
  assert.equal(match.darkness(), 1);
  assert.ok(match.squatch);
  assert.ok(match.ufos.length > 0 || match.aliens.length > 0);
});

test('bots see a bit less far at night, but they are not blind', () => {
  assert.equal(sightIn(0, 75), 75);
  assert.equal(sightIn(1, 75), 75 * NIGHT_SIGHT);
  assert.ok(sightIn(0.5, 75) < 75 && sightIn(0.5, 75) > 75 * NIGHT_SIGHT);
  const targetOf = (bot: Bot) => (bot as unknown as { target: { id?: string } | null }).target?.id ?? null;
  const spot = (dark: boolean, apart: number) => {
    const match = clearing('a', 'b');
    if (dark) match.nightAt = match.playTime - DUSK - 1;
    Object.assign(match.players[0]!, { x: 0, z: 0, y: 0, gliding: false });
    Object.assign(match.players[1]!, { x: 0, z: apart, y: 0, gliding: false });
    const bot = new Bot('a', seeded(2));
    bot.think(match);
    return { match, seen: targetOf(bot) };
  };
  const day = spot(false, 60);
  assert.equal(sightOf(day.match), 75);
  assert.equal(day.seen, 'b');
  const night = spot(true, 60);
  assert.equal(sightOf(night.match), 75 * NIGHT_SIGHT);
  assert.equal(night.seen, null);
  // Up close, it still sees you in the dark.
  assert.equal(spot(true, 40).seen, 'b');
});

test('a whole Forest game with bots and nightfall plays to the end', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const random = seeded(9);
  const match = new Match(ids, random, { map: 'forest', night: true });
  const bots = ids.map((id) => new Bot(id, random));
  for (let i = 0; i < 20 * 400 && !match.finished; i++) {
    for (const bot of bots) bot.think(match);
    tick(match);
  }
  assert.ok(match.finished);
  assert.ok(match.winnerIds().length >= 1);
});
