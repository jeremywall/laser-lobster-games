import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DISGUISES_ON, dugAt, FOOT_DEEP, groundAt, HALF, INLAND, raiseAt, raiseOf, raiseUnder, RISES, ROOFS, SHORE, isFree, seeded, steepAt, trunkHeight, trunkRadius } from './arena.ts';
import type { Arena, Box, MapKind, Strip } from './arena.ts';
import { bittenMaterial, createBites } from './bites.ts';
import { trimGone } from './cracks.ts';
import { CRATE_SIZE, PALM_SIZE, propFor, STANDS_AS, treeTurn, TREE_SIZE } from './disguise.ts';
import type { DisguiseKind, Prop } from './disguise.ts';
import { rimLight, stuffCode } from './cladding.ts';
import type { Fineness } from './bumps.ts';
import { bumpsAt } from './detail.ts';
import { drawnAt, drawnRest, leaning, raiseFor } from './drape.ts';
import type { Detail } from './detail.ts';
import { face, surfaceMaterial } from './facing.ts';
import { bushTop, BUSH_HEAP, hedgeTop, PINE_TIERS, ROUND_TOP } from './foliage.ts';
import type { Tuft } from './foliage.ts';
import type { TreeKind } from './fractal.ts';
import { createFading, createGrove, fades } from './grove.ts';
import type { Grove, Standing } from './grove.ts';
import { createHillside } from './hillside.ts';
import type { Hillside } from './hillside.ts';
import { runOn } from './lean.ts';
import type { Lean, Run } from './lean.ts';
import { litMaterial } from './lighting.ts';
import type { Material } from './materials.ts';
import { barMaterial, Bars, blockEdges, createNeonLook, createNeonSky, creaseLines, firstTile, floorMaterial, NEON, neonLight, selfLit, streetLines, trimOf, wallMaterial } from './neonlook.ts';
import type { NeonFloor } from './neonlook.ts';
import { has } from './quality.ts';
import { FENCE_PIECE, mapMaterial, propShape, ROCK_SHAPES } from './scenery.ts';
import type { RockLook } from './scorch.ts';
import { clayMaterial, lightShadow, withShadow } from './sculpt.ts';
import type { Prop3D } from './scenery.ts';
import type { Vec } from './shapes.ts';
import { setSkyline } from './skyline.ts';
import { builtOf, idOf, rocketsFor } from './smash.ts';
import { createSquares, HIGH_UP, shrink, squareOf } from './squares.ts';
import type { Remove, Stamp } from './squares.ts';
import type { SurfaceName } from './surfaces.ts';
import * as painted from './textures.ts';

/** Merging needs every piece the same way, and some shapes come without an index already. */
const unindexed = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

/**
 * Draws the parts of the map that never move. Everything of one kind in one square of the
 * map (a chunk) is merged into a single mesh. That keeps the draws down, and lets the
 * browser skip chunks that are behind you, out in the fog, or outside the sun's shadows.
 */
const CHUNK = 105;
/** Grass tufts further away than this aren't drawn: with thick grass (High), and without. */
export const TUFT_RANGE = 95;
export const THIN_TUFT_RANGE = 70;
/** Without thick grass, about this share of the tufts are drawn. */
export const THIN_TUFTS = 0.42;
/** High: how far tree tops and grass tufts sway in the wind, at their tips, in units. */
export const LEAF_SWAY = 0.16;
export const GRASS_SWAY = 0.08;
/** How much a high-poly tree's leaves flutter on top of that, as a share of it. */
export const LEAF_FLUTTER = 0.22;
/** High: how far the foam where the sea meets the sand washes in and out, as a share of its width. */
const FOAM_WASH = 0.12;

/** The sand is damp from this far out from the middle of the Island, and soaked from that far, where the waves reach. */
export const WET_SAND = [SHORE, SHORE + 6] as const;

/** The sun's shadows: the map's size in pixels, and how far they reach each way from you. */
export const SHADOWS = { size: 2048, reach: 55 };
export const BIG_SHADOWS = { size: 4096, reach: 80 };

/** The wind, and the waves that move on the graphics card. */
interface Wind {
  /** Seconds. */
  time: { value: number };
  /** 1 while the wind blows, 0 once it's switched off. */
  strength: { value: number };
}

/**
 * High: makes a material's corners sway in the wind, the more the higher they are above where the
 * thing stands (from \`from\` to \`to\` up, before it's scaled). Neighbors sway together and gusts
 * roll across the map. Done on the graphics card, so it costs nothing on the main thread.
 * With `limbs`, each corner says how much it moves instead (the first number of its `tree`): a
 * tree's limbs a little, its twigs more, and its leaves flutter. Where two limbs meet they say the same, so they stay joined.
 */
function sway(material: THREE.Material, wind: Wind, amount: number, from: number, to: number, key: string, lawn = false, soft = false, limbs = false): void {
  const time = wind.time;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    if (soft) softly(shader);
    // Grass is lit like the lawn it grows on, from above, on both sides of every blade, so a tuft
    // with the sun behind it isn't a dark smudge.
    if (lawn) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );');
    if (lawn) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
    shader.uniforms.uWindTime = time;
    shader.uniforms.uWindStrength = wind.strength;
    shader.vertexShader = `uniform float uWindTime;\nuniform float uWindStrength;\n${limbs ? 'attribute vec2 tree;\n' : ''}` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 root = vec3(0.0);
        #ifdef USE_INSTANCING
          root = instanceMatrix[3].xyz;
        #endif
        root = (modelMatrix * vec4(root, 1.0)).xyz;
        float bend = ${limbs ? 'tree.x' : `smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, transformed.y)`};
        float phase = root.x * 0.21 + root.z * 0.17;
        float gust = 0.55 + 0.45 * sin(uWindTime * 0.35 + root.x * 0.013 + root.z * 0.009);
        float s = sin(uWindTime * 1.7 + phase) * 0.75 + sin(uWindTime * 3.9 + phase * 2.3 + transformed.y) * 0.25;
        transformed.xz += vec2(s, s * 0.6) * ${amount.toFixed(3)} * bend * gust * uWindStrength;
        ${limbs ? `transformed += sin(uWindTime * vec3(5.3, 4.1, 6.1) + phase + dot(transformed, vec3(2.3, 1.7, 2.9)) + vec3(0.0, 2.0, 4.0)) * ${(amount * LEAF_FLUTTER).toFixed(4)} * bend * bend * gust * uWindStrength;` : ''}
      }`);
  };
  material.customProgramCacheKey = () => key;
}

/**
 * Lights both sides of every leaf the way its corners say, not by which side you see: like the
 * ball of leaves it grows on, so a crown is soft and round and not a jumble of light and dark.
 */
function softly(shader: { fragmentShader: string }): void {
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
}

/**
 * One material for a whole high-poly tree: bark on its wood, and leaves with no picture on them. The
 * second number of each corner's `tree` says which it is. It goes on before the bark does (`face`).
 */
function woodAndLeaves(material: THREE.Material, sways: boolean, bark?: readonly [number, number, number]): void {
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = `${sways ? '' : 'attribute vec2 tree;\n'}varying float vLeaf;\n${shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vLeaf = tree.y;
      // Only the leaves take the tree's own color.
      if (tree.y < 0.5) vColor.rgb = color${bark ? ` * vec3( ${bark.map((n) => n.toFixed(3)).join(', ')} )` : ''};`)}`;
    shader.fragmentShader = `varying float vLeaf;\n${shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vLeaf > 0.5) {
          diffuseColor.rgb = diffuse * vColor.rgb;
          #ifdef FACING
            faceRough = 0.8; faceCrease = 1.0; lean = vec2(0.0);
          #endif
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vLeaf > 0.5) normal = normalize( vNormal );`)}`;
  };
  material.customProgramCacheKey = () => `${key}/wood and leaves${bark ? ' dyed' : ''}`;
}

/** A material's shadow that sways with it, so the shadows on itself stay put. */
function swayingShadow(wind: Wind, amount: number, from: number, to: number, key: string, limbs = false): THREE.MeshDepthMaterial {
  const depth = new THREE.MeshDepthMaterial();
  sway(depth, wind, amount, from, to, key, false, false, limbs);
  return depth;
}
/**
 * How the hills look: the bare earth on their steep sides and how steep that starts and is all there
 * is, how much a ridge is lightened and a gully darkened for each unit it's above or below what's
 * `round` it, and how much of a hill this high still shows through the thickest fog. A valley's floor is mossy from
 * the first of these depths, and as dark as `moss` makes the ground from the second, and its sides are bare from a bit less steep (`dugBare`).
 */
const HILL_LOOK = {
  earth: { island: 0x9c8f66, forest: 0x6f6853 }, bare: [0.42, 0.66] as const, round: 5, fold: 0.22, shows: 0.1, high: [3, 20] as const,
  moss: [0.5, 0.66, 0.42] as const, mossy: [3, 8] as const, dugBare: [0.33, 0.55] as const,
};
/**
 * The upper part of a hill never quite disappears into the fog, so you can make out its shape from
 * right across the map, like a real one on a hazy day.
 */
function seenThroughFog(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  const [low, high] = HILL_LOOK.high;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = 'varying float vHillUp;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHillUp = transformed.y;');
    shader.fragmentShader = 'varying float vHillUp;\n' + shader.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
  float fogFactor = min( smoothstep( fogNear, fogFar, vFogDepth ), 1.0 - ${HILL_LOOK.shows.toFixed(2)} * smoothstep( ${low.toFixed(1)}, ${high.toFixed(1)}, vHillUp ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`);
  };
  material.customProgramCacheKey = () => `${key}/hill`;
  return material;
}
/** Where a building's doorsteps are, for something under them on a slope: on its two sides along z, or on `front` alone, or under every shop all round. */
interface Steps { at: 'doors' | 'front' | 'shops'; wide: number; out: number }
interface Foundation {
  color: number; gaps: number; out: number; stands: number; wide: number; high: number; piece: 'footStone' | 'footBoard';
  /** A doorstep of its own, standing on the ground. */
  step?: 'cabinStep' | 'hutStep';
  /** Or the ones in its model, which a block of stone holds up. */
  steps?: Steps;
}
/**
 * Change these to tune how foundations look: their color, how dark the gaps are, how far out past the walls they go, how
 * far each stone or board stands out from that, and how wide and high those are. A hut's boards go all the way down.
 */
const FOUNDATION: Partial<Record<Box['look'], Foundation>> = {
  cabin: { color: 0x98938a, gaps: 0.45, out: 0.16, stands: 0.04, wide: 0.62, high: 0.3, piece: 'footStone', step: 'cabinStep' },
  hut: { color: 0xa67c50, gaps: 0.4, out: 0.13, stands: 0.03, wide: 0.42, high: 9, piece: 'footBoard', step: 'hutStep' },
  building: { color: 0x9b978e, gaps: 0.5, out: 0.16, stands: 0.04, wide: 1.25, high: 0.5, piece: 'footStone', steps: { at: 'shops', wide: 1.3, out: 0.4 } },
  house: { color: 0xa9a396, gaps: 0.5, out: 0.12, stands: 0.04, wide: 0.8, high: 0.32, piece: 'footStone', steps: { at: 'doors', wide: 1.7, out: 0.66 } },
  shed: { color: 0x98938a, gaps: 0.45, out: 0.1, stands: 0.03, wide: 0.5, high: 0.25, piece: 'footStone' },
  tower: { color: 0xa9a396, gaps: 0.5, out: 0.2, stands: 0.04, wide: 0.9, high: 0.45, piece: 'footStone', steps: { at: 'front', wide: 1.6, out: 0.62 } },
  fountain: { color: 0xc9c2b4, gaps: 0.5, out: 0.1, stands: 0.03, wide: 0.8, high: 0.3, piece: 'footStone' },
  pyramid: { color: NEON.stone, gaps: 0.6, out: 0.08, stands: 0.03, wide: 0.9, high: 0.3, piece: 'footStone' },
};
/** How wide the gaps between them are. */
const GAP = 0.03;
const chunkOf = (x: number, z: number) => `${Math.floor((x + HALF) / CHUNK)},${Math.floor((z + HALF) / CHUNK)}`;
/** Splits things up by the chunk they're in. */
function byChunk<T>(list: readonly T[], where: (item: T) => [number, number]): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of list) {
    const key = chunkOf(...where(item));
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()];
}
const centerOf = (g: THREE.BufferGeometry): [number, number] => {
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  return [c.x, c.z];
};

export interface Mood {
  sky: number; horizon: number; ground: number; sun: number; fogNear: number; fogFar: number;
  /** How strong the sun is, and the light from the whole sky: from above, from the ground, and how strong. Left out, they're as on a bright day. */
  light?: { sun: number; above: number; below: number; sky: number };
}
export const MOODS: Record<MapKind, Mood> = {
  city: { sky: 0x5aa8e6, horizon: 0xcfe6f2, ground: 0x8a8578, sun: 0xfff1d6, fogNear: 70, fogFar: 260 },
  island: { sky: 0x3fa9f0, horizon: 0xd8f3ff, ground: 0xc9b98a, sun: 0xfff6e0, fogNear: 90, fogFar: 320 },
  suburbs: { sky: 0x6cb3e8, horizon: 0xf6e3c8, ground: 0x7d8f5a, sun: 0xffe2b8, fogNear: 80, fogFar: 280 },
  forest: { sky: 0x7fb0c9, horizon: 0xc4d9c4, ground: 0x4c5a3a, sun: 0xf3f0d2, fogNear: 35, fogFar: 170 },
  // `horizon` is the haze, which is the color of the mountains past the edge. The sky itself is in neonlook.ts.
  neon: { sky: NEON.sky.top, horizon: NEON.sky.haze, ground: NEON.ground.dark, sun: 0xffa9a0, fogNear: 70, fogFar: 260, light: { sun: 2.1, above: 0xa58cff, below: 0xb04a9c, sky: 1.5 } },
};

export const BUILDING = [0xb5654a, 0xd8c7a6, 0x9aa3ab, 0x6f8f8a, 0xc98f5d, 0x8c6f63, 0xe0dccf];
export const HOUSE = [0xf2e8d5, 0xc9d8e6, 0xe8d7a8, 0xd9b8a8, 0xbfd3b7, 0xf0f0ea];
const ROOF = [0x7a3b2e, 0x4a4f57, 0x6b4a32, 0x3f5a6b];
const CAR = [0xc8372d, 0x2f6fb5, 0xe8e8e8, 0x2b2b2b, 0xd9b23a, 0x3c8a5a, 0x8a8f96];

interface Part {
  positions: number[]; normals: number[]; colors: number[]; uvs: number[];
  /** Whose corners they are, in turn: [square, how many corners] (see `owner`). */
  runs: [square: number, corners: number][];
  /** And which corners are each thing's that a rocket could destroy (see `thing`): [its id, the first of them, how many]. */
  things: [id: number, from: number, corners: number][];
}

/** Lifts every face drawn while it's set, for something standing on a hill. */
let lift = 0;
/** And tips it, for something leaning on one: where to take everything from where it would be on flat ground. */
let tip: THREE.Matrix4 | null = null;
/** Tips something at (x, `y`, z) the way it leans, and lifts it there from flat ground. */
function tipTo({ x, y, z, ax, up, az }: Lean): THREE.Matrix4 {
  return new THREE.Matrix4().set(ax[0], up[0], az[0], x, ax[1], up[1], az[1], y, ax[2], up[2], az[2], z, 0, 0, 0, 1)
    .multiply(new THREE.Matrix4().makeTranslation(-x, 0, -z));
}
/** Tips one step of something that follows the ground, `from` to `to` along it, up from flat ground: each end as high as its foot is there, and its posts still upright. */
function slopeTo(alongX: boolean, from: number, to: number, low: number, high: number): THREE.Matrix4 {
  const rise = (high - low) / (to - from);
  const up = low - rise * from;
  return alongX ? new THREE.Matrix4().set(1, 0, 0, 0, rise, 1, 0, up, 0, 0, 1, 0, 0, 0, 0, 1) : new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, rise, up, 0, 0, 1, 0, 0, 0, 0, 1);
}
/** The square (see squares.ts) whose high-poly things take the place of what's drawn while it's set, or -1 for what's always drawn. */
let owner = -1;
/** What a rocket could destroy that's being drawn: its id (see smash.ts), or -1 for what never goes. */
let thing = -1;

/** Collects flat faces into one mesh for each chunk, each face with its own color. */
class Faces {
  private parts = new Map<string, Part>();
  private color = new THREE.Color();

  setColor(color: number, shade = 1) {
    this.color.set(color).multiplyScalar(shade);
  }

  /** The mesh for the chunk (x, z) is in. */
  private partAt(x: number, z: number): Part {
    const key = chunkOf(x, z);
    let part = this.parts.get(key);
    if (!part) this.parts.set(key, (part = { positions: [], normals: [], colors: [], uvs: [], runs: [], things: [] }));
    return part;
  }

  /** Notes down whose the next corners in it are. */
  private run(part: Part, corners: number) {
    const last = part.runs.at(-1);
    if (last?.[0] === owner) last[1] += corners;
    else part.runs.push([owner, corners]);
    if (thing < 0) return;
    const [from, before] = [part.positions.length / 3, part.things.at(-1)];
    if (before?.[0] === thing && before[1] + before[2] === from) before[2] += corners;
    else part.things.push([thing, from, corners]);
  }

