import * as THREE from 'three';
import { halved, layerOf, LAYERS, libraryBytes, makeLibrary, MATERIAL_NAMES, materialIndex, PICTURE_SIZE, recipeOf } from './materials.ts';
import type { Cladding, Material } from './materials.ts';
import { SKYLINE_LIGHT, SKYLINE_START, skylineUniforms } from './skyline.ts';

/**
 * Laying the materials (materials.ts) on models. All of their pictures are in two stacks on the
 * graphics card, and each corner of a model says which layer it's made of, so a person in cloth,
 * leather and metal is still one draw.
 *
 * Models have no texture coordinates. The pictures are laid on from three sides, as if projected
 * from the front, the side and above, and blended where a surface faces between two of them. That
 * goes by where each corner is on the model at rest, before its bones move it, so nothing stretches
 * or slides about as they do.
 *
 * A lock of fur or a feather is too small and lies every which way, so each of its corners says which
 * spot of the picture goes there instead (`spotCode`): its strands and barbs always run from root to tip.
 * A tentacle, which is a new shape every frame, does the same with an attribute (`laid`).
 */

/** Which way a bit's grain runs: along x, y or z. */
export type Grain = 0 | 1 | 2;

/** What a corner keeps in the fourth number of its `finish`: its material and which way its grain runs. */
export const stuffCode = (name: Material, grain: Grain = 2): number => materialIndex(name) + grain * 64;
/** A spot of a material's picture, each way from 0 to 1, as one whole number: `along` its grain, and `across` it. */
export const spotCode = (along: number, across: number): number => {
  const whole = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255);
  return whole(across) + whole(along) * 256;
};
/** What a corner keeps if it says which spot of the picture goes there. It still fits in a number exactly. */
export const spotStuff = (name: Material, spot: number): number => materialIndex(name) + 3 * 64 + spot * 256;
/** And back again. A `grain` of 3 means it has a spot of its own. */
export const readStuff = (code: number): { name: Material | undefined; grain: number; spot?: { along: number; across: number } } => {
  const grain = Math.floor(code / 64) % 4;
  const spot = Math.floor(code / 256);
  return { name: MATERIAL_NAMES[code % 64], grain, ...(grain === 3 ? { spot: { along: Math.floor(spot / 256) / 255, across: (spot % 256) / 255 } } : {}) };
};

const COUNT = MATERIAL_NAMES.length;
const recipes = MATERIAL_NAMES.map(recipeOf);
/** What the shader needs to know about each material besides its pictures. */
const uniforms = {
  stuffTint: { value: null as THREE.DataArrayTexture | null },
  stuffRelief: { value: null as THREE.DataArrayTexture | null },
  /** Squares of it to a unit, how metal its metal is, whether that shows as steel, and its sheen. */
  stuffLook: { value: recipes.map((r) => new THREE.Vector4(1 / (r?.wide ?? 0.2), r?.metal ?? 0, r?.painted ? 1 : 0, r?.sheen ?? 0)) },
  /** How much its edges wear, how pale and how rough that leaves them, and its mud. */
  stuffWear: { value: recipes.map((r) => new THREE.Vector4(r?.worn ?? 0, r?.wornPale ?? 1, r?.wornRough ?? 1, r?.mud ?? 0)) },
  /** Its clear coat, how much it reflects seen straight on, whose pictures it uses, and how much of its relief shows. */
  stuffShine: { value: recipes.map((r, i) => new THREE.Vector4(r?.clear ?? 0, r?.mirror ?? 0.04, layerOf(MATERIAL_NAMES[i]!), r?.bump ?? 1)) },
};

