import * as THREE from 'three';
import { claddingNow, whenCladdingChanges } from './cladding.ts';
import { litMaterial } from './lighting.ts';
import { halved } from './materials.ts';
import type { Cladding } from './materials.ts';
import { SKYLINE_LIGHT, SKYLINE_START, skylineUniforms } from './skyline.ts';
import { driftPicture, SURFACES, surfaceBytes, surfacePictures, surfaceSize } from './surfaces.ts';
import type { SurfaceName, SurfacePictures } from './surfaces.ts';
import * as painted from './textures.ts';
import { relief } from './textures.ts';
import type { Surface } from './textures.ts';

/**
 * Laying the maps' surfaces (surfaces.ts) on roads, lawns and walls. Each has two pictures on the graphics
 * card, and goes on by the shape's own texture coordinates, just where the older one in textures.ts did.
 * At Low the older ones are all there is.
 *
 * So you don't see the same square over and over, loose ground is laid in patches that melt into each other,
 * walls and paving pick a different window or slab for each place, and everything's color drifts a little
 * over tens of units.
 */

const OLD: Record<SurfaceName, () => Surface> = {
  asphalt: painted.asphalt, grass: painted.grass, paving: painted.paving, sand: painted.sand, gravel: painted.gravel, dirt: painted.dirt,
  office: painted.officeWall, shop: painted.shopFront, siding: painted.siding, shingles: painted.shingles, crate: painted.crateWood,
  bark: painted.bark, leaves: painted.leaves, boards: painted.boards,
};

/** The ones that are only ever on the ground. */
const LYING: ReadonlySet<SurfaceName> = new Set<SurfaceName>(['asphalt', 'grass', 'paving', 'sand', 'gravel', 'dirt']);

// --- The pictures ---

const made = new Map<string, SurfacePictures>();
function picturesFor(name: SurfaceName, cladding: Exclude<Cladding, 'none'>): SurfacePictures {
  const key = `${name}/${cladding}`;
  let pictures = made.get(key);
  if (!pictures) {
    const full = cladding === 'light' ? made.get(`${name}/full`) : undefined;
    pictures = full ? { size: full.size / 2, tint: halved(full.tint, full.size), relief: halved(full.relief, full.size), height: full.height } : surfacePictures(name, surfaceSize(name, cladding));
    // Only the drawing of them needs the heights.
    made.set(key, pictures = { ...pictures, height: new Float32Array(0) });
  }
  return pictures;
}

