import * as THREE from 'three';
import { seeded } from './arena.ts';
import type { Arena } from './arena.ts';
import { canCrack, LOOKS, layCracks, layRubble, unpackHits } from './cracks.ts';
import type { Laid } from './cracks.ts';
import { litMaterial } from './lighting.ts';
import { NEON } from './neonlook.ts';
import type { Level } from './quality.ts';
import type { Vec } from './scorch.ts';
import type { State } from './shared.ts';
import { builtOf } from './smash.ts';
import { BUILDING, HOUSE } from './world.ts';
import type { World } from './world.ts';

/**
 * Draws the buildings rockets have damaged (see cracks.ts for how many it takes, and where everything goes): cracks, soot, broken
 * windows, rubble and smoke. Missing trim is taken off by world.ts.
 *
 * Nothing of the map is built again. The cracks are painted on top of the walls, all of them in one mesh with one material, and the
 * rubble and the smoke are one draw each. All of it has room for every building on the map, made when the map is.
 */

// Change these to tune it.
/** How many pieces of rubble lie round each badly damaged building, at each quality level. */
export const RUBBLE_AT: Record<Level, number> = { low: 6, medium: 16, high: 28 };
/** At most this many smoke at once: the nearest to you. None do at Low. */
export const SMOKE_AT: Record<Level, number> = { low: 0, medium: 4, high: 8 };
/** Only Low has no broken windows. */
const GLASS_AT: Record<Level, boolean> = { low: false, medium: true, high: true };
/** How many pixels across one picture is. */
export const CRACK_PIXELS: Record<Level, number> = { low: 256, medium: 512, high: 512 };
/** It's drawn this much nearer to you for each unit it's off, so nothing flickers far away. Scorch marks are the same, and go on top. */
const NEARER = 0.002;
/** A trail of smoke: how many puffs are in it, how long each lasts in seconds, how far it rises and drifts, its size at first and by the end, how much of it shows, and how close to one you have to be. */
const SMOKE = { puffs: 16, lasts: 7, rises: 9, drifts: [2.6, 1.2], size: [0.95, 2.7], shows: 0.7, near: 130, color: 0x3b3835, comes: 1.5 } as const;
/** One that's smoking already counts as this much nearer, so they don't keep changing places. */
const SMOKE_HOLD = 0.75;

// --- The pictures ---

type Pen = CanvasRenderingContext2D;
type Spot = readonly [number, number];
const TAU = Math.PI * 2;

/** Draws one picture: `bad` for a badly damaged one. It goes from -1 to 1 each way, with y down. */
type Draw = (g: Pen, r: () => number, bad: boolean) => void;

function path(g: Pen, spots: readonly Spot[], close = true) {
  g.beginPath();
  spots.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}
/** A rough round shape. */
const blob = (r: () => number, x: number, y: number, size: number, corners = 12): Spot[] => Array.from({ length: corners }, (_, i) => {
  const far = size * (0.65 + r() * 0.5);
  return [x + Math.cos((i / corners) * TAU) * far, y + Math.sin((i / corners) * TAU) * far];
});
/** A crack that wanders off from (x, y), thinner and thinner, with others coming off it. `flat` is how much it keeps to going sideways, along the boards. */
function crack(g: Pen, r: () => number, x: number, y: number, way: number, long: number, wide: number, flat = 0) {
  const steps = Math.max(3, Math.round(long / 0.07));
  for (let i = 0; i < steps; i++) {
    const turn = way + (r() - 0.5) * 1.5;
    const [nx, ny] = [x + Math.cos(turn) * (long / steps), y + Math.sin(turn) * (long / steps) * (1 - flat)];
    if (Math.hypot(nx, ny) > 0.95) return;
    const thin = wide * (1 - i / steps) + 0.004;
    // Light along one side of it, so it looks cut in.
    for (const [color, over, more] of [['rgba(255,248,235,0.35)', 0.008, 0.9], ['rgba(20,16,13,0.92)', 0, 1]] as const) {
      g.strokeStyle = color;
      g.lineWidth = thin * more;
      path(g, [[x + over, y + over], [nx + over, ny + over]], false);
      g.stroke();
    }
    [x, y] = [nx, ny];
    if (i > 0 && r() < 0.2 && long > 0.25) crack(g, r, x, y, way + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), long * (1 - i / steps) * 0.65, thin * 0.7, flat);
  }
}
/** Soot: soft dark patches, all of them gone before the picture's edge. */
function soot(g: Pen, r: () => number, count: number, dark: number) {
  for (let i = 0; i < count; i++) {
    const [way, out] = [r() * TAU, i === 0 ? 0 : r() * 0.5];
    const [x, y, size] = [Math.cos(way) * out, Math.sin(way) * out, i === 0 ? 0.85 : 0.2 + r() * 0.25];
    const fade = g.createRadialGradient(x, y, 0, x, y, size);
    fade.addColorStop(0, `rgba(24,19,15,${dark})`);
    fade.addColorStop(0.45, `rgba(26,21,17,${dark * 0.6})`);
    fade.addColorStop(1, 'rgba(28,23,19,0)');
    g.fillStyle = fade;
    g.fillRect(-1, -1, 2, 2);
  }
}
/** Something broken away, with `fill` painted in it: what the wall's made of further in, so it's never a hole. Shaded along the top, as if it's a little way in. */
function chip(g: Pen, edge: readonly Spot[], fill: () => void, lip: string) {
  g.save();
  path(g, edge);
  g.clip();
  fill();
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 0.05;
  g.translate(0.008, 0.014);
  path(g, edge);
  g.stroke();
  g.restore();
  g.strokeStyle = lip;
  g.lineWidth = 0.011;
  path(g, edge);
  g.stroke();
}

