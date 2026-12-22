import * as THREE from 'three';
import {
  bakery, clockTower, EDGE_X, EDGE_Z, hut, places, playhouse, sandcastle, stalls, wall,
} from './places.ts';
import type { Block, PlaceId, Spot, Tree } from './places.ts';

/** How each place looks: its ground, its edge, and everything that stands in it. Where things stand is in places.ts. */

/** What's all round each place, and the light that bounces up off its ground. */
export const GROUND: Record<PlaceId, { around: number; bounce: number }> = {
  park: { around: 0x69a848, bounce: 0x9fc48a },
  beach: { around: 0xd9bd80, bounce: 0xd8c49a },
  town: { around: 0x8f8274, bounce: 0xb9ab9a },
};

const LEAF = [0x4fa84f, 0x46a05a, 0x5bb04a, 0x3f9a55];
const PETALS = [0xff7aa8, 0xffe14d, 0xffffff, 0xb28dff];
const PARASOLS = [0xff5a5a, 0x2fa8e0, 0xff9a2e, 0x8a5cf0, 0x28b886];
/** How see-through something is while it's in front of someone. */
const SEE_THROUGH = 0.35;
/** Lit windows and lamps. */
const LIT = new THREE.Color(0xffc861);

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });

function box(parent: THREE.Object3D, color: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), lambert(color));
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  parent.add(mesh);
  return mesh;
}

function add(parent: THREE.Object3D, shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(shape, lambert(color));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A flat round patch on the ground. */
function disc(parent: THREE.Object3D, color: number, x: number, y: number, z: number, wide: number, deep: number) {
  add(parent, new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), color, x, y, z).scale.set(wide, 1, deep);
}

/** Lots of little flat patches of one shape, drawn all at once. */
function scatter(parent: THREE.Object3D, shape: THREE.BufferGeometry, list: readonly { x: number; y: number; z: number; color: number }[]) {
  const mesh = new THREE.InstancedMesh(shape, lambert(0xffffff), list.length);
  const spot = new THREE.Matrix4();
  list.forEach(({ x, y, z, color }, i) => {
    mesh.setMatrixAt(i, spot.makeTranslation(x, y, z));
    mesh.setColorAt(i, new THREE.Color(color));
  });
  mesh.frustumCulled = false;
  parent.add(mesh);
}

/** Things that light up as the day ends. */
interface Lamps { material: THREE.MeshLambertMaterial; bright: number }

/** Turns something see-through while `covers` says it's between the camera and someone. */
function createFader(group: THREE.Group, covers: (eye: THREE.Vector3, person: THREE.Vector3) => boolean, start = 0) {
  const materials = new Set<THREE.MeshLambertMaterial>();
  group.children.slice(start).forEach((child) => child.traverse((node) => {
    const { material } = node as Partial<THREE.Mesh>;
    if (!material) return;
    node.renderOrder = 5;
    for (const m of [material].flat()) materials.add(m as THREE.MeshLambertMaterial);
  }));
  for (const m of materials) m.transparent = true;
  let opacity = 1;
  const person = new THREE.Vector3();
  return (people: readonly Spot[], eye: THREE.Vector3, dt: number) => {
    const wanted = people.some((p) => covers(eye, person.set(p.x, 0.8, p.z))) ? SEE_THROUGH : 1;
    opacity += (wanted - opacity) * (1 - Math.exp(-10 * dt));
    for (const m of materials) m.opacity = opacity;
  };
}

/** Whether a building stands between the camera and someone. */
function blockCovers(b: Block) {
  const shape = new THREE.Box3(new THREE.Vector3(b.x0, 0, b.z0), new THREE.Vector3(b.x1, b.peak ?? b.ridge ?? b.height, b.z1));
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  return (eye: THREE.Vector3, person: THREE.Vector3) => {
    ray.origin.copy(eye);
    ray.direction.copy(person).sub(eye).normalize();
    return ray.intersectBox(shape, hit) !== null && hit.distanceTo(eye) < person.distanceTo(eye);
  };
}

/** Whether a tree's leaves, or a parasol, are between the camera and someone. */
function treeCovers(t: Tree) {
  const heart = new THREE.Vector3(t.x, (t.low + t.high) / 2, t.z);
  const ray = new THREE.Vector3();
  const toHeart = new THREE.Vector3();
  return (eye: THREE.Vector3, person: THREE.Vector3) => {
    ray.copy(person).sub(eye);
    const far = ray.length();
    ray.divideScalar(far);
    toHeart.copy(heart).sub(eye);
    const along = toHeart.dot(ray);
    return along < far && toHeart.lengthSq() - along * along < (t.leaves + 0.7) ** 2;
  };
}

