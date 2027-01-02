import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundAt, MAP_KINDS } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import {
  gravityAt, gravityMoment, LOW_GRAVITY, LOW_GRAVITY_EASE, LOW_GRAVITY_LASTS, LOW_GRAVITY_NOTICE, LOW_GRAVITY_WINDOW, LOW_ROCKET_REACH,
} from '../src/gravity.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import { GRAVITY, JUMP, LAUNCH, LOW_PAD_TOP } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import { MAX_HP, ROCKET_SPEED, SPECS, TICK_MS, WEAPONS } from '../src/shared.ts';
import { fillGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A fight on an empty field with one bounce pad in the middle and no surprises unless a test asks. */
function field(...ids: string[]) {
  const match = new Match(ids, seeded(3));
  match.useMap('city', 11);
  for (const key of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'lowGravityAt', 'chickenAt'] as const) match[key] = Infinity;
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], valleys: [], pickups: [], pads: [{ x: 0, z: 0 }] });
  match.pickupBackAt = [];
  while (match.phase !== 'play') tick(match);
  return match;
}
/** A tick, with the server's clock going along like the real one. */
function tick(match: Match) {
  match.madeAt += TICK_MS;
  match.tick();
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, rising: false, padReady: 0, past: [], shove: [0, 0] });
}
function run(match: Match, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const p of match.players) match.input(p.id, [0, 0], [0, 0], false, 0, 0);
    tick(match);
    each?.();
  }
}
/** Jumps on the spot and returns how high it went and how long it was in the air. */
function jump(match: Match, id: string) {
  const p = match.players.find((q) => q.id === id)!;
  const from = p.y;
  match.jump(id);
  let top = from;
  let ticks = 0;
  run(match, 0.05);
  while (p.y > from + 1e-6 && ticks < 200) {
    top = Math.max(top, p.y);
    run(match, 0.05);
    ticks++;
  }
  return { high: top - from, air: (ticks + 1) * 0.05 };
}

test('gravity eases down, stays low for the stretch, and eases back', () => {
  assert.equal(gravityAt(-5), 1);
  assert.equal(gravityAt(0), 1);
  assert.equal(gravityAt(-Infinity), 1);
  assert.equal(gravityAt(NaN), 1);
  assert.ok(gravityAt(LOW_GRAVITY_EASE / 2) < 1 && gravityAt(LOW_GRAVITY_EASE / 2) > LOW_GRAVITY);
  for (const t of [LOW_GRAVITY_EASE, 10, LOW_GRAVITY_LASTS]) assert.ok(Math.abs(gravityAt(t) - LOW_GRAVITY) < 1e-9, `${t}`);
  assert.ok(gravityAt(LOW_GRAVITY_LASTS + LOW_GRAVITY_EASE / 2) > LOW_GRAVITY);
  assert.equal(gravityAt(LOW_GRAVITY_LASTS + LOW_GRAVITY_EASE), 1);
  assert.equal(gravityAt(1000), 1);
});

test('low gravity comes in some games, on any map, inside its window', () => {
  const random = seeded(42);
  let came = 0;
  const games = 3000;
  for (let i = 0; i < games; i++) {
    const at = gravityMoment(random);
    if (at === Infinity) continue;
    came++;
    assert.ok(at >= LOW_GRAVITY_WINDOW[0] && at <= LOW_GRAVITY_WINDOW[1], `${at}`);
  }
  assert.ok(came > games * 0.27 && came < games * 0.4, `${came} of ${games}`);
  // It doesn't care about the map.
  for (const kind of MAP_KINDS) {
    let some = 0;
    for (let seed = 0; seed < 30; seed++) {
      const match = new Match(['a'], seeded(seed * 7919 + 1));
      match.useMap(kind, seed);
      if (match.lowGravityAt !== Infinity) some++;
    }
    assert.ok(some > 3 && some < 20, `${kind}: ${some} of 30`);
  }
});