const stone: Draw = (g, r, bad) => {
  if (bad) soot(g, r, 7, 0.4);
  const bricks = () => {
    g.fillStyle = '#4a3a33';
    g.fillRect(-1, -1, 2, 2);
    for (let row = 0; row < 40; row++) for (let i = -1; i < 14; i++) {
      const light = 0.75 + r() * 0.5;
      g.fillStyle = `rgb(${Math.round(128 * light)},${Math.round(76 * light)},${Math.round(58 * light)})`;
      g.fillRect(-1 + (i + (row % 2) / 2) * 0.15, -1 + row * 0.052, 0.138, 0.042);
    }
  };
  const chips = bad ? 6 : 3;
  for (let i = 0; i < chips; i++) {
    const [way, out] = [r() * TAU, i === 0 ? 0 : 0.3 + r() * 0.3];
    chip(g, blob(r, Math.cos(way) * out, Math.sin(way) * out, (i === 0 ? (bad ? 0.27 : 0.17) : 0.05 + r() * (bad ? 0.1 : 0.05))), bricks, 'rgba(226,216,198,0.8)');
  }
  const cracks = bad ? 11 : 7;
  for (let i = 0; i < cracks; i++) {
    const way = ((i + r() * 0.7) / cracks) * TAU;
    crack(g, r, Math.cos(way) * 0.13, Math.sin(way) * 0.13, way, (bad ? 0.55 : 0.45) + r() * 0.4, bad ? 0.026 : 0.019);
  }
  if (bad) soot(g, r, 2, 0.14);
};

const wood: Draw = (g, r, bad) => {
  if (bad) soot(g, r, 7, 0.4);
  // Boards snapped off in the middle, with more boards behind them, the other way.
  const high = 0.105;
  const rows = bad ? 4 : 2;
  for (let i = 0; i < rows; i++) {
    const row = i - (rows - 1) / 2;
    const y = row * high - high / 2;
    const long = (bad ? 0.34 : 0.25) * (1 - Math.abs(row) / (rows * 0.9)) * (0.7 + r() * 0.6);
    const middle = (r() - 0.5) * 0.16;
    // Long splinters at both ends.
    const end = (s: number): Spot[] => Array.from({ length: 5 }, (_, k) => [middle + s * (long + (k % 2 ? 0.07 : 0) * r()), y + (s > 0 ? k / 4 : 1 - k / 4) * high * 0.94]);
    chip(g, [...end(1), ...end(-1)], () => {
      g.fillStyle = '#3d2c1e';
      g.fillRect(-1, -1, 2, 2);
      for (let k = 0; k < 22; k++) {
        const light = 0.8 + r() * 0.45;
        g.fillStyle = `rgb(${Math.round(104 * light)},${Math.round(77 * light)},${Math.round(53 * light)})`;
        g.fillRect(-1 + k * 0.092, -1, 0.084, 2);
      }
    }, 'rgba(214,184,140,0.55)');
  }
  const cracks = bad ? 13 : 7;
  for (let i = 0; i < cracks; i++) {
    const s = i % 2 ? 1 : -1;
    crack(g, r, s * 0.12, (r() - 0.5) * (bad ? 0.9 : 0.6), s > 0 ? 0 : Math.PI, 0.4 + r() * 0.45, bad ? 0.019 : 0.015, 0.65);
  }
  for (let i = 0; i < (bad ? 5 : 3); i++) crack(g, r, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2, (r() < 0.5 ? 1 : -1) * (Math.PI / 2 + (r() - 0.5) * 0.6), 0.45 + r() * 0.35, bad ? 0.02 : 0.015);
  if (bad) soot(g, r, 2, 0.14);
};

