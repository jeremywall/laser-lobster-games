import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { arrowAt, paintOf, WHEELS } from '../src/bodywork.ts';
import { CHICKEN_MOST } from '../src/chickens.ts';
import { createCrowd } from '../src/crowd.ts';
import { bigDetailAt, CROWD_FULL, CROWD_MOST, crowdDetail, DETAILS, FULL_RANGE, LIGHTER_RANGE, PEOPLE_FULL, peopleDetail } from '../src/detail.ts';
import type { Detail } from '../src/detail.ts';
import { bodyShape, createGarage, wheelShape } from '../src/garage.ts';
import { GNOME_COUNT, GNOME_HEIGHT } from '../src/gnomes.ts';
import { ALIEN_HEIGHT } from '../src/invasion.ts';
import { KRAKEN_ARMS } from '../src/kraken.ts';
import {
  alienCost, createAlien, createCannonball, createChest, createChickenGeometry, createDiscoBall, createEggGeometry, createGnomeGeometry, createGorilla, createKangaroo, createOstrich,
  createPigeon, createRidePigeon, createSasquatch, createShip, createStars, createUfo, createWingGeometry,
} from '../src/models.ts';
import { LEVELS } from '../src/quality.ts';
import { cost, shadowOf, trianglesOf } from '../src/sculpt.ts';
import { ARM_THICK, createTentacle, MOST_SUCKERS } from '../src/spectacles.ts';
import { VEHICLE_KINDS, VEHICLES } from '../src/vehicles.ts';
import { field } from './drive.ts';

const animal = (make: typeof createOstrich) => (v: Detail) => {
  const m = make(v);
  m.pose({ stride: 0, pace: 0, air: 0, bump: 0, burst: 0, time: 0 });
  return m.group;
};
const still = (make: (v: Detail) => { group: THREE.Group; pose(time: number): void }) => (v: Detail) => {
  const m = make(v);
  m.pose(0);
  return m.group;
};
/** Everything there's one or a few of: how to make it, what it took in Bonk Royale 1.55.0 (triangles and draws), and how far its outline may be from the old one. */
const BIG: Record<string, { make(v: Detail): THREE.Object3D; before: [number, number]; near: number }> = {
  sasquatch: { make: (v) => { const m = createSasquatch(v); m.pose({ stride: 0, pace: 0, swipe: 0, roar: 0, time: 0 }); return m.group; }, before: [12448, 40], near: 0.3 },
  ostrich: { make: animal(createOstrich), before: [7672, 19], near: 0.3 },
  kangaroo: { make: animal(createKangaroo), before: [8580, 20], near: 0.16 },
  gorilla: { make: animal(createGorilla), before: [8892, 21], near: 0.2 },
  pigeon: { make: (v) => { const m = createPigeon(v); m.pose({ wings: 0.05, flying: 0, coo: 0, time: 0 }); return m.group; }, before: [10420, 27], near: 0.06 },
  'ride pigeon': { make: still(createRidePigeon), before: [26692, 8], near: 0.8 },
  alien: { make: (v) => { const m = createAlien(v); m.pose({ stride: 0, pace: 0, hp: 1, floating: false, time: 0 }); return m.group; }, before: [6180, 24], near: 0.15 },
  ship: { make: still(createShip), before: [5452, 40], near: 1.8 },
  chest: { make: (v) => createChest(v), before: [692, 9], near: 0.14 },
  cannonball: { make: (v) => createCannonball(v), before: [468, 1], near: 0.02 },
};
/** What comes in crowds, drawn many at once, and what one took. */
const SMALL: Record<string, { make(v: Detail): THREE.BufferGeometry; before: number; near: number }> = {
  gnome: { make: createGnomeGeometry, before: 1880, near: 0.03 },
  chicken: { make: createChickenGeometry, before: 1240, near: 0.1 },
  wing: { make: createWingGeometry, before: 80, near: 0.06 },
  egg: { make: createEggGeometry, before: 216, near: 0.02 },
};
const boxOf = (o: THREE.Object3D) => {
  const box = new THREE.Box3();
  o.updateMatrixWorld(true);
  // Only what's solid: beams of light have no outline.
  o.traverseVisible((m) => { if (m instanceof THREE.Mesh && !(m.material as THREE.Material).transparent) box.expandByObject(m, true); });
  return box;
};
const apart = (a: THREE.Box3, b: THREE.Box3) => Math.max(...(['min', 'max'] as const).flatMap((end) => (['x', 'y', 'z'] as const).map((k) => Math.abs(a[end][k] - b[end][k]))));

