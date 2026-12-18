import { Color3, Constants, DynamicTexture, Material, Mesh, PBRMaterial, ShaderMaterial, Vector3 } from '@babylonjs/core';
import type { Node } from '@babylonjs/core';
import { groundAt, HALF, isFree, seeded } from './arena.ts';
import type { Arena } from './arena.ts';
import { Geo, lin, scene, shapes, shine } from './engine.ts';
import { NIGHT_ORANGE } from './nightfall-sonnet.ts';

/**
 * How nightfall looks in Bonk Royale X (see nightfall.ts for when it happens): a sky that changes
 * colour, gentler lights, a deeper fog, and fireflies. Fireflies are points drawn by a tiny
 * shader, and flat glowing discs on the ground, not real lights. Bonk Royale draws its own version.
 */

// Change these to tune the look.
/** How many clusters of fireflies, and how many in each. X has the room for plenty. */
export const FIREFLY_CLUSTERS = 16;
export const FIREFLIES_PER_CLUSTER = 14;
/** How far from the middle of its cluster a firefly drifts, and how far the glow on the ground reaches. */
export const FIREFLY_DRIFT = 4.5;
export const FIREFLY_POOL = 7;

const hex = (n: number) => Color3.FromHexString(`#${n.toString(16).padStart(6, '0')}`);
const mixColors = (a: Color3, b: Color3, t: number) => Color3.Lerp(a, b, t);

/** The colours of the orange dusk, and of the deep blue night. Colours are sRGB here. */
const ORANGE = { top: hex(0x6a5a9a), horizon: hex(0xff8a3d), sun: hex(0xffb070), hemiSky: hex(0xffa070), hemiGround: hex(0x5a3a30) };
const NIGHT = { top: hex(0x0a1640), horizon: hex(0x24408a), sun: hex(0x8aa4ff), hemiSky: hex(0x6a86e0), hemiGround: hex(0x2a3a70) };

export interface Look {
  /** sRGB colours: overhead, at the horizon (also the fog's), the sun's and the sky light's. */
  top: Color3;
  horizon: Color3;
  sun: Color3;
  sunIntensity: number;
  hemiSky: Color3;
  hemiGround: Color3;
  hemiIntensity: number;
  /** How strongly the day sky lights shiny things, as a share of what it normally does. */
  environment: number;
  /** How far you see through the fog, as a share of the day's. */
  fog: number;
  /** How many stars show. */
  stars: number;
}

/** Works out how everything looks at this darkness (0 day, 1 night), from the day's mood. */
export function lookAt(dark: number, day: { top: number; horizon: number; sun: number; ground: number; sunIntensity: number; hemiIntensity: number }): Look {
  const to = Math.min(1, dark / NIGHT_ORANGE);
  const late = Math.max(0, (dark - NIGHT_ORANGE) / (1 - NIGHT_ORANGE));
  const mix = (a: Color3, o: Color3, n: Color3) => (to < 1 ? mixColors(a, o, to) : mixColors(o, n, late));
  return {
    top: mix(hex(day.top), ORANGE.top, NIGHT.top),
    horizon: mix(hex(day.horizon), ORANGE.horizon, NIGHT.horizon),
    sun: mix(hex(day.sun), ORANGE.sun, NIGHT.sun),
    sunIntensity: day.sunIntensity * (1 - dark * 0.88),
    hemiSky: mix(hex(day.horizon), ORANGE.hemiSky, NIGHT.hemiSky),
    hemiGround: mix(hex(day.ground), ORANGE.hemiGround, NIGHT.hemiGround),
    // Stays gentle but never black: dark-blue cosy, not scary.
    hemiIntensity: day.hemiIntensity * (1 + dark * 0.9),
    environment: 1 - dark * 0.85,
    fog: 1 - dark * 0.4,
    stars: Math.max(0, (dark - 0.5) * 2),
  };
}

/** The sky shader's night extras: stars. Added to the day sky's fragment shader (see world.ts). */
export const STARS_GLSL = `
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float starsAt(vec3 d) {
    return step(0.992, hash(floor(d * 140.0))) * smoothstep(0.05, 0.3, d.y);
  }`;

export interface Fireflies {
  /** Draws them at this darkness (0 to 1). Nothing is drawn in the day. */
  update(dark: number, time: number): void;
  dispose(): void;
}

const POINT_VERTEX = `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 worldViewProjection;
  uniform float time;
  uniform float dark;
  varying float vGlow;
  void main() {
    float t = time * uv.y + uv.x;
    vec3 p = position + vec3(sin(t * 0.7) * 1.4, sin(t * 1.3) * 0.5, cos(t * 0.9) * 1.4);
    gl_Position = worldViewProjection * vec4(p, 1.0);
    float dist = gl_Position.w;
    // Each blinks slowly, and they fade out over distance.
    float blink = 0.55 + 0.45 * sin(time * 2.1 * uv.y + uv.x * 3.0);
    vGlow = blink * dark * (1.0 - smoothstep(30.0, 90.0, dist));
    gl_PointSize = clamp(420.0 / max(1.0, dist), 2.0, 20.0);
  }`;
const POINT_FRAGMENT = `
  precision highp float;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vec3(0.75, 1.0, 0.25) * a * a * vGlow * 1.6, 1.0);
  }`;