const stacks = new Map<Cladding, { tint: THREE.DataArrayTexture; relief: THREE.DataArrayTexture }>();
const bytesOf = (t: THREE.DataArrayTexture) => t.image.data as Uint8Array;
function stackOf(cladding: Exclude<Cladding, 'none'>) {
  let made = stacks.get(cladding);
  if (!made) {
    const size = PICTURE_SIZE[cladding];
    const full = cladding === 'light' ? stacks.get('full') : undefined;
    const pictures = full ? { tint: halved(bytesOf(full.tint), size * 2), relief: halved(bytesOf(full.relief), size * 2) } : makeLibrary(size);
    const texture = (data: Uint8Array) => {
      const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, LAYERS.length);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = cladding === 'full' ? 4 : 1;
      t.needsUpdate = true;
      return t;
    };
    made = { tint: texture(pictures.tint), relief: texture(pictures.relief) };
    stacks.set(cladding, made);
  }
  return made;
}

/** Lets the graphics card's copies of the pictures go. They're sent again if they're needed again. */
export function dropPictures(except: Cladding = 'none'): void {
  for (const [name, { tint, relief }] of stacks) {
    if (name === except) continue;
    tint.dispose();
    relief.dispose();
  }
}

/** Light round the edges of people, for a map dark enough that they'd vanish against the ground (see world.ts). Black is none. */
export const rimLight = { value: new THREE.Color(0) };
/** How much of it shows, from facing you to edge on. */
const RIM = /* glsl */ `
reflectedLight.indirectDiffuse += vRimmed * rimLight * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.2 );`;

/** The materials every clad surface uses, so they can all be switched at once. */
const clad: THREE.Material[] = [];
let now: Cladding = 'none';
const watchers: ((next: Cladding) => void)[] = [];
/** Calls this whenever how much is drawn changes, for the maps' surfaces (facing.ts) to follow. */
export const whenCladdingChanges = (then: (next: Cladding) => void): void => { watchers.push(then); };
const setDefines = (material: THREE.Material) => {
  if (now === 'none') delete material.defines!.CLADDING;
  else material.defines!.CLADDING = now === 'full' ? 2 : 1;
};

/** Draws everything with this much of the materials from now on. The pictures are made the first time they're asked for. */
export function setCladding(next: Cladding): void {
  if (next === now) return;
  now = next;
  if (next !== 'none') {
    const { tint, relief } = stackOf(next);
    uniforms.stuffTint.value = tint;
    uniforms.stuffRelief.value = relief;
  }
  dropPictures(next);
  for (const material of clad) {
    setDefines(material);
    material.needsUpdate = true;
  }
  for (const then of watchers) then(next);
}
/** What's drawn now, and how much graphics memory its pictures take. */
export const claddingNow = (): { cladding: Cladding; bytes: number } => ({ cladding: now, bytes: libraryBytes(now) });

const VERTEX_START = /* glsl */ `
#ifdef CLADDING
  flat varying float vStuff;
  varying vec3 vRest;
  varying vec3 vRestNormal;
  varying mat3 vRestToView;
  #ifdef LAID
    attribute vec2 laid;
  #endif
#endif`;

