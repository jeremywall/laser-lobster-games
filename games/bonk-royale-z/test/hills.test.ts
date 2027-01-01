import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildArena, BUSH_COUNT, canSee, DISGUISE_COUNT, floorAt, groundAt, HALF, HILLS, INLAND, LOOT_COUNT, MAP_KINDS, padAt, PAD_COUNT, rayHit, seeded, SHORE, slopeAt, steepAt, VEHICLES_ON,
} from '../src/arena.ts';
import type { Arena, Hill } from '../src/arena.ts';
import { shoulderOffset } from '../src/camera.ts';
import { STANDS } from '../src/ground.ts';
import { UFO_HEIGHT } from '../src/invasion.ts';
import { aimSlam, KRAKEN_OUT, KRAKEN_SLAM_HIGH, slamArc } from '../src/kraken.ts';
import type { Tentacle } from '../src/kraken.ts';
import { EYE, findWay, HEIGHT, isGrounded, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { CANNON_FLIGHT, fireCannon, moveCannonball, SHIP_ORBIT } from '../src/pirates.ts';
import type { Ship } from '../src/pirates.ts';
import { RIDE_HEIGHT } from '../src/ride.ts';
import { jumpOut, newSlide, slideAfter, SLIDE_LONGEST, SLIDE_TOP, stepSlide } from '../src/slide.ts';
import { newSprint } from '../src/sprint.ts';
import { isCaught, TSUNAMI_DEPTH } from '../src/tsunami.ts';
import { onGround, stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { Drive, VehicleKind } from '../src/vehicles.ts';

const SEEDS = [1, 77, 1234];
/** More, for what the big hills are like: both maps, from each of these. */
const MANY = Array.from({ length: 10 }, (_, i) => i * 7919 + 5);
const hilly = MANY.flatMap((seed) => (['island', 'forest'] as const).map((kind) => buildArena(kind, seed)));
const nameOf = (a: Arena) => `${a.kind} ${a.seed}`;
const bigOnes = (a: Arena) => a.hills.filter((h) => h.big);
const DEGREES = 180 / Math.PI;

/** An empty map with one hill, `h` high and `r` across, in the middle. */
function oneHill(h = 8, r = 40): Arena {
  const a = buildArena('forest', 5);
  const hill: Hill = { x: 0, z: 0, r, h };
  Object.assign(a, { boxes: [], trees: [], pickups: [], pads: [], hills: [hill], peak: h + 0.5 });
  return a;
}

test('the Island and the Forest have hills, the same every time; the City and the Suburbs stay flat', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of SEEDS) {
      const a = buildArena(kind, seed);
      if (kind === 'city' || kind === 'suburbs') {
        assert.equal(a.hills.length, 0, kind);
        assert.equal(groundAt(a, 10, 10), 0);
        continue;
      }
      assert.equal(a.hills.length, HILLS[kind]!.count, kind);
      assert.deepEqual(buildArena(kind, seed).hills, a.hills, 'built the same from the seed');
      let top = 0;
      for (let x = -HALF; x <= HALF; x += 4) for (let z = -HALF; z <= HALF; z += 4) top = Math.max(top, groundAt(a, x, z));
      assert.ok(top > 4, `${kind} ${seed}: something worth climbing (${top.toFixed(1)})`);
      assert.ok(top < a.peak, 'nothing higher than the peak');
    }
  }
});

test('the beach and the Forest\'s edge stay flat', () => {
  for (const seed of SEEDS) {
    const island = buildArena('island', seed);
    for (let i = 0; i < 360; i++) {
      const angle = (i / 360) * Math.PI * 2;
      for (const out of [INLAND - 7, INLAND, 180, SHORE]) assert.equal(groundAt(island, Math.sin(angle) * out, Math.cos(angle) * out), 0);
    }
    const forest = buildArena('forest', seed);
    for (let at = -HALF; at <= HALF; at += 2) {
      for (const edge of [-HALF + 11, HALF - 11]) {
        assert.equal(groundAt(forest, at, edge), 0);
        assert.equal(groundAt(forest, edge, at), 0);
      }
    }
  }
});