const POOL_VERTEX = `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  attribute vec4 color;
  uniform mat4 worldViewProjection;
  uniform float time;
  uniform float dark;
  varying vec2 vUv;
  varying float vGlow;
  void main() {
    gl_Position = worldViewProjection * vec4(position, 1.0);
    vUv = uv;
    float pulse = 0.5 + 0.5 * sin(time * 0.9 + color.r * 40.0);
    vGlow = dark * (0.55 + 0.45 * pulse) * (1.0 - smoothstep(60.0, 140.0, gl_Position.w));
  }`;
const POOL_FRAGMENT = `
  precision highp float;
  varying vec2 vUv;
  varying float vGlow;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vec3(0.28, 0.4, 0.06) * a * a * vGlow, 1.0);
  }`;

function glowMaterial(name: string, vertexSource: string, fragmentSource: string, attributes: string[]): ShaderMaterial {
  const material = new ShaderMaterial(name, scene(), { vertexSource, fragmentSource }, {
    attributes, uniforms: ['worldViewProjection', 'time', 'dark'], needAlphaBlending: true,
  });
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setFloat('time', 0);
  material.setFloat('dark', 0);
  return material;
}

/**
 * Fireflies drifting in clusters through the trees and clearings: one mesh of points that a tiny
 * shader moves, so nothing is updated per firefly, and one flat mesh of glowing discs that lights
 * the ground under each cluster.
 */
export function createFireflies(arena: Arena, parent: Node): Fireflies {
  const random = seeded(arena.seed * 31 + 7);
  const centres: { x: number; z: number }[] = [];
  for (let tries = 0; centres.length < FIREFLY_CLUSTERS && tries < 400; tries++) {
    const x = (random() * 2 - 1) * HALF * 0.85;
    const z = (random() * 2 - 1) * HALF * 0.85;
    if (isFree(arena, x, z, 1.5)) centres.push({ x, z });
  }

  // The points: a firefly's phase and pace ride in its texture coordinates.
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const centre of centres) {
    for (let k = 0; k < FIREFLIES_PER_CLUSTER; k++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * FIREFLY_DRIFT;
      const x = centre.x + Math.sin(a) * r;
      const z = centre.z + Math.cos(a) * r;
      indices.push(positions.length / 3);
      positions.push(x, groundAt(arena, x, z) + 0.8 + random() * 2.2, z);
      uvs.push(random() * 100, 0.6 + random() * 0.8);
    }
  }
  const pointLook = glowMaterial('fireflies', POINT_VERTEX, POINT_FRAGMENT, ['position', 'uv']);
  pointLook.fillMode = Material.PointListDrawMode;
  const points = new Geo(positions, indices, positions.map(() => 0), uvs).mesh('fireflies', pointLook, parent);
  points.alwaysSelectAsActiveMesh = true;
  points.setEnabled(false);

  // The discs on the ground, each a little grid so it follows the hills.
  const cells = 6;
  const g = new Geo([], [], [], [], []);
  centres.forEach((centre, n) => {
    const base = g.positions.length / 3;
    for (let j = 0; j <= cells; j++) {
      for (let i = 0; i <= cells; i++) {
        const x = centre.x + (i / cells - 0.5) * FIREFLY_POOL * 2;
        const z = centre.z + (j / cells - 0.5) * FIREFLY_POOL * 2;
        g.positions.push(x, groundAt(arena, x, z) + 0.12, z);
        g.normals.push(0, 1, 0);
        g.uvs.push(i / cells, j / cells);
        g.colors!.push(n / centres.length, 0, 0, 1);
      }
    }
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const a = base + j * (cells + 1) + i;
        const b = a + cells + 1;
        g.indices.push(a, b + 1, a + 1, a, b, b + 1);
      }
    }
  });
  const poolLook = glowMaterial('firefly pools', POOL_VERTEX, POOL_FRAGMENT, ['position', 'uv', 'color']);
  poolLook.zOffset = -2;
  const pools = g.mesh('firefly pools', poolLook, parent);
  pools.alwaysSelectAsActiveMesh = true;
  pools.setEnabled(false);

  return {
    update(dark, time) {
      const on = dark > 0.35;
      points.setEnabled(on);
      pools.setEnabled(on);
      if (!on) return;
      const lit = Math.min(1, (dark - 0.35) / 0.4);
      for (const look of [pointLook, poolLook]) {
        look.setFloat('time', time);
        look.setFloat('dark', lit);
      }
    },
    dispose() {
      points.dispose(false, true);
      pools.dispose(false, true);
    },
  };
}

let glowTexture: DynamicTexture | null = null;
/** A soft round glow, white in the middle and clear at the edge. Made once and shared. */
function glow(): DynamicTexture {
  if (glowTexture) return glowTexture;
  const texture = new DynamicTexture('glow', 64, scene(), true);
  const g = texture.getContext();
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  texture.hasAlpha = true;
  texture.update(true);
  return (glowTexture = texture);
}

/** A faint glow round a person, so they can still be seen at night. It fades with the fog. */
export function createAura(color: string, parent: Node): { mesh: Mesh; look: PBRMaterial } {
  const look = shine('aura', lin(color).scale(0.6).add(new Color3(0.2, 0.2, 0.2)), { additive: true, alpha: 0, doubleSide: true });
  look.albedoTexture = glow();
  look.useAlphaFromAlbedoTexture = true;
  const mesh = shapes.plane(2.6, 2.8).mesh('aura', look, parent);
  mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  mesh.position = new Vector3(0, 1.0, 0);
  mesh.setEnabled(false);
  return { mesh, look };
}
