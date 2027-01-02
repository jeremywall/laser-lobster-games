import * as THREE from 'three';
import { HALF, neonPlan, ROOFS, seeded } from './arena.ts';
import type { Arena, Box, Strip } from './arena.ts';
import { facesOf, foldMountain, MAIN_ROAD, TOWN } from './mountains.ts';
import type { Fold } from './mountains.ts';

/**
 * How Neon looks: 1980s synthwave, all drawn by code. world.ts builds the map with it.
 *
 * The glowing lines aren't things of their own. Every face knows how far each of its corners is from
 * each of its edges, and the graphics card lights up what's close to one. The grid and the lines on
 * the roads are worked out the same way from where the ground is. So lines cost no extra draws, never
 * get thinner than a pixel (they dim instead, so they don't flicker far off), and nearly everything on
 * the map is drawn with two materials: one for the ground and one for what stands on it.
 */

/** Change these to tune Neon's colors. Pickups, pads, loot boxes, the storm and hits keep theirs, so nothing big here is as bright as those, or green, gold or red. */
export const NEON = {
  /** The sky, from overhead down to the horizon, and the haze that far things and the ground fade into. */
  overhead: 0x12063a, high: 0x3a1278, low: 0xd83a92, horizon: 0xff9a5c, haze: 0x2c0f4a,
  sunTop: 0xffc81e, sunBottom: 0xff2f88, sunStripe: 0x4a1266,
  ground: 0x0d0622, pavement: 0x180f34, road: 0x07060f,
  grid: 0xb01c9c, townGrid: 0x1596b4, roadLine: 0x22b8d8, dash: 0xc0a0d8,
  mountain: 0x1d0f38, mountainEdge: 0xe04ab8, farEdge: 0xa63aa8,
  /** Buildings' walls, and what their edges and everybody's cover glow. */
  walls: [0x1d1433, 0x181a3a, 0x26123a, 0x142036], edges: [0x28c8f0, 0xf05ab8, 0x5a86ff, 0xffa06a],
  cover: 0x2a1a48, crate: 0x4a2c62, crateEdge: 0xffa070, rock: 0x35285a, rockEdge: 0x6a78c8,
  cars: [0x8a2f74, 0x2c6a90, 0x54489c, 0xa89cc0, 0x23203a],
  trunk: 0x2a1c3c, leaves: [0xff6ab4, 0x3cc4e0],
};
/** How wide the glowing lines are, in units. */
const WIDE = { building: 0.075, cover: 0.06, mountain: 0.14, far: 0.4 };
/** The grid's squares are this big. */
export const GRID = 6;
/** High: lines, signs and the sun are this many times as bright, so they bloom, and how much of the picture does (see finish.ts). */
const BRIGHT = 2.6;
export const NEON_BLOOM = { threshold: 1.3, strength: 0.35 };
/** Signs breathe this slowly, in seconds, and by this much. Never make it under 2 s: nothing may flash. */
export const SIGN_PULSE = 5;
export const SIGN_SWING = 0.12;

/** Which way the setting sun is: down the main road. Its light comes from a bit higher up than it's drawn, so shadows aren't endless. */
export function neonSun(arena: Pick<Arena, 'seed'>): THREE.Vector3 {
  const { turned } = neonPlan(arena.seed);
  return turned ? new THREE.Vector3(14, 72, 88) : new THREE.Vector3(88, 72, 14);
}

/** What changes while you play: how much brighter lines are (1, or BRIGHT with bloom on). */
export interface NeonGlow { value: number }

const PARTS = /* glsl */ `
uniform float uGlow;
varying vec4 vEdge;
varying vec4 vLine;
/** 1 on a line \`wide\` across at 0 and 0 off it, and smooth between. Under a pixel wide, it dims instead. */
float lineAt( float away, float wide ) {
  float pixel = fwidth( away );
  float w = max( wide, pixel * 0.75 );
  return ( 1.0 - smoothstep( w - pixel * 0.5, w + pixel, away ) ) * pow( min( 1.0, wide / w ), 0.7 );
}
`;

/**
 * Makes a material glow along its lines. 'ground' has the grid and the roads on it, 'solid' has windows,
 * and 'far' is for the mountains past the edge: no light falls on them, and they melt into the haze at the foot, however far off they are. It goes in after the light's worked out, so it's the same at every
 * quality level, whichever lighting that has (see lighting.ts).
 */