// --- Trees and parasols ---

/** The trunk is first, and stays solid when the rest turns see-through. */
function drawTree(t: Tree, i: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(t.x, 0, t.z);
  const pole = (thin: number, color: number) =>
    add(group, new THREE.CylinderGeometry(t.trunk * thin, t.trunk, t.low, 10), color, 0, t.low / 2, 0);
  const middle = (t.low + t.high) / 2;
  if (t.kind === 'tree') {
    pole(0.7, 0x8a5a34);
    const leaves = add(group, new THREE.IcosahedronGeometry(1, 2), LEAF[i % LEAF.length]!, 0, middle, 0);
    leaves.scale.set(t.leaves, t.leaves + (t.high - t.low) / 2, t.leaves);
  } else if (t.kind === 'palm') {
    pole(0.6, 0xa9794a);
    const frond = new THREE.SphereGeometry(1, 8, 6);
    for (let f = 0; f < 9; f++) {
      const arm = new THREE.Group();
      arm.position.y = middle + 0.12;
      arm.rotation.set(0, (f * Math.PI * 2) / 9, 0);
      const leaf = add(arm, frond, f % 2 ? 0x3f9a55 : 0x5bb04a, t.leaves * 0.52, -0.08, 0);
      leaf.scale.set(t.leaves * 0.52, 0.09, 0.3);
      leaf.rotation.z = -0.28;
      group.add(arm);
    }
    for (const side of [-1, 1]) add(group, new THREE.SphereGeometry(0.17, 10, 8), 0x6b4226, side * 0.2, middle - 0.1, 0.18);
  } else {
    pole(1, 0xf7f2e6);
    const color = PARASOLS[i % PARASOLS.length]!;
    for (let w = 0; w < 10; w++) {
      const wedge = new THREE.ConeGeometry(t.leaves, 0.75, 2, 1, true, (w * Math.PI) / 5, Math.PI / 5);
      const mesh = add(group, wedge, w % 2 ? 0xffffff : color, 0, middle + 0.1, 0);
      mesh.material.side = THREE.DoubleSide;
    }
    add(group, new THREE.SphereGeometry(0.12, 8, 6), color, 0, middle + 0.5, 0);
  }
  return group;
}

// --- Buildings ---

interface HouseLook { walls: number; roof: number; door: number; stripes?: number; lamps: Lamps[] }

/** A house with a sloping roof, and its door and windows toward the camera. */
function drawHouse(b: Block, { walls, roof: tiles, door: wood, stripes, lamps }: HouseLook): THREE.Group {
  const group = new THREE.Group();
  const { x0, x1, z0, z1, height } = b;
  const ridge = b.ridge ?? height;
  const middle = (z0 + z1) / 2;
  box(group, walls, x0, x1, 0, height, z0, z1);
  if (stripes !== undefined) {
    const wide = (x1 - x0) / 9;
    for (let i = 1; i < 9; i += 2) box(group, stripes, x0 + i * wide, x0 + (i + 1) * wide, 0, height, z1, z1 + 0.02);
    const deep = (z1 - z0) / 9;
    for (let i = 1; i < 9; i += 2) box(group, stripes, x1, x1 + 0.02, 0, height, z0 + i * deep, z0 + (i + 1) * deep);
  }
  // The roof's front, back and two ends.
  const roof = new THREE.BufferGeometry();
  const eave = 0.12;
  const corners = {
    a: [x0, height, z1 + eave], b: [x1, height, z1 + eave], c: [x1, height, z0], d: [x0, height, z0],
    e: [x0, ridge, middle], f: [x1, ridge, middle],
  };
  const { a, b: b1, c, d, e, f } = corners;
  roof.setAttribute('position', new THREE.Float32BufferAttribute([a, b1, f, a, f, e, c, d, e, c, e, f, b1, c, f, d, a, e].flat(), 3));
  roof.computeVertexNormals();
  group.add(new THREE.Mesh(roof, lambert(tiles)));
  const door = (x0 + x1) / 2;
  box(group, wood, door - 0.45, door + 0.45, 0, 1.45, z1, z1 + 0.05);
  const out = Math.min(1.35, (x1 - x0) / 2 - 0.5);
  for (const side of [-1, 1]) {
    const x = door + side * out;
    const half = Math.min(0.42, out - 0.5);
    box(group, 0xffffff, x - half, x + half, 0.65, 1.45, z1, z1 + 0.04);
    const pane = box(group, 0x8fd3ff, x - half + 0.09, x + half - 0.09, 0.74, 1.36, z1, z1 + 0.06);
    lamps.push({ material: pane.material, bright: 0.9 });
  }
  return group;
}

