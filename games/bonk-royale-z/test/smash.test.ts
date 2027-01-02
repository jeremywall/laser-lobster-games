import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, canSee, crownTop, floorAt, groundAt, isInside, MAP_KINDS, pushOut, rayHit, seeded, trunkHeight } from '../src/arena.ts';
import type { Arena, Box, MapKind, Tree } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { DISGUISES } from '../src/disguise.ts';
import { Match } from '../src/match.ts';
import { findWay } from '../src/physics.ts';
import { LEVELS } from '../src/quality.ts';
import { createRubble, FALL_SECONDS, PIECES_AT, PIECES_MOST } from '../src/rubble.ts';
import { createScorches } from '../src/scorches.ts';
import { sideOf } from '../src/scorch.ts';
import { Self } from '../src/self.ts';
import { BLAST_RADIUS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { BIG_TREE, blastThings, idOf, isGone, middleOf, packIds, packSinged, rocketsFor, ruin, thingCount, thingOf, unpackIds, unpackSinged, yawOf } from '../src/smash.ts';
import type { Singed } from '../src/smash.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import { giveGuns } from './guns.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const LEVEL_NAMES = ['low', 'medium', 'high'] as const;
const EVENTS = ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'discoAt', 'lowGravityAt', 'nightAt', 'mushroomAt'] as const;

/** A fight on a real map with no surprises, and everyone well out of the way until a test moves them. */
function fight(kind: MapKind, ids = ['a', 'b'], seed = 5) {
  const match = new Match(ids, seeded(1));
  match.useMap(kind, seed);
  for (const at of EVENTS) match[at] = Infinity;
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players, 'rpg');
  match.players.forEach((p, i) => Object.assign(p, { x: -205 + i * 2, z: -205, y: 300, vy: 0, gliding: false, dropping: false, past: [] }));
  return match;
}
/** Sets a rocket off right here, having come this way. */
function blast(match: Match, x: number, y: number, z: number, way: [number, number, number] = [0, -1, 0], owner = 'a') {
  match.rockets.push({ id: 9000, owner, x, y, z, vx: way[0] * 45, vy: way[1] * 45, vz: way[2] * 45, until: match.now });
  match.tick();
  assert.equal(match.rockets.length, 0);
}
const middle = (b: Box) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2] as const;
const built = (a: Arena) => a.wreck ?? a;
/** Ids of everything on a map that can break and that this is true of. */
const breakables = (a: Arena, is: (kind: string, thing: Box | Tree | { x: number; z: number }) => boolean) => Array.from({ length: thingCount(a) }, (_, id) => thingOf(a, id)).filter((t) => {
  const list = { box: built(a).boxes, tree: built(a).trees, bush: a.bushes, trashcan: a.trashcans, gnome: a.gnomes }[t.kind];
  return is(t.kind, list[t.index]!);
}).map((t) => t.id);
const ofLook = (a: Arena, look: string) => breakables(a, (kind, b) => kind === 'box' && (b as Box).look === look);
/** Sets a rocket off just over the top of something. */
function hit(match: Match, id: number) {
  const a = match.arena!;
  const { kind, index } = thingOf(a, id);
  const { x, z } = middleOf(a, id);
  const box = kind === 'box' ? built(a).boxes[index]! : null;
  if (kind === 'tree') return blast(match, x + 0.8, groundAt(a, x, z) + 1.5, z, [-1, 0, 0]);
  blast(match, x, box ? Math.max(box.h, box.lean?.top ?? box.h, box.roof?.top ?? box.h) + 0.3 : groundAt(a, x, z) + 1.4, z);
}

