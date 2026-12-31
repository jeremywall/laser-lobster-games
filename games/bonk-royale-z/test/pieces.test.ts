import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import * as THREE from 'three';
import { VEHICLES } from '../src/vehicles.ts';
import type { VehicleKind } from '../src/vehicles.ts';
import { WHEELS } from '../src/bodywork.ts';
import { claddingNow, readStuff, setCladding, spotCode, spotStuff } from '../src/cladding.ts';
import { claddingAt, DETAILS } from '../src/detail.ts';
import type { Detail } from '../src/detail.ts';
import { bodyShape, wheelShape } from '../src/garage.ts';
import { FEATHERS, layerOf, LAYERS, libraryBytes, MATERIAL_NAMES, recipeOf } from '../src/materials.ts';
import {
  createAlien, createCannonball, createChest, createChickenGeometry, createDiscoBall, createEggGeometry, createGnomeGeometry, createGorilla, createKangaroo, createMushroom,
  createOstrich, createPigeon, createRidePigeon, createSasquatch, createShip, createStars, createUfo, createWingGeometry, glowMushrooms, MUSHROOM_COLORS,
} from '../src/models.ts';
import { spotFor } from '../src/pelt.ts';
import { LEVELS } from '../src/quality.ts';
import { clayMaterial } from '../src/sculpt.ts';
import { arrowShape, createTentacle, floodLook, floodShape, foamShape, sucker, waveLook, waveShape } from '../src/spectacles.ts';
import { clayShape } from '../src/versions.ts';

/** What the creatures, the vehicles and the events' pieces are made of (see materials.ts). */

const groupOf = (made: THREE.Object3D | { group: THREE.Object3D }) => (made instanceof THREE.Object3D ? made : made.group);
const asMesh = (shape: (v: Detail) => THREE.BufferGeometry) => (v: Detail) => new THREE.Mesh(shape(v), v === 'simple' ? new THREE.MeshStandardMaterial() : clayMaterial());
/** Each one, and some of the materials it has to have. */
const PIECES: Record<string, { make: (v: Detail) => THREE.Object3D; has: string[] }> = {
  sasquatch: { make: (v) => groupOf(createSasquatch(v)), has: ['fur', 'hide', 'plastic'] },
  ostrich: { make: (v) => groupOf(createOstrich(v)), has: ['feather', 'hide', 'fur'] },
  kangaroo: { make: (v) => groupOf(createKangaroo(v)), has: ['fur', 'hide'] },
  gorilla: { make: (v) => groupOf(createGorilla(v)), has: ['fur', 'hide'] },
  pigeon: { make: (v) => groupOf(createPigeon(v)), has: ['feather', 'scales'] },
  'ride pigeon': { make: (v) => groupOf(createRidePigeon(v)), has: ['feather', 'plume', 'leather', 'felt', 'metal'] },
  chicken: { make: asMesh(createChickenGeometry), has: ['feather', 'scales'] },
  wing: { make: asMesh(createWingGeometry), has: ['feather'] },
  egg: { make: asMesh(createEggGeometry), has: ['shell'] },
  alien: { make: (v) => groupOf(createAlien(v)), has: ['damp', 'metal', 'glass'] },
  gnome: { make: asMesh(createGnomeGeometry), has: ['cloth', 'felt', 'fur', 'skin', 'boot'] },
  ufo: { make: (v) => groupOf(createUfo(v)), has: ['plating', 'glass', 'damp'] },
  ship: { make: (v) => groupOf(createShip(v)), has: ['timber', 'sail', 'iron', 'metal', 'webbing', 'glass'] },
  chest: { make: createChest, has: ['timber', 'metal', 'glass'] },
  cannonball: { make: createCannonball, has: ['iron'] },
  'disco ball': { make: (v) => groupOf(createDiscoBall(v)), has: ['chrome', 'metal'] },
  mushroom: { make: (v) => groupOf(createMushroom(true, MUSHROOM_COLORS[0]!, 1.6, 1.5, v)), has: ['skin'] },
  stars: { make: createStars, has: ['plastic'] },
};
const HIGH_POLY = DETAILS.filter((v) => v !== 'simple');

