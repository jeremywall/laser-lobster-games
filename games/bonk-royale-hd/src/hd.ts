import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * HD: how each frame is finished off. The world and the gun in your hands are drawn into a
 * high-range, edge-smoothed picture first, so things brighter than white stay brighter than
 * white. Then the brightest parts glow, colours are mapped down to the screen, and the corners
 * are darkened a touch.
 */

/** How many samples smooth each edge. */
export const EDGE_SAMPLES = 4;
/** The sharpest the picture gets, in pixels per screen pixel. Lowered on its own if frames run slow. */
export const MOST_SHARPNESS = 2;
/** Only parts of the picture brighter than this glow: the sun, flashes, blasts, lasers and tracers. */
export const BLOOM_THRESHOLD = 2.2;
export const BLOOM_STRENGTH = 0.55;
export const BLOOM_RADIUS = 0.45;
/** How much the corners of the screen darken, 0 for none. */
export const VIGNETTE = 0.28;

const Vignette = {
  uniforms: { tDiffuse: { value: null }, amount: { value: VIGNETTE } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float amount;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - amount * smoothstep(0.25, 0.75, length(d) * 1.2);
      gl_FragColor = c;
    }`,
};

export interface Pipeline {
  /** Draws a frame. `hands` says whether the gun in your hands is drawn on top. */
  render(hands: boolean): void;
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
  const vignette = new ShaderPass(Vignette);
  composer.addPass(vignette);

  return {
    render(hands) {
      handPass.enabled = hands;
      composer.render();
    },
    setSize(width, height) {
      composer.setSize(width, height);
    },
    setPixelRatio(ratio) {
      composer.setPixelRatio(ratio);
    },
    dispose() {
      bloom.dispose();
      vignette.dispose();
      composer.dispose();
      target.dispose();
    },
  };
}
