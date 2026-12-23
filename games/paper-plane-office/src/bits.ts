import * as THREE from 'three';

/** Little things that fly through the air, such as confetti, scraps of paper and sparks: a fixed number of them, all in one draw. */
export function createBits(count: number) {
  const mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshBasicMaterial(), count);
  mesh.frustumCulled = false;
  const bits = Array.from({ length: count }, () => ({ life: 0, span: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, fall: 0 }));
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, gone);
    mesh.setColorAt(i, color);
  }
  const pose = new THREE.Object3D();
  let next = 0;
  let most = count;
  return {
    mesh,
    /** `fall` is how hard gravity pulls: less than 0 drifts up, like smoke. */
    throw(tint: THREE.ColorRepresentation, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, span: number, fall = 14) {
      const i = next;
      next = (next + 1) % most;
      Object.assign(bits[i]!, { life: span, span, x, y, z, vx, vy, vz, size, fall });
      mesh.setColorAt(i, color.set(tint));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    update(dt: number) {
      let moved = false;
      bits.forEach((b, i) => {
        if (b.life <= 0) return;
        moved = true;
        b.life -= dt;
        b.vy -= b.fall * dt;
        b.x += b.vx * dt;
        b.y = Math.max(0.05, b.y + b.vy * dt);
        b.z += b.vz * dt;
        if (b.life <= 0) {
          mesh.setMatrixAt(i, gone);
          return;
        }
        pose.position.set(b.x, b.y, b.z);
        pose.rotation.set(b.life * 9, b.life * 7 + i, 0);
        pose.scale.setScalar(b.size * Math.min(1, (b.life / b.span) * 2));
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    },
    fewer() {
      most = Math.ceil(count / 3);
      next = 0;
    },
  };
}

export type Bits = ReturnType<typeof createBits>;
