import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nestAt, SPOTS } from '../src/beach.ts';
import { Bot, spreadSkills, tripHome } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { FRIES, HOT_DOG, isBig, PIZZA } from '../src/snacks.ts';
import { dice, DT, lying, noMore, playing, put, run } from './help.ts';

function game(count: number, seed: number) {
  const random = dice(seed);
  const ids = Array.from({ length: count }, (_, i) => `bot${i}`);
  const match = new Match(ids, 3, random);
  const skills = spreadSkills(count, random);
  const bots = ids.map((id, i) => new Bot(id, skills[i]!, random));
  const seen: Record<string, number> = {};
  let [last, most] = [0, 0];
  run(match, 900, () => false, () => {
    for (const bot of bots) bot.think(match, DT);
    for (const h of match.news) if (h.n > last) {
      last = h.n;
      seen[h.what] = (seen[h.what] ?? 0) + 1;
    }
    most = Math.max(most, JSON.stringify(match.view()).length);
  });
  return { match, seen, most };
}

test('eight bots play a whole game: stealing, bombing, bumping and robbing, and they all get something', () => {
  const { match, seen, most } = game(8, 5);
  for (const { id, total } of match.results!) assert.ok(total >= 25, `${id} got ${total}`);
  for (const what of ['steal', 'home', 'drop', 'splat', 'bump', 'rob', 'robbed', 'squirt', 'swing', 'woof']) assert.ok(seen[what]! > 0, `no ${what}`);
  // Mostly after lunch, not each other.
  assert.ok(seen.home! > 4 * ((seen.bump ?? 0) + (seen.robbed ?? 0)) * 0.8, JSON.stringify(seen));
  assert.ok(most < 7000, `a state of ${most} bytes`);
});

test('one bot on its own still has something to do', () => {
  const { match } = game(1, 3);
  assert.ok(match.results![0]!.total >= 30, `${match.results![0]!.total}`);
});

test('skills are spread out', () => {
  const skills = spreadSkills(4, dice(2)).sort((a, b) => a - b);
  assert.ok(skills[0]! < 0.3 && skills[3]! > 0.7);
});

function alone(ids = ['bot', 'you'], skill = 0.8, seed = 4) {
  const match = playing(ids, 3, seed);
  noMore(match);
  match.snacks = [];
  put(match, 'you', 60, 20, 55);
  const bot = new Bot('bot', skill, dice(seed));
  return { match, bot, me: match.gull('bot')!, go: (seconds: number, until: () => boolean = () => false, each: () => void = () => {}) => run(match, seconds, until, () => { bot.think(match, DT); each(); }) };
}

test('it only goes for what it can get home in time', () => {
  const { match, me, go } = alone();
  // A pizza at the back, and fries on the way to it.
  const back = SPOTS.findIndex((s) => s.kinds.some(isBig) && s.x < -40);
  match.snacks = [{ id: 1, kind: PIZZA, spot: back, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' }];
  match.clock = tripHome(SPOTS[back]!, me.nest, PIZZA) + 2;
  go(match.clock - 0.2);
  assert.equal(me.held, null);
  assert.equal(match.snacks.length, 1, 'too far');
});

test('it takes a snack home, or drops it on someone', () => {
  let [home, dropped] = [0, 0];
  for (let seed = 1; seed < 16; seed++) {
    const { match, me, go } = alone(['bot', 'you'], 0.8, seed);
    lying(match, HOT_DOG, -9, 0.35, -5).age = 0;
    go(30, () => me.round > 0 || (me.held === null && match.news.some((h) => h.what === 'drop')));
    if (me.haul.length > 0) home++;
    else dropped++;
  }
  assert.ok(home > 5 && dropped > 0, `${home} home and ${dropped} dropped`);
});

test('it guards its nest from whoever is robbing it', () => {
  let stopped = 0;
  for (let seed = 1; seed < 9; seed++) {
    const { match, me, go } = alone(['bot', 'you'], 0.9, seed);
    const nest = nestAt(me.nest);
    me.haul = [{ kind: PIZZA, points: 5 }];
    me.round = 5;
    put(match, 'bot', nest.x, nest.y + 5, nest.z - 14);
    put(match, 'you', nest.x, nest.y + 1, nest.z, { yaw: Math.PI });
    go(1.5);
    if (match.news.some((h) => h.what === 'saved')) stopped++;
  }
  assert.ok(stopped >= 5, `${stopped} of 8`);
});

test('it leaves people alone who have only just been picked on', () => {
  for (let seed = 1; seed < 6; seed++) {
    const { match, go } = alone(['bot', 'you'], 0.9, seed);
    const you = match.gull('you')!;
    go(60, () => false, () => Object.assign(you, { x: 0, y: 5, z: 0, held: FRIES, peace: 5, haul: [{ kind: PIZZA, points: 5 }] }));
    assert.ok(!match.news.some((h) => h.whom === 'you'));
    assert.equal(you.tumble, 0);
  }
});
