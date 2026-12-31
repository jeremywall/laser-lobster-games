import * as THREE from 'three';
import { groundAt, HALF, INLAND } from './arena.ts';
import type { Arena } from './arena.ts';
import {
  ACROSS, BUMP, BUMP_PIXELS, BUMP_WIDE, Bumps, COVER, FINEST, highUp, hillPictures, LEAST, levelFor, MELT, PATCHES, PATCH_EASE, PATCH_SHIFT, PATCH_WIDE, REACH, SINK, STEPS, sunk, TILE,
} from './bumps.ts';
import type { Fineness, HillKind } from './bumps.ts';
import { claddingNow, whenCladdingChanges } from './cladding.ts';
import { driftTexture } from './facing.ts';
import { halved } from './materials.ts';
import type { Cladding } from './materials.ts';

/**
 * Draws the ground of a map with big hills with its fine detail (bumps.ts) at Medium and High. At Low the
 * ground is a plain mesh (see world.ts), and this isn't there.
 *
 * The ground is cut into square tiles, drawn finely near you and coarsely further off. All the tiles of one
 * level are one draw: a flat grid, which the graphics card lifts up to the real ground and then pushes in and
 * out by the height picture. Before a tile changes level its corners have already slid together into the coarser
 * grid's, and the bumps have sunk away before the coarsest, so nothing pops. Every corner's place is worked out
 * from only where it is on the map, so where two tiles meet, however fine each one is, there's never a gap.
 */

// --- The pictures ---

