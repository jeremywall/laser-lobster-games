import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingAt, RIM_HEIGHT, RIM_RADIUS, solidAt } from '../src/arena.ts';
import { Chase } from '../src/camera.ts';
import { Match } from '../src/match.ts';
import type { Car } from '../src/match.ts';
import { angleTo, clamp } from '../src/physics.ts';
import { HELD } from '../src/shared.ts';
import type { State, Wreck } from '../src/shared.ts';
import { PLAY_SECONDS, RIM_OVER, SAFE_SECONDS, TICK_MS } from '../src/tuning.ts';
import { bannerText, clockText, helpText } from '../src/words.ts';
import { playing } from './help.ts';

/** Drives at the nearest car with the gas down, and now and then out over the rim. Not a bot, just enough to start a fight. */
function chase(m: Match, c: Car, i: number): void {
  const near = m.cars.filter((o) => o !== c && o.wrecked === 0).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
  const out = (m.clock / 10 + i) % 4 < 1;
  const to = out ? { x: c.x * 3, z: c.z * 3 } : near[i % 2] ?? { x: 0, z: 0 };
  const off = angleTo(c.yaw, Math.atan2(to.x - c.x, to.z - c.z));
  m.drive(c.id, clamp(-off * 2, -1, 1), 1, (Math.abs(off) < 0.3 ? HELD.turbo : 0) + (Math.abs(off) > 1.2 ? HELD.drift : 0) + (Math.abs(off) < 0.15 ? HELD.fire : 0), 1);
}

test('eight cars fight a whole game: everyone keeps moving, and the scores add up', () => {
  let seed = 11;
  const m = playing(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const cameras = new Map(m.cars.map((c) => [c.id, new Chase()]));
  const slow = new Map<string, number>();
  let seen = 0;
  let given = 0;
  const all: Wreck[] = [];
  let inside = 0;
  let frames = 0;
  let over = 0;
  while (m.phase === 'play') {
    m.cars.forEach((c, i) => chase(m, c, i));
    m.tick();
    for (const w of m.wrecks) {
      if (w.n <= seen) continue;
      seen = w.n;
      all.push(w);
      if (w.by) given += w.worth;
    }
    for (const c of m.cars) {
      if (c.wrecked > 0) {
        cameras.get(c.id)!.reset();
        continue;
      }
      const still = Math.hypot(c.vx, c.vy, c.vz) < 4 ? (slow.get(c.id) ?? 0) + TICK_MS / 1000 : 0;
      slow.set(c.id, still);
      assert.ok(still < 4, `${c.id} was stuck at ${c.x}, ${c.y}, ${c.z}`);
      assert.ok(Math.hypot(c.x, c.z) < RIM_RADIUS + RIM_OVER + 0.01);
      over = Math.max(over, c.y - RIM_HEIGHT);
      const eye = cameras.get(c.id)!;
      eye.follow(c, TICK_MS / 1000);
      frames++;
      if (solidAt(eye.x, eye.y, eye.z) || eye.y > ceilingAt(eye.x, eye.z, c.y)) inside++;
    }
  }
  assert.ok(over > 5, `the highest anybody got over the rim was ${over}`);
  assert.ok(all.length > 20, `${all.length} wrecks`);
  const scores = m.cars.reduce((sum, c) => sum + c.score, 0);
  const own = all.filter((w) => w.by === null).length;
  assert.ok(scores <= given && scores >= given - own, `${scores} points from ${given} given and ${own} own wrecks`);
  assert.ok(all.some((w) => w.worth === 2));
  assert.ok(inside / frames < 0.03, `the camera was in a wall ${((inside / frames) * 100).toFixed(1)}% of the time`);
});

test('the screen says what happened', () => {
  const m = new Match(['me', 'ann', 'bob']);
  const nameOf = (id: string) => ({ me: 'Me', ann: 'Ann', bob: 'Bob' })[id]!;
  const say = (patch: Partial<State>, last: Wreck | null = null) => bannerText({ ...m.view(), ...patch }, 'me', nameOf, last);
  assert.equal(say({ clock: 3.5 }), '3');
  assert.equal(say({ clock: 0.5 }), 'GO!');
  const play = { phase: 'play', clock: 100 } as const;
  assert.equal(say(play), '');
  assert.equal(say(play, { n: 1, who: 'ann', by: 'me', worth: 2, how: 'ram' }), 'You wrecked Ann! ×2');
  assert.equal(say(play, { n: 1, who: 'me', by: 'bob', worth: 1, how: 'ram' }), 'Bob wrecked you!');
  assert.equal(say(play, { n: 1, who: 'me', by: null, worth: 1, how: 'ram' }), 'You wrecked yourself!');
  assert.equal(say({ phase: 'play', clock: 29 }), 'Wrecks count double!');
  assert.equal(say({ phase: 'done', leaders: ['me'] }), 'You win!');
  assert.equal(say({ phase: 'done', leaders: ['bob'] }), 'Bob wins!');
  assert.equal(say({ phase: 'done', leaders: ['ann', 'me', 'bob'] }), 'You, Ann and Bob share the win!');
  assert.equal(clockText(PLAY_SECONDS), '4:00');
  assert.equal(clockText(9.01), '0:10');
  assert.match(helpText(m.view(), 'me', 'touch'), /drives by itself/);
  assert.ok(SAFE_SECONDS > 0);
});
