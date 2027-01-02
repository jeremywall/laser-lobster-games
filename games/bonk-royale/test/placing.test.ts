import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena } from '../src/arena.ts';
import { createGarage } from '../src/garage.ts';
import { createPerson } from '../src/models.ts';
import { placeAll } from '../src/placing.ts';
import { LEVELS } from '../src/quality.ts';
import { vehiclesIn } from '../src/vehicles.ts';
import { createWorld } from '../src/world.ts';
import { pretendCanvas } from './canvas.ts';

pretendCanvas();

/** Everything showing is where three.js would put it, worked out from scratch. */
function allInPlace(node: THREE.Object3D, under = new THREE.Matrix4()): number {
  if (!node.visible) return 0;
  const world = under.clone().multiply(new THREE.Matrix4().compose(node.position, node.quaternion, node.scale));
  world.elements.forEach((v, i) => assert.ok(Math.abs(v - node.matrixWorld.elements[i]!) < 1e-9, `${node.type} ${node.name}`));
  return node.children.reduce((n, child) => n + allInPlace(child, world), 1);
}
/** How many things have their places worked out while this runs. */
function worked(run: () => void): number {
  const { multiplyMatrices } = THREE.Matrix4.prototype;
  let n = 0;
  THREE.Matrix4.prototype.multiplyMatrices = function (a, b) {
    n++;
    return multiplyMatrices.call(this, a, b);
  };
  try { run(); } finally { THREE.Matrix4.prototype.multiplyMatrices = multiplyMatrices; }
  return n;
}
const box = (...at: [number, number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry());
  mesh.position.set(...at);
  return mesh;
};

test('a map that stands still is only worked out once, and three.js leaves the scene alone', () => {
  const scene = new THREE.Scene();
  const world = createWorld(buildArena('suburbs', 7), LEVELS.low);
  scene.add(world.group);
  world.follow(0, 0);
  assert.ok(worked(() => placeAll(scene)) > 20);
  assert.ok(allInPlace(scene) > 20);
  assert.equal(worked(() => placeAll(scene)), 0);
  assert.equal(scene.matrixWorldAutoUpdate, false);
  // A few steps on, chunks that come out of the fog are put in place.
  world.follow(150, 150);
  placeAll(scene);
  allInPlace(scene);
});

test('whatever moves, turns or grows takes everything on it along, and nothing else', () => {
  const scene = new THREE.Scene();
  const [stand, arm, hand, other] = [box(1, 0, 0), box(0, 1, 0), box(0, 0, 1), box(5, 5, 5)];
  scene.add(stand, other);
  stand.add(arm);
  arm.add(hand);
  placeAll(scene);
  for (const change of [() => { arm.position.x = 3; }, () => { arm.rotation.y = 1; }, () => { arm.scale.setScalar(2); }, () => { arm.quaternion.set(0, 0, 1, 0); }]) {
    change();
    assert.equal(worked(() => placeAll(scene)), 2);
    assert.equal(allInPlace(scene), 5);
  }
});

test('something hidden is skipped, and is in place as soon as it shows, wherever what it is on went meanwhile', () => {
  const scene = new THREE.Scene();
  const [body, disguise] = [box(0, 0, 0), box(0, 1, 0)];
  const lid = box(0, 1, 0);
  disguise.add(lid);
  body.add(disguise);
  scene.add(body);
  placeAll(scene);
  disguise.visible = false;
  body.position.set(4, 0, 2);
  assert.equal(worked(() => placeAll(scene)), 1);
  lid.position.y = 3;
  disguise.visible = true;
  placeAll(scene);
  assert.equal(allInPlace(scene), 4);
  // Handed to something else, without moving on it.
  const other = box(9, 9, 9);
  scene.add(other);
  other.add(disguise);
  placeAll(scene);
  assert.equal(allInPlace(scene), 5);
  // And a thing whose place someone else worked out early, such as a gun as it fires.
  body.position.x = -7;
  body.updateMatrixWorld(true);
  placeAll(scene);
  assert.equal(allInPlace(scene), 5);
});

test('a parked car that drives off, someone walking, and a falling thing are drawn where they are', () => {
  const arena = buildArena('suburbs', 7);
  const scene = new THREE.Scene();
  const garage = createGarage(scene, arena);
  const person = createPerson('#ff0000', 0);
  const crate = box(0, 30, 0);
  scene.add(person.group, crate);
  const car = vehiclesIn(arena, { vehicles: [], broken: [] })[0]!;
  const frame = (time: number) => {
    garage.show([car], car, 1 / 60, time, true);
    placeAll(scene);
    assert.ok(allInPlace(scene) > 20);
  };
  for (let i = 0; i < 30; i++) frame(i / 60);
  const group = scene.children.find((c) => c.visible && Math.abs(c.position.x - car.x) < 1e-9 && Math.abs(c.position.z - car.z) < 1e-9 && c !== crate)!;
  const from = group.matrixWorld.elements[12]!;
  for (let i = 30; i < 60; i++) {
    car.x += 0.2;
    car.yaw += 0.02;
    person.group.position.z += 0.1;
    crate.position.y -= 0.5;
    frame(i / 60);
  }
  assert.ok(Math.abs(group.matrixWorld.elements[12]! - from - 6) < 1e-6);
  assert.equal(crate.matrixWorld.elements[13], 15);
});