test('small things and small trees take one rocket, big trees two, and the rest never breaks', () => {
  const seen = new Map<string, number>();
  for (const kind of MAP_KINDS) {
    const match = fight(kind);
    const a = match.arena!;
    for (const look of ['crate', 'fence', 'hedge', 'bench', 'shed', 'log', 'rock', 'fountain', 'car', 'tower', 'building', 'house', 'hut', 'cabin']) {
      const never = ['rock', 'fountain', 'car', 'tower', 'building', 'house', 'hut', 'cabin'].includes(look);
      for (const id of ofLook(a, look).slice(0, 6)) {
        // An earlier one may have got it already.
        if (isGone(a, id)) continue;
        for (let i = 0; i < (never ? 4 : 1); i++) hit(match, id);
        assert.equal(isGone(a, id), !never, `${kind}: ${look} ${id}`);
        seen.set(look, 1);
      }
    }
    for (const thing of ['bush', 'trashcan', 'gnome']) for (const id of breakables(a, (k) => k === thing).slice(0, 6)) {
      hit(match, id);
      assert.ok(isGone(a, id), `${kind}: ${thing} ${id}`);
      seen.set(thing, 1);
    }
    for (const big of [false, true]) {
      for (const id of breakables(a, (k, t) => k === 'tree' && (t as Tree).size >= BIG_TREE === big).slice(0, 12)) {
        if (isGone(a, id) || a.wreck?.leans.has(id - a.wreck.boxes.length)) continue;
        hit(match, id);
        assert.equal(isGone(a, id), !big, `${kind}: a tree`);
        if (!big) continue;
        const was = middleOf(a, id);
        const tree = a.trees.find((t) => t.x === was.x && t.z === was.z)!;
        assert.ok(tree.lean && tree.lean[0] < -0.1, 'it leans away from the blast, and still stands');
        hit(match, id);
        assert.ok(isGone(a, id));
        assert.ok(!match.view('a').singed.length || !unpackSinged(match.view('a').singed).some(([n]) => n === id));
        seen.set('big tree', 1);
      }
    }
  }
  assert.equal(seen.size, 18, [...seen.keys()].join());
});

test('only within the blast, and never through a wall', () => {
  const match = fight('city');
  const crate = (x: number, z: number): Box => ({ x0: x - 0.75, x1: x + 0.75, z0: z - 0.75, z1: z + 0.75, h: 1.5, y: 0, look: 'crate', tint: 0 });
  const wall: Box = { x0: -0.5, x1: 0.5, z0: -6, z1: 6, h: 8, y: 0, look: 'building', tint: 0 };
  const tree: Tree = { x: 3, z: 3, y: 0, size: 1, kind: 'round' };
  Object.assign(match.arena!, { hills: [], boxes: [wall, crate(3, 0), crate(-3, 0), crate(-2 - BLAST_RADIUS - 0.5, 0), crate(-2 - BLAST_RADIUS - 1.2, 3)], trees: [tree], bushes: [{ x: 2, z: -2, yaw: 0 }, { x: -2, z: -2, yaw: 0 }], trashcans: [], gnomes: [], vehicles: [] });
  match.vehicles = [];
  // Against the near side of the wall.
  blast(match, -0.6, 1, 0, [1, 0, 0]);
  assert.deepEqual(unpackIds(match.view('a').smashed), [2, 7], 'the crate and the bush on this side, and nothing behind the wall');
  blast(match, -2, 1, 0);
  assert.deepEqual(unpackIds(match.view('a').smashed).sort(), [2, 3, 7], 'and one whose nearest side is just in reach, but not the one past it');
  assert.equal(match.arena!.boxes.length, 3);
  // Nor round a corner of the same crate that stops a person being hurt.
  const a = { ...buildArena('city', 5), hills: [], boxes: [crate(0, 0), crate(2, 0), crate(4.2, 0)], trees: [], bushes: [], trashcans: [], gnomes: [] };
  assert.deepEqual(blastThings(a, { x: -0.8, y: 0.7, z: 0 }, [-1.1, 0.8, 0], BLAST_RADIUS, () => 0).gone, [0], 'a crate shelters the one right behind it');
});

test('only rockets do it: not cannonballs, eggs or other guns', () => {
  const match = fight('island');
  const a = match.arena!;
  const at = middle(a.boxes[ofLook(a, 'crate')[0]!]!);
  (match as unknown as { crack(egg: { x: number; y: number; z: number }): void }).crack({ x: at[0], y: groundAt(a, ...at) + 1.6, z: at[1] });
  for (const weapon of ['smg', 'shotgun', 'sniper'] as const) {
    giveGuns(match.players, weapon);
    const p = match.players[0]!;
    Object.assign(p, { x: at[0], z: at[1] + 4, y: groundAt(a, at[0], at[1] + 4), yaw: Math.PI, pitch: -0.1 });
    for (let i = 0; i < 40; i++) {
      match.input('a', [0, 0], [Math.PI, -0.1], true, i, 0);
      match.tick();
    }
  }
  assert.equal(match.view('a').smashed + match.view('a').singed, '');
  match.pirateAt = match.playTime;
  for (let i = 0; i < 1200; i++) {
    match.players.forEach((p) => { p.hp = 100; });
    match.tick();
  }
  assert.equal(match.view('a').smashed + match.view('a').singed, '', 'and a whole minute of cannonballs');
});

