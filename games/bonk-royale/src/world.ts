import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DISGUISES_ON, groundAt, HALF, INLAND, isGentle, leanAt, ROOFS, SHORE, isFree, seeded, slopeAt, trunkHeight, trunkRadius } from './arena.ts';
import type { Arena, Box, MapKind, Strip } from './arena.ts';
import { CRATE_SIZE, PALM_SIZE, propFor, TREE_SIZE } from './disguise.ts';
import type { DisguiseKind, Prop } from './disguise.ts';
import { layDashes, layLand } from './land.ts';
import { drawCrate, drawEdge, drawNeon, glowLeaves, NEON, NEON_BLOOM, neonGlow, neonGround, neonMaterials, neonScenery, neonSigns, neonSky, neonSun, NeonFaces } from './neon.ts';
import { has } from './quality.ts';
import * as surfaces from './textures.ts';
import type { Surface } from './textures.ts';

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
/** High: how far the foam where the sea meets the sand washes in and out, as a share of its width. */
const FOAM_WASH = 0.12;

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
 */
function sway(material: THREE.Material, wind: Wind, amount: number, from: number, to: number, key: string, lawn = false): void {
  const time = wind.time;
  material.onBeforeCompile = (shader) => {
    // Grass is lit like the lawn it grows on, from above, on both sides of every blade, so a tuft
    // with the sun behind it isn't a dark smudge.
    if (lawn) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );');
    if (lawn) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
    shader.uniforms.uWindTime = time;
    shader.uniforms.uWindStrength = wind.strength;
    shader.vertexShader = 'uniform float uWindTime;\nuniform float uWindStrength;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 root = vec3(0.0);
        #ifdef USE_INSTANCING
          root = instanceMatrix[3].xyz;
        #endif
        root = (modelMatrix * vec4(root, 1.0)).xyz;
        float bend = smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, transformed.y);
        float phase = root.x * 0.21 + root.z * 0.17;
        float gust = 0.55 + 0.45 * sin(uWindTime * 0.35 + root.x * 0.013 + root.z * 0.009);
        float s = sin(uWindTime * 1.7 + phase) * 0.75 + sin(uWindTime * 3.9 + phase * 2.3 + transformed.y) * 0.25;
        transformed.xz += vec2(s, s * 0.6) * ${amount.toFixed(3)} * bend * gust * uWindStrength;
      }`);
  };
  material.customProgramCacheKey = () => key;
}

/** A material's shadow that sways with it, so the shadows on itself stay put. */
function swayingShadow(wind: Wind, amount: number, from: number, to: number, key: string): THREE.MeshDepthMaterial {
  const depth = new THREE.MeshDepthMaterial();
  sway(depth, wind, amount, from, to, key);
  return depth;
}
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
  /** The fog's color, if it isn't the horizon's. */
  fog?: number;
  /** How strong the sun and the light from the sky are, and that light's colors from above and below, if they aren't the usual. */
  light?: { sun: number; sky: number; above: number; below: number };
  /** High: how much of the picture blooms, if it isn't the usual (see finish.ts). */
  bloom?: { threshold: number; strength: number };
}
/** How strong the sun and the light from the sky are, on most maps. */
const LIGHT = { sun: 2.4, sky: 0.55 };
export const MOODS: Record<MapKind, Mood> = {
  city: { sky: 0x5aa8e6, horizon: 0xcfe6f2, ground: 0x8a8578, sun: 0xfff1d6, fogNear: 70, fogFar: 260 },
  island: { sky: 0x3fa9f0, horizon: 0xd8f3ff, ground: 0xc9b98a, sun: 0xfff6e0, fogNear: 90, fogFar: 320 },
  suburbs: { sky: 0x6cb3e8, horizon: 0xf6e3c8, ground: 0x7d8f5a, sun: 0xffe2b8, fogNear: 80, fogFar: 280 },
  forest: { sky: 0x7fb0c9, horizon: 0xc4d9c4, ground: 0x4c5a3a, sun: 0xf3f0d2, fogNear: 35, fogFar: 170 },
  // Everything big is so dark that people need a lot of light to stand out as well as they do by day.
  neon: {
    sky: NEON.overhead, horizon: NEON.low, ground: NEON.ground, sun: 0xffb8a8, fogNear: 90, fogFar: 280, fog: NEON.haze,
    light: { sun: 2.6, sky: 1.5, above: 0xd8c8ff, below: 0x9a6ac0 }, bloom: NEON_BLOOM,
  },
};

const BUILDING = [0xb5654a, 0xd8c7a6, 0x9aa3ab, 0x6f8f8a, 0xc98f5d, 0x8c6f63, 0xe0dccf];
const HOUSE = [0xf2e8d5, 0xc9d8e6, 0xe8d7a8, 0xd9b8a8, 0xbfd3b7, 0xf0f0ea];
const ROOF = [0x7a3b2e, 0x4a4f57, 0x6b4a32, 0x3f5a6b];
const CAR = [0xc8372d, 0x2f6fb5, 0xe8e8e8, 0x2b2b2b, 0xd9b23a, 0x3c8a5a, 0x8a8f96];

interface Part { positions: number[]; normals: number[]; colors: number[]; uvs: number[] }

/** Lifts every face drawn while it's set, for something standing on a hill. */
let lift = 0;
/** And leans every face drawn while it's set, for something lying along a gentle slope. */
let leaning: Box | null = null;

/** Collects flat faces into one mesh for each chunk, each face with its own color. */
class Faces {
  private parts = new Map<string, Part>();
  private color = new THREE.Color();

  setColor(color: number, shade = 1) {
    this.color.set(color).multiplyScalar(shade);
  }

  /** Corners go round counterclockwise seen from the front. `u` and `v` say how often a texture repeats. */
  quad(c: number[][], u = 1, v = 1) {
    const normal = new THREE.Vector3()
      .crossVectors(
        new THREE.Vector3(c[1]![0]! - c[0]![0]!, c[1]![1]! - c[0]![1]!, c[1]![2]! - c[0]![2]!),
        new THREE.Vector3(c[2]![0]! - c[0]![0]!, c[2]![1]! - c[0]![1]!, c[2]![2]! - c[0]![2]!),
      )
      .normalize();
    const uv = [[0, 0], [u, 0], [u, v], [0, v]];
    // Each face goes in the chunk its middle is in.
    const key = chunkOf(c.reduce((sum, p) => sum + p[0]!, 0) / c.length, c.reduce((sum, p) => sum + p[2]!, 0) / c.length);
    let part = this.parts.get(key);
    if (!part) this.parts.set(key, (part = { positions: [], normals: [], colors: [], uvs: [] }));
    for (const i of c.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      part.positions.push(c[i]![0]!, c[i]![1]! + lift + (leaning ? leanAt(leaning, c[i]![0]!, c[i]![2]!) : 0), c[i]![2]!);
      part.normals.push(normal.x, normal.y, normal.z);
      part.colors.push(this.color.r, this.color.g, this.color.b);
      part.uvs.push(...uv[i]!);
    }
  }

  /** Four walls. `tile` is the size of one texture repeat, or 0 to stretch it once. */
  sides(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile = 0) {
    const times = (n: number) => (tile ? Math.max(1, Math.round(n / tile)) : 1);
    const [u, w, v] = [times(x1 - x0), times(z1 - z0), times(y1 - y0)];
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], u, v);
    this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], u, v);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], w, v);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], w, v);
  }

  /**
   * Flat ground marking laid over the hills: split into squares about `cell` across, each corner
   * `y` above the ground there.
   */
  draped(x0: number, x1: number, y: number, z0: number, z1: number, tile: number, ground: (x: number, z: number) => number, cell = 2) {
    const [nx, nz] = [Math.max(1, Math.ceil((x1 - x0) / cell)), Math.max(1, Math.ceil((z1 - z0) / cell))];
    const [sx, sz] = [(x1 - x0) / nx, (z1 - z0) / nz];
    const at = (x: number, z: number) => [x, ground(x, z) + y, z];
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        const [a, b, c0, c1] = [x0 + i * sx, x0 + (i + 1) * sx, z0 + k * sz, z0 + (k + 1) * sz];
        this.quad([at(a, c1), at(b, c1), at(b, c0), at(a, c0)], sx / tile, sz / tile);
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

  /** One mesh for each chunk, all sharing the material. */
  meshes(material: THREE.Material): THREE.Mesh[] {
    return [...this.parts.values()].map((part) => {
      const geometry = new THREE.BufferGeometry();
      const add = (name: string, values: number[], size: number) =>
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
      add('position', part.positions, 3);
      add('normal', part.normals, 3);
      add('color', part.colors, 3);
      add('uv', part.uvs, 2);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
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
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8d98a6, roughness: 1, fog: false }),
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

function surfaceMaterial(surface: Surface, rough = 0.95, tint = true): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: tint, map: surface.map, roughness: rough, metalness: 0,
    roughnessMap: surface.rough ?? null, bumpMap: surface.map, bumpScale: surface.bump ?? 1,
  });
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
  /** Keeps the sun's shadows around the player. */
  follow(x: number, z: number): void;
  update(time: number): void;
  /** Light from the whole sky, for shiny things to reflect. Free it when the map goes. */
  environment(renderer: THREE.WebGLRenderer): THREE.Texture;
  /**
   * Draws at this rung of the quality ladder (see quality.ts), straight away. Shadows, the sky
   * and the clouds follow it either way; grass, wind and the sea's extras only come back on if
   * the map was built with them, and otherwise wait for the next map.
   */
  setRung(rung: number): void;
}

/** From up on the giant pigeon the fog reaches this far, on a map where it's closer (see `rise`). */
const FOG_HIGH = 300;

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
  const solid = (rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
  const neon = arena.kind === 'neon';
  const painted = new Map<() => Surface, Surface>();
  /** A surface, painted the first time it's asked for. Neon has next to none, so it loads quicker. */
  const paint = (surface: () => Surface): Surface => {
    let made = painted.get(surface);
    if (!made) painted.set(surface, made = surface());
    return made;
  };
  const look = {
    get asphalt() { return paint(surfaces.asphalt); }, get grass() { return paint(surfaces.grass); }, get paving() { return paint(surfaces.paving); },
    get sand() { return paint(surfaces.sand); }, get gravel() { return paint(surfaces.gravel); }, get dirt() { return paint(surfaces.dirt); },
    get office() { return paint(surfaces.officeWall); }, get shop() { return paint(surfaces.shopFront); }, get siding() { return paint(surfaces.siding); },
    get shingles() { return paint(surfaces.shingles); }, get crate() { return paint(surfaces.crateWood); }, get bark() { return paint(surfaces.bark); },
    get leaves() { return paint(surfaces.leaves); }, get boards() { return paint(surfaces.boards); },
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
  const toSun = neon ? neonSun(arena) : TO_SUN;
  /** Neon: how bright its lines are, its sky, and its signs (see neon.ts). */
  const glow = { value: 1 };
  let eveningSky: THREE.Group | null = null;
  const signs = neon ? neonSigns(arena, glow) : null;
  // Made in setRung.
  let clouds: THREE.Mesh | null = null;
  let cloudsLit = false;

  // --- The ground ---
  const height = (x: number, z: number) => groundAt(arena, x, z);
  /** Lifts a flat, lying-down shape's corners to the ground, hills, valleys and all. */
  const raised = (geometry: THREE.BufferGeometry) => {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + height(position.getX(i), position.getZ(i)));
    geometry.computeVertexNormals();
    return geometry;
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
  const groundSurface = {
    get base() { return baseGrass ? look.grass : look.dirt; }, get road() { return look.asphalt; }, get sidewalk() { return look.paving; },
    get lawn() { return look.grass; }, get sand() { return look.sand; }, get path() { return look.gravel; },
  };
  if (arena.round) {
    waterNormals = surfaces.waves();
    waterNormals.repeat.set(90, 90);
    water = new THREE.Mesh(
      new THREE.PlaneGeometry(far * 2, far * 2).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x1d84bd, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.9,
        normalMap: waterNormals, normalScale: new THREE.Vector2(0.45, 0.45),
      }),
    );
    // High: a second, smaller set of ripples drifts across the first, so the sea never looks tiled.
    const waterMaterial = water.material as THREE.MeshStandardMaterial;
    if (built('sea')) waterMaterial.onBeforeCompile = (shader) => {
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
      foamMap = surfaces.foam();
      const inner = SHORE + 9;
      const outer = SHORE + 16;
      const around = 360;
      const ring = new THREE.RingGeometry(inner, outer, around, 1);
      const uv = ring.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((k % (around + 1)) / around) * 70, Math.floor(k / (around + 1)));
      foam = new THREE.Mesh(
        ring.rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: foamMap, transparent: true, depthWrite: false, roughness: 0.9 }),
      );
      foam.position.y = -0.56;
      foam.renderOrder = 1;
      world.add(foam);
    }
    // Round ground has 0 to 1 texture coordinates, so it needs its own, repeated copies.
    const disc = (radius: number, y: number, color: number, surface: Surface, repeat: number) => {
      const map = surface.map.clone();
      map.repeat.set(repeat, repeat);
      map.needsUpdate = true;
      const material = surfaceMaterial({ ...surface, map }, 0.95, false);
      material.color.set(color);
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 160).rotateX(-Math.PI / 2), material);
      mesh.position.y = y;
      mesh.receiveShadow = true;
      world.add(mesh);
    };
    disc(SHORE + 10, -0.25, 0xd9c58e, look.sand, 62);
    disc(SHORE + 4, -0.02, 0xead8a4, look.sand, 62);
    if (arena.hills.length === 0) disc(INLAND, 0, 0x7fb85a, look.grass, 54);
    else {
      // The grass is a disc of rings, raised over the hills.
      const map = look.grass.map.clone();
      map.repeat.set(54, 54);
      map.needsUpdate = true;
      const material = surfaceMaterial({ ...look.grass, map }, 0.95, false);
      material.color.set(0x7fb85a);
      const mesh = new THREE.Mesh(raised(new THREE.RingGeometry(0.01, INLAND, 180, 80).rotateX(-Math.PI / 2)), material);
      mesh.receiveShadow = true;
      world.add(mesh);
    }
  }
  const ground = {
    base: new Faces(), road: new Faces(), sidewalk: new Faces(), lawn: new Faces(), sand: new Faces(), path: new Faces(),
    paint: new Faces(),
  };
  if (!arena.round && !neon) {
    ground.base.setColor(mood.ground);
    const gentle = isGentle(arena);
    // On a gentle map the sheet below is all there is out to the edge, and a valley goes down under the flat ground, so this only goes round the outside.
    if (gentle || arena.valleys.length > 0) {
      for (const [x0, x1, z0, z1] of [[-far, far, HALF, far], [-far, far, -far, -HALF], [HALF, far, -HALF, HALF], [-far, -HALF, -HALF, HALF]] as const) {
        ground.base.top(x0, x1, -0.02, z0, z1, baseGrass ? 6 : 5);
      }
    } else ground.base.top(-far, far, -0.02, -far, far, baseGrass ? 6 : 5);
    if (arena.hills.length > 0 && !gentle) {
      // The map itself is a grid raised over the hills and lowered into the valleys.
      const tile = baseGrass ? 6 : 5;
      const map = groundSurface.base.map.clone();
      map.repeat.set((HALF * 2) / tile, (HALF * 2) / tile);
      map.needsUpdate = true;
      const material = surfaceMaterial({ ...groundSurface.base, map }, 0.95, false);
      material.color.set(mood.ground);
      const mesh = new THREE.Mesh(raised(new THREE.PlaneGeometry(HALF * 2, HALF * 2, 140, 140).rotateX(-Math.PI / 2)), material);
      mesh.receiveShadow = true;
      world.add(mesh);
    }
    // A low wall around the edge, so it's clear where the map ends.
    ground.paint.setColor(0xb8b2a6);
    const e = HALF;
    for (const [x0, x1, z0, z1] of [[-e - 1, e + 1, e, e + 1], [-e - 1, e + 1, -e - 1, -e], [e, e + 1, -e, e], [-e - 1, -e, -e, e]] as const) {
      ground.paint.box(x0, x1, 0, 1.1, z0, z1);
    }
  }
  const STRIPS = { road: 0x5a5d62, sidewalk: 0xbdb8ad, lawn: 0x6fa84f, sand: 0xe3cf98, path: 0xa8946f };
  const raise = { lawn: 0.005, sidewalk: 0.04, road: 0.02, sand: 0.01, path: 0.01 };
  const tile = { road: 8, sidewalk: 4, lawn: 6, sand: 6, path: 4 };
  const shades = arena.strips.map(() => 0.95 + random() * 0.1);
  // In a valley the ground bends more, so there the clearings lie a little further over it, or it would poke through.
  const over = arena.valleys.length > 0 ? 0.09 : 0.05;
  const neonLooks = neon ? neonMaterials(arena, glow) : null;
  if (neonLooks) {
    const mesh = new THREE.Mesh(neonGround(arena, far), neonLooks.ground);
    mesh.receiveShadow = true;
    world.add(mesh, neonScenery(arena, glow));
  } else if (isGentle(arena)) drawLand();
  else arena.strips.forEach((s, n) => {
    ground[s.look].setColor(STRIPS[s.look], shades[n]);
    if (arena.hills.length > 0) ground[s.look].draped(s.x0, s.x1, raise[s.look] + over, s.z0, s.z1, tile[s.look], height);
    else ground[s.look].top(s.x0, s.x1, raise[s.look], s.z0, s.z1, tile[s.look]);
  });
  /** The City's and the Suburbs' ground: one sheet over the gentle rises, in a mesh for each kind of ground in each chunk (see land.ts). */
  function drawLand() {
    const land = layLand(arena);
    const { xs, zs, ys, on } = land;
    interface Piece { at: number[]; normals: number[]; colors: number[]; uvs: number[]; faces: number[]; corners: Map<number, number> }
    const pieces = new Map<string, { look: 'base' | Strip['look']; piece: Piece }>();
    const tint = new THREE.Color();
    const whole = { x0: -HALF, z1: HALF };
    for (let i = 0; i < xs.length - 1; i++) {
      for (let k = 0; k < zs.length - 1; k++) {
        const n = on[i * (zs.length - 1) + k]!;
        const s = arena.strips[n];
        const kind = s?.look ?? 'base';
        const key = `${kind}/${chunkOf((xs[i]! + xs[i + 1]!) / 2, (zs[k]! + zs[k + 1]!) / 2)}`;
        let found = pieces.get(key);
        if (!found) pieces.set(key, found = { look: kind, piece: { at: [], normals: [], colors: [], uvs: [], faces: [], corners: new Map() } });
        const { piece } = found;
        const size = kind === 'base' ? (baseGrass ? 6 : 5) : tile[kind];
        // Squares of the same strip share their corners. Each strip has its own shade, and its texture starts in its own corner.
        const corner = (di: number, dk: number) => {
          const c = (i + di) * zs.length + k + dk;
          const id = (n + 1) * ys.length + c;
          let index = piece.corners.get(id);
          if (index !== undefined) return index;
          piece.corners.set(id, index = piece.at.length / 3);
          const [x, z] = [xs[i + di]!, zs[k + dk]!];
          piece.at.push(x, ys[c]!, z);
          const [sx, sz] = slopeAt(arena, x, z);
          const long = Math.hypot(sx, 1, sz);
          piece.normals.push(-sx / long, 1 / long, -sz / long);
          if (s) tint.set(STRIPS[s.look]).multiplyScalar(shades[n]!);
          else tint.set(mood.ground);
          piece.colors.push(tint.r, tint.g, tint.b);
          const from = s ?? whole;
          piece.uvs.push((x - from.x0) / size, (from.z1 - z) / size);
          return index;
        };
        const [a, b, c, d] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
        // Split the same way as sheetAt has it.
        piece.faces.push(a, d, b, b, d, c);
      }
    }
    const materials = new Map<string, THREE.Material>();
    for (const { look: kind, piece } of pieces.values()) {
      const geometry = new THREE.BufferGeometry();
      for (const [name, values, size] of [['position', piece.at, 3], ['normal', piece.normals, 3], ['color', piece.colors, 3], ['uv', piece.uvs, 2]] as const) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
      }
      geometry.setIndex(piece.faces);
      let material = materials.get(kind);
      if (!material) materials.set(kind, material = surfaceMaterial(groundSurface[kind], 0.95));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      addPart(mesh);
    }
    ground.paint.setColor(0xf2d24b);
    for (const dash of layDashes(arena, land)) ground.paint.quad(dash);
  }
  for (const kind of ['base', ...STRIP_LOOKS] as const) {
    if (ground[kind].empty) continue;
    for (const mesh of ground[kind].meshes(surfaceMaterial(groundSurface[kind], 0.95))) {
      mesh.castShadow = false;
      // What's outside the map is always drawn, so the fog meets the sky the same way all round.
      addPart(mesh, kind === 'base' ? Infinity : undefined);
    }
  }
  if (!ground.paint.empty) {
    for (const paint of ground.paint.meshes(solid(0.7))) {
      paint.castShadow = false;
      addPart(paint);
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
  const rocks: THREE.BufferGeometry[] = [];
  const logs: THREE.BufferGeometry[] = [];
  const smooth: THREE.BufferGeometry[] = [];
  const tires: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const shaded = (geometry: THREE.BufferGeometry, color: number, vary = 0) => {
    const count = geometry.getAttribute('position').count;
    const colors: number[] = [];
    for (let i = 0; i < count; i++) {
      // With \`vary\`, each face gets its own shade, so stone looks like stone.
      if (i % 3 === 0) c.set(color).multiplyScalar(1 - vary / 2 + random() * vary);
      colors.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  };

  const neonFaces = new NeonFaces(CHUNK);
  for (const b of arena.boxes) {
    if (neon) {
      drawNeon(neonFaces, b, arena);
      if (b.look === 'building' && b.tint % 7 === 0) duck((b.x0 + b.x1) / 2, b.h, (b.z0 + b.z1) / 2, 1.6, b.tint);
      continue;
    }
    // On a hill, it's drawn as if on flat ground, then lifted to where it stands.
    const y = b.y ?? 0;
    const lists = [rocks, logs, smooth, tires];
    const before = lists.map((list) => list.length);
    // On a foundation, its walls start at the top of that.
    const base = b.floor ?? y;
    lift = base;
    leaning = b.lean ? b : null;
    drawBox(base ? { ...b, h: b.h - base } : b);
    if (b.floor !== undefined) drawFoundation(b, b.floor - y);
    lift = 0;
    leaning = null;
    if (!base && !b.lean) continue;
    // The same lift, and the same lean, for the round parts.
    const [sx, sz] = b.lean ?? [0, 0];
    const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
    const shift = new THREE.Matrix4().set(1, 0, 0, 0, sx, 1, sz, base - sx * mx - sz * mz, 0, 0, 1, 0, 0, 0, 0, 1);
    lists.forEach((list, i) => list.slice(before[i]).forEach((g) => g.applyMatrix4(shift)));
  }
  if (neonLooks) {
    drawEdge(neonFaces);
    for (const geometry of neonFaces.geometries()) {
      const mesh = new THREE.Mesh(geometry, neonLooks.solid);
      mesh.castShadow = mesh.receiveShadow = true;
      addPart(mesh);
    }
    if (signs) addPart(signs.mesh);
  }
  /**
   * The stone under something level on a slope, `deep` from its floor down to the lowest ground round
   * it. It's as wide as the walls, as that's what stops you and your shots. A house gets
   * steps at its doors wherever they're up off the ground.
   */
  function drawFoundation(b: Box, deep: number) {
    const { x0, x1, z0, z1, floor = 0 } = b;
    plain.setColor(b.look === 'house' ? 0xa39a8c : b.look === 'fountain' ? 0xbdb6a8 : 0x8b8880, 0.96 + (b.tint % 5) * 0.02);
    // A little further down than the ground, so there's never a crack under it.
    plain.sides(x0, x1, -deep - 0.3, 0, z0, z1);
    if (b.look !== 'house') return;
    const mx = (x0 + x1) / 2;
    for (const [z, out] of [[z0, -1], [z1, 1]] as const) {
      const gap = floor - Math.min(height(mx - 0.8, z), height(mx + 0.8, z));
      for (let i = 0, from = 0; from < gap && gap > 0.08; i++, from += 0.18) {
        plain.setColor(i % 2 ? 0xc9c1b2 : 0xb5ad9e);
        const poke = 0.06 + i * 0.015;
        plain.box(mx - 0.75, mx + 0.75, -Math.min(gap + 0.1, from + 0.18), -from, out > 0 ? z : z - poke, out > 0 ? z + poke : z);
      }
    }
  }
  function drawBox(b: Box) {
    const { x0, x1, z0, z1, h } = b;
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    switch (b.look) {
      case 'building': {
        office.setColor(pick(BUILDING, b.tint));
        office.sides(x0, x1, 3.5, h, z0, z1, 7);
        shops.setColor(0xe8e4dc, 0.85 + (b.tint % 4) * 0.05);
        shops.sides(x0, x1, 0, 3.5, z0, z1, 7);
        plain.setColor(pick(BUILDING, b.tint + 3), 0.8);
        plain.box(x0 - 0.3, x1 + 0.3, 3.3, 3.7, z0 - 0.3, z1 + 0.3);
        plain.setColor(0x8f8f8a);
        plain.top(x0, x1, h, z0, z1);
        plain.setColor(0xd6d0c4);
        plain.sides(x0 - 0.2, x1 + 0.2, h - 0.6, h + 0.5, z0 - 0.2, z1 + 0.2);
        if (b.tint % 3 === 0) {
          // An air conditioner, with a rubber duck that somebody left up there.
          plain.setColor(0x8f969c);
          plain.box(mx - 1.5, mx + 1.5, h, h + 1.6, mz - 1.2, mz + 1.2);
          if (b.tint % 2 === 0) duck(mx, h + 1.6, mz, 1.4, b.tint);
        }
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
        break;
      }
      case 'cabin': {
        wood.setColor(0x9a6e48);
        wood.sides(x0, x1, 0, h, z0, z1, 2);
        logs.push(...[...Array(Math.floor(h / 0.55))].map((_, i) => {
          const y = 0.45 + i * 0.55;
          const geometries: THREE.BufferGeometry[] = [];
          for (const [along, length, cx, cz] of [[true, x1 - x0 + 0.5, mx, z0], [true, x1 - x0 + 0.5, mx, z1], [false, z1 - z0 + 0.5, x0, mz], [false, z1 - z0 + 0.5, x1, mz]] as const) {
            const log = new THREE.CylinderGeometry(0.2, 0.2, length, 8).rotateZ(Math.PI / 2);
            if (!along) log.rotateY(Math.PI / 2);
            geometries.push(shaded(unindexed(log.translate(cx, y, cz)), 0x6e4a2e, 0.15));
          }
          return mergeGeometries(geometries);
        }));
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
        break;
      }
      case 'shed':
        wood.setColor(0xa8805a);
        wood.sides(x0, x1, 0, h, z0, z1, 2);
        plain.setColor(0x5a5f66);
        plain.box(x0 - 0.2, x1 + 0.2, h, h + 0.15, z0 - 0.2, z1 + 0.2);
        break;
      case 'crate':
        crates.setColor(0xffffff, 0.85 + (b.tint % 10) / 40);
        crates.box(x0, x1, 0, h, z0, z1);
        break;
      case 'car':
        drawCar(b);
        break;
      case 'fence':
        plain.setColor(0xefe9dc);
        plain.box(x0, x1, 0.15, h, z0, z1);
        break;
      case 'hedge':
        hedges.setColor(0x3f7d3a, 0.9 + random() * 0.2);
        hedges.sides(x0, x1, 0, h, z0, z1, 1.5);
        hedges.top(x0, x1, h, z0, z1, 1.5);
        break;
      case 'fountain':
        plain.setColor(0xd7d0c2);
        plain.box(x0, x1, 0, h, z0, z1);
        glass.setColor(0x4fb3d9);
        glass.top(x0 + 0.4, x1 - 0.4, h + 0.02, z0 + 0.4, z1 - 0.4);
        duck(mx, h + 0.05, mz, 0.9, b.tint);
        break;
      case 'bench':
        plain.setColor(0x8a5a36);
        plain.box(x0, x1, 0.4, h, z0, z1);
        plain.setColor(0x333333);
        plain.box(x0 + 0.1, x1 - 0.1, 0, 0.4, z0 + 0.2, z1 - 0.2);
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
        break;
      }
      case 'rock': {
        const shape = lumpy(new THREE.DodecahedronGeometry(1, 1), 0.18, b.tint);
        shape.scale((x1 - x0) / 1.6, h / 1.2, (z1 - z0) / 1.6);
        shape.rotateY(random() * Math.PI);
        shape.translate(mx, h * 0.42, mz);
        const stone = 0x8a8a86 + Math.floor(random() * 3) * 0x080808;
        rocks.push(shaded(unindexed(shape), stone, 0.22));
        break;
      }
      case 'log': {
        const alongX = x1 - x0 > z1 - z0;
        const length = Math.max(x1 - x0, z1 - z0);
        const shape = new THREE.CylinderGeometry(h / 2, h / 2, length, 12);
        shape.rotateZ(Math.PI / 2);
        if (!alongX) shape.rotateY(Math.PI / 2);
        shape.translate(mx, h / 2, mz);
        logs.push(shaded(unindexed(shape), 0x6e4a2e, 0.12));
        break;
      }
    }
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
    const parts = [
      shaded(new THREE.SphereGeometry(0.5, 16, 12).scale(1.25, 0.85, 1).translate(0, 0.42, 0), 0xffd23f),
      shaded(new THREE.SphereGeometry(0.34, 16, 12).translate(0.42, 0.95, 0), 0xffd23f),
      shaded(new THREE.ConeGeometry(0.06, 0.25, 10).rotateZ(Math.PI / 4).translate(0.48, 1.3, 0), 0xffd23f),
      shaded(new THREE.SphereGeometry(0.17, 12, 8).scale(1.4, 0.5, 1.1).translate(0.78, 0.9, 0), 0xff8a1f),
      shaded(new THREE.SphereGeometry(0.06, 8, 6).translate(0.66, 1.04, 0.17), 0x111111),
      shaded(new THREE.SphereGeometry(0.06, 8, 6).translate(0.66, 1.04, -0.17), 0x111111),
    ];
    for (const g of parts) smooth.push(unindexed(g.scale(size, size, size).rotateY(turn).translate(x, y, z)));
  }

  const glossy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15 });
  const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.2 });
  const glowing = new THREE.MeshBasicMaterial({ vertexColors: true });
  const shingled = () => {
    const material = surfaceMaterial(look.shingles, 0.9);
    // Seen from every side, so no roof is ever see-through.
    material.side = THREE.DoubleSide;
    return material;
  };
  // Made even on a map with no crates left on it: a disguise could be one.
  const crateMaterial = neonLooks?.solid ?? surfaceMaterial(look.crate, 0.85);
  const meshes: [Faces, () => THREE.Material][] = [
    [office, () => surfaceMaterial(look.office, 1)], [shops, () => surfaceMaterial(look.shop, 1)], [siding, () => surfaceMaterial(look.siding, 1)],
    [roofs, shingled], [hedges, () => surfaceMaterial(look.leaves, 0.95)], [wood, () => surfaceMaterial(look.boards, 0.9)], [plain, () => solid(0.75)],
    [crates, () => crateMaterial], [carPaint, () => glossy], [glass, () => shiny], [lamps, () => glowing],
  ];
  for (const [faces, material] of meshes) {
    if (faces.empty) continue;
    for (const mesh of faces.meshes(material())) {
      if (faces === lamps || faces === glass) mesh.castShadow = false;
      addPart(mesh);
    }
  }
  const merged: [THREE.BufferGeometry[], THREE.MeshStandardMaterialParameters][] = [
    [rocks, { roughness: 0.92, flatShading: true }],
    [logs, { roughness: 0.9, bumpScale: 2 }],
    [smooth, { roughness: 0.4, metalness: 0.05 }],
    [tires, { roughness: 0.85 }],
  ];
  for (const [list, options] of merged) {
    if (list.length === 0) continue;
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, ...options });
    if (list === logs) material.map = material.bumpMap = look.bark.map;
    for (const group of byChunk(list, centerOf)) {
      const mesh = new THREE.Mesh(mergeGeometries(group.map(unindexed)), material);
      mesh.castShadow = mesh.receiveShadow = true;
      addPart(mesh);
    }
    for (const g of list) g.dispose();
  }

  // --- Trees, one instanced mesh per part ---
  const spot = new THREE.Object3D();
  const color = new THREE.Color();
  const barkMaterial = new THREE.MeshStandardMaterial({ color: neon ? NEON.trunk : 0x8a6a4e, roughness: 0.95 });
  const leafMaterial = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
  if (!neon) {
    const barkMap = look.bark.map.clone();
    barkMap.repeat.set(2, 2);
    barkMap.needsUpdate = true;
    barkMaterial.setValues({ map: barkMap, bumpMap: barkMap, bumpScale: 3 });
    const leafMap = look.leaves.map.clone();
    leafMap.repeat.set(3, 3);
    leafMap.needsUpdate = true;
    leafMaterial.setValues({ map: leafMap, bumpMap: leafMap, bumpScale: 3 });
  }
  // High: tree tops sway in the wind; trunks stay put.
  if (built('wind')) sway(leafMaterial, wind, LEAF_SWAY, 1.5, 7.5, 'hd-leaves');
  if (neon) glowLeaves(leafMaterial);
  const leafShadow = built('wind') ? swayingShadow(wind, LEAF_SWAY, 1.5, 7.5, 'hd-leaves-shadow') : null;
  /** One piece of something there are lots of: its shape, its look, its colors if they vary, and its shadow if that sways. */
  interface Piece { shape: THREE.BufferGeometry; material: THREE.Material; tints?: number[]; shadow?: THREE.Material | null }
  /** Everything someone in disguise can turn into, in pieces, and how big it is. */
  const costumes = new Map<DisguiseKind, { pieces: Piece[]; size: number }>();
  function plant(kind: 'pine' | 'round' | 'palm', trunk: THREE.BufferGeometry, crown: THREE.BufferGeometry, tints: number[]) {
    if (kind !== 'round') {
      costumes.set(kind === 'pine' ? 'tree' : 'palm', {
        size: kind === 'pine' ? TREE_SIZE : PALM_SIZE, pieces: [{ shape: trunk, material: barkMaterial }, { shape: crown, material: leafMaterial, tints, shadow: leafShadow }],
      });
    }
    let n = 0;
    for (const list of byChunk(arena.trees.filter((t) => t.kind === kind), (t) => [t.x, t.z])) {
      const trunks = new THREE.InstancedMesh(trunk, barkMaterial, list.length);
      const crowns = new THREE.InstancedMesh(crown, leafMaterial, list.length);
      list.forEach((t, k) => {
        const i = n++;
        // On a slope, the trunk goes down to the lowest ground round it, so it never floats.
        const r = trunkRadius(t) * 1.2;
        const foot = arena.hills.length === 0 ? t.y
          : Math.min(t.y, height(t.x + r, t.z), height(t.x - r, t.z), height(t.x, t.z + r), height(t.x, t.z - r));
        spot.position.set(t.x, foot, t.z);
        spot.rotation.set(0, (t.x * 13 + t.z * 7) % Math.PI, 0);
        spot.scale.setScalar(t.size);
        spot.updateMatrix();
        trunks.setMatrixAt(k, spot.matrix);
        crowns.setMatrixAt(k, spot.matrix);
        crowns.setColorAt(k, color.set(tints[i % tints.length]!).multiplyScalar(0.85 + ((i * 37) % 30) / 100));
      });
      if (leafShadow) crowns.customDepthMaterial = leafShadow;
      for (const mesh of [trunks, crowns]) {
        mesh.castShadow = mesh.receiveShadow = true;
        addPart(mesh);
      }
    }
  }
  plant('pine',
    new THREE.CylinderGeometry(0.22, 0.42, 3.6, 10).translate(0, 1.8, 0),
    mergeGeometries([
      lumpy(new THREE.ConeGeometry(2.5, 2.8, 12, 2).translate(0, 3.2, 0), 0.08, 1),
      lumpy(new THREE.ConeGeometry(2.1, 2.6, 12, 2).translate(0, 4.5, 0), 0.08, 2),
      lumpy(new THREE.ConeGeometry(1.6, 2.4, 12, 2).translate(0, 5.8, 0), 0.08, 3),
      lumpy(new THREE.ConeGeometry(1.0, 2.0, 10, 2).translate(0, 7.0, 0), 0.08, 4),
    ].map(unindexed)),
    [0x2f6b3a, 0x295e35, 0x3a7a44]);
  plant('round',
    new THREE.CylinderGeometry(0.24, 0.42, trunkHeight({ kind: 'round', size: 1 }) + 0.5, 10).translate(0, 1.75, 0),
    mergeGeometries([
      [1.9, 0, 4.5, 0], [1.4, 1.2, 3.9, 0.5], [1.3, -1.1, 4.0, -0.6], [1.2, 0.3, 3.8, -1.2], [1.1, -0.4, 5.3, 0.6],
    ].map(([r, x, y, z], i) => unindexed(lumpy(new THREE.IcosahedronGeometry(r!, 2), 0.12, i).translate(x!, y!, z!)))),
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
    neon ? NEON.leaves : [0x4f9a3f, 0x5aa845]);

  // --- Bushes and trash cans, and whatever anyone in disguise has turned into ---
  /** A bush: a low heap of leafy clumps, about BUSH (in disguise.ts) in size. */
  const bush = mergeGeometries([
    [0.6, 0, 0.5, 0], [0.48, 0.42, 0.36, 0.14], [0.46, -0.4, 0.38, -0.08], [0.42, 0.1, 0.33, -0.44], [0.42, -0.12, 0.33, 0.44], [0.36, 0.06, 0.84, 0.03],
  ].map(([r, x, y, z], i) => unindexed(lumpy(new THREE.IcosahedronGeometry(r!, 2), 0.13, i + 9).translate(x!, y!, z!))));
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
  crateFaces.setColor(0xffffff, 0.95);
  const half = CRATE_SIZE / 2;
  crateFaces.box(-half, half, 0, CRATE_SIZE, -half, half);
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 });
  const bushTints = arena.kind === 'forest' ? [0x3f7a34, 0x356b30, 0x4a8638] : [0x4f9a3f, 0x5fae48, 0x458f3c];
  costumes.set('bush', { size: 1, pieces: [{ shape: bush, material: leafMaterial, tints: bushTints }] });
  costumes.set('trashcan', { size: 1, pieces: [{ shape: trashcan, material: metal }] });
  const neonCrate = new NeonFaces();
  if (neon) drawCrate(neonCrate, 0, 0, 0, CRATE_SIZE);
  const crateShape = mergeGeometries(neon ? neonCrate.geometries() : crateFaces.meshes(crateMaterial).map((m) => m.geometry));
  costumes.set('crate', { size: 1, pieces: [{ shape: crateShape, material: crateMaterial }] });

  /** Copies of one piece, all with its look: `most` of them at once. */
  function copiesOf({ shape, material, shadow }: Piece, most: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(shape, material, most);
    if (shadow) mesh.customDepthMaterial = shadow;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  /** Stands copy `i` here. Its color goes by where it is, like the trees' go by the order they're in. */
  function stand(mesh: THREE.InstancedMesh, i: number, { x, y, z, yaw }: Pick<Prop, 'x' | 'y' | 'z' | 'yaw'>, size: number, tints?: number[]) {
    spot.position.set(x, y, z);
    spot.rotation.set(0, yaw, 0);
    spot.scale.setScalar(size);
    spot.updateMatrix();
    mesh.setMatrixAt(i, spot.matrix);
    const n = Math.abs(Math.floor(x * 37 + z * 91));
    if (tints) mesh.setColorAt(i, color.set(tints[n % tints.length]!).multiplyScalar(0.85 + ((n * 37) % 30) / 100));
  }
  for (const [kind, list] of [['bush', arena.bushes], ['trashcan', arena.trashcans]] as const) {
    const piece = costumes.get(kind)!.pieces[0]!;
    for (const group of byChunk(list, (o) => [o.x, o.z])) {
      const mesh = copiesOf(piece, group.length);
      group.forEach((o, i) => {
        // They come in slightly different sizes, on either side of a disguise's.
        const size = kind === 'bush' ? 0.88 + ((Math.abs(Math.floor(o.x * 53 + o.z * 29)) * 7) % 26) / 100 : 1;
        stand(mesh, i, propFor(arena, 0, kind, { ...o, y: height(o.x, o.z) }), size, piece.tints);
      });
      addPart(mesh);
    }
  }

  /** Never more people than this in a game. */
  const MOST_PROPS = 16;
  /** Copies of everything someone could turn into on this map, ready and waiting. */
  const propMeshes = new Map(DISGUISES_ON[arena.kind].flatMap((kind) => {
    const costume = costumes.get(kind);
    if (!costume) return [];
    const meshes = costume.pieces.map((piece) => {
      const mesh = copiesOf(piece, MOST_PROPS);
      mesh.count = 0;
      mesh.visible = mesh.frustumCulled = false;
      world.add(mesh);
      return mesh;
    });
    return [[kind, meshes] as const];
  }));
  let props: readonly Prop[] = [];
  let propsDrawn = '';
  /** Draws the props near enough to be out of the fog, which is as far as the real ones are drawn. It only does any work when that changes. */
  function drawProps(x: number, z: number) {
    const near = props.filter((p) => Math.hypot(p.x - x, p.z - z) < fogFar + 8);
    const key = near.map((p) => p.id).join();
    if (key === propsDrawn) return;
    propsDrawn = key;
    for (const [kind, meshes] of propMeshes) {
      const { pieces, size } = costumes.get(kind)!;
      const these = near.filter((p) => p.kind === kind).slice(0, MOST_PROPS);
      meshes.forEach((mesh, k) => {
        these.forEach((p, i) => stand(mesh, i, p, size, pieces[k]!.tints));
        mesh.count = these.length;
        mesh.visible = these.length > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    }
  }

  // --- Grass tufts on the lawns, close up only ---
  /** Each chunk of tufts, with how many it has. */
  const tuftChunks: { part: (typeof parts)[number]; mesh: THREE.InstancedMesh; all: number }[] = [];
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
      const tuftMaterial = new THREE.MeshStandardMaterial({
        map: surfaces.tuft(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9,
        color: arena.kind === 'forest' ? 0x9fb08a : 0xd8e8c0,
      });
      if (built('wind')) sway(tuftMaterial, wind, GRASS_SWAY, 0, 0.42, 'hd-tufts', true);
      for (const group of byChunk(spots, (p) => p)) {
        const tufts = new THREE.InstancedMesh(blades, tuftMaterial, group.length);
        group.forEach(([x, z], i) => {
          spot.position.set(x, height(x, z), z);
          spot.rotation.set(0, random() * Math.PI, 0);
          spot.scale.setScalar(0.5 + random() * 0.6);
          spot.updateMatrix();
          tufts.setMatrixAt(i, spot.matrix);
        });
        tufts.receiveShadow = true;
        // Tufts are tiny, so they're only drawn close up.
        addPart(tufts, thick ? TUFT_RANGE : THIN_TUFT_RANGE);
        tuftChunks.push({ part: parts[parts.length - 1]!, mesh: tufts, all: group.length });
      }
    }
  }

  // --- Light ---
  // The sky lights things too (see environment()), so the sun and the fill light are a bit gentler.
  const sun = new THREE.DirectionalLight(mood.sun, mood.light?.sun ?? LIGHT.sun);
  sun.position.copy(toSun);
  const hemi = new THREE.HemisphereLight(mood.light?.above ?? mood.horizon, mood.light?.below ?? mood.ground, mood.light?.sky ?? LIGHT.sky);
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
    glow.value = neonGlow(on('bloom') && on('finish'));
    if (neon) {
      // Neon has one sky at every level, with no clouds in it.
      if (!eveningSky) world.add(eveningSky = neonSky(arena, glow));
    } else setSky(on);
    // These switch off, but only come back on if the map was built with them.
    wind.strength.value = on('wind') ? 1 : 0;
    ripples.value = on('sea') ? 0.6 : 0;
    if (foam) foam.visible = on('sea');
    for (const t of tuftChunks) {
      t.mesh.count = !thick || on('thickGrass') ? t.all : Math.round(t.all * THIN_TUFTS);
      t.part.range = !on('tufts') ? -Infinity : thick && on('thickGrass') ? TUFT_RANGE : THIN_TUFT_RANGE;
    }
  }
  function setSky(on: (step: Parameters<typeof has>[1]) => boolean) {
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
    sun.intensity = LIGHT.sun + (NIGHT.moonStrength - LIGHT.sun) * dark;
    hemi.color.set(mood.horizon).lerp(tint.set(NIGHT.sunsetHorizon), sunset * 0.3).lerp(tint.set(NIGHT.skyLight), dark);
    hemi.groundColor.set(mood.ground).lerp(tint.set(NIGHT.groundLight), dark);
    hemi.intensity = LIGHT.sky + (NIGHT.skyLightStrength - LIGHT.sky) * dark;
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

  return {
    group: world,
    mood,
    night,
    rise,
    setProps(next) {
      props = next;
    },
    follow(x, z) {
      drawProps(x, z);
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
      signs?.update(time);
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
      room.add(has(now, 'hdSky') ? createHdSky(mood, mood.ground) : createPlainSky(mood, mood.ground, 400, 800));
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
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      (m as THREE.MeshStandardMaterial).alphaMap?.dispose();
      m.dispose();
    }
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