function stuffIn(shape: THREE.BufferGeometry, name: string, into = new Set<string>()): Set<string> {
  const finish = shape.getAttribute('finish');
  assert.equal(finish?.itemSize, 4, `${name} doesn't say what it's made of`);
  for (const code of new Set(Array.from({ length: finish.count }, (_, i) => finish.getW(i)))) {
    const { name: stuff } = readStuff(code);
    assert.ok(stuff, `${name} is made of ${code}, which isn't anything`);
    assert.notEqual(stuff, 'plain', `part of ${name} is left plain`);
    into.add(stuff);
  }
  return into;
}
/** What's drawn of it: a model's other versions are in it too, hidden. */
const meshesOf = (model: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  model.visible = true;
  model.traverseVisible((o) => { if (o instanceof THREE.Mesh) out.push(o); });
  return out;
};
const isClad = (mesh: THREE.Mesh) => (mesh.material as THREE.Material).defines?.CLADDING !== undefined;

afterEach(() => setCladding('none'));

test('every bit of every creature and event piece names a material that exists, and the right ones', () => {
  setCladding('light');
  for (const [name, { make, has }] of Object.entries(PIECES)) for (const v of HIGH_POLY) {
    const stuff = new Set<string>();
    for (const mesh of meshesOf(make(v))) {
      // Lights and marks aren't lit, and have no surface. Everything else has one.
      if (!(mesh.material instanceof THREE.MeshStandardMaterial)) continue;
      assert.ok(isClad(mesh), `part of the ${v} ${name} is a flat color`);
      stuffIn(mesh.geometry, `the ${v} ${name}`, stuff);
    }
    for (const one of has) assert.ok(stuff.has(one), `${v} ${name}: no ${one}, only ${[...stuff]}`);
  }
});

test('so does every vehicle: car paint under a clear coat, chrome, tires, seats and lights', () => {
  const has: Record<VehicleKind, string[]> = {
    kart: ['gloss', 'chrome', 'vinyl', 'metal', 'ripstop'], cart: ['gloss', 'chrome', 'vinyl', 'glass', 'leather'], car: ['gloss', 'chrome', 'vinyl', 'glass', 'felt'],
    trike: ['gloss', 'chrome', 'vinyl', 'timber'], tub: ['gloss', 'metal', 'water', 'foam'], basket: ['gloss', 'chrome', 'plastic'],
  };
  for (const kind of Object.keys(VEHICLES) as VehicleKind[]) for (const v of HIGH_POLY) {
    const stuff = stuffIn(bodyShape(kind, v, 0xff0000), `the ${v} ${kind}`);
    for (const one of has[kind]) assert.ok(stuff.has(one), `${v} ${kind}: no ${one}, only ${[...stuff]}`);
    for (const { radius, wide } of WHEELS[kind]) assert.ok(stuffIn(wheelShape(kind, v, radius, wide), `the ${kind}'s wheel`).has('tire'));
  }
  assert.ok(recipeOf('gloss')!.clear! > 0.5 && !recipeOf('chrome')!.clear);
  stuffIn(clayShape('arrow', 'lighter', arrowShape), 'the arrow');
});

test("the kraken and the tsunami too, and the kraken's skin stays put as it bends", () => {
  for (const v of HIGH_POLY) {
    const { mesh, bend } = createTentacle(v as 'full' | 'lighter');
    assert.deepEqual([...stuffIn(mesh.geometry, 'a tentacle')], ['slick']);
    const laid = mesh.geometry.getAttribute('laid');
    assert.equal(laid.count, mesh.geometry.getAttribute('position').count);
    const before = laid.array.slice();
    bend((s, into) => into.set(Math.sin(s) * 9, s * 20, 0), new THREE.Vector3(0, 0, 1), () => {});
    assert.deepEqual(laid.array, before);
    assert.ok([...stuffIn(clayShape('sucker', v, sucker), 'a sucker')].includes('slick'));
    assert.deepEqual([...stuffIn(waveShape(60, v === 'full'), 'the wave')], ['water']);
    assert.deepEqual([...stuffIn(floodShape(60, v === 'full'), 'the flood')], ['water']);
    assert.deepEqual([...stuffIn(foamShape(60, v === 'full'), 'the foam')], ['foam']);
  }
});

