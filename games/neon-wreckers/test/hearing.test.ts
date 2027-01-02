import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chase } from '../src/camera.ts';
import { beepEvery, cuesBetween, EARSHOT, engineOf, hear, LAST_TICKS } from '../src/hearing.ts';
import type { What } from '../src/hearing.ts';
import { Match } from '../src/match.ts';
import { DOUBLE_SECONDS, HEALTH, TICK_MS, TOP_SPEED } from '../src/tuning.ts';
import { WEAPON_IDS, WEAPONS } from '../src/weapons.ts';
import type { WeaponId } from '../src/weapons.ts';
import { playing, put, skipTo, standing } from './help.ts';

/** Runs a match, and gathers what `a` hears. */
function listen(m: Match, seconds: number): { what: What; who: string; t: number }[] {
  const heard: { what: What; who: string; t: number }[] = [];
  let before = m.view();
  for (let t = 0; t < seconds - 1e-6; t += TICK_MS / 1000) {
    m.madeAt += TICK_MS;
    m.tick();
    const now = m.view();
    heard.push(...cuesBetween(before, now, 'a').map(({ what, who }) => ({ what, who, t })));
    before = now;
  }
  return heard;
}
const names = (heard: { what: What }[]) => heard.map((h) => h.what);

test('closer is louder, and sounds come from the side they’re on', () => {
  const chase = new Chase();
  // Facing up z. Steering right turns the nose toward -x, so that's the right of the screen.
  chase.follow(standing(0, 0, 0), 0.1);
  const ear = { x: chase.x, y: chase.y, z: chase.z, rightX: -1, rightZ: 0 };
  const [near, mid, far] = [10, 40, 90].map((z) => hear(ear, 0, 0, z).loud) as [number, number, number];
  assert.ok(near > mid && mid > far && far > 0);
  assert.equal(hear(ear, 0, 0, EARSHOT + 20).loud, 0);
  assert.ok(hear(ear, -30, 0, 0).side > 0.5);
  assert.ok(hear(ear, 30, 0, 0).side < -0.5);
  assert.ok(Math.abs(hear(ear, 0, 0, 30).side) < 0.01);
});

test('engines rise with speed, and race in the air', () => {
  const car = { boosting: false, drifting: false, air: 0, roof: 0, slip: 0 };
  let last = 0;
  for (let speed = 0; speed <= TOP_SPEED; speed += 4) {
    const { pitch } = engineOf(car, speed, 1);
    assert.ok(pitch > last);
    last = pitch;
  }
  assert.ok(engineOf({ ...car, air: 1 }, 30, 1).pitch > engineOf(car, 30, 1).pitch);
  assert.equal(engineOf({ ...car, boosting: true }, 40, 1).turbo, 1);
  assert.ok(engineOf({ ...car, drifting: true }, 20, 1).squeal > 0.5);
  assert.equal(engineOf({ ...car, drifting: true, air: 1 }, 20, 1).squeal, 0);
  assert.ok(engineOf(car, 20, 1).loud > engineOf(car, 20, 0).loud);
});

test('the countdown, the last 30 seconds and the end are each heard once', () => {
  const m = new Match(['a', 'b'], () => 0);
  const start = listen(m, 4.5);
  assert.deepEqual(names(start), ['count', 'count', 'count', 'go']);
  skipTo(m, DOUBLE_SECONDS + 1);
  assert.deepEqual(names(listen(m, 3)), ['double']);
  skipTo(m, LAST_TICKS + 0.5);
  assert.deepEqual(names(listen(m, LAST_TICKS + 2)), [...Array(LAST_TICKS).fill('last'), 'over']);
});

test('every weapon is heard, whoever uses it', () => {
  const sounds: Record<WeaponId, What[]> = {
    laser: ['laser', 'hurt'], missile: ['missile', 'missilePop', 'hurt'], mine: ['mine', 'ready'], blast: ['charge', 'blast', 'hurt'], slick: ['slick'], magnet: ['magnet'],
  };
  for (const weapon of WEAPON_IDS) {
    const m = playing(['a', 'b']);
    put(m.car('b')!, 126, 0, 0);
    put(m.car('a')!, 126, 14, 0);
    Object.assign(m.car('b')!, { weapon, uses: WEAPONS[weapon].uses, tapped: true });
    const heard = names(listen(m, 1.5));
    for (const what of sounds[weapon]) assert.ok(heard.includes(what), `${weapon}: ${what} isn't in ${heard}`);
  }
});

test('crashes, wrecks, coming back, repairs and being badly hurt are heard', () => {
  const m = playing(['a', 'b']);
  const [a, b] = m.cars as [typeof m.cars[0], typeof m.cars[0]];
  put(a, 126, 0, 0, 30);
  put(b, 126, 8, 0);
  a.health = 31;
  const ram = listen(m, 0.5);
  assert.ok(ram.some((h) => h.what === 'crash' && h.who === 'a') && ram.some((h) => h.what === 'crash' && h.who === 'b'));
  assert.ok(ram.some((h) => h.what === 'low'), `${names(ram)}`);
  const before = m.view();
  a.health = HEALTH;
  m.madeAt += TICK_MS;
  assert.ok(names(cuesBetween(before, m.view(), 'a')).includes('repair'));
  put(a, -126, 0, 0);
  const rest = m.view();
  m.hurt(b, 200, a);
  m.hurt(a, 200, b);
  m.madeAt += TICK_MS;
  const wrecks = names(cuesBetween(rest, m.view(), 'a'));
  assert.ok(wrecks.includes('wreck') && wrecks.includes('wrecked'));
  assert.equal(names(listen(m, 3.2)).filter((w) => w === 'back').length, 2);
});

test('nothing piles up after being in the background', () => {
  const m = playing(['a', 'b']);
  const before = m.view();
  m.car('b')!.crashes += 4;
  m.madeAt += 5000;
  assert.deepEqual(cuesBetween(before, m.view(), 'a'), []);
});

test('a missile beeps faster the closer it gets', () => {
  assert.ok(beepEvery(80) > beepEvery(40) && beepEvery(40) > beepEvery(5) && beepEvery(0) > 0.05);
});
