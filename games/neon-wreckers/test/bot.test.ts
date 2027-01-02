import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PADS, RIM_RADIUS } from '../src/arena.ts';
import { Bot, levelOf, look, Pack } from '../src/bot.ts';
import type { Level } from '../src/bot.ts';
import { manifest } from '../src/manifest.ts';
import { Match } from '../src/match.ts';
import type { How, State } from '../src/shared.ts';
import { HEALTH, RIM_OVER, TICK_MS } from '../src/tuning.ts';
import { WEAPON_IDS, WEAPONS } from '../src/weapons.ts';
import type { WeaponId } from '../src/weapons.ts';
import { playing, put } from './help.ts';

const DT = TICK_MS / 1000;
/** The same numbers every time. */
function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** One tick of a match full of bots. */
function step(m: Match, bots: Bot[]): void {
  const seen = m.view();
  for (const b of bots) m.drive(b.id, ...b.think(seen), 0);
  m.tick();
}

test('whole games of Hard bots: nobody\'s stuck for long, every weapon gets used and wrecks somebody, and none gets far more than the rest', () => {
  const how: Record<How, number> = { ram: 0, laser: 0, missile: 0, mine: 0, blast: 0, slick: 0, magnet: 0 };
  let flights = 0;
  let repairs = 0;
  let longest = 0;
  const games = 12;
  for (let g = 0; g < games; g++) {
    const random = dice(g * 7919 + 3);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const m = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random, 'hard', new Pack(ids)));
    const slow = new Map<string, number>();
    let seen = 0;
    let all = 0;
    while (!m.finished) {
      const before = new Map(m.cars.map((c) => [c.id, { health: c.health, air: c.air, wrecked: c.wrecked }]));
      step(m, bots);
      for (const w of m.wrecks) {
        if (w.n <= seen) continue;
        seen = w.n;
        all++;
        if (w.by) how[w.how]++;
      }
      if (m.phase !== 'play') continue;
      for (const c of m.cars) {
        const was = before.get(c.id)!;
        assert.ok(Math.hypot(c.x, c.z) < RIM_RADIUS + RIM_OVER + 0.01, `game ${g}: ${c.id} got out`);
        if (c.air > 0.5 && was.air <= 0.5) flights++;
        if (was.wrecked === 0 && c.health > was.health) repairs++;
        const still = c.wrecked === 0 && Math.hypot(c.vx, c.vy, c.vz) < 4 ? (slow.get(c.id) ?? 0) + DT : 0;
        slow.set(c.id, still);
        longest = Math.max(longest, still);
        assert.ok(still < 4, `game ${g}: ${c.id} was stuck at ${c.x}, ${c.y}, ${c.z}`);
      }
    }
    assert.ok(all >= 20 && all < 90, `game ${g} had ${all} wrecks`);
    assert.ok(m.leaders().length > 0 && m.cars.every((c) => c.score >= 0));
  }
  const each = WEAPON_IDS.map((id) => how[id]);
  const sum = each.reduce((a, b) => a + b);
  const say = `${JSON.stringify(how)} over ${games} games`;
  assert.ok(Math.min(...each) > 0, say);
  assert.ok(Math.max(...each) < sum * 0.35, say);
  assert.ok(sum > games * 6, say);
  assert.ok(flights > games * 20, `only ${flights} flights`);
  assert.ok(repairs > games * 4, `only ${repairs} repairs`);
});

test('bots only know what a player could see', () => {
  const m = playing(['a', 'b', 'c']);
  Object.assign(m.car('b')!, { health: 50, weapon: 'missile', uses: 2, turbo: 80 });
  const view = m.view();
  const hidden: State = structuredClone(view);
  Object.assign(hidden.cars[1]!, { health: 35, weapon: 'mine', uses: 1, turbo: 3, score: 9, seen: 5 });
  assert.deepEqual(look(hidden, 'a'), look(view, 'a'));
  // Smoke gives some of it away.
  hidden.cars[1]!.health = 20;
  assert.notDeepEqual(look(hidden, 'a'), look(view, 'a'));
  // A mine that isn't ready yet has no ring round it, and missiles only warn who they're after.
  view.mines = [[1, 'b', 0, 0, 0, false]];
  view.missiles = [[2, 'b', 0, 0, 0, 0, 0, 'c']];
  assert.deepEqual([look(view, 'a')!.dangers.length, look(view, 'a')!.hunted, look(view, 'c')!.hunted], [0, false, true]);
});

/** One bot, with the other car parked somewhere. */
function alone(at: [x: number, z: number, yaw: number], other: [x: number, z: number], seed = 9, level: Level = 'hard') {
  const m = playing(['a', 'b']);
  for (const p of m.pads) Object.assign(p, { holds: null, wait: 999 });
  const a = put(m.car('a')!, ...at);
  const b = put(m.car('b')!, ...other, 0);
  return { m, a, b, bot: new Bot('a', dice(seed), level) };
}
function until(m: Match, bot: Bot, seconds: number, done: () => boolean | void): boolean {
  for (let t = 0; t < seconds; t += DT) {
    step(m, [bot]);
    if (done()) return true;
  }
  return false;
}

