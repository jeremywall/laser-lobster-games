import * as THREE from 'three';
import { PARK_X, PARK_Z, playhouse, trees, wall } from './park.ts';
import type { Spot, Tree } from './park.ts';
import { CAPSULE_POINTS, outline, shadeAt, sunAt } from './sun.ts';
import type { Capsule, Shape } from './sun.ts';

/** Draws the park, its sunlight and every shadow on the ground. The shadows' shapes come from sun.ts. */

const LAWN = [0x86c95a, 0x7cc052];
const MEADOW = 0x69a848;
const PATH = 0xe6d3a3;
const HEDGE = 0x3f8f4a;
const SAND = 0xf2dfa6;
const BRICK = 0xc9694f;
const BRICK_TOP = 0xe3a184;
const LEAF = [0x4fa84f, 0x46a05a, 0x5bb04a, 0x3f9a55];
const PETALS = [0xff7aa8, 0xffe14d, 0xffffff, 0xb28dff];

/** How dark shade and players' shadows are, how faded a shadow that can't be stomped is, and the glow's color. */
const SHADE_DARK = 0.36;
const SHADOW_DARK = 0.68;
const SHADOW_SAFE = 0.2;
const SHADOW_COLOR = new THREE.Color(0x0d1a33);
const GLOW_COLOR = new THREE.Color(0xfff04a);
/** How wide the outline round your own shadow is, in meters. */
const OUTLINE = 0.2;

const DAWN = new THREE.Color(0xffc48a);
const NOON = new THREE.Color(0xfff8ea);
const DUSK = new THREE.Color(0xff9e63);

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });

function box(parent: THREE.Object3D, color: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), lambert(color));
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  parent.add(mesh);
  return mesh;
}

function disc(parent: THREE.Object3D, color: number, x: number, y: number, z: number, wide: number, deep: number) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), lambert(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(wide, 1, deep);
  parent.add(mesh);
}

/** The lawn, paths, sandbox and flowers: all flat, and nothing to bump into. */
function drawGround(group: THREE.Group) {
  box(group, MEADOW, -90, 90, -1, -0.06, -90, 90);
  const stripes = 13;
  const wide = (PARK_X * 2) / stripes;
  // One lawn with stripes on top, so no gaps show between them.
  box(group, LAWN[0]!, -PARK_X, PARK_X, -0.5, 0, -PARK_Z, PARK_Z);
  for (let i = 1; i < stripes; i += 2) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(wide, PARK_Z * 2).rotateX(-Math.PI / 2), lambert(LAWN[1]!));
    stripe.position.set(-PARK_X + (i + 0.5) * wide, 0.005, 0);
    group.add(stripe);
  }
  // A path from the playhouse door that curls round to the right.
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    disc(group, PATH, -6.1 + t * 19, 0.01, -5.6 + Math.sin(t * Math.PI * 0.9) * 5.2, 0.75, 0.6);
  }
  box(group, 0xb9824f, -4.6, -0.8, 0, 0.012, 4.9, 7.6);
  box(group, SAND, -4.4, -1, 0, 0.018, 5.1, 7.4);
  const flower = new THREE.CircleGeometry(0.13, 6).rotateX(-Math.PI / 2);
  const petals = new THREE.InstancedMesh(flower, new THREE.MeshLambertMaterial({ color: 0xffffff }), 60);
  const spot = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    // Scattered in clumps, the same for everyone.
    const clump = i % 6;
    const cx = [-11.2, 11.4, 5.6, -2.2, 10.8, -11][clump]!;
    const cz = [-3.4, -7.8, -3, -1.6, 1.6, 8][clump]!;
    spot.makeTranslation(cx + Math.sin(i * 2.4) * 0.35 * Math.sqrt(i / 6), 0.02, cz + Math.cos(i * 2.4) * 0.3 * Math.sqrt(i / 6));
    petals.setMatrixAt(i, spot);
    petals.setColorAt(i, new THREE.Color(PETALS[clump % PETALS.length]));
  }
  petals.frustumCulled = false;
  group.add(petals);
}

/** A low hedge round the edge, kept low at the front so it hides nobody. */
function drawHedge(group: THREE.Group) {
  const t = 0.5;
  box(group, HEDGE, -PARK_X - t, PARK_X + t, 0, 0.55, -PARK_Z - t, -PARK_Z);
  box(group, HEDGE, -PARK_X - t, PARK_X + t, 0, 0.3, PARK_Z, PARK_Z + t);
  for (const side of [-1, 1]) {
    const x = side * (PARK_X + t / 2);
    box(group, HEDGE, x - t / 2, x + t / 2, 0, 0.45, -PARK_Z, PARK_Z);
  }
}