const VERTEX = (map: boolean) => /* glsl */ `
#ifdef CLADDING
  // Where this corner is at rest, turned so its grain runs along z.
  float stuffWay = floor( finish.w / 64.0 );
  vStuff = finish.w - stuffWay * 64.0;
  float stuffSpot = floor( stuffWay / 4.0 );
  stuffWay -= stuffSpot * 4.0;
  mat3 restToView = mat3( 1.0 );
  #ifdef USE_SKINNING
    restToView = mat3( skinMatrix );
  #endif
  #ifdef USE_INSTANCING
    restToView = mat3( instanceMatrix ) * restToView;
  #endif
  restToView = normalMatrix * restToView;
  restToView = mat3( normalize( restToView[ 0 ] ), normalize( restToView[ 1 ] ), normalize( restToView[ 2 ] ) );
  vec3 restAt = position;
  ${map ? /* glsl */ `
    // There are many copies of the map's things. A stretched one mustn't stretch its pictures, and no two look quite the same.
    #ifdef USE_INSTANCING
      restAt = position * vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) );
      restAt += fract( floor( instanceMatrix[ 3 ].xyz * 4.0 ) * vec3( 0.137, 0.311, 0.173 ) ) * 3.0;
    #endif` : ''}
  #ifdef STRETCHED
    // Water is stretched out over the sea, and its ripples mustn't be.
    restAt *= vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
  #endif
  #ifdef LAID
    vStuff += 64.0; vRest = vec3( laid.y, 0.0, laid.x ); vRestNormal = vec3( 0.0, 1.0, 0.0 ); vRestToView = restToView;
  #else
  if ( stuffWay > 2.5 ) {
    // It says itself which spot of the picture goes here. 64 more tells the next part so.
    float spotAlong = floor( stuffSpot / 256.0 );
    vStuff += 64.0; vRest = vec3( stuffSpot - spotAlong * 256.0, 0.0, spotAlong ) / 255.0; vRestNormal = vec3( 0.0, 1.0, 0.0 ); vRestToView = restToView;
  } else if ( stuffWay < 0.5 ) {
    vRest = restAt.yzx; vRestNormal = normal.yzx; vRestToView = mat3( restToView[ 1 ], restToView[ 2 ], restToView[ 0 ] );
  } else if ( stuffWay < 1.5 ) {
    vRest = restAt.zxy; vRestNormal = normal.zxy; vRestToView = mat3( restToView[ 2 ], restToView[ 0 ], restToView[ 1 ] );
  } else {
    vRest = restAt; vRestNormal = normal; vRestToView = restToView;
  }
  #endif
#endif`;

const FRAGMENT_START = /* glsl */ `
#ifdef CLADDING
  flat varying float vStuff;
  varying vec3 vRest;
  varying vec3 vRestNormal;
  varying mat3 vRestToView;
  uniform sampler2DArray stuffTint;
  uniform sampler2DArray stuffRelief;
  uniform vec4 stuffLook[ ${COUNT} ];
  uniform vec4 stuffWear[ ${COUNT} ];
  uniform vec4 stuffShine[ ${COUNT} ];
  #if CLADDING > 1
    ${SKYLINE_START}
  #endif

  /** Which way the surface leans, from the relief picture. */
  vec2 leanOf( vec2 kept ) {
    vec2 n = kept * 2.00787 - 1.00787;
    return n / sqrt( max( 0.05, 1.0 - dot( n, n ) ) );
  }
  /** The relief alone, laid on from the three sides. */
  vec3 leanAt( float layer, vec3 at, vec3 dx, vec3 dy, vec3 side ) {
    vec3 lean = vec3( 0.0 );
    if ( side.x > 0.0 ) lean.zy += side.x * leanOf( textureGrad( stuffRelief, vec3( at.zy, layer ), dx.zy, dy.zy ).xy );
    if ( side.y > 0.0 ) lean.zx += side.y * leanOf( textureGrad( stuffRelief, vec3( at.zx, layer ), dx.zx, dy.zx ).xy );
    if ( side.z > 0.0 ) lean.xy += side.z * leanOf( textureGrad( stuffRelief, vec3( at.xy, layer ), dx.xy, dy.xy ).xy );
    return lean;
  }
#endif`;

