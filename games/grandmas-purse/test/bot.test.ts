import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { ITEMS } from '../src/items.ts';
import { Match } from '../src/match.ts';
import { HAND_REACH } from '../src/tuning.ts';
import { choose, place, seeded, until, untilPhase } from './help.ts';

function play(players: number, seed: number, people = 0) {
  const random = seeded(seed);
  const ids = Array.from({ length: players }, (_, i) => `p${i}`);
  const match = new Match(ids, { random });
  const bots = ids.slice(people).map((id) => new Bot(id, random));
  const tick = () => {
    for (const bot of bots) bot.think(match);
    match.tick();
  };
  return { match, tick };
}

test('bots finish a game by themselves, in any number, using shoves, hops and tricks', () => {
  for (let players = 2; players <= 8; players++) {
    const { match, tick } = play(players, players);
    for (let i = 0; i < 6000 && !match.finished; i++) tick();
    assert.ok(match.finished);
    assert.equal(match.round, 5);
    assert.ok(match.winners.length > 0);
    assert.ok(match.players.some((p) => p.score > 0));
    for (const did of ['shoves', 'hops', 'tricks'] as const) assert.ok(match.players.some((p) => p[did] > 0), `nobody ${did}`);
  }
});

test('one person who never touches anything can still play a game with bots', () => {
  const { match, tick } = play(4, 3, 1);
  for (let i = 0; i < 6000 && !match.finished; i++) tick();
  assert.ok(match.finished);
});

test('bots that fit mostly get picked and the rest mostly don’t, but they make mistakes', () => {
  let [right, picked, wrong, tossed, helped] = [0, 0, 0, 0, 0];
  for (let seed = 1; seed <= 40; seed++) {
    const { match, tick } = play(6, seed);
    let before = match.phase;
    while (!match.finished) {
      tick();
      if (before === 'play' && match.phase !== 'play') {
        for (const p of match.players) {
          if (match.isRight(p)) {
            right++;
            if (p.status === 'picked') picked++;
          } else {
            wrong++;
            if (p.status === 'tossed') tossed++;
            if (p.gained > 1 || (p.gained === 1 && p.status === 'tossed')) helped++;
          }
        }
      }
      before = match.phase;
    }
  }
  assert.ok(picked / right > 0.7, `${picked} of ${right} picked`);
  assert.ok(tossed / wrong > 0.03 && tossed / wrong < 0.3, `${tossed} of ${wrong} tossed`);
  assert.ok(helped > 3, `only ${helped} shoved a rival in`);
});

test('a bot doesn’t act on clues that haven’t been given', () => {
  // Two games the same in every way but the last clue. It's the coin in one, and the glasses in the other.
  const paths = [ITEMS.coin.traits, ITEMS.glasses.traits].map((clues) => {
    const random = seeded(12);
    const match = new Match(['a', 'b'], { random });
    untilPhase(match, 'play');
    choose(match, ['a']);
    match.find('b')!.kind = 'glasses';
    match.clues = [...clues];
    const bot = new Bot('a', seeded(5));
    until(match, () => {
      if (match.given().length < 3) bot.think(match);
      return match.given().length === 3;
    });
    return [match.find('a')!.x, match.find('a')!.z];
  });
  assert.deepEqual(paths[0], paths[1]);
});

test('a bot goes for the shadow if it fits, and gets out from under it if it doesn’t', () => {
  for (const fit of [true, false]) {
    let under = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const match = new Match(['a', 'b'], { random: seeded(seed) });
      const bot = new Bot('a', seeded(seed + 100));
      untilPhase(match, 'play');
      choose(match, [fit ? 'a' : 'b']);
      match.junk = [];
      match.spots = match.spots.map(() => ({ x: 0, z: 0 }));
      place(match.find('b')!, 6, 1);
      until(match, () => { bot.think(match); return match.hand !== null; });
      place(match.find('a')!, fit ? -4 : 0.5, 1);
      until(match, () => { bot.think(match); return match.hand!.stage === 'lift'; });
      if (Math.hypot(match.find('a')!.x, match.find('a')!.z) < HAND_REACH) under++;
    }
    assert.ok(fit ? under > 11 : under < 9, `${fit ? 'fits' : 'doesn’t fit'}: under it ${under} times in 20`);
  }
});
