import { Constants, Matrix, Mesh, Quaternion, ShaderMaterial, Vector3, VertexData } from '@babylonjs/core';
import type { Node, PBRMaterial, Texture } from '@babylonjs/core';
import { groundAt, HALF, isFree, seeded } from './arena.ts';
import type { Arena } from './arena.ts';
import { canvasTexture, Copies, lin, scene, shapes, shine } from './engine.ts';

/**
 * How the Forest's nightfall looks, besides the sky and the light (those are in world.ts):
 * fireflies drifting in clusters through the trees, the soft glow they make on the ground, and a
 * faint glow round each person so nobody is invisible in the dark. When it happens is in
 * nightfall.ts.
 *
 * All of it is cheap: the fireflies are one cloud of points drawn by the graphics card, the glow
 * on the ground is one batch of flat glows, and each person's glow is one flat square. None of them
 * are real lights.
 */

// Change these to tune it.
/** How many clusters of fireflies the Forest has, and how many fireflies are in each. */
export const FIREFLY_CLUSTERS = 90;
export const FIREFLIES_EACH = 9;
/** How far a cluster spreads round its middle, and how high they fly over the ground. */
export const FIREFLY_SPREAD = 3.5;
export const FIREFLY_HEIGHT: [number, number] = [0.5, 3];
/** How big each firefly's glow is, in units. */
export const FIREFLY_SIZE = 0.7;
/** Fireflies fade out between these distances from you. */
export const FIREFLY_FADE: [number, number] = [60, 110];
/** Their colour: a soft yellow-green. X: a little brighter than white at the middle, so it blooms. */
export const FIREFLY_COLOR = 0xc8ff6a;
export const FIREFLY_BRIGHT = 1.6;
/** The glow each cluster makes on the ground: how wide, how bright, and out to how far it's drawn. */
export const POOL_SIZE = 8;
export const POOL_STRENGTH = 0.28;
export const POOL_RANGE = 70;
/** A person's glow at night, close up, and the share left far away. */
export const PERSON_GLOW = 0.5;
export const PERSON_GLOW_FAR = 0.25;
/** A person's glow fades from close up to far away over this distance. */
export const PERSON_GLOW_FADE = 80;

/** How bright a person's glow is at this darkness and distance from you. */
export function personGlow(dark: number, distance: number): number {
  return dark * PERSON_GLOW * Math.max(PERSON_GLOW_FAR, 1 - distance / PERSON_GLOW_FADE);
}

/** A soft round glow, white in the middle fading to black at the edge, for adding light. One per scene. */
let softDot: { texture: Texture; scene: unknown } | null = null;
function glowTexture(): Texture {
  if (softDot && softDot.scene === scene()) return softDot.texture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.35, '#737373');
  fade.addColorStop(1, '#000000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  softDot = { texture: canvasTexture(c, true, true), scene: scene() };
  return softDot.texture;
}

/** A person's faint glow at night, a flat square that always faces you, round their body. */
export function createPersonGlow(color: string, parent: Node): { mesh: Mesh; look: PBRMaterial } {
  const tint = lin(color).scale(0.45).add(lin(0xdfe8ff).scale(0.55));
  const look = shine('night glow', tint, { additive: true, alpha: 0, fog: false });
  look.albedoTexture = glowTexture();
  const mesh = shapes.plane(2.4, 3.1).mesh('night glow', look, parent);
  mesh.position.y = 1;
  mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  mesh.setEnabled(false);
  return { mesh, look };
}

const VERTEX = `
  precision highp float;
  attribute vec3 position;
  attribute float seed;
  uniform mat4 view;
  uniform mat4 projection;
  uniform float time;
  uniform float strength;
  uniform float pixels;
  varying float vLight;
  void main() {
    vec3 p = position;
    p.x += sin(time * 0.35 + seed * 6.28) * 1.4 + sin(time * 0.9 + seed * 17.0) * 0.35;
    p.z += cos(time * 0.3 + seed * 9.1) * 1.4 + cos(time * 1.1 + seed * 5.0) * 0.35;
    p.y += sin(time * 0.5 + seed * 3.7) * 0.45;
    vec4 seen = view * vec4(p, 1.0);
    float far = -seen.z;
    float blink = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(time * (1.1 + seed * 1.6) + seed * 40.0), 3.0);
    vLight = strength * blink * (1.0 - smoothstep(${FIREFLY_FADE[0].toFixed(1)}, ${FIREFLY_FADE[1].toFixed(1)}, far));
    gl_PointSize = clamp(pixels * ${FIREFLY_SIZE.toFixed(2)} / max(far, 0.5), 2.0, 48.0);
    gl_Position = projection * seen;
  }`;
