import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena, canSee, crownRadius, crownTop, floorAt, trunkHeight } from '../src/arena.ts';
import type { Arena, Tree } from '../src/arena.ts';
import { dropChicken, moveChicken } from '../src/chickens.ts';
import { moveGnome } from '../src/gnomes.ts';
import type { Gnome } from '../src/gnomes.ts';
import { Match } from '../src/match.ts';
import { EYE, findWay, isGrounded, JUMP, stepFlight, stepWalk } from '../src/physics.ts';
import type { Body, Flight } from '../src/physics.ts';

const KINDS: Tree['kind'][] = ['pine', 'round', 'palm'];

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** An empty, flat field with one tree in the middle. */
function treeField(kind: Tree['kind'], size = 1): { a: Arena; tree: Tree } {
  const a = buildArena('forest', 1);
  const tree: Tree = { x: 0, z: 0, y: 0, size, kind };
  Object.assign(a, { boxes: [], hills: [], valleys: [], pads: [], trees: [tree] });
  return { a, tree };
}

/** Glides down from high above (x, z) until it lands, and returns the flight. */
function glideDown(a: Arena, b: Body): Flight {
  const f: Flight = { gliding: true, rising: false, padReady: 0 };
  for (let i = 0; i < 400 && f.gliding; i++) stepFlight(a, b, f, 0, 0, 0.05, i * 0.05, true);
  return f;
}

test('every kind of tree has a flat top above its trunk, bigger for bigger trees', () => {
  for (const kind of KINDS) {
    const small = { kind, size: 1 };
    const big = { kind, size: 1.4 };
    assert.ok(crownTop(small) > trunkHeight(small), `${kind}: the top is above the trunk`);
    assert.ok(crownTop(big) > crownTop(small) && crownRadius(big) > crownRadius(small), `${kind}: scales with size`);
  }
});

test('gliding down onto a tree lands you on its top, and packs the parachute away', () => {
  for (const kind of KINDS) {
    for (const size of [1, 1.4]) {
      const { a, tree } = treeField(kind, size);
      const b = { x: 0.3, y: 30, z: -0.2, vy: 0 };
      const f = glideDown(a, b);
      assert.equal(f.gliding, false, `${kind} ${size}: landed`);
      assert.ok(Math.abs(b.y - crownTop(tree)) < 1e-6, `${kind} ${size}: on the top at ${b.y}, not ${crownTop(tree)}`);
      assert.ok(isGrounded(a, b, true), `${kind} ${size}: standing`);
      // And stays there.
      for (let i = 0; i < 40; i++) stepFlight(a, b, f, 0, 0, 0.05, 20 + i * 0.05, true);
      assert.ok(Math.abs(b.y - crownTop(tree)) < 1e-6, `${kind} ${size}: still up there`);
    }
  }
});

test('falling onto a tree top stops on it too, without a parachute', () => {
  for (const kind of KINDS) {
    const { a, tree } = treeField(kind);
    const b = { x: 0, y: 25, z: 0.5, vy: 0 };
    for (let i = 0; i < 100; i++) stepWalk(a, b, 0, 0, 0.05, false, 1, true);
    assert.ok(Math.abs(b.y - crownTop(tree)) < 1e-6, `${kind}: on the top`);
  }
});

test('walking past the edge of the top drops you to the ground', () => {
  for (const kind of KINDS) {
    const { a, tree } = treeField(kind);
    const b = { x: 0, y: 30, z: 0, vy: 0 };
    const f = glideDown(a, b);
    let t = 20;
    // Walk out until the middle passes the edge: still up there just inside it.
    while (b.x + 0.45 < crownRadius(tree)) {
      stepFlight(a, b, f, 1, 0, 0.05, (t += 0.05), true);
      assert.ok(Math.abs(b.y - crownTop(tree)) < 1e-6, `${kind}: still on top at x=${b.x}`);
    }
    for (let i = 0; i < 60; i++) stepFlight(a, b, f, 1, 0, 0.05, (t += 0.05), true);
    assert.ok(b.x > crownRadius(tree));
    assert.equal(b.y, 0, `${kind}: fell to the ground`);
  }
});

