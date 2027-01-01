import * as THREE from 'three';
import { groundAt, HALF, isFree, raiseUnder, seeded } from './arena.ts';
import type { Arena } from './arena.ts';
import type { World } from './world.ts';

/**
 * How the Forest's nightfall looks, besides the sky and the light (those are in world.ts):
 * fireflies drifting in clusters through the trees, the soft glow they make on the ground, and a
 * faint glow round each person so nobody is invisible in the dark. When it happens is in
 * nightfall.ts.
 *
 * All of it is cheap: the fireflies are one cloud of points drawn by the graphics card, the glow
 * on the ground is one batch of flat glows, and each person's glow is a sprite. None of them are
 * real lights.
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
/** Their color: a soft yellow-green. */
export const FIREFLY_COLOR = 0xc8ff6a;
/** The glow each cluster makes on the ground: how wide, how bright, and out to how far it's drawn. */
export const POOL_SIZE = 8;
/** How far over the ground it lies, and how far apart its corners are. */
const POOL_LIFT = 0.06;
const POOL_CELL = 1;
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

/** A soft round glow, white in the middle and fading to nothing at the edge. Shared. */
let softDot: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (softDot) return softDot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  softDot = new THREE.CanvasTexture(c);
  return softDot;
}

/** A person's faint glow at night, a sprite round their body. Its opacity starts at 0. */
export function createPersonGlow(color: string): THREE.Sprite {
  const tint = new THREE.Color(color).lerp(new THREE.Color(0xdfe8ff), 0.55);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: tint, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  sprite.scale.set(2.4, 3.1, 1);
  sprite.position.y = 1;
  sprite.visible = false;
  return sprite;
}

export interface Fireflies {
  /**
   * Shows them at this darkness (0 to 1). `viewer` is where you are, `pixels` how many pixels a
   * unit is one unit away (for the points' size), and `pools` whether to draw their glow on the
   * ground (not at Low). Call it every frame.
   */
  update(dark: number, time: number, viewer: { x: number; z: number }, pixels: number, pools: boolean): void;
  dispose(): void;
}