function drawWall(): THREE.Group {
  const group = new THREE.Group();
  const { x0, x1, z0, z1, height } = wall;
  box(group, 0xc9694f, x0, x1, 0, height - 0.12, z0, z1);
  box(group, 0xe3a184, x0 - 0.08, x1 + 0.08, height - 0.12, height, z0 - 0.08, z1 + 0.08);
  return group;
}

/** Four round towers at the corners, and a taller one with a flag in the middle. */
function drawSandcastle(): THREE.Group {
  const group = new THREE.Group();
  const { x0, x1, z0, z1, height } = sandcastle;
  const sand = 0xd9ae62;
  box(group, sand, x0 + 0.1, x1 - 0.1, 0, height * 0.55, z0 + 0.1, z1 - 0.1);
  const tower = (x: number, z: number, wide: number, tall: number) => {
    add(group, new THREE.CylinderGeometry(wide * 0.86, wide, tall, 14), sand, x, tall / 2, z);
    add(group, new THREE.ConeGeometry(wide * 1.05, wide * 1.1, 14), 0xc4934a, x, tall + wide * 0.5, z);
  };
  for (const x of [x0 + 0.35, x1 - 0.35]) for (const z of [z0 + 0.35, z1 - 0.35]) tower(x, z, 0.35, height * 0.72);
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  tower(x, z, 0.45, height * 0.8);
  box(group, 0x7a4a2b, x - 0.03, x + 0.03, height, height + 0.6, z - 0.03, z + 0.03);
  box(group, 0xff5a5a, x + 0.03, x + 0.5, height + 0.3, height + 0.6, z - 0.02, z + 0.02);
  box(group, 0x8a5f2c, x - 0.22, x + 0.22, 0, 0.5, z1 - 0.1, z1 - 0.06);
  return group;
}

/** The clock tower, whose clock tells the time of day: 6 at sunrise, 12 at noon and 6 at sunset. */
function drawTower(lamps: Lamps[]) {
  const group = new THREE.Group();
  const { x0, x1, z0, z1, height } = clockTower;
  const peak = clockTower.peak ?? height;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  box(group, 0xd98f6a, x0, x1, 0, height, z0, z1);
  box(group, 0xf1e3cc, x0 - 0.1, x1 + 0.1, 0, 0.35, z0 - 0.1, z1 + 0.1);
  box(group, 0xf1e3cc, x0 - 0.1, x1 + 0.1, height - 0.18, height, z0 - 0.1, z1 + 0.1);
  add(group, new THREE.ConeGeometry(((x1 - x0) / 2 + 0.1) * Math.SQRT2, peak - height, 4).rotateY(Math.PI / 4), 0x3f7a8c, x, (height + peak) / 2, z);
  box(group, 0x7a4a2b, x - 0.38, x + 0.38, 0.35, 1.5, z1, z1 + 0.05);
  const hands: { hour: THREE.Group; minute: THREE.Group }[] = [];
  // One toward each way the camera can look from.
  for (const turn of [0, Math.PI / 2]) {
    const face = new THREE.Group();
    face.position.set(turn ? x1 + 0.03 : x, height - 1, turn ? z : z1 + 0.03);
    face.rotation.y = turn;
    add(face, new THREE.CircleGeometry(0.8, 28), 0x5a4636, 0, 0, 0);
    const white = add(face, new THREE.CircleGeometry(0.7, 28), 0xfffaf0, 0, 0, 0.02);
    lamps.push({ material: white.material, bright: 0.35 });
    const hand = (long: number, wide: number) => {
      const pivot = new THREE.Group();
      pivot.position.z = 0.04;
      box(pivot, 0x2b2118, -wide / 2, wide / 2, -0.06, long, 0, 0.02);
      face.add(pivot);
      return pivot;
    };
    hands.push({ hour: hand(0.38, 0.12), minute: hand(0.58, 0.07) });
    group.add(face);
  }
  return {
    group,
    setTime(day: number) {
      const hours = 6 + day * 12;
      for (const { hour, minute } of hands) {
        hour.rotation.z = -(hours / 12) * Math.PI * 2;
        minute.rotation.z = -hours * Math.PI * 2;
      }
    },
  };
}

