import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECK_GAP, dueForCheck, isOutOfDate, mayReload, readReloadedAt, RELOAD_GAP } from '../src/fresh.ts';

test('a different build on the server means the page is out of date', () => {
  assert.equal(isOutOfDate('abc1234', 'def5678'), true);
  assert.equal(isOutOfDate('abc1234', 'abc1234'), false);
});

test('local builds and missing builds never count', () => {
  assert.equal(isOutOfDate('dev', 'abc1234'), false);
  assert.equal(isOutOfDate('abc1234', 'dev'), false);
  assert.equal(isOutOfDate('dev', 'dev'), false);
  // An older server sends no build.
  assert.equal(isOutOfDate('abc1234', undefined), false);
  assert.equal(isOutOfDate('abc1234', null), false);
  assert.equal(isOutOfDate('abc1234', ''), false);
  assert.equal(isOutOfDate('abc1234', 42), false);
  assert.equal(isOutOfDate(undefined, 'abc1234'), false);
});

test('no reload loops: a second reload waits a minute', () => {
  assert.equal(mayReload(null, 1_000_000), true);
  assert.equal(mayReload(1_000_000, 1_000_000 + 5_000), false);
  assert.equal(mayReload(1_000_000, 1_000_000 + RELOAD_GAP - 1), false);
  assert.equal(mayReload(1_000_000, 1_000_000 + RELOAD_GAP), true);
  // A clock that went backwards is treated as recent.
  assert.equal(mayReload(1_000_000, 900_000), false);
});

test('the saved reload time survives only as a number', () => {
  assert.equal(readReloadedAt(null), null);
  assert.equal(readReloadedAt(''), null);
  assert.equal(readReloadedAt('nonsense'), null);
  assert.equal(readReloadedAt('1700000000000'), 1_700_000_000_000);
});

test('/version is fetched at most every 5 minutes', () => {
  assert.equal(dueForCheck(0, CHECK_GAP - 1), false);
  assert.equal(dueForCheck(0, CHECK_GAP), true);
  assert.equal(dueForCheck(10_000, 5_000), true);
});