function glowing(material: THREE.Material, glow: NeonGlow, kind: 'ground' | 'solid' | 'far', more: Record<string, { value: unknown }> = {}): void {
  const ground = kind === 'ground';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uGlow: glow, ...more });
    shader.vertexShader = `
      attribute vec4 aEdge;
      attribute vec4 aLine;
      attribute vec3 aMore;
      varying vec4 vEdge;
      varying vec4 vLine;
      varying vec3 vMore;
      ${ground ? 'varying vec2 vAt;' : ''}
    ${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vEdge = aEdge;
      vLine = aLine;
      vMore = aMore;
      ${ground ? 'vAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;' : ''}`)}`;
    shader.fragmentShader = `
      ${ground ? 'varying vec2 vAt; uniform vec3 uGrid; uniform vec3 uTownGrid; uniform vec3 uRoadLine; uniform vec3 uDash; uniform vec4 uTown;' : kind === 'solid' ? 'uniform sampler2D uWindows;' : ''}
      varying vec3 vMore;
      ${PARTS}
    ${shader.fragmentShader.replace('#include <opaque_fragment>', `
      {
        vec4 pixel = max( fwidth( vEdge ), vec4( 1e-5 ) );
        vec4 wide = max( vec4( vLine.a ), pixel * 0.75 );
        vec4 on = ( 1.0 - smoothstep( wide - pixel * 0.5, wide + pixel, vEdge ) ) * pow( min( vec4( 1.0 ), vec4( vLine.a ) / wide ), vec4( 0.55 ) );
        float edge = max( max( on.x, on.y ), max( on.z, on.w ) );
        // Smoothing a face's edges looks a little way past them, where this would be below 0.
        float nearest = max( 0.0, min( min( vEdge.x, vEdge.y ), min( vEdge.z, vEdge.w ) ) );
        // High: a soft glow beside each line.
        edge += ( uGlow - 1.0 ) * 0.1 * exp( -nearest * 3.0 ) * step( 0.001, vLine.a );
        vec3 neon = vLine.rgb * edge * uGlow;
        ${ground ? `
        // The grid, and the lines down a road: vMore is how far across the road this is, half its width (0 off it, below 0 where two cross), and how far along.
        vec3 lines = vec3( 0.0 );
        if ( abs( vMore.y ) < 0.5 ) {
          vec2 cell = abs( fract( vAt / ${GRID.toFixed(1)} + 0.5 ) - 0.5 ) * ${GRID.toFixed(1)};
          vec2 px = fwidth( vAt );
          vec2 w = max( vec2( 0.055 ), px * 0.75 );
          vec2 grid = ( 1.0 - smoothstep( w - px * 0.5, w + px, cell ) ) * pow( min( vec2( 1.0 ), vec2( 0.055 ) / w ), vec2( 0.7 ) );
          // So squashed together that there's more than one to a few pixels: an even shade instead.
          grid = mix( grid, vec2( 0.03 ), smoothstep( vec2( 1.2 ), vec2( 2.6 ), px ) );
          float shine = max( grid.x, grid.y ) + ( uGlow - 1.0 ) * 0.06 * exp( -min( cell.x, cell.y ) * 3.5 );
          vec2 past = max( uTown.xy - vAt, vAt - uTown.zw );
          float town = 1.0 - smoothstep( 0.0, 24.0, length( max( past, vec2( 0.0 ) ) ) );
          lines = mix( uGrid, uTownGrid, town ) * shine;
        } else if ( vMore.y > 0.0 ) {
          lines = uRoadLine * lineAt( abs( abs( vMore.x ) - vMore.y + 0.3 ), 0.09 );
          float dash = lineAt( abs( vMore.x ), 0.09 );
          // Far off, the dashes run together.
          float gap = fract( vMore.z / 6.0 );
          float soft = clamp( fwidth( vMore.z ) / 6.0, 0.02, 0.5 );
          lines += uDash * dash * mix( smoothstep( 0.5 + soft, 0.5 - soft, gap ), 0.5, smoothstep( 0.2, 0.5, soft ) );
        }
        #ifdef USE_FOG
          // Gone well before the haze takes the rest.
          lines *= 1.0 - smoothstep( fogFar * 0.5, fogFar * 0.88, vFogDepth );
        #endif
        // Not as much brighter as the rest at High, or it would look like the bounce pads.
        neon += lines * ( 1.0 + ( uGlow - 1.0 ) * 0.3 );` : kind === 'far' ? '' : `
        // Windows, and whole faces that glow by themselves.
        neon += texture2D( uWindows, vMore.xy ).rgb * ( 1.0 + ( uGlow - 1.0 ) * 0.2 ) + diffuseColor.rgb * vMore.z;`}
        outgoingLight += neon;
      }
      #include <opaque_fragment>`)}`;
    if (kind === 'far') shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, vMore.x );');
  };
  material.customProgramCacheKey = () => `neon-${kind}`;
}

/** Windows at dusk: 8 across and 8 up, most of them dark. The corner between them is black, for everything that hasn't got any. */
function windows(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000000';
  g.fillRect(0, 0, 256, 256);
  const random = seeded(1984);
  const lit = ['#c88a6a', '#a0588c', '#4a8fa8', '#b89ac0'];
  for (let i = 0; i < 8; i++) {
    for (let k = 0; k < 8; k++) {
      const roll = random();
      g.globalAlpha = 0.55 + random() * 0.45;
      g.fillStyle = roll < 0.3 ? lit[Math.floor(random() * lit.length)]! : '#1c1638';
      g.fillRect(i * 32 + 8, k * 32 + 7, 16, 18);
      // A blind half down, or a bar across.
      g.globalAlpha = 1;
      g.fillStyle = '#05030a';
      if (random() < 0.3) g.fillRect(i * 32 + 8, k * 32 + 7, 16, 8);
      g.fillRect(i * 32 + 15, k * 32 + 7, 2, 18);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Point = readonly [number, number, number];
/** A glowing line's color, and half how wide it is. */
type Line = [color: number, wide: number];
/** What a face has besides its color and lines: see `aMore` in the shader. */
type More = readonly (readonly [number, number, number])[];
const DARK: More = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
/** So far from an edge that it never glows. */
const NEVER = 1e4;

interface Part { at: number[]; normals: number[]; colors: number[]; edges: number[]; lines: number[]; more: number[] }

/** Collects flat faces with glowing edges, in a mesh for each chunk `chunk` across, or one for them all. */
export class NeonFaces {
  private parts = new Map<string, Part>();
  private color = new THREE.Color();
  private line = new THREE.Color();
  private chunk: number;
  constructor(chunk = Infinity) {
    this.chunk = chunk;
  }

  /**
   * A flat face with 3 or 4 corners, counterclockwise from the front. `glow` says which edges do:
   * the first is from the first corner to the second.
   */
  face(corners: readonly Point[], color: number, line: Line | null = null, glow: readonly boolean[] = [], more: More = DARK) {
    const [a, b, c] = corners as [Point, Point, Point];
    const normal = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    const n = corners.length;
    /** How far each corner is from each edge that glows. */
    const away = corners.map((p) => [0, 1, 2, 3].map((e) => {
      if (!line || e >= n || glow[e] === false) return NEVER;
      const [from, to] = [corners[e]!, corners[(e + 1) % n]!];
      const along = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      const out = new THREE.Vector3(p[0] - from[0], p[1] - from[1], p[2] - from[2]);
      const long = along.length();
      return long < 1e-6 ? NEVER : along.cross(out).length() / long;
    }));
    const middle = (k: 0 | 2) => corners.reduce((sum, p) => sum + p[k], 0) / n;
    const key = this.chunk === Infinity ? '' : `${Math.floor((middle(0) + HALF) / this.chunk)},${Math.floor((middle(2) + HALF) / this.chunk)}`;
    let part = this.parts.get(key);
    if (!part) this.parts.set(key, part = { at: [], normals: [], colors: [], edges: [], lines: [], more: [] });
    this.line.set(line?.[0] ?? 0);
    this.color.set(color);
    for (const i of n === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      part.at.push(...corners[i]!);
      part.normals.push(normal.x, normal.y, normal.z);
      part.colors.push(this.color.r, this.color.g, this.color.b);
      part.edges.push(...away[i]!);
      part.lines.push(this.line.r, this.line.g, this.line.b, line?.[1] ?? 0);
      part.more.push(...more[i]!);
    }
  }

  /** A box with no bottom. Its edges glow, but not where it meets the ground unless `foot`. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, line: Line | null, foot = false, fill = 0) {
    const more: More = [[0, 0, fill], [0, 0, fill], [0, 0, fill], [0, 0, fill]];
    for (const wall of wallsOf(x0, x1, y0, y1, z0, z1)) this.face(wall, color, line, [foot, true, true, true], more);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], color, line, [], more);
  }

  geometries(): THREE.BufferGeometry[] {
    return [...this.parts.values()].map((part) => {
      const geometry = new THREE.BufferGeometry();
      for (const [name, values, size] of [
        ['position', part.at, 3], ['normal', part.normals, 3], ['color', part.colors, 3], ['aEdge', part.edges, 4], ['aLine', part.lines, 4], ['aMore', part.more, 3],
      ] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
      return geometry;
    });
  }
}

/** A box's four walls, each from its bottom left corner, seen from outside. */
const wallsOf = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Point[][] => [
  [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
  [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
];

/** The materials everything on Neon shares. */
export function neonMaterials(arena: Arena, glow: NeonGlow): { ground: THREE.Material; solid: THREE.Material } {
  const color = (hex: number) => ({ value: new THREE.Color(hex) });
  const { turned } = neonPlan(arena.seed);
  const [x, z] = turned ? [TOWN.wide, TOWN.long] : [TOWN.long, TOWN.wide];
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  glowing(ground, glow, 'ground', {
    uGrid: color(NEON.grid), uTownGrid: color(NEON.townGrid), uRoadLine: color(NEON.roadLine), uDash: color(NEON.dash), uTown: { value: new THREE.Vector4(-x, -z, x, z) },
  });
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const map = windows();
  solid.addEventListener('dispose', () => map.dispose());
  glowing(solid, glow, 'solid', { uWindows: { value: map } });
  return { ground, solid };
}

/** The whole ground in one shape: the flat land and its roads, cut up along their edges so none lies on another, and the mountains' faces. */
export function neonGround(arena: Arena, far: number): THREE.BufferGeometry {
  const faces = new NeonFaces();
  const lines = (list: number[]) => [...new Set([-far, -HALF, HALF, far, ...list])].sort((a, b) => a - b);
  const xs = lines(arena.strips.flatMap((s) => [s.x0, s.x1]));
  const zs = lines(arena.strips.flatMap((s) => [s.z0, s.z1]));
  const within = (s: Strip, x: number, z: number) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let k = 0; k < zs.length - 1; k++) {
      const [x0, x1, z0, z1] = [xs[i]!, xs[i + 1]!, zs[k]!, zs[k + 1]!];
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const roads = arena.strips.filter((s) => s.look === 'road' && within(s, mx, mz));
      const paved = arena.strips.some((s) => s.look === 'sidewalk' && within(s, mx, mz));
      const corners: Point[] = [[x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]];
      let more = DARK;
      if (roads.length > 1) more = corners.map(() => [0, -1, 0] as const);
      else if (roads.length === 1) {
        const s = roads[0]!;
        const long = s.x1 - s.x0 > s.z1 - s.z0;
        const [middle, half] = long ? [(s.z0 + s.z1) / 2, (s.z1 - s.z0) / 2] : [(s.x0 + s.x1) / 2, (s.x1 - s.x0) / 2];
        more = corners.map(([x, , z]) => (long ? [z - middle, half, x + HALF] as const : [x - middle, half, z + HALF] as const));
      }
      faces.face(corners, roads.length > 0 ? NEON.road : paved ? NEON.pavement : NEON.ground, null, [], more);
    }
  }
  for (const hill of arena.hills) for (const face of facesOf(hill as Fold)) faces.face(face, NEON.mountain, [NEON.mountainEdge, WIDE.mountain]);
  return faces.geometries()[0]!;
}

/** Draws something solid, with its glowing edges. */
export function drawNeon(faces: NeonFaces, b: Box, arena: Arena): void {
  const { x0, x1, z0, z1, h, y = 0 } = b;
  const edge = NEON.edges[b.tint % NEON.edges.length]!;
  switch (b.look) {
    case 'building': return drawBuilding(faces, b, arena);
    case 'car': return drawCar(faces, b);
    case 'crate': return drawCrate(faces, (x0 + x1) / 2, y, (z0 + z1) / 2, h - y);
    case 'rock': {
      // A lump of crystal: every one of its 20 faces is its own.
      const shape = new THREE.IcosahedronGeometry(1, 0);
      shape.rotateY((b.tint % 628) / 100).computeBoundingBox();
      // As big as what stops you, and a little way into the ground.
      const size = shape.boundingBox!.getSize(new THREE.Vector3());
      const foot = y - (h - y) * 0.35;
      shape.translate(0, -shape.boundingBox!.min.y, 0).scale((x1 - x0) / size.x, (h - foot) / size.y, (z1 - z0) / size.z).translate((x0 + x1) / 2, foot, (z0 + z1) / 2);
      const at = shape.getAttribute('position');
      const corner = (i: number): Point => [at.getX(i), at.getY(i), at.getZ(i)];
      for (let i = 0; i < at.count; i += 3) faces.face([corner(i), corner(i + 1), corner(i + 2)], NEON.rock, [NEON.rockEdge, 0.035]);
      shape.dispose();
      return;
    }
    case 'pyramid': {
      faces.box(x0, x1, y, h, z0, z1, NEON.cover, [edge, WIDE.cover]);
      const tip: Point = [(x0 + x1) / 2, h + ROOFS.pyramid!.rise, (z0 + z1) / 2];
      const line: Line = [edge, WIDE.cover];
      for (const [p, q] of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]] as const) {
        faces.face([[p[0], h, p[1]], [q[0], h, q[1]], tip], NEON.cover, line);
      }
      return;
    }
    default: return faces.box(x0, x1, y, h, z0, z1, NEON.cover, [edge, WIDE.cover]);
  }
}

/** A crate, `size` each way, standing at (x, y, z): glowing edges with a cross on each side. Someone in disguise looks just the same. */
export function drawCrate(faces: NeonFaces, x: number, y: number, z: number, size: number): void {
  const half = size / 2;
  const line: Line = [NEON.crateEdge, 0.05];
  for (const wall of wallsOf(x - half, x + half, y, y + size, z - half, z + half)) {
    const [a, b, c, d] = wall as [Point, Point, Point, Point];
    // Two faces, so the edge between them makes a brace from corner to corner.
    faces.face([a, b, c], NEON.crate, line);
    faces.face([a, c, d], NEON.crate, line);
  }
  faces.face([[x - half, y + size, z + half], [x + half, y + size, z + half], [x + half, y + size, z - half], [x - half, y + size, z - half]], NEON.crate, line);
}

/** How big a window is, with the wall round it. */
const WINDOW = { wide: 2.2, high: 2.9 };

function drawBuilding(faces: NeonFaces, b: Box, arena: Arena): void {
  const { x0, x1, z0, z1, h, y = 0 } = b;
  const edge = NEON.edges[b.tint % NEON.edges.length]!;
  const wall = NEON.walls[(b.tint >> 2) % NEON.walls.length]!;
  const line: Line = [edge, WIDE.building];
  const shop = y + 3.1;
  for (const [n, c] of wallsOf(x0, x1, y, h, z0, z1).entries()) {
    const long = n < 2 ? x1 - x0 : z1 - z0;
    const [p, q] = [c[0]!, c[1]!];
    // The ground floor is plain, and the floors above have windows.
    faces.face([p, q, [q[0], shop, q[2]], [p[0], shop, p[2]]], wall, line, [false, true, true, true]);
    const [across, up] = [Math.max(1, Math.round(long / WINDOW.wide)) / 8, Math.max(1, Math.round((h - shop) / WINDOW.high)) / 8];
    const [u, v] = [((b.tint + n * 3) % 8) / 8, ((b.tint >> 3) % 8) / 8];
    faces.face([[p[0], shop, p[2]], [q[0], shop, q[2]], [q[0], h, q[2]], [p[0], h, p[2]]], wall, line, [false, true, true, true], [[u, v, 0], [u + across, v, 0], [u + across, v + up, 0], [u, v + up, 0]]);
  }
  faces.face([[x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0]], 0x1a1230, line);
  // A way in and a wide window on the side that faces the main road.
  const front = frontOf(b, arena);
  const other = NEON.edges[(b.tint + 1) % NEON.edges.length]!;
  front.panel(faces, -front.long / 2 + 1, -front.long / 2 + 2.5, y, y + 2.4, 0.1, 0x120a20, [other, 0.05], 0);
  if (front.long > 6) front.panel(faces, -front.long / 2 + 3.2, front.long / 2 - 0.9, y + 0.6, y + 2.5, 0.1, b.tint % 2 ? 0x5a2c58 : 0x1f5064, [other, 0.04], 0.7);
}

/** The side of a building that faces the main road: where its middle is, how long it is, and a way to stick something flat on it. */
function frontOf(b: Box, arena: Arena) {
  const { turned } = neonPlan(arena.seed);
  const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const out = (turned ? mx : mz) > 0 ? -1 : 1;
  const long = turned ? b.z1 - b.z0 : b.x1 - b.x0;
  /** Where something is, `a` along the front to the right as you look at it, and `poke` out from it. */
  const at = (a: number, up: number, poke: number): Point => {
    if (turned) return [(out > 0 ? b.x1 : b.x0) + out * poke, up, mz - out * a];
    return [mx + out * a, up, (out > 0 ? b.z1 : b.z0) + out * poke];
  };
  return {
    long, at,
    panel(faces: NeonFaces, a0: number, a1: number, y0: number, y1: number, poke: number, color: number, line: Line, fill: number) {
      const more: More = [[0, 0, fill], [0, 0, fill], [0, 0, fill], [0, 0, fill]];
      faces.face([at(a0, y0, poke), at(a1, y0, poke), at(a1, y1, poke), at(a0, y1, poke)], color, line, [], more);
    },
  };
}

/** A parked car: a low wedge with a light strip all round it. */
function drawCar(faces: NeonFaces, b: Box): void {
  const y = b.y ?? 0;
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  const [long, wide] = alongX ? [b.x1 - b.x0, b.z1 - b.z0] : [b.z1 - b.z0, b.x1 - b.x0];
  const front = b.tint % 2 ? 1 : -1;
  const color = NEON.cars[b.tint % NEON.cars.length]!;
  const line: Line = [NEON.edges[(b.tint >> 1) % NEON.edges.length]!, 0.025];
  const half = wide / 2 - 0.08;
  // Along the car from its tail (0) to its nose, up, and across. It's only ever turned, never mirrored, so faces stay the right way round.
  const at = (a: number, up: number, w: number): Point => {
    const [forward, side] = [(a - long / 2) * front, w * front];
    return alongX ? [mx + forward, y + up, mz + side] : [mx + side, y + up, mz - forward];
  };
  /** A slice of the car between two places along it, each with how high it goes and half how wide it is: both sides and the top. */
  const slice = (a0: number, a1: number, foot: number, up0: number, up1: number, in0: number, in1: number, side: number, top: number, glow: Line | null) => {
    faces.face([at(a0, foot, in0), at(a1, foot, in1), at(a1, up1, in1), at(a0, up0, in0)], side, glow, [false, false, true, false]);
    faces.face([at(a1, foot, -in1), at(a0, foot, -in0), at(a0, up0, -in0), at(a1, up1, -in1)], side, glow, [false, false, true, false]);
    faces.face([at(a0, up0, in0), at(a1, up1, in1), at(a1, up1, -in1), at(a0, up0, -in0)], top, glow, [true, false, true, false]);
  };
  const tail = long - 0.05;
  slice(0.05, 2.6, 0.28, 0.98, 0.86, half, half, color, color, line);
  slice(2.6, tail, 0.28, 0.86, 0.55, half, half - 0.06, color, color, line);
  faces.face([at(0.05, 0.28, -half), at(0.05, 0.28, half), at(0.05, 0.98, half), at(0.05, 0.98, -half)], color, line, [false, false, true, false]);
  faces.face([at(tail, 0.28, half - 0.06), at(tail, 0.28, 0.06 - half), at(tail, 0.55, 0.06 - half), at(tail, 0.55, half - 0.06)], color, line, [false, false, true, false]);
  // The cabin: dark glass, sloping down to the nose, under a flat roof.
  const glass = 0x10162c;
  slice(0.35, 1.0, 0.9, 1.0, 1.46, half - 0.1, half - 0.25, glass, glass, null);
  slice(1.0, 2.1, 0.9, 1.46, 1.46, half - 0.25, half - 0.25, glass, color, line);
  slice(2.1, 3.2, 0.7, 1.46, 0.78, half - 0.25, half - 0.12, glass, glass, null);
  // Lights: a soft orange bar across the back, and two pale ones in front.
  const lit: More = [[0, 0, 1.2], [0, 0, 1.2], [0, 0, 1.2], [0, 0, 1.2]];
  faces.face([at(0.02, 0.66, 0.1 - half), at(0.02, 0.66, half - 0.1), at(0.02, 0.8, half - 0.1), at(0.02, 0.8, 0.1 - half)], 0xd8683c, null, [], lit);
  for (const w of [-0.62, 0.62]) faces.face([at(tail + 0.03, 0.4, w + 0.22), at(tail + 0.03, 0.4, w - 0.22), at(tail + 0.03, 0.5, w - 0.22), at(tail + 0.03, 0.5, w + 0.22)], 0xd8d0f0, null, [], lit);
  // Wheels: flat eight-sided plates, as that's all that shows.
  for (const a of [0.95, long - 1]) {
    for (const side of [-1, 1]) {
      const rim = (i: number) => at(a + Math.cos((i + 0.5) * Math.PI / 4) * 0.37 * side, 0.37 + Math.sin((i + 0.5) * Math.PI / 4) * 0.37, side * (half + 0.04));
      for (const [i, glow] of [[0, [true, true, true, false]], [3, [true, true, true, false]]] as const) faces.face([rim(i), rim(i + 1), rim(i + 2), rim(i + 3)], 0x08060e, line, glow);
      faces.face([rim(3), rim(6), rim(7), rim(0)], 0x08060e, line, [false, true, true, false]);
    }
  }
}

/** The low wall round the edge of the map, with a glowing rail. */
export function drawEdge(faces: NeonFaces): void {
  const e = HALF;
  const step = 60;
  for (let from = -e; from < e; from += step) {
    for (const side of [-1, 1]) {
      const [near, far] = [Math.min(side * e, side * (e + 1)), Math.max(side * e, side * (e + 1))];
      faces.box(from, from + step, 0, 1.1, near, far, NEON.cover, [NEON.roadLine, 0.07]);
      faces.box(near, far, 0, 1.1, from, from + step, NEON.cover, [NEON.roadLine, 0.07]);
    }
  }
}

/** The mountains past the edge of the map, in front of the sky: only to look at. Lower where the sun goes down. */
export function neonScenery(arena: Arena, glow: NeonGlow): THREE.Mesh {
  const random = seeded(arena.seed ^ 0x1984);
  const faces = new NeonFaces();
  const sun = neonSun(arena).setY(0).normalize();
  const body = new THREE.Color(NEON.mountain);
  const count = 30;
  for (let i = 0; i < count; i++) {
    const angle = ((i + random() * 0.7) / count) * Math.PI * 2;
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const towards = dx * sun.x + dz * sun.z;
    const r = 70 + random() * 55;
    // Never so close that one leans over the edge of the map.
    const out = HALF * 1.42 + 30 + r + random() * 90;
    const shape = foldMountain(dx * out, dz * out, r, towards > 0.86 ? 0.45 + random() * 0.15 : 1.15 + random() * 0.6, random);
    for (const face of facesOf(shape)) {
      const normal = new THREE.Vector3(face[1][0] - face[0][0], face[1][1] - face[0][1], face[1][2] - face[0][2])
        .cross(new THREE.Vector3(face[2][0] - face[0][0], face[2][1] - face[0][1], face[2][2] - face[0][2])).normalize();
      // Lit from the sun's side, and melting into the haze at the foot.
      const shade = 0.75 + 0.6 * Math.max(0, normal.dot(sun));
      faces.face(face, body.clone().multiplyScalar(shade).getHex(), [NEON.farEdge, WIDE.far], [], face.map(([, y]) => [Math.max(0, 1 - y / (shape.h * 0.6)), 0, 0] as const));
    }
  }
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  glowing(material, glow, 'far');
  return new THREE.Mesh(faces.geometries()[0]!, material);
}

/** The evening sky: deep purple overhead, hot pink and orange at the horizon, a few stars, and the huge striped sun. Drawn per pixel, with next to no sums in it. */
export function neonSky(arena: Arena, glow: NeonGlow): THREE.Group {
  const color = (hex: number) => ({ value: new THREE.Color(hex) });
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uGlow: glow, overhead: color(NEON.overhead), high: color(NEON.high), low: color(NEON.low), horizon: color(NEON.horizon), ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      sunTop: color(NEON.sunTop), sunBottom: color(NEON.sunBottom), sunStripe: color(NEON.sunStripe), toSun: { value: neonSun(arena).setY(0).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGlow;
      uniform vec3 overhead, high, low, horizon, fogColor, sunTop, sunBottom, sunStripe, toSun;
      varying vec3 vWorld;
      void main() {
        vec3 d = normalize(vWorld - cameraPosition);
        float towards = dot(d.xz, toSun.xz);
        float warm = 0.5 + 0.5 * towards;
        // Pink and orange low down, most of all round the sun.
        float up = max(d.y, 0.0);
        vec3 c = mix(high, overhead, smoothstep(0.12, 0.75, up));
        c = mix(c, low, exp(-up * mix(9.0, 4.6, warm)) * mix(0.5, 1.0, warm));
        c = mix(c, horizon, exp(-up * 17.0) * warm * warm);
        // The sun, on a flat plane out in front.
        vec2 p = vec2(dot(d.xz, vec2(-toSun.z, toSun.x)), d.y) / max(towards, 0.001);
        vec2 off = p - vec2(0.0, 0.235);
        float far = length(off);
        float soft = fwidth(far) + 0.0005;
        float disc = towards > 0.0 ? 1.0 - smoothstep(0.215 - soft, 0.215 + soft, far) : 0.0;
        float t = clamp(off.y / 0.43 + 0.5, 0.0, 1.0);
        // Stripes across its lower part, thicker the lower they are.
        float n = t * 13.0;
        float thick = clamp(0.64 - t * 1.05, 0.0, 1.0);
        float blur = fwidth(n) + 0.02;
        float stripe = smoothstep(thick + blur, thick - blur, abs(fract(n) - 0.5) * 2.0) * step(0.02, thick);
        vec3 sun = mix(sunBottom, sunTop, smoothstep(0.15, 0.85, t)) * (1.0 + (uGlow - 1.0) * 0.35);
        sun = mix(sun, mix(sunStripe, c, 0.35), stripe);
        // High: a wide haze of light round it.
        if (towards > 0.0) c += low * (uGlow - 1.0) * 0.16 * exp(-max(0.0, far - 0.215) * 7.0);
        c = mix(c, sun, disc * smoothstep(-0.004, 0.004, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // The ground melts into the same haze, which three.js mixes in last too.
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(0.012, -0.012, d.y));
      }`,
    side: THREE.BackSide, depthWrite: false, fog: true,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
  dome.renderOrder = -2;
  const random = seeded(arena.seed + 13);
  const spots: number[] = [];
  for (let i = 0; i < 170; i++) {
    const angle = random() * Math.PI * 2;
    const up = 0.3 + random() * 0.68;
    const flat = Math.sqrt(1 - up * up);
    spots.push(Math.cos(angle) * flat * 840, up * 840, Math.sin(angle) * flat * 840);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  const stars = new THREE.Points(shape, new THREE.PointsMaterial({ color: 0xcfc4ff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false, depthWrite: false }));
  stars.renderOrder = -1;
  const sky = new THREE.Group();
  sky.add(dome, stars);
  return sky;
}