/** A market stall: a counter piled with fruit under a striped awning. */
function drawStall(b: Block, i: number): THREE.Group {
  const group = new THREE.Group();
  const { x0, x1, z0, z1, height } = b;
  box(group, 0xa8703f, x0 + 0.1, x1 - 0.1, 0, 0.85, z0 + 0.1, z1 - 0.1);
  box(group, 0xc98f55, x0, x1, 0.85, 0.95, z0, z1);
  for (const x of [x0 + 0.06, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.06]) box(group, 0xf7f2e6, x - 0.05, x + 0.05, 0.95, height - 0.12, z - 0.05, z + 0.05);
  const fruit = new THREE.SphereGeometry(0.17, 8, 6);
  const long = x1 - x0 > z1 - z0;
  const color = [0xe2574c, 0x2c9c7a][i % 2]!;
  for (let n = 0; n < 10; n++) {
    const along = 0.3 + (n % 5) * ((long ? x1 - x0 : z1 - z0) - 0.6) / 4;
    const across = 0.3 + (n < 5 ? 0 : 0.4);
    add(group, fruit, [0xff5a3d, 0xffb52e, 0x7cc052][(n + i) % 3]!, long ? x0 + along : x1 - across, 1.08, long ? z1 - across : z0 + along);
  }
  const stripes = 7;
  for (let n = 0; n < stripes; n++) {
    const from = n / stripes;
    const to = (n + 1) / stripes;
    const shade = n % 2 ? 0xffffff : color;
    if (long) box(group, shade, x0 + (x1 - x0) * from, x0 + (x1 - x0) * to, height - 0.12, height, z0, z1);
    else box(group, shade, x0, x1, height - 0.12, height, z0 + (z1 - z0) * from, z0 + (z1 - z0) * to);
  }
  return group;
}

// --- The ground ---

/** Little flowers in clumps, the same for everyone. */
function drawFlowers(group: THREE.Group, clumps: readonly [number, number][]) {
  scatter(group, new THREE.CircleGeometry(0.13, 6).rotateX(-Math.PI / 2), Array.from({ length: clumps.length * 10 }, (_, i) => {
    const clump = i % clumps.length;
    const [x, z] = clumps[clump]!;
    const nth = Math.floor(i / clumps.length);
    const turn = nth * 2.4 + clump;
    const out = 0.2 + Math.sqrt(nth) * 0.32;
    return { x: x + Math.sin(turn) * out, y: 0.02, z: z + Math.cos(turn) * out * 0.85, color: PETALS[clump % PETALS.length]! };
  }));
}

/** A low border round the edge, lowest at the front so it hides nobody. */
function drawBorder(group: THREE.Group, color: number, thick: number, tall: number) {
  box(group, color, -EDGE_X - thick, EDGE_X + thick, 0, tall, -EDGE_Z - thick, -EDGE_Z);
  box(group, color, -EDGE_X - thick, EDGE_X + thick, 0, tall * 0.55, EDGE_Z, EDGE_Z + thick);
  for (const side of [-1, 1]) {
    const x = side * (EDGE_X + thick / 2);
    box(group, color, x - thick / 2, x + thick / 2, 0, tall * 0.8, -EDGE_Z, EDGE_Z);
  }
}

/** The lawn, path, sandbox, flowers and hedge. */
function drawPark(group: THREE.Group) {
  box(group, GROUND.park.around, -90, 90, -1, -0.06, -90, 90);
  const stripes = 13;
  const wide = (EDGE_X * 2) / stripes;
  // One lawn with stripes on top, so no gaps show between them.
  box(group, 0x86c95a, -EDGE_X, EDGE_X, -0.5, 0, -EDGE_Z, EDGE_Z);
  for (let i = 1; i < stripes; i += 2) {
    add(group, new THREE.PlaneGeometry(wide, EDGE_Z * 2).rotateX(-Math.PI / 2), 0x7cc052, -EDGE_X + (i + 0.5) * wide, 0.005, 0);
  }
  // A path from the playhouse door that curls round to the right.
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    disc(group, 0xe6d3a3, -6.1 + t * 19, 0.01, -5.6 + Math.sin(t * Math.PI * 0.9) * 5.2, 0.75, 0.6);
  }
  box(group, 0xb9824f, -4.6, -0.8, 0, 0.012, 4.9, 7.6);
  box(group, 0xf2dfa6, -4.4, -1, 0, 0.018, 5.1, 7.4);
  drawFlowers(group, [[-11.2, -3.4], [11.4, -7.8], [5.6, -3], [-2.2, -1.6], [10.8, 1.6], [-11, 8]]);
  drawBorder(group, 0x3f8f4a, 0.5, 0.55);
}

