import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { COAT_COLORS, COAT_PATTERNS } from '../src/coats.ts';
import { Contest } from '../src/contest.ts';
import { closet } from '../src/items.ts';
import { manifest } from '../src/manifest.ts';
import { kindOf, PARTS } from '../src/parts.ts';
import { game as server } from '../src/server.ts';
import type { ContestState } from '../src/shared.ts';
import { CAT_WALK_MS, CONTEST_DRESS_MS, DRESS_GRACE_MS, ROUNDS, VOTE_MS, VOTES_IN_MS } from '../src/tuning.ts';
import { dice, ids } from './help.ts';

/** A contest, with a clock that jumps to the next deadline. */
class Show {
  now = 1000;
  readonly contest: Contest;
  constructor(players: number, seed = 1) {
    this.contest = new Contest(ids(players), this.now, dice(seed));
  }
  next() {
    this.now = this.contest.dueAt;
    this.contest.advance(this.now);
  }
  until(phase: Contest['phase']) {
    for (let i = 0; this.contest.phase !== phase && !this.contest.finished && i < 50; i++) this.next();
    assert.equal(this.contest.phase, phase);
  }
  view(id: string) { return this.contest.view(id, this.now); }
  dress(id: string) {
    for (const part of PARTS) this.contest.pick(id, this.contest.round, part, closet(kindOf(part))[3]!.id);
    return this.contest.finishPicking(id, this.contest.round, this.now);
  }
  /** Votes for someone's cat. */
  vote(id: string, whose: string) {
    return this.contest.vote(id, this.contest.round, this.contest.owners.indexOf(whose), this.now);
  }
  points() { return Object.fromEntries(this.view('p1').players.map((p) => [p.id, p.points])); }
}

test('the lobby’s mode option: Mystery Makeover first, and Style Contest needs 3 players', () => {
  const mode = manifest.options!.find((o) => o.key === 'mode')!;
  assert.deepEqual(mode.choices.map((c) => [c.value, c.minPlayers]), [['mystery', undefined], ['style', 3]]);
});

test('the server plays the mode that was picked, and only takes what makes sense from a browser', () => {
  const start = (mode: string) => server.create({
    players: ids(3).map((id) => ({ id, name: id, color: '#fff' })), hostId: 'p1', testOptions: {}, options: { mode },
    sync() {}, after: () => () => {}, every: () => () => {}, finish() {},
  } satisfies GameContext);
  assert.equal((start('mystery').view('p1') as ContestState).mode, 'mystery');
  const instance = start('style');
  assert.equal((instance.view('p1') as ContestState).mode, 'style');
  for (const nonsense of [null, 5, 'vote', {}, { vote: 1 }, { vote: { round: 0, cat: 'x' } }, { coat: { round: 0, color: 'plaid', pattern: 'plain' } }, { pick: null }]) {
    instance.onAction('p1', nonsense);
  }
  for (const id of ids(3)) instance.onPlayerLeave!(id);
});

test('a whole contest plays with 3 to 8 players: 1 point a vote, and the most points wins', () => {
  for (let players = 3; players <= 8; players++) {
    const show = new Show(players, players);
    for (let r = 0; r < ROUNDS; r++) {
      assert.equal(show.contest.phase, 'theme');
      assert.equal(show.contest.round, r);
      show.until('dress');
      for (const id of ids(players)) assert.ok(show.dress(id));
      assert.equal(show.contest.phase, 'runway', 'everyone’s done, so it starts right away');
      assert.equal(show.view('p1').left, CAT_WALK_MS * players);
      show.until('vote');
      // Everyone loves p1's cat, and p1 loves p2's.
      for (const id of ids(players)) assert.ok(show.vote(id, id === 'p1' ? 'p2' : 'p1'));
      show.until('results');
      assert.equal(show.points().p1, (players - 1) * (r + 1));
      assert.equal(show.points().p2, r + 1);
      const { results } = show.view('p3');
      assert.equal(results!.find((c) => c.by === 'p1')!.votes, players - 1);
      assert.equal(results!.reduce((sum, c) => sum + c.votes, 0), players);
      show.next();
    }
    assert.equal(show.contest.phase, 'over');
    assert.deepEqual(show.view('p2').winners, ['p1']);
    show.next();
    assert.ok(show.contest.finished);
  }
});