/** The signs over the shops, all made up. The first four are in every town. */
const SIGNS: readonly [name: string, kind: string, color: string, kindColor: string][] = [
  ['Claw & Order', 'ARCADE', '#ff6ec4', '#6fe3ff'], ['Wobbly Wheels', 'ROLLER RINK', '#6fe3ff', '#ff9a70'],
  ['The Soggy Fry', 'DINER', '#ff9a70', '#ff8fd0'], ['Tape Ape', 'VIDEO RENTALS', '#b6a0ff', '#6fe3ff'],
  ['Really Big Hair', 'SALON', '#ff8fd0', '#b6a0ff'], ['Sock Galaxy', 'JUST SOCKS', '#6fe3ff', '#ff8fd0'],
  ['Duck Dry', 'CLEANERS', '#ff9a70', '#6fe3ff'], ['Nacho Problem', 'SNACK BAR', '#ff6ec4', '#ff9a70'],
  ['Beep Boop', 'PHONES & FAX', '#b6a0ff', '#ff8fd0'], ['Lobster Laser', 'TAG & TANNING', '#6fe3ff', '#ff6ec4'],
  ['Gym Shorts', 'AEROBICS', '#ff8fd0', '#6fe3ff'], ['Toast Hospital', 'TOASTER REPAIR', '#ff9a70', '#b6a0ff'],
];
const [SIGN_COLUMNS, SIGN_ROWS] = [3, 4];

