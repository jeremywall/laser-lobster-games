import * as THREE from 'three';
import { HALF } from './arena.ts';
import type { Arena } from './arena.ts';
import { cladMaterial } from './cladding.ts';
import { canCrack } from './cracks.ts';
import { litMaterial } from './lighting.ts';
import type { Vec } from './scorch.ts';
import { builtOf } from './smash.ts';

/**
 * Missing bits of trim on a house, a hut or a cabin that rockets have damaged (see cracks.ts): gutters, shutters, logs, thatch.
 *
 * All of one kind's trim in a square of the map is copies of one shape, so a bit of one of them can't be taken out of it. Instead
 * its material leaves out whatever's near where a building was hit. Where those places are is a small picture, with a row for each
 * building, so damaging one only writes a few numbers. The wall behind is still there, so there's never a hole.
 */

/** Two buildings are never closer together than this, middle to middle, both ways at once. So a square this big has one at most. */
const CELL = 6;
const ACROSS = Math.ceil((HALF * 2 + 20) / CELL);
/** As many places as one building can have trim missing from. */
export const BITES_MOST = 10;

const picture = (wide: number, high: number) => {
  const made = new THREE.DataTexture(new Float32Array(wide * high * 4), wide, high, THREE.RGBAFormat, THREE.FloatType);
  made.needsUpdate = true;
  return made;
};
/** Which row each square of the map's building has, from 1, and the places in each row. They're set for each map. */
const uniforms = { biteRows: { value: picture(1, 1) }, bites: { value: picture(1, 1) } };

let surface: THREE.MeshStandardMaterial | null = null;
/** The material of everything that can have bits missing. It's `mapMaterial` otherwise, and only a building that's damaged costs any more to draw. */
export function bittenMaterial(): THREE.MeshStandardMaterial {
  if (surface) return surface;
  const material = (surface = cladMaterial(litMaterial({ vertexColors: true }), true));
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform highp sampler2D biteRows;\nflat varying int vBiteRow;\nvarying vec3 vBiteAt;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        ivec2 biteCell = ivec2( floor( ( instanceMatrix[3].xz + ${(HALF + 10).toFixed(1)} ) / ${CELL.toFixed(1)} ) );
        vBiteRow = int( texelFetch( biteRows, biteCell % textureSize( biteRows, 0 ), 0 ).x + 0.5 );
        vBiteAt = ( instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
      #endif`)}`;
    shader.fragmentShader = `uniform highp sampler2D bites;\nflat varying int vBiteRow;\nvarying vec3 vBiteAt;\n${shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if ( vBiteRow > 0 ) {
        // Ragged, like something snapped off.
        vec3 biteBit = floor( vBiteAt * 5.0 );
        float biteRag = 0.72 + 0.4 * fract( sin( dot( biteBit, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 );
        for ( int i = 0; i < ${BITES_MOST}; i ++ ) {
          vec4 bite = texelFetch( bites, ivec2( i, vBiteRow - 1 ), 0 );
          if ( bite.w == 0.0 ) break;
          if ( distance( vBiteAt, bite.xyz ) < bite.w * biteRag ) discard;
        }
      }`)}`;
  };
  material.customProgramCacheKey = () => `${key}/bitten`;
  return material;
}

/** Gets ready for a map. `set` says where trim's missing from a building, by its place among the boxes the map was built with. */
export function createBites(arena: Arena): { set(index: number, list: readonly { at: Vec; reach: number }[]): void } {
  const rows = new Map<number, number>();
  const cells = picture(ACROSS, ACROSS);
  const { boxes } = builtOf(arena);
  boxes.forEach((b, i) => {
    if (!canCrack(b) || !b.roof) return;
    rows.set(i, rows.size);
    const cell = (from: number, to: number) => Math.floor(((from + to) / 2 + HALF + 10) / CELL);
    cells.image.data![(cell(b.z0, b.z1) * ACROSS + cell(b.x0, b.x1)) * 4] = rows.size;
  });
  const places = picture(BITES_MOST, Math.max(1, rows.size));
  for (const [uniform, next] of [[uniforms.biteRows, cells], [uniforms.bites, places]] as const) {
    uniform.value.dispose();
    uniform.value = next;
  }
  return {
    set(index, list) {
      const row = rows.get(index);
      if (row === undefined) return;
      const data = places.image.data!;
      data.fill(0, row * BITES_MOST * 4, (row + 1) * BITES_MOST * 4);
      list.slice(0, BITES_MOST).forEach(({ at, reach }, i) => { data.set([...at, reach], (row * BITES_MOST + i) * 4); });
      places.needsUpdate = true;
    },
  };
}