test('each quality level draws its own: the simple ones with no materials at Low, light at Medium, and everything at High', () => {
  for (const level of ['low', 'medium', 'high'] as const) {
    setCladding(claddingAt(LEVELS[level]));
    assert.equal(claddingNow().cladding, { low: 'none', medium: 'light', high: 'full' }[level]);
    const define = { low: undefined, medium: 1, high: 2 }[level];
    for (const look of [clayMaterial(), waveLook(), floodLook(), createTentacle('lighter').mesh.material as THREE.Material]) assert.equal(look.defines!.CLADDING, define, level);
  }
  // Low's models are the plain ones they always were.
  setCladding('light');
  for (const [name, { make }] of Object.entries(PIECES)) for (const mesh of meshesOf(make('simple'))) assert.ok(!isClad(mesh), `the simple ${name} has a material`);
});

test('what glows still glows, and what is see-through still is', () => {
  const cap = (v: Detail) => {
    const lit = meshesOf(groupOf(createMushroom(true, MUSHROOM_COLORS[1]!, 1.6, 1.5, v))).map((m) => m.material as THREE.MeshStandardMaterial);
    glowMushrooms(1, 0);
    return Math.max(...lit.map((m) => m.emissiveIntensity));
  };
  // As brightly at night in every version, but for their slow shimmer.
  for (const v of DETAILS) assert.ok(cap(v) > 0.8, `${v}: ${cap(v)}`);
  for (const v of HIGH_POLY) {
    const ufo = meshesOf(groupOf(createUfo(v))).map((m) => m.material as THREE.MeshBasicMaterial);
    assert.ok(ufo.some((m) => m.blending === THREE.AdditiveBlending && m.transparent), 'its beam');
    assert.ok(ufo.some((m) => m instanceof THREE.MeshStandardMaterial && m.transparent && m.opacity < 0.5), 'its dome');
    // The bright parts of a lamp or an alien's gun keep all of their glow.
    const finish = createAlien(v).group.children.flatMap(meshesOf).map((m) => m.geometry.getAttribute('finish')).filter(Boolean);
    assert.ok(finish.some((f) => Array.from({ length: f.count }, (_, i) => f.getZ(i)).some((glow) => glow > 1.5)));
  }
  assert.ok(waveLook().transparent && floodLook().transparent);
});

test('a lock of fur or a feather keeps its own spot of the picture in the same one number', () => {
  for (const name of MATERIAL_NAMES) for (const [along, across] of [[0, 0], [1, 1], [0.2, 0.8]] as const) {
    const code = spotStuff(name, spotCode(along, across));
    assert.equal(Math.fround(code), code, 'the graphics card keeps it exactly');
    const back = readStuff(code);
    assert.equal(back.name, name);
    assert.equal(back.grain, 3);
    assert.ok(Math.abs(back.spot!.along - along) < 1e-6 && Math.abs(back.spot!.across - across) < 1e-6);
  }
  // Each feather is one whole feather of the picture, its shaft down the middle, and never runs over its edge.
  for (let i = 0; i < 60; i++) {
    const at = (x: number, y: number) => readStuff(spotStuff('feather', spotFor('feather', i, x, y))).spot!;
    const [left, right, root, tip] = [at(-1, 0.5), at(1, 0.5), at(0, 0), at(0, 1)];
    const column = Math.floor(left.across * FEATHERS.across);
    assert.equal(Math.floor(right.across * FEATHERS.across), column);
    assert.ok(Math.abs(root.across * FEATHERS.across - column - 0.5) < 0.02);
    assert.ok(tip.along > root.along && tip.along - root.along <= 1 / FEATHERS.along + 1e-6 && tip.along <= 1);
  }
});

test("materials that share another's pictures take no more memory", () => {
  for (const name of MATERIAL_NAMES) {
    const layer = layerOf(name);
    assert.ok(layer >= 0 && layer < LAYERS.length, name);
    assert.equal(LAYERS[layer], recipeOf(name)?.like ?? name);
  }
  assert.ok(MATERIAL_NAMES.length > LAYERS.length);
  assert.ok(MATERIAL_NAMES.length <= 40, 'the shader has room for what it needs to know about each');
  assert.equal(libraryBytes('full'), Math.round(512 * 512 * 4 * 2 * LAYERS.length * (4 / 3)));
});