test('everything stands on the ground: boxes, trees, pickups and pads', () => {
  for (const kind of ['island', 'forest'] as const) {
    for (const seed of SEEDS) {
      const a = buildArena(kind, seed);
      let raised = 0;
      for (const b of a.boxes) {
        const y = b.y ?? 0;
        const under = [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].map(([x, z]) => groundAt(a, x!, z!));
        // What leans lies along the ground instead, which lean.test.ts checks.
        if (!b.lean) assert.ok((b.foot ?? y) <= Math.min(...under) + 1e-9, `${kind} ${b.look} doesn't float`);
        assert.ok(Math.max(...under) - Math.min(...under) <= 0.8 + 1e-9, `${kind} ${b.look} isn't too tilted`);
        // A hut or a cabin stands above the ground on its foundation (see drape.test.ts), and everything else on its lowest corner or lower.
        if (!b.lean && STANDS[b.look].way !== 'level') assert.ok(Math.max(...under) - y <= 0.8 + 1e-9, `${kind} ${b.look} isn't buried`);
        assert.ok(b.h > y, 'its top is above its bottom');
        if (y > 1) raised++;
      }
      assert.ok(raised > 5, `${kind} ${seed}: some things stand up on the hills (${raised})`);
      for (const t of a.trees) assert.equal(t.y, groundAt(a, t.x, t.z));
      for (const p of a.pickups) assert.equal(p.y, groundAt(a, p.x, p.z));
      assert.ok(a.pads.length >= 8, `${kind} ${seed}: pads still fit (${a.pads.length})`);
      for (const p of a.pads) {
        assert.equal(p.y, groundAt(a, p.x, p.z));
        assert.equal(padAt(a, p.x, p.z, p.y!), a.pads.indexOf(p), 'standing on it works');
        assert.equal(padAt(a, p.x, p.z, p.y! + 1), -1, 'jumping over it doesn\'t');
      }
      assert.ok(a.boxes.filter((b) => b.look === (kind === 'island' ? 'hut' : 'cabin')).length >= 10, 'still plenty of huts or cabins');
    }
  }
});

test('walking up a hill and back down keeps your feet on the ground the whole way', () => {
  const a = oneHill();
  const b: Body = { x: 0, y: 0, z: -45, vy: 0 };
  b.y = floorAt(a, b.x, b.z, 0);
  for (let i = 0; i < 20 * 10; i++) {
    stepWalk(a, b, 0, 1, 0.05, false);
    assert.ok(isGrounded(a, b), `up, step ${i}`);
    assert.ok(Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9);
  }
  assert.ok(b.z > 40, 'went all the way over');
  for (let i = 0; i < 20 * 10; i++) {
    stepWalk(a, b, 0, -1, 0.05, false);
    assert.ok(isGrounded(a, b), `back, step ${i}`);
  }
  // Jumping still works, and you land back on the slope.
  b.x = 10;
  b.z = 10;
  b.y = groundAt(a, b.x, b.z);
  b.vy = 8.8;
  let landed = false;
  for (let i = 0; i < 40 && !landed; i++) landed = stepWalk(a, b, 1, 0, 0.05, false);
  assert.ok(landed);
  assert.ok(Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9);
});

test('hills stop shots and hide people behind them, but shots over the top get through', () => {
  const a = oneHill(8, 40);
  // Two people either side of the hill, on flat ground, can't see each other.
  assert.ok(!canSee(a, 0, 1.55, -45, 0, 1, 45));
  const reach = rayHit(a, 0, 1.55, -45, 0, 0, 1, 90);
  assert.ok(reach > 5 && reach < 45, `${reach}`);
  assert.ok(Math.abs(1.55 - groundAt(a, 0, -45 + reach)) < 0.05, 'stops where the ray meets the slope');
  // From the top you can see down both sides.
  const top = groundAt(a, 0, 0) + 1.55;
  assert.ok(canSee(a, 0, top, 0, 0, 1, 45));
  assert.ok(canSee(a, 0, top, 0, 0, 1, -45));
  // High enough, a shot goes right over.
  assert.equal(rayHit(a, 0, 12, -45, 0, 0, 1, 90), 90);
  // A shot into the slope stops there.
  const down = rayHit(a, 0, top, 0, 0, -Math.SQRT1_2, Math.SQRT1_2, 100);
  assert.ok(Math.abs(top - down * Math.SQRT1_2 - groundAt(a, 0, down * Math.SQRT1_2)) < 0.05);
  // On flat ground away from the hill, it's the same as ever.
  assert.ok(Math.abs(rayHit(a, 100, 2, 100, 0, -1, 0, 50) - 2) < 1e-9);
});

