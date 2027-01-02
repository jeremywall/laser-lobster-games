import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, MAP_KINDS } from '../src/arena.ts';
import { createGarage } from '../src/garage.ts';
import { isRealistic, light, lightUp, simplify } from '../src/lighting.ts';
import {
  createChest, createGhost, createGun, createKangaroo, createLootBox, createPad, createPerson, createPickup, createPigeon, createRidePigeon, createSasquatch, createShip,
  createUfo, statueOf,
} from '../src/models.ts';
import { LEVELS, simplyLit, stepDown } from '../src/quality.ts';
import type { Level } from '../src/quality.ts';
import { placeAll } from '../src/placing.ts';
import { vehiclesIn } from '../src/vehicles.ts';
import { createWorld } from '../src/world.ts';
import { pretendCanvas } from './canvas.ts';

pretendCanvas();

const materialsIn = (root: THREE.Object3D): THREE.Material[] => {
  const all = new Set<THREE.Material>();
  root.traverseVisible((node) => {
    for (const m of [(node as Partial<THREE.Mesh>).material ?? []].flat()) all.add(m);
  });
  return [...all];
};
/** Gets a scene ready to draw at this rung, as client.ts does every frame. */
const draw = (scene: THREE.Scene, rung: number) => placeAll(scene, (node) => lightUp(node, simplyLit(rung)));
/** The shader a material would be built with: three.js asks it like this. */
function built(material: THREE.Material): string {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader as never, null as never);
  return shader.vertexShader + shader.fragmentShader;
}
const COSTLY = '#include <lights_physical_pars_fragment>';

test('the simple lighting is on at every rung the Quality button calls Low, and off at Medium and High', () => {
  assert.ok(simplyLit(LEVELS.low));
  assert.ok(!simplyLit(LEVELS.medium));
  assert.ok(!simplyLit(LEVELS.high));
  assert.ok(simplyLit(stepDown(LEVELS.medium)));
});

for (const kind of MAP_KINDS) {
  test(`at Low nothing on the ${kind} map, and nobody and nothing on it, uses the costly lighting`, () => {
    const arena = buildArena(kind, 7);
    const scene = new THREE.Scene();
    const world = createWorld(arena, LEVELS.low);
    scene.add(world.group);
    world.follow(0, 0);
    const garage = createGarage(scene, arena);
    garage.show(vehiclesIn(arena, { vehicles: [], broken: [] }), { x: 0, y: 0, z: 0 }, 1 / 60, 0, true);
    const person = createPerson('#ff0000', 0);
    scene.add(
      person.group, statueOf(person.group), createSasquatch().group, createPigeon().group, createRidePigeon().group, createShip().group, createChest(), createUfo().group,
      createKangaroo().group, createGhost('#00ff00').group, createLootBox().group, createPad(2), createGun('sniper').group, createPickup('shotgun'),
    );
    assert.ok(materialsIn(scene).some(isRealistic), 'they start out with it');
    draw(scene, LEVELS.low);
    const all = materialsIn(scene);
    assert.ok(all.length > 20);
    for (const m of all) {
      assert.ok(!isRealistic(m));
      if (m instanceof THREE.MeshStandardMaterial) assert.ok(!built(m).includes(COSTLY));
    }
  });
}

test('switching Low, Medium, High and back leaves the right lighting on, even on what was hidden at the time', () => {
  const scene = new THREE.Scene();
  const world = createWorld(buildArena('island', 7), LEVELS.high);
  scene.add(world.group);
  const late = createUfo().group;
  scene.add(late);
  // Paint is shared between models, so an earlier test may have left some of it simple.
  draw(scene, LEVELS.high);
  const before = new Map(materialsIn(scene).map((m) => [m, [m.onBeforeCompile, m.customProgramCacheKey]]));
  for (const level of ['high', 'low', 'medium', 'low', 'high', 'medium'] as Level[]) {
    late.visible = level !== 'low';
    world.setRung(LEVELS[level]);
    draw(scene, LEVELS[level]);
    late.visible = true;
    draw(scene, LEVELS[level]);
    for (const m of materialsIn(scene)) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      assert.equal(isRealistic(m), level !== 'low', level);
      // At Medium and High a material is just as it was made.
      if (level !== 'low' && before.has(m)) assert.deepEqual([m.onBeforeCompile, m.customProgramCacheKey], before.get(m));
    }
  }
});

test('a material is only built again when its lighting changes, and tells the two apart', () => {
  const m = new THREE.MeshStandardMaterial();
  const key = m.customProgramCacheKey();
  const version = m.version;
  light(m, false);
  assert.equal(m.version, version);
  light(m, true);
  light(m, true);
  assert.equal(m.version, version + 1);
  assert.notEqual(m.customProgramCacheKey(), key);
  light(m, false);
  assert.equal(m.version, version + 2);
  assert.equal(m.customProgramCacheKey(), key);
  const plain = new THREE.MeshBasicMaterial();
  light(plain, true);
  assert.equal(plain.version, 0);
});

test('smooth and metal things still glint at Low, and wind and other changes of their own stay on', () => {
  const shaderOf = (options: THREE.MeshStandardMaterialParameters) => {
    const shader = { vertexShader: '', fragmentShader: '' };
    simplify(shader, new THREE.MeshStandardMaterial(options));
    return shader.fragmentShader;
  };
  assert.ok(shaderOf({ roughness: 0.06 }).includes('#define GLINT'));
  assert.ok(shaderOf({ roughness: 0.6, metalness: 0.5 }).includes('#define GLINT'));
  assert.ok(!shaderOf({ roughness: 0.9 }).includes('#define GLINT'));
  // Nothing was left unswapped, in case three.js renames its parts.
  for (const part of ['lights_lambert_pars_fragment', 'lights_lambert_fragment', 'bumpmap_pars_fragment']) assert.ok(!shaderOf({}).includes(`<${part}>`), part);
  assert.equal(shaderOf({}).match(/texture2D\( bumpMap/g)?.length, 1);

  const swaying = new THREE.MeshStandardMaterial();
  swaying.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'SWAY'); };
  swaying.customProgramCacheKey = () => 'sway';
  light(swaying, true);
  const made = built(swaying);
  assert.ok(made.includes('SWAY') && !made.includes(COSTLY));
  assert.match(swaying.customProgramCacheKey(), /sway/);
});
