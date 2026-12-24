import * as THREE from 'three';
import { dice, paint, picture, Sculpture } from './shapes.ts';
import type { Course } from './courses.ts';
import { weedAt } from './creatures.ts';
import { Crowd } from './crowd.ts';
import type { GrassColors } from './grass.ts';
import type { Track } from './track.ts';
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
  /** Things dotted about, how many there are for each PER_LAND of land, and how much room each needs. */
  props: { build(): Sculpture; count: number; room: number }[];
  /** Big things there's one of, away from the track. They're laid out for the first track, and moved clear of whichever one it is (`settle`). */
  sights(): THREE.Object3D;
}

/** Puts a model somewhere, turned, at a size. With `room`, it's left out unless there's that much room round it. */
function stand(model: THREE.Mesh, x: number, z: number, turn = 0, size = 1, room?: number): THREE.Mesh {
  model.userData.room = room;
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
        .mesh(), -390, 400),
      stand(longNeck(0x6f9e86, 0x557f6b).mesh(), 110, -20, 1.9, 0.95),
      stand(longNeck(0xa98bb0, 0x8a6d93).mesh(), 235, 40, -1.2, 1.15),
      stand(longNeck(0x7fa3c0, 0x5f83a3).mesh(), 14, 110, 0.4, 0.8),
      stand(longNeck(0x9fa86b, 0x7f8850).mesh(), -80, 240, 1.7, 0.95),
      stand(longNeck(0x6f9e86, 0x557f6b).mesh(), -300, -10, 1.4, 1.1),
      stand(tRex().mesh(), 14, 45, 2.4, 0.95),
      stand(tRex().mesh(), 60, -178, -0.3, 1.1),
      stand(tRex().mesh(), 60, 262, 0.2, 1),
      stand(tRex().mesh(), -60, 360, 3, 1.1),
      stand(tRex().mesh(), -265, 150, 1.6, 1.1),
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

const windmill = () => new Sculpture().tube(0xe9dcc2, [0, 7, 0], [5, 14, 5], { top: 0.7, sides: 9 }).tube(0xa5452f, [0, 16, 0], [4.4, 5, 4.4], { top: 0, sides: 9 })
  .box(0xf7f0df, [0, 13, 4.6], [1.6, 19, 0.25], [0, 0, 0.5]).box(0xf7f0df, [0, 13, 4.6], [19, 1.6, 0.25], [0, 0, 0.5]);