test('a hurt bot keeps its distance and goes for a repair kit, past nearer weapons', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { m, a, bot } = alone([100, -30, Math.PI], [20, 30], seed);
    a.health = 20;
    m.pads[3]!.holds = 'laser';
    const kit = PADS.findIndex((p) => Math.abs(Math.hypot(p.x, p.z) - 136) < 1);
    m.pads[kit]!.holds = 'repair';
    assert.ok(until(m, bot, 12, () => a.health > 20), `seed ${seed}: it never got there`);
  }
});

test('bots drive up a ramp to a pad on a raised road', () => {
  for (const pad of [1, 11, 12]) {
    assert.ok(PADS[pad]!.y > 4);
    const { m, a, bot } = alone([70, 40, 0], [-120, -60]);
    m.pads[pad]!.holds = 'missile';
    assert.ok(until(m, bot, 30, () => a.weapon !== null), `it never got to pad ${pad}`);
  }
});

test('bots use every weapon when it makes sense, and not straight away when it doesn\'t', () => {
  const ahead: [number, number] = [20, 134];
  const close: [number, number] = [0, 129];
  const behind: [number, number] = [-28, 134];
  const where: Record<WeaponId, [number, number]> = { laser: ahead, missile: ahead, magnet: ahead, blast: close, mine: behind, slick: behind };
  const far: [number, number] = [110, -60];
  for (const id of WEAPON_IDS) {
    for (const [other, want] of [[where[id], true], [far, false]] as const) {
      const { m, a, b, bot } = alone([-8, 134, Math.PI / 2], other);
      // Facing the same way, so the one behind is following.
      b.yaw = Math.PI / 2;
      b.safe = 0;
      Object.assign(a, { weapon: id, uses: WEAPONS[id].uses });
      const used = until(m, bot, want ? 2.5 : 1, () => a.uses < WEAPONS[id].uses);
      assert.equal(used, want, `${id} with somebody at ${other}`);
    }
  }
});

test('bots aren\'t perfect shots, and Easy ones shoot less', () => {
  const fired = (['easy', 'hard'] as const).map((level) => {
    let shots = 0;
    let hits = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const { m, a, b, bot } = alone([-8, 134, Math.PI / 2], [30, 134], seed * 1_000_003, level);
      Object.assign(a, { weapon: 'laser', uses: WEAPONS.laser.uses });
      until(m, bot, 8, () => {
        shots += WEAPONS.laser.uses - a.uses;
        Object.assign(a, { weapon: 'laser', uses: WEAPONS.laser.uses });
        b.health = HEALTH;
        // Weaving about.
        m.drive('b', Math.sin(m.clock * 2), 1, 0, 1);
      });
      hits += a.landed;
    }
    return { shots, hits };
  });
  const [easy, hard] = fired;
  const say = JSON.stringify(fired);
  assert.ok(hard!.shots > 200 && hard!.hits > hard!.shots * 0.15 && hard!.hits < hard!.shots * 0.85, say);
  assert.ok(easy!.shots > 0 && easy!.shots < hard!.shots * 0.5, say);
});

test('Easy bots wait before using what they\'ve picked up, and then do', () => {
  const waits: number[] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const { m, a, b, bot } = alone([-8, 134, Math.PI / 2], [30, 134], seed * 1_000_003, 'easy');
    let t = 0;
    Object.assign(a, { weapon: 'laser', uses: WEAPONS.laser.uses });
    until(m, bot, 30, () => {
      // Always right in front.
      Object.assign(b, { x: a.x + Math.sin(a.yaw) * 20, z: a.z + Math.cos(a.yaw) * 20, y: a.y, vx: a.vx, vz: a.vz, health: HEALTH });
      if (a.uses < WEAPONS.laser.uses) return true;
      t += DT;
    });
    waits.push(t);
  }
  waits.sort((a, b) => a - b);
  assert.ok(waits[0]! > 1 && waits[10]! < 6, `they used it after ${waits.map((t) => t.toFixed(1)).join(', ')} s`);
});

test('even Easy bots don\'t miss a car that\'s standing still right in front of them', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const { m, a, bot } = alone([-8, 134, Math.PI / 2], [12, 134], seed * 1_000_003, 'easy');
    assert.ok(until(m, bot, 3, () => a.crashes > 0), `seed ${seed} missed it`);
  }
});

test('the lobby can fill the game with bots', () => {
  assert.equal(manifest.bots, true);
  assert.equal(manifest.maxPlayers, 8);
});

test('the host picks how good the bots are, and it\'s Easy unless they say', () => {
  const bots = manifest.options!.find((o) => o.key === 'bots')!;
  assert.deepEqual(bots.choices.map((c) => c.value), ['easy', 'normal', 'hard']);
  assert.deepEqual(bots.choices.map((c) => levelOf(c.value)), ['easy', 'normal', 'hard']);
  assert.deepEqual(['', 'nonsense', undefined].map(levelOf), ['easy', 'easy', 'easy']);
});