test('walking into a tree or jumping beside it never lifts you onto it', () => {
  for (const kind of KINDS) {
    const { a } = treeField(kind);
    const b = { x: -5, y: 0, z: 0, vy: 0 };
    const f: Flight = { gliding: false, rising: false, padReady: 0 };
    let t = 0;
    for (let i = 0; i < 80; i++) {
      if (isGrounded(a, b, true)) b.vy = JUMP;
      stepFlight(a, b, f, 1, 0, 0.05, (t += 0.05), true);
      assert.ok(b.y < 2, `${kind}: only ever hopping, at ${b.y}`);
    }
    // Stopped by the trunk, on the ground.
    for (let i = 0; i < 40; i++) stepFlight(a, b, f, 1, 0, 0.05, (t += 0.05), true);
    assert.equal(b.y, 0);
    assert.ok(b.x < 0, `${kind}: the trunk stops you`);
  }
});

test('chickens, gnomes and aliens fall straight through the leaves to the ground', () => {
  for (const kind of KINDS) {
    const { a } = treeField(kind);
    assert.equal(floorAt(a, 0, 0, 20), 0, `${kind}: not a floor for anything but people`);
    const chicken = dropChicken(a, { x: 0, z: 0, r: 100 }, [], 1, 0, 0, seeded(1));
    Object.assign(chicken, { x: 0.5, z: 0, y: 20, vy: -5, mode: 0 });
    for (let i = 0; i < 200 && chicken.mode === 0; i++) moveChicken(a, chicken, [], i * 0.05, seeded(2));
    assert.equal(chicken.y, 0, `${kind}: the chicken is on the ground`);
    const gnome: Gnome = {
      id: 0, x: 0.5, y: 20, z: 0, vy: 0, yaw: 0, mode: 0, hp: 1, since: 0, heading: null, nextThought: Infinity, past: [],
    };
    for (let i = 0; i < 100; i++) moveGnome(a, gnome, [], 0);
    assert.equal(gnome.y, 0, `${kind}: the gnome is on the ground`);
    const alien = { x: 0.5, y: 20, z: 0, vy: 0 };
    for (let i = 0; i < 100; i++) stepWalk(a, alien, 0, 0, 0.05, false);
    assert.equal(alien.y, 0, `${kind}: walking things without crowns are on the ground`);
  }
});

test('loot dropped onto a tree keeps falling to the ground, where people can reach it', () => {
  const match = new Match(['a'], seeded(3));
  match.useMap('forest', 4);
  const arena = match.arena!;
  Object.assign(arena, { boxes: [], hills: [], valleys: [], pads: [], trees: [{ x: 0, z: 0, y: 0, size: 1, kind: 'round' }] });
  while (match.phase !== 'play') match.tick();
  match.drops.push({ id: 999, kind: 'health', x: 0.2, y: 20, z: 0, vx: 0, vy: 0, vz: 0, until: Infinity });
  for (let i = 0; i < 100; i++) match.tick();
  const drop = match.drops.find((d) => d.id === 999)!;
  assert.equal(drop.y, 0);
});

test('someone standing on a tree top can be seen, and a bot up there can find its way off', () => {
  for (const kind of KINDS) {
    const { a, tree } = treeField(kind);
    const top = crownTop(tree);
    for (const [x, z] of [[8, 0], [0, -12], [-5, 5]] as const) {
      assert.ok(canSee(a, x, EYE, z, 0.3, top + 1, 0), `${kind}: seen from (${x}, ${z})`);
      assert.ok(canSee(a, 0.3, top + EYE, 0, x, 1, z), `${kind}: sees down to (${x}, ${z})`);
    }
    const me = { x: 0, y: top, z: 0, vy: 0 };
    for (const heading of [0, 1, 2, 3, 4, 5]) assert.equal(findWay(a, me, heading).heading, heading, `${kind}: walks straight off at ${heading}`);
  }
});

test('on every map with trees, a glide onto one lands on its top', () => {
  for (const kind of ['forest', 'suburbs', 'city', 'island', 'neon'] as const) {
    let landed = 0;
    const a = buildArena(kind, 3);
    assert.ok(a.trees.length > 0, `${kind} has trees`);
    for (const tree of a.trees.slice(0, 10)) {
      const b = { x: tree.x + 0.2, y: tree.y + 30, z: tree.z, vy: 0 };
      glideDown(a, b);
      // Unless a roof or a taller tree is in the way, you land on the top you aimed for.
      if (Math.abs(b.y - (tree.y + crownTop(tree))) < 1e-6) landed++;
    }
    assert.ok(landed >= Math.min(8, a.trees.length - 2), `${kind}: ${landed} of 10 landed`);
  }
});
