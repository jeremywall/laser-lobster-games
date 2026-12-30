import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, itemsFor } from '../src/items.ts';
import { kindOf, PARTS } from '../src/parts.ts';
import type { PartId } from '../src/parts.ts';
import { MOST_POINTS, starsFor } from '../src/shared.ts';
import { DRESS_EXTRA_MS, DRESS_GRACE_MS, DRESS_MS, ROUNDS, STAR_SHARES } from '../src/tuning.ts';
import { Game, ids } from './help.ts';

test('a whole game plays with every player count, and scores the most there is for perfect picks', () => {
  for (let players = 1; players <= 8; players++) {
    const game = new Game(players, players);
    for (let r = 0; r < ROUNDS; r++) {
      assert.equal(game.match.phase, 'theme');
      assert.equal(game.match.round, r);
      game.dress((part) => game.match.secret[part as PartId]);
      assert.equal(game.match.phase, 'walk', 'everyone’s done, so it starts right away');
      game.until('reveal');
      assert.equal(game.view('p1').scores.at(-1), 24);
      game.next();
    }
    assert.equal(game.match.phase, 'over');
    assert.equal(game.view('p1').stars, 5);
    assert.equal(game.match.total, MOST_POINTS);
    game.next();
    assert.ok(game.match.finished);
  }
});

test('3 points for the exact item, 1 for another that fits, 0 for one that doesn’t', () => {
  const game = new Game(3, 5);
  const want: Record<string, number> = {};
  game.dress((part, choices) => {
    const secret = game.match.secret[part as PartId];
    const i = PARTS.indexOf(part as PartId) % 3;
    want[part] = [3, 1, 0][i]!;
    if (i === 0) return secret;
    return choices.find((c) => (i === 1 ? c !== secret && fits(c, game.match.theme) : !fits(c, game.match.theme)))!;
  });
  game.until('reveal');
  assert.deepEqual(game.view('p1').points, want);
  assert.equal(game.match.total, Object.values(want).reduce((a, b) => a + b, 0));
});

test('you have 20 s, and 5 s more for each part after your first', () => {
  for (const players of [1, 3, 8]) {
    const game = new Game(players, 3);
    game.until('dress');
    for (const id of ids(players)) {
      const { left, mine } = game.view(id);
      assert.equal(left, DRESS_MS + DRESS_EXTRA_MS * (mine!.length - 1));
    }
  }
  assert.equal(new Game(1).view('p1').team[0]!.parts.length, 8);
});

test('when time runs out, the game picks for whatever’s left, and marks it', () => {
  let scored = 0;
  for (let seed = 0; seed < 40; seed++) {
    const game = new Game(4, seed);
    game.until('dress');
    const { round } = game.match;
    // One player tries something on for their first part and never says they're done.
    const mine = game.view('p1').mine!;
    const { part, choices } = mine[0]!;
    assert.ok(game.match.pick('p1', round, part, choices[2]!));
    const all = Object.fromEntries(ids(4).flatMap((id) => game.view(id).mine!.map((m) => [m.part, m.choices])));
    game.until('walk');
    const { outfit } = game.view('p2');
    for (const p of PARTS) {
      assert.ok(all[p]!.includes(outfit![p].item));
      assert.equal(outfit![p].random, p !== part);
    }
    assert.equal(outfit![part].item, choices[2]);
    assert.equal(outfit![part].by, 'p1');
    game.until('reveal');
    scored += game.match.total;
  }
  assert.ok(scored > 0, 'random picks still score for the team');
});

test('each player’s own time runs out by itself, a moment after their clock says 0', () => {
  const game = new Game(5, 2);
  game.until('dress');
  const start = game.now;
  const shortest = game.view('p1').team.reduce((a, b) => (b.parts.length < a.parts.length ? b : a));
  const mine = game.view(shortest.id);
  assert.ok(game.view('p1').team.some((t) => t.parts.length > shortest.parts.length));
  game.next();
  assert.equal(game.now, start + mine.left + DRESS_GRACE_MS);
  assert.equal(game.match.phase, 'dress');
  assert.equal(game.view('p1').team.find((t) => t.id === shortest.id)!.done, true);
  const { part, choices } = mine.mine![0]!;
  assert.equal(game.match.pick(shortest.id, game.match.round, part, choices[0]!), false, 'too late');
});

test('you can change your mind until you’re done, and only say so with everything on', () => {
  const game = new Game(8, 4);
  game.until('dress');
  const { part, choices } = game.view('p1').mine![0]!;
  assert.equal(game.match.finishPicking('p1', 0, game.now), false, 'nothing on yet');
  assert.ok(game.match.pick('p1', 0, part, choices[0]!));
  assert.ok(game.match.pick('p1', 0, part, choices[1]!));
  assert.equal(game.view('p1').mine![0]!.pick, choices[1]);
  assert.ok(game.match.finishPicking('p1', 0, game.now));
  assert.equal(game.match.pick('p1', 0, part, choices[2]!), false);
  assert.equal(game.view('p1').left, 0);
});

