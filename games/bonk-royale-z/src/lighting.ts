import * as THREE from 'three';
import { claddingNow } from './cladding.ts';

/**
 * How everything that isn't a light itself is lit. With the `materials` step of the quality ladder
 * on (Medium and High) it's three.js's realistic lighting, as on any `MeshStandardMaterial`. Without it
 * (Low) the very same materials are lit the way a `MeshLambertMaterial` is, which costs a phone's graphics
 * chip a fraction as much for each pixel: how much sun and sky falls on it, and little else.
 *
 * A material changes over by itself the next time it's drawn. So whatever's hidden, kept for later or not
 * made yet when the quality changes is always right, and nothing off screen holds the change up.
 */

// Change these to tune Low's lighting.
/**
 * Everything reflects a little light without coloring it: this share of the sky's, and of the sun's.
 * It's what keeps Low as bright as it would be with the realistic lighting.
 */
const PALE = { sky: 0.045, sun: 0.02 };
/** Smoother than the first of these (from 0, a mirror, to 1), or more of a metal than the second, and the sky and the sun still show in it, roughly. */
const SHINY = { rough: 0.5, metal: 0.2 };

const f = (n: number) => n.toFixed(4);

/** In place of `MeshLambertMaterial`'s own two sums: the same, with the pale bit, and the sky and the sun in shiny things. */
const SUMS = /* glsl */ `
varying vec3 vViewPosition;
struct CheapMaterial {
  vec3 inSun;
  vec3 inShade;
  #ifdef SHINY
    vec3 mirrored;
    float rough;
  #endif
};
void RE_Direct_Cheap( const in IncidentLight light, const in vec3 at, const in vec3 normal, const in vec3 toEye, const in vec3 coatNormal, const in CheapMaterial material, inout ReflectedLight reflectedLight ) {
  float facing = saturate( dot( normal, light.direction ) );
  reflectedLight.directDiffuse += facing * light.color * RECIPROCAL_PI * material.inSun;
  #ifdef SHINY
    // How bright the sun's glint is here, which spreads out the rougher it is.
    float a = pow2( material.rough ), eye = saturate( dot( normal, toEye ) );
    vec3 halfway = normalize( light.direction + toEye );
    float glint = pow2( saturate( dot( normal, halfway ) ) ) * ( pow2( a ) - 1.0 ) + 1.0;
    vec3 share = material.mirrored + ( 1.0 - material.mirrored ) * pow( 1.0 - saturate( dot( toEye, halfway ) ), 5.0 );
    reflectedLight.directDiffuse += facing * light.color * share * ( RECIPROCAL_PI * pow2( a / glint ) * 0.5 / max( mix( 2.0 * facing * eye, facing + eye, a ), 1e-3 ) );
  #endif
}
void RE_IndirectDiffuse_Cheap( const in vec3 irradiance, const in vec3 at, const in vec3 normal, const in vec3 toEye, const in vec3 coatNormal, const in CheapMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.inShade;
  #ifdef SHINY
    // More of the sky the more it's seen edge on.
    vec3 share = material.mirrored + max( 1.0 - material.rough - material.mirrored, 0.0 ) * pow( 1.0 - saturate( dot( normal, toEye ) ), 5.0 );
    reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ( 1.0 - share ) + share * getIndirectLightRadiance( reflect( - toEye, normal ), normal, material.rough );
  #endif
}
#define RE_Direct RE_Direct_Cheap
#define RE_IndirectDiffuse RE_IndirectDiffuse_Cheap
`;
const MATERIAL = /* glsl */ `
CheapMaterial material;
#ifdef SHINY
  vec3 ownColor = diffuseColor.rgb * ( 1.0 - metalness );
  material.inSun = material.inShade = ownColor * 0.96;
  material.mirrored = mix( vec3( 0.04 ), diffuseColor.rgb, metalness );
  material.rough = max( roughness, 0.045 );
#else
  material.inSun = mix( diffuseColor.rgb, vec3( 1.0 ), ${f(PALE.sun)} );
  material.inShade = mix( diffuseColor.rgb, vec3( 1.0 ), ${f(PALE.sky)} );
#endif
`;
/** The steps have the same names as in the realistic shader, so changes made to that (`face`, `sway`) go on this too. */
const CHEAP = `uniform float roughness;\nuniform float metalness;\n${THREE.ShaderLib.lambert.fragmentShader
  .replace('#include <lights_lambert_pars_fragment>', SUMS)
  .replace('#include <lights_lambert_fragment>', MATERIAL)
  // The picture of the sky (`environment` in world.ts) comes out black, so leaving it out changes nothing. If that's ever put right, this has to add it.
  .replace('#include <lights_fragment_maps>', '').replace('#include <envmap_pars_fragment>', '').replace('#include <envmap_fragment>', '')}`;

/** Whether everything's lit cheaply now. */
const cheapNow = () => claddingNow().cladding === 'none';
/** Whether a material would be lit cheaply if it was drawn now. Ones that take no light at all always are. */
export const isCheap = (material: THREE.Material): boolean => !(material instanceof THREE.MeshStandardMaterial) || (cheapNow() && material.onBeforeRender === changeOver);

/** Changes a material over to the lighting there is now, if it hasn't yet. three.js calls it right before drawing with it, and keeps both shaders, so changing back is quick. */
function changeOver(this: THREE.Material): void {
  const { defines } = this as THREE.MeshStandardMaterial;
  const cheap = cheapNow();
  if (cheap === ('LAMBERT' in defines!)) return;
  const { roughness, metalness } = this as THREE.MeshStandardMaterial;
  // Each shader's own steps go by these.
  if (cheap) {
    delete defines!.STANDARD;
    defines!.LAMBERT = '';
    if (roughness < SHINY.rough || metalness > SHINY.metal) defines!.SHINY = '';
  } else {
    delete defines!.LAMBERT;
    delete defines!.SHINY;
    defines!.STANDARD = '';
  }
  this.needsUpdate = true;
}
function shaderFor(this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms): void {
  if ('LAMBERT' in this.defines!) shader.fragmentShader = CHEAP;
}

/**
 * A material that's realistic at Medium and High and cheap at Low. Use it for everything that takes light, in place of
 * `MeshStandardMaterial`. Anything that changes its shader has to call the `onBeforeCompile` it had first.
 */
export function litMaterial(look: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(look);
  material.onBeforeCompile = shaderFor;
  material.onBeforeRender = changeOver;
  return material;
}
