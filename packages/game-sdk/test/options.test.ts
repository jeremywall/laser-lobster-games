import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultChoice, optionProblem, optionRoom, pickOptions } from '../src/index.ts';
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
