import * as THREE from 'three';
import { clamp } from './physics.ts';
import { createLabel, picture, Sculpture } from './shapes.ts';
import { inward, TRACK_LONG, trackAt } from './track.ts';
import type { DadStage } from './shared.ts';
import { BOX_SPOT, cellAt, cells, CELL, FAR_DOWN, HALF_X, HALF_Z, isCity, isRoad, lotsFor } from './town.ts';

/** The basement: the table with the town's roads painted on it, the stairs, the door with Dad behind it, and the toy box. */

/** The doorway, in the back wall. `y` is the landing it opens onto. */
export const DOOR = { x: 4.4, y: 0.4, z: -HALF_Z - 2.7, wide: 3.1, tall: 3.4 };
/** The toy box, on a shelf behind the table. */
export const BOX_AT = { x: BOX_SPOT.x, y: -0.2, z: -HALF_Z - 1.2 };
const BOX = { wide: 3.4, tall: 1.05, deep: 1.5 };

const PIXELS = 60;

/** The tabletop, from above: grass or paving, the river, roads with dashes down the middle, and a yard round each building. */
function paintTown(g: CanvasRenderingContext2D, round: number): void {
  const [wide, tall] = [HALF_X * 2 * PIXELS, HALF_Z * 2 * PIXELS];
  const px = (x: number) => (x + HALF_X) * PIXELS;
  const pz = (z: number) => (z + HALF_Z) * PIXELS;
  const city = isCity(round);
  g.fillStyle = city ? '#a9b8a4' : '#7cc26a';
  g.fillRect(0, 0, wide, tall);
  if (city) {
    // Paving stones, and a bit of park where the trees are.
    g.strokeStyle = '#9aaa97';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x < wide; x += 38) g.rect(x, -1, 38, tall + 2);
    for (let z = 0; z < tall; z += 38) g.rect(-1, z, wide + 2, 38);
    g.stroke();
    g.fillStyle = '#7cc26a';
    for (const { column, row } of cells(round, 'T')) {
      const { x, z } = cellAt(column, row);
      g.beginPath();
      g.roundRect(px(x - CELL * 0.45), pz(z - CELL * 0.45), CELL * 0.9 * PIXELS, CELL * 0.9 * PIXELS, 22);
      g.fill();
    }
  } else {
    // Little tufts, the same every time.
    for (let i = 0; i < 700; i++) {
      g.fillStyle = i % 3 ? '#6db45d' : '#93d17c';
      g.fillRect((i * 397.3) % wide, (i * 211.7) % tall, 5, 3);
    }
  }
  const river = cells(round, '~');
  if (river.length > 0) paintRiver(g, px(cellAt(river[0]!.column, 0).x), tall);
  for (const lot of lotsFor(round)) {
    const tidy = lot.kind === 'house' || lot.kind === 'barn';
    // Water, not a yard, under the bridge.
    if (lot.kind === 'bridge') continue;
    g.fillStyle = tidy ? '#a4d67f' : '#d9cfb8';
    g.beginPath();
    g.roundRect(px(lot.x - lot.w / 2 - 0.17), pz(lot.z - lot.d / 2 - 0.17), (lot.w + 0.34) * PIXELS, (lot.d + 0.34) * PIXELS, 10);
    g.fill();
  }
  const roads = cells(round, '=');
  const size = CELL * PIXELS;
  for (const [grow, color] of [[6, '#d8d2c2'], [-6, '#5d6470']] as const) {
    g.fillStyle = color;
    for (const { column, row } of roads) {
      const { x, z } = cellAt(column, row);
      const joins = (dc: number, dr: number) => (isRoad(round, column + dc, row + dr) ? size : grow);
      const [left, right, up, down] = [joins(-1, 0), joins(1, 0), joins(0, -1), joins(0, 1)].map((far) => (far === size ? size / 2 : size / 2 + far));
      g.fillRect(px(x) - left!, pz(z) - up!, left! + right!, up! + down!);
    }
  }
  g.strokeStyle = '#f7e08a';
  g.lineWidth = 4;
  g.setLineDash([16, 14]);
  for (const { column, row } of roads) {
    const { x, z } = cellAt(column, row);
    for (const [dc, dr] of [[1, 0], [0, 1]] as const) {
      if (!isRoad(round, column + dc, row + dr)) continue;
      g.beginPath();
      g.moveTo(px(x), pz(z));
      g.lineTo(px(x + dc * CELL), pz(z + dr * CELL));
      g.stroke();
    }
  }
  g.setLineDash([]);
  paintTrack(g, px, pz);
}