const textures = new Map<string, { tint: THREE.DataTexture; relief: THREE.DataTexture }>();
function texturesFor(name: SurfaceName, cladding: Exclude<Cladding, 'none'>) {
  const key = `${name}/${cladding}`;
  let pair = textures.get(key);
  if (!pair) {
    const { size, tint, relief } = picturesFor(name, cladding);
    const texture = (data: Uint8Array, color: boolean) => {
      const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      // Roads are seen at a slant, where this keeps them sharp without shimmering.
      t.anisotropy = cladding === 'full' ? 8 : 4;
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    textures.set(key, pair = { tint: texture(tint, true), relief: texture(relief, false) });
  }
  return pair;
}

let drift: THREE.DataTexture | null = null;
export function driftTexture(): THREE.DataTexture {
  if (drift) return drift;
  const size = 128;
  drift = new THREE.DataTexture(driftPicture(size) as Uint8Array<ArrayBuffer>, size, size);
  drift.wrapS = drift.wrapT = THREE.RepeatWrapping;
  drift.magFilter = THREE.LinearFilter;
  drift.minFilter = THREE.LinearMipmapLinearFilter;
  drift.generateMipmaps = true;
  drift.needsUpdate = true;
  return drift;
}

// --- The materials that use them ---

interface Facing { material: THREE.MeshStandardMaterial; name: SurfaceName; repeat: number; bump: number | undefined; uniforms: ReturnType<typeof uniformsFor>; old: THREE.Texture | null }
const faced = new Set<Facing>();

const uniformsFor = (name: SurfaceName, repeat: number, wet: readonly [number, number]) => {
  const { times, cells, drift: color, grit } = SURFACES[name];
  return {
    faceTint: { value: null as THREE.Texture | null },
    faceRelief: { value: null as THREE.Texture | null },
    faceDrift: { value: null as THREE.Texture | null },
    faceTimes: { value: times * repeat },
    faceCells: { value: new THREE.Vector3(cells?.across ?? 1, cells?.up ?? 1, cells?.shade ?? 0) },
    /** How much the color drifts, and how much finer grit there is. */
    faceVary: { value: new THREE.Vector4(...color, grit ?? 0) },
    /** From how far out from the middle of the map it's damp, and where it's soaked. */
    faceWet: { value: new THREE.Vector2(...wet) },
  };
};

/** Gives one material its pictures, or the older ones at Low. */
function wear(facing: Facing, cladding: Cladding): void {
  const { material, name, repeat, bump, uniforms } = facing;
  if (cladding === 'none') {
    if (!facing.old) {
      const old = OLD[name]();
      // A tree's leaves are small in the picture and seen from far off, so they need more to show.
      relief(old.map, (bump ?? old.bump ?? 1) * (name === 'leaves' ? 2.5 : 1), LYING.has(name) ? 'ground' : 'wall');
      old.map.repeat.set(repeat, repeat);
      facing.old = old.map;
    }
    material.map = facing.old;
    delete material.defines!.FACING;
  } else {
    const { tint, relief } = texturesFor(name, cladding);
    uniforms.faceTint.value = tint;
    uniforms.faceRelief.value = relief;
    uniforms.faceDrift.value = driftTexture();
    material.map = null;
    material.defines!.FACING = cladding === 'full' ? 2 : 1;
  }
  material.needsUpdate = true;
}

whenCladdingChanges((cladding) => {
  for (const facing of faced) wear(facing, cladding);
  dropFacings(cladding);
});

/** Lets the graphics card's copies of the pictures go. They're sent again if they're needed again. */
export function dropFacings(except: Cladding = 'none'): void {
  for (const [key, { tint, relief }] of textures) {
    if (key.endsWith(`/${except}`)) continue;
    tint.dispose();
    relief.dispose();
  }
  if (except === 'none') drift?.dispose();
}

/** The surfaces on the map now, how they're drawn, and how much graphics memory their pictures take. */
export function facingsNow(): { names: SurfaceName[]; cladding: Cladding; bytes: number } {
  const names = [...new Set([...faced].map((f) => f.name))];
  const { cladding } = claddingNow();
  return { names, cladding, bytes: surfaceBytes(names, cladding) };
}

const VERTEX_START = /* glsl */ `
#ifdef FACING
  varying vec2 vFaceUv;
  varying vec3 vFaceAt;
  varying vec3 vFaceOut;
  flat varying float vFacePlane;
#endif`;

const VERTEX = /* glsl */ `
#ifdef FACING
  vec4 faceAt = vec4( transformed, 1.0 );
  vec3 faceOut = objectNormal;
  #ifdef USE_INSTANCING
    faceAt = instanceMatrix * faceAt;
    faceOut = mat3( instanceMatrix ) * faceOut;
  #endif
  faceAt = modelMatrix * faceAt;
  vFaceAt = faceAt.xyz;
  vFaceOut = normalize( mat3( modelMatrix ) * faceOut );
  vFaceUv = uv;
  // The same for a whole wall, and different for the next one.
  vFacePlane = dot( faceAt.xyz, abs( vFaceOut ) );
#endif`;

const FRAGMENT_START = /* glsl */ `
#ifdef FACING
  varying vec2 vFaceUv;
  varying vec3 vFaceAt;
  varying vec3 vFaceOut;
  flat varying float vFacePlane;
  uniform sampler2D faceTint;
  uniform sampler2D faceRelief;
  uniform sampler2D faceDrift;
  uniform float faceTimes;
  uniform vec3 faceCells;
  uniform vec4 faceVary;
  uniform vec2 faceWet;

  vec2 faceHash( vec2 p ) {
    vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
    q += dot( q, q.yzx + 33.33 );
    return fract( ( q.xx + q.yz ) * q.zy );
  }
  vec2 faceLean( vec2 kept ) {
    vec2 n = kept * 2.00787 - 1.00787;
    return n / sqrt( max( 0.05, 1.0 - dot( n, n ) ) );
  }
  #if FACING > 1
    ${SKYLINE_START}
  #endif
#endif`;

/** The color, and everything else read from the pictures along with it. */
const FRAGMENT_COLOR = (loose: boolean, cells: boolean) => /* glsl */ `
float faceRough = roughness;
#ifdef FACING
  vec2 faceUv = vFaceUv * faceTimes;
  vec2 faceDx = dFdx( faceUv ), faceDy = dFdy( faceUv );
  vec3 faceSide = abs( vFaceOut );
  vec2 faceWhere = faceSide.y > 0.6 ? vFaceAt.xz : vec2( vFaceAt.x + vFaceAt.z, vFaceAt.y );
  vec4 faceDrifts = texture2D( faceDrift, faceWhere / 57.0 );
  float faceShade = 0.0;
  ${loose ? /* glsl */ `
    // Two patches of it, each from somewhere else in the picture, melting into each other.
    float patchAt = faceDrifts.r * 7.0;
    float patchIn = fract( patchAt );
    vec2 patchA = faceUv + faceHash( vec2( floor( patchAt ), 3.0 ) );
    vec2 patchB = faceUv + faceHash( vec2( floor( patchAt ) + 1.0, 3.0 ) );
    vec4 tintA = textureGrad( faceTint, patchA, faceDx, faceDy ), tintB = textureGrad( faceTint, patchB, faceDx, faceDy );
    patchIn = smoothstep( 0.25, 0.75, patchIn - 0.3 * ( tintA.g - tintB.g ) );
    vec4 tint = mix( tintA, tintB, patchIn );
    vec4 kept = mix( textureGrad( faceRelief, patchA, faceDx, faceDy ), textureGrad( faceRelief, patchB, faceDx, faceDy ), patchIn );
  ` : /* glsl */ `
    ${cells ? /* glsl */ `
      // A different window, slab or board for each place.
      vec2 faceCell = floor( faceUv * faceCells.xy );
      vec2 facePick = faceHash( faceCell + vec2( fract( vFacePlane * 0.137 ) * 97.0, 5.0 ) );
      faceUv = ( floor( facePick * faceCells.xy ) + fract( faceUv * faceCells.xy ) ) / faceCells.xy;
      faceShade = faceCells.z * ( faceHash( faceCell + 17.0 ).x - 0.5 );
    ` : ''}
    vec4 tint = textureGrad( faceTint, faceUv, faceDx, faceDy );
    vec4 kept = textureGrad( faceRelief, faceUv, faceDx, faceDy );
  `}
  float faceCrease = tint.a;
  float faceGlass = kept.w;
  faceRough = kept.z;
  vec2 lean = faceLean( kept.xy );
  // From far off the relief is too small to see, and it's averaged flat. What it did to the light is left as roughness, so nothing sparkles.
  float faceFar = smoothstep( 0.004, 0.05, max( length( faceDx ), length( faceDy ) ) );
  faceRough = mix( faceRough, max( faceRough, mix( 0.9, 0.2, faceGlass ) ), faceFar );
  lean *= 1.0 - 0.6 * faceFar;
  #if FACING > 1
    // Close up, finer grit on top.
    float faceNear = faceVary.w * ( 1.0 - faceGlass ) * ( 1.0 - smoothstep( 0.0008, 0.0024, max( length( faceDx ), length( faceDy ) ) ) );
    if ( faceNear > 0.0 ) lean += faceNear * 0.6 * faceLean( textureGrad( faceRelief, faceUv * 5.0, faceDx * 5.0, faceDy * 5.0 ).xy );
  #endif

  // Its color drifts from place to place.
  float faceSpread = faceDrifts.g - 0.5;
  vec3 faceTone = 1.0 + 1.3 * faceVary.rgb * faceSpread + faceShade;
  // The wall's paint isn't on its windows.
  vec3 facePaint = vec3( 1.0 );
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
    facePaint = vColor.rgb;
  #endif
  diffuseColor.rgb *= tint.rgb * mix( facePaint * faceTone, vec3( 1.0 ), 0.85 * faceGlass );
  faceRough = clamp( faceRough + 0.14 * ( faceDrifts.b - 0.5 ) * ( 1.0 - faceGlass ), 0.04, 1.0 );

  float faceSoaked = 0.0;
  if ( faceWet.y > 0.0 ) {
    // Wet sand along the shore: darker, smoother and shinier, up to a wavy line.
    faceSoaked = smoothstep( faceWet.x, faceWet.y, length( vFaceAt.xz ) + 5.0 * ( faceDrifts.b - 0.5 ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.6, 0.57, 0.53 ), faceSoaked );
    faceRough = mix( faceRough, 0.13, faceSoaked );
    lean *= 1.0 - 0.9 * faceSoaked;
    faceCrease = mix( faceCrease, 1.0, faceSoaked );
  }
#else
  #include <color_fragment>
#endif`;

const FRAGMENT_NORMAL = /* glsl */ `
#ifdef FACING
  // Which way the picture runs over the surface here, from how it changes from one pixel to the next.
  vec3 facePx = - dFdx( vViewPosition ), facePy = - dFdy( vViewPosition );
  vec3 faceAcross = cross( facePy, normal ), faceUp = cross( normal, facePx );
  vec3 faceT = faceAcross * faceDx.x + faceUp * faceDy.x;
  vec3 faceB = faceAcross * faceDx.y + faceUp * faceDy.y;
  float faceBig = max( dot( faceT, faceT ), dot( faceB, faceB ) );
  if ( faceBig > 0.0 ) normal = normalize( normal + ( faceT * lean.x + faceB * lean.y ) * inversesqrt( faceBig ) );
#endif`;

/** Window glass reflects more than most things do, so you see the sky in it as well as the room behind. */
const FRAGMENT_GLASS = /* glsl */ `#include <lights_physical_fragment>
#ifdef FACING
  material.specularColor = material.specularColorBlended = mix( material.specularColorBlended, vec3( 0.4 ), max( faceGlass, 0.2 * faceSoaked ) );
#endif`;

const FRAGMENT_LIGHT = /* glsl */ `
#ifdef FACING
  // Less light gets down into the creases.
  reflectedLight.indirectDiffuse *= faceCrease;
  reflectedLight.indirectSpecular *= faceCrease;
  reflectedLight.directDiffuse *= 0.6 + 0.4 * faceCrease;
  reflectedLight.directSpecular *= 0.4 + 0.6 * faceCrease;
#endif`;

export interface FacingLook {
  /** How rough the older one is at Low, where it isn't in its picture. */
  rough?: number;
  /** Whether the shape's corners have colors. */
  tint?: boolean;
  /** How many more times it repeats than the shape's texture coordinates say. */
  repeat?: number;
  /** How strong the older one's bumps are at Low, if not as usual. */
  bump?: number;
  /** Damp from this far out from the middle of the map, and soaked from that far. */
  wet?: readonly [number, number];
}

/** Puts a surface on a material that may already have shader changes of its own, such as swaying in the wind. */
export function face(material: THREE.MeshStandardMaterial, name: SurfaceName, { repeat = 1, bump, wet = [0, 0] }: FacingLook = {}): THREE.MeshStandardMaterial {
  const uniforms = uniformsFor(name, repeat, wet);
  const { loose = false, cells } = SURFACES[name];
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.defines ??= {};
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms, skylineUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_START}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_START}`)
      .replace('#include <color_fragment>', FRAGMENT_COLOR(loose, !!cells))
      .replace('#include <roughnessmap_fragment>', '#ifdef FACING\nfloat roughnessFactor = faceRough;\n#else\n#include <roughnessmap_fragment>\n#endif')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAGMENT_NORMAL}`)
      .replace('#include <lights_physical_fragment>', FRAGMENT_GLASS)
      .replace('#include <lights_fragment_maps>', SKYLINE_LIGHT('defined( FACING ) && FACING > 1'))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${FRAGMENT_LIGHT}`);
  };
  material.customProgramCacheKey = () => `${key}/facing${loose ? ' loose' : ''}${cells ? ' cells' : ''}`;
  const facing: Facing = { material, name, repeat, bump, uniforms, old: null };
  faced.add(facing);
  material.addEventListener('dispose', () => faced.delete(facing));
  wear(facing, claddingNow().cladding);
  return material;
}

/** A new material with a surface on it. */
export const surfaceMaterial = (name: SurfaceName, look: FacingLook = {}): THREE.MeshStandardMaterial =>
  face(litMaterial({ vertexColors: look.tint ?? true, roughness: look.rough ?? 0.95, metalness: 0 }), name, look);