  /** Corners go round counterclockwise seen from the front. `u` and `v` say how often a texture repeats, or `uv` where each corner is on it. */
  quad(flat: number[][], u = 1, v = 1, uv = [[0, 0], [u, 0], [u, v], [0, v]]) {
    const c = tip ? flat.map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(tip!).toArray()) : flat;
    const normal = new THREE.Vector3()
      .crossVectors(
        new THREE.Vector3(c[1]![0]! - c[0]![0]!, c[1]![1]! - c[0]![1]!, c[1]![2]! - c[0]![2]!),
        new THREE.Vector3(c[2]![0]! - c[0]![0]!, c[2]![1]! - c[0]![1]!, c[2]![2]! - c[0]![2]!),
      )
      .normalize();
    // Each face goes in the chunk its middle is in.
    const part = this.partAt(c.reduce((sum, p) => sum + p[0]!, 0) / c.length, c.reduce((sum, p) => sum + p[2]!, 0) / c.length);
    const corners = c.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3];
    this.run(part, corners.length);
    for (const i of corners) {
      part.positions.push(c[i]![0]!, c[i]![1]! + lift, c[i]![2]!);
      part.normals.push(normal.x, normal.y, normal.z);
      part.colors.push(this.color.r, this.color.g, this.color.b);
      part.uvs.push(...uv[i]!);
    }
  }

  /** Four walls. `tile` is the size of one texture repeat, or 0 to stretch it once. `first` is the number of each wall's first tile, which Neon's light their windows by. */
  sides(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile = 0, first = 0) {
    const times = (n: number) => (tile ? Math.max(1, Math.round(n / tile)) : 1);
    const [u, w, v] = [times(x1 - x0), times(z1 - z0), times(y1 - y0)];
    const from = (n: number) => (first ? [[first, 0], [first + n, 0], [first + n, v], [first, v]] : undefined);
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], u, v, from(u));
    this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], u, v, from(u));
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], w, v, from(w));
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], w, v, from(w));
  }

  /**
   * Flat ground marking laid over the hills, everywhere `y` above the ground as it's drawn. It's cut out of the very
   * triangles the ground's mesh is made of (`cell` is how big its squares are), so neither ever shows through the other. Squares of it
   * that are `hidden` under something else aren't drawn.
   */
  draped(x0: number, x1: number, y: number, z0: number, z1: number, tile: number, drawn: (x: number, z: number) => number, cell: number, start: number, hidden?: (x: number, z: number) => boolean) {
    const first = (from: number) => Math.floor((from + HALF) / cell) * cell - HALF;
    for (let a = first(x0); a < x1; a += cell) for (let c = first(z0); c < z1; c += cell) {
      if (hidden?.(a, c)) continue;
      const part = this.partAt(a + cell / 2, c + cell / 2);
      const whole = a >= x0 && a + cell <= x1 && c >= z0 && c + cell <= z1;
      const [near, left, right, far] = [drawn(a, c), drawn(a, c + cell), drawn(a + cell, c), drawn(a + cell, c + cell)];
      // The square's two triangles, and how much each rises along x and along z.
      for (const [triangle, alongX, alongZ] of [
        [[[a, c], [a, c + cell], [a + cell, c]], (right - near) / cell, (left - near) / cell], [[[a, c + cell], [a + cell, c + cell], [a + cell, c]], (far - left) / cell, (far - right) / cell],
      ] as [number[][], number, number][]) {
        let spots = triangle;
        if (!whole) for (const [k, edge, way] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]] as const) {
          // What's left of it on this side of the edge.
          spots = spots.flatMap((p, i) => {
            const before = spots[(i + spots.length - 1) % spots.length]!;
            const [now, was] = [(p[k]! - edge) * way, (before[k]! - edge) * way];
            const cut = (now > 0) !== (was > 0) && now !== was ? [before.map((n, j) => n + ((p[j]! - n) * was) / (was - now))] : [];
            return now > 0 ? [...cut, p] : cut;
          });
        }
        if (spots.length < 3) continue;
        // It's all in the plane of the triangle it's cut from, which has the corners at `left` and `right`.
        const long = Math.sqrt(alongX * alongX + 1 + alongZ * alongZ);
        const heights = spots.map(([x, z]) => left + (x! - a) * alongX + (z! - c - cell) * alongZ + y);
        this.run(part, (spots.length - 2) * 3);
        for (let i = 2; i < spots.length; i++) for (const n of [0, i - 1, i]) {
          const [x, z] = spots[n] as [number, number];
          part.positions.push(x, heights[n]!, z);
          part.normals.push(-alongX / long, 1 / long, -alongZ / long);
          part.colors.push(this.color.r, this.color.g, this.color.b);
          part.uvs.push((x - start) / tile, (z1 - z) / tile);
        }
      }
    }
  }

  top(x0: number, x1: number, y: number, z0: number, z1: number, tile = 0) {
    const u = tile ? (x1 - x0) / tile : 1;
    const v = tile ? (z1 - z0) / tile : 1;
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], u, v);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.sides(x0, x1, y0, y1, z0, z1);
    this.top(x0, x1, y1, z0, z1);
  }

  /** A pitched roof over a rectangle, with the ridge along its longer side. `tile` is the size of one texture repeat. */
  roof(b: { x0: number; x1: number; z0: number; z1: number }, y: number, rise: number, overhang: number, tile = 2) {
    const x0 = b.x0 - overhang;
    const x1 = b.x1 + overhang;
    const z0 = b.z0 - overhang;
    const z1 = b.z1 + overhang;
    const top = y + rise;
    if (x1 - x0 >= z1 - z0) {
      const mid = (z0 + z1) / 2;
      const [u, v] = [(x1 - x0) / tile, Math.hypot(rise, mid - z0) / tile];
      this.quad([[x0, y, z1], [x1, y, z1], [x1, top, mid], [x0, top, mid]], u, v);
      this.quad([[x1, y, z0], [x0, y, z0], [x0, top, mid], [x1, top, mid]], u, v);
      this.quad([[x1, y, z1], [x1, y, z0], [x1, top, mid]], 0.2, 0.2);
      this.quad([[x0, y, z0], [x0, y, z1], [x0, top, mid]], 0.2, 0.2);
    } else {
      const mid = (x0 + x1) / 2;
      const [u, v] = [(z1 - z0) / tile, Math.hypot(rise, mid - x0) / tile];
      this.quad([[x1, y, z1], [x1, y, z0], [mid, top, z0], [mid, top, z1]], u, v);
      this.quad([[x0, y, z0], [x0, y, z1], [mid, top, z1], [mid, top, z0]], u, v);
      this.quad([[x0, y, z1], [x1, y, z1], [mid, top, z1]], 0.2, 0.2);
      this.quad([[x1, y, z0], [x0, y, z0], [mid, top, z0]], 0.2, 0.2);
    }
  }

  /** A four-sided pointed roof, for huts. */
  pyramid(x0: number, x1: number, z0: number, z1: number, y: number, top: number, tile = 2) {
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const [u, v] = [(x1 - x0) / tile, Math.hypot(top - y, (z1 - z0) / 2) / tile];
    this.quad([[x0, y, z1], [x1, y, z1], [mx, top, mz]], u, v);
    this.quad([[x1, y, z0], [x0, y, z0], [mx, top, mz]], u, v);
    this.quad([[x1, y, z1], [x1, y, z0], [mx, top, mz]], u, v);
    this.quad([[x0, y, z0], [x0, y, z1], [mx, top, mz]], u, v);
  }

  get empty() {
    return this.parts.size === 0;
  }

  /**
   * One mesh for each chunk, all sharing the material. With `finish`, the faces say how rough they are and
   * what they're made of (see cladding.ts), for `clayMaterial`.
   */
  meshes(material: THREE.Material, finish?: { rough: number; stuff: Material }): THREE.Mesh[] {
    return [...this.parts.values()].map((part) => {
      const geometry = new THREE.BufferGeometry();
      const add = (name: string, values: number[], size: number) =>
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
      add('position', part.positions, 3);
      add('normal', part.normals, 3);
      add('color', part.colors, 3);
      if (finish) {
        const { rough, stuff } = finish;
        add('finish', Array.from({ length: part.positions.length / 3 }, () => [rough, 0, 0, stuffCode(stuff)]).flat(), 4);
      } else add('uv', part.uvs, 2);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.runs = part.runs;
      mesh.userData.things = part.things;
      return mesh;
    });
  }
}

/** A stone's or crown's corners nudged in and out, the same way wherever two faces share one. */
function lumpy(geometry: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const n = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719 + seed) * 43758.5453;
    v.multiplyScalar(1 + (n - Math.floor(n) - 0.5) * 2 * amount);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const lumpyRock = (tint: number) => lumpy(new THREE.DodecahedronGeometry(1, 1), 0.18, tint);

/** How far out the surface of a boulder round (0, 0, 0) is, any way from there. */
function reachOf(geometry: THREE.BufferGeometry): RockLook['reach'] {
  const [position, index] = [geometry.getAttribute('position'), geometry.index];
  const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i);
  const faces = Array.from({ length: (index ?? position).count / 3 }, (_, i) => [corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)] as const);
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  return (way) => {
    ray.direction.set(...way);
    let far = 0;
    for (const [a, b, c] of faces) if (ray.intersectTriangle(a, b, c, false, hit)) far = Math.max(far, hit.length());
    return far || 0.95;
  };
}

/** Which way the sun is, from anywhere on the map. */
const TO_SUN = new THREE.Vector3(55, 95, 35);

/**
 * The Forest's nightfall (see nightfall.ts): the colors it fades through. Dark blue and cosy,
 * never black, so everything can still be made out up close.
 */
export const NIGHT = {
  /** The night sky: overhead, at the horizon, and below it. */
  sky: 0x0a1442, horizon: 0x2b3f86, below: 0x0d1530,
  /** The sunset sky, at its most orange. */
  sunsetSky: 0xb06a78, sunsetHorizon: 0xff9a45, sunsetBelow: 0x5a3a38,
  /** The fog: deep blue at night, and warm at sunset. */
  fog: 0x1a2756, sunsetFog: 0xc98063,
  /** The fog closes in a bit at night, so far things fade into the dark. */
  fogNear: 22, fogFar: 135,
  /** The moon's light, which takes over from the sun, and the orange of the low sun at sunset. */
  moon: 0x9db4ff, moonStrength: 0.55, sunset: 0xff9a55,
  /** The light from the night sky all round, from above and from the ground. */
  skyLight: 0x6378c4, groundLight: 0x1c2446, skyLightStrength: 0.95,
  /** How much the sky still lights shiny things at night, as a share of the day's. */
  shine: 0.25,
};

/** A sky that fades from blue overhead to pale at the horizon, and to the ground below it. */
function createSky(mood: Mood, below = mood.horizon): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(900, 32, 16);
  const top = new THREE.Color(mood.sky);
  const bottom = new THREE.Color(mood.horizon);
  const ground = new THREE.Color(below);
  const colors: number[] = [];
  const position = geometry.getAttribute('position');
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) / 900;
    if (t >= 0) c.copy(bottom).lerp(top, Math.pow(t, 0.6));
    else c.copy(bottom).lerp(ground, Math.min(1, -t * 6));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

/** A soft glowing disc, for the sun in the plain sky. */
function glowSprite(color: string, size: number): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.12, color);
  fade.addColorStop(0.3, `${color}55`);
  fade.addColorStop(1, `${color}00`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, depthWrite: false, transparent: true }));
  sprite.scale.setScalar(size);
  return sprite;
}

/** The plain sky with its sun, as one group. */
function createPlainSky(mood: Mood, below = mood.horizon, sunSize = 160, sunAt = 820): THREE.Group {
  const group = new THREE.Group();
  const glow = glowSprite('#fff4d6', sunSize);
  glow.position.copy(TO_SUN).setLength(sunAt);
  group.add(createSky(mood, below), glow);
  return group;
}

/**
 * High (\`hdSky\`): a sky drawn per pixel. It fades from blue overhead to pale at the horizon and
 * to the ground below it, with a wide warm haze round the sun and a sun bright enough to glow.
 */
function createHdSky(mood: Mood, below = mood.horizon): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(mood.sky) },
      horizon: { value: new THREE.Color(mood.horizon) },
      ground: { value: new THREE.Color(below) },
      sunColor: { value: new THREE.Color(mood.sun) },
      toSun: { value: TO_SUN.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 ground;
      uniform vec3 sunColor;
      uniform vec3 toSun;
      varying vec3 vWorld;
      void main() {
        vec3 d = normalize(vWorld - cameraPosition);
        vec3 c = d.y >= 0.0 ? mix(horizon, top, pow(d.y, 0.55)) : mix(horizon, ground, min(1.0, -d.y * 6.0));
        float s = max(dot(d, toSun), 0.0);
        // A thin bright band just above the horizon.
        c += horizon * 0.12 * exp(-abs(d.y) * 18.0);
        c += sunColor * (pow(s, 6.0) * 0.22 + pow(s, 48.0) * 0.5 + pow(s, 600.0) * 1.5);
        c += sunColor * smoothstep(0.99955, 0.9998, s) * 12.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 64, 32), material);
  mesh.renderOrder = -1;
  return mesh;
}

/** Puffy clouds, each a handful of squashed balls: 30 lit by the sun at High (\`litClouds\`), 16 plain ones below. */
function createClouds(seed: number, lit: boolean): THREE.Mesh {
  const random = seeded(seed);
  if (!lit) return createPlainClouds(random);
  const puffs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 30; i++) {
    const angle = random() * Math.PI * 2;
    const far = 260 + random() * 380;
    const [cx, cy, cz] = [Math.cos(angle) * far, 120 + random() * 80, Math.sin(angle) * far];
    const size = 14 + random() * 16;
    for (let k = 0; k < 8; k++) {
      const r = size * (0.5 + random() * 0.5);
      const puff = new THREE.IcosahedronGeometry(r, 4);
      puff.scale(1, 0.62, 1);
      puff.translate(cx + (k - 3.5) * size * 0.45 + random() * 6, cy + random() * size * 0.3, cz + (random() - 0.5) * size);
      puffs.push(puff);
    }
  }
  const mesh = new THREE.Mesh(
    mergeGeometries(puffs),
    // Lit by the sun, so each puff has a bright top and a soft gray underside.
    litMaterial({ color: 0xffffff, emissive: 0x8d98a6, roughness: 1, fog: false }),
  );
  for (const g of puffs) g.dispose();
  return mesh;
}

function createPlainClouds(random: () => number): THREE.Mesh {
  const puffs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const angle = random() * Math.PI * 2;
    const far = 260 + random() * 380;
    const [cx, cy, cz] = [Math.cos(angle) * far, 120 + random() * 80, Math.sin(angle) * far];
    const size = 14 + random() * 16;
    for (let k = 0; k < 6; k++) {
      const r = size * (0.5 + random() * 0.5);
      const puff = new THREE.IcosahedronGeometry(r, 2);
      puff.scale(1, 0.62, 1);
      puff.translate(cx + (k - 2.5) * size * 0.55 + random() * 6, cy + random() * size * 0.3, cz + (random() - 0.5) * size);
      puffs.push(puff);
    }
  }
  const mesh = new THREE.Mesh(
    mergeGeometries(puffs),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xdde4ec, fog: false }),
  );
  for (const g of puffs) g.dispose();
  return mesh;
}

export interface World {
  group: THREE.Group;
  mood: Mood;
  /**
   * The Forest's nightfall: `dark` from 0 (day) to 1 (night), `sunset` how orange the sky is (see
   * nightfall.ts). Fades the sky, the light, the clouds and the fog in `scene`. Call it every frame.
   */
  night(dark: number, sunset: number, scene: THREE.Scene): void;
  /**
   * Thins the fog for a view from up high, from 0 (on the ground) to 1 (on the giant pigeon), so you
   * can see where things are. Call it before `night` and `follow`.
   */
  rise(high: number, scene: THREE.Scene): void;
  /**
   * What people in disguise have turned into (see disguise.ts), drawn with the same shapes, colors and
   * shadows as the real ones here. Garden gnomes aren't the map's, so the client draws those. Call it before `follow`.
   */
  setProps(props: readonly Prop[]): void;
  /**
   * Keeps the sun's shadows, the high-poly squares (see squares.ts) and the fine ground (see hillside.ts) around
   * the player, at (x, z) and `y` up. With a camera, the ground it can't see isn't drawn.
   */
  follow(x: number, z: number, y?: number, camera?: THREE.Camera): void;
  /** How far the ground is drawn above where it really is, or below if it's less than 0, for standing things on it (see bumps.ts). */
  bump(x: number, z: number): number;
  /** The most it could be drawn above it round there, for keeping flat things clear of it. */
  bumpMost(x: number, z: number): number;
  /**
   * The most it's drawn above it right there, wherever you stand, so something laid along the ground once
   * stays on top as you come closer. It counts how coarsely a hill's folds are drawn too, not only the rough ground.
   */
  over(x: number, z: number): number;
  /** How far the ground is drawn above (or below, less than 0) where it really is up close, wherever you stand: what something painted on it lies on. */
  lies(x: number, z: number): number;
  /** How a rock's drawn up close, for painting on it. */
  rockOf(box: Box): RockLook;
  /** Says how finely everything those two go by is drawn. Whatever's painted on it needs laying again when this changes. */
  readonly painted: string;
  /** How finely the ground's drawn now. Anything laid along it with `over` goes by this, so it needs laying again when it changes. */
  readonly fineness: Fineness | null;
  update(time: number): void;
  /** Takes something a rocket destroyed off the map, by its id (see smash.ts), for good. Trees go by `setTree`. It's cheap: nothing's built again. */
  remove(id: number): void;
  /**
   * Tips one of the map's trees, by its place among them, `angle` from upright toward `way` (a yaw), scorched or not; or takes it away with null.
   * It shows from the next `follow`.
   */
  setTree(index: number, pose: { way: number; angle: number } | null): void;
  /** Takes the trim off a building where rockets hit it (`spots`, see cracks.ts), by its place among the boxes the map was built with. At Low there isn't any. */
  strip(index: number, spots: string): void;
  /** Where one of them stood when the map was built: its foot, its turn and its size. */
  treeSpot(index: number): THREE.Matrix4;
  /** Light from the whole sky, for shiny things to reflect. Free it when the map goes. */
  environment(renderer: THREE.WebGLRenderer): THREE.Texture;
  /**
   * Draws at this rung of the quality ladder (see quality.ts), straight away. Shadows, the sky
   * and the clouds follow it either way; grass, wind and the sea's extras only come back on if
   * the map was built with them, and otherwise wait for the next map.
   */
  setRung(rung: number): void;
}

