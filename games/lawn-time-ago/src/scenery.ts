import * as THREE from 'three';
import { dice, paint, picture, Sculpture } from './shapes.ts';
import type { GrassColors } from './grass.ts';
import { POND } from './history.ts';
import { locate, locateCut } from './track.ts';
import { CUT_HALF, HALF_WIDTH } from './tuning.ts';

/** What's different about how each age looks: its colors, its trees and buildings, and what lines the track. */

export interface Look {
  sky: number;
  /** The haze at the horizon, which the fog fades to. */
  haze: number;
  sun: number;
  /** The land past the edge of the track. */
  land: number;
  grass: GrassColors;
  /** One piece of what lines the track, 4 long along z. */
  edge(): Sculpture;
  /** Things dotted about, and how much room each needs. */
  props: { build(): Sculpture; count: number; room: number }[];
  /** Big things there's one of, away from the track. */
  sights(): THREE.Object3D;
}

/** Puts a model somewhere, turned, at a size. */
function stand(model: THREE.Mesh, x: number, z: number, turn = 0, size = 1): THREE.Mesh {
  model.position.set(x, 0, z);
  model.rotation.y = turn;
  model.scale.setScalar(size);
  return model;
}

// --- Dinosaurs ---

function longNeck(color: number, spots: number): Sculpture {
  const s = new Sculpture()
    .ball(color, [0, 9, 0], [5, 4.6, 8])
    .ball(spots, [0, 11, -1], [4.4, 3.2, 6]);
  for (const [x, z] of [[-3, 4], [3, 4], [-3, -4.5], [3, -4.5]] as const) s.tube(color, [x, 3.6, z], [1.5, 7.5, 1.5], { top: 1.1, sides: 9 });
  // A neck and a tail made of ever smaller balls.
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    s.ball(color, [0, 11 + t * 15, 6.5 + Math.sin(t * 1.7) * 6], [2.3 - t * 1.1, 2.3 - t * 0.9, 2.3 - t * 1.1]);
    s.ball(color, [0, 9 - t * 7, -7 - t * 12], [2.6 - t * 2.3, 2.4 - t * 2.1, 2.6 - t * 1.4]);
  }
  return s
    .ball(color, [0, 27, 14], [1.7, 1.5, 2.8])
    .ball(0x1b1b1b, [-1.5, 27.6, 14.6], [0.3, 0.4, 0.4])
    .ball(0x1b1b1b, [1.5, 27.6, 14.6], [0.3, 0.4, 0.4]);
}

function tRex(): Sculpture {
  const [skin, belly] = [0x9a5b3c, 0xe0b27a];
  const s = new Sculpture()
    .ball(skin, [0, 8, 0], [2.8, 3.4, 4], [-0.5, 0, 0])
    .ball(belly, [0, 7.4, 1.2], [2.2, 2.8, 3.2], [-0.5, 0, 0])
    .ball(skin, [0, 11.6, 3], [1.8, 2.4, 2])
    .box(skin, [0, 14.2, 5], [2.8, 2.2, 4.4])
    .box(skin, [0, 12.5, 5], [2.4, 0.7, 3.9], [0.22, 0, 0])
    .box(0xffffff, [0, 12.95, 6.2], [2.2, 0.35, 1.6])
    .ball(0xfff27a, [-1.35, 14.8, 4.4], [0.35, 0.5, 0.5])
    .ball(0xfff27a, [1.35, 14.8, 4.4], [0.35, 0.5, 0.5]);
  for (const x of [-1, 1]) {
    s.ball(skin, [x * 2, 5.4, -0.4], [1.3, 2.5, 1.7]).tube(skin, [x * 2, 2.2, -0.2], [0.7, 4.4, 0.7], { sides: 8 })
      .box(skin, [x * 2, 0.4, 0.7], [1.6, 0.8, 2.8]).box(skin, [x * 1.7, 9.4, 3.6], [0.4, 0.4, 1.6], [0.5, 0, 0]);
  }
  for (let i = 0; i < 6; i++) s.ball(skin, [0, 7.4 - i * 0.5, -3.4 - i * 2], [2.2 - i * 0.34, 2 - i * 0.3, 2]);
  return s;
}