/** A browser's own copy of a match's map, drawn or not. */
function browser(match: Match, level: 'low' | 'medium' | 'high' = 'low') {
  const arena = buildArena(match.arena!.kind, match.arena!.seed);
  const world = createWorld(arena, LEVELS[level]);
  const scene = new THREE.Scene();
  return { arena, world, rubble: createRubble(scene, level), scene };
}
const quiet = (s: State) => ({ smashed: s.smashed, singed: s.singed, booms: s.booms });

/** Sets off this many rockets all over a map, right beside things that break. */
function wreckIt(match: Match, rockets: number, seed = 3, each: () => void = () => {}) {
  const random = seeded(seed);
  const a = match.arena!;
  const ids = Array.from({ length: thingCount(a) }, (_, id) => id).filter((id) => rocketsFor(a, thingOf(a, id)) > 0);
  for (let i = 0; i < rockets; i++) {
    hit(match, ids[Math.floor(random() * ids.length)]!);
    each();
  }
}

test('every browser has the same map as the server, all the way through, and so does one that comes back', () => {
  for (const kind of MAP_KINDS) {
    const match = fight(kind);
    const { arena, rubble, world } = browser(match);
    rubble.show(quiet(match.view('a')), arena, world);
    wreckIt(match, 60, 3, () => {
      rubble.show(quiet(match.view('a')), arena, world);
      rubble.update(0.05);
      assert.deepEqual(arena.boxes, match.arena!.boxes);
      assert.deepEqual(arena.trees, match.arena!.trees);
    });
    assert.ok(match.arena!.wreck!.gone.size > 40, `${match.arena!.wreck!.gone.size}`);
    const back = browser(match);
    const { heard } = back.rubble.show(quiet(match.view('b')), back.arena, back.world);
    assert.deepEqual([back.arena.boxes, back.arena.trees], [match.arena!.boxes, match.arena!.trees]);
    assert.deepEqual([...back.arena.wreck!.gone].sort(), [...match.arena!.wreck!.gone].sort());
    assert.deepEqual([back.rubble.counts().pieces, back.rubble.counts().falling, heard.breaks.length + heard.falls.length], [0, 0, 0], 'nothing bursts or falls for them');
    for (let i = 0; i < 80; i++) rubble.update(0.05);
    assert.equal(back.rubble.counts().stumps, rubble.counts().stumps);
    const random = seeded(8);
    for (let i = 0; i < 4000; i++) {
      const [x, z, y] = [(random() - 0.5) * 380, (random() - 0.5) * 380, random() * 9];
      assert.equal(floorAt(arena, x, z, y, true), floorAt(match.arena!, x, z, y, true));
    }
    for (const w of [world, back.world]) disposeAll(w.group);
  }
});

test('you walk, shoot and see straight through where something was', () => {
  for (const kind of MAP_KINDS) {
    const match = fight(kind);
    const a = match.arena!;
    for (const look of ['crate', 'fence', 'hedge', 'bench', 'shed', 'log', 'tree']) {
      const id = look === 'tree' ? breakables(a, (k, t) => k === 'tree' && (t as Tree).size < BIG_TREE)[0] : ofLook(a, look)[0];
      if (id === undefined) continue;
      const thing = look === 'tree' ? null : built(a).boxes[id]!;
      const { x, z } = middleOf(a, id);
      const y = groundAt(a, x, z);
      // Across the thin way, from just outside it.
      const wide = thing ? Math.min(thing.x1 - thing.x0, thing.z1 - thing.z0) / 2 + 0.35 : 1;
      const way: [number, number] = thing && thing.x1 - thing.x0 < thing.z1 - thing.z0 ? [1, 0] : [0, 1];
      const shoot = () => rayHit(a, x - way[0] * wide, y + (look === 'bench' ? 0.45 : 0.6), z - way[1] * wide, way[0], 0, way[1], wide * 2, false);
      const pushed = () => pushOut(a, { x: x + 0.01, y, z }, 0.6);
      assert.ok(shoot() < wide * 2 && pushed(), `${kind}: ${look}`);
      hit(match, id);
      assert.ok(shoot() >= wide * 2, `${kind}: a shot goes through where a ${look} was`);
      assert.ok(!pushed() || a.boxes.some((b) => x > b.x0 - 0.6 && x < b.x1 + 0.6 && z > b.z0 - 0.6 && z < b.z1 + 0.6), `${kind}: ${look}`);
    }
  }
});

