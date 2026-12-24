import * as THREE from 'three';
import { FAR_DOWN, onTable } from './town.ts';
import type { Lot } from './town.ts';

/** Flying blocks, puffs of dust, and the heaps that are left. Each browser makes up its own, just for show. */

const GRAVITY = 18;

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; turn: number; size: number; age: number; lasts: number }
interface Puff { x: number; y: number; z: number; vx: number; vz: number; vy: number; size: number; age: number; lasts: number }

const away = (): number => Math.random() * 2 - 1;

export function createBits(scene: THREE.Scene, modest: boolean) {
  /** How many can be about at once. Any more, and the oldest go. */
  let most = modest ? 110 : 420;
  let mostPuffs = modest ? 36 : 130;
  /** A slow device gets fewer for each thing that breaks, too. */
  let share = modest ? 0.4 : 1;

  const instanced = (shape: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const mesh = new THREE.InstancedMesh(shape, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color(0xffffff));
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const blocks = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), most);
  const dust = instanced(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xf3ead8, emissive: 0x4a4438 }), mostPuffs);
  const heaps = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 420);
  heaps.receiveShadow = true;
  const bits: (Bit & { color: THREE.Color })[] = [];
  const puffs: Puff[] = [];
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();

  function puff(x: number, y: number, z: number, count: number, size: number, speed: number) {
    for (let i = 0; i < Math.ceil(count * share); i++) {
      if (puffs.length >= mostPuffs) puffs.shift();
      const a = Math.random() * Math.PI * 2;
      puffs.push({ x: x + Math.cos(a) * 0.3, y: y + Math.random() * 0.3, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * speed * (0.5 + Math.random()), vz: Math.sin(a) * speed * (0.5 + Math.random()), vy: 0.5 + Math.random(), size: size * (0.6 + Math.random() * 0.7), age: 0, lasts: 0.55 + Math.random() * 0.5 });
    }
  }

  return {
    puff,
    /** Bits of a building, from a block this big. They fly off all round, and mostly `yaw`'s way if there is one. */
    burst(at: { x: number; y: number; z: number }, w: number, d: number, color: number, count: number, yaw: number | null = null) {
      const [px, pz] = yaw === null ? [0, 0] : [Math.sin(yaw) * 2.5, Math.cos(yaw) * 2.5];
      for (let i = 0; i < Math.ceil(count * share); i++) {
        if (bits.length >= most) bits.shift();
        const [ox, oz] = [away() * 0.5, away() * 0.5];
        tint.set(i % 5 === 0 ? 0xfff6e2 : color);
        bits.push({
          x: at.x + ox * w, y: at.y + Math.random() * 0.6, z: at.z + oz * d, vx: ox * 6 + px + away(), vy: 2.5 + Math.random() * 4.5, vz: oz * 6 + pz + away(),
          spin: away() * 12, turn: Math.random() * 6, size: 0.1 + Math.random() * 0.17, age: 0, lasts: 1 + Math.random() * 0.9, color: tint.clone().multiplyScalar(0.85 + Math.random() * 0.25),
        });
      }
    },
    /** What's left where a building was. You can walk over it. */
    heap({ x, z, w, d }: Lot, color: number) {
      for (let i = 0; i < 11 && heaps.count < 420; i++) {
        const size = 0.14 + Math.random() * 0.2;
        pose.position.set(x + away() * w * 0.46, size * 0.25, z + away() * d * 0.46);
        pose.rotation.set(away() * 0.4, Math.random() * 6, away() * 0.4);
        pose.scale.set(size * 1.5, size * 0.7, size);
        pose.updateMatrix();
        heaps.setMatrixAt(heaps.count, pose.matrix);
        heaps.setColorAt(heaps.count, tint.set(i % 4 === 0 ? 0xd8cbb0 : color).multiplyScalar(0.8 + Math.random() * 0.2));
        heaps.count++;
      }
      heaps.instanceMatrix.needsUpdate = true;
      heaps.instanceColor!.needsUpdate = true;
    },
    clear() {
      heaps.count = 0;
      bits.length = puffs.length = 0;
    },
    /** For a device that can't keep up. */
    fewer() {
      most = Math.min(most, 110);
      mostPuffs = Math.min(mostPuffs, 36);
      share = Math.min(share, 0.4);
    },
    update(dt: number) {
      const drag = Math.exp(-0.6 * dt);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]!;
        b.age += dt;
        if (b.age >= b.lasts || b.y < FAR_DOWN / 2) {
          bits.splice(i, 1);
          continue;
        }
        b.vy -= GRAVITY * dt;
        b.vx *= drag;
        b.vz *= drag;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.turn += b.spin * dt;
        if (b.y < b.size / 2 && b.y > -0.4 && b.vy < 0 && onTable(b.x, b.z)) {
          b.y = b.size / 2;
          b.vy *= -0.35;
          b.vx *= 0.6;
          b.vz *= 0.6;
          b.spin *= 0.5;
        }
      }
      bits.forEach((b, i) => {
        pose.position.set(b.x, b.y, b.z);
        pose.rotation.set(b.turn, b.turn * 0.7, 0);
        pose.scale.setScalar(b.size * Math.min(1, (b.lasts - b.age) * 4));
        pose.updateMatrix();
        blocks.setMatrixAt(i, pose.matrix);
        blocks.setColorAt(i, b.color);
      });
      blocks.count = bits.length;
      blocks.instanceMatrix.needsUpdate = true;
      blocks.instanceColor!.needsUpdate = true;

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]!;
        p.age += dt;
        if (p.age >= p.lasts) {
          puffs.splice(i, 1);
          continue;
        }
        const slow = Math.exp(-3 * dt);
        p.vx *= slow;
        p.vz *= slow;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      pose.rotation.set(0, 0, 0);
      puffs.forEach((p, i) => {
        const t = p.age / p.lasts;
        pose.position.set(p.x, p.y, p.z);
        pose.scale.setScalar(p.size * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)));
        pose.updateMatrix();
        dust.setMatrixAt(i, pose.matrix);
      });
      dust.count = puffs.length;
      dust.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Rings that spread out where someone lands, or gets hit. */
export function createRings(scene: THREE.Scene) {
  const shape = new THREE.RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 20 }, () => {
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    mesh.renderOrder = 5;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, age: 1, size: 1 };
  });
  let next = 0;
  return {
    add(at: { x: number; y: number; z: number }, size: number, color = '#ffffff') {
      const ring = rings[next++ % rings.length]!;
      ring.mesh.position.set(at.x, at.y + 0.1, at.z);
      ring.mesh.material.color.set(color);
      ring.age = 0;
      ring.size = size;
    },
    update(dt: number) {
      for (const ring of rings) {
        ring.age = Math.min(1, ring.age + dt * 3);
        ring.mesh.visible = ring.age < 1;
        ring.mesh.scale.setScalar(0.3 + (ring.size - 0.3) * (1 - (1 - ring.age) ** 2));
        ring.mesh.material.opacity = (1 - ring.age) * 0.9;
      }
    },
  };
}