test('nobody can pick for someone else, outside their choices, or in the wrong round or phase', () => {
  const game = new Game(4, 6);
  const early = game.view('p1').team[0]!.parts[0]!;
  const item = itemsFor(kindOf(early), game.match.theme)[0]!.id;
  assert.equal(game.match.pick('p1', 0, early, item), false, 'not yet');
  game.until('dress');
  const mine = game.view('p1').mine![0]!;
  const theirs = game.view('p2').mine![0]!;
  assert.equal(game.match.pick('p1', 0, theirs.part, theirs.choices[0]!), false);
  assert.equal(game.match.pick('p1', 0, mine.part, 'nonsense'), false);
  assert.equal(game.match.pick('p1', 1, mine.part, mine.choices[0]!), false);
  assert.equal(game.match.pick('stranger', 0, mine.part, mine.choices[0]!), false);
});

test('view() never sends teammates’ picks or the secret outfit before the reveal', () => {
  for (let seed = 0; seed < 10; seed++) {
    const game = new Game(4, seed);
    for (let r = 0; r < ROUNDS; r++) {
      // Before anyone can pick.
      for (const id of ids(4)) {
        const v = game.view(id);
        assert.equal(v.mine, null);
        assert.equal(v.outfit ?? v.secret ?? v.points, null);
      }
      game.until('dress');
      const before = JSON.stringify(game.view('p1').mine);
      for (const id of ['p2', 'p3', 'p4']) {
        for (const { part, choices } of game.view(id).mine!) game.match.pick(id, r, part, choices[0]!);
        game.match.finishPicking(id, r, game.now);
      }
      const v = game.view('p1');
      assert.equal(JSON.stringify(v.mine), before, 'nothing about anyone else’s picks');
      assert.deepEqual(v.mine!.map((m) => m.part), v.team[0]!.parts);
      assert.equal(v.outfit ?? v.secret ?? v.points ?? v.stars ?? v.titles, null);
      // Only these keys, so nothing new slips out without this test being looked at.
      assert.deepEqual(Object.keys(v).sort(), ['clue', 'left', 'mine', 'mode', 'outfit', 'phase', 'points', 'round', 'scores', 'secret', 'stars', 'team', 'theme', 'titles']);
      assert.deepEqual(Object.keys(v.team[1]!).sort(), ['done', 'id', 'parts']);
      assert.deepEqual(Object.keys(v.mine![0]!).sort(), ['choices', 'part', 'pick']);
      // The cat walks out in the team's picks: still no answer.
      game.until('walk');
      const walking = game.view('p1');
      assert.ok(walking.outfit);
      assert.equal(walking.secret ?? walking.points, null);
      assert.equal(walking.scores.length, r);
      game.until('reveal');
      assert.deepEqual(game.view('p1').secret, game.match.secret);
      game.next();
    }
  }
});

test('someone leaving mid-round keeps what they tried on, and nobody waits for them', () => {
  const game = new Game(3, 7);
  game.until('dress');
  const { part, choices } = game.view('p3').mine![0]!;
  game.match.pick('p3', 0, part, choices[4]!);
  for (const id of ['p1', 'p2']) {
    for (const m of game.view(id).mine!) game.match.pick(id, 0, m.part, m.choices[0]!);
    game.match.finishPicking(id, 0, game.now);
  }
  assert.equal(game.match.phase, 'dress');
  game.match.leave('p3', game.now);
  assert.equal(game.match.phase, 'walk');
  const { outfit, team } = game.view('p1');
  assert.deepEqual(outfit![part], { item: choices[4], by: 'p3', random: false });
  assert.deepEqual(team.map((t) => t.id), ['p1', 'p2']);
  // The two left cover everything from here on.
  game.until('dress');
  assert.deepEqual(game.view('p1').team.flatMap((t) => t.parts).sort(), [...PARTS].sort());
});

test('someone leaving before the dressing starts gives their parts to the others', () => {
  const game = new Game(4, 8);
  game.match.leave('p2', game.now);
  assert.deepEqual(game.view('p1').team.flatMap((t) => t.parts).sort(), [...PARTS].sort());
  for (const id of ['p1', 'p3', 'p4']) game.match.leave(id, game.now);
  assert.ok(game.match.finished);
});

test('stars go from 1 to 5', () => {
  assert.equal(starsFor(0), 1);
  assert.equal(starsFor(MOST_POINTS), 5);
  STAR_SHARES.forEach((share, i) => {
    assert.equal(starsFor(Math.ceil(share * MOST_POINTS)), i + 2);
    assert.equal(starsFor(Math.ceil(share * MOST_POINTS) - 1), i + 1);
  });
});