const dinosaurs: Look = {
  sky: 0x3f93b4, haze: 0xffdcae, sun: 0xffe2b0, land: 0x71953f,
  grass: { tall: 0x4a8f2a, short: 0xa2dc5c },
  edge: () => new Sculpture()
    .lump(0x7d7463, [0.1, 0.35, -1.1], [0.8, 0.75, 1], [0.3, 0.6, 0])
    .lump(0x8f8570, [-0.1, 0.25, 0.7], [0.7, 0.6, 1.1], [0, 1.4, 0.2])
    .lump(0x4f7a34, [0.3, 0.45, 1.6], [0.8, 0.7, 0.8]),
  props: [
    // Tree ferns.
    {
      count: 90, room: 4,
      build() {
        const s = new Sculpture().tube(0x6b4a2f, [0, 4, 0], [0.55, 8, 0.55], { top: 0.7, sides: 6 });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          s.box(i % 2 ? 0x3f8a3a : 0x57a344, [Math.cos(a) * 2.2, 8.1, Math.sin(a) * 2.2], [4.6, 0.12, 1.1], [0, -a, -0.38]);
        }
        return s.lump(0x3f8a3a, [0, 8.4, 0], [1.1, 0.8, 1.1]);
      },
    },
    // Giant leafy things.
    {
      count: 80, room: 3,
      build() {
        const s = new Sculpture();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.2;
          s.box(i % 2 ? 0x6ab04a : 0x2f7a3f, [Math.cos(a) * 0.8, 1.1, Math.sin(a) * 0.8], [2.4, 0.1, 0.9], [0, -a, 0.75]);
        }
        return s;
      },
    },
    { count: 26, room: 4, build: () => new Sculpture().lump(0x8a8071, [0, 0.8, 0], [2.4, 1.7, 2]).lump(0x776d5e, [1.8, 0.4, 0.8], [1.2, 1, 1.2]) },
  ],
  sights() {
    const group = new THREE.Group();
    group.add(
      stand(new Sculpture()
        .tube(0x6d5a50, [0, 45, 0], [95, 90, 95], { top: 0.2, sides: 11 })
        .tube(0xff7a2b, [0, 90.3, 0], [18, 1, 18], { sides: 11 })
        .tube(0xff9a3d, [14, 72, 14], [3, 42, 3], { sides: 6, turn: [0.72, 0, -0.72] })
        .lump(0xcfc6c0, [4, 108, 0], [20, 14, 18]).lump(0xe3dcd6, [18, 124, 6], [26, 15, 22])
        .mesh(), -250, 330),
      stand(longNeck(0x6f9e86, 0x557f6b).mesh(), 70, -45, 1.9, 0.95),
      stand(longNeck(0xa98bb0, 0x8a6d93).mesh(), 235, 40, -1.2, 1.15),
      stand(longNeck(0x7fa3c0, 0x5f83a3).mesh(), 30, 125, 0.4, 0.8),
      stand(tRex().mesh(), -65, 45, 2.4, 0.95),
      stand(tRex().mesh(), 60, -178, -0.3, 1.1),
    );
    return group;
  },
};

// --- Castles ---

