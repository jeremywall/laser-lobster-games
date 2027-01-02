import * as THREE from 'three';
import { floorAt, groundAt, seeded } from './arena.ts';
import type { Arena } from './arena.ts';
import { litMaterial } from './lighting.ts';
import type { Level } from './quality.ts';
import { isMarkGone, layScorch, mostCorners, mostTriangles } from './scorch.ts';
import type { Bits, Laid, Land, Scorch } from './scorch.ts';
import type { World } from './world.ts';

/**
 * Draws what rockets do to the map: the burnt marks (see scorch.ts for where they go), and the bits that fly off.
 *
 * All the marks are one mesh with one material, so they're one draw however many there are, and the bits are one more
 * while any are flying. A mark is right on the surface it's on, but what's nearer to you hides it as if it was a little nearer itself
 * (`stands` in scorch.ts). So it goes over window frames and logs that stand out of a wall, never flickers, and never looks as if it floats.
 */

// Change these to tune it.
/** At most this many marks at once, at each quality level. Past it, the oldest fades out. The server remembers as many as High draws (`SCORCH_MOST`). */
export const SCORCHES_AT: Record<Level, number> = { low: 12, medium: 30, high: 60 };
/** How long one takes to fade out, in seconds, and how many can be fading at once on top of those. */
export const SCORCH_FADE = 1.5;
export const SCORCH_FADING = 4;
/** How many squares across a mark is where it has to bend, at each level. */
export const SCORCH_CELLS: Record<Level, number> = { low: 6, medium: 8, high: 8 };
/** How many pixels across one picture of a mark is, at each level. */
export const SCORCH_PIXELS: Record<Level, number> = { low: 64, medium: 128, high: 128 };
/** The marks are a burnt brown. On these they're grayer, or as pale as the sand: what their red, green and blue are multiplied by. */
const TINTS: Partial<Record<Bits, readonly [number, number, number]>> = { stone: [0.85, 0.95, 1.1], metal: [0.85, 0.95, 1.1], sand: [1.7, 1.55, 1.3] };
/** On Neon's dark ground and walls soot wouldn't show, so the marks there are pale ash. */
const ASH = [7, 5.6, 9.5] as const;
/** How many bits fly off for each rocket, and how many there can be at once. */
export const BITS_AT: Record<Level, number> = { low: 10, medium: 20, high: 32 };
export const BITS_MOST = 128;
/** A mark's drawn this much nearer to you for each unit it's off, so far ones don't flicker either. */
const NEARER = 0.002;

// --- The pictures ---

/** How many different ones there are of each kind: dips on the ground, and burns on everything else. */
export const SCORCH_LOOKS = 4;
/** How much of its square a picture fills, so none of the next one ever shows. */
const FILLS = 0.94;
/** How many ways out from the middle a mark's edge is worked out for. */
const TURNS = 720;
/** Which way the sun is on the ground, across the picture and up it (`TO_SUN` in world.ts), and how high. */
const SUN = [0.475, -0.302, 0.82] as const;