test('walking round finds the way up a hill rather than around it', () => {
  const a = oneHill(10, 30);
  const b: Body = { x: 0, y: 0, z: -25, vy: 0 };
  b.y = groundAt(a, b.x, b.z);
  const way = findWay(a, b, 0);
  assert.equal(way.heading, 0);
  assert.equal(way.hop, false);
});

test('the tsunami can\'t catch anyone high up a hill', () => {
  const a = oneHill(8, 40);
  const high = { x: 0, y: groundAt(a, 0, 20), z: 20 };
  assert.ok(high.y >= TSUNAMI_DEPTH);
  assert.ok(!isCaught(0, 20, high));
  const low = { x: 0, y: groundAt(a, 0, 39), z: 39 };
  assert.ok(isCaught(0, 39, low));
});

// --- The big ones ---

test('some hills are big, with one clearly the tallest, and none is too steep', () => {
  for (const a of hilly) {
    const big = bigOnes(a).map((h) => h.h);
    assert.equal(a.hills.length, HILLS[a.kind]!.count, nameOf(a));
    assert.equal(big.length, a.kind === 'island' ? 3 : 5, nameOf(a));
    const [first, second] = [...big].sort((x, y) => y - x);
    assert.ok(first! >= 21.5 && first! <= 25.5, `${nameOf(a)}: the tallest is ${first!.toFixed(1)}`);
    assert.ok(Math.min(...big) >= 14.5 && second! <= 19 && first! - second! >= 3, `${nameOf(a)}: ${big.map((h) => h.toFixed(1)).join(', ')}`);
    for (const h of a.hills) if (!h.big) assert.ok(h.h < 11.1, 'the rest are as they were');
    let steepest = 0;
    let climb = 0;
    for (let x = -HALF + 1; x < HALF; x += 1.5) {
      for (let z = -HALF + 1; z < HALF; z += 1.5) {
        steepest = Math.max(steepest, Math.hypot(...slopeAt(a, x, z, 0.5)));
        climb = Math.max(climb, groundAt(a, x, z));
      }
    }
    assert.ok(Math.atan(steepest) * DEGREES < 36.5, `${nameOf(a)}: ${(Math.atan(steepest) * DEGREES).toFixed(1)} degrees`);
    assert.ok(Math.atan(steepest) * DEGREES > 28, `${nameOf(a)}: but steep enough to stand out`);
    assert.ok(climb < a.peak && climb <= first! + 4, 'and they don\'t pile up into one mountain');
  }
});

test('big hills aren\'t just round: ridges and gullies run down them', () => {
  let folds = 0;
  let hills = 0;
  for (const a of hilly) {
    for (const h of bigOnes(a)) {
      hills++;
      // All the way round, partway down, the ground goes up and down.
      let most = 0;
      for (const out of [0.35, 0.42, 0.5]) {
        const ring = Array.from({ length: 90 }, (_, i) => (i / 45) * Math.PI).map((angle) => groundAt({ hills: [h] }, h.x + Math.sin(angle) * h.r * out, h.z + Math.cos(angle) * h.r * out));
        most = Math.max(most, Math.max(...ring) - Math.min(...ring));
        if (out === 0.42) folds += ring.filter((y, i) => y > ring[(i + 89) % 90]! && y >= ring[(i + 1) % 90]!).length;
      }
      assert.ok(most > 2.5, `${nameOf(a)}: a ridge at least this far above a gully (${most.toFixed(1)})`);
    }
  }
  assert.ok(folds / hills >= 3, `${(folds / hills).toFixed(1)} ridges a hill`);
});

test('the server and a browser whose sums come out a hair different still agree on the ground exactly', () => {
  const [sin, cos] = [Math.sin, Math.cos];
  try {
    // One browser's Math.sin and Math.cos can differ from another's in the last place.
    Math.sin = (n) => sin(n) * (1 + Number.EPSILON);
    Math.cos = (n) => cos(n) * (1 - Number.EPSILON);
    for (const a of hilly.slice(0, 6)) assert.deepEqual(buildArena(a.kind, a.seed).hills, a.hills, nameOf(a));
  } finally {
    [Math.sin, Math.cos] = [sin, cos];
  }
});

/** Walks someone toward a spot like a bot does, round whatever's in the way. True if they get within `near` of it in time. */
function walksTo(a: Arena, from: { x: number; z: number }, to: { x: number; z: number }, near: number, seconds: number): boolean {
  const b: Body = { ...from, y: groundAt(a, from.x, from.z), vy: 0 };
  for (let i = 0; i < seconds * 20; i++) {
    if (Math.hypot(b.x - to.x, b.z - to.z) < near) return true;
    const way = findWay(a, b, Math.atan2(to.x - b.x, to.z - b.z));
    if (way.hop && isGrounded(a, b)) b.vy = 8.8;
    stepWalk(a, b, Math.sin(way.heading), Math.cos(way.heading), 0.05, false);
  }
  return false;
}