/** How high a tree's stump is, for its size, and what a rocket leaves its leaves like. */
export const STUMP = 0.3;
const SCORCHED_LEAVES = 0x33261a;

/** An office block's trim that can come off where a rocket hits it, and how many pieces go at least, wherever that is. */
const LOOSE: ReadonlySet<Prop3D> = new Set<Prop3D>(['ledgeBlock', 'copingStone', 'officeWindow', 'drainpipe']);
const LOOSE_LEAST = 2;
/** What can have bits missing from anywhere on it instead, as there's only one of each on a building (see bites.ts). */
const BITTEN: ReadonlySet<Prop3D> = new Set<Prop3D>(['houseWalls', 'houseRoof', 'cabinWalls', 'cabinRoof', 'hutTrim']);

/** Neon: how wide a crate's glowing edges are, how long each piece of a building's is, how sharp one of a rock's has to be to be lit, in degrees, and how much leaves glow. */
const CRATE_EDGE = 0.05;
const EDGE_PIECE = 1.3;
const ROCK_EDGES = 36;
const LEAVES_LIT = 0.55;
/** How much further round a hit a building's edges are broken than its other trim is missing. */
const EDGES_BREAK = 1.7;

/** From up on the giant pigeon the fog reaches this far, on a map where it's closer (see `rise`). */
const FOG_HIGH = 300;

/**
 * How far apart the corners of a hilly square map's ground are. Roads and lawns are cut to match. Rises are gentler, so theirs can be
 * further apart, and the City's streets and blocks fit this exactly.
 */
const GROUND_CELL = 2;
/** On Neon, how many squares across a level piece of ground has to be to be drawn as one fan. */
const FAN = 10;
const RISE_CELL = 2.5;
/**
 * On a map with rises, what's laid on the ground hides what's under it all but this far in from its edges, where the two
 * overlap so there's no crack between them.
 */
const LAP = 0.05;
/**
 * And what's on top is nudged this many of the depth buffer's own steps toward you, and the land past the map's edge away from you,
 * so that however far off they are nothing flickers through what lies on it.
 */
const NUDGE = { base: 2, lawn: -1, sand: -1, path: -1, road: -2, sidewalk: -2, paint: -4 };
/** How high the paint on a road is over it, and how far down the low wall round the map goes into the ground. */
const PAINT_RAISE = 0.016;
const EDGE_DEEP = 0.05;
/** How long each of that wall's stones is. */
const EDGE_STONE = 3;

const STRIP_LOOKS = ['road', 'sidewalk', 'lawn', 'sand', 'path'] as const;

/**
 * Builds the map, with as much as this rung of the quality ladder has (see quality.ts). The
 * textures' size is set before this, with \`setTextureScale\`.
 */
