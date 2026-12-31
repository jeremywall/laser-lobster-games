import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { claddingNow, cladMaterial, readStuff, setCladding, stuffCode } from '../src/cladding.ts';
import { claddingAt, DETAILS } from '../src/detail.ts';
import { newGait } from '../src/gait.ts';
import { createArm } from '../src/hands.ts';
import { halved, libraryBytes, makeLibrary, MATERIAL_NAMES, MATERIALS, PICTURE_SIZE, picturesOf } from '../src/materials.ts';
import type { Material, Pictures } from '../src/materials.ts';
import { createPerson, createRocket } from '../src/models.ts';
import { createChute } from '../src/parachute.ts';
import { LADDER, LEVELS } from '../src/quality.ts';
import { clayMaterial, cost } from '../src/sculpt.ts';
import { SPECS } from '../src/shared.ts';
import type { WeaponId } from '../src/shared.ts';
import { createGun } from '../src/weapons.ts';

type Real = Exclude<Material, 'plain'>;
const REAL = Object.keys(MATERIALS) as Real[];
const SIZE = 128;
const made = new Map<Real, Pictures>();
const pictures = (name: Real) => {
  if (!made.has(name)) made.set(name, picturesOf(name, SIZE));
  return made.get(name)!;
};
const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

test('every material repeats without a seam: its edges meet as smoothly as its middle', () => {
  for (const name of REAL) {
    const { tint, relief, height } = pictures(name);
    const layers: [string, (x: number, y: number) => number][] = [
      ...[0, 1, 2, 3].map((k): [string, (x: number, y: number) => number] => [`tint ${k}`, (x, y) => tint[(y * SIZE + x) * 4 + k]! / 255]),
      ...[0, 1, 2, 3].map((k): [string, (x: number, y: number) => number] => [`relief ${k}`, (x, y) => relief[(y * SIZE + x) * 4 + k]! / 255]),
      ['height', (x, y) => height[y * SIZE + x]!],
    ];
    for (const [which, at] of layers) {
      // How big the steps are from each column to the next, and from each row, with the last one going back to the first.
      const all = Array.from({ length: SIZE }, (_, i) => i);
      const columns = all.map((x) => average(all.map((y) => Math.abs(at(x, y) - at((x + 1) % SIZE, y)))));
      const rows = all.map((y) => average(all.map((x) => Math.abs(at(x, y) - at(x, (y + 1) % SIZE)))));
      for (const [way, steps] of [['across', columns], ['along', rows]] as const) {
        const biggest = Math.max(...steps.slice(0, -1));
        assert.ok(steps.at(-1)! <= biggest * 1.3 + 0.01, `${name}: ${which} has a seam ${way} it (${steps.at(-1)} against ${biggest})`);
      }
    }
  }
});

test("each material's pictures agree: the relief leans the way its height does, and only low spots are in the shade", () => {
  for (const name of REAL) {
    const { tint, relief, height } = pictures(name);
    const at = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!;
    const bright: number[] = [];
    for (let y = 0; y < SIZE; y += 3) {
      for (let x = 0; x < SIZE; x += 3) {
        const i = (y * SIZE + x) * 4;
        // Downhill is the way it leans.
        for (const [k, slope] of [[0, at(x - 1, y) - at(x + 1, y)], [1, at(x, y - 1) - at(x, y + 1)]] as const) {
          const lean = relief[i + k]! - 128;
          assert.ok(Math.abs(slope) < 1e-6 ? Math.abs(lean) <= 1 : lean * slope >= 0 || Math.abs(lean) <= 1, `${name} at ${x}, ${y}: leans ${lean} on a slope of ${slope}`);
        }
        bright.push((tint[i]! + tint[i + 1]! + tint[i + 2]!) / 3);
        if (tint[i + 3]! > 250) continue;
        // In a crease, so it's below the average of what's round it.
        const near: number[] = [];
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) near.push(at(x + dx, y + dy));
        assert.ok(at(x, y) < average(near) + 1e-6, `${name} at ${x}, ${y} is shaded, but it isn't low`);
      }
    }
    // On the whole it's as bright as its coat, so nobody's color changes.
    assert.ok(Math.abs(average(bright) - 128) < 7, `${name}: ${average(bright)}`);
  }
});

