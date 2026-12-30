import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceLabel, defaultChoice, optionNeeds, optionProblem, optionRoom, pickOptions } from '../src/index.ts';
import type { GameOption } from '../src/index.ts';

const teamSize: GameOption = {
  key: 'teamSize', label: 'Team size', choices: [
    { value: '2', label: '2v2', players: 4 },
    { value: '3', label: '3v3', players: 6 },
    { value: '4', label: '4v4', players: 8 },
  ],
};
const court: GameOption = { key: 'court', label: 'Court', choices: [{ value: 'beach', label: 'Beach' }, { value: 'park', label: 'Park' }] };

test('the default is the first choice, or the smallest with room for everyone', () => {
  assert.equal(defaultChoice(teamSize, 1)?.value, '2');
  assert.equal(defaultChoice(teamSize, 4)?.value, '2');
  assert.equal(defaultChoice(teamSize, 5)?.value, '3');
  assert.equal(defaultChoice(teamSize, 7)?.value, '4');
  assert.equal(defaultChoice(teamSize, 9)?.value, '4'); // None fit: the biggest.
});

test('picks are checked against the choices, and defaults fill the rest', () => {
  assert.deepEqual(pickOptions([teamSize, court], undefined, 2), { teamSize: '2', court: 'beach' });
  assert.deepEqual(pickOptions([teamSize, court], { teamSize: '4', court: 'moon', sneaky: 'x' }, 2), { teamSize: '4', court: 'beach' });
  assert.deepEqual(pickOptions([teamSize], { teamSize: '9' }, 6), { teamSize: '3' });
  const needy: GameOption = { ...court, needs: { key: 'teamSize', values: ['4'] } };
  assert.deepEqual(pickOptions([teamSize, needy], { court: 'park' }, 2), { teamSize: '2' });
  assert.deepEqual(pickOptions([teamSize, needy], { teamSize: '4', court: 'park' }, 2), { teamSize: '4', court: 'park' });
});

test('a choice too small for everyone says which ones fit', () => {
  assert.equal(optionRoom([teamSize, court], { teamSize: '3', court: 'park' }), 6);
  assert.equal(optionRoom([court], { court: 'park' }), Infinity);
  assert.equal(optionProblem([teamSize], { teamSize: '2' }, 4), null);
  assert.equal(optionProblem([teamSize], { teamSize: '2' }, 6), '6 people: pick 3v3 or 4v4');
  assert.equal(optionProblem([teamSize], { teamSize: '3' }, 7), '7 people: pick 4v4');
});

const mode: GameOption = {
  key: 'mode', label: 'Mode', choices: [{ value: 'team', label: 'Team' }, { value: 'vote', label: 'Voting', minPlayers: 3 }],
};

test('a choice that needs more people says so', () => {
  assert.equal(optionNeeds([mode, court], { mode: 'vote', court: 'park' }), 3);
  assert.equal(optionNeeds([mode], { mode: 'team' }), 0);
  assert.equal(optionProblem([mode], { mode: 'vote' }, 2), 'Voting needs 3 players');
  assert.equal(optionProblem([mode], { mode: 'vote' }, 3), null);
  assert.equal(optionProblem([mode], { mode: 'team' }, 1), null);
  assert.deepEqual(mode.choices.map(choiceLabel), ['Team', 'Voting (3+ players)']);
});

test('bots count toward a minimum, as far as there’s room for them', () => {
  assert.equal(optionProblem([mode], { mode: 'vote' }, 1, 2), null);
  assert.equal(optionProblem([mode], { mode: 'vote' }, 1, 1), 'Voting needs 3 players');
  const small: GameOption = { key: 'size', label: 'Size', choices: [{ value: 's', label: 'Small', players: 2 }] };
  assert.equal(optionProblem([small, mode], { size: 's', mode: 'vote' }, 1, 7), 'Voting needs 3 players');
});

test('a default suits how many are here, and a pick that doesn’t is kept, so the lobby can say why', () => {
  const votesFirst: GameOption = { ...mode, choices: [...mode.choices].reverse() };
  assert.equal(defaultChoice(votesFirst, 2)?.value, 'team');
  assert.equal(defaultChoice(votesFirst, 3)?.value, 'vote');
  assert.deepEqual(pickOptions([mode], { mode: 'vote' }, 2), { mode: 'vote' });
});