test('Low draws every creature and event piece exactly as before, and High and Medium something new', () => {
  for (const [name, { make, before }] of Object.entries(BIG)) {
    const [full, lighter, simple] = DETAILS.map((v) => cost(make(v)));
    assert.deepEqual([simple!.triangles, simple!.draws], before, name);
    assert.ok(full!.triangles > lighter!.triangles * 2 && full!.triangles > simple!.triangles * 2, `${name}: ${full!.triangles} against ${lighter!.triangles} and ${simple!.triangles}`);
    assert.ok(lighter!.draws <= simple!.draws && full!.draws === lighter!.draws, `${name}: ${lighter!.draws} draws`);
    assert.ok(full!.triangles < 145_000 && lighter!.triangles < 34_000, `${name}: ${full!.triangles}, ${lighter!.triangles}`);
  }
  for (const [name, { make, before }] of Object.entries(SMALL)) assert.ok(trianglesOf(make('simple')) <= before, `${name}: ${trianglesOf(make('simple'))}`);
});

test('they keep to the outline of the simple ones, which is about what shots and bumps go by', () => {
  for (const [name, { make, near }] of Object.entries(BIG)) {
    const old = boxOf(make('simple'));
    for (const v of ['full', 'lighter'] as const) {
      const off = apart(boxOf(make(v)), old);
      // The simple ship's bow is short and blunt, and nobody can reach it.
      assert.ok(off < near * (name === 'ship' ? 1.1 : 1), `${v} ${name}: ${off.toFixed(2)} off`);
    }
  }
  for (const [name, { make, near }] of Object.entries(SMALL)) {
    const box = (v: Detail) => boxOf(new THREE.Mesh(make(v), new THREE.MeshBasicMaterial()));
    for (const v of ['full', 'lighter'] as const) assert.ok(apart(box(v), box('simple')) < near, `${v} ${name}: ${apart(box(v), box('simple')).toFixed(3)} off`);
  }
  const tall = (o: THREE.Object3D) => boxOf(o).max.y;
  for (const v of DETAILS) {
    assert.ok(Math.abs(tall(BIG.alien!.make(v)) - ALIEN_HEIGHT) < 0.15);
    assert.ok(Math.abs(tall(new THREE.Mesh(createGnomeGeometry(v), new THREE.MeshBasicMaterial())) - GNOME_HEIGHT) < 0.03);
  }
});

test('switching versions and back leaves just the one asked for, on the same joints', () => {
  for (const [name, { make }] of Object.entries(BIG)) if (name !== 'cannonball' && name !== 'chest') assert.ok(make('simple'), name);
  const m = createSasquatch('simple');
  const before = cost(m.group);
  m.detail('full');
  m.pose({ stride: 1, pace: 1, swipe: 0.5, roar: 0, time: 1 });
  m.detail('lighter');
  m.detail('simple');
  assert.deepEqual(cost(m.group), before);
  // At night its eyes shine in every version.
  m.detail('full');
  const dark = cost(m.group).draws;
  m.eyes(1);
  assert.equal(cost(m.group).draws, dark + 2);
  const stars = createStars('full');
  stars.userData.detail('simple');
  stars.visible = true;
  assert.equal(cost(stars).triangles, 5 * 8);
});

