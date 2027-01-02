import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, groundAt } from '../src/arena.ts';
import { createGarage } from '../src/garage.ts';
import { createPerson } from '../src/models.ts';
import { keepPlaces, placeAll } from '../src/places.ts';
import { LEVELS } from '../src/quality.ts';
import { vehiclesIn } from '../src/vehicles.ts';
import { createWorld, disposeAll } from '../src/world.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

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

/** Whether anything that shows has a copy standing right here. */
function copyAt(scene: THREE.Object3D, x: number, z: number): THREE.Matrix4 | null {
  const at = new THREE.Matrix4();
  let found: THREE.Matrix4 | null = null;
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.InstancedMesh)) return;
    for (let i = 0; i < o.count && !found; i++) {
      o.getMatrixAt(i, at);
      at.premultiply(o.matrixWorld);
      if (Math.hypot(at.elements[12]! - x, at.elements[14]! - z) < 0.01 && Math.abs(at.determinant()) > 1e-6) found = at.clone();
    }
  });
  return found;
}

test('the map costs next to nothing standing still, and a disguised player and a falling tree are drawn where they are on it', () => {
  const arena = buildArena('forest', 5);
  for (const level of ['low', 'high'] as const) {
    const scene = new THREE.Scene();
    const world = createWorld(arena, LEVELS[level]);
    scene.add(world.group);
    const draw = (when: string) => { world.follow(0, 0, 1); placeAll(scene); return allInPlace(scene, `${level}, ${when}`); };
    assert.ok(draw('at first') > 15);
    assert.equal(workedOut(() => { world.follow(0, 0, 1); world.update(0); placeAll(scene); }), 0, 'nobody moved');

    const bush = (x: number, z: number) => world.setProps([{ id: 1, kind: 'bush', x, y: groundAt(arena, x, z), z, yaw: 0 }]);
    for (const [x, z] of [[3.3, 4.4], [11.1, -7.7]] as const) {
      world.setProps([]);
      draw('before hiding');
      assert.equal(copyAt(scene, x, z), null);
      bush(x, z);
      draw('hiding');
      assert.ok(copyAt(scene, x, z), `someone is a bush at ${x}, ${z}`);
    }

    const index = arena.trees.reduce((best, t, i) => (Math.hypot(t.x, t.z) < Math.hypot(arena.trees[best]!.x, arena.trees[best]!.z) ? i : best), 0);
    const { x, z } = arena.trees[index]!;
    const upright = copyAt(scene, x, z)!;
    world.setTree(index, { way: 0, angle: 0.6 });
    draw('falling');
    // Its foot has swung out from where it stood.
    assert.ok(upright && !copyAt(scene, x, z), 'it leans');
    world.setTree(index, { way: 0, angle: 0 });
    draw('upright again');
    assert.ok(copyAt(scene, x, z));
    disposeAll(world.group);
  }
});