test('ties share the win', () => {
  const show = new Show(4, 2);
  for (let r = 0; r < ROUNDS; r++) {
    show.until('vote');
    show.vote('p1', 'p2');
    show.vote('p2', 'p1');
    show.vote('p3', r % 2 ? 'p1' : 'p4');
    show.vote('p4', r % 2 ? 'p2' : 'p3');
    show.until('results');
    show.next();
  }
  // p1 and p2 have 7 each, and p3 and p4 have 3.
  assert.deepEqual(show.points(), { p1: 7, p2: 7, p3: 3, p4: 3 });
  assert.deepEqual([...show.contest.winners], ['p1', 'p2']);
});

test('you can’t vote for your own cat, for one that isn’t there, twice, or at the wrong time', () => {
  const show = new Show(3, 3);
  show.until('runway');
  assert.equal(show.vote('p1', 'p2'), false, 'not yet');
  show.until('vote');
  assert.equal(show.view('p1').yours, show.contest.owners.indexOf('p1'));
  assert.equal(show.vote('p1', 'p1'), false);
  for (const cat of [-1, 3, 0.5, NaN]) assert.equal(show.contest.vote('p1', 0, cat, show.now), false);
  assert.equal(show.contest.vote('p1', 1, show.contest.owners.indexOf('p2'), show.now), false, 'another round');
  assert.equal(show.vote('stranger', 'p2'), false);
  assert.ok(show.vote('p1', 'p2'));
  assert.ok(show.vote('p1', 'p3'), 'a change of mind moves the vote');
  assert.equal(show.view('p1').vote, show.contest.owners.indexOf('p3'));
  show.until('results');
  assert.deepEqual(show.points(), { p1: 0, p2: 0, p3: 1 });
  assert.equal(show.vote('p2', 'p1'), false, 'too late');
});

test('voting ends early once everyone has, with a moment to fix a slip', () => {
  const show = new Show(3, 4);
  show.until('vote');
  assert.equal(show.view('p1').left, VOTE_MS);
  show.vote('p1', 'p2');
  show.vote('p2', 'p3');
  assert.equal(show.view('p1').left, VOTE_MS);
  show.vote('p3', 'p1');
  assert.equal(show.contest.dueAt, show.now + VOTES_IN_MS);
  show.now += 1000;
  assert.ok(show.vote('p3', 'p2'));
  assert.equal(show.contest.dueAt, show.now + VOTES_IN_MS - 1000, 'changing it doesn’t put it off');
  show.until('results');
  assert.deepEqual(show.points(), { p1: 0, p2: 2, p3: 1 });
});

test('when time runs out, what’s on stays on and empty parts get something from the closet', () => {
  for (let seed = 0; seed < 20; seed++) {
    const show = new Show(3, seed);
    show.until('dress');
    const start = show.now;
    assert.equal(show.view('p1').left, CONTEST_DRESS_MS);
    const crown = closet('head')[0]!.id;
    assert.ok(show.contest.pick('p1', 0, 'head', crown));
    // It may be in that fur already.
    show.contest.dye('p1', 0, { color: 'blue', pattern: 'spots' });
    assert.equal(show.contest.finishPicking('p1', 0, show.now), false, 'not with empty parts');
    show.next();
    assert.equal(show.now, start + CONTEST_DRESS_MS + DRESS_GRACE_MS);
    const { cats, yours } = show.view('p1');
    assert.equal(cats!.length, 3);
    for (const { items } of cats!) for (const part of PARTS) assert.ok(closet(kindOf(part)).some((i) => i.id === items[part]));
    assert.equal(cats![yours!]!.items.head, crown);
    assert.deepEqual(cats![yours!]!.coat, { color: 'blue', pattern: 'spots' });
  }
});

test('you can wear anything in the closet on the part it’s for, and change it until you’re done', () => {
  const show = new Show(3, 5);
  assert.equal(show.contest.pick('p1', 0, 'head', 'crown'), false, 'not yet');
  show.until('dress');
  for (const part of PARTS) for (const { id } of closet(kindOf(part))) assert.ok(show.contest.pick('p1', 0, part, id));
  assert.equal(show.contest.pick('p1', 0, 'head', 'flippers'), false, 'shoes don’t go there');
  assert.equal(show.contest.pick('p1', 0, 'head', 'nonsense'), false);
  assert.equal(show.contest.pick('p1', 1, 'head', 'crown'), false);
  assert.ok(show.contest.finishPicking('p1', 0, show.now));
  assert.equal(show.contest.pick('p1', 0, 'head', 'crown'), false);
  for (const color of COAT_COLORS) assert.equal(show.contest.dye('p1', 0, { color, pattern: 'plain' }), false);
});

