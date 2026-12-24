import * as THREE from 'three';
import { WALL_THICK } from './house.ts';
import type { Mansion } from './house.ts';

/**
 * Lights out: whatever is standing in a dark room is drawn dark too. Ghosts, their trails, flashlights and
 * names aren't made of this paint, so they stay as bright as ever.
 */

/** The most rooms with a switch that a mansion can have. */
const MOST = 2;
/** Nearly out to the far side of each wall, so the side facing the next room stays lit. */
const OUT = WALL_THICK / 2 - 0.02;
/** The rooms with a switch, by thing number. */
let switched: readonly number[] = [];
const spots = { value: Array.from({ length: MOST }, () => new THREE.Vector4()) };
const amounts = { value: Array.from({ length: MOST }, () => 0) };

/** For any paint that needs to know how dark it is: `darkness(ground)` is from 0 to 1. */
export const darkUniforms = { darkSpots: spots, darkAmounts: amounts };
export const DARK_GLSL = `
uniform vec4 darkSpots[${MOST}];
uniform float darkAmounts[${MOST}];
float darkness(vec2 ground) {
  float dark = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    vec4 s = darkSpots[i];
    dark = max(dark, step(s.x, ground.x) * step(s.y, ground.y) * step(ground.x, s.z) * step(ground.y, s.w) * darkAmounts[i]);
  }
  return dark;
}`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
function dim(shader: Shader): void {
  Object.assign(shader.uniforms, darkUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 onGround = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        onGround = instanceMatrix * onGround;
      #endif
      vGround = (modelMatrix * onGround).xz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vGround;\n${DARK_GLSL}`)
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= mix(vec3(1.0), vec3(0.07, 0.08, 0.15), darkness(vGround));');
}

/** Paint that goes dark when the lights do. */
export function dimmable<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = dim;
  return material;
}

/** Paint for shapes that carry their own colors, which glow a little by themselves so they stand out at night. */
export function glowing(glow: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    dim(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * ${glow.toFixed(3)};`);
  };
  material.customProgramCacheKey = () => `glowing ${glow}`;
  return material;
}

/** Call it once, before anything's drawn. */
export function setDarkRooms(mansion: Mansion): void {
  const rooms = mansion.things.flatMap((t, i) => (t.kind === 'lights' ? [{ i, room: mansion.room(t.room) }] : []));
  switched = rooms.map(({ i }) => i);
  rooms.forEach(({ room }, n) => spots.value[n]!.set(room.x0 - OUT, room.z0 - OUT, room.x1 + OUT, room.z1 + OUT));
  amounts.value.fill(0);
}

/** `isDark` says whether thing number `i` is a switch that's been thrown. The lights go out at once and come back gently. */
export function updateDark(isDark: (i: number) => boolean, dt: number): void {
  switched.forEach((i, n) => {
    const to = isDark(i) ? 1 : 0;
    amounts.value[n]! += (to - amounts.value[n]!) * (1 - Math.exp((to ? -22 : -7) * dt));
  });
}