function castle(): Sculpture {
  const [stone, dark, roof] = [0xb9b4ab, 0x8f8a83, 0x3f5fa8];
  const s = new Sculpture()
    .box(stone, [0, 9, 0], [44, 18, 6]).box(stone, [0, 9, -40], [44, 18, 6])
    .box(stone, [-22, 9, -20], [6, 18, 40]).box(stone, [22, 9, -20], [6, 18, 40])
    .box(dark, [0, 6, 3.2], [9, 12, 0.6]).box(0x5b3b22, [0, 5, 3.7], [7, 10, 0.5])
    .box(stone, [0, 18, -22], [20, 36, 18]);
  for (const [x, z, tall] of [[-22, 0, 28], [22, 0, 28], [-22, -40, 26], [22, -40, 26], [-8, -14, 46], [8, -28, 52]] as const) {
    s.tube(stone, [x, tall / 2, z], [5, tall, 5], { sides: 10 }).tube(dark, [x, tall, z], [5.8, 1.6, 5.8], { sides: 10 })
      .tube(roof, [x, tall + 6, z], [6, 11, 6], { top: 0, sides: 10 }).box(0xe0484d, [x + 1.6, tall + 13, z], [3.2, 1.8, 0.15]).tube(dark, [x, tall + 12.4, z], [0.15, 4, 0.15], { sides: 5 });
  }
  for (let i = -5; i <= 5; i++) s.box(stone, [i * 4, 19, 2], [2, 2.4, 1.6]);
  return s;
}

const tent = (a: number, b: number) => {
  const s = new Sculpture().tube(0xf4efe2, [0, 1.6, 0], [3, 3.2, 3], { sides: 8 });
  return s.tube(a, [0, 4.8, 0], [3.7, 3.4, 3.7], { top: 0, sides: 8 }).tube(b, [0, 3.2, 0], [3.75, 0.5, 3.75], { sides: 8 })
    .tube(0x6b4a2f, [0, 7, 0], [0.08, 2, 0.08], { sides: 4 }).box(b, [0.7, 7.6, 0], [1.4, 0.7, 0.06]).box(0x3a2f28, [0, 1.3, 2.75], [1.4, 2.6, 0.3]);
};

const castles: Look = {
  sky: 0x4f7ed6, haze: 0xe2e6f7, sun: 0xfff0d8, land: 0x5d9a4c,
  grass: { tall: 0x2f8743, short: 0x9ddb6c },
  edge: () => new Sculpture()
    .box(0xaaa59b, [0, 0.4, 0], [0.9, 0.8, 4.1])
    .box(0xc4bfb4, [0, 0.95, -1], [1, 0.4, 1.1]).box(0xc4bfb4, [0, 0.95, 1], [1, 0.4, 1.1]),
  props: [
    {
      count: 110, room: 4,
      build: () => new Sculpture().tube(0x5d4330, [0, 1.4, 0], [0.5, 2.8, 0.5], { sides: 6 })
        .tube(0x2a6b45, [0, 4.4, 0], [2.7, 4.4, 2.7], { top: 0.15, sides: 8 }).tube(0x33794e, [0, 7, 0], [2, 3.8, 2], { top: 0.1, sides: 8 })
        .tube(0x3d875a, [0, 9.2, 0], [1.3, 2.8, 1.3], { top: 0, sides: 8 }),
    },
    {
      count: 50, room: 5,
      build: () => new Sculpture().tube(0x6b4b33, [0, 2.2, 0], [0.7, 4.4, 0.7], { sides: 7 })
        .lump(0x3f8c45, [0, 6.4, 0], [3.4, 3, 3.4]).lump(0x4c9c4f, [1.7, 5.4, 1], [2.2, 1.9, 2.2]).lump(0x378040, [-1.6, 5.6, -0.8], [2.3, 2, 2.3]),
    },
    { count: 9, room: 6, build: () => tent(0xd8434a, 0xf5c542) },
    { count: 9, room: 6, build: () => tent(0x3d6fd1, 0xffffff) },
    {
      count: 26, room: 2,
      build: () => new Sculpture().tube(0x6b4a2f, [0, 3, 0], [0.12, 6, 0.12], { sides: 5 }).box(0xb83a86, [0.75, 4.8, 0], [1.4, 2.2, 0.08]).box(0xf5c542, [0.75, 4.8, 0], [0.4, 2.2, 0.1]),
    },
  ],
  sights() {
    const group = new THREE.Group();
    group.add(
      stand(castle().mesh(), -20, 235, Math.PI, 1.35),
      stand(castle().mesh(), 285, -60, -1.7, 0.95),
      // A windmill in the middle.
      stand(new Sculpture().tube(0xe9dcc2, [0, 7, 0], [5, 14, 5], { top: 0.7, sides: 9 }).tube(0xa5452f, [0, 16, 0], [4.4, 5, 4.4], { top: 0, sides: 9 })
        .box(0xf7f0df, [0, 13, 4.6], [1.6, 19, 0.25], [0, 0, 0.5]).box(0xf7f0df, [0, 13, 4.6], [19, 1.6, 0.25], [0, 0, 0.5]).mesh(), 62, -72, 2.6, 1),
      stand(new Sculpture().tube(0xb9b4ab, [0, 9, 0], [4.6, 18, 4.6], { sides: 10 }).tube(0xa03c44, [0, 21.5, 0], [5.8, 8, 5.8], { top: 0, sides: 10 }).box(0x39404f, [0, 13, 4.4], [1.2, 2.4, 0.6]).mesh(), -72, 50, 2, 1),
    );
    return group;
  },
};

