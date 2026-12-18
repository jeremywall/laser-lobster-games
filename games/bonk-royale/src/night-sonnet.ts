import * as THREE from 'three';
import { groundAt, HALF, isFree, seeded } from './arena.ts';
import type { Arena } from './arena.ts';
import { NIGHT_ORANGE } from './nightfall-sonnet.ts';

/**
 * How nightfall looks (see nightfall.ts for when it happens). It's drawn with a sky that
 * changes colour, gentler lights, a deeper fog, and fireflies, which are points and flat
 * glowing discs on the ground, not real lights. Bonk Royale X draws its own version.
 */

// Change these to tune the look.
/** Fireflies in a cluster, how many clusters, and how many at Low quality. */
export const FIREFLY_CLUSTERS = 14;
export const FIREFLIES_PER_CLUSTER = 12;
export const LOW_FIREFLY_CLUSTERS = 7;
export const LOW_FIREFLIES_PER_CLUSTER = 7;
/** How far from the middle of its cluster a firefly drifts, and the glow on the ground under one. */
export const FIREFLY_DRIFT = 4.5;
export const FIREFLY_POOL = 7;

const c = (hex: number) => new THREE.Color(hex);

/** The colours of the day, of the orange dusk, and of the deep blue night. */
const ORANGE = { top: c(0x6a5a9a), horizon: c(0xff8a3d), sun: c(0xffb070), hemiSky: c(0xffa070), hemiGround: c(0x5a3a30) };
const NIGHT = { top: c(0x0a1640), horizon: c(0x24408a), sun: c(0x8aa4ff), hemiSky: c(0x6a86e0), hemiGround: c(0x2a3a70) };

export interface Look {
  /** The sky: overhead and at the horizon (also the fog's colour). */
  top: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  /** How strongly the day sky lights shiny things, as a share of what it normally does. */
  environment: number;
  /** How far you see through the fog, as a share of the day's. */
  fog: number;
  /** How much of the night sky shows over the day sky, and how many stars. */
  cover: number;
  stars: number;
}

/** Works out how everything looks at this darkness (0 day, 1 night), from the day's mood. */
export function lookAt(dark: number, day: { top: number; horizon: number; sun: number; ground: number; sunIntensity: number; hemiIntensity: number }): Look {
  const to = Math.min(1, dark / NIGHT_ORANGE);
  const late = Math.max(0, (dark - NIGHT_ORANGE) / (1 - NIGHT_ORANGE));
  const mix = (a: THREE.Color, o: THREE.Color, n: THREE.Color) => (to < 1 ? a.clone().lerp(o, to) : o.clone().lerp(n, late));
  return {
    top: mix(c(day.top), ORANGE.top, NIGHT.top),
    horizon: mix(c(day.horizon), ORANGE.horizon, NIGHT.horizon),
    sun: mix(c(day.sun), ORANGE.sun, NIGHT.sun),
    sunIntensity: day.sunIntensity * (1 - dark * 0.88),
    hemiSky: mix(c(day.horizon), ORANGE.hemiSky, NIGHT.hemiSky),
    hemiGround: mix(c(day.ground), ORANGE.hemiGround, NIGHT.hemiGround),
    // Stays gentle but never black: dark-blue cosy, not scary.
    hemiIntensity: day.hemiIntensity * (1 + dark * 0.9),
    environment: 1 - dark * 0.85,
    fog: 1 - dark * 0.4,
    cover: Math.min(1, dark * 3),
    stars: Math.max(0, (dark - 0.5) * 2),
  };
}

/** The night sky: a gradient over the day sky, with stars. */
export function createNightSky(): { mesh: THREE.Mesh; set(look: Look): void } {
  const uniforms = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    cover: { value: 0 },
    stars: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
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
      uniform float cover;
      uniform float stars;
      varying vec3 vWorld;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vWorld - cameraPosition);
        vec3 col = d.y >= 0.0 ? mix(horizon, top, pow(d.y, 0.5)) : horizon * 0.8;
        vec3 cell = floor(d * 140.0);
        float star = step(0.992, hash(cell)) * smoothstep(0.05, 0.3, d.y);
        col += vec3(1.0, 1.0, 0.85) * star * stars;
        gl_FragColor = vec4(col, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(880, 32, 16), material);
  mesh.renderOrder = -1;
  mesh.visible = false;
  return {
    mesh,
    set(look) {
      uniforms.top.value.copy(look.top);
      uniforms.horizon.value.copy(look.horizon);
      uniforms.cover.value = look.cover;
      uniforms.stars.value = look.stars;
      mesh.visible = look.cover > 0.001;
    },
  };
}