test('cloth, leather, skin, metal and plastic are told apart by more than their colors', () => {
  const look = (name: Real) => {
    const { relief } = pictures(name);
    const of = (k: number) => Array.from({ length: SIZE * SIZE }, (_, i) => relief[i * 4 + k]!);
    const [across, along] = [of(0), of(1)];
    const bump = average(across.map((a, i) => Math.hypot(a - 128, along[i]! - 128)));
    const recipe: { metal?: number } = MATERIALS[name];
    return { bump, rough: average(of(2)), metal: (average(of(3)) / 255) * (recipe.metal ?? 0) };
  };
  const [cloth, quilt, leather, skin, metal, plastic] = (['cloth', 'quilt', 'leather', 'skin', 'metal', 'plastic'] as const).map(look);
  for (const soft of [cloth!, quilt!, leather!]) for (const smooth of [skin!, plastic!]) assert.ok(soft.bump > smooth.bump * 2, `${soft.bump} against ${smooth.bump}`);
  assert.ok(metal!.metal > 0.6);
  for (const other of [cloth!, quilt!, leather!, skin!, plastic!]) assert.equal(other.metal, 0);
  assert.ok(plastic!.rough < cloth!.rough * 0.85 && leather!.rough < cloth!.rough);
});

/** What every corner of a model says it's made of. */
function stuffIn(model: THREE.Object3D): Map<string, number> {
  const out = new Map<string, number>();
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.material !== clayMaterial()) return;
    const finish = (o.geometry as THREE.BufferGeometry).getAttribute('finish');
    assert.equal(finish.itemSize, 4);
    for (let i = 0; i < finish.count; i++) {
      const { name, grain } = readStuff(finish.getW(i));
      assert.ok(name && grain >= 0 && grain <= 2, `corner ${i} is made of ${finish.getW(i)}`);
      out.set(name, (out.get(name) ?? 0) + 1);
    }
  });
  return out;
}

test('every bit of every person, hat, hand, weapon and parachute names a material that exists', () => {
  const pose = { gait: newGait(), pitch: 0, weapon: 'smg' as WeaponId, airborne: false, hurt: 0 };
  for (const d of DETAILS) {
    const models: [string, THREE.Object3D][] = [
      ...[0, 1, 2, 3, 4, 5].map((look): [string, THREE.Object3D] => {
        const p = createPerson('#4fc3ff', look, d);
        p.pose(pose);
        return [`look ${look}`, p.group];
      }),
      ...(Object.keys(SPECS) as WeaponId[]).map((id): [string, THREE.Object3D] => [id, createGun(id, d).group]),
      ['rocket', createRocket(d)],
    ];
    if (d !== 'simple') {
      // The simple ones are plain shapes, as they always were.
      models.push(['parachute', createChute('#4fc3ff', d).group]);
      const arm = createArm({ side: 0, color: '#4fc3ff', look: 0, sleeve: new THREE.Vector3(0, 0, 1), long: 0.4, hand: new THREE.Euler(), curl: 0.9 }, () => new THREE.Group());
      arm.detail(d);
      models.push(['arm', arm.group]);
    }
    for (const [name, model] of models) {
      const stuff = stuffIn(model);
      assert.ok(stuff.size > 0, `${d} ${name} has nothing in it`);
      assert.ok(!stuff.has('plain'), `${d} ${name}: ${stuff.get('plain')} corners don't say what they're made of`);
    }
    // And the right ones.
    const person = stuffIn(models[0]![1]);
    for (const name of ['skin', 'cloth', 'quilt', 'canvas', 'webbing', 'boot', 'leather', 'metal', 'plastic']) assert.ok(person.has(name), `${d}: no ${name} on a person`);
    for (const [id, name] of [['smg', 'gunmetal'], ['shotgun', 'wood'], ['mallet', 'wood'], ['rpg', 'paint'], ['flame', 'paint'], ['bubble', 'plastic'], ['smg', 'rubber'], ['sniper', 'metal']]) {
      assert.ok(stuffIn(models.find(([n]) => n === id)![1]).has(name!), `${d}: no ${name} on the ${id}`);
    }
  }
});

