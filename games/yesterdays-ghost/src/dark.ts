import * as THREE from 'three';
import { rooms, WALL_THICK } from './house.ts';
import { things } from './things.ts';

/**
 * Lights out: whatever is standing in a dark room is drawn dark too. Ghosts, their trails, flashlights and
 * names aren't made of this paint, so they stay as bright as ever.
 */

/** The rooms with a switch, and each one's thing number (things.ts). */
const switched = things.flatMap((t, i) => (t.kind === 'lights' ? [{ i, room: rooms.find((r) => r.id === t.room)! }] : []));
/** Nearly out to the far side of each wall, so the side facing the next room stays lit. */
const OUT = WALL_THICK / 2 - 0.02;
const spots = { value: switched.map(({ room }) => new THREE.Vector4(room.x0 - OUT, room.z0 - OUT, room.x1 + OUT, room.z1 + OUT)) };
const amounts = { value: switched.map(() => 0) };

function dim(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }): void {
  shader.uniforms.darkSpots = spots;
  shader.uniforms.darkAmounts = amounts;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vGround;\nuniform vec4 darkSpots[${switched.length}];\nuniform float darkAmounts[${switched.length}];`)
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      for (int i = 0; i < ${switched.length}; i++) {
        vec4 s = darkSpots[i];
        float here = step(s.x, vGround.x) * step(s.y, vGround.y) * step(vGround.x, s.z) * step(vGround.y, s.w);
        gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.07, 0.08, 0.15), here * darkAmounts[i]);
      }`);
}

/** Paint that goes dark when the lights do. */
export function dimmable<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = dim;
  return material;
}

/** `isDark` says whether thing number `i` is a switch that's been thrown. The lights go out at once and come back gently. */
export function updateDark(isDark: (i: number) => boolean, dt: number): void {
  switched.forEach(({ i }, n) => {
    const to = isDark(i) ? 1 : 0;
    amounts.value[n]! += (to - amounts.value[n]!) * (1 - Math.exp((to ? -22 : -7) * dt));
  });
}
