import * as THREE from 'three';
import { paint, Sculpture } from './shapes.ts';
import { SNACKS } from './snacks.ts';
import type { SnackId } from './snacks.ts';

/** What the snacks look like: about 1.2 across and a good deal bigger than they should be. They sit on y = -0.35. */

const BUILDS: Record<SnackId, () => Sculpture> = {
  fries() {
    const s = new Sculpture();
    for (let i = 0; i < 11; i++) s.box(i % 3 ? 0xffd23c : 0xf5b81f, [((i * 0.37) % 0.56) - 0.28, 0.42 + ((i * 0.29) % 0.24), ((i * 0.53) % 0.26) - 0.13], [0.09, 0.62, 0.09], [((i % 3) - 1) * 0.12, i, ((i % 5) - 2) * 0.09]);
    return s.tube(0xe32f33, [0, 0.02, 0], [0.3, 0.74, 0.2], { top: 1.4, sides: 4, turn: [0, Math.PI / 4, 0] }).bead(0xffffff, [0, 0.05, 0.22], [0.13, 0.13, 0.06]);
  },
  hotdog() {
    const s = new Sculpture().ball(0xe0a050, [0, -0.1, 0.17], [0.72, 0.22, 0.2]).ball(0xe0a050, [0, -0.1, -0.17], [0.72, 0.22, 0.2]).ball(0xc78438, [0, -0.2, 0], [0.7, 0.15, 0.3]).ball(0xb5402c, [0, 0.07, 0], [0.82, 0.16, 0.16]);
    for (let i = 0; i < 9; i++) s.bead(0xffd91f, [-0.56 + i * 0.14, 0.22, i % 2 ? 0.05 : -0.05], [0.09, 0.05, 0.06]);
    return s;
  },
  icecream: () => new Sculpture().tube(0xd99a4e, [0, 0, 0], [0.1, 0.75, 0.1], { top: 2.9, sides: 9 }).tube(0xb87a35, [0, 0.33, 0], [0.31, 0.1, 0.31], { sides: 9 })
    .ball(0xffb3cf, [0, 0.52, 0], [0.37, 0.3, 0.37]).ball(0xfff3d6, [0, 0.86, 0], [0.3, 0.26, 0.3]).bead(0xe32f33, [0, 1.14, 0], [0.09, 0.09, 0.09]).box(0x7a4a24, [0.24, 0.96, 0], [0.09, 0.5, 0.09], [0, 0, -0.5]),
  soda: () => new Sculpture().tube(0x2f9be8, [0, 0.12, 0], [0.32, 0.86, 0.32], { sides: 14 }).tube(0xffffff, [0, 0.12, 0], [0.327, 0.28, 0.327], { sides: 14 }).bead(0xff8a1f, [0, 0.12, 0.3], [0.13, 0.11, 0.05])
    .tube(0xc9d2da, [0, 0.58, 0], [0.32, 0.07, 0.32], { top: 0.82, sides: 14 }).tube(0xc9d2da, [0, -0.32, 0], [0.26, 0.05, 0.26], { top: 1.2, sides: 14 }).tube(0xe32f33, [0.12, 0.84, 0], [0.045, 0.6, 0.045], { sides: 6, turn: [0, 0, -0.2] }),
  watermelon() {
    // Half of one, tipped toward you, with its red side up.
    const tilt = 0.45;
    const half = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const s = new Sculpture().add(half, 0x2f9a3f, [0, 0.34, 0], [0.86, 0.72, 0.86], [tilt, 0, 0]);
    const top = new THREE.Object3D();
    top.position.set(0, 0.34, 0);
    top.rotation.x = tilt;
    top.updateMatrix();
    const on = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(top.matrix).toArray();
    s.tube(0xdff5c0, on(0, 0.01, 0), [0.86, 0.04, 0.86], { sides: 16, turn: [tilt, 0, 0] }).tube(0xff4a55, on(0, 0.03, 0), [0.75, 0.05, 0.75], { sides: 16, turn: [tilt, 0, 0] });
    for (let i = 0; i < 9; i++) s.bead(0x2a1a1a, on(Math.sin(i * 2.4) * (0.2 + i * 0.05), 0.07, Math.cos(i * 2.4) * (0.2 + i * 0.05)), [0.045, 0.02, 0.065], [tilt, i, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.bead(0x1f6e2c, on(Math.sin(a) * 0.56, -0.34, Math.cos(a) * 0.56), [0.1, 0.3, 0.1], [Math.cos(a) * 0.9 + tilt, 0, -Math.sin(a) * 0.9]);
    }
    return s;
  },
  pizza() {
    const s = new Sculpture().tube(0xd9963f, [0, -0.24, 0], [1, 0.12, 1], { sides: 20 }).tube(0xffd05a, [0, -0.16, 0], [0.88, 0.1, 0.88], { sides: 20 });
    for (let i = 0; i < 14; i++) s.bead(0xe0a04a, [Math.sin((i / 14) * Math.PI * 2) * 0.92, -0.18, Math.cos((i / 14) * Math.PI * 2) * 0.92], [0.22, 0.12, 0.22]);
    for (const [x, z] of [[0, 0.05], [0.45, 0.3], [-0.4, 0.42], [0.1, -0.5], [-0.52, -0.2], [0.55, -0.25], [0.05, 0.62]] as const) s.tube(0xd8362e, [x, -0.09, z], [0.17, 0.05, 0.17], { sides: 8 });
    for (const [x, z] of [[0.25, -0.1], [-0.2, 0.25], [-0.25, -0.45], [0.35, 0.6], [-0.1, -0.2]] as const) s.bead(0x3f9a3a, [x, -0.09, z], [0.09, 0.04, 0.06], [0, x * 9, 0]);
    // A quarter of it turned a little, so you can see it's been sliced.
    return s.box(0xc78438, [0, -0.1, 0], [1.8, 0.03, 0.03], [0, 0.5, 0]).box(0xc78438, [0, -0.1, 0], [1.8, 0.03, 0.03], [0, 0.5 + Math.PI / 2, 0]);
  },
};

/** How high the middle of each has to be to sit on something. */
export const SITS = 0.35;
/** The rings of light under them, by what they're worth. */
const RINGS = [0xffffff, 0xffffff, 0xfff07a, 0xffffff, 0xffb01f, 0xff8a1f];

/** Every snack there is, wherever it is: on the beach, being carried, falling, and in the nests. Each kind is one draw, and so are all their rings. */
export function createSnacks(most: number) {
  const group = new THREE.Group();
  const material = paint();
  const meshes = SNACKS.map(({ id }) => {
    const mesh = new THREE.InstancedMesh(BUILDS[id]().shape(), material, most);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1.12, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }), 80);
  rings.frustumCulled = false;
  rings.renderOrder = 3;
  rings.setColorAt(0, new THREE.Color());
  group.add(rings);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let counts = meshes.map(() => 0);
  let ringed = 0;
  const ahead = new THREE.Vector3();
  const from = new THREE.Vector3();

  return {
    group,
    /** Starts a frame with nothing drawn. Anything behind the camera is left out. */
    begin(camera: THREE.Camera) {
      camera.getWorldDirection(ahead);
      from.copy(camera.position).addScaledVector(ahead, -3);
      counts = meshes.map(() => 0);
      ringed = 0;
    },
    add(kind: number, x: number, y: number, z: number, size = 1, yaw = 0, tip = 0, roll = 0) {
      const mesh = meshes[kind];
      if (!mesh || counts[kind]! >= most || (x - from.x) * ahead.x + (y - from.y) * ahead.y + (z - from.z) * ahead.z < 0) return;
      pose.position.set(x, y, z);
      pose.rotation.set(tip, yaw, roll, 'YXZ');
      pose.scale.setScalar(size);
      pose.updateMatrix();
      mesh.setMatrixAt(counts[kind]!++, pose.matrix);
    },
    ring(kind: number, x: number, y: number, z: number, size: number) {
      if (ringed >= 80) return;
      pose.position.set(x, y, z);
      pose.rotation.set(0, 0, 0);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      rings.setColorAt(ringed, color.set(RINGS[SNACKS[kind]!.points]!));
      rings.setMatrixAt(ringed++, pose.matrix);
    },
    end() {
      meshes.forEach((mesh, i) => {
        mesh.count = counts[i]!;
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      });
      rings.count = ringed;
      rings.visible = ringed > 0;
      rings.instanceMatrix.needsUpdate = true;
      rings.instanceColor!.needsUpdate = true;
    },
  };
}
