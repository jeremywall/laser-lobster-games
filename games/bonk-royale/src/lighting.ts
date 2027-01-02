import * as THREE from 'three';

/**
 * Cheaper lighting for Low (see quality.ts), for Chromebooks and phones (issue #591).
 *
 * Nearly everything is a `MeshStandardMaterial`, which works out a realistic shine for every pixel.
 * At Low, each one is drawn with `MeshLambertMaterial`'s shader instead, which only works out how
 * much light falls on it. The material itself stays the same one, so whatever changes its color,
 * its glow or how see-through it is still works, and switching quality is only a switch of shader.
 *
 * Lambert's shader alone would come out darker, and metal too bright, so a little is added to match:
 * the small even sheen everything has in the sun and under the sky, and a glint of the sun on smooth things.
 */

/** Smoother than this, or more metal, and the sun glints on it at Low too: water, glass, car paint, guns. */
export const GLINT_ROUGHNESS = 0.5;
export const GLINT_METAL = 0.25;

type Hook = THREE.Material['onBeforeCompile'];
type Shader = Parameters<Hook>[0];
/** What a material had of its own before it was made simple, to put back. */
const before = new WeakMap<THREE.Material, { hook: Hook; key: () => string }>();

const isCostly = (material: THREE.Material): material is THREE.MeshStandardMaterial => (material as THREE.MeshStandardMaterial).isMeshStandardMaterial;
const glints = (material: THREE.MeshStandardMaterial) => material.roughness < GLINT_ROUGHNESS || material.metalness > GLINT_METAL;

/** Whether this material would be drawn with the realistic lighting. */
export const isRealistic = (material: THREE.Material): boolean => isCostly(material) && !before.has(material);

/**
 * How the light adds up. `0.04` is how much of the light anything that isn't metal reflects, which
 * `MeshStandardMaterial` uses too. What's reflected doesn't color the thing, so the rest is a bit dimmer.
 */
const LIGHTS = /* glsl */ `
varying vec3 vViewPosition;
uniform float roughness;
uniform float metalness;

struct LambertMaterial {
  vec3 sunny;
  vec3 shaded;
  vec3 mirror;
  float tight;
};

void RE_Direct_Simple( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 light = saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color;
  reflectedLight.directDiffuse += light * BRDF_Lambert( material.sunny );
  #ifdef GLINT
    vec3 middle = normalize( directLight.direction + geometryViewDir );
    float off = saturate( dot( geometryNormal, middle ) );
    float near = saturate( dot( directLight.direction, middle ) );
    float spread = off * off * ( material.tight - 1.0 ) + 1.0;
    reflectedLight.directDiffuse += light * material.mirror * ( RECIPROCAL_PI * material.tight / ( spread * spread * max( 0.1, near * near ) * ( 4.0 * roughness + 2.0 ) ) );
  #endif
}

void RE_IndirectDiffuse_Simple( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  #ifdef GLINT
    // Smooth things mirror more of the sky the more sideways they're seen, which is what makes the far sea pale.
    float edge = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 5.0 );
    vec3 sky = mix( material.mirror, max( vec3( 1.0 - roughness ), material.mirror ), edge );
    reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * mix( material.shaded, vec3( 1.0 ), sky );
  #else
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.shaded );
  #endif
}

#define RE_Direct RE_Direct_Simple
#define RE_IndirectDiffuse RE_IndirectDiffuse_Simple
`;

const SURFACE = /* glsl */ `
LambertMaterial material;
vec3 matte = diffuseColor.rgb * ( 1.0 - metalness ) * 0.96;
material.mirror = mix( vec3( 0.04 ), diffuseColor.rgb, metalness );
#ifdef GLINT
  float slope = max( roughness, 0.045 );
  material.tight = slope * slope * slope * slope;
  material.sunny = matte;
  material.shaded = matte;
#else
  material.tight = 1.0;
  material.sunny = matte + material.mirror * 0.4;
  material.shaded = matte + material.mirror;
#endif
`;

/**
 * How much blurrier a picture is looked at for its bumps. The graphics card only says how things change
 * over 2 pixels, and sharper than this, fine patterns such as shingles turn into swirls.
 */
const BUMP_BLUR = 2;
/** The bumps' slope from one look at their picture, not three: how it changes between this pixel and the ones beside it. */
const BUMPS = THREE.ShaderChunk.bumpmap_pars_fragment.replace(/vec2 dHdxy_fwd\(\) \{[^}]*\}/, /* glsl */ `vec2 dHdxy_fwd() {
		float height = bumpScale * texture2D( bumpMap, vBumpMapUv, ${BUMP_BLUR.toFixed(1)} ).x;
		return vec2( dFdx( height ), dFdy( height ) );
	}`);

/** Swaps a `MeshStandardMaterial`'s shader for a simple one, just before it's built. */
export function simplify(shader: Pick<Shader, 'vertexShader' | 'fragmentShader'>, material: THREE.MeshStandardMaterial): void {
  const { lambert } = THREE.ShaderLib;
  shader.vertexShader = lambert.vertexShader;
  // Three.js marks the material's shaders as STANDARD, which the chunks go by.
  shader.fragmentShader = '#undef STANDARD\n' + (glints(material) ? '#define GLINT\n' : '') + lambert.fragmentShader
    .replace('#include <lights_lambert_pars_fragment>', LIGHTS)
    .replace('#include <lights_lambert_fragment>', SURFACE)
    .replace('#include <bumpmap_pars_fragment>', BUMPS);
}

/** Gives a material the simple lighting or the realistic one. Does nothing if it has it already, or never takes light. */
export function light(material: THREE.Material, simple: boolean): void {
  if (!isCostly(material)) return;
  const own = before.get(material);
  if (!!own === simple) return;
  if (own) {
    before.delete(material);
    material.onBeforeCompile = own.hook;
    material.customProgramCacheKey = own.key;
  } else {
    const hook = material.onBeforeCompile;
    const key = material.customProgramCacheKey;
    before.set(material, { hook, key });
    const look = `simple${glints(material) ? '-glint' : ''}`;
    material.onBeforeCompile = (shader, renderer) => {
      simplify(shader, material);
      // Then its own changes, such as the sea's second ripples: they go by chunks both shaders have.
      hook.call(material, shader, renderer);
    };
    material.customProgramCacheKey = () => `${look}/${key.call(material)}`;
  }
  // The graphics card keeps the shaders it's built, so switching back is quick.
  material.needsUpdate = true;
}

/** Gives something about to be drawn the simple lighting or the realistic one. */
export function lightUp(node: THREE.Object3D, simple: boolean): void {
  const { material } = node as Partial<THREE.Mesh>;
  if (Array.isArray(material)) for (const m of material) light(m, simple);
  else if (material) light(material, simple);
}
