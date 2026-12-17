import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownTestOptions } from '../src/index.ts';
import type { TestOption } from '../src/index.ts';

const options: TestOption[] = [
  { key: 'map', label: 'Map', choices: [{ value: 'vote', label: 'Vote' }, { value: 'forest', label: 'Forest' }, { value: 'city', label: 'City' }] },
  { key: 'disco', label: 'Disco', choices: [{ value: 'random', label: 'Random' }] },
  { key: 'bigfoot', label: 'Bigfoot', choices: [{ value: 'random', label: 'Random' }], needs: { key: 'map', values: ['forest'] } },
];
const keys = (picks: Record<string, string>) => shownTestOptions(options, picks).map((o) => o.key);

test('options that need another pick stay hidden until it is made', () => {
  assert.deepEqual(keys({}), ['map', 'disco']); // The map defaults to the vote.
  assert.deepEqual(keys({ map: 'city' }), ['map', 'disco']);
  assert.deepEqual(keys({ map: 'forest' }), ['map', 'disco', 'bigfoot']);
});
