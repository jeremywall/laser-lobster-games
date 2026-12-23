import * as THREE from 'three';
import { KITES, isHere, PEOPLE, STRING_BITS, stringOf } from './beach.ts';
import { clamp } from './physics.ts';
import { paint, Sculpture } from './shapes.ts';

/** The kites, and their strings, which are hung with little flags all the way up so nobody can miss them. Well, not that way. */

const PAIRS = [[0xe5484d, 0xffd23c], [0x7a4fd6, 0x52e0d0], [0x35a06f, 0xffe066], [0xff6fa3, 0x3f7fd6]] as const;
const FLAGS = 14;
/** Strings and flags are drawn bigger further off, and smaller right by the camera: from this far, growing this slowly, down to and up to this much. */
const GROW = { from: 14, per: 26, least: 0.55, most: 2.6 };
/** A string flutters harder when you're this near it. */
const CLOSE = 15;

/** A diamond with a cross on it and a face, standing up and facing -z, where the string is, with bows on its tail. */
function kiteShape([main, trim]: readonly [number, number]): THREE.BufferGeometry {
  const s = new Sculpture();
  s.tube(main, [0, 0.75, 0], [1.35, 1.5, 0.05], { top: 0, sides: 4 }).tube(trim, [0, -1.05, 0], [1.35, 2.1, 0.05], { top: 0, sides: 4, turn: [Math.PI, 0, 0] });
  s.box(0xffffff, [0, -0.2, -0.06], [0.09, 3.3, 0.05]).box(0xffffff, [0, 0.02, -0.06], [2.6, 0.09, 0.05]);
  for (const x of [-0.36, 0.36]) s.bead(0xffffff, [x, 0.35, -0.08], [0.2, 0.24, 0.06]).bead(0x1c2230, [x, 0.33, -0.14], [0.09, 0.12, 0.05]);
  s.bead(0xffffff, [0, -0.35, -0.08], [0.36, 0.12, 0.05]);
  for (let i = 0; i < 6; i++) {
    const [x, y] = [Math.sin(i * 1.1) * 0.45, -2.5 - i * 0.85];
    for (const side of [-1, 1]) s.tube(i % 2 ? main : trim, [x + side * 0.24, y, 0], [0.24, 0.42, 0.06], { top: 0, sides: 4, turn: [0, 0, (side * Math.PI) / 2] });
    s.box(0xffffff, [x * 0.6, y + 0.42, 0], [0.05, 0.9, 0.05]);
  }
  return s.shape();
}

export function createKites() {
  const group = new THREE.Group();
  const material = paint();
  const kites = KITES.map((_, i) => {
    const mesh = new THREE.Mesh(kiteShape(PAIRS[i % PAIRS.length]!), material);
    mesh.scale.setScalar(1.25);
    group.add(mesh);
    return mesh;
  });
  const many = (shape: THREE.BufferGeometry, count: number) => {
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
    mesh.frustumCulled = false;
    mesh.setColorAt(0, new THREE.Color());
    group.add(mesh);
    return mesh;
  };
  const strings = many(new THREE.CylinderGeometry(0.05, 0.05, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5), KITES.length * STRING_BITS);
  // A little triangle, hanging down from the string.
  const flag = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.42, 0, 0, 0.42, 0, 0, 0, -0.85, 0], 3));
  const flags = many(flag, KITES.length * FLAGS);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  const spot = new THREE.Vector3();
  const near = (x: number, y: number, z: number, camera: THREE.Vector3) => clamp(1 + (spot.set(x, y, z).distanceTo(camera) - GROW.from) / GROW.per, GROW.least, GROW.most);

  return {
    group,
    /** `you` is where your own gull is. */
    update(time: number, wave: number, crowd: number, camera: THREE.Vector3, you: { x: number; y: number; z: number } | null, still: boolean) {
      let [s, f] = [0, 0];
      KITES.forEach((kite, i) => {
        const mesh = kites[i]!;
        mesh.visible = isHere(PEOPLE[kite.who]!, crowd);
        if (!mesh.visible) return;
        const line = stringOf(kite, time, wave);
        const end = line[STRING_BITS]!;
        const start = line[0]!;
        mesh.position.set(end.x, end.y + 0.2, end.z);
        mesh.rotation.set(0.35, Math.atan2(end.x - start.x, end.z - start.z), still ? 0 : Math.sin(time * 1.9 + i) * 0.22, 'YXZ');
        for (let n = 0; n < STRING_BITS; n++) {
          const [a, b] = [line[n]!, line[n + 1]!];
          const thick = near((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, camera);
          pose.position.set(a.x, a.y, a.z);
          pose.lookAt(b.x, b.y, b.z);
          pose.scale.set(thick, thick, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
          pose.updateMatrix();
          strings.setMatrixAt(s, pose.matrix);
          strings.setColorAt(s++, color.set(0xffffff));
        }
        const yaw = Math.atan2(end.x - start.x, end.z - start.z) + Math.PI / 2;
        for (let n = 0; n < FLAGS; n++) {
          const along = ((n + 0.6) / FLAGS) * STRING_BITS;
          const [a, b, t] = [line[Math.floor(along)]!, line[Math.min(STRING_BITS, Math.floor(along) + 1)]!, along % 1];
          const [x, y, z] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
          const close = you ? clamp(1 - Math.hypot(x - you.x, y - you.y, z - you.z) / CLOSE, 0, 1) : 0;
          pose.position.set(x, y, z);
          pose.rotation.set(still ? 0 : Math.sin(time * (4 + close * 9) + n * 1.3) * 0.45, yaw, 0, 'YXZ');
          pose.scale.setScalar(near(x, y, z, camera) * (0.75 + close * 0.45));
          pose.updateMatrix();
          flags.setMatrixAt(f, pose.matrix);
          flags.setColorAt(f++, color.set(PAIRS[i % PAIRS.length]![n % 2]!));
        }
      });
      for (const [mesh, count] of [[strings, s], [flags, f]] as const) {
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    },
  };
}