/** The river, from the back of the table to the front. It's only painted, so everyone wades straight across. */
function paintRiver(g: CanvasRenderingContext2D, middle: number, tall: number): void {
  const half = CELL * 0.46 * PIXELS;
  const bank = (side: number, y: number) => middle + side * half + Math.sin(y / 70) * 5;
  for (const [grow, color] of [[7, '#d9c99a'], [0, '#58a9d6']] as const) {
    g.fillStyle = color;
    g.beginPath();
    for (let y = 0; y <= tall; y += 12) g.lineTo(bank(-1, y) - grow, y);
    for (let y = tall; y >= 0; y -= 12) g.lineTo(bank(1, y) + grow, y);
    g.fill();
  }
  g.strokeStyle = '#a5dcf4';
  g.lineWidth = 4;
  for (let i = 0; i < 46; i++) {
    const x = middle + (((i * 37.7) % 74) - 37);
    const y = (i * 211.3) % tall;
    g.beginPath();
    g.arc(x, y, 9, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  }
}

/** Gravel, sleepers and two rails, all round the edge. */
function paintTrack(g: CanvasRenderingContext2D, px: (x: number) => number, pz: (z: number) => number): void {
  const line = (off: number, wide: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.beginPath();
    for (let far = 0; far < TRACK_LONG; far += 0.15) {
      const at = trackAt(far);
      const side = inward(at);
      g.lineTo(px(at.x + side.x * off), pz(at.z + side.z * off));
    }
    g.closePath();
    g.stroke();
  };
  line(0, 40, '#b9ad97');
  g.strokeStyle = '#7a5236';
  g.lineWidth = 7;
  for (let far = 0; far < TRACK_LONG - 0.1; far += TRACK_LONG / Math.round(TRACK_LONG / 0.31)) {
    const at = trackAt(far);
    const side = inward(at);
    g.beginPath();
    g.moveTo(px(at.x - side.x * 0.27), pz(at.z - side.z * 0.27));
    g.lineTo(px(at.x + side.x * 0.27), pz(at.z + side.z * 0.27));
    g.stroke();
  }
  for (const off of [-0.17, 0.17]) {
    line(off, 5, '#4a4f57');
    line(off, 2, '#dfe5ea');
  }
}

/** Dad, from his slippers up. Most of him is hidden by the wall over the door. */
function createDad(): { group: THREE.Group; feet: THREE.Object3D[]; steam: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] } {
  const group = new THREE.Group();
  const robe = 0x8f3f5c;
  const trim = 0xd98aa4;
  const pajamas = 0x9dbfe8;
  const feet = [-1, 1].map((side) => {
    const foot = new Sculpture()
      .ball(0x9b6a43, [0, 0.2, 0.28], [0.36, 0.24, 0.62]).ball(0xf2e3c8, [0, 0.34, 0.0], [0.33, 0.15, 0.32]).ball(0xc08a5a, [0, 0.33, 0.5], [0.24, 0.16, 0.26])
      .tube(pajamas, [0, 1.1, -0.04], [0.27, 1.5, 0.27], { top: 1.1, sides: 14 });
    for (const y of [0.55, 0.9, 1.25]) foot.ring(0x6f93c4, [0, y, -0.04], 0.285, 0.028, [Math.PI / 2, 0, 0]);
    const mesh = foot.mesh();
    mesh.position.x = side * 0.45;
    group.add(mesh);
    return mesh;
  });
  const robeShape = new Sculpture()
    .tube(robe, [0, 2.75, -0.06], [0.98, 2.4, 0.66], { top: 0.88, sides: 20 }).tube(trim, [0, 1.6, -0.06], [1.0, 0.14, 0.68], { sides: 20 })
    .box(trim, [0.04, 2.7, 0.58], [0.1, 2.2, 0.08], [0.02, 0, 0.03]).box(trim, [0, 3.35, 0], [1.9, 0.24, 1.26]).box(trim, [0.3, 3.0, 0.62], [0.12, 0.6, 0.06], [0, 0, 0.15]).box(trim, [0.12, 3.02, 0.63], [0.12, 0.56, 0.06], [0, 0, -0.1]);
  group.add(robeShape.mesh());
  const mug = new Sculpture()
    .tube(robe, [0.12, 0.42, -0.42], [0.27, 1.1, 0.27], { sides: 12, turn: [0.85, 0, 0] }).ball(0xf3c3a0, [0, 0, 0.03], [0.2, 0.2, 0.2])
    .tube(0xffffff, [-0.12, 0.05, 0.3], [0.23, 0.46, 0.23], { sides: 16 }).tube(0x5a3420, [-0.12, 0.275, 0.3], [0.19, 0.02, 0.19], { sides: 16 }).ring(0xffffff, [0.14, 0.05, 0.3], 0.13, 0.04).box(0xe5484d, [-0.12, 0.05, 0.53], [0.16, 0.16, 0.02], [0, 0, Math.PI / 4])
    .mesh();
  mug.position.set(0.95, 2.05, 0.55);
  group.add(mug);
  const steam = Array.from({ length: 3 }, () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    group.add(mesh);
    return mesh;
  });
  return { group, feet, steam };
}

