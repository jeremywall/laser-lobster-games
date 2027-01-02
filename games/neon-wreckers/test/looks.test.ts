import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { RIM_RADIUS } from '../src/arena.ts';
import { SIGNS } from '../src/backdrop.ts';
import { CARS } from '../src/bodies.ts';
import { WHEELS } from '../src/models.ts';
import { longestGap, arenaShape, Arena } from '../src/scene.ts';
import { FINISH } from '../src/shapes.ts';
import { KINDS } from '../src/shared.ts';
import { placeOf } from '../src/stage.ts';

test('there are six cars, about the same size, and mostly in the player\'s color', () => {
  assert.equal(CARS.length, KINDS);
  for (const { name, build, roof, back } of CARS) {
    const g = build().done();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    assert.ok(min.y > 0.1 && min.y < 0.35, `${name}'s bottom is at ${min.y}`);
    assert.ok(max.x - min.x > 1.9 && max.x - min.x < 2.4, `${name} is ${max.x - min.x} wide`);
    assert.ok(max.z - min.z > 3.6 && max.z - min.z < 5.5, `${name} is ${max.z - min.z} long`);
    for (const w of WHEELS) assert.ok(w.z > min.z && w.z < max.z, `${name}'s wheels are under it`);
    assert.ok(Math.abs(back - min.z) < 0.25, `${name}'s tail`);
    assert.ok(roof > 1 && roof <= max.y + 0.3, `${name}'s roof`);
    const [at, finish] = [g.getAttribute('position'), g.getAttribute('finish')];
    assert.ok(at.count / 3 < 230, `${name} has ${at.count / 3} triangles`);
    // How much of what faces you from above and behind is paint. Things behind other things count too, so what you really see is more.
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const eye = new THREE.Vector3(0.3, 0.6, -0.7).normalize();
    let paint = 0;
    let all = 0;
    for (let i = 0; i < at.count; i += 3) {
      [a, b, c].forEach((p, k) => p.fromBufferAttribute(at, i + k));
      const size = Math.max(0, b.sub(a).cross(c.sub(a)).dot(eye));
      all += size;
      if (finish.getX(i) === FINISH.paint) paint += size;
    }
    assert.ok(paint / all > 0.33, `${name} is ${paint / all} paint`);
  }
});

test('leaving out what\'s out of view never leaves out anything in it', () => {
  assert.deepEqual(longestGap([true, true, true]), [0, 0]);
  assert.deepEqual(longestGap([false, false, false]), [0, 3]);
  assert.deepEqual(longestGap([false, true, false, true, false, false]), [4, 3]);
  const arena = new Arena(new THREE.Material());
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.5, 900);
  const view = new THREE.Frustum();
  const at = arena.rest.geometry.getAttribute('position');
  const index = arena.rest.geometry.index!;
  const half = index.count / 2;
  const all = arenaShape().getAttribute('position').count;
  assert.equal(arena.core.geometry.index!.count + half, all);
  const p = new THREE.Vector3();
  let least = 1;
  for (const r of [0, 60, 110, 170]) {
    for (let k = 0; k < 12; k++) {
      camera.position.set(r, 6, 0);
      camera.lookAt(r + Math.cos(k * 0.55), 6, Math.sin(k * 0.55));
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      arena.show(view);
      const { start, count } = arena.rest.geometry.drawRange;
      const drawn = new Set<number>();
      for (let i = start; i < start + count; i++) drawn.add(index.getX(i));
      assert.ok(start + count <= index.count);
      for (let i = 0; i < half; i++) {
        const corner = index.getX(i);
        if (!drawn.has(corner)) assert.ok(!view.containsPoint(p.fromBufferAttribute(at, corner)), `missing at ${p.toArray()} from ${r}, ${k}`);
      }
      least = Math.min(least, count / half);
    }
  }
  assert.ok(least < 0.5, `at best it still draws ${least}`);
});

test('the palms and signs all stand outside the rim', () => {
  const at = arenaShape().getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    // Nothing else is this high.
    if (at.getY(i) > 18) assert.ok(Math.hypot(at.getX(i), at.getZ(i)) > RIM_RADIUS, `something's ${at.getY(i)} up inside`);
  }
  assert.ok(SIGNS.every((s) => s.big.length > 4 && s.small.length > 4));
});

test('people with the same score share a place, and the next one down is counted past them', () => {
  const scores = [9, 7, 7, 3];
  assert.deepEqual(scores.map((s) => placeOf(scores, s)), [1, 2, 2, 4]);
});