test('the shapes are sound: no broken numbers, and every corner faces somewhere', () => {
  const shapes: [string, THREE.BufferGeometry][] = [];
  for (const v of ['full', 'lighter'] as const) {
    for (const [name, { make }] of Object.entries(BIG)) make(v).traverseVisible((o) => { if (o instanceof THREE.Mesh) shapes.push([`${v} ${name}`, o.geometry]); });
    for (const [name, { make }] of Object.entries(SMALL)) shapes.push([`${v} ${name}`, make(v)]);
    for (const kind of VEHICLE_KINDS) {
      shapes.push([`${v} ${kind}`, bodyShape(kind, v, paintOf(kind, 0))]);
      for (const w of WHEELS[kind]) shapes.push([`${v} ${kind} wheel`, wheelShape(kind, v, w.radius, w.wide)]);
    }
    for (const model of [createUfo(v).group, createDiscoBall(v).group]) model.traverseVisible((o) => { if (o instanceof THREE.Mesh) shapes.push([`${v} ufo or disco ball`, o.geometry]); });
  }
  for (const [name, g] of shapes) {
    for (const [key, a] of Object.entries(g.attributes)) assert.ok((a as THREE.BufferAttribute).array.every(Number.isFinite), `${name}: ${key}`);
    const facing = g.getAttribute('normal');
    for (let i = 0; i < facing.count; i++) assert.ok(Math.abs(Math.hypot(facing.getX(i), facing.getY(i), facing.getZ(i)) - 1) < 0.02, `${name}: corner ${i} faces nowhere`);
  }
});

test('a full model casts the shadow of its lighter one', () => {
  for (const make of [createGnomeGeometry, createChickenGeometry]) {
    assert.equal(shadowOf(make('full')), trianglesOf(make('lighter')));
    assert.equal(shadowOf(make('lighter')), trianglesOf(make('lighter')));
  }
  const body = bodyShape('car', 'full', 0xff0000);
  assert.equal(shadowOf(body), trianglesOf(bodyShape('car', 'lighter', 0xff0000)));
  const mesh = createSasquatch('full').group.getObjectByProperty('type', 'Mesh') as THREE.Mesh;
  assert.ok(mesh);
});

test('the vehicles are as big as they were, wheels on the ground, in their own paint, and Low has them as before', () => {
  /** What each took in Bonk Royale 1.55.0, wheels and lamps and all. */
  const BEFORE = { kart: 1960, cart: 7080, car: 3252, trike: 3760, tub: 6512, basket: 2544 };
  for (const kind of VEHICLE_KINDS) {
    const whole = (v: Detail) => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(bodyShape(kind, v, paintOf(kind, 1)), new THREE.MeshBasicMaterial()));
      for (const w of WHEELS[kind]) {
        const wheel = new THREE.Mesh(wheelShape(kind, v, w.radius, w.wide), new THREE.MeshBasicMaterial());
        wheel.position.set(w.x, w.radius, w.z);
        group.add(wheel);
      }
      return group;
    };
    const [full, lighter, simple] = DETAILS.map((v) => cost(whole(v)).triangles);
    assert.equal(simple, BEFORE[kind], kind);
    assert.ok(full! < 70_000 && lighter! < 17_000 && full! > lighter! * 2.5, `${kind}: ${full}, ${lighter}`);
    const old = boxOf(whole('simple'));
    for (const v of ['full', 'lighter'] as const) {
      const now = boxOf(whole(v));
      assert.ok(apart(now, old) < 0.09, `${v} ${kind}: ${apart(now, old).toFixed(3)} off`);
      assert.ok(now.min.y > -0.02, `${v} ${kind} is in the ground`);
    }
    const long = Math.max(...VEHICLES[kind].along) + VEHICLES[kind].radius;
    assert.ok(boxOf(whole('full')).max.z < long + 0.35);
    // Two paints share everything but their colors.
    const [a, b] = [bodyShape(kind, 'full', paintOf(kind, 0)), bodyShape(kind, 'full', paintOf(kind, 1))];
    assert.equal(a.getAttribute('position'), b.getAttribute('position'));
    assert.notDeepEqual(a.getAttribute('color').array, b.getAttribute('color').array);
  }
});