test("a person's body is still one draw, however many materials it has, and it's laid on where they stand at rest", () => {
  const p = createPerson('#4fc3ff', 0, 'full');
  const bodies: THREE.SkinnedMesh[] = [];
  p.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh) bodies.push(o); });
  assert.equal(bodies.length, 1);
  assert.ok(stuffIn(bodies[0]!).size >= 9);
  assert.equal((bodies[0]!.material as THREE.Material[]).length, undefined, 'one material');
  // The pictures go by these, which moving doesn't change.
  const at = bodies[0]!.geometry.getAttribute('position').array.slice();
  p.pose({ gait: newGait(), pitch: 1, weapon: 'smg', airborne: true, hurt: 1 });
  assert.deepEqual(bodies[0]!.geometry.getAttribute('position').array, at);
  assert.equal(cost(bodies[0]!).draws, 1);
});

test('what a corner is made of and which way its grain runs both fit in one number', () => {
  assert.ok(MATERIAL_NAMES.length < 64);
  for (const name of MATERIAL_NAMES) for (const grain of [0, 1, 2] as const) assert.deepEqual(readStuff(stuffCode(name, grain)), { name, grain });
});

test('each quality level gets its own: none at Low, light at Medium, and everything at High', () => {
  assert.equal(claddingAt(LEVELS.low), 'none');
  assert.equal(claddingAt(LEVELS.medium), 'light');
  assert.equal(claddingAt(LEVELS.high), 'full');
  const order = ['none', 'light', 'full'];
  for (let rung = 1; rung <= LADDER.length; rung++) assert.ok(order.indexOf(claddingAt(rung)) >= order.indexOf(claddingAt(rung - 1)));

  // And the shader changes with it: at Low none of it is even built.
  const material = cladMaterial(new THREE.MeshStandardMaterial({ vertexColors: true }));
  for (const [cladding, define] of [['none', undefined], ['light', 1], ['full', 2], ['light', 1], ['none', undefined]] as const) {
    const before = material.version;
    const was = claddingNow().cladding;
    setCladding(cladding);
    assert.equal(material.defines!.CLADDING, define);
    assert.equal(clayMaterial().defines!.CLADDING, define);
    if (was !== cladding) assert.ok(material.version > before, 'the shader is built again');
    assert.deepEqual(claddingNow(), { cladding, bytes: libraryBytes(cladding) });
  }
});

test('the pictures fit: a layer for every material, and room for the maps (surfaces.test.ts) and the last stage', () => {
  const { tint, relief } = makeLibrary(16);
  assert.equal(tint.length, 16 * 16 * 4 * MATERIAL_NAMES.length);
  assert.equal(relief.length, tint.length);
  const wood = picturesOf('wood', 16);
  assert.deepEqual(tint.slice(16 * 16 * 4 * MATERIAL_NAMES.indexOf('wood')).slice(0, 16 * 16 * 4), wood.tint);
  assert.equal(libraryBytes('none'), 0);
  assert.ok(PICTURE_SIZE.light < PICTURE_SIZE.full);
  assert.ok(libraryBytes('full') < 65e6, `${libraryBytes('full')}`);
  assert.ok(libraryBytes('light') < 17e6);
});

test('turning High down to Medium halves the pictures it has, layer by layer', () => {
  const { tint } = makeLibrary(16);
  const half = halved(tint, 16);
  assert.equal(half.length, 8 * 8 * 4 * MATERIAL_NAMES.length);
  // One pixel of the last layer, against the four it came from.
  const layer = MATERIAL_NAMES.length - 1;
  const from = (x: number, y: number) => tint[layer * 16 * 16 * 4 + (y * 16 + x) * 4]!;
  const expected = (from(6, 4) + from(7, 4) + from(6, 5) + from(7, 5)) / 4;
  assert.ok(Math.abs(half[layer * 8 * 8 * 4 + (2 * 8 + 3) * 4]! - expected) <= 0.5);
});