// --- Today ---

function house(walls: number, roof: number): Sculpture {
  const s = new Sculpture()
    .box(walls, [0, 3.2, 0], [13, 6.4, 9]).box(0xffffff, [0, 6.5, 0], [13.6, 0.4, 9.6])
    // The roof: two slopes and the gable ends under them.
    .box(roof, [0, 8.4, 2.6], [14.6, 0.5, 7], [0.72, 0, 0]).box(roof, [0, 8.4, -2.6], [14.6, 0.5, 7], [-0.72, 0, 0])
    .box(walls, [0, 7.4, 0], [12.6, 1.8, 6]).box(walls, [0, 8.8, 0], [12.6, 1.8, 2.6])
    .box(0xa85c43, [3.6, 9.6, -1.8], [1.4, 4.4, 1.4])
    .box(0x5a3a2a, [0, 1.8, 4.6], [1.7, 3.6, 0.2]).box(0xd9d5cc, [0, 0.15, 6.4], [2.2, 0.3, 4])
    // The garage.
    .box(walls, [9, 2.4, 0.4], [6, 4.8, 8]).box(roof, [9, 5.1, 0.4], [6.8, 0.6, 9]).box(0xf6f6f2, [9, 1.9, 4.5], [4.6, 3.6, 0.15]).box(0xcfcfca, [9, 0.05, 9], [5, 0.1, 9]);
  for (const x of [-4, 4]) s.box(0xffffff, [x, 3.4, 4.55], [2.6, 2.4, 0.15]).box(0x8fc9ee, [x, 3.4, 4.62], [2.1, 1.9, 0.15]);
  return s;
}

