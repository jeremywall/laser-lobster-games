import { test } from 'node:test';
import { checkGames, describe, play } from '@lobster/dogfight/test/bots';
import { world } from '../src/world.ts';

test('whole games of 8 bots play to the end round the islands, with nobody stuck or ganged up on', (t) => {
  const games = Array.from({ length: 6 }, (_, i) => play(i + 1, 8, world));
  t.diagnostic(describe(games));
  checkGames(games);
});

test('7 bots take hardly any of the server\'s time', (t) => {
  const games = Array.from({ length: 3 }, (_, i) => play(i + 1, 7, world));
  t.diagnostic(describe(games));
  checkGames(games);
});