test('whoever was standing on it falls, unhurt, and so does anything else on top; your own browser says the same', () => {
  const match = fight('island');
  const a = match.arena!;
  const on = (id: number, top: number) => {
    const { x, z } = middleOf(a, id);
    const p = match.players[1]!;
    Object.assign(p, { x, z, y: top, vy: 0, hp: 100, past: [] });
    for (let i = 0; i < 5; i++) match.tick();
    assert.ok(Math.abs(p.y - top) < 0.2, `standing at ${p.y}, not ${top}`);
    return p;
  };
  const down = (p: { x: number; y: number; z: number; hp: number }) => {
    for (let i = 0; i < 60; i++) match.tick();
    assert.ok(Math.abs(p.y - groundAt(a, p.x, p.z)) < 0.05, `${p.y} on ground at ${groundAt(a, p.x, p.z)}`);
  };
  const crate = ofLook(a, 'crate').find((id) => !a.boxes[id]!.lean)!;
  const { x, z } = middleOf(a, crate);
  const top = a.boxes[crate]!.h;
  // A pickup somebody dropped up there, and a vehicle parked up on another one.
  match.drops.push({ id: 77, kind: 'health', x, y: top, z, vx: 0, vy: 0, vz: 0, until: Infinity });
  const other = ofLook(a, 'crate').find((id) => id !== crate && !a.boxes[id]!.lean)!;
  const v = match.vehicles[0]!;
  Object.assign(v, { ...middleOf(a, other), y: a.boxes[other]!.h, asleep: true });
  const p = on(crate, top);
  const view = match.view('b').players[1]!;
  const mine = new Self(a, view);
  // By the one who's up there, whose own rockets never hurt them.
  blast(match, x, top + 0.4, z, [0, -1, 0], 'b');
  assert.ok(isGone(a, crate));
  for (let i = 0; i < 60; i++) mine.step([0, 0], 0.05, 0, true, 1);
  down(p);
  assert.equal(p.hp, 100);
  assert.ok(Math.abs(mine.body.y - p.y) < 0.05, 'your own browser drops you the same way');
  assert.ok(Math.abs(match.drops.find((d) => d.id === 77)!.y - groundAt(a, x, z)) < 0.05);
  hit(match, other);
  for (let i = 0; i < 60; i++) match.tick();
  assert.ok(Math.abs(v.y - groundAt(a, v.x, v.z)) < 0.3 && v.touched, `a vehicle at ${v.y}`);
  // And out of the top of a tree.
  const tree = breakables(a, (k, t) => k === 'tree' && (t as Tree).size < BIG_TREE)[0]!;
  const t = built(a).trees[tree - built(a).boxes.length]!;
  const up = on(tree, t.y + crownTop(t));
  blast(match, t.x + 0.8, t.y + 1, t.z, [-1, 0, 0], 'b');
  assert.ok(isGone(a, tree));
  down(up);
  assert.equal(up.hp, 100);
});

