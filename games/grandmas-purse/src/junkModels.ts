import * as THREE from 'three';
import { takeShadow } from './hand.ts';
import type { HandShadow } from './hand.ts';
import { groundAt, slopeAt } from './purse.ts';
import type { JunkKind } from './shared.ts';

/**
 * Loose tissues, wrappers and receipts. Each is one crinkled sheet, a bump in the middle and thin at the edges: nearly flat
 * when it's lying about, and pulled up tall over whoever is hiding under it.
 */

const SIZE: Record<JunkKind, [number, number]> = { tissue: [1.5, 1.5], wrapper: [1.85, 1.3], receipt: [1.05, 1.9] };
/** How tall it is lying about, and on someone. */
const LOW = 0.3;
const TALL = 1.35;

function painted(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const DRAW: Record<JunkKind, () => THREE.CanvasTexture> = {
  tissue: () => painted(128, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#c9def2';
    g.lineWidth = 4;
    g.strokeRect(9, 9, 110, 110);
    g.fillStyle = '#d5e6f6';
    for (let i = 0; i < 9; i++) g.fillRect(16 + i * 11, 13, 4, 4);
    for (let i = 0; i < 9; i++) g.fillRect(16 + i * 11, 111, 4, 4);
  }),
  wrapper: () => painted(192, 128, (g) => {
    g.fillStyle = '#ffb02e';
    g.fillRect(0, 0, 192, 128);
    g.fillStyle = '#e8432e';
    for (let i = -3; i < 9; i++) {
      g.beginPath();
      g.moveTo(i * 32, 0); g.lineTo(i * 32 + 15, 0); g.lineTo(i * 32 + 79, 128); g.lineTo(i * 32 + 64, 128);
      g.fill();
    }
  }),
  receipt: () => painted(128, 256, (g) => {
    g.fillStyle = '#fffbea';
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#6a6a78';
    g.fillRect(30, 14, 68, 11);
    for (let y = 40; y < 190; y += 15) {
      g.fillRect(14, y, 34 + ((y * 7) % 30), 5);
      g.fillRect(94, y, 20, 5);
    }
    g.fillRect(14, 200, 100, 3);
    g.fillRect(14, 212, 40, 11);
    g.fillRect(80, 212, 34, 11);
  }),
};

function createSheet(kind: JunkKind): THREE.BufferGeometry {
  const [wide, long] = SIZE[kind];
  const shape = new THREE.PlaneGeometry(wide, long, 16, 16).rotateX(-Math.PI / 2);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    let [x, z] = [at.getX(i), at.getZ(i)];
    // A receipt is bent over like a tunnel, and the others drape all round.
    const out = kind === 'receipt' ? Math.abs(z) / (long * 0.5) : Math.hypot(x / wide, z / long) * 2;
    const bump = 1 - THREE.MathUtils.smoothstep(out, 0.35, 1);
    const crease = (Math.sin(x * 9 + z * 5) + Math.sin(z * 11 - x * 4)) * 0.03 * (kind === 'receipt' ? 0.4 : 1);
    // The wrapper is twisted at both ends.
    if (kind === 'wrapper') z *= 1 - 0.6 * THREE.MathUtils.smoothstep(Math.abs(x), 0.36, 0.6) * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.64, 0.9));
    // The tissue's corners flop about.
    if (kind === 'tissue') x += Math.sin(z * 7) * 0.05;
    at.setXYZ(i, x, Math.max(0.02, bump + crease + 0.05), z);
  }
  shape.computeVertexNormals();
  return shape;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Makes pieces of junk. The sheets and their pictures are shared. The hand's shadow falls on them too, so they never hide it. */
export function createJunkBox(scene: THREE.Scene, shadow: HandShadow) {
  const shapes = {} as Record<JunkKind, THREE.BufferGeometry>;
  const maps = {} as Record<JunkKind, THREE.CanvasTexture>;
  for (const kind of Object.keys(SIZE) as JunkKind[]) {
    shapes[kind] = createSheet(kind);
    maps[kind] = DRAW[kind]();
  }
  const slope = new THREE.Vector3();
  const lean = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  return {
    create(kind: JunkKind) {
      const material = takeShadow(kind === 'wrapper'
        ? new THREE.MeshPhongMaterial({ map: maps[kind], specular: 0x999999, shininess: 60, side: THREE.DoubleSide, emissive: 0x201008 })
        : new THREE.MeshLambertMaterial({ map: maps[kind], side: THREE.DoubleSide, emissive: 0x2a2a30 }), shadow);
      const mesh = new THREE.Mesh(shapes[kind], material);
      scene.add(mesh);
      let tall = 0;
      return {
        mesh,
        /** `over` is whether it's on someone, and `mine` whether that's you, when it's see-through. `wobble` is how fast they're going. */
        show(at: { x: number; y: number; z: number; yaw: number }, over: boolean, mine: boolean, wobble: number, time: number, dt: number) {
          tall += ((over ? 1 : 0) - tall) * (1 - Math.exp(-14 * dt));
          mesh.position.set(at.x, at.y + 0.03, at.z);
          const sway = tall * wobble;
          mesh.scale.set(1 + Math.sin(time * 11) * 0.05 * sway, LOW + (TALL - LOW) * tall + Math.sin(time * 13) * 0.08 * sway, 1);
          spin.setFromAxisAngle(UP, at.yaw);
          const [sx, sz] = !over && at.y - groundAt(at.x, at.z) < 0.1 ? slopeAt(at.x, at.z) : [0, 0];
          mesh.quaternion.copy(lean.setFromUnitVectors(UP, slope.set(-sx, 1, -sz).normalize())).multiply(spin);
          const clear = over && mine;
          if (material.transparent !== clear) {
            material.transparent = clear;
            material.opacity = clear ? 0.45 : 1;
            material.depthWrite = !clear;
            material.needsUpdate = true;
          }
        },
        remove() {
          scene.remove(mesh);
          material.dispose();
        },
      };
    },
  };
}
export type JunkModel = ReturnType<ReturnType<typeof createJunkBox>['create']>;
