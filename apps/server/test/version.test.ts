import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { games } from '../src/games.ts';
import { BUILD_FILE, readBuildStamp, versionInfo } from '../src/version.ts';

const root = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
const SEMVER = /^\d+\.\d+\.\d+$/;

test('the platform has a version', () => {
  assert.match(root.version, SEMVER);
});

test('without a built website the build is dev', () => {
  const dist = mkdtempSync(join(tmpdir(), 'web-'));
  assert.deepEqual(readBuildStamp(dist, {}), { version: root.version, build: 'dev', builtAt: null, environment: null });
  assert.equal(readBuildStamp(dist, { RAILWAY_ENVIRONMENT_NAME: 'beta' }).environment, 'beta');
});

test('reports the build the website was built with', () => {
  const dist = mkdtempSync(join(tmpdir(), 'web-'));
  const builtAt = '2026-12-16T03:52:00.000Z';
  writeFileSync(join(dist, BUILD_FILE), JSON.stringify({ version: '0.0.1', build: '305f23b', builtAt, environment: 'beta' }));
  const info = versionInfo(readBuildStamp(dist, { RAILWAY_ENVIRONMENT_NAME: 'prod' }), games);
  assert.equal(info.version, root.version);
  assert.equal(info.build, '305f23b');
  assert.equal(info.builtAt, builtAt);
  assert.equal(info.environment, 'beta');
  assert.equal(Object.keys(info.games).length, games.length);
  assert.equal(info.testTools, false);
  assert.equal(versionInfo(readBuildStamp(dist), games, true).testTools, true);
  // Whether TURN is set up, and nothing more.
  assert.equal(info.turn, false);
  assert.equal(versionInfo(readBuildStamp(dist), games, true, true).turn, true);
  // Whether voice chat is on (VOICE isn't 0).
  assert.equal(info.voice, true);
  assert.equal(versionInfo(readBuildStamp(dist), games, false, false, false).voice, false);
});

test('every game shows the version in its package.json', () => {
  for (const { manifest } of games) {
    const pkg = JSON.parse(readFileSync(new URL(`../../../games/${manifest.id}/package.json`, import.meta.url), 'utf8'));
    assert.match(manifest.version, SEMVER, manifest.id);
    assert.equal(manifest.version, pkg.version, manifest.id);
  }
});