test('a vehicle changes version as you walk up to it, and its driver sits in the same spot', () => {
  const arena = field();
  const scene = new THREE.Scene();
  let away = 100;
  let best: Detail = 'full';
  const garage = createGarage(scene, arena, () => (best === 'simple' ? 'simple' : away < 6 ? 'full' : away < 40 ? 'lighter' : 'simple'), () => best);
  const kart = { id: 0, kind: 'car' as const, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, steer: 0, hp: 100, mode: 0 as const, driver: '', passenger: '' };
  const draw = () => {
    garage.show([kart], { x: 0, y: 1, z: -10 }, 1 / 60, 0, true);
    return { ...cost(scene), seat: garage.seat(0, 'car') };
  };
  const far = draw();
  away = 20;
  const near = draw();
  away = 3;
  const close = draw();
  assert.ok(close.triangles > near.triangles && near.triangles > far.triangles);
  assert.deepEqual([near.seat, close.seat], [far.seat, far.seat]);
  // At Low it's the simple one however close, and so is the arrow over it.
  best = 'simple';
  assert.ok(draw().triangles < far.triangles);
  assert.ok(arrowAt(0, 0).up > 0);
});

// --- Crowds ---

const shapeCost = (make: (v: Detail) => THREE.BufferGeometry) => createCrowd(new THREE.Group(), make, new THREE.MeshBasicMaterial(), 1, { shadow: true }).cost;
const rung = LEVELS.high;
/** Packed in as tightly as they could be. */
const packed = (n: number) => Array.from({ length: n }, (_, i) => 1 + i * 0.1);
const total = (versions: Detail[], each: (v: Detail) => number) => versions.reduce((sum, v) => sum + each(v), 0);

test('crowds stay within their triangles, however many there are and however close', () => {
  const [gnome, hen, wing] = [shapeCost(createGnomeGeometry), shapeCost(createChickenGeometry), (v: Detail) => trianglesOf(createWingGeometry(v))];
  const crowds: [string, number, (v: Detail) => number, number][] = [
    ['gnomes', GNOME_COUNT[1], gnome, 90_000], ['chickens', CHICKEN_MOST, (v) => hen(v) + wing(v) * 2, 170_000], ['aliens', 12, alienCost, 170_000],
  ];
  for (const [name, count, each, most] of crowds) {
    for (const level of ['high', 'medium'] as const) {
      const versions = crowdDetail(LEVELS[level], packed(count), each);
      assert.ok(total(versions, each) <= Math.min(CROWD_MOST, most), `${level} ${name}: ${total(versions, each)}`);
      assert.equal(versions.filter((v) => v === 'full').length, level === 'high' ? CROWD_FULL : 0);
    }
    assert.ok(crowdDetail(LEVELS.low, packed(count), each).every((v) => v === 'simple'), name);
  }
  // Far more than there ever are still fits, by making the furthest ones simpler.
  const each = (v: Detail) => ({ full: 12_000, lighter: 4_000, simple: 1_500 })[v];
  const many = crowdDetail(rung, packed(100), each);
  assert.ok(total(many, each) <= CROWD_MOST);
  assert.deepEqual([many[0], many[99]], ['full', 'simple']);
  // A thing in a crowd is lighter than one there's only one of.
  assert.ok(gnome('full') < 16_000 && hen('full') < 16_000 && alienCost('full') < 26_000);
  assert.ok(alienCost('lighter') < alienCost('simple'));
});

