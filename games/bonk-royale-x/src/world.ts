import {
  CascadedShadowGenerator, Color3, CreateCylinderVertexData, DirectionalLight, HemisphericLight, MaterialPluginBase,
  MirrorTexture, PBRMaterial, Plane, ReflectionProbe, ShaderLanguage, ShaderMaterial, Texture, TransformNode, Vector3,
} from '@babylonjs/core';
import type { AbstractMesh, BaseTexture, Material, Mesh, UniformBuffer } from '@babylonjs/core';
import { DISGUISES_ON, groundAt, HALF, INLAND, ROOFS, SHORE, isFree, seeded, trunkHeight, trunkRadius } from './arena.ts';
import type { Arena, Box, MapKind, Strip } from './arena.ts';
import { CRATE_SIZE, PALM_SIZE, propFor, TREE_SIZE } from './disguise.ts';
import type { DisguiseKind, Prop } from './disguise.ts';
import { bumpsFrom, canvasTexture, caster, casts, Copies, Geo, lin, meshList, pbr, placeAt, scene, shapes, shine } from './engine.ts';
import * as surfaces from './textures.ts';
import type { Surface } from './textures.ts';

/**
 * Draws the parts of the map that never move. Everything of one kind in one square of the
 * map (a chunk) is merged into a single mesh. That keeps the draws down, and lets the
 * browser skip chunks that are behind you or out in the fog. X: twice HD's, because each mesh
 * costs Babylon more to draw than three.js: fewer, bigger chunks mean fewer draws, at the price
 * of drawing a little more that's out of sight.
 */
const CHUNK = 210;
/** Grass tufts further away than this aren't drawn. */
const TUFT_RANGE = 95;
/** How far tree tops and grass tufts sway in the wind, at their tips, in units. */
export const LEAF_SWAY = 0.16;
export const GRASS_SWAY = 0.08;
/** How far the foam where the sea meets the sand washes in and out, as a share of its width. */
const FOAM_WASH = 0.12;
/** X: how sharp the sun's shadows are: the size of each of its four cascades, in pixels. */
export const SHADOW_SIZE = 2048;
/** X: how far from you the sun's shadows reach. */
export const SHADOW_REACH = 160;
/** How many shadow maps, each covering further out: each draws every shadow caster again. */
export const SHADOW_CASCADES = 2;
/** The shadow maps are drawn every this many frames. */
export const SHADOW_EVERY = 2;
/** X: how sharp the island's sea reflects the island, as a share of the screen. */
const MIRROR_SHARPNESS = 0.5;

/** Seconds, for the wind, which moves on the graphics card. */
const clock = { value: 0 };

/**
 * Makes a material's corners sway in the wind, the more the higher they are above where the thing
 * stands (from `from` to `to` up, before it's scaled). Neighbors sway together and gusts roll
 * across the map. Done on the graphics card, so it costs nothing on the main thread.
 */
class Sway extends MaterialPluginBase {
  private readonly code: string;

  constructor(material: Material, amount: number, from: number, to: number) {
    super(material, 'Sway', 200, { SWAY: false }, true, true);
    this.code = `
      {
        vec3 root = finalWorld[3].xyz;
        float bend = smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, positionUpdated.y);
        float phase = root.x * 0.21 + root.z * 0.17;
        float gust = 0.55 + 0.45 * sin(swayTime * 0.35 + root.x * 0.013 + root.z * 0.009);
        float s = sin(swayTime * 1.7 + phase) * 0.75 + sin(swayTime * 3.9 + phase * 2.3 + positionUpdated.y) * 0.25;
        worldPos.xz += vec2(s, s * 0.6) * ${amount.toFixed(3)} * bend * gust;
      }`;
  }

  override getClassName(): string {
    return 'Sway';
  }

  override isCompatible(language: ShaderLanguage): boolean {
    return language === ShaderLanguage.GLSL;
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines.SWAY = true;
  }

  override getUniforms() {
    return { ubo: [{ name: 'swayTime', size: 1, type: 'float' }], vertex: '#ifdef SWAY\nuniform float swayTime;\n#endif\n' };
  }

  override bindForSubMesh(buffer: UniformBuffer): void {
    buffer.updateFloat('swayTime', clock.value);
  }

  override getCustomCode(type: string): Record<string, string> | null {
    return type === 'vertex' ? { CUSTOM_VERTEX_UPDATE_WORLDPOS: this.code } : null;
  }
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

/** From up on the giant pigeon the fog reaches this far, on a map where it's closer (see `rise`). */
const FOG_HIGH = 300;

export interface Mood { sky: number; horizon: number; ground: number; sun: number; fogNear: number; fogFar: number }
export const MOODS: Record<MapKind, Mood> = {
  city: { sky: 0x5aa8e6, horizon: 0xcfe6f2, ground: 0x8a8578, sun: 0xfff1d6, fogNear: 70, fogFar: 260 },
  island: { sky: 0x3fa9f0, horizon: 0xd8f3ff, ground: 0xc9b98a, sun: 0xfff6e0, fogNear: 90, fogFar: 320 },
  suburbs: { sky: 0x6cb3e8, horizon: 0xf6e3c8, ground: 0x7d8f5a, sun: 0xffe2b8, fogNear: 80, fogFar: 280 },
  forest: { sky: 0x7fb0c9, horizon: 0xc4d9c4, ground: 0x4c5a3a, sun: 0xf3f0d2, fogNear: 35, fogFar: 170 },
};

const BUILDING = [0xb5654a, 0xd8c7a6, 0x9aa3ab, 0x6f8f8a, 0xc98f5d, 0x8c6f63, 0xe0dccf];
const HOUSE = [0xf2e8d5, 0xc9d8e6, 0xe8d7a8, 0xd9b8a8, 0xbfd3b7, 0xf0f0ea];
const ROOF = [0x7a3b2e, 0x4a4f57, 0x6b4a32, 0x3f5a6b];
const CAR = [0xc8372d, 0x2f6fb5, 0xe8e8e8, 0x2b2b2b, 0xd9b23a, 0x3c8a5a, 0x8a8f96];

/** Lifts every face drawn while it's set, for something standing on a hill. */
let lift = 0;

/** Collects flat faces into one mesh for each chunk, each face with its own color. */
class Faces {
  private parts = new Map<string, Geo>();
  private color = new Color3(1, 1, 1);

  setColor(color: number, shade = 1) {
    this.color = lin(color).scale(shade);
  }