test("someone in disguise isn't the real thing: a rocket hurts them and gives them away, and breaks nothing", () => {
  for (const [kind, as] of [['forest', 'bush'], ['forest', 'tree'], ['city', 'crate'], ['city', 'trashcan'], ['island', 'palm'], ['suburbs', 'gnome']] as const) {
    const match = fight(kind);
    const a = match.arena!;
    const p = match.players[1]!;
    // Nothing that could break anywhere near.
    const random = seeded(4);
    let spot = { x: 0, z: 0 };
    for (;;) {
      spot = { x: (random() - 0.5) * 300, z: (random() - 0.5) * 300 };
      const { x, z } = spot;
      if (isInside(a, x, z, 20) && !a.boxes.some((b) => x > b.x0 - 9 && x < b.x1 + 9 && z > b.z0 - 9 && z < b.z1 + 9)
        && ![...a.trees, ...a.bushes, ...a.trashcans, ...a.gnomes].some((o) => Math.hypot(o.x - x, o.z - z) < (kind === 'forest' ? 5.8 : 9))) break;
    }
    Object.assign(p, { ...spot, y: groundAt(a, spot.x, spot.z), vy: 0, disguise: as, disguiseAt: 0, hp: 100 });
    match.tick();
    match.hide('b');
    match.tick();
    assert.equal(p.hiding?.kind, as);
    assert.equal(match.view('a').props[0]![1], DISGUISES.indexOf(as));
    blast(match, spot.x + 0.9, p.y + 0.8, spot.z, [-1, 0, 0]);
    assert.ok(p.hp < 60 && p.hp > 0 && !p.hiding, `${as}: ${p.hp}`);
    assert.equal(match.view('a').smashed, '', `${kind}: ${as}`);
  }
});

test('the next match has the whole map again', () => {
  const match = fight('forest');
  const whole = buildArena('forest', 5);
  wreckIt(match, 40);
  assert.ok(match.arena!.trees.length < whole.trees.length);
  const next = fight('forest');
  assert.deepEqual([next.arena!.boxes, next.arena!.trees, next.view('a').smashed, next.view('a').singed], [whole.boxes, whole.trees, '', '']);
});

test('a lawn gnome that is gone never wakes, and one that froze again breaks too', () => {
  const match = fight('suburbs');
  const a = match.arena!;
  const gnomes = breakables(a, (k) => k === 'gnome');
  for (const id of gnomes.slice(0, -4)) hit(match, id);
  match.players.forEach((p) => Object.assign(p, { x: 0, z: 0, y: 200, hp: 100 }));
  match.gnomeAt = match.playTime;
  match.tick();
  assert.ok(match.gnomes.length > 0 && match.gnomes.length <= 4);
  for (const g of match.gnomes) assert.ok(!isGone(a, idOf(a, 'gnome', g.id)));
  const g = match.gnomes[0]!;
  for (const o of match.gnomes) o.mode = 2;
  Object.assign(g, { x: 0, z: 0, y: groundAt(a, 0, 0) });
  const before = match.view('a').smashed;
  blast(match, 0.5, g.y + 0.5, 0);
  assert.ok(!match.gnomes.includes(g));
  assert.equal(match.view('a').smashed, before, 'and there was nothing on its old spot to break');
});

test('marks on something go with it, and marks on a tree that leans lean too', () => {
  const match = fight('forest');
  const a = match.arena!;
  const { arena, world } = browser(match);
  const scorches = createScorches(new THREE.Scene(), 'high');
  scorches.show([], arena, world);
  const tree = breakables(a, (k, t) => k === 'tree' && (t as Tree).size >= BIG_TREE)[3]!;
  hit(match, tree);
  const marks = () => match.view('a').scorches;
  assert.deepEqual(marks().map((m) => m[4]), [built(a).boxes.length - tree - 1]);
  const side = sideOf(a, marks()[0]!)!;
  assert.ok(side.shape.way === 'tube' && side.shape.bend[0] < -0.1);
  const step = () => {
    ruin(arena, unpackIds(match.view('a').smashed), unpackSinged(match.view('a').singed));
    scorches.show(marks(), arena, world);
  };
  step();
  assert.equal(scorches.counts().marks, 1);
  hit(match, tree);
  assert.ok(!marks().some((m) => m[4] === built(a).boxes.length - tree - 1));
  step();
  assert.equal(scorches.counts().marks, marks().length);
  disposeAll(world.group);
});

test('what is sent is short, however much is gone', () => {
  const random = seeded(2);
  for (const total of [0, 1, 5, 60, 100, 400, 1516]) {
    const ids = Array.from({ length: 1516 }, (_, i) => i).sort(() => random() - 0.5).slice(0, total);
    assert.deepEqual(unpackIds(packIds(ids)).sort((p, q) => p - q), [...ids].sort((p, q) => p - q));
    assert.ok(packIds(ids).length <= Math.min(total * 2, 254), `${packIds(ids).length} for ${total}`);
  }
  const singed: Singed[] = [[0, 0], [1515, 63], [300, 17]];
  assert.deepEqual(unpackSinged(packSinged(singed)), singed);
  for (const kind of MAP_KINDS) for (const seed of [5, 77, 1234]) assert.ok(thingCount(buildArena(kind, seed)) < 4096, 'two letters are enough for every id');
});

