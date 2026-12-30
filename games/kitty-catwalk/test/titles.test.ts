import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Contest } from '../src/contest.ts';
import { closet, fits, itemsAgainst, itemsFor } from '../src/items.ts';
import { kindOf, PARTS } from '../src/parts.ts';
import type { PartId } from '../src/parts.ts';
import { newRecord, newStyle, SPARE_TITLES, STAR_TITLES, starTitles, starTitleWords, TEAM_TITLES, teamTitles } from '../src/titles.ts';
import type { PickRecord, StyleRecord, TeamTitleId } from '../src/titles.ts';
import { ROUNDS } from '../src/tuning.ts';
import { dice, Game, ids } from './help.ts';

// --- Mystery Makeover ---

/** Who gets each title, for players who did this. Anything left out is 0. */
function team(...players: Partial<PickRecord>[]) {
  const records = new Map(players.map((p, i) => [`p${i + 1}`, { ...newRecord(), parts: 10, ms: 50_000, ...p }]));
  return Object.fromEntries(teamTitles([...records.keys()], records).map(({ title, by }) => [title, by])) as Partial<Record<TeamTitleId, string[]>>;
}

test('accuracy goes by the share of picks that matched, not the number', () => {
  const { taste, catastrophe } = team({ chosen: 12, exact: 6 }, { chosen: 5, exact: 4 }, { chosen: 10, exact: 3 });
  assert.deepEqual(taste, ['p2']);
  assert.deepEqual(catastrophe, ['p3']);
});

test('each of the other titles goes to whoever did the most of it', () => {
  const titles = team(
    { chosen: 10, exact: 5, ms: 20_000, shoes: 6, shoesExact: 2, wrong: 1 },
    { chosen: 10, exact: 4, ms: 60_000, shoes: 2, shoesExact: 2, wrong: 5 },
    { chosen: 6, exact: 3, ms: 70_000, random: 4 },
  );
  assert.deepEqual(titles, { taste: ['p1', 'p3'], catastrophe: ['p2'], quick: ['p1'], shoes: ['p2'], nap: ['p3'], ahead: ['p2'] });
});

test('the fastest picker goes by the time for each part, so having more parts is no disadvantage', () => {
  assert.deepEqual(team({ chosen: 5, parts: 5, ms: 40_000 }, { chosen: 12, parts: 12, ms: 60_000 }).quick, ['p2']);
});

test('tied players share a title', () => {
  const titles = team({ chosen: 4, exact: 2, random: 2 }, { chosen: 8, exact: 4, random: 2 }, { chosen: 9, exact: 1 }, { chosen: 9, exact: 1 });
  assert.deepEqual(titles.taste, ['p1', 'p2']);
  assert.deepEqual(titles.catastrophe, ['p3', 'p4']);
  assert.deepEqual(titles.nap, ['p1', 'p2']);
});

test('nobody is the worst when everyone’s level, or the best at something nobody managed', () => {
  assert.equal(team({ chosen: 8, exact: 4 }, { chosen: 4, exact: 2 }).catastrophe, undefined);
  assert.deepEqual(team({ chosen: 8 }, { chosen: 4 }), { quick: ['p1', 'p2'] });
});

test('someone whose picks were all random is only a Cat Nap', () => {
  const titles = team({ random: 10, ms: 1 }, { chosen: 10, exact: 1 }, { chosen: 10, exact: 2 });
  assert.deepEqual(titles.nap, ['p1']);
  assert.deepEqual(titles.catastrophe, ['p2'], 'random picks aren’t in anyone’s accuracy');
  for (const [title, by] of Object.entries(titles)) if (title !== 'nap') assert.ok(!by.includes('p1'), title);
  assert.deepEqual(team({ random: 10 }, { random: 10 }), { nap: ['p1', 'p2'] });
});

test('on your own there’s nobody to compare with, so there are no titles', () => {
  assert.deepEqual(team({ chosen: 40, exact: 40, shoes: 20, shoesExact: 20 }), {});
});

test('a whole game: titles come only at the end, from everyone’s own picks', () => {
  const game = new Game(4, 11);
  for (let r = 0; r < ROUNDS; r++) {
    game.until('dress');
    const { theme, secret } = game.match;
    const pick = (id: string, choose: (part: PartId, choices: string[]) => string) => {
      for (const { part, choices } of game.view(id).mine!) assert.ok(game.match.pick(id, r, part, choose(part, choices)));
      game.match.finishPicking(id, r, game.now);
    };
    game.now += 3000;
    pick('p1', (part) => secret[part]);
    game.now += 1000;
    pick('p2', (part, choices) => choices.find((c) => !fits(c, theme))!);
    pick('p3', (part, choices) => choices.find((c) => fits(c, theme) && c !== secret[part])!);
    // p4 never picks anything.
    game.until('reveal');
    assert.equal(game.view('p1').titles, null);
    game.next();
  }
  assert.equal(game.match.phase, 'over');
  const titles = Object.fromEntries(game.view('p4').titles!.map((t) => [t.title, t.by]));
  assert.deepEqual(titles.taste, ['p1']);
  assert.deepEqual(titles.catastrophe, ['p2', 'p3']);
  assert.deepEqual(titles.shoes, ['p1']);
  assert.deepEqual(titles.nap, ['p4']);
  assert.deepEqual(titles.ahead, ['p2']);
  assert.ok(!titles.quick!.includes('p4'));
  game.match.leave('p1', game.now);
  assert.ok(game.view('p4').titles!.every((t) => !t.by.includes('p1')), 'only for people who are still here');
});

