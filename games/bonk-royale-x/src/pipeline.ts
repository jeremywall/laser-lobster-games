import {
  Color4, ColorCurves, Constants, DefaultRenderingPipeline, ImageProcessingConfiguration, SSAO2RenderingPipeline,
} from '@babylonjs/core';
import type { Camera, Scene } from '@babylonjs/core';

/**
 * X: how each frame is finished off, with Babylon.js's post-processing. The world is drawn into a
 * high-range, edge-smoothed picture, so things brighter than white stay brighter than white. Then,
 * in order:
 *
 * - ambient occlusion darkens corners, creases and the ground under things (SSAO);
 * - the brightest parts glow (bloom): the sun, flashes, blasts, lasers and lamps;
 * - colours are mapped down to the screen like film (ACES), richer, with a touch more contrast,
 *   warm light and cool shadows, a faint grain and dither, sharpened, with the corners darkened
 *   and the colours splitting a hair at the very edges.
 *
 * Each effect that needs the whole scene drawn again costs a lot on a laptop's built-in graphics,
 * so only ambient occlusion does. Screen-space reflections, a glow layer and sun shafts were
 * tried and cut: each drew every mesh again, for little you'd notice in a cartoon world.
 */

/** How many samples smooth each edge. */
export const EDGE_SAMPLES = 4;
/** The sharpest the picture gets, in pixels per screen pixel. Lowered on its own if frames run slow. */
export const MOST_SHARPNESS = 2;
/** Only parts of the picture brighter than this glow: the sun, flashes, blasts, lasers and tracers. */
export const BLOOM_THRESHOLD = 1.1;
export const BLOOM_WEIGHT = 0.35;
export const BLOOM_KERNEL = 64;
/** How much the corners of the screen darken, 0 for none. */
export const VIGNETTE = 1.4;
/** How much richer colours are than they'd be, from -100 to 100. */
export const SATURATION = 14;
/** How much stronger the contrast is, 1 for no change. */
export const CONTRAST = 1.08;
export const EXPOSURE = 1.05;
/** How strongly corners and creases darken, and how far round they look. */
export const AO_STRENGTH = 1.1;
export const AO_RADIUS = 1.6;
/** How many samples ambient occlusion takes for each pixel: more is smoother and slower. */
export const AO_SAMPLES = 8;

export interface Pipeline {
  /**
   * Turns off the most expensive effect still on, when frames run slow. Returns false once
   * there's nothing left to turn off.
   */
  ease(): boolean;
  dispose(): void;
}

export function createPipeline(scene: Scene, camera: Camera): Pipeline {
  // Ambient occlusion first, so the rest work on a picture that already has it.
  let ssao = SSAO2RenderingPipeline.IsSupported
    ? new SSAO2RenderingPipeline('ambient occlusion', scene, { ssaoRatio: 0.5, blurRatio: 1 }, [camera], false, Constants.TEXTURETYPE_HALF_FLOAT)
    : null;
  if (ssao) {
    ssao.totalStrength = AO_STRENGTH;
    ssao.radius = AO_RADIUS;
    ssao.base = 0.15;
    ssao.samples = AO_SAMPLES;
    ssao.maxZ = 150;
    ssao.expensiveBlur = false;
  }

  const look = new DefaultRenderingPipeline('finish', true, scene, [camera]);
  look.samples = EDGE_SAMPLES;
  look.fxaaEnabled = false;
  look.bloomEnabled = true;
  look.bloomThreshold = BLOOM_THRESHOLD;
  look.bloomWeight = BLOOM_WEIGHT;
  look.bloomKernel = BLOOM_KERNEL;
  look.bloomScale = 0.5;
  look.glowLayerEnabled = false;
  look.imageProcessingEnabled = true;
  const finish = look.imageProcessing;
  finish.toneMappingEnabled = true;
  finish.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  finish.exposure = EXPOSURE;
  finish.contrast = CONTRAST;
  finish.vignetteEnabled = true;
  finish.vignetteWeight = VIGNETTE;
  finish.vignetteStretch = 0.4;
  finish.vignetteColor = new Color4(0, 0, 0, 0);
  finish.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
  finish.ditheringEnabled = true;
  // Richer colours, light parts leaning warm and dark parts cool.
  const curves = new ColorCurves();
  curves.globalSaturation = SATURATION;
  curves.highlightsHue = 40;
  curves.highlightsDensity = 12;
  curves.shadowsHue = 215;
  curves.shadowsDensity = 10;
  finish.colorCurvesEnabled = true;
  finish.colorCurves = curves;
  look.sharpenEnabled = true;
  look.sharpen.edgeAmount = 0.18;
  look.sharpen.colorAmount = 1;
  look.grainEnabled = true;
  look.grain.intensity = 3;
  look.grain.animated = true;
  look.chromaticAberrationEnabled = true;
  look.chromaticAberration.aberrationAmount = 4;
  look.chromaticAberration.radialIntensity = 0.8;

  const steps = [
    () => {
      if (!ssao) return false;
      ssao.dispose();
      ssao = null;
      return true;
    },
    () => look.samples > 1 && ((look.samples = 1), (look.fxaaEnabled = true), true),
    () => look.chromaticAberrationEnabled && ((look.chromaticAberrationEnabled = false), (look.grainEnabled = false), (look.sharpenEnabled = false), true),
  ];

  return {
    ease() {
      for (const step of steps) if (step()) return true;
      return false;
    },
    dispose() {
      look.dispose();
      ssao?.dispose();
    },
  };
}