test('anyone can walk up every big hill, and back off it from anywhere on it', () => {
  const random = seeded(3);
  for (const a of hilly) {
    for (const h of bigOnes(a)) {
      const ways = Array.from({ length: 12 }, (_, i) => (i / 6) * Math.PI).filter((angle) => (
        walksTo(a, { x: h.x + Math.sin(angle) * h.r, z: h.z + Math.cos(angle) * h.r }, h, 3, 20)
      ));
      assert.ok(ways.length >= 6, `${nameOf(a)}: ${ways.length} of 12 ways up`);
      for (let i = 0; i < 12; i++) {
        const [angle, out] = [random() * Math.PI * 2, Math.sqrt(random()) * h.r * 0.8];
        const from = { x: h.x + Math.sin(angle) * out, z: h.z + Math.cos(angle) * out };
        if (rayHit(a, from.x, 99, from.z, 0, -1, 0, 99, false) < 99 || floorAt(a, from.x, from.z, 99) > groundAt(a, from.x, from.z)) continue;
        const down = [0, 1, -1, 2, -2, 3].some((turn) => walksTo(a, from, { x: h.x + Math.sin(angle + turn) * h.r, z: h.z + Math.cos(angle + turn) * h.r }, 6, 25));
        assert.ok(down, `${nameOf(a)}: stuck at ${from.x.toFixed(1)}, ${from.z.toFixed(1)}`);
      }
    }
  }
});

test('nothing is left out for the big hills, and nothing floats, is buried or hangs off a steep side', () => {
  for (const a of hilly) {
    const count = (look: string) => a.boxes.filter((b) => b.look === look).length;
    const want = a.kind === 'island' ? { hut: 24, rock: 105, crate: 60, tower: 1 } : { cabin: 16, rock: 150, log: 75, crate: 45 };
    for (const [look, n] of Object.entries(want)) assert.equal(count(look), n, `${nameOf(a)}: ${look}`);
    assert.equal(a.trees.length, a.kind === 'island' ? 450 : 1100, nameOf(a));
    assert.equal(a.bushes.length, a.kind === 'island' ? 0 : BUSH_COUNT, nameOf(a));
    assert.equal(a.pickups.length, 160 + 50 + 20 + DISGUISE_COUNT + 45, nameOf(a));
    assert.equal(a.pads.length, PAD_COUNT, nameOf(a));
    assert.equal(a.loot.length, LOOT_COUNT, nameOf(a));
    assert.equal(a.vehicles.length, Object.values(VEHICLES_ON[a.kind]).reduce((x, y) => x + y), nameOf(a));
    for (const b of a.boxes) {
      const under = [b.x0, (b.x0 + b.x1) / 2, b.x1].flatMap((x) => [b.z0, (b.z0 + b.z1) / 2, b.z1].map((z) => groundAt(a, x, z)));
      assert.ok((b.foot ?? b.y!) - Math.min(...under) < 0.6, `${nameOf(a)}: a ${b.look} floats`);
      assert.ok(b.h - Math.max(...under) > 0.2, `${nameOf(a)}: a ${b.look} is buried`);
    }
    for (const t of [...a.trees, ...a.bushes]) assert.ok(steepAt(a, t.x, t.z) <= 0.5);
    for (const t of a.pickups) assert.ok(steepAt(a, t.x, t.z) <= 0.45);
    for (const t of [...a.pickups, ...a.loot, ...a.vehicles, ...a.pads, ...a.trees]) assert.equal(t.y, groundAt(a, t.x, t.z));
  }
});