function drawPlayhouse(group: THREE.Group) {
  const { x0, x1, z0, z1, height } = playhouse;
  const ridge = playhouse.ridge ?? height;
  const middle = (z0 + z1) / 2;
  box(group, 0xffd98a, x0, x1, 0, height, z0, z1);
  // The roof's front, back and two ends.
  const roof = new THREE.BufferGeometry();
  const eave = 0.12;
  const corners = {
    a: [x0, height, z1 + eave], b: [x1, height, z1 + eave], c: [x1, height, z0], d: [x0, height, z0],
    e: [x0, ridge, middle], f: [x1, ridge, middle],
  };
  const { a, b, c, d, e, f } = corners;
  roof.setAttribute('position', new THREE.Float32BufferAttribute([a, b, f, a, f, e, c, d, e, c, e, f, b, c, f, d, a, e].flat(), 3));
  roof.computeVertexNormals();
  group.add(new THREE.Mesh(roof, lambert(0xe2574c)));
  const door = (x0 + x1) / 2;
  box(group, 0x7a4a2b, door - 0.45, door + 0.45, 0, 1.45, z1, z1 + 0.05);
  for (const side of [-1, 1]) {
    box(group, 0xffffff, door + side * 1.35 - 0.42, door + side * 1.35 + 0.42, 0.65, 1.45, z1, z1 + 0.04);
    box(group, 0x8fd3ff, door + side * 1.35 - 0.33, door + side * 1.35 + 0.33, 0.74, 1.36, z1, z1 + 0.06);
  }
}

function drawWall(group: THREE.Group) {
  const { x0, x1, z0, z1, height } = wall;
  box(group, BRICK, x0, x1, 0, height - 0.12, z0, z1);
  box(group, BRICK_TOP, x0 - 0.08, x1 + 0.08, height - 0.12, height, z0 - 0.08, z1 + 0.08);
}

/** A tree. Its leaves turn see-through when someone's behind them. */
function createTree(t: Tree, color: number) {
  const group = new THREE.Group();
  group.position.set(t.x, 0, t.z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(t.trunk * 0.7, t.trunk, t.low, 10), lambert(0x8a5a34));
  trunk.position.y = t.low / 2;
  const material = new THREE.MeshLambertMaterial({ color, transparent: true });
  const middle = (t.low + t.high) / 2;
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), material);
  leaves.position.y = middle;
  leaves.scale.set(t.leaves, t.leaves + (t.high - t.low) / 2, t.leaves);
  leaves.renderOrder = 5;
  group.add(trunk, leaves);
  const heart = new THREE.Vector3(t.x, middle, t.z);
  const ray = new THREE.Vector3();
  const toHeart = new THREE.Vector3();
  return {
    group,
    show(people: readonly Spot[], eye: THREE.Vector3, dt: number) {
      const covers = people.some((p) => {
        ray.set(p.x, 0.8, p.z).sub(eye);
        const far = ray.length();
        ray.divideScalar(far);
        toHeart.copy(heart).sub(eye);
        const along = toHeart.dot(ray);
        return along < far && toHeart.lengthSq() - along * along < (t.leaves + 0.7) ** 2;
      });
      material.opacity += ((covers ? 0.35 : 1) - material.opacity) * (1 - Math.exp(-10 * dt));
      material.depthWrite = material.opacity > 0.98;
    },
  };
}

/** A flat shape on the ground whose corners can change every frame. */
class Patch {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly spots: THREE.BufferAttribute;
  private readonly y: number;

  constructor(points: number, y: number, order: number, index: number[], material: THREE.MeshBasicMaterial) {
    this.y = y;
    this.spots = new THREE.BufferAttribute(new Float32Array(points * 3), 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.spots);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  /** Extra corners are all put on the last one, so they draw nothing. */
  set(points: readonly Spot[]) {
    for (let i = 0; i < this.spots.count; i++) {
      const p = points[Math.min(i, points.length - 1)]!;
      this.spots.setXYZ(i, p.x, this.y, p.z);
    }
    this.spots.needsUpdate = true;
  }
}

const flat = (options: THREE.MeshBasicMaterialParameters) =>
  new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, ...options });
/** Triangles that fill in a shape with no dents. */
const fan = (points: number) => Array.from({ length: points - 2 }, (_, i) => [0, i + 1, i + 2]).flat();
/** Triangles for the band between one outline and another round it. */
const band = (points: number) => Array.from({ length: points }, (_, i) => {
  const next = (i + 1) % points;
  return [i, next, points + i, next, points + next, points + i];
}).flat();