/** A soft round glow, white in the middle and clear at the edge. */
function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export interface Fireflies {
  group: THREE.Group;
  /** Draws them at this darkness (0 to 1). Nothing is drawn in the day. */
  update(dark: number, time: number): void;
  /** Free it when the map goes. */
  dispose(): void;
}

/**
 * Fireflies drifting in clusters through the trees and clearings. Each is a point (drawn by a
 * tiny shader that moves it, so nothing is updated per firefly), and at higher qualities each
 * cluster also lights the ground under it with a flat glowing disc. Low has fewer and no discs.
 */
export function createFireflies(arena: Arena, low: boolean): Fireflies {
  const group = new THREE.Group();
  group.visible = false;
  const random = seeded(arena.seed * 31 + 7);
  const clusters = low ? LOW_FIREFLY_CLUSTERS : FIREFLY_CLUSTERS;
  const each = low ? LOW_FIREFLIES_PER_CLUSTER : FIREFLIES_PER_CLUSTER;
  const centres: { x: number; z: number }[] = [];
  for (let tries = 0; centres.length < clusters && tries < 400; tries++) {
    const x = (random() * 2 - 1) * HALF * 0.85;
    const z = (random() * 2 - 1) * HALF * 0.85;
    if (isFree(arena, x, z, 1.5)) centres.push({ x, z });
  }

  const count = centres.length * each;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count * 2);
  let i = 0;
  for (const centre of centres) {
    for (let k = 0; k < each; k++, i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * FIREFLY_DRIFT;
      const x = centre.x + Math.sin(a) * r;
      const z = centre.z + Math.cos(a) * r;
      positions.set([x, groundAt(arena, x, z) + 0.8 + random() * 2.2, z], i * 3);
      phases.set([random() * 100, 0.6 + random() * 0.8], i * 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 2));
  const uniforms = { time: { value: 0 }, dark: { value: 0 }, scale: { value: 700 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 phase;
      uniform float time;
      uniform float dark;
      uniform float scale;
      varying float vGlow;
      void main() {
        float t = time * phase.y + phase.x;
        vec3 p = position + vec3(sin(t * 0.7) * 1.4, sin(t * 1.3) * 0.5, cos(t * 0.9) * 1.4);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        // Each blinks slowly, and they fade out over distance.
        float blink = 0.55 + 0.45 * sin(time * 2.1 * phase.y + phase.x * 3.0);
        vGlow = blink * dark * (1.0 - smoothstep(30.0, 90.0, -mv.z));
        gl_PointSize = clamp(scale * 0.55 / max(1.0, -mv.z), 2.0, 22.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(vec3(0.75, 1.0, 0.25) * a * a * vGlow * 1.6, 1.0);
      }`,
  }));
  points.frustumCulled = false;
  group.add(points);

  // Flat glowing discs on the ground under each cluster.
  let pools: THREE.InstancedMesh | null = null;
  let texture: THREE.CanvasTexture | null = null;
  if (!low) {
    texture = glowTexture();
    pools = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(FIREFLY_POOL * 2, FIREFLY_POOL * 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }),
      centres.length,
    );
    pools.frustumCulled = false;
    const m = new THREE.Matrix4();
    centres.forEach((p, n) => {
      pools!.setMatrixAt(n, m.makeTranslation(p.x, groundAt(arena, p.x, p.z) + 0.12, p.z));
      pools!.setColorAt(n, new THREE.Color());
    });
    group.add(pools);
  }
  const tint = new THREE.Color();
  return {
    group,
    update(dark, time) {
      group.visible = dark > 0.35;
      if (!group.visible) return;
      const lit = Math.min(1, (dark - 0.35) / 0.4);
      uniforms.time.value = time;
      uniforms.dark.value = lit;
      if (pools) {
        centres.forEach((_, n) => {
          const pulse = 0.5 + 0.5 * Math.sin(time * 0.9 + n * 1.7);
          pools!.setColorAt(n, tint.setRGB(0.28, 0.4, 0.06).multiplyScalar(lit * (0.55 + 0.45 * pulse)));
        });
        pools.instanceColor!.needsUpdate = true;
      }
    },
    dispose() {
      geometry.dispose();
      (points.material as THREE.Material).dispose();
      if (pools) {
        pools.geometry.dispose();
        (pools.material as THREE.Material).dispose();
        pools.dispose();
      }
      texture?.dispose();
    },
  };
}

/** A faint glow round a person, so they can still be seen at night. It fades with the fog. */
export function createAura(color: string, glow: THREE.Texture): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow, color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sprite.position.y = 1.0;
  sprite.scale.set(2.6, 2.8, 1);
  sprite.visible = false;
  return sprite;
}

/** The glow texture, made once and shared. */
let shared: THREE.CanvasTexture | null = null;
export function auraTexture(): THREE.CanvasTexture {
  shared ??= glowTexture();
  return shared;
}
