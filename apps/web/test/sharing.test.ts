import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

/** Packages can only import what they ask for, so what they ask for is enough to check. */
const asks = new Map(readdirSync(new URL('../../../games', import.meta.url)).map((folder) => {
  const pkg = JSON.parse(readFileSync(new URL(`../../../games/${folder}/package.json`, import.meta.url), 'utf8')) as Record<string, Record<string, string> | undefined>;
  return [folder, Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((name) => name.startsWith('@lobster/'))];
}));

test('games use only the game SDK, and the flight engine only in its own two games', () => {
  for (const [folder, names] of asks) {
    const allowed = ['@lobster/game-sdk', ...(['dogfight-club', 'neon-aces'].includes(folder) ? ['@lobster/dogfight'] : [])];
    assert.deepEqual(names.filter((name) => !allowed.includes(name)), [], `${folder} uses something it shouldn't`);
  }
});