/** Every sign on one picture, as glowing tubes on a dark board. */
function signBoard(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const [w, h] = [340, 128];
  [c.width, c.height] = [w * SIGN_COLUMNS, h * SIGN_ROWS];
  const g = c.getContext('2d')!;
  g.fillStyle = '#0d0718';
  g.fillRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIGNS.forEach(([name, kind, color, kindColor], i) => {
    const [x, y] = [(i % SIGN_COLUMNS) * w, Math.floor(i / SIGN_COLUMNS) * h];
    g.strokeStyle = kindColor;
    g.lineWidth = 4;
    g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    g.font = "400 46px 'Lilita One', sans-serif";
    g.fillStyle = color;
    g.fillText(name, x + w / 2, y + 50, w - 40);
    g.font = "800 24px 'Nunito Variable', sans-serif";
    g.fillStyle = kindColor;
    g.fillText(kind, x + w / 2, y + 95, w - 40);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The signs, in one mesh: one over every other shop or so along the main road. \`update\` makes them breathe. */
export function neonSigns(arena: Arena, glow: NeonGlow): { mesh: THREE.Mesh; update(time: number): void } | null {
  const { turned } = neonPlan(arena.seed);
  const shops = arena.boxes.filter((b) => b.look === 'building' && Math.min(Math.abs(turned ? b.x0 : b.z0), Math.abs(turned ? b.x1 : b.z1)) < MAIN_ROAD + 6);
  if (shops.length === 0) return null;
  // The nearest to the middle of town first, so the four every town has are easy to find.
  const middle = (b: Box) => Math.abs(turned ? b.z0 + b.z1 : b.x0 + b.x1);
  shops.sort((a, b) => middle(a) - middle(b));
  const at: number[] = [];
  const uvs: number[] = [];
  shops.forEach((b, i) => {
    const front = frontOf(b, arena);
    // Never up over the roof of a low one.
    const long = Math.min(front.long - 1, 8, (b.h - (b.y ?? 0) - 2.8) * (340 / 128));
    const high = (long * 128) / 340;
    const y = (b.y ?? 0) + 2.7;
    const [l, r, lo, hi] = [-long / 2, long / 2, y, y + high];
    const n = i % SIGNS.length;
    const [u, v] = [(n % SIGN_COLUMNS) / SIGN_COLUMNS, 1 - (Math.floor(n / SIGN_COLUMNS) + 1) / SIGN_ROWS];
    const corners = [[l, lo, u, v], [r, lo, u + 1 / SIGN_COLUMNS, v], [r, hi, u + 1 / SIGN_COLUMNS, v + 1 / SIGN_ROWS], [l, hi, u, v + 1 / SIGN_ROWS]] as const;
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [a, up, cu, cv] = corners[k]!;
      at.push(...front.at(a, up, 0.24));
      uvs.push(cu, cv);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const material = new THREE.MeshBasicMaterial({ map: signBoard(), side: THREE.DoubleSide });
  return {
    mesh: new THREE.Mesh(geometry, material),
    update(time) {
      const breath = 1 - SIGN_SWING / 2 + (SIGN_SWING / 2) * Math.sin((time / SIGN_PULSE) * Math.PI * 2);
      material.color.setScalar(breath * (1 + (glow.value - 1) * 0.45));
    },
  };
}

/** How bright lines are drawn: brighter when bright things bloom. */
export const neonGlow = (bloom: boolean): number => (bloom ? BRIGHT : 1);

/** Each material with a light rim, made once from the plain one it's like. */
const rims = new WeakMap<THREE.Material, THREE.Material>();
/** How bright the light round the edge of people is. */
const RIM = 0.45;

/**
 * Gives somebody a pale light round their edges, like the sky behind them catching them, so they can't
 * vanish against the dark. It's part of their own materials: no more to draw, and no real light.
 */
export function rimLight(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    const plain = mesh.material;
    if (!(plain instanceof THREE.MeshStandardMaterial) || plain.transparent) return;
    let rimmed = rims.get(plain);
    if (!rimmed) {
      rimmed = plain.clone();
      rimmed.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          float rim = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
          outgoingLight += vec3( 0.78, 0.7, 1.0 ) * ${RIM.toFixed(2)} * ( 0.08 + rim * rim );
          #include <opaque_fragment>`);
      };
      rimmed.customProgramCacheKey = () => 'neon-rim';
      rims.set(plain, rimmed);
      // Somebody already lit this way stays as they are.
      rims.set(rimmed, rimmed);
    }
    mesh.material = rimmed;
  });
}

/** Palm leaves glow a little in their own color, so they show in the dark. Keeps whatever else has been done to the material. */
export function glowLeaves(material: THREE.Material): void {
  const [hook, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, renderer) => {
    hook.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.3;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => `neon-leaves/${key}`;
}