test('it can be forced to start soon, or kept away, from the beta test options', () => {
  assert.ok(manifest.testOptions!.some((o) => o.key === 'gravity' && o.choices.map((c) => c.value).join() === 'random,never,always'));
  assert.deepEqual(testPicks({ gravity: 'always' }), { gravity: true });
  assert.deepEqual(testPicks({ gravity: 'never' }), { gravity: false });
  assert.deepEqual(testPicks({ gravity: 'sometimes' }), {});
  for (const map of ['city', 'island', 'suburbs', 'forest', 'neon'] as const) {
    assert.equal(new Match(['a'], seeded(1), { map, gravity: true }).lowGravityAt, TEST_SOON);
  }
  for (let seed = 0; seed < 20; seed++) assert.equal(new Match(['a'], seeded(seed), { map: 'city', gravity: false }).lowGravityAt, Infinity);
  const match = new Match(['a'], seeded(5), { map: 'suburbs', gravity: true });
  while (match.phase !== 'play') tick(match);
  run(match, TEST_SOON - 0.1);
  assert.equal(match.gravity(), 1);
  run(match, LOW_GRAVITY_EASE + 0.2);
  assert.equal(match.gravity(), LOW_GRAVITY);
});

test('in low gravity you jump about 3 times as high and hang in the air, then it all comes back', () => {
  const match = field('a');
  put(match, 0, 30, 30);
  const before = jump(match, 'a');
  assert.ok(Math.abs(before.high - JUMP ** 2 / (2 * GRAVITY)) < 0.25, `${before.high}`);
  match.lowGravityAt = match.playTime;
  run(match, LOW_GRAVITY_EASE + 0.1);
  const low = jump(match, 'a');
  const usual = JUMP ** 2 / (2 * GRAVITY);
  assert.ok(low.high > usual * 2.6 && low.high < usual * 3.1, `${low.high} vs ${usual}`);
  assert.ok(low.air > before.air * 2.5, `${low.air}s vs ${before.air}s`);
  run(match, LOW_GRAVITY_LASTS);
  assert.equal(match.gravity(), 1);
  const after = jump(match, 'a');
  assert.ok(Math.abs(after.high - before.high) < 0.1);
});

test('bounce pads throw you much higher in low gravity', () => {
  const match = field('a');
  match.lowGravityAt = match.playTime - 5;
  put(match, 0, -4, 0);
  const p = match.players[0]!;
  let top = 0;
  for (let i = 0; i < 200 && top - p.y < 5; i++) {
    match.input('a', i < 20 ? [1, 0] : [0, 0], [0, 0], false, 0, 0);
    tick(match);
    top = Math.max(top, p.y);
  }
  const normal = LAUNCH ** 2 / (2 * GRAVITY);
  assert.ok(top > normal * (LOW_PAD_TOP - 0.2) && top < normal * LOW_PAD_TOP + 1, `topped out at ${top}`);
  assert.ok(top > 34);
  // It still floats you down under the parachute, and lands you safely.
  run(match, 15);
  assert.equal(p.y, 0);
  assert.equal(p.gliding, false);
  assert.equal(p.hp, MAX_HP);
});

test('it ending mid-jump or mid-bounce never hurts anyone', () => {
  const match = field('a', 'b');
  put(match, 0, 30, 30);
  put(match, 1, -4, 0);
  match.lowGravityAt = match.playTime - (LOW_GRAVITY_LASTS - 1);
  match.jump('a');
  for (let i = 0; i < 20; i++) {
    match.input('b', [1, 0], [0, 0], false, 0, 0);
    tick(match);
  }
  assert.ok(match.players[0]!.y > 1 && match.players[1]!.y > 5, 'both should be in the air as it ends');
  run(match, 20);
  assert.equal(match.gravity(), 1);
  for (const p of match.players) {
    assert.equal(p.hp, MAX_HP);
    assert.ok(p.alive);
    assert.equal(p.y, 0);
  }
  assert.equal(match.phase, 'play', 'it never ends the game');
});

test('your own browser changes gravity at the same moment as the server, so jumps land the same', () => {
  const match = field('a');
  put(match, 0, 30, 30);
  // Low gravity starts in a moment, and we jump right as it does, so both sides cross it mid-jump.
  match.lowGravityAt = match.playTime + 2;
  run(match, 0.05);
  const view = match.view();
  assert.equal(view.lowGravity, null, 'not told yet');
  run(match, 2 - 0.05 - LOW_GRAVITY_NOTICE + 0.5);
  const told = match.view();
  assert.ok(told.lowGravity !== null && told.lowGravity > told.at, 'told ahead of time');
  const self = new Self(match.arena!, told.players[0]!);
  const p = match.players[0]!;
  const low = told.lowGravity!;
  match.jump('a');
  self.jump();
  let worst = 0;
  for (let i = 0; i < 80; i++) {
    // The browser's step for this tick, with its gravity worked out from the server's clock.
    const at = match.madeAt + TICK_MS;
    self.step([0, 0], TICK_MS / 1000, at, true, gravityAt((at - low) / 1000));
    match.input('a', [0, 0], [0, 0], false, 0, 0);
    tick(match);
    worst = Math.max(worst, Math.abs(self.body.y - p.y));
  }
  assert.ok(worst < 0.05, `off by ${worst}`);
});