const tower = (roof: number) => new Sculpture().tube(0xb9b4ab, [0, 9, 0], [4.6, 18, 4.6], { sides: 10 }).tube(roof, [0, 21.5, 0], [5.8, 8, 5.8], { top: 0, sides: 10 }).box(0x39404f, [0, 13, 4.4], [1.2, 2.4, 0.6]);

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
      stand(castle().mesh(), -20, 385, Math.PI, 1.35),
      stand(castle().mesh(), 285, -60, -1.7, 0.95),
      stand(castle().mesh(), -330, 60, 1.6, 1),
      // Windmills, one in the middle of each half.
      stand(windmill().mesh(), 112, -20, 2.6, 1),
      stand(windmill().mesh(), -70, 255, 0.3, 1),
      stand(tower(0xa03c44).mesh(), 14, 70, 2, 1),
      stand(tower(0x3f5fa8).mesh(), -205, -30, 1, 1),
      stand(tower(0xa03c44).mesh(), 235, 180, -1.4, 1.1),
      stand(tower(0x3f5fa8).mesh(), -250, 160, 1.4, 1.1),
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
      [-225, -160, 0, 2], [-190, -165, 0, 3], [-155, -165, 0, 0], [-120, -165, 0, 0], [-85, -165, 0, 1], [-50, -165, 0, 2], [-15, -165, 0, 3], [20, -165, 0, 0], [55, -165, 0, 1], [90, -165, 0, 2],
      [215, -70, -1.57, 1], [212, -30, -1.57, 3], [210, 10, -1.57, 0], [205, 50, -1.57, 2], [203, 90, -1.57, 1], [200, 130, -1.57, 3], [215, 210, -1.57, 0], [217, 250, -1.57, 2], [205, 300, -1.57, 1],
      [130, 352, Math.PI, 3], [95, 354, Math.PI, 0], [60, 356, Math.PI, 2], [25, 356, Math.PI, 1], [-10, 356, Math.PI, 3], [-45, 356, Math.PI, 0], [-80, 356, Math.PI, 2], [-115, 356, Math.PI, 1], [-150, 354, Math.PI, 3],
      [-255, 275, 1.57, 1], [-258, 235, 1.57, 0], [-255, 195, 1.57, 2], [-290, 50, 1.57, 3], [-290, 10, 1.57, 1], [-290, -30, 1.57, 2], [-285, -70, 1.57, 0],
      // And in the middle.
      [15, 50, 0, 0], [15, 85, 0, 2], [15, 120, Math.PI, 3], [112, -65, 0, 2], [110, 5, Math.PI, 0], [-150, 262, Math.PI, 3], [-110, 262, Math.PI, 1], [-70, 262, Math.PI, 0], [-30, 262, Math.PI, 2], [40, 262, Math.PI, 1], [90, 262, Math.PI, 3],
      [-70, 215, 0, 1], [-205, -10, 1.57, 1], [-205, -50, 1.57, 3],
    ] as const) {
      const home = new THREE.Mesh(homes[kind], material);
      home.castShadow = home.receiveShadow = true;
      group.add(stand(home, x, z, turn, 1, 11));
    }
    // A water tower to find your way by.
    group.add(stand(new Sculpture()
      .ball(0x9fd0ea, [0, 34, 0], [10, 8, 10]).box(0xffffff, [0, 34, 0], [20.4, 2, 6]).tube(0xdfe7ea, [0, 14, 0], [2, 28, 2], { sides: 8 })
      .tube(0xdfe7ea, [-6, 14, -5], [0.6, 29, 0.6], { sides: 6 }).tube(0xdfe7ea, [6, 14, -5], [0.6, 29, 0.6], { sides: 6 }).tube(0xdfe7ea, [0, 14, 7], [0.6, 29, 0.6], { sides: 6 }).mesh(), -90, 180));
    return group;
  },
};

// --- The Wild West ---

function saguaro(): Sculpture {
  const s = new Sculpture().tube(0x4f8f4a, [0, 3, 0], [0.7, 6, 0.7], { top: 0.9, sides: 8 }).ball(0x4f8f4a, [0, 6, 0], [0.64, 0.6, 0.64]);
  for (const [x, y, tall] of [[1.5, 3, 2.2], [-1.4, 2.3, 1.7]] as const) {
    s.tube(0x5a9c54, [x / 2, y, 0], [0.42, Math.abs(x), 0.42], { sides: 7, turn: [0, 0, Math.PI / 2] }).tube(0x5a9c54, [x, y + tall / 2, 0], [0.45, tall, 0.45], { sides: 7 }).ball(0x5a9c54, [x, y + tall, 0], [0.42, 0.4, 0.42]);
  }
  return s.ball(0xff7fb0, [0.1, 6.6, 0], [0.28, 0.2, 0.28]).ball(0xff7fb0, [1.5, 5.5, 0], [0.2, 0.16, 0.2]);
}

/** A flat-topped mountain, in stripes. */
function mesa(wide: number, tall: number): Sculpture {
  const s = new Sculpture();
  const bands = [0xc8683c, 0xdb8450, 0xb9552f, 0xe39a62, 0xc8683c];
  bands.forEach((color, i) => s.tube(color, [0, (i + 0.5) * (tall / 5), 0], [wide * (1.3 - i * 0.1), tall / 5, wide * (0.95 - i * 0.07)], { top: i === 0 ? 0.86 : 0.97, sides: 11 }));
  return s;
}

/** A shop with a big false front. */
function shop(walls: number, trim: number, wide: number): Sculpture {
  const s = new Sculpture().box(walls, [0, 3, -3], [wide, 6, 8]).box(walls, [0, 4.8, 1.1], [wide + 0.8, 9.6, 0.4]).box(trim, [0, 9.8, 1.1], [wide + 1.6, 0.6, 0.8]).box(trim, [0, 7.6, 1.4], [wide * 0.75, 1.5, 0.15])
    .box(0x8a5f3c, [0, 4.4, 2.9], [wide + 0.8, 0.25, 3.6], [0.1, 0, 0]).box(0xa57a4f, [0, 0.25, 2.9], [wide + 0.8, 0.5, 3.6]).box(0x4a2f1c, [0, 2, 1.35], [2, 3.4, 0.15]);
  for (const x of [-wide / 2, wide / 2]) s.tube(0x6b4a2f, [x, 2.3, 4.4], [0.16, 4.4, 0.16], { sides: 5 });
  for (const x of [-wide * 0.33, wide * 0.33]) s.box(0xfff0b8, [x, 2.6, 1.35], [1.5, 1.7, 0.15]).box(trim, [x, 2.6, 1.42], [0.14, 1.7, 0.1]);
  return s;
}