  /** Corners go round counterclockwise seen from the front. `u` and `v` say how often a texture repeats. */
  quad(c: number[][], u = 1, v = 1) {
    const [a, b, d] = [c[0]!, c[1]!, c[2]!];
    const e1 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const e2 = [d[0]! - a[0]!, d[1]! - a[1]!, d[2]! - a[2]!];
    const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    const length = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    const uv = [[0, 0], [u, 0], [u, v], [0, v]];
    // Each face goes in the chunk its middle is in.
    const key = chunkOf(c.reduce((sum, p) => sum + p[0]!, 0) / c.length, c.reduce((sum, p) => sum + p[2]!, 0) / c.length);
    let part = this.parts.get(key);
    if (!part) this.parts.set(key, (part = new Geo([], [], [], [], [])));
    for (const i of c.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      part.indices.push(part.count);
      part.positions.push(c[i]![0]!, c[i]![1]! + lift, c[i]![2]!);
      part.normals.push(n[0]! / length, n[1]! / length, n[2]! / length);
      part.colors!.push(this.color.r, this.color.g, this.color.b, 1);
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
  /** Everything in it as one shape, for making copies of. */
  whole(): Geo {
    return Geo.merge([...this.parts.values()]);
  }

  meshes(material: Material, parent: TransformNode): Mesh[] {
    return [...this.parts.values()].map((part) => {
      const mesh = part.mesh('faces', material, parent);
      mesh.receiveShadows = true;
      return caster(mesh);
    });
  }
}

/** A stone's or crown's corners nudged in and out, the same way wherever two faces share one. */
function lumpy(geometry: Geo, amount: number, seed: number): Geo {
  return geometry.morph((x, y, z) => {
    const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const k = 1 + (n - Math.floor(n) - 0.5) * 2 * amount;
    return [x * k, y * k, z * k];
  }).computeNormals();
}

/** A cone made of `rings` bands up its side, so its corners can be nudged. */
const ringedCone = (radius: number, height: number, sides: number, rings: number) => Geo.from(CreateCylinderVertexData({
  diameterTop: 0, diameterBottom: radius * 2, height, tessellation: sides, subdivisions: rings,
}));

/** Which way the sun is, from anywhere on the map. */
export const TO_SUN = new Vector3(55, 95, 35);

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
  moon: 0x9db4ff, moonStrength: 0.6, sunset: 0xff9a55,
  /** The moon's soft haze in the sky, where the sun was, as a share of the moon's color. */
  moonHaze: 0.12,
  /** The light from the night sky all round, from above and from the ground. */
  skyLight: 0x6378c4, groundLight: 0x1c2446, skyLightStrength: 0.9,
  /** How much the sky still lights shiny things at night, as a share of the day's. */
  shine: 0.25,
};

/** The sky's color in every direction, worked out per pixel on the graphics card. */
const SKY_VERTEX = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 worldViewProjection;
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }`;
const SKY_FRAGMENT = `
  precision highp float;
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 ground;
  uniform vec3 sunColor;
  uniform vec3 toSun;
  uniform float stars;
  varying vec3 vDirection;
  void main() {
    vec3 d = normalize(vDirection);
    vec3 c = d.y >= 0.0 ? mix(horizon, top, pow(d.y, 0.55)) : mix(horizon, ground, min(1.0, -d.y * 6.0));
    float s = max(dot(d, toSun), 0.0);
    // A thin bright band just above the horizon.
    c += horizon * 0.12 * exp(-abs(d.y) * 18.0);
    c += sunColor * (pow(s, 6.0) * 0.22 + pow(s, 48.0) * 0.5 + pow(s, 600.0) * 1.5);
    c += sunColor * smoothstep(0.99955, 0.9998, s) * 12.0;
    // At night, stars: a few of the tiny patches of sky light up, fading in near the horizon.
    if (stars > 0.0 && d.y > 0.04) {
      vec3 cell = floor(d * 240.0);
      float pick = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float spot = 1.0 - smoothstep(0.15, 0.5, length(fract(d * 240.0) - 0.5));
      c += vec3(0.8, 0.86, 1.0) * stars * step(0.9965, pick) * spot * min(1.0, d.y * 6.0);
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

/**
 * A sky drawn per pixel. It fades from blue overhead to pale at the horizon and to the ground below
 * it, with a wide warm haze round the sun and a sun bright enough to glow. It's always round you,
 * however far you go.
 */
function createSky(mood: Mood, parent: TransformNode, below = mood.horizon): Mesh {
  const material = new ShaderMaterial('sky', scene(), { vertexSource: SKY_VERTEX, fragmentSource: SKY_FRAGMENT }, {
    attributes: ['position'],
    uniforms: ['worldViewProjection', 'top', 'horizon', 'ground', 'sunColor', 'toSun', 'stars'],
  });
  material.setFloat('stars', 0);
  material.setColor3('top', lin(mood.sky));
  material.setColor3('horizon', lin(mood.horizon));
  material.setColor3('ground', lin(below));
  material.setColor3('sunColor', lin(mood.sun));
  material.setVector3('toSun', TO_SUN.normalizeToNew());
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  const mesh = shapes.sphere(900, 48).mesh('sky', material, parent);
  mesh.infiniteDistance = true;
  return mesh;
}

/** Puffy clouds, each a handful of squashed balls. */
function createClouds(random: () => number, parent: TransformNode): Mesh {
  const puffs: Geo[] = [];
  for (let i = 0; i < 30; i++) {
    const angle = random() * Math.PI * 2;
    const far = 260 + random() * 380;
    const [cx, cy, cz] = [Math.cos(angle) * far, 120 + random() * 80, Math.sin(angle) * far];
    const size = 14 + random() * 16;
    for (let k = 0; k < 8; k++) {
      const r = size * (0.5 + random() * 0.5);
      // X: three subdivisions, not five: 180 triangles a puff still look round 260 m away, at a
      // third of the vertices (about 130,000 in all, not 360,000).
      puffs.push(shapes.ico(r, 3, false).scale(1, 0.62, 1)
        .translate(cx + (k - 3.5) * size * 0.45 + random() * 6, cy + random() * size * 0.3, cz + (random() - 0.5) * size));
    }
  }
  // Lit by the sun, so each puff has a bright top and a soft gray underside.
  const material = pbr('clouds', { color: 0xffffff, rough: 1, emissive: 0x8d98a6, fog: false });
  return Geo.merge(puffs).mesh('clouds', material, parent);
}

/** Normal maps worked out from each surface's picture, made once a map. */
const bumpMaps = new WeakMap<Surface, Texture>();

function surfaceMaterial(surface: Surface, rough = 0.95): PBRMaterial {
  const m = pbr('surface', { rough });
  m.albedoTexture = surface.map;
  if (surface.rough) {
    // The roughness map's gray scales how rough each spot is.
    m.metallicTexture = surface.rough;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = false;
    m.metallic = 0;
    m.roughness = rough;
  }
  let bumps = bumpMaps.get(surface);
  if (!bumps) {
    bumps = canvasTexture(bumpsFrom(surface.canvas, (surface.bump ?? 1) * 1.6), false);
    bumpMaps.set(surface, bumps);
  }
  m.bumpTexture = bumps;
  return m;
}

/** Texture coordinates straight down from above, one repeat every `tile` units. */
function fromAbove(geo: Geo, tile: number): Geo {
  geo.uvs = [];
  for (let i = 0; i < geo.positions.length; i += 3) geo.uvs.push(geo.positions[i]! / tile, -geo.positions[i + 2]! / tile);
  return geo;
}

export interface World {
  group: TransformNode;
  mood: Mood;
  /** The sun, for its shadows and its light shafts. */
  sun: DirectionalLight;
  /**
   * What people in disguise have turned into (see disguise.ts), drawn with the same shapes, colors and
   * shadows as the real ones here. Garden gnomes aren't the map's, so the client draws those. Call it before `follow`.
   */
  setProps(props: readonly Prop[]): void;
  /** Shows the chunks near (x, z), and hides those lost in the fog. */
  follow(x: number, z: number): void;
  /**
   * Thins the fog for a view from up high, from 0 (on the ground) to 1 (on the giant pigeon), so you
   * can see where things are. Call it before `night` and `follow`.
   */
  rise(high: number): void;
  update(time: number): void;
  /**
   * The Forest's nightfall: `dark` from 0 (day) to 1 (night), `sunset` how orange the sky is (see
   * nightfall.ts). Fades the sky, the light, the clouds and the fog. Call it every frame.
   */
  night(dark: number, sunset: number): void;
  /** Light from the whole sky, for shiny things to reflect. */
  environment: BaseTexture;
  /**
   * Stops the sea mirroring the island, the costliest thing to draw: it draws the island again
   * every frame. The sea keeps its shine and waves, reflecting the sky. False if there's no mirror.
   */
  dropMirror(): boolean;
}

const STRIP_LOOKS = ['road', 'sidewalk', 'lawn', 'sand', 'path'] as const;

/**
 * Builds the map. `fancy` adds shadows and the little things that cost a bit more to draw:
 * grass tufts and clouds.
 */
export function createWorld(arena: Arena, fancy: boolean): World {
  const s = scene();
  const world = new TransformNode('world', s);
  const mood = MOODS[arena.kind];
  const random = seeded(arena.seed + 11);
  const pick = <T>(list: readonly T[], n: number) => list[n % list.length]!;
  const solid = (rough = 0.8, metal = 0) => pbr('solid', { rough, metal });
  const look = {
    asphalt: surfaces.asphalt(), grass: surfaces.grass(), paving: surfaces.paving(), sand: surfaces.sand(),
    gravel: surfaces.gravel(), dirt: surfaces.dirt(), office: surfaces.officeWall(), shop: surfaces.shopFront(),
    siding: surfaces.siding(), shingles: surfaces.shingles(), crate: surfaces.crateWood(), bark: surfaces.bark(),
    leaves: surfaces.leaves(), boards: surfaces.boards(),
  };

  const sky = createSky(mood, world);
  /**
   * Map pieces, with how close you must be for each to be drawn. Anything solid goes out to the
   * fog, where it's fully hidden anyway, so cover never vanishes, even through the scope.
   */
  const parts: { mesh: AbstractMesh; x: number; z: number; r: number; range: number; solid: boolean }[] = [];
  const addPart = (mesh: AbstractMesh, range = mood.fogFar + 8) => {
    mesh.computeWorldMatrix(true);
    const sphere = mesh.getBoundingInfo().boundingSphere;
    parts.push({ mesh, x: sphere.centerWorld.x, z: sphere.centerWorld.z, r: sphere.radiusWorld, range, solid: range === mood.fogFar + 8 });
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
  };
  const clouds = fancy ? createClouds(random, world) : null;

  // --- The ground ---
  const height = (x: number, z: number) => groundAt(arena, x, z);
  /** Lifts a flat, lying-down shape's corners up to the ground, hills and all. */
  const raised = (geometry: Geo) => geometry.morph((x, y, z) => [x, y + height(x, z), z]).computeNormals();
  const far = 700;
  let water: Mesh | null = null;
  let waterNormals: Texture | null = null;
  let foam: Mesh | null = null;
  let foamLook: PBRMaterial | null = null;
  let foamMap: Texture | null = null;
  let seaLook: PBRMaterial | null = null;
  let seaMirror: MirrorTexture | null = null;
  const baseGrass = arena.kind === 'suburbs' || arena.kind === 'forest';
  const groundSurface = { base: baseGrass ? look.grass : look.dirt, road: look.asphalt, sidewalk: look.paving, lawn: look.grass, sand: look.sand, path: look.gravel };
  if (arena.round) {
    waterNormals = surfaces.waves();
    waterNormals.uScale = waterNormals.vScale = 90;
    waterNormals.level = 0.45;
    const sea = pbr('sea', { color: 0x1d84bd, rough: 0.06, metal: 0.1, alpha: 0.9 });
    sea.bumpTexture = waterNormals;
    water = shapes.plane(far * 2, far * 2).rotateX(-Math.PI / 2).mesh('sea', sea, world);
    water.position.y = -0.6;
    water.receiveShadows = true;
    // X: the sea is a mirror, rippled by the waves, so the island, its trees and the pirate ship show in it.
    const mirror = new MirrorTexture('sea mirror', { ratio: MIRROR_SHARPNESS }, s, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, -0.6);
    const seaMesh = water;
    mirror.renderList = meshList((m) => m !== seaMesh && m !== foam && m.isVisible && !m.metadata?.noMirror);
    mirror.adaptiveBlurKernel = 12;
    mirror.level = 0.6;
    sea.reflectionTexture = mirror;
    seaLook = sea;
    seaMirror = mirror;
    // White foam where the waves meet the sand, washing in and out.
    foamMap = surfaces.foam();
    foamMap.uScale = 70;
    foamMap.getAlphaFromRGB = true;
    foamLook = pbr('foam', { color: 0xffffff, rough: 0.9, alpha: 0.95 });
    foamLook.opacityTexture = foamMap;
    foamLook.disableDepthWrite = true;
    foam = shapes.ring(SHORE + 9, SHORE + 16, 360, 1).mesh('foam', foamLook, world);
    foam.position.y = -0.56;
    foam.alphaIndex = 1;
    // Round ground, tiled from above.
    const disc = (radius: number, y: number, color: number, surface: Surface, repeat: number) => {
      const material = surfaceMaterial(surface, 0.95);
      material.albedoColor = lin(color);
      const mesh = fromAbove(shapes.disc(radius, 160), (radius * 2) / repeat).mesh('ground', material, world);
      mesh.position.y = y;
      mesh.receiveShadows = true;
    };
    disc(SHORE + 10, -0.25, 0xd9c58e, look.sand, 62);
    disc(SHORE + 4, -0.02, 0xead8a4, look.sand, 62);
    if (arena.hills.length === 0) disc(INLAND, 0, 0x7fb85a, look.grass, 54);
    else {
      // The grass is a disc of rings, raised over the hills.
      const material = surfaceMaterial(look.grass, 0.95);
      material.albedoColor = lin(0x7fb85a);
      const mesh = raised(fromAbove(shapes.ring(0.01, INLAND, 180, 80), (INLAND * 2) / 54)).mesh('grass', material, world);
      mesh.receiveShadows = true;
    }
  }
  const ground = {
    base: new Faces(), road: new Faces(), sidewalk: new Faces(), lawn: new Faces(), sand: new Faces(), path: new Faces(),
    paint: new Faces(),
  };
  if (!arena.round) {
    ground.base.setColor(mood.ground);
    ground.base.top(-far, far, -0.02, -far, far, baseGrass ? 6 : 5);
    if (arena.hills.length > 0) {
      // The map itself is a grid raised over the hills, on top of the flat ground round it.
      const tile = baseGrass ? 6 : 5;
      const material = surfaceMaterial(groundSurface.base, 0.95);
      material.albedoColor = lin(mood.ground);
      const mesh = raised(fromAbove(shapes.plane(HALF * 2, HALF * 2, 140, 140).rotateX(-Math.PI / 2), tile)).mesh('hills', material, world);
      mesh.receiveShadows = true;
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
  for (const strip of arena.strips) {
    ground[strip.look].setColor(STRIPS[strip.look], 0.95 + random() * 0.1);
    if (arena.hills.length > 0) ground[strip.look].draped(strip.x0, strip.x1, raise[strip.look] + 0.05, strip.z0, strip.z1, tile[strip.look], height);
    else ground[strip.look].top(strip.x0, strip.x1, raise[strip.look], strip.z0, strip.z1, tile[strip.look]);
  }
  // Dashes down the middle of the roads.
  ground.paint.setColor(0xf2d24b);
  for (const strip of arena.strips) {
    if (strip.look !== 'road') continue;
    const alongX = strip.x1 - strip.x0 > strip.z1 - strip.z0;
    const mid = alongX ? (strip.z0 + strip.z1) / 2 : (strip.x0 + strip.x1) / 2;
    for (let at = -HALF; at < HALF; at += 6) {
      if (alongX) ground.paint.top(at, at + 3, 0.03, mid - 0.12, mid + 0.12);
      else ground.paint.top(mid - 0.12, mid + 0.12, 0.03, at, at + 3);
    }
  }
  for (const kind of ['base', ...STRIP_LOOKS] as const) {
    if (ground[kind].empty) continue;
    for (const mesh of ground[kind].meshes(surfaceMaterial(groundSurface[kind], 0.95), world)) addPart(caster(mesh, false));
  }
  if (!ground.paint.empty) {
    for (const paint of ground.paint.meshes(solid(0.7), world)) addPart(caster(paint, false));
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
  const rocks: Geo[] = [];
  const logs: Geo[] = [];
  const smooth: Geo[] = [];
  const tires: Geo[] = [];
  /** With `vary`, each face gets its own shade, so stone looks like stone. */
  const shaded = (geometry: Geo, color: number, vary = 0) => {
    if (!vary) return geometry.paint(color);
    geometry.unindexed();
    const base = lin(color);
    geometry.colors = [];
    let c = base;
    for (let i = 0; i < geometry.count; i++) {
      if (i % 3 === 0) c = base.scale(1 - vary / 2 + random() * vary);
      geometry.colors.push(c.r, c.g, c.b, 1);
    }
    return geometry;
  };

  for (const b of arena.boxes) {
    // On a hill, it's drawn as if on flat ground, then lifted to where it stands.
    const y = b.y ?? 0;
    const lists = [rocks, logs, smooth, tires];
    const before = lists.map((list) => list.length);
    lift = y;
    drawBox(y ? { ...b, h: b.h - y } : b);
    lift = 0;
    if (y) lists.forEach((list, i) => list.slice(before[i]).forEach((g) => g.translate(0, y, 0)));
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
          const geometries: Geo[] = [];
          for (const [along, length, cx, cz] of [[true, x1 - x0 + 0.5, mx, z0], [true, x1 - x0 + 0.5, mx, z1], [false, z1 - z0 + 0.5, x0, mz], [false, z1 - z0 + 0.5, x1, mz]] as const) {
            const log = shapes.cylinder(0.2, 0.2, length, 8).rotateZ(Math.PI / 2);
            if (!along) log.rotateY(Math.PI / 2);
            geometries.push(shaded(log.translate(cx, y, cz), 0x6e4a2e, 0.15));
          }
          return Geo.merge(geometries);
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
          const piece = shapes.cylinder(radius * (1 - (i + 1) * 0.04), radius * (1 - i * 0.04), h / stripes, 24);
          piece.translate(mx, y0 + h / stripes / 2, mz);
          smooth.push(shaded(piece, i % 2 ? 0xd8312a : 0xf5f2ea));
        }
        lamps.setColor(0xfff3a0);
        lamps.sides(mx - radius * 0.5, mx + radius * 0.5, h, h + 1.6, mz - radius * 0.5, mz + radius * 0.5);
        smooth.push(shaded(shapes.cone(radius * 0.8, 1.4, 16).translate(mx, h + 2.3, mz), 0xd8312a));
        break;
      }
      case 'rock': {
        const shape = lumpy(shapes.ico(1, 2, false), 0.18, b.tint);
        shape.scale((x1 - x0) / 1.6, h / 1.2, (z1 - z0) / 1.6);
        shape.rotateY(random() * Math.PI);
        shape.translate(mx, h * 0.42, mz);
        const stone = 0x8a8a86 + Math.floor(random() * 3) * 0x080808;
        rocks.push(shaded(shape, stone, 0.22).computeNormals());
        break;
      }
      case 'log': {
        const alongX = x1 - x0 > z1 - z0;
        const length = Math.max(x1 - x0, z1 - z0);
        const shape = shapes.cylinder(h / 2, h / 2, length, 12);
        shape.rotateZ(Math.PI / 2);
        if (!alongX) shape.rotateY(Math.PI / 2);
        shape.translate(mx, h / 2, mz);
        logs.push(shaded(shape, 0x6e4a2e, 0.12));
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
        const wheel = shapes.cylinder(0.38, 0.38, 0.28, 16).rotateX(Math.PI / 2);
        if (!alongX) wheel.rotateY(Math.PI / 2);
        tires.push(shaded(wheel.translate(px, 0.38, pz), 0x1a1a1a));
        const hub = shapes.cylinder(0.2, 0.2, 0.3, 12).rotateX(Math.PI / 2);
        if (!alongX) hub.rotateY(Math.PI / 2);
        smooth.push(shaded(hub.translate(px, 0.38, pz), 0xc8ccd0));
      }
    }
    if (b.tint % 5 === 0) {
      const [px, pz] = xz((c0 + c1) / 2, (w0 + w1) / 2);
      duck(px, h, pz, 0.9, b.tint);
    }
  }

  /** A rubber duck, because why not. `size` is its height. */
  function duck(x: number, y: number, z: number, size: number, tint: number) {
    const turn = (tint * 1.7) % (Math.PI * 2);
    const bits = [
      shaded(shapes.sphere(0.5, 12).scale(1.25, 0.85, 1).translate(0, 0.42, 0), 0xffd23f),
      shaded(shapes.sphere(0.34, 12).translate(0.42, 0.95, 0), 0xffd23f),
      shaded(shapes.cone(0.06, 0.25, 10).rotateZ(Math.PI / 4).translate(0.48, 1.3, 0), 0xffd23f),
      shaded(shapes.sphere(0.17, 8).scale(1.4, 0.5, 1.1).translate(0.78, 0.9, 0), 0xff8a1f),
      shaded(shapes.sphere(0.06, 6).translate(0.66, 1.04, 0.17), 0x111111),
      shaded(shapes.sphere(0.06, 6).translate(0.66, 1.04, -0.17), 0x111111),
    ];
    for (const g of bits) smooth.push(g.scale(size).rotateY(turn).translate(x, y, z));
  }

  const glossy = pbr('car paint', { rough: 0.28, metal: 0.15 });
  // X: car paint has a clear coat on top, like real paint, so it shines twice.
  glossy.clearCoat.isEnabled = true;
  glossy.clearCoat.intensity = 0.8;
  glossy.clearCoat.roughness = 0.05;
  const shiny = pbr('glass', { rough: 0.05, metal: 0.2 });
  // Lamps glow, brighter than white, so they bloom at night and by day.
  const glowing = shine('lamps', 0xffffff, { bright: 2.2 });
  // Seen from every side, so no roof is ever see-through.
  const shingleMaterial = surfaceMaterial(look.shingles, 0.9);
  shingleMaterial.backFaceCulling = false;
  // Kept even on a map with no crates left on it: a disguise could be one.
  const crateMaterial = surfaceMaterial(look.crate, 0.85);
  const meshes: [Faces, Material][] = [
    [office, surfaceMaterial(look.office, 1)], [shops, surfaceMaterial(look.shop, 1)], [siding, surfaceMaterial(look.siding, 1)],
    [roofs, shingleMaterial], [hedges, surfaceMaterial(look.leaves, 0.95)], [wood, surfaceMaterial(look.boards, 0.9)], [plain, solid(0.75)],
    [crates, crateMaterial], [carPaint, glossy], [glass, shiny], [lamps, glowing],
  ];
  for (const [faces, material] of meshes) {
    if (faces.empty) {
      if (material !== crateMaterial) material.dispose();
      continue;
    }
    for (const mesh of faces.meshes(material, world)) {
      if (faces === lamps || faces === glass) caster(mesh, false);
      addPart(mesh);
    }
  }
  const barkSurface = surfaceMaterial(look.bark, 0.9);
  const merged: [Geo[], Material][] = [
    [rocks, pbr('rock', { rough: 0.92 })],
    [logs, barkSurface],
    [smooth, pbr('smooth', { rough: 0.4, metal: 0.05 })],
    [tires, pbr('tires', { rough: 0.85 })],
  ];
  for (const [list, material] of merged) {
    if (list.length === 0) continue;
    for (const group of byChunk(list, (g) => g.center())) addPart(caster(Geo.merge(group).mesh('merged', material, world)));
  }

  // --- Trees, thin instances per part ---
  const barkMaterial = surfaceMaterial(look.bark, 0.95);
  barkMaterial.albedoColor = lin(0x8a6a4e);
  const leafMaterial = surfaceMaterial(look.leaves, 0.85);
  // Tree tops sway in the wind; trunks stay put.
  new Sway(leafMaterial, LEAF_SWAY, 1.5, 7.5);
  /** One piece of something there are lots of: its shape, its look, and its colors if they vary. */
  interface Piece { shape: Geo; material: PBRMaterial; tints?: number[] }
  /** Everything someone in disguise can turn into, in pieces, and how big it is. */
  const costumes = new Map<DisguiseKind, { pieces: Piece[]; size: number }>();
  function plant(kind: 'pine' | 'round' | 'palm', trunk: Geo, crown: Geo, tints: number[]) {
    if (kind !== 'round') {
      costumes.set(kind === 'pine' ? 'tree' : 'palm', {
        size: kind === 'pine' ? TREE_SIZE : PALM_SIZE, pieces: [{ shape: trunk, material: barkMaterial }, { shape: crown, material: leafMaterial, tints }],
      });
    }
    let n = 0;
    for (const list of byChunk(arena.trees.filter((t) => t.kind === kind), (t) => [t.x, t.z])) {
      const trunks = new Copies(trunk.mesh(`${kind} trunks`, barkMaterial, world), list.length);
      const crowns = new Copies(crown.mesh(`${kind} crowns`, leafMaterial, world), list.length, true);
      list.forEach((t, k) => {
        const i = n++;
        // On a slope, the trunk goes down to the lowest ground round it, so it never floats.
        const r = trunkRadius(t) * 1.2;
        const foot = arena.hills.length === 0 ? t.y
          : Math.min(t.y, height(t.x + r, t.z), height(t.x - r, t.z), height(t.x, t.z + r), height(t.x, t.z - r));
        const place = placeAt(t.x, foot, t.z, 0, (t.x * 13 + t.z * 7) % Math.PI, 0, t.size);
        trunks.set(k, place);
        crowns.set(k, place);
        crowns.color(k, lin(tints[i % tints.length]!).scale(0.85 + ((i * 37) % 30) / 100));
      });
      for (const copies of [trunks, crowns]) {
        copies.done(list.length, true);
        addPart(caster(copies.mesh));
      }
    }
  }
  plant('pine',
    shapes.cylinder(0.22, 0.42, 3.6, 10).translate(0, 1.8, 0).repeat(2),
    Geo.merge([
      lumpy(ringedCone(2.5, 2.8, 12, 2).translate(0, 3.2, 0), 0.08, 1),
      lumpy(ringedCone(2.1, 2.6, 12, 2).translate(0, 4.5, 0), 0.08, 2),
      lumpy(ringedCone(1.6, 2.4, 12, 2).translate(0, 5.8, 0), 0.08, 3),
      lumpy(ringedCone(1.0, 2.0, 10, 2).translate(0, 7.0, 0), 0.08, 4),
    ]).repeat(3).flat(),
    [0x2f6b3a, 0x295e35, 0x3a7a44]);
  plant('round',
    shapes.cylinder(0.24, 0.42, trunkHeight({ kind: 'round', size: 1 }) + 0.5, 10).translate(0, 1.75, 0).repeat(2),
    Geo.merge([
      [1.9, 0, 4.5, 0], [1.4, 1.2, 3.9, 0.5], [1.3, -1.1, 4.0, -0.6], [1.2, 0.3, 3.8, -1.2], [1.1, -0.4, 5.3, 0.6],
    ].map(([r, x, y, z], i) => lumpy(shapes.ico(r!, 3, false), 0.12, i).translate(x!, y!, z!))).repeat(3).flat(),
    [0x4f9a3f, 0x5fae48, 0x3f8a3a, 0x7aa83a]);
  const fronds = Array.from({ length: 9 }, (_, i) => {
    // A flat leaf, top and bottom, drooping toward its tip.
    const side = (up: boolean) => {
      const leaf = shapes.plane(0.6, 3.4, 1, 4).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate(0, up ? 0.025 : -0.025, 0);
      return leaf.morph((x, y, z) => {
        const along = z + 1.7;
        return [x * (1 - along / 4.2), y - along * along * 0.09, z];
      });
    };
    return Geo.merge([side(true), side(false)]).computeNormals().translate(0, 0, 1.7).rotateX(-0.25).rotateY((i / 9) * Math.PI * 2).translate(0.5, 6.1, 0);
  });
  plant('palm',
    Geo.merge([0, 1, 2, 3].map((i) =>
      shapes.cylinder(0.24, 0.32, 1.6, 10).translate(0, 0.8, 0).rotateZ(-0.05 * i).translate(i * 0.12, i * 1.55, 0))).repeat(2),
    Geo.merge([
      ...fronds,
      ...[[0.25, 0.15], [-0.15, 0.25], [0.05, -0.28]].map(([dx, dz]) => shapes.sphere(0.22, 6).translate(0.5 + dx!, 5.85, dz!)),
    ]).repeat(3).flat(),
    [0x4f9a3f, 0x5aa845]);

  // --- Bushes and trash cans, and whatever anyone in disguise has turned into ---
  /** A bush: a low heap of leafy clumps, about BUSH (in disguise.ts) in size. */
  const bush = Geo.merge([
    [0.6, 0, 0.5, 0], [0.48, 0.42, 0.36, 0.14], [0.46, -0.4, 0.38, -0.08], [0.42, 0.1, 0.33, -0.44], [0.42, -0.12, 0.33, 0.44], [0.36, 0.06, 0.84, 0.03],
  ].map(([r, x, y, z], i) => lumpy(shapes.ico(r!, 3, false), 0.13, i + 9).translate(x!, y!, z!))).repeat(3).flat();
  /** A dented old metal trash can with a domed lid, about TRASHCAN in size. */
  const trashcan = Geo.merge([
    shapes.cylinder(0.38, 0.32, 0.94, 24).translate(0, 0.49, 0).paint(0x7d8a8f),
    ...[0.2, 0.5, 0.8].map((y) => shapes.cylinder(0.345 + y * 0.065, 0.34 + y * 0.065, 0.05, 24).translate(0, y, 0).paint(0x667277)),
    shapes.cylinder(0.42, 0.42, 0.07, 24).translate(0, 0.98, 0).paint(0x94a2a7),
    shapes.sphere(0.39, 12).scale(1, 0.34, 1).translate(0, 1.01, 0).paint(0x8a979c),
    shapes.box(0.2, 0.05, 0.06).translate(0, 1.16, 0).paint(0x4f595d),
    ...[-1, 1].map((side) => shapes.box(0.05, 0.07, 0.18).translate(side * 0.39, 0.72, 0).paint(0x4f595d)),
  ]);
  const crateFaces = new Faces();
  crateFaces.setColor(0xffffff, 0.95);
  const half = CRATE_SIZE / 2;
  crateFaces.box(-half, half, 0, CRATE_SIZE, -half, half);
  const metal = pbr('metal', { rough: 0.45, metal: 0.35 });
  const bushTints = arena.kind === 'forest' ? [0x3f7a34, 0x356b30, 0x4a8638] : [0x4f9a3f, 0x5fae48, 0x458f3c];
  costumes.set('bush', { size: 1, pieces: [{ shape: bush, material: leafMaterial, tints: bushTints }] });
  costumes.set('trashcan', { size: 1, pieces: [{ shape: trashcan, material: metal }] });
  costumes.set('crate', { size: 1, pieces: [{ shape: crateFaces.whole(), material: crateMaterial }] });

  /** Copies of one piece, all with its look: `most` of them at once. */
  const copiesOf = ({ shape, material, tints }: Piece, most: number) => {
    const copies = new Copies(shape.mesh('bushes and bins', material, world), most, !!tints);
    copies.mesh.receiveShadows = true;
    caster(copies.mesh);
    return copies;
  };
  /** Stands copy `i` here. Its color goes by where it is, like the trees' go by the order they're in. */
  const stand = (copies: Copies, i: number, { x, y, z, yaw }: Pick<Prop, 'x' | 'y' | 'z' | 'yaw'>, size: number, tints?: number[]) => {
    copies.set(i, placeAt(x, y, z, 0, yaw, 0, size));
    const n = Math.abs(Math.floor(x * 37 + z * 91));
    if (tints) copies.color(i, lin(tints[n % tints.length]!).scale(0.85 + ((n * 37) % 30) / 100));
  };
  for (const [kind, list] of [['bush', arena.bushes], ['trashcan', arena.trashcans]] as const) {
    const piece = costumes.get(kind)!.pieces[0]!;
    for (const group of byChunk(list, (o) => [o.x, o.z])) {
      const copies = copiesOf(piece, group.length);
      group.forEach((o, i) => {
        // They come in slightly different sizes, on either side of a disguise's.
        const size = kind === 'bush' ? 0.88 + ((Math.abs(Math.floor(o.x * 53 + o.z * 29)) * 7) % 26) / 100 : 1;
        stand(copies, i, propFor(arena, 0, kind, { ...o, y: height(o.x, o.z) }), size, piece.tints);
      });
      copies.done(group.length, true);
      addPart(copies.mesh);
    }
  }

  /** Never more people than this in a game. */
  const MOST_PROPS = 16;
  /** Copies of everything someone could turn into on this map, ready and waiting, so the first to hide doesn't make it stutter. */
  const propCopies = new Map(DISGUISES_ON[arena.kind].flatMap((kind) => {
    const costume = costumes.get(kind);
    if (!costume) return [];
    const all = costume.pieces.map((piece) => copiesOf(piece, MOST_PROPS));
    for (const copies of all) copies.done(0);
    return [[kind, all] as const];
  }));
  let props: readonly Prop[] = [];
  let propsDrawn = '';
  /** Draws the props near enough to be out of the fog, which is as far as the real ones are drawn. It only does any work when that changes. */
  function drawProps(x: number, z: number) {
    const near = props.filter((p) => Math.hypot(p.x - x, p.z - z) < fogFar + 8);
    const key = near.map((p) => p.id).join();
    if (key === propsDrawn) return;
    propsDrawn = key;
    for (const [kind, all] of propCopies) {
      const { pieces, size } = costumes.get(kind)!;
      const these = near.filter((p) => p.kind === kind).slice(0, MOST_PROPS);
      all.forEach((copies, k) => {
        these.forEach((p, i) => stand(copies, i, p, size, pieces[k]!.tints));
        copies.done(these.length);
      });
    }
  }

  // --- Grass tufts on the lawns, close up only ---
  if (fancy) {
    const lawns: Strip[] = arena.strips.filter((strip) => strip.look === 'lawn');
    const covered = (x: number, z: number) =>
      arena.strips.some((strip) => strip.look !== 'lawn' && x >= strip.x0 && x <= strip.x1 && z >= strip.z0 && z <= strip.z1);
    const spots: [number, number][] = [];
    const tryAt = (x: number, z: number) => {
      if (spots.length < 40000 && !covered(x, z) && isFree(arena, x, z, 0.4)) spots.push([x, z]);
    };
    for (const strip of lawns) {
      const count = Math.floor(((strip.x1 - strip.x0) * (strip.z1 - strip.z0)) / 3);
      for (let i = 0; i < count; i++) tryAt(strip.x0 + random() * (strip.x1 - strip.x0), strip.z0 + random() * (strip.z1 - strip.z0));
    }
    if (arena.round) {
      for (let i = 0; i < 26000; i++) {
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
      const blades = Geo.merge([0, 1, 2].map((i) => shapes.plane(0.7, 0.42).translate(0, 0.21, 0).rotateY((i * Math.PI) / 3)));
      // Lit like the lawn they grow on, from above, so a tuft with the sun behind it isn't a dark smudge.
      for (let i = 1; i < blades.normals.length; i += 3) {
        blades.normals[i - 1] = 0;
        blades.normals[i] = 1;
        blades.normals[i + 1] = 0;
      }
      const tuftMaterial = pbr('tufts', { rough: 0.9, color: arena.kind === 'forest' ? 0x9fb08a : 0xd8e8c0 });
      tuftMaterial.albedoTexture = surfaces.tuft();
      tuftMaterial.albedoTexture.hasAlpha = true;
      tuftMaterial.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      tuftMaterial.alphaCutOff = 0.5;
      tuftMaterial.backFaceCulling = false;
      new Sway(tuftMaterial, GRASS_SWAY, 0, 0.42);
      for (const group of byChunk(spots, (p) => p)) {
        const tufts = new Copies(blades.mesh('tufts', tuftMaterial, world), group.length);
        group.forEach(([x, z], i) => tufts.set(i, placeAt(x, height(x, z), z, 0, random() * Math.PI, 0, 0.5 + random() * 0.6)));
        tufts.done(group.length, true);
        // Tufts are tiny, so they're only drawn close up, and cast no shadows.
        addPart(caster(tufts.mesh, false), TUFT_RANGE);
      }
    }
  }

  // --- Light ---
  // The sky lights things too (see `environment`), so the sun and the fill light are a bit gentler.
  const sun = new DirectionalLight('sun', TO_SUN.normalizeToNew().scale(-1), s);
  sun.diffuse = lin(mood.sun);
  sun.specular = lin(mood.sun);
  sun.intensity = 2.6;
  sun.position = TO_SUN.scale(3);
  sun.parent = world;
  const hemi = new HemisphericLight('sky light', new Vector3(0, 1, 0), s);
  hemi.diffuse = lin(mood.horizon);
  hemi.groundColor = lin(mood.ground);
  hemi.specular = Color3.Black();
  hemi.intensity = 0.5;
  hemi.parent = world;
  if (fancy) {
    // X: cascaded shadows: sharp up close and still there far away, each cascade its own map.
    const shadows = new CascadedShadowGenerator(SHADOW_SIZE, sun);
    shadows.numCascades = SHADOW_CASCADES;
    shadows.shadowMaxZ = SHADOW_REACH;
    shadows.lambda = 0.8;
    shadows.stabilizeCascades = true;
    shadows.cascadeBlendPercentage = 0.1;
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = CascadedShadowGenerator.QUALITY_MEDIUM;
    shadows.bias = 0.004;
    shadows.normalBias = 0.02;
    shadows.darkness = 0;
    shadows.transparencyShadow = false;
    shadows.getShadowMap()!.renderList = meshList(casts);
    // Redrawn every other frame: the sun and the world never move, so a map a frame old is still
    // right for them, and moving things' shadows lag too little to see. It halves their cost.
    shadows.getShadowMap()!.refreshRate = SHADOW_EVERY;
  }

  // X: a probe sees the sky in every direction, once, and everything shiny reflects it.
  const probe = new ReflectionProbe('sky probe', 128, s, true, true, true);
  const probeSky = createSky(mood, world, mood.ground);
  probeSky.metadata = { noMirror: true };
  probe.renderList!.push(probeSky);
  if (clouds) probe.renderList!.push(clouds);
  probe.refreshRate = 0;
  probe.cubeTexture.onAfterRenderObservable.addOnce(() => probeSky.setEnabled(false));
  probe.cubeTexture.gammaSpace = false;

  // X: the world's materials don't change once it's built, so they're frozen, and Babylon needn't
  // check them every frame, which saves a lot on a laptop. Not the sea and its foam, whose waves
  // move, nor anything swaying in the wind.
  const live = new Set<Material | null>([water?.material ?? null, foamLook]);
  for (const mesh of world.getChildMeshes()) {
    const material = mesh.material;
    if (material && !live.has(material) && !(material as PBRMaterial).pluginManager?.getPlugin('Sway')) material.freeze();
  }

  // --- Nightfall ---
  /** Whether night has begun to fall, so the sky and the clouds are thawed to change them. */
  let dusk = false;
  const mixed = (day: number | Color3, sunsetColor: number, sunsetShare: number, nightColor: number, dark: number) => {
    const from = typeof day === 'number' ? lin(day) : day;
    return Color3.Lerp(Color3.Lerp(from, lin(sunsetColor), sunsetShare), lin(nightColor), dark);
  };
  /** How far the fog reaches now, which is further from up high. */
  let fogNear = mood.fogNear;
  let fogFar = mood.fogFar;
  function rise(high: number) {
    fogFar = mood.fogFar + Math.max(0, FOG_HIGH - mood.fogFar) * high;
    fogNear = mood.fogNear + (Math.max(mood.fogNear, fogFar * 0.55) - mood.fogNear) * high;
    const s = scene();
    s.fogStart = fogNear;
    s.fogEnd = fogFar;
  }
  function night(dark: number, sunset: number) {
    if (!dusk && dark <= 0 && sunset <= 0) return;
    const s = scene();
    if (!dusk) {
      dusk = true;
      sky.material!.unfreeze();
      clouds?.material?.unfreeze();
    }
    const skyLook = sky.material as ShaderMaterial;
    skyLook.setColor3('top', mixed(mood.sky, NIGHT.sunsetSky, sunset, NIGHT.sky, dark));
    skyLook.setColor3('horizon', mixed(mood.horizon, NIGHT.sunsetHorizon, sunset, NIGHT.horizon, dark));
    skyLook.setColor3('ground', mixed(mood.horizon, NIGHT.sunsetBelow, sunset, NIGHT.below, dark));
    skyLook.setColor3('sunColor', Color3.Lerp(Color3.Lerp(lin(mood.sun), lin(NIGHT.sunset), sunset), lin(NIGHT.moon).scale(NIGHT.moonHaze), dark));
    skyLook.setFloat('stars', Math.max(0, dark * 1.4 - 0.4));
    // The sun goes orange and low, then the moon takes over, dimmer and blue.
    sun.diffuse = mixed(mood.sun, NIGHT.sunset, sunset * 0.8, NIGHT.moon, dark);
    sun.specular = sun.diffuse;
    sun.intensity = 2.6 + (NIGHT.moonStrength - 2.6) * dark;
    hemi.diffuse = mixed(mood.horizon, NIGHT.sunsetHorizon, sunset * 0.3, NIGHT.skyLight, dark);
    hemi.groundColor = Color3.Lerp(lin(mood.ground), lin(NIGHT.groundLight), dark);
    hemi.intensity = 0.5 + (NIGHT.skyLightStrength - 0.5) * dark;
    // The clouds go pink at sunset, then dim to dark gray-blue.
    if (clouds) {
      const look = clouds.material as PBRMaterial;
      look.albedoColor = Color3.Lerp(Color3.White().scale(1 - 0.85 * dark), lin(NIGHT.sunsetHorizon), sunset * 0.35);
      look.emissiveColor = Color3.Lerp(lin(0x8d98a6).scale(1 - 0.93 * dark), lin(NIGHT.sunsetHorizon), sunset * 0.3);
    }
    s.fogColor = mixed(mood.horizon, NIGHT.sunsetFog, sunset * 0.7, NIGHT.fog, dark);
    s.fogStart = fogNear + (NIGHT.fogNear - fogNear) * dark;
    s.fogEnd = fogFar + (NIGHT.fogFar - fogFar) * dark;
    s.environmentIntensity = 0.75 * (1 - (1 - NIGHT.shine) * dark);
  }

  return {
    group: world,
    mood,
    sun,
    night,
    rise,
    environment: probe.cubeTexture,
    dropMirror() {
      if (!seaMirror || !seaLook) return false;
      seaLook.reflectionTexture = null;
      seaMirror.dispose();
      seaMirror = null;
      return true;
    },
    setProps(next) {
      props = next;
    },
    follow(x, z) {
      drawProps(x, z);
      // Chunks lost in the fog aren't drawn at all.
      for (const p of parts) p.mesh.setEnabled(Math.hypot(p.x - x, p.z - z) - p.r < p.range + (p.solid ? fogFar - mood.fogFar : 0));
    },
    update(time) {
      clock.value = time;
      if (water) water.position.y = -0.6 + Math.sin(time * 0.8) * 0.08;
      if (waterNormals) {
        waterNormals.uOffset = time * 0.004;
        waterNormals.vOffset = time * 0.0025;
      }
      if (foam && foamMap && foamLook) {
        foam.position.y = -0.56 + Math.sin(time * 0.8) * 0.08;
        foamMap.uOffset = time * 0.003;
        foamMap.vOffset = Math.sin(time * 0.8) * FOAM_WASH;
        foamLook.alpha = 0.8 + Math.sin(time * 0.8 + 1) * 0.15;
      }
      if (clouds) clouds.rotation.y = time * 0.002;
    },
  };
}
