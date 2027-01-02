import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena } from '../src/arena.ts';
import { createGarage } from '../src/garage.ts';
import { createPerson } from '../src/models.ts';
import { keepPlaces, placeAll } from '../src/places.ts';
import { vehiclesIn } from '../src/vehicles.ts';

/** Checks that everything showing is drawn just where three.js would have it, working every bit out again. Returns how many things that was. */
function allInPlace(scene: THREE.Object3D, when: string): number {
  let n = 0;
  const check = (o: THREE.Object3D, under: THREE.Matrix4 | null) => {
    if (!o.visible) return;
    const own = o.matrixAutoUpdate ? new THREE.Matrix4().compose(o.position, o.quaternion, o.scale) : o.matrix.clone();
    if (under) own.premultiply(under);
    for (let i = 0; i < 16; i++) assert.ok(Math.abs(own.elements[i]! - o.matrixWorld.elements[i]!) < 1e-9, `${when}: ${o.type} ${o.name} is drawn somewhere else`);
    if (o instanceof THREE.SkinnedMesh) {
      const back = own.clone().invert();
      for (let i = 0; i < 16; i++) assert.ok(Math.abs(back.elements[i]! - o.bindMatrixInverse.elements[i]!) < 1e-9, `${when}: a body's skin has come off it`);
    }
    n++;
    for (const child of o.children) check(child, own);
  };
  check(scene, null);
  return n;
}
/** How many things have their place worked out while this runs. */
function workedOut(run: () => void): number {
  const was = THREE.Matrix4.prototype.multiplyMatrices;
  let n = 0;
  THREE.Matrix4.prototype.multiplyMatrices = function (a, b) { n++; return was.call(this, a, b); };
  try { run(); } finally { THREE.Matrix4.prototype.multiplyMatrices = was; }
  return n;
}
/** A few things on things on things. */
function pile() {
  const scene = new THREE.Scene();
  const list = [0, 1, 2, 3].map((i) => Object.assign(new THREE.Group(), { name: `thing ${i}` }));
  list.reduce((under: THREE.Object3D, o) => { under.add(o); return o; }, scene);
  list.forEach((o, i) => { o.position.set(i, 1, 2); o.rotation.y = i; });
  return { scene, list: list as [THREE.Group, THREE.Group, THREE.Group, THREE.Group] };
}

test("what hasn't moved isn't worked out again, and neither is anything hidden", () => {
  const { scene, list: [a, b, c] } = pile();
  const frame = () => workedOut(() => placeAll(scene));
  assert.ok(frame() >= 4);
  assert.equal(frame(), 0, 'nothing has moved');
  c.position.x = 9;
  assert.equal(frame(), 2, 'it, and what is on it');
  allInPlace(scene, 'after moving');
  a.visible = false;
  a.position.x = 4;
  b.rotation.x = 1;
  assert.equal(frame(), 0, 'it moved while it was hidden');
  a.visible = true;
  assert.equal(frame(), 4);
  allInPlace(scene, 'showing again');
});

test('whatever starts to move is drawn where it is: turned, grown, handed to something else, placed by hand or moved and put back', () => {
  const { scene, list: [a, b, c, d] } = pile();
  const frame = (when: string) => { placeAll(scene); allInPlace(scene, when); };
  frame('at the start');
  a.rotation.z = 0.4;
  frame('turned');
  b.scale.setScalar(2);
  frame('grown');
  const other = new THREE.Group();
  other.position.set(50, 0, 0);
  scene.add(other);
  other.add(d);
  frame('handed over');
  other.visible = false;
  c.add(d);
  frame('and back');
  c.matrixAutoUpdate = false;
  c.matrix.makeTranslation(7, 8, 9);
  frame('placed by hand');
  c.matrix.elements[12] = 1;
  frame('placed by hand again');
  // three.js works out some places itself, for `localToWorld`: here while something's somewhere else for a moment.
  const { x } = a.position;
  a.position.x = 1000;
  d.localToWorld(new THREE.Vector3());
  a.updateMatrixWorld(true);
  a.position.x = x;
  frame('moved and put back');
  // And it's what a scene does when it's drawn.
  keepPlaces(scene);
  b.position.y = 3;
  scene.updateMatrixWorld();
  allInPlace(scene, 'as it is drawn');
});

test('a person is drawn where they are, however they are posed and in every version, and hardly costs anything standing still', () => {
  const scene = new THREE.Scene();
  const person = createPerson('#ff5d5d', 0);
  scene.add(person.group);
  for (const version of ['simple', 'lighter', 'full', 'simple'] as const) {
    person.detail(version);
    placeAll(scene);
    assert.ok(allInPlace(scene, version) > 20);
    person.group.position.x += 3;
    person.group.rotation.y += 0.7;
    placeAll(scene);
    allInPlace(scene, `${version}, moved`);
    assert.equal(workedOut(() => placeAll(scene)), 0);
  }
});

test('a parked vehicle costs nothing, and drives off as soon as someone does', () => {
  const arena = buildArena('suburbs', 5);
  const scene = new THREE.Scene();
  const garage = createGarage(scene, arena, () => 'simple', () => 'simple');
  const parked = vehiclesIn(arena, { vehicles: [], broken: [] });
  const car = parked[0]!;
  const show = (list: typeof parked, time: number) => { garage.show(list, car, 1 / 60, time, true); placeAll(scene); allInPlace(scene, `at ${time} s`); };
  for (let i = 0; i < 240; i++) garage.show(parked, car, 1 / 60, i / 60, true);
  show(parked, 4);
  const again = workedOut(() => { garage.show(parked, car, 1 / 60, 4.02, true); placeAll(scene); });
  assert.ok(again < 3, `${again} things worked out with every vehicle parked`);
  for (let i = 1; i <= 30; i++) show(parked.map((v) => (v === car ? { ...v, x: v.x + i * 0.2, yaw: v.yaw + i * 0.02, vx: 12, driver: 'a' } : v)), 4 + i / 60);
  const seat = garage.seat(car.id, car.kind)!;
  assert.ok(Math.abs(seat.x - car.x) > 4, 'whoever is driving is in it');
});