test('no shot gets through a ridge or a gully\'s side, and none stops short of one', () => {
  const random = seeded(8);
  let stopped = 0;
  for (const a of hilly.slice(0, 8)) {
    const bare = { ...a, boxes: [], trees: [] };
    for (const h of bigOnes(a)) {
      for (let i = 0; i < 120; i++) {
        const [angle, out] = [random() * Math.PI * 2, Math.sqrt(random()) * (h.r + 20)];
        const [x, z] = [h.x + Math.sin(angle) * out, h.z + Math.cos(angle) * out];
        const y = groundAt(a, x, z) + 0.3 + random() * 6;
        const [yaw, pitch] = [random() * Math.PI * 2, (random() - 0.6) * 0.9];
        const [dx, dy, dz] = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
        const reach = rayHit(bare, x, y, z, dx, dy, dz, 90);
        const over = (t: number) => y + dy * t - groundAt(a, x + dx * t, z + dz * t);
        // Looked at every few centimeters, it's never more than a graze under the ground on the way.
        for (let t = 0; t < reach; t += 0.06) assert.ok(over(t) > -0.12, `${nameOf(a)}: ${(-over(t)).toFixed(2)} under the ground`);
        if (reach === 90) continue;
        stopped++;
        assert.ok(Math.abs(over(reach)) < 0.05, `${nameOf(a)}: stopped ${over(reach).toFixed(2)} off the ground`);
      }
    }
  }
  assert.ok(stopped > 800, `${stopped}`);
});

test('someone behind a big hill can\'t be seen or shot, and its top looks out over the rest', () => {
  for (const a of hilly) {
    const bare = { ...a, boxes: [], trees: [] };
    const top = bigOnes(a).reduce((x, y) => (y.h > x.h ? y : x));
    let hidden = 0;
    for (let i = 0; i < 12; i++) {
      const [sin, cos] = [Math.sin((i / 6) * Math.PI) * top.r * 0.7, Math.cos((i / 6) * Math.PI) * top.r * 0.7];
      const [one, two] = [[top.x + sin, top.z + cos], [top.x - sin, top.z - cos]] as const;
      if (!canSee(bare, one[0], groundAt(a, ...one) + EYE, one[1], two[0], groundAt(a, ...two) + HEIGHT, two[1])) hidden++;
    }
    assert.equal(hidden, 12, nameOf(a));
  }
});

test('the camera behind you is never in the ground on a steep side', () => {
  const random = seeded(4);
  for (const a of hilly.slice(0, 8)) {
    const bare = { ...a, boxes: [], trees: [] };
    for (const h of bigOnes(a)) {
      for (let i = 0; i < 60; i++) {
        const [angle, out] = [random() * Math.PI * 2, random() * h.r];
        const [x, z] = [h.x + Math.sin(angle) * out, h.z + Math.cos(angle) * out];
        const y = groundAt(a, x, z) + EYE;
        const [ox, oy, oz] = shoulderOffset(random() * Math.PI * 2, (random() - 0.5) * 2);
        const long = Math.hypot(ox, oy, oz);
        // As the client does: as far out as there's room for.
        const room = rayHit(bare, x, y, z, ox / long, oy / long, oz / long, long + 0.3);
        const back = Math.max(0.2, Math.min(long, room - 0.3)) / long;
        assert.ok(y + oy * back > groundAt(a, x + ox * back, z + oz * back) + 0.05, nameOf(a));
      }
    }
  }
});

test('a slide down a big hill is fast and long, stays on the ground, and ends', () => {
  let longest = 0;
  for (const a of hilly.slice(0, 8)) {
    const bare = { ...a, boxes: [], trees: [] };
    for (const h of bigOnes(a)) {
      for (const angle of [0, 1.5, 3, 4.5]) {
        const b: Body = { x: h.x + Math.sin(angle) * 6, y: 0, z: h.z + Math.cos(angle) * 6, vy: 0 };
        b.y = groundAt(a, b.x, b.z);
        const [slide, sprint] = [newSlide(), { ...newSprint(), on: true }];
        const [x0, z0] = [b.x, b.z];
        let time = 0;
        for (let i = 0; i < 20 * 8; i++) {
          const move = stepSlide(slide, sprint, { crouch: true, blocked: false, grounded: true, move: [Math.sin(angle), Math.cos(angle)] }, 0.05);
          if (!move || !slide.on) break;
          time += 0.05;
          const [x, y, z] = [b.x, b.y, b.z];
          for (let k = 0; k < 3; k++) stepWalk(bare, b, move[0], move[1], 0.05 / 3, false);
          assert.ok(isGrounded(bare, b), 'it never flies off');
          slideAfter(slide, Math.hypot(b.x - x, b.z - z), b.y - y, true, 0.05);
          assert.ok(slide.speed <= SLIDE_TOP);
        }
        assert.ok(!slide.on && time <= SLIDE_LONGEST + 0.1, `${time}`);
        longest = Math.max(longest, Math.hypot(b.x - x0, b.z - z0));
      }
    }
  }
  assert.ok(longest > 60 && longest < 95, `${longest}`);
  // Jumping out of one still works.
  const slide = { ...newSlide(), on: true, speed: SLIDE_TOP };
  jumpOut(slide);
  assert.equal(slide.carry, SLIDE_TOP);
});