/** Soft random lumps about one unit wide. */
function lumps(seed: number): (x: number, y: number) => number {
  const at = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [i, k] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [ease(x - i), ease(y - k)];
    return (at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v;
  };
}
const smooth = (from: number, to: number, n: number) => {
  const t = Math.min(1, Math.max(0, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Every picture of a mark on one sheet, `pixels` across each: a row of dips, then a row of burns. They're red, green, blue and how much covers what's under it.
 * A dip has a dark middle, a side in the shade and a side in the sun, and a low rim of thrown-up dirt, as if it was really dug out. A burn is flat soot.
 */
export function scorchPicture(pixels: number): Uint8Array {
  const data = new Uint8Array(pixels * pixels * SCORCH_LOOKS * 2 * 4);
  for (let row = 0; row < 2; row++) for (let look = 0; look < SCORCH_LOOKS; look++) {
    const dip = row === 0;
    const noise = lumps(row * 10 + look + 1);
    const random = seeded(row * 100 + look + 7);
    /** Streaks thrown out from the middle: which way, how wide and how long. */
    const streaks = Array.from({ length: dip ? 15 : 19 }, () => [random() * TURNS, (0.025 + random() * 0.07) * TURNS / 6, 0.15 + random() * 0.6] as const);
    // For each way out from the middle, how far it's ragged to, and how wide the dip is.
    const edges = new Float32Array(TURNS);
    const wides = new Float32Array(TURNS);
    for (let i = 0; i < TURNS; i++) {
      const [c, s] = [Math.cos((i / TURNS) * Math.PI * 2), Math.sin((i / TURNS) * Math.PI * 2)];
      let out = (dip ? 0.6 : 0.46) + 0.2 * noise(c * 1.8 + 9, s * 1.8 + 9) + 0.08 * noise(c * 6 + 40, s * 6 + 40);
      for (const [at, wide, long] of streaks) {
        const off = Math.abs(((i - at + TURNS * 1.5) % TURNS) - TURNS / 2) / wide;
        if (off < 1) out = Math.max(out, out + long * (1 - off) ** 1.3 * (1 - out));
      }
      edges[i] = Math.min(0.97, out);
      wides[i] = 0.36 + 0.2 * noise(c * 1.6 + 20, s * 1.6 + 20) + 0.05 * noise(c * 5 + 30, s * 5 + 30);
    }
    /** How high the ground looks, if it's a dip: a bowl, with a low rim round it that's lumpy and broken. It's a square bigger all round, to see which way it slopes. */
    const wider = pixels + 2;
    const high = new Float32Array(dip ? wider * wider : 0);
    const spot = (i: number) => (((i + 0.5) / pixels) * 2 - 1) / FILLS;
    const wayOf = (x: number, y: number) => Math.round((Math.atan2(y, x) / (Math.PI * 2) + 1) * TURNS) % TURNS;
    if (dip) for (let k = 0; k < wider; k++) for (let i = 0; i < wider; i++) {
      const [x, y] = [spot(i - 1), spot(k - 1)];
      const r = Math.hypot(x, y);
      const wide = wides[wayOf(x, y)]!;
      const bowl = r < wide ? -0.17 * (1 - (r / wide) ** 2) ** 0.8 : 0;
      const rim = 0.06 * Math.exp(-(((r - wide - 0.06) / 0.07) ** 2)) * Math.max(0, 1.9 * noise(x * 6 + 60, y * 6 + 60) - 0.45);
      high[k * wider + i] = bowl + rim + 0.05 * (noise(x * 11, y * 11) - 0.5) * smooth(0.95, 0.5, r);
    }
    for (let k = 0; k < pixels; k++) for (let i = 0; i < pixels; i++) {
      const [x, y] = [spot(i), spot(k)];
      const r = Math.hypot(x, y);
      const n = ((row * pixels + k) * pixels * SCORCH_LOOKS + look * pixels + i) * 4;
      const way = wayOf(x, y);
      const edge = edges[way]!;
      const grain = noise(x * 17 + 5, y * 17 + 5);
      // All of it in the middle, and thinning out to nothing at the ragged edge.
      let covers = r >= 1 ? 0 : smooth(edge, edge * (dip ? 0.66 : 0.25), r + (grain - 0.5) * 0.14) * 0.95;
      let light = (dip ? 0.016 + 0.05 * smooth(0.1, 0.75, r) : 0.014 + 0.035 * smooth(0.1, 0.8, r)) * (0.6 + 0.8 * grain);
      if (dip) {
        const at = (k + 1) * wider + i + 1;
        const each = spot(1) - spot(0);
        const [sx, sy] = [(high[at + 1]! - high[at - 1]!) / (2 * each), (high[at + wider]! - high[at - wider]!) / (2 * each)];
        const sun = Math.max(0, (-sx * SUN[0] - sy * SUN[1] + SUN[2]) / Math.hypot(sx, 1, sy)) / SUN[2];
        light *= sun ** 2;
        // The thrown-up dirt isn't burnt as much, and shows past the soot.
        const rim = Math.min(1, Math.max(0, high[at]!) / 0.05) * smooth(wides[way]! - 0.05, wides[way]! + 0.05, r);
        light += 0.07 * rim * sun;
        covers = Math.max(covers, 0.6 * rim * smooth(0.98, 0.7, r));
      }
      // A bit of pale ash, so it shows on dark wood and slates too.
      if (!dip) light += 0.16 * smooth(0.58, 0.8, noise(x * 21 + 90, y * 21 + 90)) * smooth(0.12, 0.3, r) * smooth(0.95, 0.5, r);
      // From light to what a screen shows.
      const shown = Math.min(1, light) ** (1 / 2.2) * 255;
      data[n] = Math.min(255, shown * 1.05);
      data[n + 1] = shown * 0.96;
      data[n + 2] = shown * 0.86;
      data[n + 3] = covers * 255;
    }
  }
  return data;
}

// --- The bits ---

/** The colors each kind of bit comes in, and its shape: how long, how thick and how deep, next to its size. */
const BITS: Record<Bits, { colors: readonly number[]; shape: readonly [number, number, number]; size: number; falls: number; light?: number }> = {
  dirt: { colors: [0x5a4330, 0x6d523a, 0x46331f], shape: [1, 0.8, 0.9], size: 0.13, falls: 16 },
  sand: { colors: [0xd9c58e, 0xc4ad74, 0xa8925e], shape: [1, 0.7, 0.9], size: 0.11, falls: 16 },
  turf: { colors: [0x5d8f3c, 0x4b7a31, 0x6d523a], shape: [1, 0.45, 0.8], size: 0.13, falls: 15 },
  stone: { colors: [0x8d8a84, 0x6f6d69, 0xa8a49b], shape: [1, 0.75, 0.85], size: 0.13, falls: 18 },
  wood: { colors: [0x9a6e48, 0x6e4a2e, 0xc19a66], shape: [1.8, 0.28, 0.42], size: 0.1, falls: 14 },
  // Leaves flutter down.
  leaves: { colors: [0x4f9a3f, 0x3f7d3a, 0x6fae48], shape: [1, 0.12, 0.7], size: 0.13, falls: 4.5, light: 0.55 },
  metal: { colors: [0x8a8f96, 0x55595e, 0x2b2d30], shape: [1.3, 0.2, 0.8], size: 0.12, falls: 17 },
};
/** How long a bit lasts, in seconds, at least and how much more at most, and the share of that it spends fading. */
const BIT_LASTS = [1.1, 0.8] as const;
const BIT_FADES = 0.4;

interface Bit { at: THREE.Vector3; speed: THREE.Vector3; turn: THREE.Euler; spin: readonly [number, number]; size: readonly [number, number, number]; falls: number; floor: number; left: number; lasts: number; color: THREE.Color }

/** One mark on the map: which slot of the mesh it's in, and how much of it's left. */
interface Shown { scorch: Scorch; /** How far the tree it's on leaned when it was laid, if it is on one that does. */ lean?: readonly [number, number]; slot: number; left: number; fading: boolean; triangles: number[]; shows: number[]; tint: readonly [number, number, number] }

export interface Scorches {
  /**
   * Shows these marks, as the state has them: the newest of them, up to what this level draws. Any that are new since last time
   * have bits flying off. The first time there's nothing to compare with, so someone who comes back sees the marks and no bits.
   */
  show(list: readonly Scorch[], arena: Arena, world: Pick<World, 'lies' | 'rockOf' | 'painted'>): void;
  /** Draws them at this quality level. */
  setLevel(level: Level): void;
  /** Moves the bits along, and fades out the oldest marks. */
  update(dt: number): void;
  /** What's drawn now, for the tests and for measuring. */
  counts(): { marks: number; fading: number; draws: number; triangles: number; bits: number };
  marks: THREE.Mesh;
  bits: THREE.InstancedMesh;
}

/** Both are drawn once with nothing to see for this many frames after they're made or the quality changes, so the graphics card has everything ready before the first rocket. */
const WARM_FRAMES = 3;

/** Everything's made here, with the map, so the first rocket makes nothing. */
export function createScorches(scene: THREE.Object3D, first: Level): Scorches {
  let level = first;
  const slots = SCORCHES_AT.high + SCORCH_FADING;
  const corners = mostCorners(SCORCH_CELLS.high);
  const triangles = mostTriangles(SCORCH_CELLS.high);
  const geometry = new THREE.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const made = new THREE.BufferAttribute(new Float32Array(slots * corners * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, made);
    return made;
  };
  const [position, normal, uv, color, nearer] = [attribute('position', 3), attribute('normal', 3), attribute('uv', 2), attribute('color', 4), attribute('nearer', 1)];
  const index = new THREE.BufferAttribute(new Uint16Array(slots * triangles * 3), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(index);
  const material = litMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1 });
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
  material.customProgramCacheKey = () => 'scorches';
  let pixels = 0;
  /** Paints the pictures as finely as this level has them. Stepping down keeps the finer ones, as they're there already. */
  function paint() {
    if (SCORCH_PIXELS[level] <= pixels) return;
    pixels = SCORCH_PIXELS[level];
    material.map?.dispose();
    const map = new THREE.DataTexture(scorchPicture(pixels), pixels * SCORCH_LOOKS, pixels * 2);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    material.map = map;
  }
  paint();
  const marks = new THREE.Mesh(geometry, material);
  marks.name = 'scorches';
  marks.receiveShadow = true;
  // They're all over the map, and it's only one draw.
  marks.frustumCulled = false;

  const chip = new THREE.IcosahedronGeometry(1, 0);
  const fades = new THREE.InstancedBufferAttribute(new Float32Array(BITS_MOST), 1).setUsage(THREE.DynamicDrawUsage);
  chip.setAttribute('fade', fades);
  const chips = litMaterial({ transparent: true, roughness: 0.9, flatShading: true });
  const beforeChips = chips.onBeforeCompile;
  chips.onBeforeCompile = (shader, renderer) => {
    beforeChips.call(chips, shader, renderer);
    shader.vertexShader = `attribute float fade;\nvarying float vFade;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;')}`;
    shader.fragmentShader = `varying float vFade;\n${shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;')}`;
  };
  chips.customProgramCacheKey = () => 'scorch-bits';
  const bits = new THREE.InstancedMesh(chip, chips, BITS_MOST);
  bits.name = 'scorch-bits';
  bits.frustumCulled = false;
  bits.setColorAt(0, new THREE.Color());
  scene.add(marks, bits);

  let shown: Shown[] = [];
  let flying: Bit[] = [];
  let warm = WARM_FRAMES;
  const free = Array.from({ length: slots }, (_, i) => slots - 1 - i);
  /** The newest mark there's been, or null before the first state. */
  let newest: number | null = null;
  let seen: readonly Scorch[] | null = null;
  let painted = '';
  let on: { arena: Arena; land: Land } | null = null;

  /** Notes that one slot's corners have changed, so only those are sent to the graphics card. */
  const touch = (slot: number, ...lists: THREE.BufferAttribute[]) => {
    for (const list of lists) {
      list.addUpdateRange(slot * corners * list.itemSize, corners * list.itemSize);
      list.needsUpdate = true;
    }
  };
  /** How far the tree a mark's on leans now, if it does. */
  const leanOf = ({ scorch: [, , , , what] }: Shown) => (what < 0 ? on!.arena.wreck?.leans.get(-what - 1) : undefined);
  /** Puts a mark's corners in its slot. */
  function lay(mark: Shown): Laid | null {
    const laid = layScorch(on!.arena, mark.scorch, SCORCH_CELLS[level], on!.land);
    mark.triangles = [];
    mark.lean = leanOf(mark);
    if (!laid) return null;
    const from = mark.slot * corners;
    position.array.set(laid.at, from * 3);
    normal.array.set(laid.out, from * 3);
    const look = mark.scorch[0] % SCORCH_LOOKS;
    const row = laid.side.shape.way === 'ground' ? 0 : 1;
    const count = laid.shows.length;
    for (let i = 0; i < count; i++) {
      uv.setXY(from + i, (look + 0.5 + (laid.on[i * 2]! * FILLS) / 2) / SCORCH_LOOKS, (row + 0.5 + (laid.on[i * 2 + 1]! * FILLS) / 2) / 2);
      nearer.setX(from + i, laid.stands);
    }
    mark.shows = laid.shows;
    mark.tint = on!.arena.kind === 'neon' ? ASH : TINTS[laid.side.bits[0]!] ?? [1, 1, 1];
    mark.triangles = laid.triangles.map((n) => from + n);
    touch(mark.slot, position, normal, uv, nearer);
    shade(mark);
    return laid;
  }
  function shade(mark: Shown) {
    const from = mark.slot * corners;
    mark.shows.forEach((much, i) => color.setXYZW(from + i, ...mark.tint, much * mark.left));
    touch(mark.slot, color);
  }
  /** Lists the triangles there are, the newest mark's last, so it's on top of the ones under it. */
  function list() {
    let n = 0;
    for (const mark of shown) for (const corner of mark.triangles) index.array[n++] = corner;
    index.clearUpdateRanges();
    index.addUpdateRange(0, n);
    index.needsUpdate = true;
    geometry.setDrawRange(0, n);
  }
  function drop(mark: Shown) {
    free.push(mark.slot);
    shown.splice(shown.indexOf(mark), 1);
  }

  /** Bits of what was hit fly out of it, and land. */
  function burst([, x, y, z]: Scorch, { facing, side }: Laid) {
    const { arena } = on!;
    const out = new THREE.Vector3(...facing);
    const ball = () => (Math.random() - 0.5) * 2;
    for (let i = 0; i < BITS_AT[level]; i++) {
      if (flying.length >= BITS_MOST) flying.shift();
      const what = BITS[side.bits[i % side.bits.length]!];
      const size = what.size * (0.5 + Math.random() * 0.9);
      const speed = new THREE.Vector3(ball(), ball(), ball()).multiplyScalar(3.4).addScaledVector(out, 3 + Math.random() * 5);
      speed.y += 2 + Math.random() * 3;
      speed.multiplyScalar(what.light ?? 1);
      // About where it comes down, so it lands on a roof or the ground and not inside something.
      const far = 0.7;
      const floor = Math.max(floorAt(arena, x + speed.x * far, z + speed.z * far, y + 0.4), groundAt(arena, x, z) - 1);
      const lasts = BIT_LASTS[0] + Math.random() * BIT_LASTS[1];
      flying.push({
        at: new THREE.Vector3(x, y, z).addScaledVector(out, 0.15), speed, turn: new THREE.Euler(ball() * 3, ball() * 3, 0), spin: [ball() * 12, ball() * 12],
        size: what.shape.map((n) => n * size) as [number, number, number], falls: what.falls, floor: floor + size * 0.4, left: lasts, lasts,
        color: new THREE.Color(what.colors[Math.floor(Math.random() * what.colors.length)]!),
      });
    }
  }

  const place = new THREE.Object3D();
  return {
    marks,
    bits,
    show(next, arena, world) {
      if (on?.arena !== arena) {
        on = { arena, land: world };
        newest = null;
        seen = null;
        warm = WARM_FRAMES;
        for (const mark of [...shown]) drop(mark);
      }
      const again = painted !== world.painted;
      painted = world.painted;
      // What's been destroyed takes its marks with it, and one on a tree leans over with it.
      const before = shown.length;
      for (const mark of shown.filter(({ scorch: [, , , , what] }) => isMarkGone(arena, what))) drop(mark);
      let moved = shown.length < before;
      for (const mark of shown) {
        const now = leanOf(mark);
        if (!again && now?.[0] === mark.lean?.[0] && now?.[1] === mark.lean?.[1]) continue;
        lay(mark);
        moved = true;
      }
      const last = next.at(-1)?.[0] ?? 0;
      if (seen && seen.length === next.length && (seen.at(-1)?.[0] ?? 0) === last) {
        if (moved) list();
        return;
      }
      seen = next;
      const wanted = next.slice(-SCORCHES_AT[level]);
      const from = wanted[0]?.[0] ?? Infinity;
      // The oldest past the limit fade out. If a lot go at once, only the last few of them do, and the rest are gone.
      for (const mark of shown) {
        const fading = mark.scorch[0] < from;
        // Drawn at a higher level while one's on its way out, it comes back.
        if (mark.fading && !fading) shade(Object.assign(mark, { left: 1 }));
        mark.fading = fading;
      }
      const fading = shown.filter((mark) => mark.fading);
      for (const mark of fading.slice(0, Math.max(0, fading.length - SCORCH_FADING))) drop(mark);
      const have = new Set(shown.map((mark) => mark.scorch[0]));
      for (const scorch of wanted) {
        if (have.has(scorch[0])) continue;
        const mark: Shown = { scorch, slot: free.pop()!, left: 1, fading: false, triangles: [], shows: [], tint: [1, 1, 1] };
        shown.push(mark);
        const laid = lay(mark);
        if (laid && newest !== null && scorch[0] > newest) burst(scorch, laid);
      }
      shown.sort((a, b) => a.scorch[0] - b.scorch[0]);
      newest = Math.max(newest ?? 0, last);
      list();
    },
    setLevel(next) {
      warm = WARM_FRAMES;
      if (next === level) return;
      level = next;
      paint();
      for (const mark of shown) lay(mark);
      list();
      // Looks again at how many there should be.
      seen = null;
    },
    update(dt) {
      let gone = false;
      for (const mark of shown.filter((m) => m.fading)) {
        mark.left -= dt / SCORCH_FADE;
        if (mark.left > 0) shade(mark);
        else {
          drop(mark);
          gone = true;
        }
      }
      if (gone) list();

      flying = flying.filter((b) => (b.left -= dt) > 0);
      flying.forEach((b, i) => {
        b.speed.y -= b.falls * dt;
        b.at.addScaledVector(b.speed, dt);
        if (b.at.y < b.floor && b.speed.y < 0) {
          // It lands, and stays there.
          b.at.y = b.floor;
          b.speed.set(0, 0, 0);
          b.spin = [0, 0];
        }
        b.turn.x += b.spin[0] * dt;
        b.turn.y += b.spin[1] * dt;
        place.position.copy(b.at);
        place.rotation.copy(b.turn);
        place.scale.set(...b.size);
        place.updateMatrix();
        bits.setMatrixAt(i, place.matrix);
        bits.setColorAt(i, b.color);
        fades.setX(i, Math.min(1, b.left / (b.lasts * BIT_FADES)));
      });
      if (flying.length > 0) bits.instanceMatrix.needsUpdate = bits.instanceColor!.needsUpdate = fades.needsUpdate = true;

      if (warm > 0) {
        // One triangle and one bit with no size, which leave nothing on the screen.
        if (shown.length === 0) {
          index.array.fill(0, 0, 3);
          geometry.setDrawRange(0, 3);
        }
        if (flying.length === 0) bits.setMatrixAt(0, place.matrix.makeScale(0, 0, 0));
        bits.instanceMatrix.needsUpdate = true;
        warm--;
      } else if (shown.length === 0) geometry.setDrawRange(0, 0);
      bits.count = Math.max(flying.length, warm > 0 ? 1 : 0);
      marks.visible = shown.length > 0 || warm > 0;
      bits.visible = bits.count > 0;
    },
    counts: () => ({
      marks: shown.filter((m) => !m.fading).length, fading: shown.filter((m) => m.fading).length, draws: marks.visible ? 1 : 0,
      triangles: shown.reduce((sum, m) => sum + m.triangles.length / 3, 0), bits: flying.length,
    }),
  };
}