const tiles: Draw = (g, r, bad) => {
  if (bad) soot(g, r, 7, 0.38);
  const [wide, high] = [0.15, 0.11];
  for (let row = -8; row < 8; row++) for (let i = -7; i < 7; i++) {
    const [x, y] = [(i + (row % 2 ? 0.5 : 0)) * wide, row * high];
    const out = Math.hypot(x + wide / 2, y + high / 2);
    if (r() > (bad ? 1.15 : 0.95) - out * (bad ? 1.6 : 2)) continue;
    // A tile gone, and the wood it was nailed to, or now and then one that's slipped.
    g.fillStyle = r() < 0.5 ? '#4f3b2a' : '#5b4532';
    g.fillRect(x, y, wide, high);
    g.fillStyle = '#7a6046';
    g.fillRect(x, y + high * 0.62, wide, high * 0.16);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(x, y, wide, high * 0.2);
    if (r() < 0.25) {
      g.save();
      g.translate(x + wide / 2, y + high * 0.8);
      g.rotate((r() - 0.5) * 1.1);
      g.fillStyle = '#5d5f63';
      g.fillRect(-wide * 0.45, -high * 0.4, wide * 0.9, high * 0.8);
      g.restore();
    }
  }
  const cracks = bad ? 9 : 6;
  for (let i = 0; i < cracks; i++) {
    const way = ((i + r() * 0.7) / cracks) * TAU;
    crack(g, r, Math.cos(way) * 0.15, Math.sin(way) * 0.15, way, 0.4 + r() * 0.35, bad ? 0.028 : 0.018);
  }
  if (bad) soot(g, r, 2, 0.14);
};

/** A broken window fills its whole picture: what's left of the glass, and boards nailed up right behind it, so nobody takes it for a way in. */
const pane: Draw = (g, r) => {
  g.fillStyle = '#1d1712';
  g.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 5; i++) {
    const light = 0.75 + r() * 0.4;
    const y = -1 + i * 0.4;
    g.fillStyle = `rgb(${Math.round(104 * light)},${Math.round(80 * light)},${Math.round(56 * light)})`;
    g.fillRect(-1, y + 0.02, 2, 0.36);
    g.strokeStyle = 'rgba(40,27,16,0.5)';
    g.lineWidth = 0.014;
    for (let k = 0; k < 3; k++) {
      const at = y + 0.08 + r() * 0.24;
      path(g, [[-1, at], [-0.3, at + (r() - 0.5) * 0.04], [0.4, at + (r() - 0.5) * 0.04], [1, at]], false);
      g.stroke();
    }
    g.fillStyle = '#232325';
    for (const x of [-0.84, 0.8]) for (const over of [0.1, 0.27]) g.fillRect(x, y + over, 0.04, 0.03);
  }
  // Jagged glass all round where something went through it: some pieces long, some nearly gone, and all cracked.
  const [cx, cy] = [(r() - 0.5) * 0.7, (r() - 0.5) * 0.7];
  const count = 11;
  const ways = Array.from({ length: count }, (_, i) => ((i + 0.75 * (r() - 0.5)) / count) * TAU);
  const rim = ways.map((way): Spot => [cx + Math.cos(way) * 2.6, cy + Math.sin(way) * 2.6]);
  for (let i = 0; i < count; i++) {
    const [a, b] = [rim[i]!, rim[(i + 1) % count]!];
    // From what went through it, out to the frame.
    const inner = (spot: Spot, much: number): Spot => [cx + (spot[0] - cx) * much, cy + (spot[1] - cy) * much];
    const [p, q] = [0.09 + r() * 0.13, 0.09 + r() * 0.13];
    const tip = inner([a[0] + (b[0] - a[0]) * (0.25 + r() * 0.5), a[1] + (b[1] - a[1]) * (0.25 + r() * 0.5)], r() < 0.35 ? 0.24 + r() * 0.1 : 0.04 + r() * 0.1);
    const light = 0.7 + r() * 0.55;
    g.fillStyle = `rgba(${Math.round(62 * light)},${Math.round(86 * light)},${Math.round(98 * light)},0.95)`;
    path(g, [a, inner(a, p), tip, inner(b, q), b]);
    g.fill();
    g.strokeStyle = 'rgba(205,222,228,0.6)';
    g.lineWidth = 0.014;
    path(g, [a, inner(a, p), tip, inner(b, q)], false);
    g.stroke();
  }
  soot(g, r, 3, 0.3);
  // Its frame, in case the one that's there is gone.
  g.strokeStyle = '#2b2723';
  g.lineWidth = 0.11;
  g.strokeRect(-1, -1, 2, 2);
};