/** The color, and everything else read from the pictures along with it. */
const FRAGMENT_COLOR = /* glsl */ `
float stuffRough = vFinish.x;
float stuffMetal = vFinish.y;
#ifdef CLADDING
  float crease = 1.0;
  float sheen = 0.0;
  vec3 stuffLean = vec3( 0.0 );
  int stuff = int( vStuff + 0.5 );
  // Whether each corner says which spot of the picture goes there.
  bool ownSpot = stuff >= 64;
  if ( ownSpot ) stuff -= 64;
  if ( stuff > 0 ) {
    vec4 look = stuffLook[ stuff ];
    vec3 restNormal = normalize( vRestNormal );
    vec3 side = pow( abs( restNormal ), vec3( 5.0 ) );
    side = max( side / ( side.x + side.y + side.z ) - 0.06, 0.0 );
    side /= side.x + side.y + side.z;
    vec3 rest = ownSpot ? vRest / look.x : vRest;
    vec3 restX = dFdx( rest ), restY = dFdy( rest );
    vec3 at = rest * look.x, dx = restX * look.x, dy = restY * look.x;
    float layer = stuffShine[ stuff ].z;
    vec4 tint = vec4( 0.0 );
    vec4 kept = vec4( 0.0 );
    if ( side.x > 0.0 ) {
      tint += side.x * textureGrad( stuffTint, vec3( at.zy, layer ), dx.zy, dy.zy );
      vec4 r = textureGrad( stuffRelief, vec3( at.zy, layer ), dx.zy, dy.zy );
      stuffLean.zy += side.x * leanOf( r.xy );
      kept += side.x * r;
    }
    if ( side.y > 0.0 ) {
      tint += side.y * textureGrad( stuffTint, vec3( at.zx, layer ), dx.zx, dy.zx );
      vec4 r = textureGrad( stuffRelief, vec3( at.zx, layer ), dx.zx, dy.zx );
      stuffLean.zx += side.y * leanOf( r.xy );
      kept += side.y * r;
    }
    if ( side.z > 0.0 ) {
      tint += side.z * textureGrad( stuffTint, vec3( at.xy, layer ), dx.xy, dy.xy );
      vec4 r = textureGrad( stuffRelief, vec3( at.xy, layer ), dx.xy, dy.xy );
      stuffLean.xy += side.z * leanOf( r.xy );
      kept += side.z * r;
    }
    vec3 paler = tint.rgb * 1.9922;
    stuffRough *= kept.z * 1.9922;
    crease = tint.a;
    float bare = kept.w;

    #if CLADDING > 1
      vec4 wear = stuffWear[ stuff ];
      sheen = look.w;
      float pixel = max( length( restX ), length( restY ) );
      // Close up, such as on the gun in your own hands, the same relief again, four times finer.
      float near = 1.0 - smoothstep( 0.0005, 0.0014, pixel );
      if ( near > 0.0 && ! ownSpot ) stuffLean += near * 0.45 * leanAt( layer, at * 4.3, dx * 4.3, dy * 4.3, side );
      if ( wear.x > 0.0 && ! ownSpot ) {
        // An edge is where the surface turns away from itself fast. It's too small to see from far off.
        vec3 turnX = dFdx( vRestNormal ), turnY = dFdy( vRestNormal );
        float bend = ( dot( turnX, restX ) + dot( turnY, restY ) ) / max( dot( restX, restX ) + dot( restY, restY ), 1e-10 );
        float edge = smoothstep( 55.0, 130.0, bend ) * ( 1.0 - smoothstep( 0.004, 0.012, pixel ) );
        vec2 s = side.x > 0.5 ? rest.zy : side.y > 0.5 ? rest.zx : rest.xy;
        vec2 sx = side.x > 0.5 ? restX.zy : side.y > 0.5 ? restX.zx : restX.xy;
        vec2 sy = side.x > 0.5 ? restY.zy : side.y > 0.5 ? restY.zx : restY.xy;
        vec3 marks = textureGrad( stuffTint, vec3( s * 5.0, 0.0 ), sx * 5.0, sy * 5.0 ).rgb;
        float worn = wear.x * smoothstep( 0.5, 0.62, edge * 0.42 + marks.r * 0.5 + ( marks.g - 0.5 ) * 0.12 ) * step( 0.01, edge );
        paler *= mix( 1.0, wear.y, worn );
        stuffRough *= mix( 1.0, wear.z, worn );
        bare = max( bare, worn );
        if ( wear.w > 0.0 ) {
          float mud = wear.w * ( 1.0 - smoothstep( -0.03, 0.02, rest.y - marks.b * 0.09 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.19, 0.115, 0.06 ), mud );
          stuffRough = mix( stuffRough, 1.0, mud );
        }
      }
    #endif

    stuffLean *= stuffShine[ stuff ].w;
    #ifdef STRETCHED
      // Four sets of ripples crossing on the water, too fine to see from far off.
      vec2 water = rest.xz + rest.y * vec2( 0.4, 0.9 );
      water += 0.4 * sin( water.yx * vec2( 1.1, 0.9 ) );
      stuffLean.xz += ( 1.0 - smoothstep( 0.06, 0.5, max( length( restX ), length( restY ) ) ) ) * (
        0.06 * vec2( 0.8, 0.6 ) * cos( dot( water, vec2( 1.5, 1.1 ) ) ) + 0.055 * vec2( -0.5, 0.86 ) * cos( dot( water, vec2( -1.6, 2.7 ) ) )
        + 0.05 * vec2( 0.95, -0.3 ) * cos( dot( water, vec2( 5.0, -1.6 ) ) ) + 0.045 * vec2( 0.2, 0.98 ) * cos( dot( water, vec2( 1.8, 8.5 ) ) ) );
    #endif
    diffuseColor.rgb *= paler;
    // Metal that shows through paint is steel, whatever the paint's color.
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.52, 0.54, 0.57 ), bare * look.z );
    stuffRough = mix( stuffRough, 0.34, bare * look.z );
    stuffMetal = mix( bare * max( vFinish.y, look.y ), mix( vFinish.y, 1.0, bare ), look.z );
    stuffRough = clamp( stuffRough, 0.05, 1.0 );
  }
#endif`;