const made = new Map<string, { tint: Uint8Array; relief: Uint8Array }>();
const textures = new Map<string, { tint: THREE.DataTexture; relief: THREE.DataTexture }>();
function texturesFor(kind: HillKind, cladding: Exclude<Cladding, 'none'>) {
  const key = `${kind}/${cladding}`;
  let pair = textures.get(key);
  if (pair) return pair;
  const size = BUMP_PIXELS[cladding];
  let pictures = made.get(key);
  if (!pictures) {
    const full = cladding === 'light' ? made.get(`${kind}/full`) : undefined;
    const { tint, relief } = full ? { tint: halved(full.tint, size * 2), relief: halved(full.relief, size * 2) } : hillPictures(kind, size);
    made.set(key, pictures = { tint, relief });
  }
  const texture = (data: Uint8Array, color: boolean) => {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = cladding === 'full' ? 4 : 2;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  textures.set(key, pair = { tint: texture(pictures.tint, true), relief: texture(pictures.relief, false) });
  return pair;
}

/** The hillsides being drawn, which change their pictures along with everything else's. */
const wearing = new Set<(cladding: Cladding) => void>();
whenCladdingChanges((cladding) => {
  for (const wear of wearing) wear(cladding);
  dropHillsides(cladding);
});
/** Lets the graphics card's copies of the pictures go. They're sent again if they're needed again. */
export function dropHillsides(except: Cladding = 'none'): void {
  for (const [key, { tint, relief }] of textures) {
    if (key.endsWith(`/${except}`)) continue;
    tint.dispose();
    relief.dispose();
  }
}

// --- The shader ---

const f = (n: number) => n.toFixed(6);

/** Shared by both halves: which two parts of the picture a spot is laid from, and how much of the second. */
const PATCH = /* glsl */ `
  uniform sampler2D hillRelief;
  void hillPatch( vec2 at, sampler2D blotches, out vec2 one, out vec2 two, out float t ) {
    float part = textureLod( blotches, at / ${f(PATCH_WIDE)}, 0.0 ).r * ${f(PATCHES)};
    float k = floor( part );
    vec2 uv = vec2( at.x, - at.y ) / ${f(BUMP_WIDE)};
    one = uv + k * vec2( ${f(PATCH_SHIFT[0])}, ${f(PATCH_SHIFT[1])} );
    two = uv + ( k + 1.0 ) * vec2( ${f(PATCH_SHIFT[0])}, ${f(PATCH_SHIFT[1])} );
    t = smoothstep( ${f(PATCH_EASE[0])}, ${f(PATCH_EASE[1])}, part - k );
  }`;

const VERTEX_START = /* glsl */ `
  /** For each unit of the map: how high the ground is, how much it rises along x and along z, and how rough it is. */
  uniform highp sampler2D hillGround;
  /** For every 2 units: the ground's color, and how much light it gets. */
  uniform highp sampler2D hillColor;
  uniform sampler2D faceDrift;
  /** Where you are: x, how far up counts, and z. */
  uniform vec3 hillFrom;
  /** How close each level comes in. */
  uniform vec4 hillReach;
  uniform float hillSize;
  attribute vec2 tileAt;
  varying float vHillRough;
  varying float vHillLight;
  ${PATCH}

  vec4 hillGroundAt( vec2 p ) {
    vec2 a = min( floor( p ), ${f(ACROSS - 2)} );
    vec2 t = p - a;
    ivec2 i = ivec2( a );
    return mix(
      mix( texelFetch( hillGround, i, 0 ), texelFetch( hillGround, i + ivec2( 1, 0 ), 0 ), t.x ),
      mix( texelFetch( hillGround, i + ivec2( 0, 1 ), 0 ), texelFetch( hillGround, i + ivec2( 1, 1 ), 0 ), t.x ), t.y );
  }
  float hillAway( vec2 p ) {
    return length( vec3( p - ${f(HALF)} - hillFrom.xz, hillFrom.y ).xzy );
  }
  /** How far each level has melted into the one below. */
  vec4 hillMelted( float away ) {
    return clamp( ( away - hillReach * ${f(MELT[0])} ) / max( hillReach * ${f(MELT[1] - MELT[0])}, 1e-4 ), 0.0, 1.0 );
  }`;

/** Where a corner goes. It's in steps of the finest level from the map's first corner, so it's always exact. */
const VERTEX = /* glsl */ `
  vec2 hillAt = tileAt * ${f(STEPS)} + position.xz;
  vec2 hillSlid = vec2( 0.0 );
  float hillStep = 1.0;
  for ( int level = ${FINEST}; level > 0; level -- ) {
    if ( float( level ) <= position.y ) {
      vec2 spot = ( hillAt + hillSlid ) / ${f(STEPS)};
      float t = hillMelted( hillAway( spot ) )[ level - 1 ];
      // Ground with no detail on it is always as coarse as can be, to meet the plain ground beside it.
      if ( t < 1.0 ) t = max( t, 1.0 - smoothstep( ${f(LEAST)}, ${f(LEAST * 4)}, hillGroundAt( spot ).w ) );
      vec2 odd = mod( hillAt, hillStep * 2.0 );
      hillAt -= odd;
      hillSlid += odd * ( 1.0 - t );
    }
    hillStep *= 2.0;
  }
  vec2 hillSpot = ( hillAt + hillSlid ) / ${f(STEPS)};
  vec4 hillHere = hillGroundAt( hillSpot );
  float hillFar = hillAway( hillSpot );
  vec3 hillPlace = vec3( hillSpot.x - ${f(HALF)}, hillHere.x, hillSpot.y - ${f(HALF)} );
  vHillRough = clamp( ( hillHere.w - ${f(LEAST)} ) / ${f(1 - LEAST)}, 0.0, 1.0 );
  float hillStands = vHillRough * ( 1.0 - smoothstep( hillReach.x * ${f(SINK[0])}, hillReach.x * ${f(SINK[1])}, hillFar ) );
  if ( hillStands > 0.0 ) {
    vec2 one, two;
    float t;
    hillPatch( hillPlace.xz, faceDrift, one, two, t );
    // The further apart the corners are, the softer the copy of the picture they follow.
    float soft = log2( 2.0 * hillSize / ${f(BUMP_WIDE)} ) - 1.0 - dot( 1.0 - hillMelted( hillFar ), vec4( 1.0 ) );
    float high = mix( textureLod( hillRelief, one, soft ).w, textureLod( hillRelief, two, soft ).w, t );
    hillPlace.y += clamp( high * 2.0 - 1.0, -1.0, 1.0 ) * ${f(BUMP)} * hillStands;
  }
  #ifdef ROUND_GROUND
    // The Island's grass is round.
    hillPlace.xz *= min( 1.0, ${f(INLAND)} / max( 1.0, length( hillPlace.xz ) ) );
  #endif
  vec4 hillLook = texture2D( hillColor, ( hillPlace.xz + ${f(HALF + 1)} ) / ${f(HALF * 2 + 2)} );
  vColor.rgb = hillLook.rgb;
  vHillLight = hillLook.a;
  vec3 objectNormal = normalize( vec3( - hillHere.y, 1.0, - hillHere.z ) );`;

const FRAGMENT_START = /* glsl */ `
  uniform sampler2D hillTint;
  varying float vHillRough;
  varying float vHillLight;
  ${PATCH}`;

const FRAGMENT = /* glsl */ `
#ifdef FACING
  {
    vec2 hillUv = vec2( vFaceAt.x, - vFaceAt.z ) / ${f(BUMP_WIDE)};
    vec2 hillDx = dFdx( hillUv ), hillDy = dFdy( hillUv );
    if ( vHillRough > 0.0 ) {
      vec2 one, two;
      float t;
      hillPatch( vFaceAt.xz, faceDrift, one, two, t );
      // Most of the ground is all from one part of the picture, so the other isn't looked up there.
      if ( t >= 1.0 ) one = two;
      vec4 hue = textureGrad( hillTint, one, hillDx, hillDy );
      vec4 shape = textureGrad( hillRelief, one, hillDx, hillDy );
      if ( t > 0.0 && t < 1.0 ) {
        hue = mix( hue, textureGrad( hillTint, two, hillDx, hillDy ), t );
        shape = mix( shape, textureGrad( hillRelief, two, hillDx, hillDy ), t );
      }
      float bare = shape.z * vHillRough;
      vec2 hillLean = faceLean( shape.xy );
      #if FACING > 1
        // Close up, stone is pitted.
        float pitted = bare * ( 1.0 - smoothstep( 0.0006, 0.002, max( length( hillDx ), length( hillDy ) ) ) );
        if ( pitted > 0.0 ) {
          vec4 pits = textureGrad( hillRelief, one * 7.0, hillDx * 7.0, hillDy * 7.0 );
          hillLean += pitted * 0.25 * faceLean( pits.xy );
          hue.rgb *= 1.0 + pitted * 0.5 * ( pits.w - 0.5 );
        }
      #endif
      // Moss, grass and earth are the ground's own color, a bit different. Stone and root have a color of their own.
      vec3 covered = diffuseColor.rgb * mix( vec3( 1.0 ), hue.rgb * ${f(COVER)}, vHillRough );
      diffuseColor.rgb = mix( covered, hue.rgb * vHillLight, bare );
      lean = lean * ( 1.0 - 0.9 * bare ) + hillLean * vHillRough;
      faceCrease *= mix( 1.0, hue.a, vHillRough );
      faceRough = mix( faceRough, 0.84, bare );
    }
  }
#endif
#include <alphamap_fragment>`;

/** What the ground is at every spot: how high, how light and what color. */
export interface Ground {
  /** Its color at a corner of the coarsest grid, 2 units apart, and how much light it gets in the fourth number. */
  color(x: number, z: number): readonly [red: number, green: number, blue: number, light: number];
  /** How many units one repeat of its surface is. */
  wide: number;
}

export interface Hillside {
  group: THREE.Group;
  /** Draws it this finely, or not at all. */
  setFineness(next: Fineness | null): void;
  /** Works out how finely to draw each tile for someone at (x, y, z). With a camera, only the ones it sees are drawn. */
  follow(x: number, y: number, z: number, camera?: THREE.Camera): void;
  /** How far the ground is drawn above (or below, less than 0) where it really is. Nothing where it's drawn plain. */
  bump(x: number, z: number): number;
  /** The same up close, wherever you are. */
  bumpNear(x: number, z: number): number;
  /** The most that could be round there. */
  most(x: number, z: number): number;
  /** The same up close, wherever you are. */
  mostNear(x: number, z: number): number;
  /** The tiles drawn at each level, from 0 up, for the tests and for measuring. */
  tiles(): number[];
}

/** Draws the ground with `material`, which already has its surface on it (see facing.ts). */
export function createHillside(arena: Arena, material: THREE.MeshStandardMaterial, ground: Ground): Hillside {
  const kind: HillKind = arena.kind === 'forest' ? 'forest' : 'island';
  const bumps = new Bumps(arena);
  const group = new THREE.Group();

  // --- What the graphics card looks up ---
  const heights = new Float32Array(ACROSS * ACROSS);
  for (let k = 0, i = 0; k < ACROSS; k++) for (let c = 0; c < ACROSS; c++, i++) heights[i] = groundAt(arena, c - HALF, k - HALF);
  const facts = new Float32Array(ACROSS * ACROSS * 4);
  const edge = ACROSS - 1;
  for (let k = 0, i = 0; k < ACROSS; k++) {
    for (let c = 0; c < ACROSS; c++, i++) {
      facts[i * 4] = heights[i]!;
      // Over 2 units each way, so the light is as smooth as it is on the plain ground.
      facts[i * 4 + 1] = (heights[k * ACROSS + Math.min(edge, c + 2)]! - heights[k * ACROSS + Math.max(0, c - 2)]!) / 4;
      facts[i * 4 + 2] = (heights[Math.min(edge, k + 2) * ACROSS + c]! - heights[Math.max(0, k - 2) * ACROSS + c]!) / 4;
      facts[i * 4 + 3] = bumps.rough[i]!;
    }
  }
  const groundMap = new THREE.DataTexture(facts, ACROSS, ACROSS, THREE.RGBAFormat, THREE.FloatType);
  const half = HALF + 1;
  const colors = new Uint16Array(half * half * 4);
  for (let k = 0, i = 0; k < half; k++) for (let c = 0; c < half; c++) for (const n of ground.color(c * 2 - HALF, k * 2 - HALF)) colors[i++] = THREE.DataUtils.toHalfFloat(n);
  const colorMap = new THREE.DataTexture(colors, half, half, THREE.RGBAFormat, THREE.HalfFloatType);
  colorMap.magFilter = colorMap.minFilter = THREE.LinearFilter;
  groundMap.needsUpdate = colorMap.needsUpdate = true;

  const uniforms = {
    hillGround: { value: groundMap }, hillColor: { value: colorMap },
    hillTint: { value: null as THREE.Texture | null }, hillRelief: { value: null as THREE.Texture | null },
    hillFrom: { value: new THREE.Vector3() }, hillReach: { value: new THREE.Vector4() }, hillSize: { value: 1 },
  };
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.defines ??= {};
  if (arena.round) material.defines.ROUND_GROUND = 1;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.faceDrift ??= { value: driftTexture() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_START}`)
      .replace('#include <beginnormal_vertex>', VERTEX)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = hillPlace;')
      .replace('vFaceUv = uv;', `vFaceUv = vec2( hillPlace.x, - hillPlace.z ) / ${f(ground.wide)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_START}`)
      .replace('#include <alphamap_fragment>', FRAGMENT);
  };
  material.customProgramCacheKey = () => `${key}/hillside`;

  let fineness: Fineness | null = null;
  const wear = (cladding: Cladding) => {
    if (cladding === 'none' || !fineness) return;
    const { tint, relief } = texturesFor(kind, cladding);
    uniforms.hillTint.value = tint;
    uniforms.hillRelief.value = relief;
    uniforms.hillSize.value = BUMP_PIXELS[cladding];
  };
  wearing.add(wear);
  material.addEventListener('dispose', () => {
    wearing.delete(wear);
    groundMap.dispose();
    colorMap.dispose();
  });

  // --- The tiles ---
  interface Tile { x: number; z: number; rough: boolean; middle: THREE.Vector3; r: number }
  const tiles: Tile[] = [];
  for (let z = 0; z < HALF * 2; z += TILE) {
    for (let x = 0; x < HALF * 2; x += TILE) {
      const near = (n: number) => Math.max(0, n - HALF, HALF - n - TILE);
      if (arena.round && Math.hypot(near(x), near(z)) >= INLAND) continue;
      let [low, high] = [Infinity, -Infinity];
      for (let k = z; k <= z + TILE; k++) for (let i = x; i <= x + TILE; i++) {
        const y = heights[k * ACROSS + i]!;
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
      tiles.push({
        x, z, rough: bumps.tileIsRough(x, z), middle: new THREE.Vector3(x + TILE / 2 - HALF, (low + high) / 2, z + TILE / 2 - HALF),
        r: Math.hypot(TILE / 2, TILE / 2, (high - low) / 2) + BUMP,
      });
    }
  }
  const levels = Array.from({ length: FINEST + 1 }, (_, level) => {
    const across = (TILE / 2) * 2 ** level;
    const each = STEPS * TILE / across;
    const corners = new Float32Array((across + 1) ** 2 * 3);
    const index: number[] = [];
    for (let k = 0, i = 0; k <= across; k++) {
      for (let c = 0; c <= across; c++, i++) {
        corners.set([c * each, level, k * each], i * 3);
        if (c === across || k === across) continue;
        const next = i + across + 1;
        index.push(i, next, i + 1, next, next + 1, i + 1);
      }
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(corners, 3));
    // Only so that it's lit and shadowed as something with normals. The real ones come from the ground.
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(corners.length), 3));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(tiles.length * 2), 2);
    at.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('tileAt', at);
    geometry.setIndex(index);
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `ground ${level}`;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { geometry, at, mesh, count: 0 };
  });

  const view = new THREE.Frustum();
  const seen = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  const from = uniforms.hillFrom.value;
  const setFineness = (next: Fineness | null) => {
    group.visible = !!next;
    if (next === fineness) return;
    fineness = next;
    if (!next) return;
    uniforms.hillReach.value.set(...REACH[next]);
    wear(claddingNow().cladding);
  };
  group.visible = false;
  const away = (x: number, z: number) => Math.hypot(x - from.x, z - from.z, from.y);

  return {
    group,
    setFineness,
    follow(x, y, z, camera) {
      from.set(x, highUp(arena, x, y, z), z);
      if (!fineness) return;
      if (camera) {
        camera.updateMatrixWorld();
        view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
      }
      for (const level of levels) level.count = 0;
      for (const tile of tiles) {
        if (camera && !view.intersectsSphere(ball.set(tile.middle, tile.r))) continue;
        const [dx, dz] = [Math.max(0, Math.abs(tile.middle.x - x) - TILE / 2), Math.max(0, Math.abs(tile.middle.z - z) - TILE / 2)];
        const level = levels[tile.rough ? levelFor(fineness, Math.hypot(dx, dz, from.y)) : 0]!;
        level.at.setXY(level.count++, tile.x, tile.z);
      }
      for (const { geometry, at, mesh, count } of levels) {
        geometry.instanceCount = count;
        mesh.visible = count > 0;
        at.clearUpdateRanges();
        at.addUpdateRange(0, count * 2);
        at.needsUpdate = true;
      }
    },
    bump: (x, z) => (fineness ? bumps.at(x, z) * sunk(fineness, away(x, z)) : 0),
    bumpNear: (x, z) => (fineness ? bumps.at(x, z) : 0),
    most: (x, z) => (fineness ? bumps.most(x, z) * sunk(fineness, away(x, z)) : 0),
    mostNear: (x, z) => (fineness ? bumps.most(x, z) : 0),
    tiles: () => levels.map((level) => (group.visible ? level.count : 0)),
  };
}