// --- Style Contest ---

const style = (players: Partial<StyleRecord>[]) => new Map(players.map((p, i) => [`p${i + 1}`, { ...newStyle(), rounds: ROUNDS, ms: 100_000, ...p }]));
const stars = (players: Partial<StyleRecord>[], seed = 1) => {
  const records = style(players);
  const titles = starTitles([...records.keys()], records, dice(seed));
  assert.deepEqual(titles.map((t) => t.by), [...records.keys()], 'everyone gets one');
  assert.equal(new Set(titles.map((t) => t.title)).size, titles.length, 'and they’re all different');
  return Object.fromEntries(titles.map((t) => [t.by, t.title]));
};

test('the most of something gets its title', () => {
  for (let seed = 0; seed < 20; seed++) {
    assert.deepEqual(stars([{ sparkles: 9, pink: 1 }, { hat: 4, sparkles: 8 }, { finished: 5, ms: 5000 }, { nap: 3 }], seed), {
      p1: 'sparkles', p2: 'hat', p3: 'quick', p4: 'nap',
    });
  }
});

test('titles are shared out so as many as can be are for the most of something', () => {
  // p1 leads three things and p2 only one of those, by a tie.
  for (let seed = 0; seed < 20; seed++) {
    const titles = stars([{ sparkles: 5, hat: 3, gold: 7 }, { sparkles: 5, hat: 1 }, { gold: 2 }], seed);
    assert.equal(titles.p2, 'sparkles');
    assert.ok(titles.p1 === 'hat' || titles.p1 === 'gold');
    assert.ok(titles.p3! in SPARE_TITLES, 'the most of nothing');
  }
});

test('everyone gets a different title, even 8 players who all did the same, or nothing at all', () => {
  for (const each of [{}, { sparkles: 3, hat: 2, pink: 4 }, { nap: 40 }]) stars(Array.from({ length: 8 }, () => each));
});

test('a whole contest gives everyone here a title they earned', () => {
  for (let players = 3; players <= 8; players++) {
    let now = 0;
    const contest = new Contest(ids(players), now, dice(players));
    const next = () => { now = contest.dueAt; contest.advance(now); };
    while (contest.phase !== 'over') {
      if (contest.phase === 'dress') {
        const { round, theme } = contest;
        for (const part of PARTS) {
          const kind = kindOf(part);
          contest.pick('p1', round, part, itemsFor(kind, theme)[0]!.id);
          contest.pick('p2', round, part, itemsAgainst(kind, theme)[0]!.id);
        }
        contest.finishPicking('p1', round, now + 5000);
      }
      assert.equal(contest.view('p1', now).titles, null);
      next();
    }
    const titles = contest.view('p2', now).titles!;
    assert.deepEqual(titles.map((t) => t.by), ids(players));
    assert.equal(new Set(titles.map((t) => t.title)).size, players);
    const of = (id: string) => titles.find((t) => t.by === id)!.title;
    assert.ok(of('p1') in STAR_TITLES && of('p2') in STAR_TITLES);
    for (const id of ids(players).slice(2)) assert.ok(['nap', 'showstopper'].includes(of(id)) || of(id) in SPARE_TITLES, 'what the game picked isn’t their own style');
  }
});

test('trying things on counts as changing your mind, and filling an empty part doesn’t', () => {
  const contest = new Contest(ids(3), 0, dice(1));
  contest.advance(contest.dueAt);
  const [a, b, c] = closet('head').map((i) => i.id);
  for (const hat of [a!, b!, c!]) contest.pick('p2', 0, 'head', hat);
  contest.pick('p1', 0, 'head', a!);
  contest.leave('p3', 0);
  contest.leave('p1', 0);
  assert.deepEqual(contest.view('p2', 0).titles, [{ by: 'p2', title: 'tried' }]);
});

test('no two titles in a mode have the same name', () => {
  const team = Object.values(TEAM_TITLES).map((t) => t.name);
  assert.equal(new Set(team).size, 6);
  const all = ([...Object.keys(STAR_TITLES), ...Object.keys(SPARE_TITLES)] as Parameters<typeof starTitleWords>[0][]).map((id) => starTitleWords(id).name);
  assert.equal(new Set(all).size, all.length);
  assert.ok(Object.keys(SPARE_TITLES).length >= 8);
});