const FRAGMENT_NORMAL = /* glsl */ `
#ifdef CLADDING
  vec3 smoothNormal = normal;
  if ( stuff > 0 ) {
    // Only what leans along the surface, and turned the way the bones have turned it.
    vec3 flatNormal = normalize( vRestNormal );
    stuffLean -= flatNormal * dot( stuffLean, flatNormal );
    mat3 leanToView = vRestToView;
    if ( ownSpot ) {
      // Which way along and across the picture are, worked out from how it lies on the screen.
      vec3 spotX = dFdx( - vViewPosition ), spotY = dFdy( - vViewPosition );
      vec2 laidX = dFdx( vRest.zx ), laidY = dFdy( vRest.zx );
      vec3 downX = cross( normal, spotX ), downY = cross( spotY, normal );
      vec3 along = downY * laidX.x + downX * laidY.x, across = downY * laidX.y + downX * laidY.y;
      float most = max( dot( along, along ), dot( across, across ) );
      leanToView = most > 0.0 ? mat3( across, vec3( 0.0 ), along ) * inversesqrt( most ) : mat3( 0.0 );
    }
    normal = normalize( normal + leanToView * stuffLean );
  }
#endif`;

/** Glass and the like reflect more than most things do. */
const FRAGMENT_SHINE = /* glsl */ `#include <lights_physical_fragment>
#if defined( CLADDING ) && CLADDING > 1
  material.specularColorBlended = mix( vec3( stuffShine[ stuff ].y ), diffuseColor.rgb, metalnessFactor );
#endif`;

const FRAGMENT_LIGHT = /* glsl */ `
#ifdef CLADDING
  // Less light gets down into the creases.
  reflectedLight.indirectDiffuse *= crease;
  reflectedLight.indirectSpecular *= crease;
  reflectedLight.directDiffuse *= 0.55 + 0.45 * crease;
  reflectedLight.directSpecular *= 0.4 + 0.6 * crease;
  #if CLADDING > 1
    // Loose fibers catch the light round the edges of cloth.
    float fuzz = sheen * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.5 );
    reflectedLight.directDiffuse *= 1.0 + 1.1 * fuzz;
    reflectedLight.indirectDiffuse *= 1.0 + 1.6 * fuzz;
    #ifdef USE_ENVMAP
      float clearCoat = stuffShine[ stuff ].x;
      if ( clearCoat > 0.0 ) {
        // A smooth, clear coat over the paint has a reflection of its own.
        float share = clearCoat * ( 0.1 + 0.9 * pow( 1.0 - saturate( dot( smoothNormal, geometryViewDir ) ), 4.0 ) );
        vec3 coatSky = underSkyline( getIBLRadiance( geometryViewDir, smoothNormal, 0.06 ), irradiance * 0.5, geometryPosition, geometryViewDir, smoothNormal, 0.06 );
        reflectedLight.directDiffuse *= 1.0 - share;
        reflectedLight.indirectDiffuse *= 1.0 - share;
        reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * ( 1.0 - share ) + coatSky * share;
      }
    #endif
  #endif
#endif`;