test('view() never says whose cat is whose before the votes are in', () => {
  const orders = new Set<string>();
  for (let seed = 0; seed < 10; seed++) {
    const show = new Show(4, seed);
    for (let r = 0; r < ROUNDS; r++) {
      show.until('dress');
      // While dressing, nothing about anyone else's cat.
      const before = show.view('p1');
      for (const id of ['p2', 'p3', 'p4']) {
        show.contest.dye(id, r, { color: COAT_COLORS[r]!, pattern: COAT_PATTERNS[r]! });
        show.dress(id);
      }
      const during = show.view('p1');
      assert.deepEqual(during.mine, before.mine);
      assert.equal(during.cats ?? during.yours ?? during.results, null);
      assert.deepEqual(during.players.map((p) => p.done), [false, true, true, true]);
      show.dress('p1');
      orders.add(show.contest.owners.join());
      for (const phase of ['runway', 'vote'] as const) {
        show.until(phase);
        if (phase === 'vote') for (const id of ['p2', 'p3']) show.vote(id, 'p1');
        const v = show.view('p1');
        assert.equal(v.results ?? v.winners ?? v.titles ?? v.mine ?? v.vote, null);
        assert.equal(v.yours, show.contest.owners.indexOf('p1'));
        // The only ids are in the list of players, which is always in the same order.
        assert.deepEqual(v.players.map((p) => p.id), ids(4));
        assert.doesNotMatch(JSON.stringify({ ...v, players: [] }), /p[1-4]"/);
        // Only these keys, so nothing new slips out without this test being looked at.
        assert.deepEqual(Object.keys(v).sort(), ['cats', 'left', 'mine', 'mode', 'phase', 'players', 'results', 'round', 'theme', 'titles', 'vote', 'winners', 'yours']);
        assert.deepEqual(Object.keys(v.players[1]!).sort(), ['done', 'id', 'points']);
        for (const cat of v.cats!) assert.deepEqual(Object.keys(cat).sort(), ['coat', 'items']);
        assert.equal(v.players.reduce((sum, p) => sum + p.points, 0), r * 2, 'the votes so far aren’t in the points');
      }
      show.until('results');
      assert.deepEqual(show.view('p1').results!.map((c) => c.by), show.contest.owners);
      show.next();
    }
  }
  assert.ok(orders.size > 10, 'the cats walk in a random order');
});

test('fur is new every round, so a favorite coat can’t give anyone away', () => {
  const coats = new Set<string>();
  for (let seed = 0; seed < 30; seed++) coats.add(JSON.stringify(new Show(3, seed).view('p1').mine!.coat));
  assert.ok(coats.size > 10);
});

test('leaving before the show takes your cat out, and nobody waits for you', () => {
  const show = new Show(4, 6);
  show.until('dress');
  for (const id of ['p1', 'p2', 'p3']) show.dress(id);
  show.contest.leave('p4', show.now);
  assert.equal(show.contest.phase, 'runway');
  assert.deepEqual([...show.contest.owners].sort(), ['p1', 'p2', 'p3']);
});

test('leaving during the show leaves your cat in it, so its going doesn’t say whose it was', () => {
  const show = new Show(4, 7);
  show.until('vote');
  show.vote('p1', 'p4');
  show.vote('p2', 'p1');
  show.vote('p3', 'p1');
  show.contest.leave('p4', show.now);
  assert.equal(show.view('p1').cats!.length, 4);
  assert.equal(show.contest.dueAt, show.now + VOTES_IN_MS, 'nobody waits for their vote');
  show.until('results');
  assert.deepEqual(show.points(), { p1: 2, p2: 0, p3: 0 });
  show.until('dress');
  show.until('runway');
  assert.equal(show.view('p1').cats!.length, 3);
});

test('it carries on with 2 players, and ends when only one is left', () => {
  const show = new Show(3, 8);
  show.until('vote');
  show.vote('p1', 'p3');
  show.until('results');
  show.contest.leave('p3', show.now);
  assert.equal(show.contest.phase, 'results');
  show.until('vote');
  assert.ok(show.vote('p1', 'p2'));
  show.contest.leave('p2', show.now);
  assert.equal(show.contest.phase, 'over');
  assert.deepEqual([...show.contest.winners], ['p1'], 'whoever has gone can’t win');
  show.next();
  assert.ok(show.contest.finished);
});