const today: Look = {
  sky: 0x2f93ec, haze: 0xd3ecff, sun: 0xfff6e0, land: 0x79bf5c,
  grass: { tall: 0x3f9a34, short: 0xb5e66a },
  edge: () => {
    const s = new Sculpture().box(0xffffff, [0, 0.95, 0], [0.12, 0.2, 4.1]);
    for (let i = 0; i < 4; i++) s.box(0xf7f7f2, [0.08, 0.7, -1.5 + i], [0.14, 1.4, 0.45]);
    return s;
  },
  props: [
    {
      count: 80, room: 5,
      build: () => new Sculpture().tube(0x7a5638, [0, 2.4, 0], [0.6, 4.8, 0.6], { sides: 7 })
        .lump(0x4da344, [0, 6.8, 0], [3.4, 3.2, 3.4]).lump(0x5fb551, [1.4, 8.2, 0.6], [2.2, 2, 2.2]).lump(0x429539, [-1.5, 6, -1], [2.2, 2, 2.2]),
    },
    { count: 60, room: 3, build: () => new Sculpture().lump(0x3c8f3c, [0, 0.8, 0], [1.5, 1.2, 1.5]).ball(0xff8ab5, [0.6, 1.6, 0.6], [0.3, 0.3, 0.3]).ball(0xff8ab5, [-0.7, 1.5, 0.3], [0.3, 0.3, 0.3]).ball(0xffffff, [0, 1.9, -0.4], [0.3, 0.3, 0.3]) },
    // Garden gnomes, barbecues, flamingos and paddling pools.
    { count: 16, room: 2, build: () => new Sculpture().ball(0x3f6fc4, [0, 0.7, 0], [0.5, 0.7, 0.5]).ball(0xf2c39b, [0, 1.5, 0.1], [0.35, 0.35, 0.35]).ball(0xffffff, [0, 1.25, 0.3], [0.32, 0.45, 0.2]).tube(0xd23b3b, [0, 2.2, 0], [0.42, 1.2, 0.42], { top: 0, sides: 8 }) },
    { count: 14, room: 3, build: () => new Sculpture().ball(0xb3282d, [0, 1.7, 0], [0.9, 0.7, 0.9]).tube(0x333333, [-0.4, 0.7, 0.3], [0.07, 1.5, 0.07], { sides: 4 }).tube(0x333333, [0.4, 0.7, 0.3], [0.07, 1.5, 0.07], { sides: 4 }).tube(0x333333, [0, 0.7, -0.5], [0.07, 1.5, 0.07], { sides: 4 }) },
    { count: 16, room: 2, build: () => new Sculpture().ball(0xff6fa5, [0, 1.7, 0], [0.4, 0.4, 0.7]).tube(0x333333, [0, 0.7, 0], [0.05, 1.4, 0.05], { sides: 4 }).tube(0xff6fa5, [0, 2.3, 0.6], [0.1, 1, 0.1], { sides: 5 }).ball(0xff6fa5, [0, 2.9, 0.7], [0.18, 0.18, 0.28]) },
  ],
  sights() {
    const group = new THREE.Group();
    const homes = [house(0xf3e2b8, 0x8c4a3c), house(0xbfd9ea, 0x4a5a72), house(0xf0c9c0, 0x6d5548), house(0xd8e8c8, 0x5b6b52)].map((h) => h.shape());
    const material = paint();
    // Streets of houses all round the outside, facing in, and a few in the middle.
    for (const [x, z, turn, kind] of [
      [-120, -165, 0, 0], [-85, -165, 0, 1], [-50, -165, 0, 2], [-15, -165, 0, 3], [20, -165, 0, 0], [55, -165, 0, 1], [90, -165, 0, 2],
      [215, -70, -1.57, 1], [212, -30, -1.57, 3], [210, 10, -1.57, 0], [205, 50, -1.57, 2], [200, 90, -1.57, 1],
      [-185, -20, 1.57, 2], [-190, 25, 1.57, 0], [-185, 70, 1.57, 1], [30, 95, Math.PI, 3], [5, 130, Math.PI, 2], [15, 45, 0, 0], [70, -72, 0, 1], [-70, 20, 1.57, 3],
      [110, -65, 0, 2], [110, 5, Math.PI, 0], [-60, 145, Math.PI, 1], [-100, 150, Math.PI, 0],
    ] as const) {
      const home = new THREE.Mesh(homes[kind], material);
      home.castShadow = home.receiveShadow = true;
      if (clear(x, z, 11)) group.add(stand(home, x, z, turn));
    }
    // A water tower to find your way by.
    group.add(stand(new Sculpture()
      .ball(0x9fd0ea, [0, 34, 0], [10, 8, 10]).box(0xffffff, [0, 34, 0], [20.4, 2, 6]).tube(0xdfe7ea, [0, 14, 0], [2, 28, 2], { sides: 8 })
      .tube(0xdfe7ea, [-6, 14, -5], [0.6, 29, 0.6], { sides: 6 }).tube(0xdfe7ea, [6, 14, -5], [0.6, 29, 0.6], { sides: 6 }).tube(0xdfe7ea, [0, 14, 7], [0.6, 29, 0.6], { sides: 6 }).mesh(), -10, 215));
    return group;
  },
};

export const LOOKS: readonly Look[] = [dinosaurs, castles, today];