/** The map's things, on top of that: a copy's own color where it's dyed, and wood and stone's grain where there are no pictures (see scenery.ts). */
const MAP_VERTEX_START = /* glsl */ `
attribute vec4 grain;
attribute float dye;
varying vec4 vGrain;`;
const MAP_VERTEX_COLOR = /* glsl */ `vColor = vec4( color, 1.0 );
#ifdef USE_INSTANCING_COLOR
  vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, dye );
#endif
vGrain = grain;`;
const MAP_FRAGMENT_START = /* glsl */ `
varying vec4 vGrain;
float grainHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float grainAt( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( grainHash( i ), grainHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( grainHash( i + vec3( 0, 1, 0 ) ), grainHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( grainHash( i + vec3( 0, 0, 1 ) ), grainHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( grainHash( i + vec3( 0, 1, 1 ) ), grainHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;
const MAP_FRAGMENT_COLOR = /* glsl */ `
#ifndef CLADDING
if ( vGrain.w > 0.0 ) {
  // Too fine to see from far off, where it would only shimmer.
  float fade = clamp( 1.3 - length( fwidth( vGrain.xyz ) ), 0.0, 1.0 );
  if ( fade > 0.0 ) diffuseColor.rgb *= 1.0 + vGrain.w * fade * ( grainAt( vGrain.xyz ) * 0.62 + grainAt( vGrain.xyz * 2.7 ) * 0.38 - 0.5 ) * 2.0;
}
#endif`;

/**
 * Makes a material take its color, roughness, metal and glow from the corners of each shape (the
 * `color` and `finish` attributes), and lay on the pictures of whatever `finish` says it's made of.
 * With the cladding at `none`, it's just the first part, in the same few lines of shader as ever.
 * `map` is for the maps' high-poly things. `LAID` in its defines says each corner has a `laid` attribute, the
 * spot of the picture that goes there, and `STRETCHED` that it's water, which is stretched out over the sea.
 */
export function cladMaterial(material: THREE.MeshStandardMaterial, map = false): THREE.MeshStandardMaterial {
  material.defines ??= {};
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms, skylineUniforms, map ? {} : { rimLight });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 finish;\nvarying vec3 vFinish;${map ? MAP_VERTEX_START : ''}${VERTEX_START}`)
      .replace('#include <color_vertex>', map ? MAP_VERTEX_COLOR : '#include <color_vertex>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFinish = finish.xyz;${VERTEX(map)}`);
    // Only people have bones.
    if (!map) shader.vertexShader = `varying float vRimmed;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_SKINNING
    vRimmed = 1.0;
  #else
    vRimmed = 0.0;
  #endif`)}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFinish;${map ? '' : '\nvarying float vRimmed;\nuniform vec3 rimLight;'}${map ? MAP_FRAGMENT_START : ''}${FRAGMENT_START}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${map ? MAP_FRAGMENT_COLOR : ''}${FRAGMENT_COLOR}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = stuffRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = stuffMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${FRAGMENT_NORMAL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vFinish.z;')
      .replace('#include <lights_physical_fragment>', FRAGMENT_SHINE)
      .replace('#include <lights_fragment_maps>', SKYLINE_LIGHT('defined( CLADDING ) && CLADDING > 1'))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>${FRAGMENT_LIGHT}${map ? '' : RIM}`);
  };
  material.customProgramCacheKey = () => (map ? 'map-clay' : 'clay');
  setDefines(material);
  clad.push(material);
  return material;
}