test('every vehicle drives up a big hill and down the other side, on its wheels', () => {
  const a = hilly.find((o) => o.kind === 'forest')!;
  const bare = { ...a, boxes: [], trees: [], pads: [] };
  const h = bigOnes(a)[0]!;
  for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
    const d: Drive = { x: h.x, y: 0, z: h.z - h.r, yaw: 0, vx: 0, vy: 0, vz: 0 };
    d.y = groundAt(a, d.x, d.z);
    let top = 0;
    let air = 0;
    for (let i = 0; i < 20 * 30 && d.z < h.z + h.r; i++) {
      // Straight over the top, whatever it does by itself.
      stepDrive(bare, d, kind, Math.max(-1, Math.min(1, Math.atan2(Math.sin(d.yaw - Math.atan2(h.x - d.x, 30)), Math.cos(d.yaw - Math.atan2(h.x - d.x, 30))) * 2)), 1, 0.05);
      top = Math.max(top, d.y);
      air = onGround(bare, d) ? 0 : air + 1;
      assert.ok(air < 12, `the ${kind} flies off`);
      assert.ok(d.y > groundAt(a, d.x, d.z) - 0.01);
    }
    assert.ok(d.z >= h.z + h.r, `the ${kind} got over it`);
    assert.ok(top > h.h - 4, `the ${kind} went up it (${top.toFixed(1)})`);
  }
});

test('nothing that flies goes through a hilltop: the pigeon, UFOs, cannonballs and the kraken', () => {
  const random = seeded(12);
  for (const a of hilly) {
    assert.ok(a.peak + 10 < UFO_HEIGHT && a.peak + 30 < RIDE_HEIGHT);
    if (a.kind !== 'island') continue;
    for (let i = 0; i < 150; i++) {
      const [turn, angle, out] = [random() * Math.PI * 2, random() * Math.PI * 2, Math.sqrt(random()) * (SHORE - 4)];
      const [x, z] = [Math.sin(angle) * out, Math.cos(angle) * out];
      const ball = fireCannon(1, { x: Math.sin(turn) * SHIP_ORBIT, z: Math.cos(turn) * SHIP_ORBIT } as Ship, { x, y: groundAt(a, x, z), z }, 0);
      for (let t = 0; t < CANNON_FLIGHT; t += 0.02) {
        moveCannonball(ball, t);
        assert.ok(ball.y >= groundAt(a, ball.x, ball.z) - 0.05, `${nameOf(a)}: a cannonball went through a hill`);
      }
      // A tentacle comes down over the hills, onto low ground.
      const root = { x: Math.sin(turn) * KRAKEN_OUT, z: Math.cos(turn) * KRAKEN_OUT };
      const spot = aimSlam(a, root as Tentacle, [], random);
      const ty = groundAt(a, spot.x, spot.z);
      assert.ok(ty < KRAKEN_SLAM_HIGH + 1.5, `${nameOf(a)}: a slam ${ty.toFixed(1)} up a hill`);
      const { mid, tip } = slamArc({ ...root, tx: spot.x, tz: spot.z, ty });
      for (let s = 0; s < 1; s += 0.02) {
        const [px, py, pz] = [0, 1, 2].map((k) => (1 - s) ** 2 * [root.x, -1.6, root.z][k]! + 2 * (1 - s) * s * mid[k]! + s * s * tip[k]!) as [number, number, number];
        assert.ok(py >= groundAt(a, px, pz) - 1.7, `${nameOf(a)}: a tentacle goes through a hill`);
      }
    }
  }
});

test('high ground keeps you out of the tsunami, and most of the Island still isn\'t high ground', () => {
  for (const a of hilly) {
    if (a.kind !== 'island') continue;
    let [dry, all] = [0, 0];
    for (let x = -SHORE; x <= SHORE; x += 4) {
      for (let z = -SHORE; z <= SHORE; z += 4) {
        if (Math.hypot(x, z) > SHORE) continue;
        all++;
        if (groundAt(a, x, z) >= TSUNAMI_DEPTH) dry++;
      }
    }
    assert.ok(dry / all > 0.1 && dry / all < 0.3, `${nameOf(a)}: ${((100 * dry) / all).toFixed(0)}% stays dry`);
  }
});