/** Sand with towels and shells, a rope round it, and the sea along the far side. Returns what moves the waves. */
function drawBeach(group: THREE.Group) {
  box(group, GROUND.beach.around, -90, 90, -1, -0.06, -90, 90);
  box(group, 0xecd39a, -EDGE_X, EDGE_X, -0.5, 0, -EDGE_Z, EDGE_Z);
  // Ripples in the sand.
  for (let i = 0; i < 22; i++) {
    disc(group, 0xe4c88b, -12 + ((i * 7.3) % 24), 0.006, -8.6 + ((i * 4.7) % 17), 1.1 + (i % 3) * 0.4, 0.14);
  }
  const shore = -EDGE_Z - 0.35;
  box(group, 0xc9a968, -90, 90, -0.06, -0.03, shore - 0.6, shore + 0.35);
  box(group, 0x2fa9d6, -90, 90, -0.06, 0, -90, shore - 0.6);
  box(group, 0x1f8cc4, -90, 90, -0.06, 0.01, -90, shore - 4);
  const foam = [0, 1, 2].map((i) => {
    const mesh = box(group, 0xffffff, -90, 90, 0, 0.02, -0.11, 0.11);
    mesh.material.transparent = true;
    return { mesh, from: i / 3 };
  });
  places.beach.trees.filter((t) => t.kind === 'parasol').forEach((t, i) => {
    // A towel or two by each parasol.
    const color = PARASOLS[(i + 2) % PARASOLS.length]!;
    const x = t.x + (i % 2 ? -1.3 : 1.3);
    box(group, color, x - 0.5, x + 0.5, 0, 0.012, t.z - 0.95, t.z + 0.95);
    for (const z of [-0.6, 0, 0.6]) box(group, 0xffffff, x - 0.5, x + 0.5, 0, 0.018, t.z + z - 0.09, t.z + z + 0.09);
  });
  scatter(group, new THREE.CircleGeometry(0.12, 5).rotateX(-Math.PI / 2), Array.from({ length: 26 }, (_, i) => ({
    x: -12.2 + ((i * 9.7) % 24.4), y: 0.02, z: -8.8 + ((i * 6.1) % 17.6), color: [0xffffff, 0xff9a8a, 0xf7c9b0][i % 3]!,
  })));
  // Posts with a rope between them, on the three dry sides.
  const post = (x: number, z: number) => box(group, 0x8a5f3a, x - 0.09, x + 0.09, 0, 0.5, z - 0.09, z + 0.09);
  const out = 0.15;
  for (let i = 0; i <= 8; i++) post(-EDGE_X - out + (i * (EDGE_X + out) * 2) / 8, EDGE_Z + out);
  for (const x of [-EDGE_X - out, EDGE_X + out]) {
    for (let i = 0; i < 6; i++) post(x, -EDGE_Z + (i * (EDGE_Z * 2 + out)) / 6);
    box(group, 0xfff3d6, x - 0.04, x + 0.04, 0.33, 0.41, -EDGE_Z, EDGE_Z + out);
  }
  box(group, 0xfff3d6, -EDGE_X - out, EDGE_X + out, 0.33, 0.41, EDGE_Z + out - 0.04, EDGE_Z + out + 0.04);
  return (time: number) => {
    for (const { mesh, from } of foam) {
      // Each wave rolls in and fades out as it reaches the sand.
      const t = (time * 0.13 + from) % 1;
      mesh.position.z = shore - 5.5 + t * 5.4;
      mesh.material.opacity = Math.min(1, t * 4, (1 - t) * 4) * 0.85;
    }
  };
}

