import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * How each frame is finished off at High: the `finish` and `bloom` steps in quality.ts, from
 * Bonk Royale HD. Below them, the world is drawn straight to the screen, with tone mapping done
 * in each material. The world and the gun in your hands are drawn into a high-range,
 * edge-smoothed picture first, so things brighter than white stay brighter than white. Then the brightest parts glow, colors are mapped down to the screen, given a little
 * more color and contrast, the corners are darkened a touch, and a faint dither hides banding in
 * the sky.
 */

/** How many samples smooth each edge. */
export const EDGE_SAMPLES = 4;
/** Only parts of the picture brighter than this glow: the sun, flashes, blasts, lasers and tracers. */
export const BLOOM_THRESHOLD = 2.2;
export const BLOOM_STRENGTH = 0.55;
export const BLOOM_RADIUS = 0.45;
/** How much the corners of the screen darken, 0 for none. */
export const VIGNETTE = 0.28;
/** How much richer colors are than they'd be, 1 for no change. */
export const SATURATION = 1.12;
/** How much stronger the contrast is, 1 for no change. */
export const CONTRAST = 1.06;
/** Light parts lean warm and dark parts cool, by this much (0 for none). */
export const WARMTH = 0.025;

/** The last step: color, contrast, the vignette and a dither, all in one cheap pass. */
const Finish = {
  uniforms: {
    tDiffuse: { value: null }, amount: { value: VIGNETTE }, saturation: { value: SATURATION },
    contrast: { value: CONTRAST }, warmth: { value: WARMTH },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float amount;
    uniform float saturation;
    uniform float contrast;
    uniform float warmth;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float light = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(light), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      c.rgb += vec3(1.0, 0.2, -1.0) * warmth * (light - 0.5);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - amount * smoothstep(0.25, 0.75, length(d) * 1.2);
      // Half a shade of noise, so the sky's smooth gradient doesn't show steps.
      float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      c.rgb += (noise - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
    }`,
};

export interface Pipeline {
  /** Draws a frame. `hands` says whether the gun in your hands is drawn on top. */
  render(hands: boolean): void;
  /** Whether the brightest parts glow. */
  setBloom(on: boolean): void;
  /** Which parts glow, and how strongly, if this map has its own (see `Mood` in world.ts). */
  setGlow(glow?: { threshold: number; strength: number }): void;
  setSize(width: number, height: number): void;
  setPixelRatio(ratio: number): void;
  dispose(): void;
}

export function createPipeline(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, handScene: THREE.Scene, handCamera: THREE.Camera,
): Pipeline {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: EDGE_SAMPLES });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // The gun goes on top of the world, without being hidden by walls it pokes into.
  const handPass = new RenderPass(handScene, handCamera);
  handPass.clear = false;
  handPass.clearDepth = true;
  composer.addPass(handPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(Finish);
  composer.addPass(finish);

  return {
    render(hands) {
      handPass.enabled = hands;
      composer.render();
    },
    setBloom(on) {
      bloom.enabled = on;
    },
    setGlow(glow = { threshold: BLOOM_THRESHOLD, strength: BLOOM_STRENGTH }) {
      [bloom.threshold, bloom.strength] = [glow.threshold, glow.strength];
    },
    setSize(width, height) {
      composer.setSize(width, height);
    },
    setPixelRatio(ratio) {
      composer.setPixelRatio(ratio);
    },
    dispose() {
      bloom.dispose();
      finish.dispose();
      composer.dispose();
      target.dispose();
    },
  };
}