const FRAGMENT = `
  precision highp float;
  uniform vec3 color;
  varying float vLight;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float halo = 1.0 - smoothstep(0.0, 1.0, r);
    float core = 1.0 - smoothstep(0.0, 0.28, r);
    gl_FragColor = vec4(color * (halo * halo * 0.9 + core) * vLight, 1.0);
  }`;

export interface Fireflies {
  /**
   * Shows them at this darkness (0 to 1). `viewer` is where you are, and `pixels` how many pixels a
   * unit is one unit away, for the points' size. Call it every frame.
   */
  update(dark: number, time: number, viewer: { x: number; z: number }, pixels: number): void;
}

/** The Forest's fireflies, in clusters spread over the map from its seed. Hidden until dark. */
export function createFireflies(arena: Arena): Fireflies {
  const s = scene();
  const random = seeded(arena.seed + 21);
  const centres: { x: number; y: number; z: number }[] = [];
  for (let tries = 0; centres.length < FIREFLY_CLUSTERS && tries < FIREFLY_CLUSTERS * 20; tries++) {
    const x = (random() * 2 - 1) * (HALF - 12);
    const z = (random() * 2 - 1) * (HALF - 12);
    if (!isFree(arena, x, z, 1.5)) continue;
    centres.push({ x, y: groundAt(arena, x, z), z });
  }

  // The fireflies: each drifts round its home and blinks, all worked out on the graphics card.
  const homes: number[] = [];
  const seeds: number[] = [];
  for (const c of centres) {
    for (let i = 0; i < FIREFLIES_EACH; i++) {
      const a = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * FIREFLY_SPREAD;
      const x = c.x + Math.sin(a) * out;
      const z = c.z + Math.cos(a) * out;
      homes.push(x, groundAt(arena, x, z) + FIREFLY_HEIGHT[0] + random() * (FIREFLY_HEIGHT[1] - FIREFLY_HEIGHT[0]), z);
      seeds.push(random());
    }
  }
  const flies = new Mesh('fireflies', s);
  const data = new VertexData();
  data.positions = homes;
  data.applyToMesh(flies, false);
  flies.setVerticesData('seed', seeds, false, 1);
  flies.isUnIndexed = true;
  flies.isPickable = false;
  flies.alwaysSelectAsActiveMesh = true;
  const look = new ShaderMaterial('fireflies', s, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'seed'],
    uniforms: ['view', 'projection', 'time', 'strength', 'pixels', 'color'],
    needAlphaBlending: true,
  });
  look.pointsCloud = true;
  look.alphaMode = Constants.ALPHA_ADD;
  look.disableDepthWrite = true;
  look.backFaceCulling = false;
  look.setColor3('color', lin(FIREFLY_COLOR).scale(FIREFLY_BRIGHT));
  flies.material = look;
  flies.setEnabled(false);

  // The glow they make on the ground under each cluster, tilted to lie on the hills.
  const poolLook = shine('firefly glow', 0xffffff, { additive: true, fog: false });
  poolLook.albedoTexture = glowTexture();
  const pools = new Copies(shapes.plane(POOL_SIZE, POOL_SIZE).rotateX(-Math.PI / 2).mesh('firefly glow', poolLook), centres.length, true);
  const up = new Vector3(0, 1, 0);
  const turn = new Quaternion();
  const size = new Vector3(1, 1, 1);
  centres.forEach((c, i) => {
    const normal = new Vector3(groundAt(arena, c.x - 1, c.z) - groundAt(arena, c.x + 1, c.z), 2, groundAt(arena, c.x, c.z - 1) - groundAt(arena, c.x, c.z + 1)).normalize();
    Quaternion.FromUnitVectorsToRef(up, normal, turn);
    pools.set(i, Matrix.Compose(size, turn, new Vector3(c.x, c.y + 0.12, c.z)));
    pools.color(i, lin(0x000000));
  });
  pools.done(0, true);
  const glow = lin(FIREFLY_COLOR);

  return {
    update(dark, time, viewer, pixels) {
      const on = dark > 0.02;
      if (flies.isEnabled(false) !== on) flies.setEnabled(on);
      if (!on) {
        if (pools.count > 0) pools.done(0);
        return;
      }
      look.setFloat('time', time);
      look.setFloat('strength', dark);
      look.setFloat('pixels', pixels);
      centres.forEach((c, i) => {
        const far = Math.hypot(c.x - viewer.x, c.z - viewer.z);
        const fade = far > POOL_RANGE ? 0 : 1 - far / POOL_RANGE;
        const pulse = 0.8 + 0.2 * Math.sin(time * 0.9 + i * 1.7);
        pools.color(i, glow.scale(POOL_STRENGTH * dark * fade * pulse));
      });
      pools.done(centres.length);
    },
  };
}