export function createBasement(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x2b2a33);
  const sky = new THREE.HemisphereLight(0xfff4e2, 0x8a7f96, 2);
  const lamp = new THREE.DirectionalLight(0xfff0d8, 2.2);
  lamp.position.set(-7, 18, 9);
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 4, far: 45 });
  lamp.shadow.bias = -0.0008;
  lamp.shadow.normalBias = 0.03;
  scene.add(sky, lamp);

  // --- The table ---

  const canvas = document.createElement('canvas');
  canvas.width = HALF_X * 2 * PIXELS;
  canvas.height = HALF_Z * 2 * PIXELS;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map }));
  top.receiveShadow = true;
  scene.add(top);
  const wood = 0xb9834f;
  const table = new Sculpture().box(wood, [0, -0.29, 0], [HALF_X * 2 + 0.24, 0.56, HALF_Z * 2 + 0.24]).box(0x8d5f36, [0, -0.72, 0], [HALF_X * 2 - 0.5, 0.4, HALF_Z * 2 - 0.5]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) table.box(0x8d5f36, [x * (HALF_X - 0.8), FAR_DOWN / 2 - 0.4, z * (HALF_Z - 0.8)], [0.8, -FAR_DOWN - 0.8, 0.8]);
  const tableMesh = table.mesh();
  tableMesh.castShadow = false;
  scene.add(tableMesh);

  // --- The room ---

  const boards = picture(256, 256, (g) => {
    g.fillStyle = '#54616b';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#5b6973' : '#4f5b65';
      g.fillRect(i * 64 + 2, 0, 60, 256);
    }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  const wallMaterial = new THREE.MeshLambertMaterial({ map: boards });
  const wall = (x0: number, x1: number, y0: number, y1: number) => {
    const shape = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
    const uv = shape.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / 5, (uv.getY(i) * (y1 - y0)) / 5);
    const mesh = new THREE.Mesh(shape, wallMaterial);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, DOOR.z);
    scene.add(mesh);
  };
  const [left, right] = [DOOR.x - DOOR.wide / 2, DOOR.x + DOOR.wide / 2];
  wall(-60, left, FAR_DOWN, 26);
  wall(right, 60, FAR_DOWN, 26);
  wall(left, right, DOOR.y + DOOR.tall, 26);
  wall(left, right, FAR_DOWN, DOOR.y);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(130, 90).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4a4550 }));
  floor.position.set(0, FAR_DOWN, 20);
  scene.add(floor);

  // The landing, the stairs going down to the left along the wall, and a rail.
  const stairs = new Sculpture().box(0x9b7350, [DOOR.x, DOOR.y - 0.2, DOOR.z + 0.95], [DOOR.wide + 1, 0.4, 1.9]);
  stairs.box(0xe8dcc3, [left - 0.14, DOOR.y + DOOR.tall / 2, DOOR.z + 0.06], [0.28, DOOR.tall + 0.28, 0.2]).box(0xe8dcc3, [right + 0.14, DOOR.y + DOOR.tall / 2, DOOR.z + 0.06], [0.28, DOOR.tall + 0.28, 0.2]);
  stairs.box(0xe8dcc3, [DOOR.x, DOOR.y + DOOR.tall + 0.14, DOOR.z + 0.06], [DOOR.wide + 0.56, 0.28, 0.2]);
  for (let i = 0; i < 9; i++) stairs.box(i % 2 ? 0x8d6746 : 0x9b7350, [left - 0.95 - i * 0.62, DOOR.y - 0.75 - i * 0.62, DOOR.z + 0.95], [0.9, 0.34, 1.8]);
  for (const x of [right + 0.4]) stairs.box(0xe8dcc3, [x, DOOR.y + 0.6, DOOR.z + 1.75], [0.14, 1.3, 0.14]).box(0xe8dcc3, [x, DOOR.y + 1.2, DOOR.z + 0.95], [0.14, 0.12, 1.7]);
  // Shelves of jars and paint pots, a calendar, and a string of fairy lights.
  for (const y of [1.6, 3.2]) {
    stairs.box(0x8d6746, [-6.6, y, DOOR.z + 0.4], [6.4, 0.16, 0.8]);
    for (let i = 0; i < 7; i++) stairs.tube([0xe5676b, 0x6fb7d6, 0xf2b84b, 0xc9d3d8, 0x8bd3a0][(i + y * 5 | 0) % 5]!, [-9.2 + i * 0.86, y + 0.42, DOOR.z + 0.42], [0.27, 0.62 + (i % 3) * 0.12, 0.27], { sides: 12 });
  }
  stairs.box(0xfff8ea, [-0.4, 2.2, DOOR.z + 0.05], [1.7, 2.1, 0.06]).box(0xe5484d, [-0.4, 3.0, DOOR.z + 0.08], [1.7, 0.5, 0.06]);
  for (let i = 0; i < 12; i++) stairs.box(0xbfc7cc, [-1 + (i % 4) * 0.4, 2.5 - Math.floor(i / 4) * 0.4, DOOR.z + 0.09], [0.24, 0.2, 0.02]);
  const room = stairs.mesh();
  room.castShadow = false;
  scene.add(room);

  // --- The door, and what's behind it ---

  const glow = new THREE.MeshBasicMaterial({ color: 0xffdf9e });
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.wide + 3, DOOR.tall + 3), glow);
  hall.position.set(DOOR.x, DOOR.y + DOOR.tall / 2, DOOR.z - 2.4);
  const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.wide + 3, 2.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd9a866 }));
  hallFloor.position.set(DOOR.x, DOOR.y, DOOR.z - 1.2);
  scene.add(hall, hallFloor);
  const hinge = new THREE.Group();
  hinge.position.set(left, DOOR.y, DOOR.z);
  const door = new Sculpture().box(0xd8c4a0, [DOOR.wide / 2, DOOR.tall / 2, 0], [DOOR.wide, DOOR.tall, 0.14]);
  for (const x of [0.3, 0.7]) for (const [y, h] of [[0.27, 0.36], [0.72, 0.4]] as const) door.box(0xc4ad84, [DOOR.wide * x, DOOR.tall * y, 0.06], [DOOR.wide * 0.3, DOOR.tall * h, 0.06]);
  hinge.add(door.ball(0xf2b632, [DOOR.wide - 0.3, DOOR.tall * 0.46, 0.16], [0.13, 0.13, 0.13]).mesh());
  scene.add(hinge);
  const dad = createDad();
  scene.add(dad.group);

  // The light from the open door, across the table.
  const beamMap = picture(64, 128, (g) => {
    // Soft at the sides, and fading out toward the front of the table.
    for (let y = 0; y < 128; y++) {
      const half = 12 + (y / 128) * 19;
      const across = g.createLinearGradient(32 - half, 0, 32 + half, 0);
      const bright = `rgba(255, 255, 255, ${(1 - y / 128) ** 1.3})`;
      across.addColorStop(0, '#fff0');
      across.addColorStop(0.35, bright);
      across.addColorStop(0.65, bright);
      across.addColorStop(1, '#fff0');
      g.fillStyle = across;
      g.fillRect(32 - half, y, half * 2, 1);
    }
  });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(17, HALF_Z * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: beamMap, color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.set(2.2, 0.04, 0);
  beam.renderOrder = 2;
  scene.add(beam);
  const huh = createLabel('“Huh.”', '#ffe9b0');
  const shoo = createLabel('“Shoo, kitty!”', '#ffe9b0');
  huh.position.set(DOOR.x - DOOR.wide * 0.95, DOOR.y + DOOR.tall * 0.72, DOOR.z + 1.2);
  shoo.position.copy(huh.position);
  huh.visible = shoo.visible = false;
  scene.add(huh, shoo);

  // --- The toy box ---

  const box = new Sculpture();
  const [paint, edge] = [0x3f8fd2, 0xf7c948];
  const { wide, tall, deep } = BOX;
  box.box(0x9b7350, [0, -0.12, 0], [wide + 1, 0.24, deep + 0.5]).box(paint, [0, tall / 2, deep / 2], [wide, tall, 0.14]).box(paint, [0, tall / 2, -deep / 2], [wide, tall, 0.14]);
  for (const x of [-1, 1]) box.box(paint, [(x * wide) / 2, tall / 2, 0], [0.14, tall, deep]).box(edge, [(x * wide) / 2, tall / 2, deep / 2 + 0.05], [0.2, tall, 0.1]);
  box.box(0x24557f, [0, 0.05, 0], [wide, 0.1, deep]).box(edge, [0, 0.08, deep / 2 + 0.05], [wide, 0.14, 0.08]);
  const colors = [0xe5484d, 0xf7c948, 0x58b368, 0xff8cc6];
  for (let i = 0; i < 4; i++) box.ball(colors[i]!, [-1.05 + i * 0.7, 0.55, deep / 2 + 0.07], [0.2, 0.2, 0.05]);
  const boxMesh = box.mesh();
  boxMesh.position.set(BOX_AT.x, BOX_AT.y, BOX_AT.z);
  const lid = new THREE.Group();
  lid.position.set(0, tall, -deep / 2);
  lid.add(new Sculpture().box(paint, [0, 0.09, deep / 2], [wide + 0.16, 0.18, deep + 0.16]).box(edge, [0, 0.1, deep + 0.07], [0.5, 0.2, 0.1]).mesh());
  boxMesh.add(lid);
  scene.add(boxMesh);

  let open = 0;
  let step = 0;
  let lidOpen = 0;
  let dim = 1;
  let shooed = false;

  return {
    lamp,
    /** What Dad says. */
    words: [huh, shoo],
    paint(round: number) {
      paintTown(canvas.getContext('2d')!, round);
      map.needsUpdate = true;
    },
    /** Where the `n`th person in the toy box is. They stand in it with their heads out. */
    seat: (n: number, of: number) => ({ x: BOX_AT.x + (n - (of - 1) / 2) * Math.min(1.25, 2.7 / Math.max(1, of)), y: BOX_AT.y + 0.12, z: BOX_AT.z }),
    /** `since` is how long he's been at this stage, and `shooing` is when the cat's in trouble. */
    show(stage: DadStage | null, since: number, shooing: boolean, boxed: number, dt: number, time: number) {
      const looking = stage === 'look';
      // Footsteps make the door rattle, and it creaks open a crack just before he looks in.
      const want = looking ? 1 : stage === 'pause' ? 0.1 : stage === 'steps' && since > 1.6 ? 0.07 : 0;
      open += (want - open) * (1 - Math.exp(-(looking ? 16 : 7) * dt));
      hinge.rotation.y = open * 1.9 + (stage === 'steps' ? Math.sin(time * 40) * 0.008 : 0);
      step += ((looking ? 1 : 0) - step) * (1 - Math.exp(-(looking ? 9 : 6) * dt));
      dad.group.visible = stage !== null || open > 0.03;
      const sway = looking ? Math.sin(time * 1.7) : 0;
      dad.group.position.set(DOOR.x + 0.1 + sway * 0.1, DOOR.y, DOOR.z - 1.5 + step * 1.25);
      dad.group.rotation.y = sway * 0.12 - 0.12 * step;
      dad.feet.forEach((foot, i) => { foot.rotation.x = looking && i === 0 ? -Math.max(0, Math.sin(time * 6)) * 0.14 : 0; });
      dad.steam.forEach((puff, i) => {
        const t = (time * 0.5 + i / 3) % 1;
        puff.position.set(0.83 + Math.sin(time * 2 + i * 2) * 0.08, 2.4 + t * 0.8, 0.9);
        puff.scale.setScalar(0.6 + t);
        puff.material.opacity = 0.5 * (1 - t);
      });
      const says = looking && since > (shooed ? 0.1 : 0.7) && since < 2.4;
      if (!looking) shooed = false;
      else if (shooing) shooed = true;
      huh.visible = says && !shooed;
      shoo.visible = says && shooed;
      beam.material.opacity = open * open * 0.42;
      beam.visible = open > 0.12;
      dim += ((looking ? 0.62 : 1) - dim) * (1 - Math.exp(-8 * dt));
      sky.intensity = 2 * dim;
      lamp.intensity = 2.2 * dim;
      lidOpen += ((boxed > 0 ? 1 : 0) - lidOpen) * (1 - Math.exp(-14 * dt));
      lid.rotation.x = -clamp(lidOpen, 0, 1) * 1.75;
    },
  };
}