/** The shade of the trees and buildings. Where two overlap it's no darker, thanks to the stencil. */
function createShade(group: THREE.Group) {
  const material = flat({
    color: SHADOW_COLOR, opacity: SHADE_DARK,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
  const patches = shadeAt(sunAt(0)).map(() => new Patch(CAPSULE_POINTS, 0.03, 1, fan(CAPSULE_POINTS), material));
  group.add(...patches.map((p) => p.mesh));
  return (shapes: readonly Shape[]) => shapes.forEach((shape, i) => patches[i]?.set(outline(shape)));
}

export interface ShadowLook {
  hidden: boolean;
  /** In the shade, but with no shade time left. */
  glowing: boolean;
  safe: boolean;
}

/** One player's shadow. Yours has an outline in your color. */
export function createShadow(color: string | null) {
  const group = new THREE.Group();
  const fill = new Patch(CAPSULE_POINTS, 0.05, 2, fan(CAPSULE_POINTS), flat({ color: SHADOW_COLOR, opacity: 0 }));
  const edge = new Patch(CAPSULE_POINTS * 2, 0.06, 3, band(CAPSULE_POINTS), flat({ color: color ?? 0xffffff, opacity: 0 }));
  group.add(fill.mesh, edge.mesh);
  let dark = 0;
  let glow = 0;
  return {
    group,
    show(shape: Capsule, look: ShadowLook, dt: number, time: number) {
      const ease = 1 - Math.exp(-18 * dt);
      dark += ((look.hidden ? 0 : look.safe ? SHADOW_SAFE : SHADOW_DARK) - dark) * ease;
      glow += ((look.glowing && !look.safe ? 1 : 0) - glow) * ease;
      const inner = outline(shape);
      fill.set(inner);
      fill.mesh.material.color.copy(SHADOW_COLOR).lerp(GLOW_COLOR, glow);
      fill.mesh.material.opacity = dark + glow * (0.12 + Math.sin(time * 9) * 0.15);
      // Your own always has its outline. Anyone's glowing shadow gets one too.
      edge.mesh.visible = color !== null || glow > 0.05;
      if (!edge.mesh.visible) return;
      edge.set([...inner, ...outline(shape, OUTLINE)]);
      edge.mesh.material.opacity = (color === null ? glow : 1) * Math.min(1, dark / SHADOW_SAFE);
    },
  };
}

/** Rings that puff out where a stomp lands, bigger and golden when it lands on a shadow. */
export function createPuffs(scene: THREE.Scene) {
  const shape = new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2);
  const puffs = Array.from({ length: 12 }, () => {
    const mesh = new THREE.Mesh(shape, flat({ color: 0xffffff, opacity: 0 }));
    mesh.renderOrder = 4;
    mesh.position.y = 0.08;
    scene.add(mesh);
    return { mesh, age: 1, size: 1 };
  });
  let next = 0;
  return {
    add(at: Spot, hit: boolean) {
      const puff = puffs[next++ % puffs.length]!;
      puff.mesh.position.set(at.x, 0.08, at.z);
      puff.mesh.material.color.set(hit ? 0xffe14d : 0xffffff);
      puff.age = 0;
      puff.size = hit ? 2.6 : 1.5;
    },
    update(dt: number) {
      for (const puff of puffs) {
        puff.age = Math.min(1, puff.age + dt * 2.6);
        puff.mesh.visible = puff.age < 1;
        puff.mesh.scale.setScalar(0.5 + (puff.size - 0.5) * (1 - (1 - puff.age) ** 2));
        puff.mesh.material.opacity = (1 - puff.age) * 0.85;
      }
    },
  };
}

export function createPark(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(MEADOW);
  drawGround(group);
  drawHedge(group);
  drawPlayhouse(group);
  drawWall(group);
  const leafy = trees.map((t, i) => createTree(t, LEAF[i % LEAF.length]!));
  group.add(...leafy.map((t) => t.group));
  const setShade = createShade(group);

  const sky = new THREE.HemisphereLight(0xffffff, 0x9fc48a, 1.7);
  const light = new THREE.DirectionalLight(0xffffff, 1.9);
  scene.add(sky, light);

  return {
    /** Moves the sun: its light, its color and everything's shade. */
    setDay(day: number) {
      const sun = sunAt(day);
      setShade(shadeAt(sun));
      light.position.set(-sun.dx * sun.stretch, 1, -sun.dz * sun.stretch).normalize().multiplyScalar(20);
      const low = Math.abs(sun.dx) ** 1.5;
      light.color.copy(NOON).lerp(day < 0.5 ? DAWN : DUSK, low);
      sky.color.set(0xffffff).lerp(day < 0.5 ? DAWN : DUSK, low * 0.45);
    },
    /** Turns leaves see-through when they're in front of someone. */
    seeThrough(people: readonly Spot[], eye: THREE.Vector3, dt: number) {
      for (const tree of leafy) tree.show(people, eye, dt);
    },
  };
}

/** Frees everything a scene put on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
  });
}
