import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * How each frame is finished off at High: the `smooth` and `bloom` steps in quality.ts. Below them
 * everything's drawn straight to the screen. With them it's drawn into an edge-smoothed picture
 * that can hold colors brighter than full. Only the lights are (see `dress` in scene.ts), so only
 * they glow, and not pale cars or names.
 */

const EDGE_SAMPLES = 4;
/** Anything brighter than this glows. Full brightness is 1. */
const GLOW_FROM = 1.06;
const GLOW_STRENGTH = 0.5;
const GLOW_RADIUS = 0.55;

export interface Pipeline {
  render(): void;
  setGlow(on: boolean): void;
  setSize(width: number, height: number): void;
  setPixelRatio(ratio: number): void;
  dispose(): void;
}

export function createPipeline(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Pipeline {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: EDGE_SAMPLES });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const glow = new UnrealBloomPass(new THREE.Vector2(1, 1), GLOW_STRENGTH, GLOW_RADIUS, GLOW_FROM);
  // By its brightest channel rather than how light it looks, or deep pinks and blues would never glow.
  glow.materialHighPassFilter.fragmentShader = /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float luminosityThreshold;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float most = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(luminosityThreshold, luminosityThreshold + 0.15, most), 1.0);
    }`;
  composer.addPass(glow);
  const output = new OutputPass();
  composer.addPass(output);
  return {
    render: () => composer.render(),
    setGlow(on) { glow.enabled = on; },
    setSize: (width, height) => composer.setSize(width, height),
    setPixelRatio: (ratio) => composer.setPixelRatio(ratio),
    dispose() {
      glow.dispose();
      output.dispose();
      composer.dispose();
      target.dispose();
    },
  };
}