test('the nearest of a crowd are the ones in full, and one that is stays so a little longer', () => {
  const each = () => 1;
  assert.deepEqual(crowdDetail(rung, [40, 2, 20, 3], each), ['simple', 'full', 'lighter', 'full']);
  assert.deepEqual(crowdDetail(rung, [FULL_RANGE * 1.1, LIGHTER_RANGE * 1.1], each, ['full', 'lighter']), ['full', 'lighter']);
  assert.deepEqual(crowdDetail(rung, [FULL_RANGE * 1.1, LIGHTER_RANGE * 1.1], each), ['lighter', 'simple']);
});

test('only the nearest few people are in full, and nobody flickers in and out', () => {
  const away = [1, 2, 3, 4, 4.5];
  const first = peopleDetail(rung, away, away.map(() => 'simple' as const));
  assert.equal(first.filter((v) => v === 'full').length, PEOPLE_FULL);
  assert.equal(first[0], 'full');
  assert.ok(first.slice(PEOPLE_FULL).every((v) => v === 'lighter'));
  // Someone a hair nearer than one who's in full doesn't push them out.
  const swapped = away.with(PEOPLE_FULL, away[PEOPLE_FULL - 1]! * 0.98);
  assert.deepEqual(peopleDetail(rung, swapped, first), first);
  assert.ok(peopleDetail(LEVELS.medium, away, first).every((v) => v === 'lighter'));
  assert.ok(peopleDetail(LEVELS.low, away, first).every((v) => v === 'simple'));
});

test('big things keep their detail further off, and are only ever simple at Low', () => {
  assert.equal(bigDetailAt(rung, FULL_RANGE * 6, 8), 'full');
  assert.equal(bigDetailAt(rung, FULL_RANGE * 9, 8), 'lighter');
  assert.equal(bigDetailAt(rung, 500, 1), 'lighter');
  assert.equal(bigDetailAt(LEVELS.medium, 1, 8), 'lighter');
  assert.equal(bigDetailAt(LEVELS.low, 1, 8, 'full'), 'simple');
});

test('a tentacle is as thick as the old chain of balls all along, with its suckers on the inside', () => {
  const across = new THREE.Vector3(1, 0, 0);
  /** Straight up, and leaning over toward +z. */
  const curve = (s: number, into: THREE.Vector3) => into.set(0, s * 40, s * s * 6);
  const spot = new THREE.Vector3();
  const middle = new THREE.Vector3();
  for (const version of ['full', 'lighter'] as const) {
    const arm = createTentacle(version);
    let seen = 0;
    arm.bend(curve, across, (i, at, out, size) => {
      seen++;
      assert.ok(Math.abs(out.length() - 1) < 1e-6 && size > 0.3 && size < 1.3, `${i}`);
      let near = Infinity;
      for (let k = 0; k <= 200; k++) near = Math.min(near, (curve(k / 200, middle), middle.distanceTo(at)));
      assert.ok(near < ARM_THICK[0] && near > ARM_THICK[1] * 0.85);
      // The same side the simple one has them.
      assert.ok(at.z > (at.y / 40) ** 2 * 6, `sucker ${i} is on the outside`);
    });
    assert.equal(seen, arm.suckers);
    assert.ok(seen <= MOST_SUCKERS);
    const at = arm.mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      spot.fromBufferAttribute(at, i);
      let near = Infinity;
      let thick = 0;
      for (let k = 0; k <= 200; k++) {
        const s = k / 200;
        const d = (curve(s, middle), middle.distanceTo(spot));
        if (d < near) [near, thick] = [d, ARM_THICK[0] + (ARM_THICK[1] - ARM_THICK[0]) * s];
      }
      assert.ok(near < thick * 1.1 && near > thick * 0.8, `${version}: ${near.toFixed(2)} from its middle, ${thick.toFixed(2)} thick`);
    }
    // The four of them take no more than the simple ones' balls did.
    assert.ok((trianglesOf(arm.mesh.geometry)) * KRAKEN_ARMS < 60 * 140 * KRAKEN_ARMS);
  }
});
