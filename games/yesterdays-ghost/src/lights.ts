import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DARK_GLSL, darkUniforms, dimmable } from './dark.ts';
import { awayFrom } from './house.ts';
import type { Mansion, Spot } from './house.ts';

/**
 * The night's lights: candles that flicker, and moonlight coming in through the windows. All the flames are one shape
 * and all their glows another, and the graphics card does the flickering, so they cost next to nothing.
 */

// --- Candles ---

/** Where a flame is: the bottom of it. `glow` is how far its light reaches over the floor. */
export interface Flame extends Spot { y: number; glow: number }

const FLICKER = `
attribute float seed;
uniform float time;
float flicker() {
  return 0.8 + 0.12 * sin(time * 9.0 + seed) + 0.1 * sin(time * 15.7 + seed * 2.3) * sin(time * 2.9 + seed * 1.7);
}`;

/** One shape from a lot of copies of another, each knowing which flame it belongs to. */
function copies(shape: THREE.BufferGeometry, flames: readonly Flame[], place: (flame: Flame, matrix: THREE.Matrix4) => void): THREE.BufferGeometry {
  const parts = flames.map((flame, i) => {
    const matrix = new THREE.Matrix4();
    place(flame, matrix);
    const part = shape.clone().applyMatrix4(matrix);
    const { count } = part.getAttribute('position');
    part.setAttribute('seed', new THREE.Float32BufferAttribute(new Array<number>(count).fill(i * 2.4), 1));
    part.setAttribute('root', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [flame.x, flame.y, flame.z]).flat(), 3));
    return part;
  });
  const all = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  shape.dispose();
  return all;
}

export function createCandles(scene: THREE.Scene, flames: readonly Flame[]) {
  const time = { value: 0 };
  const fire = new THREE.Mesh(
    copies(new THREE.SphereGeometry(1, 8, 8), flames, (f, m) => m.makeScale(0.075, 0.15, 0.075).setPosition(f.x, f.y + 0.12, f.z)),
    new THREE.ShaderMaterial({
      uniforms: { time, ...darkUniforms },
      vertexShader: `attribute vec3 root;
        varying float high;
        varying vec2 ground;
        ${FLICKER}
        void main() {
          vec3 at = position - root;
          high = clamp(at.y / 0.27, 0.0, 1.0);
          // Pinched at the top, and leaning about.
          at.xz *= 1.0 - high * 0.75;
          at.y *= flicker() * 1.2;
          at.x += high * high * 0.06 * sin(time * 5.3 + seed);
          ground = root.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(root + at, 1.0);
        }`,
      fragmentShader: `varying float high;
        varying vec2 ground;
        ${DARK_GLSL}
        void main() {
          // Out with the lights, like everything else.
          if (darkness(ground) > 0.5) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.36, 0.08), high * high), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const glow = new THREE.Mesh(
    copies(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), flames, (f, m) => m.makeScale(f.glow, 1, f.glow).setPosition(f.x, 0.045, f.z)),
    new THREE.ShaderMaterial({
      uniforms: { time, ...darkUniforms },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 root;
        varying float bright;
        varying float edge;
        varying vec2 ground;
        ${FLICKER}
        void main() {
          edge = length(uv - 0.5) * 2.0;
          bright = flicker();
          ground = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying float bright;
        varying float edge;
        varying vec2 ground;
        ${DARK_GLSL}
        void main() {
          float fade = 1.0 - smoothstep(0.0, 1.0, edge);
          gl_FragColor = vec4(vec3(1.0, 0.5, 0.16) * 0.22 * bright * fade * (1.0 - darkness(ground)), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  glow.renderOrder = 1;
  scene.add(fire, glow);
  return {
    update(now: number) {
      // Kept small, so it stays smooth on phones that count roughly.
      time.value = now % 1000;
    },
  };
}

// --- Windows, and the moon through them ---

export const WINDOW_WIDE = 1.3;
/** The moonlight on the floor: how far in it reaches, and how far it slants along the wall on the way. */
const REACHES = 3.1;
const SLANTS = 1.1;
const STARTS = 0.35;
/** No nearer than this to a front door, or to the next window. */
const FROM_DOOR = 1.75;
const APART = 2.7;

/** Where the windows are along the wall at the back, or the one on the left: between the front doors, and clear of the inside walls. */
export function windowsOf(mansion: Mansion, left: boolean): number[] {
  const { half, doors, walls } = mansion;
  const long = left ? half.z : half.x;
  const spotIn = (along: number, deep: number): Spot => (left ? { x: deep - half.x, z: along } : { x: along, z: deep - half.z });
  const taken = doors.filter((d) => (left ? d.wall.x === -half.x : d.wall.z === -half.z)).map((d) => (left ? d.wall.z : d.wall.x));
  const windows: number[] = [];
  for (let along = -long + 1.1; along <= long - 1.1; along += 0.1) {
    if (taken.some((d) => Math.abs(d - along) < FROM_DOOR) || along - (windows.at(-1) ?? -Infinity) < APART) continue;
    // All of its light lands in the one room.
    const lit = [0, 1].flatMap((t) => [-0.55, 0.55].map((side) => spotIn(along + side + t * SLANTS, STARTS + t * REACHES)));
    const near = [-0.9, 0.9].map((side) => spotIn(along + side, 0.1));
    if (lit.some((at) => mansion.roomAt(at) !== mansion.roomAt(near[0]!)) || near.some((at) => walls.some((w) => awayFrom(at, w) === 0))) continue;
    windows.push(Math.round(along * 100) / 100);
  }
  return windows;
}

/** The moon through one wall's windows: four panes of light on the floor for each, and a faint shaft down to them. */
export function createMoonlight(scene: THREE.Scene, mansion: Mansion, left: boolean) {
  const { half } = mansion;
  const spots: number[] = [];
  const shades: number[] = [];
  const point = (along: number, y: number, deep: number, shade: number) => {
    if (left) spots.push(deep - half.x, y, along);
    else spots.push(along, y, deep - half.z);
    shades.push(1, 1, 1, shade);
  };
  /** Four corners, as two triangles. */
  const quad = (corners: readonly (readonly [number, number, number, number])[]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) point(...corners[i]!);
  };
  for (const along of windowsOf(mansion, left)) {
    for (const pane of [-0.55, 0.05]) {
      for (const [from, to] of [[0, 0.47], [0.53, 1]] as const) {
        const corner = (side: number, t: number) => [along + pane + side + t * SLANTS, 0.05, STARTS + t * REACHES, 1 - t * 0.65] as const;
        quad([corner(0, from), corner(0.5, from), corner(0.5, to), corner(0, to)]);
      }
    }
    // The shaft, from the window's bottom edge to the far end of the light.
    quad([[along - 0.53, 1.74, 0.1, 0.34], [along + 0.53, 1.74, 0.1, 0.34], [along + 0.55 + SLANTS, 0.06, STARTS + REACHES, 0], [along - 0.55 + SLANTS, 0.06, STARTS + REACHES, 0]]);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(shades, 4));
  const material = dimmable(new THREE.MeshBasicMaterial({
    color: 0x9fc0ff, vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  const light = new THREE.Mesh(shape, material);
  light.renderOrder = 1;
  scene.add(light);
  return {
    light,
    /** Thin clouds go over the moon. */
    update(time: number) {
      material.opacity = 0.36 + Math.sin(time * 0.5) * 0.07 + Math.sin(time * 0.23 + 1) * 0.06;
    },
  };
}
