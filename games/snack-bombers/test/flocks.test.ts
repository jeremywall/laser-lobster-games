import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nestAt } from '../src/beach.ts';
import { Bot, spreadSkills } from '../src/bot.ts';
import { GUEST, makeFlocks } from '../src/flocks.ts';
import { Match } from '../src/match.ts';
import { FRIES, HOT_DOG, PIZZA, WATERMELON } from '../src/snacks.ts';
import { dice, DT, noMore, playing, put, run } from './help.ts';

const flockOf = new Map([['a', 0], ['b', 1], ['c', 0], ['d', 1]]);
function start() {
  const match = playing(['a', 'b', 'c', 'd'], 3, 7, false, { flockOf });
  noMore(match);
  match.snacks = [];
  for (const [i, g] of match.gulls.entries()) put(match, g.id, 60 - i * 6, 20, 0);
  return match;
}

test('people are split as evenly as can be, bots fill in, and the game brings one if it is still uneven', () => {
  const split = (people: number, bots: number) => {
    const players = [...Array.from({ length: bots }, (_, i) => ({ id: `bot${i}`, isBot: true })), ...Array.from({ length: people }, (_, i) => ({ id: `p${i}` }))];
    const { flockOf: flocks, guest } = makeFlocks(players);
    const sides = [0, 1].map((f) => [...flocks].filter(([, o]) => o === f).map(([id]) => id));
    return { sides, guest, people: sides.map((s) => s.filter((id) => id.startsWith('p')).length) };
  };
  for (let people = 1; people <= 8; people++) {
    for (let bots = 0; people + bots <= 8; bots++) {
      const { sides, guest, people: count } = split(people, bots);
      assert.equal(sides[0]!.length, sides[1]!.length, `${people} people and ${bots} bots`);
      assert.ok(Math.abs(count[0]! - count[1]!) <= 1);
      assert.equal(guest, (people + bots) % 2 === 1);
      assert.ok(sides[0]!.length * 2 <= 8);
    }
  }
  assert.ok(split(1, 0).sides[1]!.includes(GUEST.id));
});

test('flockmates share a nest and everything in it, and the flocks swap nests each round', () => {
  const match = start();
  const [a, b, c, d] = match.gulls as [ReturnType<typeof put>, ReturnType<typeof put>, ReturnType<typeof put>, ReturnType<typeof put>];
  assert.ok(a.nest === c.nest && b.nest === d.nest && a.nest !== b.nest);
  const nest = nestAt(a.nest);
  for (const [id, kind] of [['a', PIZZA], ['c', FRIES]] as const) {
    put(match, id, nest.x, nest.y, nest.z, { held: kind });
    match.tick();
    put(match, id, 60, 20, 0);
  }
  const view = match.view().gulls;
  assert.deepEqual(view.map((g) => g.haul), ['50', '', '50', '']);
  assert.deepEqual(view.map((g) => g.round), [5, 0, 1, 0], 'who got what');
  assert.deepEqual(match.winnerIds().sort(), ['a', 'c'], 'but they win together');
  const was = a.nest;
  run(match, 200, () => match.round === 1);
  assert.equal(b.nest, was);
  assert.equal(a.haul.length, 0);
  assert.ok(a.haul === c.haul && a.haul !== b.haul);
});

test('everyone starts off with room to sit, whichever flock they are in', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const { flockOf: flocks } = makeFlocks(ids.map((id) => ({ id })));
  const match = new Match(ids, 3, dice(2), { flockOf: flocks });
  match.gulls.forEach((g, i) => match.gulls.slice(i + 1).forEach((o) => assert.ok(Math.hypot(g.x - o.x, g.z - o.z) > 1.9)));
});

test('flockmates cannot hurt each other, and the other flock can', () => {
  for (const [other, hurt] of [['c', false], ['b', true]] as const) {
    const bumped = start();
    const o = put(bumped, other, -9, 9, -30, { held: PIZZA });
    put(bumped, 'a', -9, 11, -30.5, { vy: -12, fly: { steer: 0, push: 0, flap: false, dive: true } });
    bumped.tick();
    assert.equal(o.tumble > 0, hurt, 'bumping');
    const bombed = start();
    const p = put(bombed, other, -30, 1, -37, { speed: 0, held: PIZZA });
    put(bombed, 'a', -30, 5, -37, { held: WATERMELON, speed: 0 });
    bombed.drop('a');
    run(bombed, 1.2, () => bombed.bombs.length === 0, () => { p.speed = 0; });
    assert.equal(p.tumble > 0, hurt, 'bombing');
    assert.equal(p.held === null, hurt);
  }
});

test('nobody robs their own flock, and robbing the other one takes the points off whoever brought it home', () => {
  const match = start();
  const [a, b, c, d] = match.gulls as [ReturnType<typeof put>, ReturnType<typeof put>, ReturnType<typeof put>, ReturnType<typeof put>];
  const nest = nestAt(b.nest);
  b.haul.push({ kind: PIZZA, points: 5, by: 'd' }, { kind: HOT_DOG, points: 2, by: 'b' });
  d.round = 5;
  b.round = 2;
  put(match, 'd', nest.x, nest.y + 1, nest.z, { yaw: Math.PI });
  match.tick();
  assert.equal(d.sit, -1);
  put(match, 'd', 40, 20, 0);
  put(match, 'a', nest.x, nest.y + 1, nest.z, { yaw: Math.PI });
  match.tick();
  assert.equal(a.sit, b.nest);
  const [told] = match.news;
  assert.deepEqual([told!.what, told!.flock, told!.mates], ['rob', 1, ['b', 'd']], 'the whole flock hears about it');
  // Two of a flock can't rob it at once either.
  put(match, 'c', nest.x, nest.y + 1, nest.z, { yaw: Math.PI });
  match.tick();
  assert.equal(c.sit, -1);
  run(match, 3, () => a.held !== null);
  assert.equal(a.held, PIZZA);
  assert.deepEqual([b.round, d.round], [2, 0]);
  assert.equal(b.haul.length, 1);
});

test('eight bots in two flocks play a whole game, without picking on their own', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const { flockOf: flocks } = makeFlocks(ids.map((id) => ({ id })));
  const random = dice(9);
  const match = new Match(ids, 3, random, { flockOf: flocks });
  const skills = spreadSkills(8, random);
  const bots = ids.map((id, i) => new Bot(id, skills[i]!, random));
  let [last, most, fights] = [0, 0, 0];
  run(match, 900, () => false, () => {
    for (const bot of bots) bot.think(match, DT);
    for (const h of match.news) {
      if (h.n <= last) continue;
      last = h.n;
      if (!h.whom || !['bump', 'bonk', 'rob'].includes(h.what)) continue;
      fights++;
      assert.notEqual(flocks.get(h.who), flocks.get(h.whom));
    }
    most = Math.max(most, JSON.stringify(match.view()).length);
  });
  assert.ok(fights > 5);
  assert.ok(match.gulls.every((g) => match.results!.find((r) => r.id === g.id)!.total > 5), JSON.stringify(match.results));
  assert.ok([4, 8].includes(match.winnerIds().length));
  assert.ok(most < 8500, `a state of ${most} bytes`);
});
