import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { Ground } from '../src/paths.ts';
import { groundAt, newTown, onTable, startsFor } from '../src/town.ts';
import { ROUNDS, SHADOW_SECONDS } from '../src/tuning.ts';
import { build, dadComes, place, seeded, started, until } from './help.ts';

function play(count: number, seed: number) {
  const random = seeded(seed);
  const ids = Array.from({ length: count }, (_, i) => `bot${i}`);
  const match = new Match(ids, random);
  const bots = ids.map((id) => new Bot(id, random));
  until(match, () => {
    for (const bot of bots) bot.think(match);
    for (const p of match.onTop()) {
      assert.ok([p.x, p.y, p.z].every(Number.isFinite));
      if (onTable(p.x, p.z) && p.y >= 0) assert.ok(p.y >= groundAt(match.town, p.x, p.z) - 1e-6, 'inside a building');
    }
    return match.finished;
  });
  return match;
}

test('bots finish a game: they smash, use their powers, knock each other over, and are sometimes caught', () => {
  const match = play(6, 21);
  assert.equal(match.round, ROUNDS);
  assert.ok(match.winners.length > 0);
  for (const p of match.players) assert.ok(p.score >= 8 && p.smashes > 60 && p.powers > 8, `${p.id}: ${p.score} points, ${p.smashes} smashes, ${p.powers} powers`);
  const total = (key: 'knocks' | 'caught') => match.players.reduce((sum, p) => sum + p[key], 0);
  assert.ok(total('knocks') > 20);
  assert.ok(total('caught') > 0 && total('caught') < 20, `${total('caught')} caught`);
  assert.equal(new Set(match.players.map((p) => p.kind)).size, 6, 'they picked the same ones');
});

test('mostly they freeze in time for Dad, but not always', () => {
  let caught = 0;
  const visits = 150;
  for (let i = 0; i < visits; i++) {
    const match = started(['a', 'b'], i);
    const bot = new Bot('a', seeded(i + 1));
    place(match.find('b')!, 0, 7);
    dadComes(match);
    until(match, () => {
      bot.think(match);
      return match.dad() === null && match.now - match.startedAt > match.visits[0]!.starts;
    });
    caught += match.find('a')!.caught;
  }
  assert.ok(caught > visits * 0.03 && caught < visits * 0.3, `${caught} of ${visits}`);
});

test('a bot takes the last blow on something nearly down over something new', () => {
  const match = started(['a', 'b']);
  const [fresh, nearly] = build(match, [{ kind: 'barn', x: -4, floors: 2 }, { kind: 'barn', x: 4, floors: 1 }]);
  match.hurt(nearly!, 6, 'b', 0);
  place(match.find('a')!, 0, 0);
  place(match.find('b')!, 7, 7);
  const bot = new Bot('a', seeded(4));
  until(match, () => {
    bot.think(match);
    return nearly!.floors.length === 0;
  });
  assert.equal(fresh!.helpers.size, 0);
  assert.ok(match.find('a')!.score >= 3);
});

test('there’s a way to every building in every town', () => {
  for (const round of [1, 2, 3]) {
    const town = newTown(round);
    const way = new Ground(town).from(startsFor(round, 1)[0]!);
    for (const b of town) assert.ok(way.to(b.lot, 0.95), `round ${round}: no way to the ${b.lot.kind} at ${b.lot.x}, ${b.lot.z}`);
  }
});

test('a bot mostly steps out from under the cat’s paw, but not always', () => {
  let batted = 0;
  const swipes = 150;
  for (let i = 0; i < swipes; i++) {
    const match = started(['a', 'b'], i);
    build(match, [{ kind: 'barn', x: 0, z: 0, floors: 2, w: 3.1, d: 1.45 }]);
    const [a, b] = match.players;
    place(a!, 0, 1.4, Math.PI);
    place(b!, -8, 7);
    const bot = new Bot('a', seeded(i + 1));
    match.cat.stage = 'plays';
    match.cat.paw = { x: a!.x, z: a!.z, at: { id: 'a' }, landsAt: match.now + SHADOW_SECONDS, landed: false };
    until(match, () => {
      bot.think(match);
      return match.cat.swipes === 1;
    });
    batted += a!.batted;
  }
  assert.ok(batted > swipes * 0.15 && batted < swipes * 0.6, `${batted} of ${swipes}`);
});
