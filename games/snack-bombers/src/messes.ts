import * as THREE from 'three';
import { headOf, isHere, PEOPLE, personAt } from './beach.ts';
import { landing, splatOf } from './bombs.ts';
import { clamp, topAt } from './physics.ts';
import type { Body } from './physics.ts';
import { HOT_DOG, PIZZA } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import type { PatchView } from './shared.ts';
import { PATCH_REACH } from './tuning.ts';
import { reaches, WAVE_SECONDS } from './wave.ts';

/** The rings that show where your snack would land, and the messes on the sand when they do. */

/** What color each snack splats, in the order of SNACKS: the mess itself, and bits of it. */
export const SPLAT_COLORS: readonly (readonly [number, number, number])[] = [
  [0xffd23c, 0xf5b81f, 0xe32f33], [0xffc21f, 0xe0a050, 0xb5402c], [0xffb3cf, 0xfff3d6, 0xe32f33], [0x8fd6ff, 0xffffff, 0x2f9be8], [0xff4a55, 0xff8a90, 0x2f9a3f], [0xffc145, 0xd8362e, 0x3f9a3a],
];
const MESSES = 26;
const MESS_SECONDS = 9;
const DOTS = 26;

/** A round blob with a wobbly edge and a few drops flung out of it, lying flat, about 1 across from the middle. */
function blob(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = 0.76 + Math.sin(a * 7) * 0.14 + Math.sin(a * 3 + 1) * 0.1;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const drops = [0.4, 1.9, 3.3, 4.9].map((a) => new THREE.Shape().absarc(Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0.11, 0, Math.PI * 2));
  return new THREE.ShapeGeometry([shape, ...drops], 6).rotateX(-Math.PI / 2);
}

export function createMesses() {
  const group = new THREE.Group();
  const flat = (shape: THREE.BufferGeometry, count: number, opacity: number, order: number) => {
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }), count);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.setColorAt(0, new THREE.Color());
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const blobs = flat(blob(), MESSES * 2, 0.9, 1);
  const rings = flat(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), 6, 0.95, 5);
  const dots = flat(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), DOTS + 1, 0.8, 5);
  const messes: { x: number; y: number; z: number; size: number; kind: SnackKind; left: number }[] = [];
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  function put(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number, tint: number, yaw = 0) {
    pose.position.set(x, y, z);
    pose.rotation.y = yaw;
    pose.scale.setScalar(size);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, color.set(tint));
  }
  function done(mesh: THREE.InstancedMesh, count: number) {
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }

  return {
    group,
    add(kind: SnackKind, x: number, y: number, z: number, scale = 1) {
      messes.push({ kind, x, y, z, size: clamp(splatOf(kind).people * 0.5, 0.8, 1.8) * scale, left: MESS_SECONDS });
      if (messes.length > MESSES) messes.shift();
    },
    /** `aim` is your own gull if it's carrying something, and `people` is who can be splatted. Says if the ring's on somebody. */
    update(dt: number, patches: readonly PatchView[], aim: { body: Body; kind: SnackKind; time: number; wave: number; crowd: number; crossed: (person: number) => boolean } | null, now: number, still: boolean, sea = -1): boolean {
      let n = 0;
      // The big wave cleans up.
      if (sea > 0 && sea < WAVE_SECONDS) for (let i = messes.length - 1; i >= 0; i--) if (messes[i]!.y < 1 && sea > reaches(messes[i]!.z)) messes.splice(i, 1);
      for (const [id, x, y, z, left] of patches.slice(0, MESSES)) put(blobs, n++, x, y + 0.075, z, PATCH_REACH * Math.min(1, left), SPLAT_COLORS[2]![0], id);
      messes.forEach((m, i) => {
        m.left -= dt;
        // A fresh one spreads, and an old one soaks in.
        put(blobs, n++, m.x, m.y + 0.06 + i * 0.0006, m.z, m.size * Math.min(1, (MESS_SECONDS - m.left) * 7 + 0.3, m.left), SPLAT_COLORS[m.kind]![0], m.x + m.z);
      });
      while (messes[0] && messes[0].left <= 0) messes.shift();
      done(blobs, n);

      let onSomebody = false;
      let [ringed, dotted] = [0, 0];
      if (aim) {
        const { touches, path } = landing(aim.body, aim.kind);
        const { people } = splatOf(aim.kind);
        const hits = (at: { x: number; y: number; z: number }) => PEOPLE.some((p, i) => {
          if (aim.crossed(i) || !isHere(p, aim.crowd)) return false;
          const who = personAt(p, aim.time, aim.wave);
          return at.y < who.y + headOf(p, who.afloat > 0.5) + 1 && Math.hypot(who.x - at.x, who.z - at.z) < people;
        });
        const through = aim.kind === HOT_DOG || aim.kind === PIZZA;
        onSomebody = (aim.kind === PIZZA ? path : touches).some(hits);
        const tint = onSomebody ? 0xff4a1f : 0xffe14a;
        const beat = still ? 1 : 1 + Math.sin(now / (onSomebody ? 70 : 170)) * (onSomebody ? 0.12 : 0.05);
        const shown = aim.kind === PIZZA ? touches.slice(-1) : touches;
        shown.slice(0, 5).forEach((at, i) => {
          const y = at.y - 0.18;
          put(rings, ringed++, at.x, y, at.z, people * beat * (1 - i * 0.14), tint);
          if (i === 0) put(dots, dotted++, at.x, y, at.z, 0.24, tint);
        });
        // The ones that travel show the way they'll go, along the ground.
        if (through) for (let i = 2; i < path.length && dotted < DOTS; i += 2) {
          const at = path[i]!;
          put(dots, dotted++, at.x, topAt(at.x, at.z, at.y + 0.5) + 0.15, at.z, 0.16, tint);
        }
      }
      done(rings, ringed);
      done(dots, dotted);
      return onSomebody;
    },
    clear() { messes.length = 0; },
  };
}
