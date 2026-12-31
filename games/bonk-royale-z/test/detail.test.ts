import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestDetail, DETAIL_HOLD, detailAt, FULL_RANGE, LIGHTER_RANGE } from '../src/detail.ts';
import { LADDER, LEVELS } from '../src/quality.ts';

test('High gets the full models, Medium the lighter ones, and Low the simple ones', () => {
  assert.equal(bestDetail(LEVELS.high), 'full');
  assert.equal(bestDetail(LEVELS.medium), 'lighter');
  assert.equal(bestDetail(LEVELS.low), 'simple');
  // Easing off on Auto only ever makes them simpler.
  const order = ['simple', 'lighter', 'full'];
  for (let rung = 1; rung <= LADDER.length; rung++) assert.ok(order.indexOf(bestDetail(rung)) >= order.indexOf(bestDetail(rung - 1)));
});

test('things get simpler further away, and never better than the quality allows', () => {
  assert.equal(detailAt(LEVELS.high, 2), 'full');
  assert.equal(detailAt(LEVELS.high, FULL_RANGE + 1), 'lighter');
  assert.equal(detailAt(LEVELS.high, LIGHTER_RANGE + 1), 'simple');
  assert.equal(detailAt(LEVELS.medium, 2), 'lighter');
  assert.equal(detailAt(LEVELS.medium, LIGHTER_RANGE + 1), 'simple');
  for (const away of [0, 5, 20, 100]) assert.equal(detailAt(LEVELS.low, away, 'full'), 'simple');
});

test('at the edge of a range it sticks with the version it has, so it does not flicker', () => {
  for (const [range, near, far] of [[FULL_RANGE, 'full', 'lighter'], [LIGHTER_RANGE, 'lighter', 'simple']] as const) {
    const edge = range * (1 + DETAIL_HOLD) / 2;
    assert.equal(detailAt(LEVELS.high, edge, near), near);
    assert.equal(detailAt(LEVELS.high, edge, far), far);
    assert.equal(detailAt(LEVELS.high, range * DETAIL_HOLD + 0.1, near), far);
    assert.equal(detailAt(LEVELS.high, range - 0.1, far), near);
  }
});

test('through the scope, far things are drawn as if they were closer', () => {
  assert.equal(detailAt(LEVELS.high, FULL_RANGE * 3.5, 'simple', 4), 'full');
  assert.equal(detailAt(LEVELS.high, LIGHTER_RANGE * 3.5, 'simple', 4), 'lighter');
});