/** Whether something with this much room round it is well clear of the track, the shortcut and the pond. */
const clear = (x: number, z: number, room: number) => Math.hypot(x - POND.x, z - POND.z) > POND.r + 1.5 + room
  && Math.abs(locate(x, z).side) > HALF_WIDTH + 1.5 + room && Math.abs(locateCut(x, z).side) > CUT_HALF + 1.5 + room;

/** Low hills all round the horizon, so the land doesn't just stop. */
function hills(color: number): THREE.Mesh {
  const s = new Sculpture();
  const random = dice(77);
  const shade = new THREE.Color();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + random() * 0.15;
    const away = 390 + random() * 90;
    shade.set(color).multiplyScalar(0.72 + random() * 0.3);
    s.ball(shade, [Math.cos(a) * away, -8, Math.sin(a) * away], [70 + random() * 60, 26 + random() * 34, 60]);
  }
  const mesh = s.mesh();
  mesh.castShadow = false;
  return mesh;
}

/** Everything round the track for one age, past what lines it. */
export function createScenery(age: number, fewer: boolean): THREE.Group {
  const look = LOOKS[age]!;
  const group = new THREE.Group();
  group.add(look.sights(), hills(look.land));
  const random = dice(age * 31 + 7);
  const pose = new THREE.Object3D();
  const taken: [number, number, number][] = [];
  // Keep off the big things.
  for (const sight of group.children[0]!.children) taken.push([sight.position.x, sight.position.z, 13]);
  for (const prop of look.props) {
    const count = fewer ? Math.ceil(prop.count * 0.6) : prop.count;
    const mesh = new THREE.InstancedMesh(prop.build().shape(), paint(), count);
    let placed = 0;
    for (let tries = 0; tries < count * 14 && placed < count; tries++) {
      const x = (random() * 2 - 1) * 260;
      const z = (random() * 2 - 1) * 230;
      if (taken.some(([tx, tz, room]) => Math.hypot(tx - x, tz - z) < room + prop.room) || !clear(x, z, prop.room)) continue;
      taken.push([x, z, prop.room]);
      pose.position.set(x, 0, z);
      pose.rotation.y = random() * Math.PI * 2;
      pose.scale.setScalar(0.8 + random() * 0.6);
      pose.updateMatrix();
      mesh.setMatrixAt(placed++, pose.matrix);
    }
    mesh.count = placed;
    mesh.castShadow = true;
    // It's all round the track, so there's no point checking whether it's on screen.
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

/** A sky dome in this age's colors, with a sun and clouds. Keep it centered on the camera. */
export function createSky(age: number, sunAt: THREE.Vector3): THREE.Group {
  const look = LOOKS[age]!;
  const group = new THREE.Group();
  const geometry = new THREE.SphereGeometry(700, 24, 14);
  const [top, haze] = [new THREE.Color(look.sky), new THREE.Color(look.haze)];
  const colors: number[] = [];
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const c = haze.clone().lerp(top, Math.pow(Math.max(0, pos.getY(i) / 700), 0.4));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -3;
  group.add(dome);
  const blob = picture(64, 64, (g) => {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  });
  const sprite = (options: THREE.SpriteMaterialParameters) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: blob, fog: false, depthWrite: false, transparent: true, ...options }));
    s.renderOrder = -2;
    group.add(s);
    return s;
  };
  const glow = sprite({ color: 0xfff1c0 });
  glow.scale.set(260, 260, 1);
  glow.position.copy(sunAt).setLength(650);
  const random = dice(5 + age);
  for (let i = 0; i < 12; i++) {
    const angle = random() * Math.PI * 2;
    const cloud = sprite({ opacity: 0.5 + random() * 0.3 });
    cloud.scale.set(120 + random() * 120, 36 + random() * 24, 1);
    cloud.position.set(Math.cos(angle) * 620, (0.14 + random() * 0.3) * 650, Math.sin(angle) * 620);
  }
  return group;
}


