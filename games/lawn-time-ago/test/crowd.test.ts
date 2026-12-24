import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Crowd } from '../src/crowd.ts';

test('only what the camera could see is drawn, however much there is all over the map', () => {
  const RANGE = 300;
  const places: THREE.Matrix4[] = [];
  for (let x = -600; x <= 600; x += 20) for (let z = -600; z <= 600; z += 20) places.push(new THREE.Matrix4().makeTranslation(x, 0, z));
  const crowd = new Crowd(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), places, RANGE);
  const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.5, 1000);
  const m = new THREE.Matrix4();
  for (const [x, z, yaw] of [[0, 0, 0], [250, -100, 2], [-300, 300, -1.3]] as const) {
    camera.position.set(x, 6, z);
    camera.lookAt(x + Math.sin(yaw), 6, z + Math.cos(yaw));
    camera.updateMatrixWorld();
    crowd.look(camera);
    assert.ok(crowd.mesh.count > 0 && crowd.mesh.count < places.length * 0.1, `${crowd.mesh.count} of ${places.length}`);
    /** The size of each copy that's drawn, by where it is. */
    const drawn = new Map<string, number>();
    for (let i = 0; i < crowd.mesh.count; i++) {
      crowd.mesh.getMatrixAt(i, m);
      const at = new THREE.Vector3().setFromMatrixPosition(m);
      drawn.set(`${at.x} ${at.z}`, new THREE.Vector3().setFromMatrixScale(m).x);
    }
    const picture = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const place of places) {
      const at = new THREE.Vector3().setFromMatrixPosition(place);
      const away = Math.hypot(at.x - x, at.z - z);
      const size = drawn.get(`${at.x} ${at.z}`);
      if (away >= RANGE) assert.equal(size, undefined, 'too far away');
      else if (picture.containsPoint(at)) assert.ok(size !== undefined && (away > RANGE - 40 || Math.abs(size - 1) < 1e-6), `the one at ${at.x} ${at.z} is missing`);
    }
  }
});
