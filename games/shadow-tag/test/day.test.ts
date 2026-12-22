import assert from 'node:assert/strict';
import { test } from 'node:test';
import { birdsAt, cricketsAt, paceAt } from '../src/music.ts';
import { lampsAt, skyAt } from '../src/sky.ts';

test('the music speeds up all day long', () => {
  for (let day = 0; day < 1; day += 0.05) assert.ok(paceAt(day + 0.05) > paceAt(day));
  assert.ok(paceAt(1) > paceAt(0) * 1.5);
});

test('birds sing in the morning only, and crickets at the end of the day only', () => {
  assert.equal(birdsAt(0), 1);
  assert.equal(birdsAt(0.5), 0);
  assert.equal(cricketsAt(0.5), 0);
  assert.equal(cricketsAt(1), 1);
  for (let day = 0; day <= 1; day += 0.05) assert.ok(birdsAt(day) === 0 || cricketsAt(day) === 0);
});

test('the light changes smoothly through the day, and never gets too dark to play', () => {
  const list = (day: number) => {
    const { sun, sky, dial } = skyAt(day);
    return [...sun, ...sky, ...dial];
  };
  for (let day = 0; day < 1; day += 0.01) {
    const [a, b] = [list(day), list(day + 0.01)];
    a.forEach((n, i) => {
      assert.ok(n >= 0 && n <= 255);
      assert.ok(Math.abs(n - b[i]!) < 16, `${day}`);
    });
    assert.ok(skyAt(day).sunPower >= 1.5 && skyAt(day).skyPower >= 1.4);
  }
  assert.notDeepEqual(list(0), list(1));
  assert.deepEqual([lampsAt(0), lampsAt(0.5), lampsAt(1)], [0, 0, 1]);
});
