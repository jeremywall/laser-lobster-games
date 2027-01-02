import * as THREE from 'three';
import { crownRadius, crownTop, HALF, ROOFS } from './arena.ts';
import type { Arena, MapKind } from './arena.ts';

/**
 * High only: reflections that suit where you are. Everything shiny reflects one picture of the whole sky
 * (`environment` in world.ts), which is wrong in a narrow street: there, a shiny car faces walls.
 *
 * So for every spot on the map there's a note of how far up the buildings and trees round it reach, to the
 * east, west, south and north: its skyline. It's worked out once from the arena, and kept in one small picture.
 * Whatever's shiny looks up its own spot, and where its reflection would be of something below the skyline,
 * it gets the color of the walls round here in place of the sky. That's one more lookup for each pixel, and no more draws.
 */

/** How many spots there are across the map, each about 1.6 units. */
export const SKYLINE_SIZE = 256;
/** Things further off than this don't count. */
const REACH = 50;
/** Things lower than this don't either: cars, crates, fences. */
const LOWEST = 2.3;
/** It's how it looks from this far up, about where your eyes are. */
const EYES = 1.3;
/** What's below the skyline looks like this: brick in the City, woods in the Forest. */
export const WALLS: Record<MapKind, number> = { city: 0x9a7f6c, island: 0x5f7a48, suburbs: 0xa39a86, forest: 0x37492f, neon: 0x2c1644 };

/** For each spot, row by row from -z, four numbers from 0 to 255: how far up the skyline is toward +x, -x, +z and -z (0 flat, 255 straight up, as a sine). */
export function skylineOf(arena: Pick<Arena, 'boxes' | 'trees'>): Uint8Array {
  const n = SKYLINE_SIZE;
  const cell = (HALF * 2) / n;
  const tops = new Float32Array(n * n);
  const raise = (x0: number, x1: number, z0: number, z1: number, h: number) => {
    const index = (at: number) => Math.floor((at + HALF) / cell);
    for (let k = Math.max(0, index(z0)); k <= Math.min(n - 1, index(z1)); k++) {
      for (let i = Math.max(0, index(x0)); i <= Math.min(n - 1, index(x1)); i++) tops[k * n + i] = Math.max(tops[k * n + i]!, h);
    }
  };
  for (const b of arena.boxes) {
    const h = b.h - (b.y ?? 0) + (ROOFS[b.look]?.rise ?? 0) * 0.5;
    if (h >= LOWEST) raise(b.x0, b.x1, b.z0, b.z1, h);
  }
  for (const t of arena.trees) {
    const r = crownRadius(t) * 0.8;
    // You can see through a tree's edges, so it counts for a bit less.
    raise(t.x - r, t.x + r, t.z - r, t.z + r, crownTop(t) * 0.8);
  }
  const out = new Uint8Array(n * n * 4);
  const far = Math.ceil(REACH / cell);
  const ways = [1, -1, n, -n];
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const here = k * n + i;
      const eyes = tops[here]! + EYES;
      const room = [n - 1 - i, i, n - 1 - k, k];
      for (let way = 0; way < 4; way++) {
        let steepest = 0;
        for (let s = 1; s <= Math.min(far, room[way]!); s++) {
          const up = tops[here + ways[way]! * s]! - eyes;
          if (up > 0) steepest = Math.max(steepest, up / (s * cell));
        }
        out[here * 4 + way] = Math.round((255 * steepest) / Math.hypot(1, steepest));
      }
    }
  }
  return out;
}

const uniforms = {
  skylineMap: { value: null as THREE.DataTexture | null },
  skylineWall: { value: new THREE.Color() },
  /** Turns a place in the scene being drawn into one on the map: nothing for the world, and the camera's place for the gun in your hands. */
  skylineFrom: { value: new THREE.Matrix4() },
};
export const skylineUniforms = uniforms;

/** Whatever's shiny goes by this map's skyline from now on. */
export function setSkyline(arena: Arena): void {
  uniforms.skylineMap.value?.dispose();
  const map = new THREE.DataTexture(skylineOf(arena) as Uint8Array<ArrayBuffer>, SKYLINE_SIZE, SKYLINE_SIZE);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  uniforms.skylineMap.value = map;
  uniforms.skylineWall.value.set(WALLS[arena.kind]);
}

/** Says where the things in this scene really are, for one that isn't the map, such as the gun in your hands. `from` is its camera's place. */
export function placeSkyline(scene: THREE.Scene, from: THREE.Object3D): void {
  scene.onBeforeRender = () => { uniforms.skylineFrom.value.copy(from.matrixWorld); };
  scene.onAfterRender = () => { uniforms.skylineFrom.value.identity(); };
}

/** For the start of a shader that uses `underSkyline`. */
export const SKYLINE_START = /* glsl */ `
  uniform sampler2D skylineMap;
  uniform vec3 skylineWall;
  uniform mat4 skylineFrom;
  /** What's reflected here: the sky, or the walls round about where they're in the way of it. \`light\` is how much light falls on things here. */
  vec3 underSkyline( vec3 sky, vec3 light, vec3 at, vec3 toEye, vec3 facing, float rough ) {
    vec3 way = reflect( - toEye, facing );
    way = normalize( mix( way, facing, rough * rough ) );
    way = mat3( skylineFrom ) * ( vec4( way, 0.0 ) * viewMatrix ).xyz;
    vec3 out1 = mat3( skylineFrom ) * ( vec4( facing, 0.0 ) * viewMatrix ).xyz;
    vec3 spot = ( skylineFrom * vec4( cameraPosition + ( vec4( at, 0.0 ) * viewMatrix ).xyz, 1.0 ) ).xyz;
    // From a step out, so a wall doesn't get in its own way.
    vec4 up = texture2D( skylineMap, ( spot.xz + out1.xz * 1.6 ) / ${(HALF * 2).toFixed(1)} + 0.5 );
    vec2 share = way.xz * way.xz / max( dot( way.xz, way.xz ), 1e-4 );
    float edge = share.x * ( way.x > 0.0 ? up.x : up.y ) + share.y * ( way.z > 0.0 ? up.z : up.w );
    // Higher up a wall, there's more sky.
    edge *= clamp( 1.0 - ( spot.y - 2.0 ) / 26.0, 0.0, 1.0 );
    float soft = 0.04 + 0.5 * rough;
    float hidden = ( 1.0 - smoothstep( edge - soft, edge + soft, way.y ) ) * smoothstep( 0.02, 0.16, edge ) * smoothstep( -0.25, 0.0, way.y );
    return mix( sky, skylineWall * light, 0.9 * hidden );
  }`;

/** In place of three.js's own step that reads the sky: the same, then the walls in the way of it. */
export const SKYLINE_LIGHT = (when: string) => /* glsl */ `#include <lights_fragment_maps>
#if ${when} && defined( USE_ENVMAP )
  radiance = underSkyline( radiance, irradiance * 0.5, geometryPosition, geometryViewDir, geometryNormal, material.roughness );
#endif`;