const west: Look = {
  sky: 0x2f8fd0, haze: 0xffe3b3, sun: 0xffe8bf, land: 0xdba968,
  grass: { tall: 0x8f9c38, short: 0xdce07a },
  edge: () => new Sculpture().box(0x8a5f3c, [0, 0.95, 0], [0.16, 0.22, 4.2], [0.03, 0, 0]).box(0x9c6f48, [0, 0.5, 0], [0.16, 0.22, 4.2], [-0.03, 0, 0])
    .tube(0x7a5232, [0, 0.65, -1.6], [0.2, 1.3, 0.2], { sides: 6 }).tube(0x7a5232, [0, 0.65, 0.5], [0.2, 1.3, 0.2], { sides: 6 }),
  props: [
    { count: 100, room: 3, build: saguaro },
    { count: 70, room: 2, build: () => new Sculpture().lump(0xa8a552, [0, 0.6, 0], [1.1, 0.8, 1.1]).lump(0x8f8e40, [0.9, 0.4, 0.3], [0.7, 0.5, 0.7]) },
    { count: 40, room: 4, build: () => new Sculpture().lump(0xc8683c, [0, 0.9, 0], [2.6, 2, 2.1]).lump(0xdb8450, [1.9, 0.5, 0.8], [1.3, 1.1, 1.2]).lump(0xb9552f, [-0.4, 2.2, -0.2], [1.5, 1.1, 1.3]) },
    // Barrels, wagon wheels, tumbleweeds, and cattle skulls.
    { count: 18, room: 2, build: () => new Sculpture().tube(0x8a5f3c, [0, 0.9, 0], [0.8, 1.8, 0.8], { sides: 10 }).tube(0x4a4d52, [0, 0.45, 0], [0.84, 0.18, 0.84], { sides: 10 }).tube(0x4a4d52, [0, 1.35, 0], [0.84, 0.18, 0.84], { sides: 10 }) },
    {
      count: 16, room: 2,
      build() {
        const s = new Sculpture().ring(0x7a5232, [0, 1.3, 0], 1.2, 0.14, [-0.25, 0, 0]);
        for (let i = 0; i < 4; i++) s.box(0x9c6f48, [0, 1.3, 0], [2.3, 0.12, 0.12], [-0.25, 0, (i / 4) * Math.PI]);
        return s;
      },
    },
    { count: 26, room: 2, build: () => new Sculpture().ring(0xb98f4e, [0, 0.8, 0], 0.7, 0.08, [0, 0, 0]).ring(0xa67c3e, [0, 0.8, 0], 0.7, 0.08, [0, Math.PI / 2, 0]).ring(0xc9a05e, [0, 0.8, 0], 0.7, 0.08, [Math.PI / 2, 0, 0]).ring(0xb98f4e, [0, 0.8, 0], 0.6, 0.1, [0.8, 0.8, 0]) },
    { count: 10, room: 2, build: () => new Sculpture().ball(0xf6efdd, [0, 0.5, 0], [0.45, 0.4, 0.6]).box(0xf6efdd, [0, 0.35, 0.6], [0.4, 0.35, 0.6]).ball(0x2b2320, [-0.22, 0.6, 0.45], [0.12, 0.14, 0.1]).ball(0x2b2320, [0.22, 0.6, 0.45], [0.12, 0.14, 0.1]).tube(0xe8dcc0, [-0.75, 0.85, -0.1], [0.12, 0.9, 0.12], { top: 0.2, sides: 5, turn: [0, 0, 0.9] }).tube(0xe8dcc0, [0.75, 0.85, -0.1], [0.12, 0.9, 0.12], { top: 0.2, sides: 5, turn: [0, 0, -0.9] }) },
  ],
  sights() {
    const group = new THREE.Group();
    const shops = [shop(0xc98b5a, 0x7a3b2a, 11), shop(0x7fa3a0, 0xf0e2c0, 9), shop(0xb85c46, 0xf5c542, 12), shop(0xd9b87a, 0x5a3a2a, 10)].map((h) => h.shape());
    const material = paint();
    for (const [x, z, turn, kind] of [
      [-60, -160, 0, 0], [-46, -160, 0, 1], [-32, -160, 0, 2], [-17, -160, 0, 3], [-3, -160, 0, 1], [100, -30, 0, 2], [114, -30, 0, 3], [8, 75, 0, 0], [22, 75, 0, 1], [215, 10, -1.57, 2], [215, 25, -1.57, 3],
      [60, 262, Math.PI, 0], [45, 262, Math.PI, 1], [30, 262, Math.PI, 2], [-60, 355, Math.PI, 3], [-74, 355, Math.PI, 0], [-88, 355, Math.PI, 1], [-102, 355, Math.PI, 2], [-288, -20, 1.57, 0], [-288, -5, 1.57, 3], [-205, -30, 1.57, 1],
    ] as const) {
      const front = new THREE.Mesh(shops[kind], material);
      front.castShadow = front.receiveShadow = true;
      group.add(stand(front, x, z, turn, 1, 8));
    }
    group.add(
      stand(mesa(60, 95).mesh(), -360, 380), stand(mesa(45, 75).mesh(), -390, 180, 0.6), stand(mesa(55, 110).mesh(), 345, 220, 1), stand(mesa(38, 70).mesh(), 340, -200, 0.3), stand(mesa(42, 85).mesh(), -390, -210, 2), stand(mesa(48, 80).mesh(), 140, 480, 1.4),
      stand(mesa(9, 24).mesh(), 15, 115, 0.4), stand(mesa(8, 30).mesh(), 110, 15, 1.1), stand(mesa(11, 26).mesh(), -110, 262, 0.7), stand(mesa(8, 28).mesh(), -80, 200, 2),
      // A water tower on legs, to find your way by.
      stand(new Sculpture().tube(0x9c6f48, [0, 17, 0], [5, 7, 5], { sides: 12 }).tube(0x6b4a2f, [0, 22, 0], [5.6, 3.4, 5.6], { top: 0, sides: 12 }).tube(0x4a4d52, [0, 15, 0], [5.1, 0.4, 5.1], { sides: 12 }).tube(0x4a4d52, [0, 19, 0], [5.1, 0.4, 5.1], { sides: 12 })
        .tube(0x7a5232, [-3, 7, -3], [0.4, 14, 0.4], { sides: 5 }).tube(0x7a5232, [3, 7, -3], [0.4, 14, 0.4], { sides: 5 }).tube(0x7a5232, [-3, 7, 3], [0.4, 14, 0.4], { sides: 5 }).tube(0x7a5232, [3, 7, 3], [0.4, 14, 0.4], { sides: 5 }).mesh(), -10, 262),
    );
    return group;
  },
};