export function createWorld(arena: Arena, rung: number): World {
  const built = (step: Parameters<typeof has>[1]) => has(rung, step);
  const world = new THREE.Group();
  const mood = MOODS[arena.kind];
  const random = seeded(arena.seed + 11);
  const pick = <T>(list: readonly T[], n: number) => list[n % list.length]!;
  setSkyline(arena);
  /** Everything that's only on the Neon map, and its glowing edges, which are added up as things are drawn. */
  const neon = arena.kind === 'neon' ? createNeonLook(arena) : null;
  const bars = new Bars();
  rimLight.value.set(neon ? NEON.rim : 0);
  /** A glowing line on something that's being drawn: lifted and tipped along with it (see `lift` and `tip`). */
  const glow = (from: Vec, to: Vec, wide: number, tint: number, id = thing) => {
    const at = (spot: Vec): Vec => {
      const v = new THREE.Vector3(...spot);
      if (tip) v.applyMatrix4(tip);
      return [v.x, v.y + lift, v.z];
    };
    bars.add(at(from), at(to), wide, tint, id);
  };

  // Each sky is made the first time it's needed (see setRung).
  let hdSky: THREE.Mesh | null = null;
  let plainSky: THREE.Group | null = null;
  /**
   * Map pieces, with how close you must be for each to be drawn. Anything solid goes out to the
   * fog, where it's fully hidden anyway, so cover never vanishes, even through the scope.
   */
  const parts: { mesh: THREE.Mesh; x: number; z: number; r: number; range: number; solid: boolean }[] = [];
  const addPart = (mesh: THREE.Mesh, range = mood.fogFar + 8) => {
    let sphere: THREE.Sphere;
    if (mesh instanceof THREE.InstancedMesh) {
      mesh.computeBoundingSphere();
      sphere = mesh.boundingSphere!;
    } else {
      mesh.geometry.computeBoundingSphere();
      sphere = mesh.geometry.boundingSphere!;
    }
    parts.push({ mesh, x: sphere.center.x, z: sphere.center.z, r: sphere.radius, range, solid: range === mood.fogFar + 8 });
    world.add(mesh);
  };
  const toSun = neon ? neonLight(arena.strip!) : TO_SUN;
  // Made in setRung.
  let clouds: THREE.Mesh | null = null;
  let cloudsLit = false;

  // --- The ground ---
  const height = (x: number, z: number) => groundAt(arena, x, z);
  /** Lifts a flat, lying-down shape's corners up to the ground, hills and all. */
  const raised = (geometry: THREE.BufferGeometry) => {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + height(position.getX(i), position.getZ(i)));
    geometry.computeVertexNormals();
    return geometry;
  };
  /** The ground on a map with hills: the plain mesh, which is all there is at Low, and the one with fine detail on the big hills. */
  let plainGround: THREE.Mesh | null = null;
  let hillside: Hillside | null = null;
  /** How high it's drawn, which between its corners isn't quite where it is. */
  let drawnHeight = height;
  /** How far the plain mesh is above the real ground, in the folds its corners are too far apart to follow. */
  let plainOver = (_x: number, _z: number): number => 0;
  let makeHillside: (() => Hillside) | null = null;
  /**
   * The ground on a map with hills: raised over them, with its corners colored so a big hill reads from
   * far off. Its steep sides are bare earth, its ridges catch the light, and its gullies are shaded.
   * Its surface repeats every `wide` units, which is `repeat` times across the shape.
   */
  const hilly = (geometry: THREE.BufferGeometry, surface: SurfaceName, base: number, repeat: number, wide: number) => {
    raised(geometry);
    const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
    const drawn = (drawnHeight = drawnAt(geometry));
    plainOver = (x, z) => Math.max(0, drawn(x, z) - height(x, z));
    const earth = new THREE.Color(HILL_LOOK.earth[arena.kind === 'forest' ? 'forest' : 'island']);
    const under = new THREE.Color(base);
    earth.setRGB(earth.r / under.r, earth.g / under.g, earth.b / under.b);
    /** The color at (x, z), `y` up on ground this steep, and how light it is. */
    const look = (x: number, y: number, z: number, steep: number): [number, number, number, number] => {
      const dug = dugAt(arena, x, z);
      if (y <= 0 && dug <= 0) return [1, 1, 1, 1];
      const d = HILL_LOOK.round;
      const fold = y - (height(x + d, z) + height(x - d, z) + height(x, z + d) + height(x, z - d)) / 4;
      const light = 1 + THREE.MathUtils.clamp(fold * HILL_LOOK.fold, -0.35, 0.3);
      const patchy = 0.06 * (Math.sin(x * 0.9 + z * 0.4) + Math.sin(z * 0.7 - x * 0.5));
      const [from, all] = dug > 1 ? HILL_LOOK.dugBare : HILL_LOOK.bare;
      const bare = THREE.MathUtils.smoothstep(steep + patchy, from, all) * 0.85;
      const mossy = THREE.MathUtils.smoothstep(dug, ...HILL_LOOK.mossy);
      const part = (c: number, moss: number) => (1 + (moss - 1) * mossy + (c - 1 - (moss - 1) * mossy) * bare) * light;
      const [red, green, blue] = HILL_LOOK.moss;
      return [part(earth.r, red), part(earth.g, green), part(earth.b, blue), light];
    };
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const up = normal.getY(i);
      colors.set(look(position.getX(i), position.getY(i), position.getZ(i), Math.sqrt(Math.max(0, 1 - up * up)) / up).slice(0, 3), i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = (times: number) => {
      const made = seenThroughFog(surfaceMaterial(surface, { repeat: times }));
      made.color.set(base);
      return made;
    };
    plainGround = new THREE.Mesh(geometry, material(repeat));
    plainGround.receiveShadow = true;
    world.add(plainGround);
    // Without big hills there's no fine detail to draw, so the plain mesh is all there is at every level.
    if (arena.hills.some((hill) => hill.big)) makeHillside = () => createHillside(arena, material(1), { wide, color: (x, z) => look(x, height(x, z), z, steepAt(arena, x, z)) });
  };
  /**
   * Neon's ground: raised over its mountains and into its canyon, with no fine detail at any level, as it's all flat faces. It's in
   * chunks, so what's behind you isn't drawn, and wherever a big square of it is level it's only a fan of triangles that meets its neighbors corner for corner.
   */
  function foldedGround(sheet: THREE.PlaneGeometry) {
    raised(sheet);
    const drawn = (drawnHeight = drawnAt(sheet));
    plainOver = (x, z) => Math.max(0, drawn(x, z) - height(x, z));
    const position = sheet.getAttribute('position');
    const across = (HALF * 2) / GROUND_CELL;
    const corner = (i: number, k: number) => k * (across + 1) + i;
    const hidden = buriedAt(0)!;
    const wide = FAN;
    const chunks = new Map<string, number[]>();
    for (let k = 0; k < across; k += wide) for (let i = 0; i < across; i += wide) {
      const key = chunkOf(position.getX(corner(i, k)) + 1, position.getZ(corner(i, k)) + 1);
      let index = chunks.get(key);
      if (!index) chunks.set(key, (index = []));
      let level = true;
      for (let b = k; level && b <= k + wide; b++) for (let a = i; level && a <= i + wide; a++) level = position.getY(corner(a, b)) === 0;
      const buried = (a: number, b: number) => hidden(position.getX(corner(a, b)), position.getZ(corner(a, b)));
      let [all, some] = [true, false];
      for (let b = k; b < k + wide; b++) for (let a = i; a < i + wide; a++) {
        if (buried(a, b)) some = true;
        else all = false;
      }
      if (all) continue;
      if (level && !some) {
        const rim: number[] = [];
        for (let n = 0; n < wide; n++) rim.push(corner(i, k + n));
        for (let n = 0; n < wide; n++) rim.push(corner(i + n, k + wide));
        for (let n = 0; n < wide; n++) rim.push(corner(i + wide, k + wide - n));
        for (let n = 0; n < wide; n++) rim.push(corner(i + wide - n, k));
        rim.forEach((at, n) => index.push(corner(i + wide / 2, k + wide / 2), at, rim[(n + 1) % rim.length]!));
      } else for (let b = k; b < k + wide; b++) for (let a = i; a < i + wide; a++) {
        if (!buried(a, b)) index.push(corner(a, b), corner(a, b + 1), corner(a + 1, b), corner(a, b + 1), corner(a + 1, b + 1), corner(a + 1, b));
      }
    }
    const material = neon!.follows(floorMaterial('land', mood.fogFar));
    for (const index of chunks.values()) {
      // Each chunk has only its own corners, so it knows how big it is.
      const corners = [...new Set(index)];
      const place = new Map(corners.map((at, n) => [at, n]));
      const geometry = new THREE.BufferGeometry();
      for (const name of ['position', 'normal'] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(corners.flatMap((at) => [0, 1, 2].map((n) => sheet.getAttribute(name).getComponent(at, n))), 3));
      geometry.setIndex(index.map((at) => place.get(at)!));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.name = 'neon ground';
      addPart(mesh);
    }
    creaseLines(arena, bars, drawn);
  }
  /** A map with rises instead of hills: nearly all of it is under a road, a sidewalk or a lawn. */
  const rises = !!RISES[arena.kind] && arena.hills.length > 0;
  /** And Neon's strip is on flat ground, which it hides in the same way. */
  const covers = rises || !!neon;
  const cell = rises ? RISE_CELL : GROUND_CELL;
  /** Tells whether a whole square of the ground's mesh is under a marking higher than `y`, on a map with rises. Most of it is, and it's a lot to draw for nothing. */
  const buriedAt = (y: number): ((x: number, z: number) => boolean) | undefined => {
    if (!covers) return undefined;
    const over = arena.strips.filter((s) => raiseOf(arena, s) > y);
    return (x, z) => over.some((s) => x >= s.x0 + LAP && x + cell <= s.x1 - LAP && z >= s.z0 + LAP && z + cell <= s.z1 - LAP);
  };
  const nudged = <M extends THREE.Material>(material: M, by: number): M => {
    if (covers) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: by });
    return material;
  };
  const far = 700;
  let water: THREE.Mesh | null = null;
  let waterNormals: THREE.Texture | null = null;
  let foam: THREE.Mesh | null = null;
  let foamMap: THREE.Texture | null = null;
  /** How strong the sea's second ripples are: 0.6, or 0 once they're switched off. */
  const ripples = { value: 0.6 };
  const wind: Wind = { time: { value: 0 }, strength: { value: 1 } };
  const clock = wind.time;
  const baseGrass = arena.kind === 'suburbs' || arena.kind === 'forest';
  const groundSurface = { base: baseGrass ? 'grass' : 'dirt', road: 'asphalt', sidewalk: 'paving', lawn: 'grass', sand: 'sand', path: 'gravel' } as const;
  if (arena.round) {
    waterNormals = painted.waves();
    waterNormals.repeat.set(90, 90);
    water = new THREE.Mesh(
      new THREE.PlaneGeometry(far * 2, far * 2).rotateX(-Math.PI / 2),
      litMaterial({
        color: 0x1d84bd, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.9,
        normalMap: waterNormals, normalScale: new THREE.Vector2(0.45, 0.45),
      }),
    );
    // High: a second, smaller set of ripples drifts across the first, so the sea never looks tiled.
    const waterMaterial = water.material as THREE.MeshStandardMaterial;
    const before = waterMaterial.onBeforeCompile;
    if (built('sea')) waterMaterial.onBeforeCompile = (shader, renderer) => {
      before.call(waterMaterial, shader, renderer);
      shader.uniforms.uWaveTime = clock;
      shader.uniforms.uRipples = ripples;
      shader.fragmentShader = 'uniform float uWaveTime;\nuniform float uRipples;\n' + shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          `vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
          vec3 mapN2 = texture2D( normalMap, vNormalMapUv * 2.3 + vec2( uWaveTime * -0.007, uWaveTime * 0.005 ) ).xyz * 2.0 - 1.0;
          mapN = normalize( vec3( mapN.xy + mapN2.xy * uRipples, mix( mapN.z, mapN.z * mapN2.z, uRipples / 0.6 ) ) );`,
        ),
      );
    };
    if (built('sea')) waterMaterial.customProgramCacheKey = () => 'hd-water';
    water.position.y = -0.6;
    water.receiveShadow = true;
    world.add(water);
    // High: white foam where the waves meet the sand, washing in and out.
    if (built('sea')) {
      foamMap = painted.foam();
      const inner = SHORE + 9;
      const outer = SHORE + 16;
      const around = 360;
      const ring = new THREE.RingGeometry(inner, outer, around, 1);
      const uv = ring.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((k % (around + 1)) / around) * 70, Math.floor(k / (around + 1)));
      foam = new THREE.Mesh(
        ring.rotateX(-Math.PI / 2),
        litMaterial({ color: 0xffffff, alphaMap: foamMap, transparent: true, depthWrite: false, roughness: 0.9 }),
      );
      foam.position.y = -0.56;
      foam.renderOrder = 1;
      world.add(foam);
    }
    // Round ground has 0 to 1 texture coordinates, so it needs its own, repeated copies.
    const disc = (radius: number, y: number, color: number, surface: SurfaceName, repeat: number, wet?: readonly [number, number]) => {
      const material = surfaceMaterial(surface, { tint: false, repeat, wet });
      material.color.set(color);
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 160).rotateX(-Math.PI / 2), material);
      mesh.position.y = y;
      mesh.receiveShadow = true;
      world.add(mesh);
    };
    disc(SHORE + 10, -0.25, 0xd9c58e, 'sand', 62, WET_SAND);
    disc(SHORE + 4, -0.02, 0xead8a4, 'sand', 62, WET_SAND);
    if (arena.hills.length === 0) disc(INLAND, 0, 0x7fb85a, 'grass', 54);
    else {
      // The grass is a disc of rings, raised over the hills.
      hilly(new THREE.RingGeometry(0.01, INLAND, 300, 92).rotateX(-Math.PI / 2), 'grass', 0x7fb85a, 54, (INLAND * 2) / 54);
    }
  }
  const ground = {
    base: new Faces(), road: new Faces(), sidewalk: new Faces(), lawn: new Faces(), sand: new Faces(), path: new Faces(),
    paint: new Faces(),
  };
  if (!arena.round) {
    ground.base.setColor(neon ? 0xffffff : mood.ground);
    const spread = baseGrass ? 6 : 5;
    if (arena.deepest < 0) {
      // The flat ground stops just inside the map's edge, which nothing's dug out of, or it would be a lid on the valleys.
      const hole = HALF - 1;
      ground.base.top(-far, far, -0.02, hole, far, spread);
      ground.base.top(-far, far, -0.02, -far, -hole, spread);
      ground.base.top(hole, far, -0.02, -hole, hole, spread);
      ground.base.top(-far, -hole, -0.02, -hole, hole, spread);
    } else ground.base.top(-far, far, -0.02, -far, far, spread);
    if (arena.hills.length > 0) {
      // The map itself is a grid raised over the hills, on top of the flat ground round it.
      const sheet = new THREE.PlaneGeometry(HALF * 2, HALF * 2, (HALF * 2) / cell, (HALF * 2) / cell);
      if (neon) foldedGround(sheet.rotateX(-Math.PI / 2));
      else hilly(sheet.rotateX(-Math.PI / 2), groundSurface.base, mood.ground, (HALF * 2) / (baseGrass ? 6 : 5), baseGrass ? 6 : 5);
      const hidden = buriedAt(0);
      if (hidden && !neon) {
        const index = sheet.getIndex()!.array;
        const position = sheet.getAttribute('position');
        // Each square of it is six corners in a row, and the first of those is the one nearest the map's first corner.
        const shown: number[] = [];
        for (let i = 0; i < index.length; i += 6) if (!hidden(position.getX(index[i]!), position.getZ(index[i]!))) shown.push(...index.slice(i, i + 6));
        sheet.setIndex(shown);
      }
    }
  }
  const STRIPS = { road: 0x5a5d62, sidewalk: 0xbdb8ad, lawn: 0x6fa84f, sand: 0xe3cf98, path: 0xa8946f };
  const tile = { road: 8, sidewalk: 4, lawn: 6, sand: 6, path: 4 };
  for (const s of arena.strips) {
    ground[s.look].setColor(STRIPS[s.look], 0.95 + random() * 0.1);
    // Where a road crosses others that are a hair higher, it stops at the edge of each and goes on past it, or the two would flicker from high up.
    const across = covers && s.look === 'road' ? arena.strips.filter((o) => o.look === 'road' && raiseOf(arena, o) > raiseOf(arena, s) && o.z0 < s.z1 && o.z1 > s.z0).sort((a, b) => a.x0 - b.x0) : [];
    let from = s.x0;
    for (const to of [...across, null]) {
      mark(ground[s.look], from, to ? to.x0 + LAP : s.x1, raiseOf(arena, s), s.z0, s.z1, tile[s.look], s.x0);
      if (to) from = to.x1 - LAP;
    }
  }
  /** Lays a marking over the ground. Its surface repeats every `tile` units from `start`. */
  function mark(faces: Faces, x0: number, x1: number, y: number, z0: number, z1: number, tile = 0, start = x0) {
    if (neon) {
      // All of its strip is on flat ground, so it's in big pieces, cut across where the chunks meet.
      const alongX = x1 - x0 > z1 - z0;
      const [start, end] = alongX ? [x0, x1] : [z0, z1];
      for (let a = start; a < end;) {
        const b = Math.min(end, (Math.floor((a + HALF) / CHUNK) + 1) * CHUNK - HALF);
        if (alongX) faces.top(a, b, y, z0, z1, tile);
        else faces.top(x0, x1, y, a, b, tile);
        a = b;
      }
      return;
    }
    if (arena.hills.length > 0) faces.draped(x0, x1, y, z0, z1, tile || 1, drawnHeight, cell, start, buriedAt(y));
    else faces.top(x0, x1, y, z0, z1, tile);
  }
  // Dashes down the middle of the roads.
  ground.paint.setColor(0xf2d24b);
  if (neon) streetLines(arena, bars, (x, z) => raiseAt(arena, x, z));
  else for (const s of arena.strips) {
    if (s.look !== 'road') continue;
    const alongX = s.x1 - s.x0 > s.z1 - s.z0;
    const mid = alongX ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2;
    for (let at = -HALF; at < HALF; at += 6) {
      const y = raiseOf(arena, s) + PAINT_RAISE;
      if (alongX) mark(ground.paint, at, at + 3, y, mid - 0.12, mid + 0.12);
      else mark(ground.paint, mid - 0.12, mid + 0.12, y, at, at + 3);
    }
  }
  /** The low wall around the edge, so it's clear where the map ends: its four sides, and how each follows the ground. */
  const edges = arena.round ? [] : ([[-HALF - 1, HALF + 1, HALF, HALF + 1], [-HALF - 1, HALF + 1, -HALF - 1, -HALF], [HALF, HALF + 1, -HALF, HALF], [-HALF - 1, -HALF, -HALF, HALF]] as const)
    .map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, run: arena.hills.length > 0 ? runOn(height, { x0, x1, z0, z1 }, 1.1) : null }));
  ground.paint.setColor(neon ? NEON.stone : 0xb8b2a6);
  for (const edge of edges) alongGround(edge, (x0, x1, z0, z1) => ground.paint.box(x0, x1, -EDGE_DEEP, 1.1, z0, z1));
  // A line along the inside of its top.
  if (neon) for (const s of [-1, 1]) for (let at = -HALF; at < HALF; at += CHUNK) {
    glow([at, 1.1, s * HALF], [at + CHUNK, 1.1, s * HALF], 0.08, NEON.curb, -1);
    glow([s * HALF, 1.1, at], [s * HALF, 1.1, at + CHUNK], 0.08, NEON.curb, -1);
  }
  for (const kind of ['base', ...STRIP_LOOKS] as const) {
    if (ground[kind].empty) continue;
    const floor: NeonFloor = kind === 'road' || kind === 'sidewalk' ? kind : 'land';
    for (const mesh of ground[kind].meshes(nudged(neon ? neon.follows(floorMaterial(floor, mood.fogFar)) : surfaceMaterial(groundSurface[kind]), NUDGE[kind]))) {
      mesh.castShadow = false;
      addPart(mesh);
    }
  }
  if (!ground.paint.empty) {
    for (const paint of ground.paint.meshes(nudged(clayMaterial(), NUDGE.paint), { rough: 0.7, stuff: 'stone' })) {
      paint.castShadow = false;
      addPart(paint);
    }
  }

  // --- High-poly things, by the square (see squares.ts) ---
  /** Only made when the map is built with them. At Low the map is just the simple one, as in Bonk Royale. */
  const squares = built('models') ? createSquares(world) : null;
  const place = new THREE.Object3D();
  const stampColor = new THREE.Color();
  const stamps = new Map<string, Stamp>();
  /** Things that cast a shadow of their own: the ones that take a simple thing's place. */
  const CASTS = /^(crate|fence|fencePiece|bench|log|duck|trashcan|car|rock\d|airCon|cabinWalls|footStone|footBoard|neonCube|neonWall|neonPyramid)$/;
  const stampOf = (name: Prop3D): Stamp => {
    let stamp = stamps.get(name);
    if (!stamp) {
      const [full, lighter, casts] = [propShape(name, true), propShape(name, false), CASTS.test(name)];
      stamps.set(name, (stamp = { shape: { full: casts ? withShadow(full, lighter) : full, lighter }, material: BITTEN.has(name) ? bittenMaterial() : mapMaterial(), casts }));
    }
    return stamp;
  };
  /** How to take each thing a rocket could destroy off the map: every piece of it, simple and high-poly, by its id. Nothing's built again: its corners all go to one spot, or its copies shrink to nothing. */
  const removes = new Map<number, Remove[]>();
  /** And the loose trim on each office block: where each piece is, and how to take it off. */
  const loose = new Map<number, { at: Vec; remove: Remove | null }[]>();
  /** The one that's being drawn, or null. */
  let trimming: { at: Vec; remove: Remove | null }[] | null = null;
  const bites = squares && createBites(arena);
  const onRemove = (id: number, remove: Remove | undefined) => {
    if (id < 0 || !remove) return;
    const list = removes.get(id);
    if (list) list.push(remove);
    else removes.set(id, [remove]);
  };
  /** For some of a merged mesh's corners. */
  const collapse = (geometry: THREE.BufferGeometry, from: number, corners: number): Remove => () => {
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const [x, y, z] = [position.getX(from), position.getY(from), position.getZ(from)];
    for (let i = from; i < from + corners; i++) position.setXYZ(i, x, y, z);
    position.addUpdateRange(from * 3, corners * 3);
    position.needsUpdate = true;
  };
  /** For one of a mesh's copies, where nothing takes turns with it. */
  const shrinkCopy = ({ instanceMatrix }: THREE.InstancedMesh, copy: number): Remove => () => {
    shrink(instanceMatrix.array, copy);
    instanceMatrix.addUpdateRange(copy * 16, 16);
    instanceMatrix.needsUpdate = true;
  };
  /** Stands a high-poly thing on the map, lifted like everything else on a hill. `dye` is its own color, times `shade`. */
  function put(name: Prop3D, x: number, y: number, z: number, yaw = 0, dye = 0xffffff, shade = 1, size: Vec = [1, 1, 1]) {
    if (!squares) return;
    place.position.set(x, y + lift, z);
    place.rotation.set(0, yaw, 0);
    place.scale.set(...size);
    place.updateMatrix();
    if (tip) place.matrix.premultiply(tip);
    // By where it would be on flat ground, like the simple one it takes the place of: leaning can move it into the next square.
    const remove = squares.stand(name, stampOf(name), place.matrix, stampColor.set(dye).multiplyScalar(shade), squareOf(x, z));
    onRemove(thing, remove);
    if (trimming && LOOSE.has(name)) trimming.push({ at: [x, y + lift, z], remove });
  }
  /** Draws something simple that a high-poly one takes the place of up close. */
  function standIn(x: number, z: number, draw: () => void) {
    owner = squareOf(x, z);
    draw();
    owner = -1;
  }
  // Neon's is plain, with a glowing line on it.
  for (const { x0, x1, z0, z1, run } of neon ? [] : edges) {
    const alongX = x1 - x0 > z1 - z0;
    for (let at = -HALF; at < HALF; at += EDGE_STONE) {
      const [x, z] = alongX ? [at + EDGE_STONE / 2, (z0 + z1) / 2] : [(x0 + x1) / 2, at + EDGE_STONE / 2];
      const [dx, dz] = alongX ? [EDGE_STONE / 2, 0.5] : [0.5, EDGE_STONE / 2];
      const stone = { x0: x - dx, x1: x + dx, z0: z - dz, z1: z + dz };
      alongGround({ ...stone, run: run && runOn(height, stone, 1.1, EDGE_STONE) }, () => put('edgeStone', x, raiseUnder(arena, stone.x0, stone.x1, stone.z0, stone.z1)[0], z, alongX ? 0 : Math.PI / 2));
    }
  }

  // --- Everything solid ---
  const office = new Faces();
  const shops = new Faces();
  const siding = new Faces();
  const roofs = new Faces();
  const hedges = new Faces();
  const wood = new Faces();
  const plain = new Faces();
  const crates = new Faces();
  const carPaint = new Faces();
  const glass = new Faces();
  const lamps = new Faces();
  /** Neon's cubes, pyramids and low walls. */
  const slabs = new Faces();
  const rocks: THREE.BufferGeometry[] = [];
  const logs: THREE.BufferGeometry[] = [];
  const smooth: THREE.BufferGeometry[] = [];
  const tires: THREE.BufferGeometry[] = [];
  /** Where each hedge is (or each piece of one on a slope), how long it is, and its shade: they're dressed in leaves along with the trees. */
  const hedgeSpots: { at: THREE.Matrix4; square: number; long: number; shade: number; id: number }[] = [];
  const c = new THREE.Color();
  /** What crates are dyed: nothing but on Neon. */
  const crateDye = neon ? NEON.crate.body : 0xffffff;
  const shaded = (geometry: THREE.BufferGeometry, color: number, vary = 0) => {
    const count = geometry.getAttribute('position').count;
    const colors: number[] = [];
    for (let i = 0; i < count; i++) {
      // With \`vary\`, each face gets its own shade, so stone looks like stone.
      if (i % 3 === 0) c.set(color).multiplyScalar(1 - vary / 2 + random() * vary);
      colors.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.userData.owner = owner;
    geometry.userData.thing = thing;
    return geometry;
  };

  /** The turn of each rock, and each of its versions' surfaces that's been asked for. */
  const rockTurns = new Map<Box, number>();
  const rockReaches = new Map<string, RockLook['reach']>();
  const finely = () => !!squares && has(now, 'models');
  function rockOf(box: Box): RockLook {
    const key = finely() ? `rock${box.tint % ROCK_SHAPES}` : `${box.tint}`;
    let reach = rockReaches.get(key);
    if (!reach) rockReaches.set(key, (reach = reachOf(finely() ? propShape(key as Prop3D, false) : lumpyRock(box.tint))));
    return { turn: rockTurns.get(box) ?? 0, reach };
  }
  for (const [index, b] of arena.boxes.entries()) {
    thing = rocketsFor(arena, { id: index, kind: 'box', index }) > 0 ? index : -1;
    // It's drawn as if on flat ground, then lifted to where it stands on the ground as it's drawn, and tipped if it leans. What follows the ground is tipped a step at a time (`alongGround`).
    const raise = raiseUnder(arena, b.x0, b.x1, b.z0, b.z1)[0];
    const y = b.run ? raise : (b.y ?? 0) + raise;
    const lists = [rocks, logs, smooth, tires];
    const before = lists.map((list) => list.length);
    if (b.lean) tip = tipTo({ ...b.lean, y });
    else lift = y;
    if (squares && b.look === 'building') loose.set(index, (trimming = []));
    drawBox({ ...b, h: b.run ? b.run.tall : b.h - (b.y ?? 0) }, b);
    trimming = null;
    const tipped = tip;
    lift = 0;
    tip = null;
    if (tipped) lists.forEach((list, i) => list.slice(before[i]).forEach((g) => g.applyMatrix4(tipped)));
    else if (y) lists.forEach((list, i) => list.slice(before[i]).forEach((g) => g.translate(0, y, 0)));
  }
  thing = -1;
  /** Draws something long: all at once on level ground, and otherwise each step of it on its own, tipped to follow the ground. */
  function alongGround({ x0, x1, z0, z1, run }: { x0: number; x1: number; z0: number; z1: number; run?: Run | null }, draw: (x0: number, x1: number, z0: number, z1: number) => void) {
    if (!run) return draw(x0, x1, z0, z1);
    const n = run.feet.length - 1;
    const [start, each] = run.alongX ? [x0, (x1 - x0) / n] : [z0, (z1 - z0) / n];
    for (let i = 0; i < n; i++) {
      const [from, to] = [start + each * i, start + each * (i + 1)];
      tip = slopeTo(run.alongX, from, to, run.feet[i]!, run.feet[i + 1]!);
      if (run.alongX) draw(from, to, z0, z1);
      else draw(x0, x1, from, to);
      tip = null;
    }
  }
  /** Draws `b`, which is what `box` would be on flat ground. */
  function drawBox(b: Box, box: Box) {
    const { x0, x1, z0, z1, h } = b;
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const alongX = x1 - x0 > z1 - z0;
    switch (b.look) {
      case 'building': {
        office.setColor(neon ? pick(NEON.buildings, b.tint) : pick(BUILDING, b.tint), neon ? 0.85 + (b.tint % 7) * 0.05 : 1);
        office.sides(x0, x1, 3.5, h, z0, z1, 7, neon ? firstTile(b) : 0);
        shops.setColor(neon ? pick(NEON.buildings, b.tint + 1) : 0xe8e4dc, 0.85 + (b.tint % 4) * 0.05);
        shops.sides(x0, x1, 0, 3.5, z0, z1, 7, neon ? firstTile(b) : 0);
        plain.setColor(neon ? NEON.stone : pick(BUILDING, b.tint + 3), 0.8);
        plain.box(x0 - 0.3, x1 + 0.3, 3.3, 3.7, z0 - 0.3, z1 + 0.3);
        plain.setColor(neon ? 0x1a1430 : 0x8f8f8a);
        plain.top(x0, x1, h, z0, z1);
        plain.setColor(neon ? NEON.stone : 0xd6d0c4);
        plain.sides(x0 - 0.2, x1 + 0.2, h - 0.6, h + 0.5, z0 - 0.2, z1 + 0.2);
        if (b.tint % 3 === 0) {
          // An air conditioner, with a rubber duck that somebody left up there.
          standIn(mx, mz, () => {
            plain.setColor(0x8f969c);
            plain.box(mx - 1.5, mx + 1.5, h, h + 1.6, mz - 1.2, mz + 1.2);
          });
          put('airCon', mx, h, mz);
          if (b.tint % 2 === 0) duck(mx, h + 1.6, mz, 1.4, b.tint);
        }
        drawFoundation(b);
        if (neon) edgeBuilding(b, arena.boxes.indexOf(box));
        if (squares) dressBuilding(b);
        break;
      }
      case 'house': {
        const wallTop = h;
        siding.setColor(pick(HOUSE, b.tint));
        siding.sides(x0, x1, 0, wallTop, z0, z1, 3.4);
        roofs.setColor(pick(ROOF, b.tint));
        roofs.roof(b, wallTop, ROOFS.house!.rise, ROOFS.house!.overhang);
        plain.setColor(0x6b4a32);
        plain.box(mx - 0.6, mx + 0.6, 0, 2.2, z0 - 0.08, z1 + 0.08);
        lamps.setColor(0xd9b23a);
        lamps.box(mx + 0.35, mx + 0.45, 1.0, 1.15, z1 + 0.08, z1 + 0.12);
        plain.setColor(0xf3f0e8);
        plain.box(x1 - 2.5, x1 - 1.5, wallTop, wallTop + 2.6, mz - 0.5, mz + 0.5);
        plain.setColor(0x4a4a4a);
        plain.top(x1 - 2.4, x1 - 1.6, wallTop + 2.61, mz - 0.4, mz + 0.4);
        drawFoundation(b);
        put('houseWalls', mx, 0, mz);
        // Its ridge runs the way `Faces.roof` draws it.
        const over = ROOFS.house!.overhang;
        put('houseRoof', mx, 0, mz, x1 + over - (x0 - over) >= z1 + over - (z0 - over) ? 0 : Math.PI / 2, pick(ROOF, b.tint), 0.8);
        break;
      }
      case 'cabin': {
        wood.setColor(0x9a6e48);
        wood.sides(x0, x1, 0, h, z0, z1, 2);
        standIn(mx, mz, () => logs.push(...[...Array(Math.floor(h / 0.55))].map((_, i) => {
          const y = 0.45 + i * 0.55;
          const geometries: THREE.BufferGeometry[] = [];
          for (const [along, length, cx, cz] of [[true, x1 - x0 + 0.5, mx, z0], [true, x1 - x0 + 0.5, mx, z1], [false, z1 - z0 + 0.5, x0, mz], [false, z1 - z0 + 0.5, x1, mz]] as const) {
            const log = new THREE.CylinderGeometry(0.2, 0.2, length, 8).rotateZ(Math.PI / 2);
            if (!along) log.rotateY(Math.PI / 2);
            geometries.push(shaded(unindexed(log.translate(cx, y, cz)), 0x6e4a2e, 0.15));
          }
          const wall = mergeGeometries(geometries);
          wall.userData.owner = owner;
          return wall;
        })));
        drawFoundation(b);
        put('cabinWalls', mx, 0, mz);
        put('cabinRoof', mx, 0, mz);
        roofs.setColor(0x4a5a46);
        roofs.roof(b, h, ROOFS.cabin!.rise, ROOFS.cabin!.overhang);
        plain.setColor(0x3b2a1c);
        plain.box(mx - 0.6, mx + 0.6, 0, 2.2, z0 - 0.25, z1 + 0.25);
        break;
      }
      case 'hut': {
        wood.setColor(0xd2a676);
        wood.sides(x0, x1, 0, h, z0, z1, 2);
        roofs.setColor(0xe0c27a);
        roofs.pyramid(x0 - ROOFS.hut!.overhang, x1 + ROOFS.hut!.overhang, z0 - ROOFS.hut!.overhang, z1 + ROOFS.hut!.overhang, h, h + ROOFS.hut!.rise, 1.2);
        plain.setColor(0x4a3423);
        plain.box(mx - 0.7, mx + 0.7, 0, 2.2, z0 - 0.08, z1 + 0.08);
        drawFoundation(b);
        put('hutTrim', mx, 0, mz);
        break;
      }
      case 'shed':
        wood.setColor(0xa8805a);
        wood.sides(x0, x1, 0, h, z0, z1, 2);
        plain.setColor(0x5a5f66);
        plain.box(x0 - 0.2, x1 + 0.2, h, h + 0.15, z0 - 0.2, z1 + 0.2);
        drawFoundation(b);
        put('shedTrim', mx, 0, mz);
        break;
      case 'crate':
        crates.setColor(crateDye, 0.85 + (b.tint % 10) / 40);
        standIn(mx, mz, () => crates.box(x0, x1, 0, h, z0, z1));
        put('crate', mx, 0, mz, 0, crateDye, 0.85 + (b.tint % 10) / 40);
        if (neon) for (const [from, to] of blockEdges(x0, x1, 0, h, z0, z1)) glow(from, to, CRATE_EDGE, NEON.crate.edge);
        break;
      case 'car':
        standIn(mx, mz, () => drawCar(b));
        put('car', mx, 0, mz, (alongX ? Math.PI / 2 : 0) + (b.tint % 2 ? 0 : Math.PI), pick(CAR, b.tint));
        // A glow along the foot of its sides.
        if (neon) for (const [from, to] of blockEdges(x0 + 0.12, x1 - 0.12, 0.34, 0.34, z0 + 0.12, z1 - 0.12).slice(0, 4)) glow(from, to, 0.05, pick(NEON.trims, b.tint >> 2));
        break;
      case 'cube':
      case 'wall': {
        const look = NEON[b.look];
        standIn(mx, mz, () => {
          slabs.setColor(look.body, 0.9 + (b.tint % 5) * 0.06);
          slabs.box(x0, x1, 0, h, z0, z1);
        });
        put(b.look === 'cube' ? 'neonCube' : 'neonWall', mx, 0, mz, b.look === 'wall' && !alongX ? Math.PI / 2 : 0, look.body, 0.9 + (b.tint % 5) * 0.06, b.look === 'wall' ? [Math.max(x1 - x0, z1 - z0), h, Math.min(x1 - x0, z1 - z0)] : [x1 - x0, h, z1 - z0]);
        for (const [from, to] of blockEdges(x0, x1, 0.03, h, z0, z1)) glow(from, to, 0.055, look.edge);
        break;
      }
      case 'pyramid': {
        const { rise } = ROOFS.pyramid!;
        standIn(mx, mz, () => {
          slabs.setColor(NEON.pyramid.body, 0.9 + (b.tint % 5) * 0.06);
          slabs.sides(x0, x1, 0, h, z0, z1);
          slabs.pyramid(x0, x1, z0, z1, h, h + rise);
        });
        drawFoundation(b);
        put('neonPyramid', mx, 0, mz, 0, NEON.pyramid.body, 0.9 + (b.tint % 5) * 0.06, [x1 - x0, 1, z1 - z0]);
        for (const [from, to] of blockEdges(x0, x1, h, h, z0, z1).slice(0, 4)) glow(from, to, 0.055, NEON.pyramid.edge);
        for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) glow([x, h, z], [mx, h + rise, mz], 0.055, NEON.pyramid.edge);
        break;
      }
      case 'fence':
        plain.setColor(0xefe9dc);
        alongGround(b, (px0, px1, pz0, pz1) => {
          const [px, pz] = [(px0 + px1) / 2, (pz0 + pz1) / 2];
          standIn(px, pz, () => plain.box(px0, px1, 0.15, h, pz0, pz1));
          if (b.run) put('fencePiece', px, 0, pz, alongX ? Math.PI / 2 : 0, 0xffffff, 1, [1, 1, (pz1 - pz0 > px1 - px0 ? pz1 - pz0 : px1 - px0) / FENCE_PIECE]);
          else put('fence', px, 0, pz, alongX ? Math.PI / 2 : 0);
        });
        break;
      case 'hedge': {
        const shade = 0.9 + random() * 0.2;
        hedges.setColor(0x3f7d3a, shade);
        alongGround(b, (px0, px1, pz0, pz1) => {
          const [px, pz] = [(px0 + px1) / 2, (pz0 + pz1) / 2];
          standIn(px, pz, () => {
            hedges.sides(px0, px1, 0, h, pz0, pz1, 1.5);
            hedges.top(px0, px1, h, pz0, pz1, 1.5);
          });
          const at = new THREE.Matrix4().makeRotationY(alongX ? 0 : Math.PI / 2).setPosition(px, lift, pz);
          if (tip) at.premultiply(tip);
          hedgeSpots.push({ at, square: squareOf(px, pz), long: alongX ? px1 - px0 : pz1 - pz0, shade, id: thing });
        });
        break;
      }
      case 'fountain':
        plain.setColor(0xd7d0c2);
        plain.box(x0, x1, 0, h, z0, z1);
        glass.setColor(0x4fb3d9);
        glass.top(x0 + 0.4, x1 - 0.4, h + 0.02, z0 + 0.4, z1 - 0.4);
        duck(mx, h + 0.05, mz, 0.9, b.tint);
        drawFoundation(b);
        put('fountainTrim', mx, 0, mz);
        break;
      case 'bench':
        standIn(mx, mz, () => {
          plain.setColor(0x8a5a36);
          plain.box(x0, x1, 0.4, h, z0, z1);
          plain.setColor(0x333333);
          plain.box(x0 + 0.1, x1 - 0.1, 0, 0.4, z0 + 0.2, z1 - 0.2);
        });
        put('bench', mx, 0, mz);
        break;
      case 'tower': {
        const radius = (x1 - x0) / 2;
        const stripes = 6;
        for (let i = 0; i < stripes; i++) {
          const y0 = (h / stripes) * i;
          const piece = new THREE.CylinderGeometry(radius * (1 - (i + 1) * 0.04), radius * (1 - i * 0.04), h / stripes, 24);
          piece.translate(mx, y0 + h / stripes / 2, mz);
          smooth.push(shaded(unindexed(piece), i % 2 ? 0xd8312a : 0xf5f2ea));
        }
        lamps.setColor(0xfff3a0);
        lamps.sides(mx - radius * 0.5, mx + radius * 0.5, h, h + 1.6, mz - radius * 0.5, mz + radius * 0.5);
        smooth.push(shaded(unindexed(new THREE.ConeGeometry(radius * 0.8, 1.4, 16).translate(mx, h + 2.3, mz)), 0xd8312a));
        drawFoundation(b);
        put('towerTrim', mx, 0, mz);
        break;
      }
      case 'rock': {
        const shape = lumpyRock(b.tint);
        const size: Vec = [(x1 - x0) / 1.6, h / 1.2, (z1 - z0) / 1.6];
        shape.scale(...size);
        const turn = random() * Math.PI;
        rockTurns.set(box, turn);
        shape.rotateY(turn);
        shape.translate(mx, h * 0.42, mz);
        const stone = neon ? NEON.rock.body : 0x8a8a86 + Math.floor(random() * 3) * 0x080808;
        if (neon) {
          // Folded, like the mountains, however close you are, with its sharpest edges lit.
          rocks.push(shaded(unindexed(shape), stone, 0.3));
          const edges = new THREE.EdgesGeometry(shape, ROCK_EDGES).getAttribute('position');
          const spot = (i: number): Vec => [edges.getX(i), edges.getY(i), edges.getZ(i)];
          for (let i = 0; i < edges.count; i += 2) if (Math.max(edges.getY(i), edges.getY(i + 1)) > 0) glow(spot(i), spot(i + 1), 0.035, NEON.rock.edge);
          break;
        }
        standIn(mx, mz, () => rocks.push(shaded(unindexed(shape), stone, 0.22)));
        put(`rock${b.tint % ROCK_SHAPES}` as Prop3D, mx, h * 0.42, mz, turn, stone, 1, size);
        break;
      }
      case 'log': {
        const length = Math.max(x1 - x0, z1 - z0);
        const shape = new THREE.CylinderGeometry(h / 2, h / 2, length, 12);
        shape.rotateZ(Math.PI / 2);
        if (!alongX) shape.rotateY(Math.PI / 2);
        shape.translate(mx, h / 2, mz);
        standIn(mx, mz, () => logs.push(shaded(unindexed(shape), 0x6e4a2e, 0.12)));
        put('log', mx, 0, mz, alongX ? 0 : Math.PI / 2);
        break;
      }
    }
  }

  /**
   * What a building stands on: courses of stone, or boards under a hut, down to a bit under
   * the ground all the way round (see `Box`), and something under its doorsteps. On flat ground there's only a hut's or a cabin's step.
   */
  function drawFoundation(b: Box) {
    const { x0, x1, z0, z1 } = b;
    const mx = (x0 + x1) / 2;
    const look = FOUNDATION[b.look]!;
    /** The ground from up here, where the walls start. */
    const under = (x: number, z: number) => height(x, z) + raiseAt(arena, x, z) - lift;
    if (look.step) for (const s of [-1, 1]) {
      const [out, wide] = [s > 0 ? z1 + 0.5 : z0 - 0.5, 0.8];
      put(look.step, mx, Math.min(0, Math.max(under(mx - wide, out), under(mx, out), under(mx + wide, out))), s > 0 ? z1 : z0, s > 0 ? 0 : Math.PI);
    }
    if (b.foot === undefined) return;
    const [w0, w1, d0, d1] = [x0 - look.out, x1 + look.out, z0 - look.out, z1 + look.out];
    const faces = look.piece === 'footStone' ? plain : wood;
    /** Stone under the steps at its doors, wherever the ground's lower than they are. */
    const holdUp = ({ at, wide, out }: Steps) => {
      for (const [cx, cz, long, yaw] of sidesOf(b)) {
        if (at !== 'shops' && (Math.abs(Math.cos(yaw)) < 0.5 || (at === 'front' && yaw !== 0))) continue;
        const doors = at === 'shops' ? shopsAlong(long) : 1;
        const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
        for (let i = 0; i < doors; i++) {
          const along = ((i + 0.5) / doors - 0.5) * long;
          const spot = (u: number, far: number) => [cx + u * cos + far * sin, cz - u * sin + far * cos] as const;
          const low = Math.min(...[-wide / 2, 0, wide / 2].flatMap((u) => [0, out / 2, out].map((far) => under(...spot(along + u, far))))) - FOOT_DEEP;
          const [x, z] = spot(along, out);
          if (low < 0) put('footStone', x, low / 2, z, yaw, look.color, 1, [wide, -low, out / 0.14]);
        }
      }
    };
    if (look.steps) holdUp(look.steps);
    const tile = 2;
    let n = b.tint;
    faces.setColor(look.color, look.gaps);
    faces.top(w0, w1, 0, d0, d1, tile);
    for (const [cx, cz, ax, az, long, yaw] of [
      [w0, d1, 1, 0, w1 - w0, 0], [w1, d0, -1, 0, w1 - w0, Math.PI], [w1, d1, 0, -1, d1 - d0, Math.PI / 2], [w0, d0, 0, 1, d1 - d0, -Math.PI / 2],
    ] as const) {
      /** A spot `along` this side, `y` up and `out` from its face. */
      const at = (along: number, y: number, out = 0) => [cx + ax * along + Math.sin(yaw) * out, y, cz + az * along + Math.cos(yaw) * out];
      const bottom = (along: number) => Math.min(0, under(cx + ax * along, cz + az * along) - FOOT_DEEP);
      // The whole face first, dark, for the gaps between the stones or boards to show.
      const pieces = Math.ceil(long / 0.5);
      faces.setColor(look.color, look.gaps);
      for (let i = 0; i < pieces; i++) {
        const [from, to] = [(i / pieces) * long, ((i + 1) / pieces) * long];
        faces.quad([at(from, bottom(from)), at(to, bottom(to)), at(to, 0), at(from, 0)], (to - from) / tile, -bottom(from) / tile);
      }
      const across = Math.round(long / look.wide);
      for (let row = 0; -row * look.high > b.foot! - lift; row++) {
        const top = -row * look.high;
        // Every other course starts with half a stone.
        const half = row % 2 ? 0.5 : 0;
        for (let i = 0; i < across + half * 2; i++) {
          const [from, to] = [Math.max(0, ((i - half) / across) * long) + GAP / 2, Math.min(long, ((i + 1 - half) / across) * long) - GAP / 2];
          const [low, next] = [Math.max(top - look.high + GAP, bottom(from)), Math.max(top - look.high + GAP, bottom(to))];
          const shade = 0.84 + (((n++) * 0.618034) % 1) * 0.3;
          if (Math.min(low, next) >= top) continue;
          const up = [Math.min(low, top), Math.min(next, top)] as const;
          const middle = at((from + to) / 2, (top + Math.min(...up)) / 2, look.stands);
          faces.setColor(look.color, shade);
          // By where the piece is, not the building: one across two squares is in both.
          standIn(middle[0]!, middle[2]!, () => faces.quad([at(from, up[0], look.stands), at(to, up[1], look.stands), at(to, top, look.stands), at(from, top, look.stands)], (to - from) / tile, (top - up[0]) / tile));
          put(look.piece, middle[0]!, middle[1]!, middle[2]!, yaw, look.color, shade, [to - from, top - Math.min(...up), 1]);
        }
      }
    }
  }

  /** The sides of a building: the middle of each, how long it is, and which way it faces. */
  function sidesOf({ x0, x1, z0, z1 }: Box) {
    return [
      [(x0 + x1) / 2, z1, x1 - x0, 0], [(x0 + x1) / 2, z0, x1 - x0, Math.PI], [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2], [x0, (z0 + z1) / 2, z1 - z0, -Math.PI / 2],
    ] as const;
  }
  /** How many shops there are along a wall: they're painted on tiles about 7 across. */
  function shopsAlong(long: number) {
    return Math.max(1, Math.round(long / 7));
  }

  /** An office block's high-poly trim: a frame on every painted window, shop fronts, drainpipes, and stones along its ledge and roof. */
  function dressBuilding(b: Box) {
    const { h } = b;
    const wall = neon ? NEON.stone : pick(BUILDING, b.tint);
    const [front, ledge, coping] = neon ? [NEON.stone, NEON.stone, NEON.stone] : [0xe8e4dc, pick(BUILDING, b.tint + 3), 0xd6d0c4];
    const rows = Math.max(1, Math.round((h - 3.5) / 7));
    const high = (h - 3.5) / rows;
    for (const [cx, cz, long, yaw] of sidesOf(b)) {
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      /** Along the wall from its middle, and out from it. */
      const on = (name: Prop3D, along: number, y: number, out: number, dye: number, shade: number, size?: Vec) =>
        put(name, cx + along * cos + out * sin, y, cz - along * sin + out * cos, yaw, dye, shade, size);
      // The windows are painted two by two on tiles about 7 across (see `Faces.sides` and `officeWall`).
      const tiles = shopsAlong(long);
      const wide = long / tiles;
      for (let i = 0; i < tiles; i++) {
        const left = -long / 2 + i * wide;
        on('shopTile', left + wide / 2, 0, 0, front, 0.85 + (b.tint % 4) * 0.05, [wide / 7, 1, 1]);
        for (let row = 0; row < rows; row++) {
          for (const u of [0.25, 0.75]) for (const v of [0.246, 0.746]) on('officeWindow', left + u * wide, 3.5 + (row + v) * high, 0, wall, 1, [wide / 7, high / 7, 1]);
        }
      }
      const blocks = Math.round(long / 1.15);
      for (let i = 0; i < blocks; i++) on('ledgeBlock', ((i + 0.5) / blocks - 0.5) * long, 3.31, 0.15, ledge, 0.8);
      const stones = Math.round((long + 0.4) / 1.25);
      for (let i = 0; i < stones; i++) on('copingStone', ((i + 0.5) / stones - 0.5) * (long + 0.4), h + 0.52, 0.1, coping, 1, [(long + 0.4) / stones, 1, 1]);
      on('drainpipe', long / 2 - 0.3, 3.7, 0, 0xffffff, 1, [1, h - 4.3, 1]);
    }
  }

  /** Neon: a building's edges, in short pieces, so that they can break where a rocket hits them: up its corners, round its roof, and along the top of its shops. */
  function edgeBuilding(b: Box, index: number) {
    const { x0, x1, z0, z1, h } = b;
    const tint = trimOf(b, index);
    const out = 0.22;
    const [w0, w1, d0, d1] = [x0 - out, x1 + out, z0 - out, z1 + out];
    const lines: [Vec, Vec][] = [
      ...([[w0, d0], [w1, d0], [w1, d1], [w0, d1]] as const).map(([x, z]): [Vec, Vec] => [[x, 0, z], [x, h + 0.5, z]]),
      ...[3.72, h + 0.5].flatMap((y): [Vec, Vec][] => [[[w0, y, d0], [w1, y, d0]], [[w1, y, d0], [w1, y, d1]], [[w1, y, d1], [w0, y, d1]], [[w0, y, d1], [w0, y, d0]]]),
    ];
    lines.forEach(([from, to], i) => {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      const pieces = Math.max(1, Math.round(long / EDGE_PIECE));
      const spot = (n: number): Vec => [0, 1, 2].map((k) => from[k]! + ((to[k]! - from[k]!) * n) / pieces) as Vec;
      // The ledge over the shops is dimmer than the rest.
      const shade = new THREE.Color(tint).multiplyScalar(i > 3 && i < 8 ? 0.5 : 1).getHex();
      for (let n = 0; n < pieces; n++) glow(spot(n), spot(n + 1), 0.085, shade, index);
    });
  }

  /** A parked car: shiny paint, glass all round, four wheels, and lights at each end. */
  function drawCar(b: Box) {
    const { x0, x1, z0, z1, h } = b;
    const color = pick(CAR, b.tint);
    const alongX = x1 - x0 > z1 - z0;
    // Works in the car's own terms: along its length (a) and across it (w), then turns that into x and z.
    const [a0, a1, w0, w1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    const xz = (a: number, w: number): [number, number] => (alongX ? [a, w] : [w, a]);
    const bx = (faces: Faces, a: number, b2: number, y0: number, y1: number, c0: number, c1: number) => {
      const [p0, q0] = xz(a, c0);
      const [p1, q1] = xz(b2, c1);
      faces.box(Math.min(p0, p1), Math.max(p0, p1), y0, y1, Math.min(q0, q1), Math.max(q0, q1));
    };
    const front = b.tint % 2 ? 1 : -1;
    plain.setColor(0x1d1f22);
    bx(plain, a0 + 0.1, a1 - 0.1, 0.25, 0.5, w0 + 0.05, w1 - 0.05);
    carPaint.setColor(color);
    bx(carPaint, a0 + 0.15, a1 - 0.15, 0.45, 0.95, w0 + 0.05, w1 - 0.05);
    // Bumpers.
    plain.setColor(0x2a2c30);
    bx(plain, a0, a0 + 0.2, 0.35, 0.6, w0 + 0.15, w1 - 0.15);
    bx(plain, a1 - 0.2, a1, 0.35, 0.6, w0 + 0.15, w1 - 0.15);
    // The cabin sits a little back from the bonnet.
    const [c0, c1] = front > 0 ? [a0 + 0.9, a1 - 1.4] : [a0 + 1.4, a1 - 0.9];
    glass.setColor(0x2a3a48);
    bx(glass, c0 + 0.1, c1 - 0.1, 0.95, h - 0.08, w0 + 0.2, w1 - 0.2);
    carPaint.setColor(color);
    bx(carPaint, c0, c1, h - 0.08, h, w0 + 0.15, w1 - 0.15);
    for (const end of [a0, a1]) {
      const isFront = (end === a1) === front > 0;
      lamps.setColor(isFront ? 0xfff4c8 : 0xe0302a);
      const out = end === a0 ? -1 : 1;
      for (const w of [w0 + 0.3, w1 - 0.55]) bx(lamps, end - out * 0.16, end + out * 0.01, 0.7, 0.85, w, w + 0.25);
    }
    for (const a of [a0 + 0.95, a1 - 0.95]) {
      for (const w of [w0 + 0.12, w1 - 0.12]) {
        const [px, pz] = xz(a, w);
        const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16).rotateX(Math.PI / 2);
        if (alongX) wheel.rotateY(0);
        else wheel.rotateY(Math.PI / 2);
        tires.push(shaded(unindexed(wheel.translate(px, 0.38, pz)), 0x1a1a1a));
        const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12).rotateX(Math.PI / 2);
        if (!alongX) hub.rotateY(Math.PI / 2);
        smooth.push(shaded(unindexed(hub.translate(px, 0.38, pz)), 0xc8ccd0));
      }
    }
    if (b.tint % 5 === 0) {
      const [px, pz] = xz((c0 + c1) / 2, (w0 + w1) / 2);
      duck(px, h, pz, 0.9, b.tint);
    }
  }

  /** A rubber duck, because why not. \`size\` is its height. */
  function duck(x: number, y: number, z: number, size: number, tint: number) {
    const turn = (tint * 1.7) % (Math.PI * 2);
    const was = owner;
    owner = squareOf(x, z);
    put('duck', x, y, z, turn, 0xffffff, 1, [size, size, size]);
    const parts = [
      shaded(new THREE.SphereGeometry(0.5, 16, 12).scale(1.25, 0.85, 1).translate(0, 0.42, 0), 0xffd23f),
      shaded(new THREE.SphereGeometry(0.34, 16, 12).translate(0.42, 0.95, 0), 0xffd23f),
      shaded(new THREE.ConeGeometry(0.06, 0.25, 10).rotateZ(Math.PI / 4).translate(0.48, 1.3, 0), 0xffd23f),
      shaded(new THREE.SphereGeometry(0.17, 12, 8).scale(1.4, 0.5, 1.1).translate(0.78, 0.9, 0), 0xff8a1f),
      shaded(new THREE.SphereGeometry(0.06, 8, 6).translate(0.66, 1.04, 0.17), 0x111111),
      shaded(new THREE.SphereGeometry(0.06, 8, 6).translate(0.66, 1.04, -0.17), 0x111111),
    ];
    for (const g of parts) {
      const piece = unindexed(g.scale(size, size, size).rotateY(turn).translate(x, y, z));
      piece.userData.owner = owner;
      smooth.push(piece);
    }
    owner = was;
  }

  const glossy = litMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15 });
  const shiny = litMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2 });
  const glowing = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Seen from every side, so no roof is ever see-through.
  const shingleMaterial = surfaceMaterial('shingles', { rough: 0.9 });
  shingleMaterial.side = THREE.DoubleSide;
  const slabMaterial = neon && litMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1 });
  if (slabMaterial) selfLit(slabMaterial, 0.5);
  // Kept even on a map with no crates left on it, if a disguise there could be one.
  const crateMaterial = surfaceMaterial('crate', { rough: 0.85 });
  const meshes: [Faces, THREE.Material][] = [
    [office, neon ? neon.follows(wallMaterial(false)) : surfaceMaterial('office', { rough: 1 })], [shops, neon ? neon.follows(wallMaterial(true)) : surfaceMaterial('shop', { rough: 1 })], [siding, surfaceMaterial('siding', { rough: 1 })],
    [roofs, shingleMaterial], [hedges, surfaceMaterial('leaves')], [wood, surfaceMaterial('boards', { rough: 0.9 })], [plain, clayMaterial()],
    [crates, crateMaterial], [carPaint, glossy], [glass, shiny], [lamps, glowing], ...(neon ? [[slabs, slabMaterial!] as [Faces, THREE.Material]] : []),
  ];
  for (const [faces, material] of meshes) {
    if (faces.empty) {
      if (material !== crateMaterial && material !== clayMaterial()) material.dispose();
      continue;
    }
    for (const mesh of faces.meshes(material, faces === plain ? { rough: 0.75, stuff: 'stone' } : undefined)) {
      if (faces === lamps || faces === glass) mesh.castShadow = false;
      addPart(mesh);
      squares?.swapMerged(mesh.geometry, mesh.userData.runs as Part['runs']);
      for (const [id, from, corners] of mesh.userData.things as Part['things']) onRemove(id, collapse(mesh.geometry, from, corners));
    }
  }
  const rockMaterial = litMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
  if (neon) selfLit(rockMaterial, 0.45);
  const merged: [THREE.BufferGeometry[], THREE.Material][] = [
    [rocks, rockMaterial],
    [logs, surfaceMaterial('bark', { rough: 0.9, bump: 2 })],
    [smooth, litMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05 })],
    [tires, litMaterial({ vertexColors: true, roughness: 0.85 })],
  ];
  for (const [list, material] of merged) {
    if (list.length === 0) {
      material.dispose();
      continue;
    }
    for (const group of byChunk(list, centerOf)) {
      const mesh = new THREE.Mesh(mergeGeometries(group.map(unindexed)), material);
      mesh.castShadow = mesh.receiveShadow = true;
      addPart(mesh);
      const corners = group.map((g) => (g.index ?? g.getAttribute('position')).count);
      squares?.swapMerged(mesh.geometry, group.map((g, i) => [(g.userData.owner as number | undefined) ?? -1, corners[i]!]));
      let from = 0;
      group.forEach((g, i) => {
        onRemove((g.userData.thing as number | undefined) ?? -1, collapse(mesh.geometry, from, corners[i]!));
        from += corners[i]!;
      });
    }
    for (const g of list) g.dispose();
  }

  // --- Neon's glowing edges, signs and sky ---
  /** Each building's edges, in pieces: where each is, and how to put it out. */
  const [barMeshes, halos]: [THREE.Mesh[], THREE.Mesh[]] = [[], []];
  const edgePieces = new Map<number, { at: Vec; out: () => void }[]>();
  if (neon) {
    for (const mesh of bars.meshes(barMaterial(), chunkOf, ({ at, id }, out) => {
      if (id < 0) return;
      if (arena.boxes[id]?.look !== 'building') return onRemove(id, out);
      const list = edgePieces.get(id);
      if (list) list.push({ at, out });
      else edgePieces.set(id, [{ at, out }]);
    })) {
      addPart(mesh);
      barMeshes.push(mesh);
    }
    world.add(neon.signs, neon.group);
  }
  /** High: the soft glow round the lines, made the first time it's wanted. It's the same lines again, drawn wider. */
  function setHalos(on: boolean) {
    if (on && halos.length === 0) {
      const material = barMaterial(true, true);
      for (const { geometry } of barMeshes) {
        const halo = new THREE.Mesh(geometry, material);
        halo.name = 'neon glow';
        halo.renderOrder = 1;
        addPart(halo);
        halos.push(halo);
      }
    }
    for (const part of parts) if (halos.includes(part.mesh)) part.range = on ? mood.fogFar : -Infinity;
  }
  /** Breaks a building's edges, and its sign, round where rockets hit it. */
  function breakEdges(index: number, gone: readonly { at: Vec; reach: number }[]) {
    const near = gone.map(({ at, reach }) => ({ at: at as Vec, reach: reach * EDGES_BREAK }));
    neon!.dim(index, near);
    const pieces = edgePieces.get(index) ?? [];
    edgePieces.set(index, pieces.filter(({ at, out }) => {
      const hit = near.some((g) => Math.hypot(at[0] - g.at[0], at[1] - g.at[1], at[2] - g.at[2]) < g.reach);
      if (hit) out();
      return !hit;
    }));
  }

  // --- Trees, one instanced mesh per part ---
  const spot = new THREE.Object3D();
  const color = new THREE.Color();
  const WHITE = new THREE.Color(0xffffff);
  /** How the high-poly trees near you and the simple ones past them take turns. */
  const fading = createFading();
  const barkMaterial = face(litMaterial({ color: neon ? NEON.trunk : 0x8a6a4e, roughness: 0.95 }), 'bark', { repeat: 2, bump: 3 });
  // High: tree tops sway in the wind; trunks stay put.
  const leavesMaterial = () => {
    const material = litMaterial({ roughness: 0.85, flatShading: true });
    if (built('wind')) sway(material, wind, LEAF_SWAY, 1.5, 7.5, 'hd-leaves');
    face(material, 'leaves', { repeat: 3, bump: 3 });
    if (neon) selfLit(material, LEAVES_LIT);
    return material;
  };
  const leafMaterial = leavesMaterial();
  const leafShadow = built('wind') ? swayingShadow(wind, LEAF_SWAY, 1.5, 7.5, 'hd-leaves-shadow') : null;
  // The simple trees' own, where they have to make way for the high-poly ones.
  const treeLeaves = squares ? leavesMaterial() : leafMaterial;
  const [treeShadow, trunkShadow] = squares ? [built('wind') ? swayingShadow(wind, LEAF_SWAY, 1.5, 7.5, 'hd-leaves-shadow') : new THREE.MeshDepthMaterial(), new THREE.MeshDepthMaterial()] : [leafShadow, null];
  if (squares) for (const material of [barkMaterial, treeLeaves, treeShadow!, trunkShadow!]) fades(material, fading, 'simple');
  // High poly: every leaf is its own, so there's no picture on them. They sway just the same.
  const leafySurface = litMaterial({ roughness: 0.8, vertexColors: true, side: THREE.DoubleSide });
  if (built('wind')) sway(leafySurface, wind, LEAF_SWAY, 1.5, 7.5, 'hd-leafy', false, true);
  else {
    const before = leafySurface.onBeforeCompile;
    leafySurface.onBeforeCompile = (shader, renderer) => {
      before.call(leafySurface, shader, renderer);
      softly(shader);
    };
    leafySurface.customProgramCacheKey = () => 'leafy';
  }
  /** The full and lighter shapes of something that grows. */
  const grown = (make: (fine: boolean) => THREE.BufferGeometry, material: THREE.Material, shadow: THREE.Material | null = null): Stamp => {
    const lighter = make(false);
    return { shape: { full: withShadow(make(true), lighter), lighter }, material, shadow, casts: true };
  };
  /**
   * One piece of something there are lots of: its shape, its look, its colors if they vary, and its
   * shadow if that sways. `shade` is how bright it is if it's always the same.
   */
  interface Piece { shape: THREE.BufferGeometry; material: THREE.Material; tints?: number[]; shadow?: THREE.Material | null; shade?: number; dye?: number }
  /** Everything someone in disguise can turn into, in pieces, and how big it is. `fine` is its high-poly pieces, if the map has them. */
  const costumes = new Map<DisguiseKind, { pieces: Piece[]; fine: { stamp: Stamp; tints?: number[]; shade?: number; dye?: number }[]; size: number }>();
  /** Never more people in disguise than this in a game. */
  const MOST_PROPS = 16;
  /** Every tree, for the high-poly ones, and the simple ones they take the place of. */
  const standing: Standing[] = [];
  const treeChunks: [THREE.InstancedMesh, Standing[]][] = [];
  /** Each of the map's trees: how it stood when it was built, and where its simple trunk and crown are. */
  const planted = new Map<number, { tree: Standing; upright: THREE.Matrix4; green: THREE.Color; trunks: THREE.InstancedMesh; crowns: THREE.InstancedMesh; copy: number }>();
  const treeNumbers = new Map(arena.trees.map((t, i) => [t, i]));
  function plant(kind: TreeKind, trunk: THREE.BufferGeometry, crown: THREE.BufferGeometry, tints: number[]) {
    const trees = arena.trees.filter((t) => t.kind === kind);
    const disguise = kind === 'pine' ? 'tree' : kind === 'palm' ? 'palm' : null;
    if (disguise) {
      costumes.set(disguise, {
        size: kind === 'pine' ? TREE_SIZE : PALM_SIZE, fine: [],
        pieces: [{ shape: trunk, material: barkMaterial, shadow: trunkShadow }, { shape: crown, material: treeLeaves, tints, shadow: treeShadow }],
      });
    }
    let n = 0;
    for (const list of byChunk(trees, (t) => [t.x, t.z])) {
      const trunks = new THREE.InstancedMesh(trunk, barkMaterial, list.length);
      const crowns = lightShadow(new THREE.InstancedMesh(crown, treeLeaves, list.length));
      const these = list.map((t, k): Standing => {
        const i = n++;
        // On a slope, the trunk goes down to the lowest ground round it, so it never floats.
        const foot = drawnRest(arena, 'tree', t.x, t.z, 0, trunkRadius(t)).y;
        spot.position.set(t.x, foot, t.z);
        spot.rotation.set(0, treeTurn(t.x, t.z), 0);
        spot.scale.setScalar(t.size);
        spot.updateMatrix();
        trunks.setMatrixAt(k, spot.matrix);
        crowns.setMatrixAt(k, spot.matrix);
        crowns.setColorAt(k, color.set(tints[i % tints.length]!).multiplyScalar(0.85 + ((i * 37) % 30) / 100));
        const tree: Standing = { kind, x: t.x, y: foot, z: t.z, size: t.size, matrix: spot.matrix.clone(), color: color.clone() };
        planted.set(treeNumbers.get(t)!, { tree, upright: tree.matrix.clone(), green: tree.color.clone(), trunks, crowns, copy: k });
        return tree;
      });
      if (trunkShadow) trunks.customDepthMaterial = trunkShadow;
      if (treeShadow) crowns.customDepthMaterial = treeShadow;
      for (const mesh of [trunks, crowns]) {
        mesh.castShadow = mesh.receiveShadow = true;
        addPart(mesh);
        treeChunks.push([mesh, these]);
      }
      standing.push(...these);
    }
  }
  /**
   * With high-poly things on the map, the simple trees and bushes are only drawn far off, so they cast the
   * shadow of a few plain lumps: `lump` makes one, for each one there is. At Low they're as they always were.
   */
  const plainly = <T>(crown: THREE.BufferGeometry, lumps: readonly T[], lump: (one: T) => THREE.BufferGeometry) =>
    (squares ? withShadow(crown, mergeGeometries(lumps.map((one) => unindexed(lump(one))))) : crown);
  const clump = ([r, x, y, z]: Tuft) => new THREE.IcosahedronGeometry(r * 1.12, 0).translate(x, y, z);
  plant('pine',
    new THREE.CylinderGeometry(0.22, 0.42, 3.6, 10).translate(0, 1.8, 0),
    plainly(mergeGeometries(PINE_TIERS.map(([r, h, y], i) => unindexed(lumpy(new THREE.ConeGeometry(r, h, i < 3 ? 12 : 10, 2).translate(0, y, 0), 0.08, i + 1)))),
      PINE_TIERS, ([r, h, y]) => new THREE.ConeGeometry(r, h, 7, 1, true).translate(0, y, 0)),
    [0x2f6b3a, 0x295e35, 0x3a7a44]);
  plant('round',
    new THREE.CylinderGeometry(0.24, 0.42, trunkHeight({ kind: 'round', size: 1 }) + 0.5, 10).translate(0, 1.75, 0),
    plainly(mergeGeometries(ROUND_TOP.map(([r, x, y, z], i) => unindexed(lumpy(new THREE.IcosahedronGeometry(r, 2), 0.12, i).translate(x, y, z)))), ROUND_TOP, clump),
    [0x4f9a3f, 0x5fae48, 0x3f8a3a, 0x7aa83a]);
  const fronds = Array.from({ length: 9 }, (_, i) => {
    const leaf = new THREE.BoxGeometry(0.6, 0.05, 3.4, 1, 1, 4);
    // Each frond droops toward its tip.
    const position = leaf.getAttribute('position');
    for (let k = 0; k < position.count; k++) {
      const along = position.getZ(k) + 1.7;
      position.setY(k, position.getY(k) - along * along * 0.09);
      position.setX(k, position.getX(k) * (1 - along / 4.2));
    }
    leaf.translate(0, 0, 1.7).rotateX(-0.25);
    return unindexed(leaf.rotateY((i / 9) * Math.PI * 2).translate(0.5, 6.1, 0));
  });
  plant('palm',
    mergeGeometries([0, 1, 2, 3].map((i) =>
      unindexed(new THREE.CylinderGeometry(0.24, 0.32, 1.6, 10).translate(0, 0.8, 0).rotateZ(-0.05 * i).translate(i * 0.12, i * 1.55, 0)))),
    mergeGeometries([
      ...fronds,
      ...[[0.25, 0.15], [-0.15, 0.25], [0.05, -0.28]].map(([dx, dz]) => unindexed(new THREE.SphereGeometry(0.22, 8, 6).translate(0.5 + dx!, 5.85, dz!))),
    ]),
    neon ? [...NEON.leaves] : [0x4f9a3f, 0x5aa845]);

  /** The high-poly trees, wherever there are any or someone in disguise could be one. */
  let grove: Grove | null = null;
  const treeKinds = (['pine', 'round', 'palm'] as const).filter((kind) => arena.trees.some((t) => t.kind === kind)
    || (kind !== 'round' && DISGUISES_ON[arena.kind].includes(kind === 'pine' ? 'tree' : 'palm')));
  if (squares && treeKinds.length > 0) {
    const look = (version: 'full' | 'lighter') => {
      const material = litMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
      if (built('wind')) sway(material, wind, LEAF_SWAY, 0, 1, 'hd-tree', false, false, true);
      woodAndLeaves(material, built('wind'), neon ? NEON.bark : undefined);
      face(material, 'bark', { repeat: 2, bump: 3 });
      if (neon) selfLit(material, LEAVES_LIT, 'vLeaf > 0.5');
      fades(material, fading, version);
      const shadow = built('wind') ? swayingShadow(wind, LEAF_SWAY, 0, 1, 'hd-tree-shadow', true) : new THREE.MeshDepthMaterial();
      fades(shadow, fading, version);
      return { material, shadow };
    };
    grove = createGrove(world, arena.seed, standing, { full: look('full'), lighter: look('lighter') }, fading, treeKinds, MOST_PROPS);
    for (const [mesh, these] of treeChunks) grove.leaveOut(mesh, these);
  }

  // --- Bushes and trash cans, and whatever anyone in disguise has turned into ---
  /** A bush: a low heap of leafy clumps, about BUSH (in disguise.ts) in size. */
  const bush = plainly(mergeGeometries(BUSH_HEAP.map(([r, x, y, z], i) => unindexed(lumpy(new THREE.IcosahedronGeometry(r, 2), 0.13, i + 9).translate(x, y, z)))), BUSH_HEAP, clump);
  const colored = (geometry: THREE.BufferGeometry, tone: number) => {
    color.set(tone);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [color.r, color.g, color.b]).flat(), 3));
    return unindexed(geometry);
  };
  /** A dented old metal trash can with a domed lid, about TRASHCAN in size. */
  const trashcan = mergeGeometries([
    colored(new THREE.CylinderGeometry(0.38, 0.32, 0.94, 16).translate(0, 0.49, 0), 0x7d8a8f),
    ...[0.2, 0.5, 0.8].map((y) => colored(new THREE.CylinderGeometry(0.345 + y * 0.065, 0.34 + y * 0.065, 0.05, 16).translate(0, y, 0), 0x667277)),
    colored(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 16).translate(0, 0.98, 0), 0x94a2a7),
    colored(new THREE.SphereGeometry(0.39, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 1).translate(0, 1.01, 0), 0x8a979c),
    colored(new THREE.BoxGeometry(0.2, 0.05, 0.06).translate(0, 1.16, 0), 0x4f595d),
    ...[-1, 1].map((side) => colored(new THREE.BoxGeometry(0.05, 0.07, 0.18).translate(side * 0.39, 0.72, 0), 0x4f595d)),
  ]);
  const crateFaces = new Faces();
  crateFaces.setColor(crateDye, 0.95);
  const half = CRATE_SIZE / 2;
  crateFaces.box(-half, half, 0, CRATE_SIZE, -half, half);
  const metal = litMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 });
  const bushTints = arena.kind === 'forest' ? [0x3f7a34, 0x356b30, 0x4a8638] : [0x4f9a3f, 0x5fae48, 0x458f3c];
  const wears = (kind: DisguiseKind) => !!squares && DISGUISES_ON[arena.kind].includes(kind);
  costumes.set('bush', {
    size: 1, pieces: [{ shape: bush, material: leafMaterial, tints: bushTints }],
    fine: wears('bush') || arena.bushes.length > 0 && squares ? [{ stamp: grown(bushTop, leafySurface), tints: bushTints }] : [],
  });
  costumes.set('trashcan', { size: 1, pieces: [{ shape: trashcan, material: metal }], fine: wears('trashcan') ? [{ stamp: stampOf('trashcan') }] : [] });
  costumes.set('crate', {
    size: 1, pieces: [{ shape: mergeGeometries(crateFaces.meshes(crateMaterial).map((m) => m.geometry)), material: crateMaterial }],
    fine: wears('crate') ? [{ stamp: stampOf('crate'), shade: 0.95 }] : [],
  });
  if (neon) {
    // With the same glowing edges as the real ones, and in their colors.
    const frame = new Bars();
    for (const [from, to] of blockEdges(-half, half, 0, CRATE_SIZE, -half, half)) frame.add(from, to, CRATE_EDGE, NEON.crate.edge);
    const [edges] = frame.meshes(barMaterial(), () => '');
    const costume = costumes.get('crate')!;
    costume.pieces.push({ shape: edges!.geometry, material: edges!.material as THREE.Material });
    if (costume.fine.length > 0) {
      costume.fine[0]!.dye = crateDye;
      costume.fine.push({ stamp: { shape: { full: edges!.geometry, lighter: edges!.geometry }, material: edges!.material as THREE.Material, casts: false } });
    }
  }
  if (squares && hedgeSpots.length > 0) {
    const hedge = grown((fine) => hedgeTop([4, 1.2, 1], fine), leafySurface);
    const pieces = new Map<number, Stamp>();
    for (const { at, square, long, shade, id } of hedgeSpots) {
      let stamp = long === 4 ? hedge : pieces.get(long);
      if (!stamp) pieces.set(long, (stamp = grown((fine) => hedgeTop([long, 1.2, 1], fine), leafySurface)));
      onRemove(id, squares.stand(long === 4 ? 'hedge' : `hedge ${long}`, stamp, at, color.set(0x3f7d3a).multiplyScalar(shade), square));
    }
  }

  /** Copies of one piece, all with its look: `most` of them at once. */
  function copiesOf({ shape, material, shadow }: Piece, most: number): THREE.InstancedMesh {
    const mesh = lightShadow(new THREE.InstancedMesh(shape, material, most));
    if (shadow) mesh.customDepthMaterial = shadow;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  type Place = Pick<Prop, 'kind' | 'x' | 'y' | 'z' | 'yaw' | 'up'>;
  /** Puts `spot` where something this big stands, on the ground as it's drawn unless it's up on something. */
  function placeAt({ kind, x, y, z, yaw, up }: Place, size: number) {
    const [item, foot] = STANDS_AS[kind];
    spot.position.set(x, y + (y - height(x, z) < 0.1 ? raiseFor(arena, item, x, z, yaw, foot) : 0), z);
    spot.rotation.set(0, yaw, 0);
    if (up) spot.quaternion.premultiply(leaning(up));
    spot.scale.setScalar(size);
    spot.updateMatrix();
  }
  function tinge({ x, z }: { x: number; z: number }, tints: readonly number[]): THREE.Color {
    const n = Math.abs(Math.floor(x * 37 + z * 91));
    return color.set(tints[n % tints.length]!).multiplyScalar(0.85 + ((n * 37) % 30) / 100);
  }
  /** Stands copy `i` here. Its color goes by where it is, like the trees' go by the order they're in. */
  function stand(mesh: THREE.InstancedMesh, i: number, at: Place, size: number, tints?: number[], shade = 1, dye = 0xffffff) {
    placeAt(at, size);
    mesh.setMatrixAt(i, spot.matrix);
    if (tints) mesh.setColorAt(i, tinge(at, tints));
    else if (shade !== 1 || dye !== 0xffffff) mesh.setColorAt(i, color.set(dye).multiplyScalar(shade));
  }
  for (const [kind, list] of [['bush', arena.bushes], ['trashcan', arena.trashcans]] as const) {
    const costume = costumes.get(kind)!;
    const [piece, fine] = [costume.pieces[0]!, costume.fine[0]];
    const ids = new Map(list.map((o, i) => [o, idOf(arena, kind, i)]));
    for (const group of byChunk(list, (o) => [o.x, o.z])) {
      const mesh = copiesOf(piece, group.length);
      group.forEach((o, i) => {
        // They come in slightly different sizes, on either side of a disguise's.
        const size = kind === 'bush' ? 0.88 + ((Math.abs(Math.floor(o.x * 53 + o.z * 29)) * 7) % 26) / 100 : 1;
        stand(mesh, i, propFor(arena, 0, kind, { ...o, y: height(o.x, o.z) }), size, piece.tints);
        // The high-poly one stands in the same spot, in the same color.
        if (squares && fine) onRemove(ids.get(o)!, squares.stand(kind, fine.stamp, spot.matrix, piece.tints ? color : WHITE));
      });
      addPart(mesh);
      const takeOut = squares?.swapCopies(mesh);
      group.forEach((o, i) => onRemove(ids.get(o)!, takeOut ? () => takeOut(i) : shrinkCopy(mesh, i)));
    }
  }

  /** Copies of everything someone could turn into on this map, ready and waiting: a set for each version there is, so they match the real ones round them. */
  const propMeshes = DISGUISES_ON[arena.kind].flatMap((kind) => {
    const costume = costumes.get(kind);
    if (!costume) return [];
    const { pieces, fine, size } = costume;
    const sets: [Detail, Piece[]][] = [['simple', pieces]];
    if (fine.length > 0) {
      for (const version of ['full', 'lighter'] as const) {
        sets.push([version, fine.map(({ stamp, ...look }) => ({ ...look, shape: stamp.shape[version], material: stamp.material, shadow: stamp.shadow ?? null }))]);
      }
    }
    return sets.map(([version, set]) => ({
      kind, version, size, set,
      meshes: set.map((piece) => {
        const mesh = copiesOf(piece, MOST_PROPS);
        mesh.count = 0;
        mesh.visible = mesh.frustumCulled = false;
        world.add(mesh);
        return mesh;
      }),
    }));
  });
  if (crates.empty && !DISGUISES_ON[arena.kind].includes('crate')) crateMaterial.dispose();
  // The simple trees have their own leaves, so on a map with no bushes nothing's made of these.
  if (treeLeaves !== leafMaterial && arena.bushes.length === 0 && !DISGUISES_ON[arena.kind].includes('bush')) leafMaterial.dispose();
  const versionAt = (p: Prop): Detail => (squares ? squares.versionAt(p.x, p.z) : 'simple');
  let props: readonly Prop[] = [];
  let propsDrawn = '';
  /** The trees among them, as the grove has them. */
  let propTrees = '';
  /** Draws the props near enough to be out of the fog, which is as far as the real ones are drawn. It only does any work when that changes. */
  function drawProps(x: number, y: number, z: number) {
    const near = props.filter((p) => Math.hypot(p.x - x, p.z - z) < fogFar + 8);
    /** A tree is drawn by the grove, except for the simple one, from where that starts to show. */
    const versionOf = (p: Prop): Detail | null => {
      if (!grove || (p.kind !== 'tree' && p.kind !== 'palm')) return versionAt(p);
      return grove.simpleAt(Math.hypot(p.x - x, Math.max(0, y - HIGH_UP), p.z - z)) ? 'simple' : null;
    };
    const key = near.map((p) => `${p.id}${versionOf(p)}`).join();
    if (key === propsDrawn) return;
    propsDrawn = key;
    for (const { kind, version, size, set, meshes } of propMeshes) {
      const these = near.filter((p) => p.kind === kind && versionOf(p) === version).slice(0, MOST_PROPS);
      meshes.forEach((mesh, k) => {
        these.forEach((p, i) => stand(mesh, i, p, size, set[k]!.tints, set[k]!.shade, set[k]!.dye));
        mesh.count = these.length;
        mesh.visible = these.length > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    }
  }

  // --- Grass tufts on the lawns, close up only ---
  /** Each chunk of tufts, with how many it has. */
  const tuftChunks: { part: (typeof parts)[number]; mesh: THREE.InstancedMesh; all: number; spots: [number, number][] }[] = [];
  /** Whether they stand on the rough ground now, or on the plain. */
  let tuftsOnRough = false;
  function standTufts(onRough: boolean) {
    if (onRough === tuftsOnRough) return;
    tuftsOnRough = onRough;
    for (const { mesh, spots } of tuftChunks) {
      // How high it stands is the 14th number of each one's place.
      spots.forEach(([x, z], i) => { mesh.instanceMatrix.array[i * 16 + 13] = height(x, z) + raiseAt(arena, x, z) + (onRough ? hillside!.bumpNear(x, z) : 0); });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  const thick = built('thickGrass');
  if (built('tufts')) {
    const lawns: Strip[] = arena.strips.filter((s) => s.look === 'lawn');
    const covered = (x: number, z: number) =>
      arena.strips.some((s) => s.look !== 'lawn' && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1);
    const spots: [number, number][] = [];
    const tryAt = (x: number, z: number) => {
      if (spots.length < (thick ? 40000 : 16000) && !covered(x, z) && isFree(arena, x, z, 0.4)) spots.push([x, z]);
    };
    for (const s of lawns) {
      const count = Math.floor(((s.x1 - s.x0) * (s.z1 - s.z0)) / (thick ? 3 : 7));
      for (let i = 0; i < count; i++) tryAt(s.x0 + random() * (s.x1 - s.x0), s.z0 + random() * (s.z1 - s.z0));
    }
    if (arena.round) {
      for (let i = 0; i < (thick ? 26000 : 11000); i++) {
        const angle = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * (INLAND - 2);
        tryAt(Math.cos(angle) * r, Math.sin(angle) * r);
      }
    } else if (baseGrass) {
      for (let i = 0; i < 13000; i++) {
        const x = (random() - 0.5) * 2 * (HALF - 1);
        const z = (random() - 0.5) * 2 * (HALF - 1);
        tryAt(x, z);
      }
    }
    if (spots.length > 0) {
      const blades = mergeGeometries([0, 1, 2].map((i) => new THREE.PlaneGeometry(0.7, 0.42).translate(0, 0.21, 0).rotateY((i * Math.PI) / 3)));
      const tuftMaterial = litMaterial({
        map: painted.tuft(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9,
        color: arena.kind === 'forest' ? 0x9fb08a : 0xd8e8c0,
      });
      if (built('wind')) sway(tuftMaterial, wind, GRASS_SWAY, 0, 0.42, 'hd-tufts', true);
      for (const group of byChunk(spots, (p) => p)) {
        const tufts = new THREE.InstancedMesh(blades, tuftMaterial, group.length);
        group.forEach(([x, z], i) => {
          spot.position.set(x, height(x, z) + raiseAt(arena, x, z), z);
          spot.rotation.set(0, random() * Math.PI, 0);
          spot.scale.setScalar(0.5 + random() * 0.6);
          spot.updateMatrix();
          tufts.setMatrixAt(i, spot.matrix);
        });
        tufts.receiveShadow = true;
        // Tufts are tiny, so they're only drawn close up.
        addPart(tufts, thick ? TUFT_RANGE : THIN_TUFT_RANGE);
        tuftChunks.push({ part: parts[parts.length - 1]!, mesh: tufts, all: group.length, spots: group });
      }
    }
  }

  // --- Light ---
  // The sky lights things too (see environment()), so the sun and the fill light are a bit gentler.
  const sun = new THREE.DirectionalLight(mood.sun, mood.light?.sun ?? 2.4);
  sun.position.copy(toSun);
  const hemi = new THREE.HemisphereLight(mood.light?.above ?? mood.horizon, mood.light?.below ?? mood.ground, mood.light?.sky ?? 0.55);
  /** The shadows being cast now: none, normal or big. */
  let shadows: 'none' | 'normal' | 'big' = 'none';
  function setShadows(next: typeof shadows) {
    if (next === shadows) return;
    shadows = next;
    sun.castShadow = next !== 'none';
    if (next === 'none') return;
    const big = next === 'big';
    // High: a big, sharp shadow map that reaches further round you.
    const { size, reach } = big ? BIG_SHADOWS : SHADOWS;
    sun.shadow.mapSize.set(size, size);
    // A new size needs a new map, made on the next frame.
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.near = 10;
    cam.far = big ? 300 : 260;
    cam.updateProjectionMatrix();
    sun.shadow.bias = big ? -0.0004 : -0.0006;
    sun.shadow.normalBias = big ? 0.03 : 0.04;
    sun.shadow.radius = big ? 4 : 3;
  }
  world.add(sun, sun.target, hemi);

  /** The rung it's drawn at now. */
  let now = rung;
  function setRung(next: number) {
    now = next;
    const on = (step: Parameters<typeof has>[1]) => has(now, step);
    // These can come and go at any time.
    setShadows(on('shadows') ? (on('bigShadows') ? 'big' : 'normal') : 'none');
    // Neon's sky is the same at every level, and it has no clouds.
    neon?.setLook(on('materials'), on('finish') && on('bloom'), on('finish'));
    setHalos(on('finish') && on('bloom'));
    if (neon) return;
    if (on('hdSky') && !hdSky) world.add(hdSky = createHdSky(mood));
    if (!on('hdSky') && !plainSky) world.add(plainSky = createPlainSky(mood));
    if (hdSky) hdSky.visible = on('hdSky');
    if (plainSky) plainSky.visible = !on('hdSky');
    if (clouds && (!on('clouds') || cloudsLit !== on('litClouds'))) {
      world.remove(clouds);
      disposeAll(clouds);
      clouds = null;
    }
    if (on('clouds') && !clouds) {
      cloudsLit = on('litClouds');
      world.add(clouds = createClouds(arena.seed + 12, cloudsLit));
    }
    const fineness = bumpsAt(now);
    if (fineness && !hillside && makeHillside) world.add((hillside = makeHillside()).group);
    hillside?.setFineness(fineness);
    if (plainGround) plainGround.visible = !fineness || !hillside;
    if (hillside) standTufts(!!fineness);
    // These switch off, but only come back on if the map was built with them.
    wind.strength.value = on('wind') ? 1 : 0;
    ripples.value = on('sea') ? 0.6 : 0;
    if (foam) foam.visible = on('sea');
    for (const t of tuftChunks) {
      t.mesh.count = !thick || on('thickGrass') ? t.all : Math.round(t.all * THIN_TUFTS);
      t.part.range = !on('tufts') ? -Infinity : thick && on('thickGrass') ? TUFT_RANGE : THIN_TUFT_RANGE;
    }
  }
  setRung(rung);

  // --- Nightfall ---
  /** The sunset and night skies over the day's, the stars and the moon: made the first time dusk comes. */
  let nightSky: { sunset: THREE.Mesh; night: THREE.Mesh; stars: THREE.Points; moon: THREE.Sprite } | null = null;
  const dayFog = new THREE.Color(mood.horizon);
  const tint = new THREE.Color();
  /** How far the fog reaches now, which is further from up high. */
  let fogNear = mood.fogNear;
  let fogFar = mood.fogFar;
  function rise(high: number, scene: THREE.Scene) {
    // Low draws no further than it does on the ground, so there's no more to draw: it only clears the haze nearer to you.
    const further = now > 0 ? Math.max(0, FOG_HIGH - mood.fogFar) * high : 0;
    fogFar = mood.fogFar + further;
    fogNear = mood.fogNear + (Math.max(mood.fogNear, fogFar * 0.55) - mood.fogNear) * high;
    if (scene.fog instanceof THREE.Fog) [scene.fog.near, scene.fog.far] = [fogNear, fogFar];
  }
  function night(dark: number, sunset: number, scene: THREE.Scene) {
    if (!nightSky && dark <= 0 && sunset <= 0) return;
    if (!nightSky) {
      const sky = (top: number, horizon: number, below: number, radius: number) => {
        const dome = createSky({ ...mood, sky: top, horizon }, below);
        dome.geometry.scale(radius / 900, radius / 900, radius / 900);
        const material = dome.material as THREE.MeshBasicMaterial;
        material.transparent = true;
        material.opacity = 0;
        dome.renderOrder = -3;
        world.add(dome);
        return dome;
      };
      const starRandom = seeded(arena.seed + 13);
      const spots: number[] = [];
      for (let i = 0; i < 500; i++) {
        const a = starRandom() * Math.PI * 2;
        const up = 0.08 + Math.pow(starRandom(), 0.7) * 0.92;
        const flat = Math.sqrt(1 - up * up);
        spots.push(Math.cos(a) * flat * 840, up * 840, Math.sin(a) * flat * 840);
      }
      const starShape = new THREE.BufferGeometry();
      starShape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
      const stars = new THREE.Points(starShape, new THREE.PointsMaterial({
        color: 0xe8eeff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false,
      }));
      stars.renderOrder = -2;
      const moon = glowSprite('#dfe8ff', 70);
      moon.position.set(-0.45, 0.55, -0.7).setLength(820);
      moon.material.opacity = 0;
      moon.renderOrder = -2;
      world.add(stars, moon);
      nightSky = {
        sunset: sky(NIGHT.sunsetSky, NIGHT.sunsetHorizon, NIGHT.sunsetBelow, 870),
        night: sky(NIGHT.sky, NIGHT.horizon, NIGHT.below, 860),
        stars, moon,
      };
    }
    const show = (mesh: THREE.Mesh | THREE.Points | THREE.Sprite, opacity: number) => {
      (mesh.material as THREE.Material).opacity = opacity;
      mesh.visible = opacity > 0.002;
    };
    show(nightSky.sunset, Math.min(1, sunset) * (1 - dark * 0.6));
    show(nightSky.night, dark);
    show(nightSky.stars, Math.max(0, dark * 1.4 - 0.4));
    show(nightSky.moon, Math.max(0, dark * 1.4 - 0.4));
    // The plain sky's sun sets.
    const sunGlow = plainSky?.children[1] as THREE.Sprite | undefined;
    if (sunGlow) sunGlow.material.opacity = 1 - Math.max(dark, sunset * 0.5);
    // The sun goes orange and low, then the moon takes over, dimmer and blue.
    sun.color.set(mood.sun).lerp(tint.set(NIGHT.sunset), sunset * 0.8).lerp(tint.set(NIGHT.moon), dark);
    sun.intensity = 2.4 + (NIGHT.moonStrength - 2.4) * dark;
    hemi.color.set(mood.horizon).lerp(tint.set(NIGHT.sunsetHorizon), sunset * 0.3).lerp(tint.set(NIGHT.skyLight), dark);
    hemi.groundColor.set(mood.ground).lerp(tint.set(NIGHT.groundLight), dark);
    hemi.intensity = 0.55 + (NIGHT.skyLightStrength - 0.55) * dark;
    // The clouds go pink at sunset, then dim to dark gray-blue.
    if (clouds) {
      const material = clouds.material as THREE.MeshStandardMaterial;
      material.color.setScalar(1 - 0.85 * dark).lerp(tint.set(NIGHT.sunsetHorizon), sunset * 0.35);
      material.emissive.set(cloudsLit ? 0x8d98a6 : 0xdde4ec).multiplyScalar(1 - 0.93 * dark).lerp(tint.set(NIGHT.sunsetHorizon), sunset * 0.3);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(dayFog).lerp(tint.set(NIGHT.sunsetFog), sunset * 0.7).lerp(tint.set(NIGHT.fog), dark);
      scene.fog.near = fogNear + (NIGHT.fogNear - fogNear) * dark;
      scene.fog.far = fogFar + (NIGHT.fogFar - fogFar) * dark;
    }
    scene.environmentIntensity = 0.75 * (1 - (1 - NIGHT.shine) * dark);
  }

  const [turned, hinge, axis, scorched] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color(SCORCHED_LEAVES)];
  return {
    group: world,
    mood,
    remove(id) {
      for (const remove of removes.get(id) ?? []) remove();
      removes.delete(id);
    },
    strip(index, spots) {
      const box = builtOf(arena).boxes[index]!;
      const gone = trimGone(box, spots);
      if (neon) breakEdges(index, gone.map(({ at, reach }) => ({ at: [...at], reach })));
      bites?.set(index, gone);
      const pieces = loose.get(index);
      if (!pieces) return;
      for (const { at, reach } of gone) {
        const near = pieces.map((piece) => ({ piece, off: Math.hypot(piece.at[0] - at[0], piece.at[1] - at[1], piece.at[2] - at[2]) })).sort((p, q) => p.off - q.off);
        near.forEach(({ piece, off }, i) => {
          if (i >= LOOSE_LEAST && off > reach * 2) return;
          piece.remove?.();
          piece.remove = null;
        });
      }
    },
    treeSpot: (index) => planted.get(index)!.upright,
    setTree(index, pose) {
      const { tree, upright, green, trunks, crowns, copy } = planted.get(index)!;
      if (pose) {
        // It tips about the top of what will be its stump.
        hinge.set(tree.x, tree.y + STUMP * tree.size, tree.z);
        tree.matrix.makeRotationAxis(axis.set(Math.cos(pose.way), 0, -Math.sin(pose.way)), pose.angle)
          .premultiply(turned.makeTranslation(hinge)).multiply(turned.makeTranslation(hinge.negate())).multiply(upright);
        tree.color.copy(green).lerp(scorched, 0.72);
      } else shrink(tree.matrix.elements, 0);
      if (grove) return grove.change(tree, !pose);
      for (const mesh of [trunks, crowns]) {
        mesh.setMatrixAt(copy, tree.matrix);
        mesh.instanceMatrix.addUpdateRange(copy * 16, 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
      crowns.setColorAt(copy, tree.color);
      crowns.instanceColor!.addUpdateRange(copy * 3, 3);
      crowns.instanceColor!.needsUpdate = true;
    },
    night,
    rise,
    setProps(next) {
      props = next;
      const trees = next.filter((p) => p.kind === 'tree' || p.kind === 'palm');
      const key = trees.map((p) => `${p.id} ${p.x} ${p.y} ${p.z}`).join();
      if (!grove || key === propTrees) return;
      propTrees = key;
      grove.setProps(trees.map((p): Standing => {
        const { size, pieces } = costumes.get(p.kind)!;
        placeAt(p, size);
        return { kind: p.kind === 'tree' ? 'pine' : 'palm', x: p.x, y: spot.position.y, z: p.z, size, matrix: spot.matrix.clone(), color: tinge(p, pieces[1]!.tints!).clone() };
      }));
    },
    bump: (x, z) => hillside?.bump(x, z) ?? 0,
    bumpMost: (x, z) => hillside?.most(x, z) ?? 0,
    // Never both: the bumps have sunk away before the ground's drawn as coarsely as the plain mesh.
    over: (x, z) => Math.max(plainOver(x, z), hillside?.mostNear(x, z) ?? 0),
    lies: (x, z) => (bumpsAt(now) && hillside ? hillside.bumpNear(x, z) : drawnHeight(x, z) - height(x, z)),
    rockOf,
    get painted() {
      return `${bumpsAt(now)} ${finely()}`;
    },
    get fineness() {
      return bumpsAt(now);
    },
    follow(x, z, y = 0, camera) {
      squares?.follow(now, x, y, z);
      hillside?.follow(x, y, z, camera);
      grove?.follow(now, x, y, z, camera);
      drawProps(x, y, z);
      // Snap to whole units so shadows don't shimmer as you walk.
      const sx = Math.round(x);
      const sz = Math.round(z);
      sun.position.set(sx + toSun.x, toSun.y, sz + toSun.z);
      sun.target.position.set(sx, 0, sz);
      // Chunks lost in the fog aren't drawn at all.
      for (const p of parts) p.mesh.visible = Math.hypot(p.x - x, p.z - z) - p.r < p.range + (p.solid ? fogFar - mood.fogFar : 0);
    },
    update(time) {
      clock.value = time;
      neon?.update(time);
      if (water) water.position.y = -0.6 + Math.sin(time * 0.8) * 0.08;
      if (waterNormals) waterNormals.offset.set(time * 0.004, time * 0.0025);
      if (foam && foamMap) {
        foam.position.y = -0.56 + Math.sin(time * 0.8) * 0.08;
        foamMap.offset.set(time * 0.003, Math.sin(time * 0.8) * FOAM_WASH);
        (foam.material as THREE.MeshStandardMaterial).opacity = 0.8 + Math.sin(time * 0.8 + 1) * 0.15;
      }
      if (clouds) clouds.rotation.y = time * 0.002;
    },
    setRung,
    environment(renderer) {
      const room = new THREE.Scene();
      if (neon) room.add(createNeonSky(arena.strip!));
      else room.add(has(now, 'hdSky') ? createHdSky(mood, mood.ground) : createPlainSky(mood, mood.ground, 400, 800));
      const maker = new THREE.PMREMGenerator(renderer);
      const target = maker.fromScene(room, 0.02);
      maker.dispose();
      disposeAll(room);
      return target.texture;
    },
  };
}

/** Frees everything a scene put on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    // Its other version too (see squares.ts).
    for (const shape of (node.userData.shapes as THREE.BufferGeometry[] | undefined) ?? []) shape.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      (m as THREE.MeshStandardMaterial).alphaMap?.dispose();
      m.dispose();
    }
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