/** Everything a world draws, as corners: each triangle's three, in the version each thing's shown in. */
function corners(world: THREE.Object3D, near: { x: number; z: number }, [wide, deep]: readonly [number, number]): number {
  const spot = new THREE.Vector3();
  const copy = new THREE.Matrix4();
  let count = 0;
  world.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || /Plane|Ring|Circle|Sphere/.test(o.geometry.type) || (o.material as THREE.MeshStandardMaterial).alphaTest > 0) return;
    const at = o.geometry.getAttribute('position');
    const index = o.geometry.index;
    const { start, count: drawn } = o.geometry.drawRange;
    const last = Math.min(start + drawn, index ? index.count : at.count);
    for (let c = 0; c < (o instanceof THREE.InstancedMesh ? o.count : 1); c++) {
      if (o instanceof THREE.InstancedMesh) {
        o.getMatrixAt(c, copy);
        if (Math.hypot(copy.elements[12]! - near.x, copy.elements[14]! - near.z) > 70) continue;
      }
      let [x0, y0, z0] = [NaN, NaN, NaN];
      for (let i = start; i < last; i++) {
        spot.fromBufferAttribute(at, index ? index.getX(i) : i);
        if (o instanceof THREE.InstancedMesh) spot.applyMatrix4(copy);
        // A triangle with all its corners in one spot isn't drawn.
        if (i % 3 === 0) [x0, y0, z0] = spot.toArray();
        else if (i % 3 === 1 && (spot.x !== x0 || spot.y !== y0 || spot.z !== z0) && Math.abs(spot.x - near.x) < wide && Math.abs(spot.z - near.z) < deep) count++;
      }
    }
  });
  return count;
}

test('nothing is left of it to see, at Low or at High, and everything else is just as it was', () => {
  const found = new Set<string>();
  for (const level of ['low', 'high'] as const) for (const kind of MAP_KINDS) {
    const match = fight(kind);
    const { arena, world } = browser(match, level);
    const looks = { city: ['crate', 'bench', 'trashcan'], island: ['crate', 'tree'], suburbs: ['fence', 'shed', 'hedge', 'bush', 'tree'], forest: ['log', 'crate', 'bush', 'tree'], neon: ['crate', 'tree'] }[kind];
    for (const look of looks) {
      const ids = ['bush', 'trashcan', 'tree'].includes(look) ? breakables(arena, (k) => k === look) : ofLook(arena, look);
      /** How far each way it reaches from its middle. */
      const reachOf = (n: number): readonly [number, number] => {
        const b = look === 'tree' || look === 'bush' || look === 'trashcan' ? null : arena.boxes[n]!;
        return b ? [(b.x1 - b.x0) / 2 + 0.05, (b.z1 - b.z0) / 2 + 0.05] : look === 'tree' ? [1.2, 1.2] : [0.8, 0.8];
      };
      // One with nothing else that's drawn close by.
      const id = ids.find((n) => {
        const { x, z } = middleOf(arena, n);
        const [wide, deep] = reachOf(n);
        const far = (o: { x: number; z: number }) => (o.x === x && o.z === z) || Math.abs(o.x - x) > wide + 3.5 || Math.abs(o.z - z) > deep + 3.5;
        return arena.trees.every(far) && arena.bushes.every(far) && arena.trashcans.every(far)
          && arena.boxes.every((b, i) => i === n || b.x0 > x + wide + 0.5 || b.x1 < x - wide - 0.5 || b.z0 > z + deep + 0.5 || b.z1 < z - deep - 0.5);
      });
      if (id === undefined) continue;
      const at = middleOf(arena, id);
      const [foot, reach] = [groundAt(arena, at.x, at.z), reachOf(id)];
      found.add(look);
      const stand = () => world.follow(at.x + 2, at.z, foot);
      stand();
      const [before, round] = [corners(world.group, at, reach), corners(world.group, at, [60, 60])];
      if (look === 'tree') world.setTree(id - arena.boxes.length, null);
      else world.remove(id);
      stand();
      assert.ok(before > 0, `${level} ${kind}: no ${look} drawn at ${at.x}, ${at.z}`);
      assert.ok(corners(world.group, at, reach) < before, `${level} ${kind}: the ${look} is still there`);
      assert.equal(corners(world.group, at, reach), groundOnly(world, at, reach), `${level} ${kind}: bits of a ${look} are left`);
      assert.ok(corners(world.group, at, [60, 60]) > round * 0.5, 'the rest is still there');
      // From far off, and then close again.
      world.follow(at.x + 150 * (at.x > 0 ? -1 : 1), at.z, foot);
      assert.equal(corners(world.group, at, reach), groundOnly(world, at, reach), `${level} ${kind}: a ${look} is back from far off`);
      stand();
      assert.equal(corners(world.group, at, reach), groundOnly(world, at, reach), `${level} ${kind}: a ${look} is back close up`);
    }
    disposeAll(world.group);
  }
  assert.equal(found.size, 9, [...found].join());
});
/** Corners of roads, sidewalks and lawns there, which are in meshes like everything else. */
function groundOnly(world: ReturnType<typeof createWorld>, near: { x: number; z: number }, reach: readonly [number, number]): number {
  const flat = new THREE.Group();
  const meshes = world.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.visible && !o.castShadow);
  const parents = meshes.map((m) => m.parent!);
  flat.add(...meshes);
  const count = corners(flat, near, reach);
  meshes.forEach((m, i) => parents[i]!.add(m));
  return count;
}