/** Every picture on one sheet, `pixels` across each: see `LOOKS` in cracks.ts for which is where. */
function crackPicture(pixels: number): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = pixels * LOOKS;
  const g = sheet.getContext('2d')!;
  [stone, wood, tiles, pane].forEach((draw, row) => {
    for (let column = 0; column < LOOKS; column++) {
      g.save();
      g.beginPath();
      g.rect(column * pixels, row * pixels, pixels, pixels);
      g.clip();
      g.translate((column + 0.5) * pixels, (row + 0.5) * pixels);
      g.scale(pixels / 2, pixels / 2);
      draw(g, seeded(row * 10 + column + 3), column > 1);
      g.restore();
    }
  });
  return sheet;
}
/** One soft puff. */
function puffPicture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const random = seeded(8);
  for (let i = 0; i < 9; i++) {
    const [way, out] = [random() * TAU, i === 0 ? 0 : 11];
    const [x, y, size] = [32 + Math.cos(way) * out, 32 + Math.sin(way) * out, i === 0 ? 27 : 17];
    const fade = g.createRadialGradient(x, y, 0, x, y, size);
    fade.addColorStop(0, 'rgba(255,255,255,0.45)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

// --- Drawing them ---

/** The colors of the rubble from something, or null for its own walls' color. */
const RUBBLE: Record<string, readonly (number | null)[]> = {
  building: [null, null, 0x8a5240, 0x9d978b, 0x77736b], house: [null, null, 0x7a5c42, 0xa9a396, 0x5a5f66], cabin: [0x6e4a2e, 0x8a6a4e, 0xb98a58, 0x98938a], hut: [0xc79a55, 0xd2a676, 0xe0c27a, 0x8a6a48],
};

const NEON_RUBBLE: readonly (number | null)[] = [null, null, 0x8a5240, 0x6a5c92, 0x4b3f70];

export interface Crackwork {
  /** Brings the damaged buildings up to date with a state. Only the ones that have changed since last time are laid again. */
  show(state: Pick<State, 'cracked'>, arena: Arena, world: Ground): void;
  setLevel(level: Level): void;
  /** Moves the smoke along, turned toward `eye`. `dark` is from 0 by day to 1 at night. */
  update(dt: number, eye: { position: THREE.Vector3; quaternion: THREE.Quaternion }, dark?: number): void;
  /** What's drawn now, for the tests and for measuring. */
  counts(): { buildings: number; triangles: number; rubble: number; smoking: number; draws: number };
  cracks: THREE.Mesh | null;
  rubble: THREE.InstancedMesh | null;
  smoke: THREE.InstancedMesh;
}

/** Drawn with nothing to see for this many frames after they're made or the quality changes, so the graphics card has everything ready before the first rocket. */
const WARM_FRAMES = 3;
const PUFFS_MOST = Math.max(...Object.values(SMOKE_AT)) * 2 * SMOKE.puffs;

/** One building on the map that's damaged: what's drawn on it, and where its corners start in the mesh. */
interface Shown { spots: string; laid: Laid; from: number }
/** One trail of smoke, and how much of it there is: it comes and goes slowly. */
interface Plume { index: number; at: Vec; time: number; strength: number }
type Ground = Pick<World, 'lies' | 'painted' | 'strip'>;
/** Room for this many corners for each building there is. It's more than enough for all of them, and if it ever isn't, there's more made. */
const ROOM = 60;
const ROOM_LEAST = 4000;
/** How many numbers each corner has, in each list of them. */
const LISTS = [['position', 3], ['normal', 3], ['uv', 2], ['nearer', 1]] as const;

/** A lump of masonry: a block knocked about, 1 across each way. */
function lump(): THREE.BufferGeometry {
  const shape = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  const position = shape.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const n = (k: number) => 0.72 + 0.28 * Math.abs(Math.sin(x * 5.1 + y * 8.3 + z * 13.7 + k));
    position.setXYZ(i, x * n(1), y * n(2), z * n(3));
  }
  shape.computeVertexNormals();
  return shape;
}

export function createCrackwork(scene: THREE.Object3D, first: Level): Crackwork {
  let level = first;
  const material = litMaterial({ transparent: true, depthWrite: false, roughness: 0.95 });
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = `attribute float nearer;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      {
        // In the same place on the screen, but a bit nearer as far as what hides what goes.
        float away = length( mvPosition.xyz );
        vec4 near = projectionMatrix * vec4( mvPosition.xyz * max( 0.5, 1.0 - ( nearer + ${NEARER} * away ) / away ), 1.0 );
        gl_Position.z = near.z / near.w * gl_Position.w;
      }`)}`;
  };
  material.customProgramCacheKey = () => 'cracks';
  let pixels = 0;
  /** Paints the pictures as finely as this level has them. Stepping down keeps the finer ones. */
  function paint() {
    if (CRACK_PIXELS[level] <= pixels) return;
    pixels = CRACK_PIXELS[level];
    material.map?.dispose();
    material.map = new THREE.CanvasTexture(crackPicture(pixels));
    material.map.colorSpace = THREE.SRGBColorSpace;
    material.map.anisotropy = 4;
  }
  paint();
  const stones = litMaterial({ roughness: 0.95, flatShading: true });

  const fades = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS_MOST), 1).setUsage(THREE.DynamicDrawUsage);
  const sheet = new THREE.PlaneGeometry(1, 1);
  sheet.setAttribute('fade', fades);
  const haze = new THREE.MeshBasicMaterial({ map: puffPicture(), color: SMOKE.color, transparent: true, depthWrite: false });
  haze.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float fade;\nvarying float vFade;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;')}`;
    shader.fragmentShader = `varying float vFade;\n${shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;')}`;
  };
  haze.customProgramCacheKey = () => 'building-smoke';
  const smoke = new THREE.InstancedMesh(sheet, haze, PUFFS_MOST);
  smoke.name = 'building-smoke';
  smoke.frustumCulled = false;
  smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // After the scorch marks and the cracks, which are on the walls behind it.
  smoke.renderOrder = 1;
  scene.add(smoke);

  let on: { arena: Arena; world: Ground; cracks: THREE.Mesh; rubble: THREE.InstancedMesh } | null = null;
  let shown = new Map<number, Shown>();
  let plumes: Plume[] = [];
  let [seen, painted] = ['', ''];
  let warm = WARM_FRAMES;
  /** How many of the mesh's corners have been used, how many of them are in its triangles, and how many pieces of rubble there are. */
  let [used, drawn, pieces] = [0, 0, 0];
  const place = new THREE.Object3D();
  const color = new THREE.Color();
  const [turn, up] = [new THREE.Quaternion(), new THREE.Vector3()];
  const Y = new THREE.Vector3(0, 1, 0);

  /** Makes room in the mesh for this many corners. */
  function makeRoom(geometry: THREE.BufferGeometry, corners: number) {
    for (const [name, size] of LISTS) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(corners * size), size).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(corners * 3), 1).setUsage(THREE.DynamicDrawUsage));
  }
  /** Makes everything for a new map. */
  function open(arena: Arena, world: Ground) {
    if (on) {
      scene.remove(on.cracks, on.rubble);
      on.cracks.geometry.dispose();
      on.rubble.geometry.dispose();
      on.rubble.dispose();
    }
    const most = builtOf(arena).boxes.filter(canCrack).length;
    const cracks = new THREE.Mesh(new THREE.BufferGeometry(), material);
    makeRoom(cracks.geometry, Math.max(ROOM_LEAST, most * ROOM));
    cracks.name = 'cracks';
    cracks.receiveShadow = true;
    // They're all over the map, and it's only one draw.
    cracks.frustumCulled = false;
    // Under the scorch marks.
    cracks.renderOrder = -0.5;
    const rubble = new THREE.InstancedMesh(lump(), stones, Math.max(1, most * RUBBLE_AT.high));
    rubble.name = 'building-rubble';
    rubble.frustumCulled = false;
    rubble.receiveShadow = true;
    rubble.setColorAt(0, color.set(0xffffff));
    scene.add(cracks, rubble);
    on = { arena, world, cracks, rubble };
    shown = new Map();
    plumes = [];
    seen = '';
    painted = world.painted;
    warm = WARM_FRAMES;
    used = drawn = pieces = 0;
  }
  /** Puts a building's corners in the mesh, after all the others. */
  function write({ laid }: Shown): number {
    const { geometry } = on!.cracks;
    const from = used;
    const lists = { position: laid.at, normal: laid.out, uv: laid.on, nearer: laid.nearer };
    for (const [name, size] of LISTS) {
      const list = geometry.getAttribute(name) as THREE.BufferAttribute;
      list.array.set(lists[name], from * size);
      list.addUpdateRange(from * size, lists[name].length);
      list.needsUpdate = true;
    }
    used += laid.nearer.length;
    return from;
  }
  /** Lists the triangles there are. */
  function list() {
    const index = on!.cracks.geometry.index!;
    drawn = 0;
    for (const { laid, from } of shown.values()) for (const corner of laid.triangles) index.array[drawn++] = from + corner;
    index.clearUpdateRanges();
    index.addUpdateRange(0, drawn);
    index.needsUpdate = true;
    on!.cracks.geometry.setDrawRange(0, drawn);
  }
  /** Lays everything there is to see on one building. Its rubble comes once, with its last look. */
  function lay(index: number, spots: string) {
    const { arena, world, cracks, rubble } = on!;
    const lies = (x: number, z: number) => world.lies(x, z);
    const was = shown.get(index);
    const now: Shown = { spots, laid: layCracks(arena, index, spots, GLASS_AT[level], lies), from: 0 };
    shown.set(index, now);
    const room = cracks.geometry.getAttribute('position').count;
    if (used + now.laid.nearer.length > room) {
      // What the old looks took is free again, and nearly always that's enough.
      const all = [...shown.values()];
      const need = all.reduce((sum, { laid }) => sum + laid.nearer.length, 0);
      if (need > room) {
        cracks.geometry.dispose();
        makeRoom(cracks.geometry, need * 2);
      }
      used = 0;
      for (const one of all) one.from = write(one);
    } else now.from = write(now);

    if (now.laid.wear !== 'bad' || was?.laid.wear === 'bad') return;
    const box = builtOf(arena).boxes[index]!;
    const isNeon = arena.kind === 'neon';
    const colors = isNeon ? NEON_RUBBLE : RUBBLE[box.look]!;
    const own = isNeon ? NEON.stone : (box.look === 'house' ? HOUSE : BUILDING)[box.tint % (box.look === 'house' ? HOUSE : BUILDING).length]!;
    const first = pieces;
    for (const chunk of layRubble(arena, index, spots, RUBBLE_AT[level], lies)) {
      place.position.set(...chunk.at);
      place.quaternion.setFromUnitVectors(Y, up.set(...chunk.up)).multiply(turn.setFromAxisAngle(Y, chunk.yaw));
      place.scale.set(...chunk.size);
      place.updateMatrix();
      rubble.setMatrixAt(pieces, place.matrix);
      rubble.setColorAt(pieces, color.set(colors[pieces % colors.length] ?? own).multiplyScalar(0.6 + chunk.tone * 0.35));
      pieces++;
    }
    for (const numbers of [rubble.instanceMatrix, rubble.instanceColor!]) {
      numbers.addUpdateRange(first * numbers.itemSize, (pieces - first) * numbers.itemSize);
      numbers.needsUpdate = true;
    }
  }
  /** Lays all of it again, for another quality level. */
  function again() {
    const all = [...shown];
    shown = new Map();
    used = pieces = 0;
    for (const [index, { spots }] of all) lay(index, spots);
    list();
  }

  /** Picks which buildings smoke, the nearest first, and moves every puff along. */
  function blow(dt: number, eye: { position: THREE.Vector3; quaternion: THREE.Quaternion }) {
    const away = ([x, y, z]: Vec) => Math.hypot(x - eye.position.x, y - eye.position.y, z - eye.position.z);
    const smoking = new Set(plumes.map((p) => p.index));
    const wanted = new Set([...shown].flatMap(([index, { laid: { smoke: at } }]) => (at ? [{ index, off: away(at) * (smoking.has(index) ? SMOKE_HOLD : 1) }] : []))
      .filter(({ off }) => off < SMOKE.near).sort((p, q) => p.off - q.off).slice(0, SMOKE_AT[level]).map(({ index }) => index));
    for (const index of wanted) {
      // While the ones that have to make way are still fading there may be no room, and then it waits.
      if (!smoking.has(index) && plumes.length * SMOKE.puffs < PUFFS_MOST) plumes.push({ index, at: shown.get(index)!.laid.smoke!, time: index * 1.7, strength: 0 });
    }
    plumes = plumes.filter((p) => {
      p.time += dt;
      p.strength = Math.min(1, p.strength + (wanted.has(p.index) ? dt : -dt) / SMOKE.comes);
      return p.strength > 0 && shown.has(p.index) && SMOKE_AT[level] > 0;
    });
    let n = 0;
    for (const { at: [x, y, z], time, strength, index } of plumes) for (let i = 0; i < SMOKE.puffs; i++) {
      const t = (time / SMOKE.lasts + i / SMOKE.puffs) % 1;
      const wobble = Math.sin(time * 0.9 + i * 2.1 + index) * 0.35 * t;
      place.position.set(x + SMOKE.drifts[0] * t * t + wobble, y + SMOKE.rises * t ** 0.85, z + SMOKE.drifts[1] * t * t - wobble);
      place.quaternion.copy(eye.quaternion).multiply(turn.setFromAxisAngle(up.set(0, 0, 1), i * 2.4 + t));
      place.scale.setScalar(SMOKE.size[0] + (SMOKE.size[1] - SMOKE.size[0]) * t);
      place.updateMatrix();
      smoke.setMatrixAt(n, place.matrix);
      fades.setX(n, Math.min(1, t * 8) * (1 - t) ** 1.3 * SMOKE.shows * strength);
      n++;
    }
    return n;
  }

  return {
    get cracks() { return on?.cracks ?? null; },
    get rubble() { return on?.rubble ?? null; },
    smoke,
    show({ cracked }, arena, world) {
      if (on?.arena !== arena) open(arena, world);
      if (world.painted !== painted) {
        painted = world.painted;
        again();
      }
      if (cracked === seen) return;
      seen = cracked;
      for (const [index, spots] of unpackHits(cracked)) {
        if (shown.get(index)?.spots === spots) continue;
        world.strip(index, spots);
        lay(index, spots);
      }
      list();
    },
    setLevel(next) {
      warm = WARM_FRAMES;
      if (next === level) return;
      level = next;
      paint();
      if (on) again();
    },
    update(dt, eye, dark = 0) {
      const puffs = blow(dt, eye);
      haze.color.set(SMOKE.color).multiplyScalar(1 - 0.75 * dark);
      const warming = warm > 0;
      if (warming) {
        warm--;
        // One of each with no size, which leaves nothing on the screen.
        if (puffs === 0) smoke.setMatrixAt(0, place.matrix.makeScale(0, 0, 0));
      }
      smoke.count = Math.max(puffs, warming ? 1 : 0);
      smoke.visible = smoke.count > 0;
      if (smoke.visible) for (const numbers of [smoke.instanceMatrix, fades]) {
        numbers.clearUpdateRanges();
        numbers.addUpdateRange(0, smoke.count * numbers.itemSize);
        numbers.needsUpdate = true;
      }
      if (!on) return;
      const { cracks, rubble } = on;
      if (drawn === 0) cracks.geometry.setDrawRange(0, warming ? 3 : 0);
      cracks.visible = drawn > 0 || warming;
      // Until there's some, the first one's numbers are all 0, so it has no size either.
      rubble.count = Math.max(pieces, warming ? 1 : 0);
      if (pieces === 0 && warming) rubble.setMatrixAt(0, place.matrix.makeScale(0, 0, 0));
      rubble.visible = rubble.count > 0;
    },
    counts: () => ({
      buildings: shown.size, triangles: drawn / 3, rubble: pieces, smoking: plumes.length,
      draws: [on?.cracks, on?.rubble, smoke].filter((mesh) => mesh?.visible).length,
    }),
  };
}