test('rockets fly further in low gravity', () => {
  const match = field('a');
  put(match, 0, 30, 30);
  const p = match.players[0]!;
  p.owned |= 1 << WEAPONS.indexOf('rpg');
  fillGuns([p]);
  p.weapon = WEAPONS.indexOf('rpg');
  const fire = () => {
    match.input('a', [0, 0], [0, 0.2], true, 0, 0);
    tick(match);
    const r = match.rockets.at(-1)!;
    match.input('a', [0, 0], [0, 0.2], false, 0, 0);
    return r.until - match.now;
  };
  const normal = fire();
  run(match, 5);
  match.lowGravityAt = match.playTime - 5;
  const low = fire();
  const reach = SPECS.rpg.range / ROCKET_SPEED;
  assert.ok(Math.abs(normal - reach) < 0.1, `${normal}`);
  assert.ok(Math.abs(low - reach * LOW_ROCKET_REACH) < 0.1, `${low}`);
});

test("what you drop floats down slowly in low gravity, and further out", () => {
  const fall = (low: boolean) => {
    const match = field('a', 'b', 'c');
    put(match, 0, 30, 30);
    put(match, 1, -30, -30);
    put(match, 2, 60, 60);
    if (low) match.lowGravityAt = match.playTime - 5;
    const p = match.players[0]!;
    Object.assign(p, { y: 12, vy: 0, past: [] });
    p.owned |= 1 << WEAPONS.indexOf('sniper');
    fillGuns([p]);
    // Knocked out in the air.
    (match as unknown as { knockOut(p: unknown, by: string, weapon: number): void }).knockOut(p, 'zone', -1);
    assert.equal(p.alive, false);
    let ticks = 0;
    const drops = () => match.drops.filter((d) => Math.abs(d.x - 30) < 20);
    assert.equal(drops().length, 2);
    while (drops().some((d) => d.y > 0) && ticks < 400) {
      tick(match);
      ticks++;
    }
    return { seconds: ticks * 0.05, spread: Math.abs(drops()[0]!.x - drops()[1]!.x) };
  };
  const normal = fall(false);
  const low = fall(true);
  assert.ok(normal.seconds < 1.5, `${normal.seconds}`);
  assert.ok(low.seconds > normal.seconds * 1.6, `${low.seconds} vs ${normal.seconds}`);
  assert.ok(low.spread > normal.spread + 1, `${low.spread} vs ${normal.spread}`);
});

test('everyone hears a floaty swoop when it starts and a thunk when it ends', () => {
  const match = field('a', 'b');
  match.lowGravityAt = match.playTime + 2;
  const heard: string[] = [];
  let before = match.view();
  run(match, LOW_GRAVITY_LASTS + 5, () => {
    const after = match.view();
    for (const cue of cuesFor(before, after, 'a')) if (cue === 'floaty' || cue === 'thunk') heard.push(cue);
    before = after;
  });
  assert.deepEqual(heard, ['floaty', 'thunk']);
  assert.equal(match.view().lowGravity, null);
});

test('bots hop about and use bounce pads more in low gravity', () => {
  const hops = (low: boolean) => {
    const match = new Match(['a', 'b'], seeded(9));
    match.useMap('suburbs', 21);
    for (const key of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'lowGravityAt', 'chickenAt'] as const) match[key] = Infinity;
    const bots = match.players.map((p, i) => new Bot(p.id, seeded(100 + i)));
    while (match.phase !== 'play') {
      for (const b of bots) b.think(match);
      tick(match);
    }
    // Facing each other, in the open, after their first shots.
    put(match, 0, 0, 0);
    put(match, 1, 0, 25);
    if (low) match.lowGravityAt = 20;
    let airborne = 0;
    let bounces = 0;
    for (let i = 0; i < 20 * 45; i++) {
      for (const b of bots) b.think(match);
      tick(match);
      if (match.playTime < 26) continue;
      airborne += match.players.filter((p) => p.alive && p.y - groundAt(match.arena!, p.x, p.z) > 1).length;
      bounces += match.view().bounces.length;
    }
    return airborne + bounces * 20;
  };
  const normal = hops(false);
  const low = hops(true);
  assert.ok(low > normal, `${low} vs ${normal}`);
});