test('a tree falls away from the blast, breaks up, and leaves a stump', () => {
  for (const level of LEVEL_NAMES) {
    const match = fight('forest');
    const { arena, world, rubble, scene } = browser(match, level);
    rubble.show(quiet(match.view('a')), arena, world);
    // Ready before the first rocket: drawn a few times with nothing to see, and then not at all.
    rubble.update(0.016);
    const stumps = scene.children.find((o) => o.name === 'stumps') as THREE.InstancedMesh;
    assert.ok(rubble.pieces.visible && stumps.visible && stumps.count === 1);
    for (let i = 0; i < 5; i++) rubble.update(0.016);
    assert.equal(rubble.counts().draws, 0);
    const buffers = [rubble.pieces.instanceMatrix.array, stumps.instanceMatrix.array];

    const id = breakables(arena, (k, t) => k === 'tree' && (t as Tree).size < BIG_TREE)[2]!;
    const index = id - arena.boxes.length;
    const poses: ({ way: number; angle: number } | null)[] = [];
    const watched = { ...world, setTree: (i: number, pose: { way: number; angle: number } | null) => { if (i === index) poses.push(pose && { ...pose }); world.setTree(i, pose); } };
    const back = browser(match, level);
    back.rubble.show(quiet(match.view('a')), back.arena, watched);
    hit(match, id);
    const { heard, changed } = back.rubble.show(quiet(match.view('a')), back.arena, watched);
    assert.ok(changed.includes(id) && heard.falls.length > 0);
    assert.equal(back.rubble.counts().stumps, heard.falls.length, 'the stump is there from the start');
    const first = back.rubble.counts().pieces;
    for (let i = 0; i < (FALL_SECONDS * 1.3) / 0.02; i++) back.rubble.update(0.02);
    assert.ok(poses.length > 20 && poses.at(-1) === null);
    const angles = poses.slice(0, -1).map((p) => p!.angle);
    assert.ok(angles.every((n, i) => i === 0 || n >= angles[i - 1]!) && angles.at(-1)! > 1);
    // The rocket was on its +x side.
    assert.ok(Math.abs(Math.sin(poses[0]!.way) + 1) < 0.05);
    assert.ok(back.rubble.counts().pieces > first, 'it bursts when it lands');
    for (let i = 0; i < 200; i++) back.rubble.update(0.02);
    assert.deepEqual([back.rubble.counts().pieces, back.rubble.counts().falling, back.rubble.counts().draws], [0, 0, 1]);
    assert.deepEqual(buffers, [rubble.pieces.instanceMatrix.array, stumps.instanceMatrix.array]);
    for (const w of [world, back.world]) disposeAll(w.group);
  }
  assert.ok(PIECES_AT.low.small < PIECES_AT.medium.small && PIECES_AT.medium.small < PIECES_AT.high.small && PIECES_AT.low.big < PIECES_AT.medium.big && PIECES_AT.medium.big < PIECES_AT.high.big);
});