/** The Forest's fireflies, in clusters spread over the map from its seed. Hidden until dark. */
export function createFireflies(scene: THREE.Scene, arena: Arena, world: Pick<World, 'over' | 'fineness'> | null = null): Fireflies {
  const random = seeded(arena.seed + 21);
  const centers: { x: number; y: number; z: number }[] = [];
  for (let tries = 0; centers.length < FIREFLY_CLUSTERS && tries < FIREFLY_CLUSTERS * 20; tries++) {
    const x = (random() * 2 - 1) * (HALF - 12);
    const z = (random() * 2 - 1) * (HALF - 12);
    if (!isFree(arena, x, z, 1.5)) continue;
    centers.push({ x, y: groundAt(arena, x, z), z });
  }

  // The fireflies: each drifts round its home and blinks, all worked out on the graphics card.
  const homes: number[] = [];
  const seeds: number[] = [];
  for (const c of centers) {
    for (let i = 0; i < FIREFLIES_EACH; i++) {
      const a = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * FIREFLY_SPREAD;
      const x = c.x + Math.sin(a) * out;
      const z = c.z + Math.cos(a) * out;
      homes.push(x, groundAt(arena, x, z) + FIREFLY_HEIGHT[0] + random() * (FIREFLY_HEIGHT[1] - FIREFLY_HEIGHT[0]), z);
      seeds.push(random());
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(homes, 3));
  shape.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 1));
  const uniforms = {
    time: { value: 0 },
    strength: { value: 0 },
    pixels: { value: 500 },
    color: { value: new THREE.Color(FIREFLY_COLOR) },
  };
  const flies = new THREE.Points(shape, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float strength;
      uniform float pixels;
      attribute float seed;
      varying float vLight;
      void main() {
        vec3 p = position;
        p.x += sin(time * 0.35 + seed * 6.28) * 1.4 + sin(time * 0.9 + seed * 17.0) * 0.35;
        p.z += cos(time * 0.3 + seed * 9.1) * 1.4 + cos(time * 1.1 + seed * 5.0) * 0.35;
        p.y += sin(time * 0.5 + seed * 3.7) * 0.45;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float far = -view.z;
        float blink = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(time * (1.1 + seed * 1.6) + seed * 40.0), 3.0);
        vLight = strength * blink * (1.0 - smoothstep(${FIREFLY_FADE[0].toFixed(1)}, ${FIREFLY_FADE[1].toFixed(1)}, far));
        gl_PointSize = clamp(pixels * ${FIREFLY_SIZE.toFixed(2)} / max(far, 0.5), 2.0, 48.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vLight;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float halo = 1.0 - smoothstep(0.0, 1.0, r);
        float core = 1.0 - smoothstep(0.0, 0.28, r);
        gl_FragColor = vec4(color * (halo * halo * 0.9 + core) * vLight, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  }));
  flies.frustumCulled = false;
  flies.visible = false;
  flies.renderOrder = 2;

  // The glow they make on the ground under each cluster, lying over the hills. They're all one mesh, each as bright as its corners' color.
  const across = POOL_SIZE / POOL_CELL + 1;
  const each = across * across;
  const spots = new Float32Array(centers.length * each * 3);
  const uvs: number[] = [];
  const index: number[] = [];
  centers.forEach((c, i) => {
    for (let n = 0; n < each; n++) {
      const [u, v] = [(n % across) / (across - 1), Math.floor(n / across) / (across - 1)];
      spots.set([c.x + (u - 0.5) * POOL_SIZE, 0, c.z + (v - 0.5) * POOL_SIZE], (i * each + n) * 3);
      uvs.push(u, 1 - v);
      if (u === 1 || v === 1) continue;
      const a = i * each + n;
      index.push(a, a + across, a + 1, a + across, a + across + 1, a + 1);
    }
  });
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const glows = new THREE.BufferAttribute(new Float32Array(spots.length), 3);
  sheet.setAttribute('color', glows);
  sheet.setIndex(index);
  const pools = new THREE.Mesh(
    sheet, new THREE.MeshBasicMaterial({ map: glowTexture(), vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }),
  );
  pools.name = 'glow';
  /** How finely the ground was drawn when they were laid. It's only done again when that changes. */
  let laidOn: World['fineness'] | undefined;
  const lay = () => {
    const fineness = world?.fineness ?? null;
    if (laidOn === fineness) return;
    laidOn = fineness;
    centers.forEach((c, i) => {
      const r = POOL_SIZE / 2;
      const raise = raiseUnder(arena, c.x - r, c.x + r, c.z - r, c.z + r)[1];
      for (let n = i * each; n < (i + 1) * each; n++) {
        const [x, z] = [spots[n * 3]!, spots[n * 3 + 2]!];
        spots[n * 3 + 1] = groundAt(arena, x, z) + (world?.over(x, z) ?? 0) + raise + POOL_LIFT;
      }
    });
    sheet.getAttribute('position').needsUpdate = true;
  };
  lay();
  /** Which of them are lit at all. */
  const lit = centers.map(() => false);
  pools.visible = false;
  pools.frustumCulled = false;
  scene.add(flies, pools);
  const glow = new THREE.Color(FIREFLY_COLOR);
  const shade = new THREE.Color();

  return {
    update(dark, time, viewer, pixels, showPools) {
      flies.visible = dark > 0.02;
      pools.visible = showPools && dark > 0.02;
      if (!flies.visible) return;
      uniforms.time.value = time;
      uniforms.strength.value = dark;
      uniforms.pixels.value = pixels;
      if (!pools.visible) return;
      lay();
      centers.forEach((c, i) => {
        const far = Math.hypot(c.x - viewer.x, c.z - viewer.z);
        if (far > POOL_RANGE && !lit[i]) return;
        lit[i] = far <= POOL_RANGE;
        const fade = far > POOL_RANGE ? 0 : 1 - far / POOL_RANGE;
        const pulse = 0.8 + 0.2 * Math.sin(time * 0.9 + i * 1.7);
        shade.copy(glow).multiplyScalar(POOL_STRENGTH * dark * fade * pulse);
        for (let n = i * each; n < (i + 1) * each; n++) glows.setXYZ(n, shade.r, shade.g, shade.b);
      });
      glows.needsUpdate = true;
    },
    dispose() {
      scene.remove(flies, pools);
      shape.dispose();
      (flies.material as THREE.Material).dispose();
      sheet.dispose();
      pools.material.dispose();
    },
  };
}
