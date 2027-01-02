import * as THREE from 'three';
import { NEON } from './scene.ts';
import { Build } from './shapes.ts';
import type { WeaponId } from './weapons.ts';

/** The car and the things round it. They all face +z, with y 0 at the ground. */

/** Where the wheels go. The front two turn. */
export const WHEELS = [
  { x: -0.98, z: 1.35, front: true }, { x: 0.98, z: 1.35, front: true }, { x: -1, z: -1.4, front: false }, { x: 1, z: -1.4, front: false },
] as const;
export const WHEEL_RADIUS = 0.44;

/** One angular car. Its body is the player's color; the glass and trim are dark. */
export function carShape(): THREE.BufferGeometry {
  const b = new Build();
  // A dark sill, then the painted wedge on top of it.
  b.prism([[-2.15, 0.28], [2.2, 0.28], [2.25, 0.5], [-2.2, 0.5]], 0, 2, 2.05, '#1b1230');
  b.prism([[-2.2, 0.5], [2.25, 0.5], [2.2, 0.64], [0.75, 0.93], [-2.2, 1.02]], 0, 2.1, 1.9, '#ffffff', 'paint');
  // Glass, and a painted roof.
  b.prism([[-1.55, 0.96], [1.15, 0.85], [0.2, 1.42], [-0.95, 1.42]], 0, 1.75, 1.3, '#120a2c');
  b.prism([[-0.95, 1.42], [0.2, 1.42], [0.16, 1.5], [-0.9, 1.5]], 0, 1.3, 1.24, '#ffffff', 'paint');
  // A wing on two posts.
  b.box(-0.75, 1.2, -1.95, 0.12, 0.4, 0.3, '#1b1230').box(0.75, 1.2, -1.95, 0.12, 0.4, 0.3, '#1b1230');
  b.box(0, 1.42, -2, 2.1, 0.1, 0.55, '#ffffff', 'paint');
  // Lights: white in front, a red bar behind, and a glow along the sides.
  b.box(-0.68, 0.62, 2.22, 0.5, 0.12, 0.08, NEON.white, 'glow').box(0.68, 0.62, 2.22, 0.5, 0.12, 0.08, NEON.white, 'glow');
  b.box(0, 0.8, -2.22, 1.7, 0.16, 0.08, '#ff2438', 'glow');
  for (const x of [-1.05, 1.05]) b.box(x, 0.4, 0, 0.06, 0.1, 1.7, '#ffffff', 'paintGlow');
  return b.done();
}

/** A wheel with its middle at 0, turning round x. */
export function wheelShape(): THREE.BufferGeometry {
  return new Build()
    .drum(0, -0.19, 0, WHEEL_RADIUS, WHEEL_RADIUS, 0.38, 10, '#0e0a1a')
    .drum(0, -0.21, 0, 0.24, 0.24, 0.42, 5, '#d9d2f0')
    // The underside, so it's a wheel from both sides.
    .face(Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * 2 * Math.PI) * WHEEL_RADIUS, -0.19, Math.sin((i / 10) * 2 * Math.PI) * WHEEL_RADIUS] as const), '#0e0a1a')
    .face(Array.from({ length: 5 }, (_, i) => [Math.cos((i / 5) * 2 * Math.PI) * 0.24, -0.21, Math.sin((i / 5) * 2 * Math.PI) * 0.24] as const), '#d9d2f0')
    .place(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).done();
}

/** Two turbo flames out of the back, pointing away from the car. */
export function flameShape(): THREE.BufferGeometry {
  const b = new Build();
  for (const x of [-0.5, 0.5]) b.drum(x, 0, 0, 0.24, 0, 1.9, 6, NEON.cyan, 'glow').drum(x, 0, 0, 0.13, 0, 2.3, 5, NEON.white, 'glow');
  return b.place(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).done();
}

/** What floats over a pad. Each weapon has its own shape, so you can tell them apart without the color. */
export const PICKUPS: Record<WeaponId, () => THREE.BufferGeometry> = {
  laser: () => new Build()
    .box(0, 0, 0.1, 0.5, 0.55, 2, '#e9e4ff')
    .box(0, 0.05, 1.3, 0.28, 0.28, 0.7, '#3b2f66')
    .box(0, 0.05, 1.72, 0.42, 0.42, 0.18, NEON.lime, 'glow')
    .box(0, 0.4, 0, 0.16, 0.25, 1.1, NEON.lime, 'glow')
    .box(0, -0.6, -0.4, 0.34, 0.8, 0.45, '#3b2f66').done(),
};

/** The driver, floating down. */
export function chuteShape(): THREE.BufferGeometry {
  const b = new Build();
  b.drum(0, 2.5, 0, 1.3, 0.75, 0.55, 8, '#ffffff', 'paint').drum(0, 3.05, 0, 0.75, 0, 0.25, 8, NEON.white);
  // The inside, seen from below.
  b.drum(0, 2.5, 0, 0, 1.28, 0.01, 8, '#6d5a9c');
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.strip([x! * 1.2, 2.5, z! * 1.2], [x! * 0.15, 0.95, z! * 0.15], 0.05, '#e9e4ff', 'matte');
  return b.box(0, 0.55, 0, 0.5, 0.65, 0.35, '#ffffff', 'paint').box(0, 1.1, 0, 0.42, 0.42, 0.42, '#ffd9b8').box(0, 1.25, 0, 0.5, 0.25, 0.5, NEON.white)
    .box(-0.42, 0.95, 0, 0.16, 0.6, 0.16, '#ffffff', 'paint').box(0.42, 0.95, 0, 0.16, 0.6, 0.16, '#ffffff', 'paint')
    .box(-0.14, 0.05, 0.05, 0.18, 0.45, 0.2, '#2b1a55').box(0.14, 0.05, 0.05, 0.18, 0.45, 0.2, '#2b1a55').done();
}

/** A laser shot, in the shooter's color with a white middle. */
export function boltShape(): THREE.BufferGeometry {
  return new Build().box(0, 0, 0, 0.3, 0.3, 4, '#ffffff', 'paintGlow').box(0, 0.05, 0.3, 0.16, 0.36, 4, NEON.white, 'glow').done();
}

/** One bit of a burst, a spark or a puff. */
export const bitShape = () => new Build().box(0, 0, 0, 1, 1, 1, '#ffffff', 'paintGlow').done();

/** The color on the ground under each car, which also shows where it'll land. */
export function createUnderglow(count: number): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(4.6, 6.6).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -40,
    vertexShader: 'varying vec2 p; varying vec3 c; void main() { p = uv * 2.0 - 1.0; c = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 p;
      varying vec3 c;
      void main() {
        float r = length(p);
        float dark = 1.0 - smoothstep(0.3, 0.6, r);
        float a = max(dark * 0.75, (1.0 - smoothstep(0.35, 1.0, r)) * 0.8);
        gl_FragColor = vec4(mix(c, vec3(0.01, 0.0, 0.03), dark), a);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.InstancedMesh(g, m, count);
}

/** A shell round a car that can't be hurt yet. */
export function createBubbles(count: number): THREE.InstancedMesh {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying float rim;
      void main() {
        vec4 at = viewMatrix * instanceMatrix * vec4(position, 1.0);
        rim = 1.0 - abs(dot(normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal), normalize(at.xyz)));
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: 'varying float rim; void main() { gl_FragColor = vec4(0.75, 0.95, 1.0, 0.08 + 0.6 * rim * rim); }',
  });
  return new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.7, 2), m, count);
}