// --- The far future ---

/** A tower of rings and lights. */
function skyscraper(color: number, glow: number, tall: number): Sculpture {
  const s = new Sculpture().tube(color, [0, tall / 2, 0], [6, tall, 6], { top: 0.55, sides: 10 }).ball(glow, [0, tall + 1, 0], [4, 3.4, 4]).tube(color, [0, tall + 8, 0], [0.4, 12, 0.4], { top: 0.2, sides: 5 });
  for (let i = 1; i < 5; i++) s.tube(glow, [0, (tall * i) / 5, 0], [6.5 - (i / 5) * 2.7, 0.9, 6.5 - (i / 5) * 2.7], { sides: 10 });
  // A walkway round it like a ring round a planet.
  return s.ring(0xffffff, [0, tall * 0.68, 0], 9, 0.7, [Math.PI / 2 + 0.15, 0, 0]);
}

const saucer = () => new Sculpture().ball(0xcfd6e6, [0, 0, 0], [8, 1.7, 8]).ball(0x7ff3ff, [0, 1.5, 0], [3.6, 2.8, 3.6]).ring(0xff5fd0, [0, -0.2, 0], 7, 0.5, [Math.PI / 2, 0, 0]).ball(0xfff27a, [0, -1.4, 0], [2.6, 0.7, 2.6]);