/** Paving, with a sundial's hours round the clock tower, a low stone edge and street lamps. */
function drawSquare(group: THREE.Group, lamps: Lamps[]) {
  box(group, GROUND.town.around, -90, 90, -1, -0.06, -90, 90);
  box(group, 0xd8c8ae, -EDGE_X, EDGE_X, -0.5, 0, -EDGE_Z, EDGE_Z);
  const size = (EDGE_X * 2) / 16;
  const tiles: { x: number; y: number; z: number; color: number }[] = [];
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 12; j++) {
      if ((i + j) % 2) tiles.push({ x: -EDGE_X + (i + 0.5) * size, y: 0.005, z: -EDGE_Z + (j + 0.5) * ((EDGE_Z * 2) / 12), color: 0xcdbb9f });
    }
  }
  scatter(group, new THREE.PlaneGeometry(size, (EDGE_Z * 2) / 12).rotateX(-Math.PI / 2), tiles);
  const [x, z] = [(clockTower.x0 + clockTower.x1) / 2, (clockTower.z0 + clockTower.z1) / 2];
  disc(group, 0xb98f73, x, 0.01, z, 4.6, 4.6);
  disc(group, 0xe6d8bf, x, 0.014, z, 4.35, 4.35);
  // The hours its shade passes over, from sunrise on the right to sunset on the left.
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    const mark = add(group, new THREE.PlaneGeometry(i % 3 ? 0.5 : 0.9, i % 3 ? 0.12 : 0.22).rotateX(-Math.PI / 2), 0xa8684a, x + Math.cos(a) * 3.7, 0.02, z + Math.sin(a) * 3.7);
    mark.rotation.y = -a;
  }
  // Bare earth round each tree.
  for (const t of places.town.trees) {
    disc(group, 0xf1e3cc, t.x, 0.012, t.z, 0.95, 0.95);
    disc(group, 0x8a6a48, t.x, 0.018, t.z, 0.8, 0.8);
  }
  drawBorder(group, 0xb3a48f, 0.45, 0.5);
  drawFlowers(group, [[-12.2, -9], [12.2, 9], [-12.2, 9], [3.4, -8.9], [-12.3, 1.8]]);
  for (const x of [-EDGE_X - 0.25, EDGE_X + 0.25]) {
    for (const z of [-7.5, 0.6, 8.4]) {
      add(group, new THREE.CylinderGeometry(0.06, 0.09, 2.3, 8), 0x3a4048, x, 1.15, z);
      const lamp = add(group, new THREE.SphereGeometry(0.24, 12, 10), 0xfff6dd, x, 2.45, z);
      lamps.push({ material: lamp.material, bright: 1 });
    }
  }
}

/** Draws one place. */
export function createScenery(id: PlaceId) {
  const group = new THREE.Group();
  const lamps: Lamps[] = [];
  const faders: ReturnType<typeof createFader>[] = [];
  const build = (drawn: THREE.Group, b: Block) => {
    group.add(drawn);
    faders.push(createFader(drawn, blockCovers(b)));
  };
  let moveWaves: ((time: number) => void) | null = null;
  let setTime: ((day: number) => void) | null = null;

  if (id === 'park') {
    drawPark(group);
    build(drawHouse(playhouse, { walls: 0xffd98a, roof: 0xe2574c, door: 0x7a4a2b, lamps }), playhouse);
    build(drawWall(), wall);
  } else if (id === 'beach') {
    moveWaves = drawBeach(group);
    build(drawHouse(hut, { walls: 0xffffff, roof: 0x2f8fc4, door: 0x2f6f9c, stripes: 0xff6b5e, lamps }), hut);
    build(drawSandcastle(), sandcastle);
  } else {
    drawSquare(group, lamps);
    const tower = drawTower(lamps);
    setTime = tower.setTime;
    build(tower.group, clockTower);
    build(drawHouse(bakery, { walls: 0xf6e7c8, roof: 0x8a5cb0, door: 0x5b3a24, lamps }), bakery);
    stalls.forEach((b, i) => build(drawStall(b, i), b));
  }
  places[id].trees.forEach((t, i) => {
    const drawn = drawTree(t, i);
    group.add(drawn);
    faders.push(createFader(drawn, treeCovers(t), 1));
  });

  return {
    group,
    /** `lit` is how far the lamps and windows are lit, from 0 to 1. */
    update(time: number, day: number, lit: number) {
      moveWaves?.(time);
      setTime?.(day);
      for (const { material, bright } of lamps) material.emissive.copy(LIT).multiplyScalar(lit * bright);
    },
    /** Turns whatever's in front of someone see-through. */
    seeThrough(people: readonly Spot[], eye: THREE.Vector3, dt: number) {
      for (const fade of faders) fade(people, eye, dt);
    },
  };
}