test('never more pieces than there is room for, and a whole map coming down is fine', () => {
  const match = fight('suburbs');
  const { arena, world, rubble } = browser(match, 'medium');
  rubble.show(quiet(match.view('a')), arena, world);
  wreckIt(match, 250, 6, () => {
    rubble.show(quiet(match.view('a')), arena, world);
    assert.ok(rubble.counts().pieces <= PIECES_MOST);
    rubble.update(0.03);
    world.follow(0, 0, 0);
    assert.ok(rubble.pieces.count <= PIECES_MOST);
  });
  assert.ok(arena.wreck!.gone.size > 250);
  disposeAll(world.group);
});

test("nothing that's gone hides anyone from a bot, and it walks straight through the gap", () => {
  const match = fight('suburbs');
  const a = match.arena!;
  const id = ofLook(a, 'shed').find((n) => {
    const { x, z } = middleOf(a, n);
    return a.boxes.every((b, i) => i === n || b.x0 > x + 2 || b.x1 < x - 2 || b.z0 > z + 4 || b.z1 < z - 4) && a.trees.every((t) => Math.abs(t.x - x) > 2 || Math.abs(t.z - z) > 4);
  })!;
  const { x, z } = middleOf(a, id);
  const y = groundAt(a, x, z - 3);
  const me = { x, y, z: z - 3, vy: 0 };
  const sees = () => canSee(a, x, y + 1.55, z - 3, x, y + 1.2, z + 3);
  assert.ok(!sees() && findWay(a, me, 0).heading !== 0);
  hit(match, id);
  assert.ok(sees());
  assert.deepEqual(findWay(a, me, 0), { heading: 0, hop: false });
});

test('bots finish whole games with lots destroyed', () => {
  for (const kind of MAP_KINDS) {
    const ids = Array.from({ length: 8 }, (_, i) => `bot${i}`);
    const match = new Match(ids, seeded(31), {}, 'limited', 'none', ids);
    match.useMap(kind, 5);
    const random = seeded(9);
    const bots = ids.map((id) => new Bot(id, random, 'normal'));
    for (const id of ids) match.noGhosts.add(id);
    while (match.phase !== 'play') {
      for (const bot of bots) bot.think(match);
      match.tick();
    }
    // A third of everything there is, gone from the start.
    const a = match.arena!;
    const all = Array.from({ length: thingCount(a) }, (_, id) => id).filter((id) => rocketsFor(a, thingOf(a, id)) > 0);
    const inside = match as unknown as { smashed: number[] };
    inside.smashed.push(...all.filter((_, i) => i % 3 === 0));
    ruin(a, inside.smashed, []);
    for (let i = 0; i < 20 * 600 && match.phase === 'play'; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) assert.ok([p.x, p.y, p.z].every(Number.isFinite));
    }
    assert.equal(match.phase, 'done', kind);
    assert.ok(match.winnerIds().length > 0);
  }
});

test('a tree with one rocket still stops shots where it did, and you stand on its top where it leans to', () => {
  const a = buildArena('suburbs', 5);
  const index = a.trees.findIndex((t) => t.size >= BIG_TREE);
  const t = a.trees[index]!;
  const way = 16;
  ruin(a, [], [[a.boxes.length + index, way]]);
  const now = a.trees[index]!;
  assert.ok(now.lean && Math.abs(now.lean[0] - Math.sin(yawOf(way)) * 0.13) < 1e-9);
  const top = t.y + crownTop(t);
  const edge = 1.6 * t.size - 0.05;
  assert.ok(floorAt(a, t.x + now.lean[0] * crownTop(t) + edge, t.z, top, true) === top);
  assert.ok(floorAt(a, t.x - edge, t.z, top, true) < top);
  assert.ok(Math.abs(rayHit(a, t.x - 3, t.y + 1, t.z, 1, 0, 0, 5, false) - (3 - 0.4 * t.size)) < 1e-6 && trunkHeight(now) === trunkHeight(t));
});
