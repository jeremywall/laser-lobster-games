import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultText } from '../src/result.ts';

const kitty = (winnerNames: string[], more = {}) => resultText({ gameId: 'kitty-catwalk', winnerNames, ...more });
const stars = (got: number, ...names: string[]) => ({ team: true, stars: { got, outOf: 5, names } });

test('a team with stars hears how many it got, whether or not that earned a win', () => {
  assert.equal(kitty(['Sam', 'Alex'], stars(3, 'Sam', 'Alex')), 'Sam and Alex got 3 out of 5 stars in Kitty Catwalk!');
  assert.equal(kitty([], stars(2, 'Sam', 'Alex')), 'Sam and Alex got 2 out of 5 stars in Kitty Catwalk!');
  assert.equal(kitty([], stars(1, 'Sam', 'Alex', 'Robin')), 'Sam, Alex and Robin got 1 out of 5 stars in Kitty Catwalk!');
});

test('so does a player alone', () => {
  assert.equal(kitty(['Sam'], stars(3, 'Sam')), 'Sam got 3 out of 5 stars in Kitty Catwalk!');
  assert.equal(kitty([], stars(2, 'Sam')), 'Sam got 2 out of 5 stars in Kitty Catwalk!');
});

test('a round that wasn’t played as a team can tie, even if the game is usually co-op', () => {
  assert.equal(kitty(['Sam', 'Alex'], { team: false }), 'Sam and Alex tied at Kitty Catwalk!');
  assert.equal(kitty(['Sam'], { team: false }), 'Sam won Kitty Catwalk!');
});

test('a team round of an ordinary game is won together', () => {
  assert.equal(resultText({ gameId: 'bubble-zap', winnerNames: ['Sam', 'Alex'], team: true }), 'Sam and Alex won Bubble Zap together!');
});

test('a game that says no more than who won goes by its manifest', () => {
  const coop = (...winnerNames: string[]) => resultText({ gameId: 'boo-patrol', winnerNames });
  assert.equal(coop('Sam', 'Alex', 'Robin'), 'Sam, Alex and Robin won Boo Patrol together!');
  assert.equal(coop('Sam'), 'Sam won Boo Patrol!');
  assert.equal(coop(), 'Nobody won Boo Patrol this time.');
  const ordinary = (...winnerNames: string[]) => resultText({ gameId: 'bubble-zap', winnerNames });
  assert.equal(ordinary('Sam', 'Alex', 'Robin'), 'Sam and Alex and Robin tied at Bubble Zap!');
  assert.equal(ordinary('Sam'), 'Sam won Bubble Zap!');
  assert.equal(ordinary(), 'Nobody won Bubble Zap this time.');
});