const future: Look = {
  sky: 0x3a1fa8, haze: 0xffb8e8, sun: 0xffe6fb, land: 0x7a6cc8,
  grass: { tall: 0x159a8c, short: 0x8df7c4 },
  edge: () => new Sculpture().box(0x4a3f8f, [0, 0.3, 0], [0.7, 0.6, 4.15]).box(0x7ff3ff, [0, 0.72, 0], [0.24, 0.24, 4.15]).tube(0xff5fd0, [0, 0.8, 0], [0.24, 1.3, 0.24], { sides: 6 }),
  props: [
    // Trees that glow.
    { count: 90, room: 4, build: () => new Sculpture().tube(0x5a4fb0, [0, 2.6, 0], [0.45, 5.2, 0.45], { top: 0.6, sides: 6 }).ball(0xff7fdc, [0, 6.6, 0], [2.5, 2.3, 2.5]).ball(0xffb0ee, [1.4, 7.9, 0.5], [1.4, 1.3, 1.4]).ball(0xe35fd0, [-1.4, 5.8, -0.6], [1.5, 1.4, 1.5]) },
    { count: 70, room: 3, build: () => new Sculpture().tube(0x7ff3ff, [0, 1.8, 0], [0.7, 3.6, 0.7], { top: 0, sides: 5, turn: [0.12, 0, 0.1] }).tube(0xa4a0ff, [0.8, 1.1, 0.3], [0.5, 2.3, 0.5], { top: 0, sides: 5, turn: [0.1, 0, -0.4] }).tube(0xc8f8ff, [-0.7, 0.9, -0.2], [0.45, 1.9, 0.45], { top: 0, sides: 5, turn: [-0.1, 0, 0.45] }) },
    // Pod homes, each with its own bit of lawn.
    { count: 18, room: 6, build: () => new Sculpture().ball(0xf4f2ff, [0, 2.2, 0], [4, 3.2, 4]).ball(0x7ff3ff, [0, 2.6, 2.4], [2, 1.5, 1.8]).tube(0xff5fd0, [0, 0.4, 0], [4.3, 0.6, 4.3], { sides: 12 }).tube(0xcfd6e6, [0, 6, 0], [0.12, 2.2, 0.12], { sides: 4 }).ball(0xfff27a, [0, 7.2, 0], [0.4, 0.4, 0.4]) },
    // Robots out for a stroll, and gnomes from today that nobody ever moved.
    { count: 16, room: 2, build: () => new Sculpture().box(0xcfd6e6, [0, 1.3, 0], [1.2, 1.3, 0.9]).box(0xe8ecf6, [0, 2.5, 0], [0.9, 0.8, 0.8]).ball(0x7ff3ff, [-0.22, 2.55, 0.42], [0.14, 0.18, 0.08]).ball(0x7ff3ff, [0.22, 2.55, 0.42], [0.14, 0.18, 0.08]).tube(0xff5fd0, [0, 3.2, 0], [0.06, 0.7, 0.06], { sides: 4 }).ball(0xff5fd0, [0, 3.6, 0], [0.16, 0.16, 0.16]).tube(0x4a3f8f, [0, 0.35, 0], [0.5, 0.7, 0.5], { sides: 8 }) },
    { count: 14, room: 2, build: () => new Sculpture().ball(0x3f6fc4, [0, 0.7, 0], [0.5, 0.7, 0.5]).ball(0xf2c39b, [0, 1.5, 0.1], [0.35, 0.35, 0.35]).ball(0xffffff, [0, 1.25, 0.3], [0.32, 0.45, 0.2]).tube(0xd23b3b, [0, 2.2, 0], [0.42, 1.2, 0.42], { top: 0, sides: 8 }).ring(0x7ff3ff, [0, 1.6, 0.05], 0.62, 0.06, [0, 0, 0]) },
  ],
  sights() {
    const group = new THREE.Group();
    group.add(
      stand(skyscraper(0x6f63d8, 0x7ff3ff, 80).mesh(), -40, 385), stand(skyscraper(0x8d5fd0, 0xff7fdc, 105).mesh(), 60, 400), stand(skyscraper(0x4f7fd8, 0xfff27a, 70).mesh(), 250, 60), stand(skyscraper(0x6f63d8, 0xff7fdc, 90).mesh(), 265, -80),
      stand(skyscraper(0x4f7fd8, 0x7ff3ff, 85).mesh(), -310, 60), stand(skyscraper(0x8d5fd0, 0xfff27a, 60).mesh(), 60, -210), stand(skyscraper(0x4f7fd8, 0xff7fdc, 75).mesh(), -140, -220), stand(skyscraper(0x6f63d8, 0xfff27a, 95).mesh(), -290, 270), stand(skyscraper(0x8d5fd0, 0x7ff3ff, 65).mesh(), 255, 230),
      stand(skyscraper(0x6f63d8, 0x7ff3ff, 34).mesh(), 15, 100, 0, 0.7), stand(skyscraper(0x8d5fd0, 0xfff27a, 34).mesh(), 112, -20, 0, 0.7), stand(skyscraper(0x4f7fd8, 0xff7fdc, 34).mesh(), -80, 250, 0, 0.7), stand(skyscraper(0x6f63d8, 0xfff27a, 34).mesh(), 60, 262, 0, 0.7),
    );
    for (const [x, y, z, size] of [[-70, 46, 40, 1], [115, 60, 30, 1.3], [30, 52, -80, 0.8], [-250, 70, 130, 1.6], [20, 56, 250, 1.2], [-120, 48, 330, 0.9]] as const) {
      const ship = stand(saucer().mesh(), x, z, x, size);
      ship.position.y = y;
      ship.rotation.z = 0.15;
      ship.castShadow = false;
      group.add(ship);
    }
    // Two planets, low in the sky.
    const planet = (color: number, ring: number, x: number, y: number, z: number, size: number) => {
      const mesh = new THREE.Mesh(new Sculpture().ball(color, [0, 0, 0], [size, size, size]).ring(ring, [0, 0, 0], size * 1.6, size * 0.12, [1.25, 0.3, 0]).shape(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    planet(0xffa86b, 0xffe0b0, -330, 210, 480, 52);
    planet(0x8fd8ff, 0xffffff, 590, 200, 240, 30);
    return group;
  },
};

export const LOOKS: readonly Look[] = [dinosaurs, castles, west, today, future];

/** The middle of the land a track covers, how far it goes from there each way, and how far away its farthest bit is. */
export function spread(track: Track): { x: number; z: number; wide: number; long: number; reach: number } {
  const all = Array.from({ length: track.points }, (_, i) => track.center(i * track.step));
  const [xs, zs] = [all.map((p) => p.x), all.map((p) => p.z)];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  return { x, z, wide: (x1 - x0) / 2, long: (z1 - z0) / 2, reach: Math.max(...all.map((p) => Math.hypot(p.x - x, p.z - z))) };
}

/** Whether something with this much room round it is well clear of the track, the shortcut and the ponds. */
const clear = ({ track, ponds }: Course, x: number, z: number, room: number) => ponds.every((pond) => Math.hypot(x - pond.x, z - pond.z) > pond.r + 1.5 + room)
  && !track.passes(x, z, HALF_WIDTH + 1.5 + room) && Math.abs(track.locateCut(x, z).side) > CUT_HALF + 1.5 + room;

/** How far a sight can be moved to find room for it. */
const FARTHEST_MOVE = 110;

/**
 * Finds a place for each of an age's big things. They were laid out round the first track. Each goes
 * to the nearest place that's clear of the track and of the ones before it, and if that's somewhere
 * else, turns to face the track. Returns the ground they take up.
 */
function settle(course: Course, sights: THREE.Object3D): [x: number, z: number, room: number][] {
  const taken: [number, number, number][] = [];
  for (const sight of [...sights.children]) {
    const { position: at, userData } = sight;
    // Flying saucers and planets are out of everyone's way.
    if (at.y !== 0 || !(sight instanceof THREE.Mesh)) continue;
    if (!sight.geometry.boundingBox) sight.geometry.computeBoundingBox();
    const box = sight.geometry.boundingBox!;
    const room: number = userData.room ?? Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z) * sight.scale.x;
    let found = false;
    for (let away = 0; away <= FARTHEST_MOVE && !found; away += 5) {
      for (let i = 0; i < (away ? 16 : 1) && !found; i++) {
        const [x, z] = [at.x + Math.cos((i / 8) * Math.PI) * away, at.z + Math.sin((i / 8) * Math.PI) * away];
        if (taken.some(([tx, tz, r]) => Math.hypot(tx - x, tz - z) < r + room * 0.8) || !clear(course, x, z, room)) continue;
        found = true;
        if (away > 0) {
          at.set(x, 0, z);
          const { s } = course.track.locate(x, z);
          const near = course.track.center(s);
          sight.rotation.y = Math.atan2(near.x - x, near.z - z);
        }
        taken.push([x, z, room]);
      }
    }
    if (!found) sight.removeFromParent();
  }
  return taken;
}

/** Turns sights that are the same model, such as houses, into a crowd each, so a whole street is one draw. */
function gather(sights: THREE.Object3D, range: number): Crowd[] {
  const same = new Map<THREE.BufferGeometry, THREE.Mesh[]>();
  for (const sight of sights.children) if (sight instanceof THREE.Mesh) same.set(sight.geometry, [...(same.get(sight.geometry) ?? []), sight]);
  return [...same].flatMap(([shape, meshes]) => {
    if (meshes.length < 2) return [];
    const crowd = new Crowd(shape, meshes[0]!.material as THREE.Material, meshes.map((mesh) => {
      mesh.removeFromParent();
      mesh.updateMatrix();
      return mesh.matrix;
    }), range);
    crowd.mesh.receiveShadow = true;
    return [crowd];
  });
}

/** Low hills all round the horizon, so the land doesn't just stop. */
function hills(color: number, track: Track): THREE.Mesh {
  const s = new Sculpture();
  const random = dice(77);
  const shade = new THREE.Color();
  const { x, z, reach } = spread(track);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + random() * 0.15;
    const away = reach + 180 + random() * 90;
    shade.set(color).multiplyScalar(0.72 + random() * 0.3);
    s.ball(shade, [x + Math.cos(a) * away, -8, z + Math.sin(a) * away], [70 + random() * 60, 26 + random() * 34, 60]);
  }
  const mesh = s.mesh();
  mesh.castShadow = false;
  return mesh;
}

/** How far past the track things are dotted about. */
const PAST = 105;
/** The counts in `Look.props` are for this much land. A bigger track has more. */
const PER_LAND = 240_000;

/** Everything round the track for one age, past what lines it. The crowds are in the group too, and need to be told where the camera is. */
export function createScenery(course: Course, age: number, fewer: boolean): { group: THREE.Group; crowds: Crowd[] } {
  const look = LOOKS[age]!;
  const group = new THREE.Group();
  const sights = look.sights();
  const taken = settle(course, sights);
  // Past this the haze has most of it anyway.
  const range = fewer ? 230 : 320;
  const crowds = gather(sights, range);
  group.add(sights, hills(look.land, course.track));
  const random = dice(age * 31 + 7);
  const pose = new THREE.Object3D();
  // Keep off the mystery weed too.
  const root = weedAt(course);
  taken.push([root.x, root.z, 7]);
  const land = spread(course.track);
  const [wide, long] = [land.wide + PAST, land.long + PAST];
  const more = ((wide * long * 4) / PER_LAND) * (fewer ? 0.6 : 1);
  for (const prop of look.props) {
    const count = Math.ceil(prop.count * more);
    const places: THREE.Matrix4[] = [];
    for (let tries = 0; tries < count * 14 && places.length < count; tries++) {
      const x = land.x + (random() * 2 - 1) * wide;
      const z = land.z + (random() * 2 - 1) * long;
      if (!clear(course, x, z, prop.room) || taken.some(([tx, tz, room]) => Math.hypot(tx - x, tz - z) < room + prop.room)) continue;
      taken.push([x, z, prop.room]);
      pose.position.set(x, 0, z);
      pose.rotation.y = random() * Math.PI * 2;
      pose.scale.setScalar(0.8 + random() * 0.6);
      pose.updateMatrix();
      places.push(pose.matrix.clone());
    }
    crowds.push(new Crowd(prop.build().shape(), paint(), places, range));
  }
  group.add(...crowds.map((c) => c.mesh));
  return { group, crowds };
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
