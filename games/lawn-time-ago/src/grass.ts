import * as THREE from 'three';
import { CELLS, COLS, GRID_X, GRID_Z, ROWS } from './lawn.ts';
import { dice } from './shapes.ts';
import { CELL } from './tuning.ts';

/**
 * How the lawn looks. Two small pictures the size of the lawn's grid say which squares are grass
 * and which have been cut (and in whose color). The ground reads them to paint stripes, and the
 * blades of long grass around you read them to know whether to stand up. So a fully cut lawn
 * costs nothing more to draw than a fresh one, however many people cut it. Only the squares that
 * change are sent to the graphics card.
 */

/** How much of the cutter's own color shows in a stripe. */
const TINT = 0.12;
/** How tall the long grass is. */
const TALL = 1.15;
/** How many changed squares can be sent to the graphics card one by one, in one frame. */
const MOST_RANGES = 400;

export interface GrassColors { tall: number; short: number }

export function createGrass(blades: number, range: number) {
  /** Red, green and blue are the cutter's color, and alpha is 255 where it's been cut. */
  const cuts = new Uint8Array(CELLS * 4);
  const cutMap = new THREE.DataTexture(cuts, COLS, ROWS, THREE.RGBAFormat);
  cutMap.magFilter = cutMap.minFilter = THREE.LinearFilter;
  /** Whether all of it has to be sent to the graphics card, not just the squares that have changed since the last frame. */
  let whole = true;
  cutMap.onUpdate = () => { whole = false; };
  function changed(cell: number) {
    // With a lot of them, such as when somebody joins partway through, one big picture is quicker than lots of little ones.
    if (cutMap.updateRanges.length >= MOST_RANGES) {
      whole = true;
      cutMap.clearUpdateRanges();
    }
    if (!whole) cutMap.addUpdateRange(cell * 4, 4);
    cutMap.needsUpdate = true;
  }
  const lawn = new Uint8Array(CELLS);
  const lawnMap = new THREE.DataTexture(lawn, COLS, ROWS, THREE.RedFormat);
  lawnMap.unpackAlignment = 1;
  lawnMap.magFilter = lawnMap.minFilter = THREE.LinearFilter;

  const random = dice(21);
  const speckle = new Uint8Array(128 * 128);
  for (let i = 0; i < speckle.length; i++) speckle[i] = random() * 255;
  const noiseMap = new THREE.DataTexture(speckle, 128, 128, THREE.RedFormat);
  noiseMap.wrapS = noiseMap.wrapT = THREE.RepeatWrapping;
  noiseMap.magFilter = THREE.LinearFilter;
  noiseMap.minFilter = THREE.LinearMipmapLinearFilter;
  noiseMap.generateMipmaps = true;
  noiseMap.needsUpdate = true;

  const shared = {
    cutMap: { value: cutMap }, lawnMap: { value: lawnMap }, noiseMap: { value: noiseMap },
    corner: { value: new THREE.Vector2(GRID_X, GRID_Z) }, span: { value: new THREE.Vector2(COLS * CELL, ROWS * CELL) },
    tallTint: { value: new THREE.Color() }, shortTint: { value: new THREE.Color() },
  };

  /** The ground everyone drives on: long grass seen from above, and stripes where it's been cut. */
  const ground = new THREE.MeshLambertMaterial();
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vOnMap;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOnMap = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vOnMap;
        uniform sampler2D cutMap;
        uniform sampler2D noiseMap;
        uniform vec2 corner;
        uniform vec2 span;
        uniform vec3 tallTint;
        uniform vec3 shortTint;`)
      .replace('#include <color_fragment>', `
        float fine = texture2D(noiseMap, vOnMap * 0.031).r;
        float broad = texture2D(noiseMap, vOnMap * 0.0019 + 0.3).r;
        vec4 cutBy = texture2D(cutMap, (vOnMap - corner) / span);
        float isCut = smoothstep(0.36, 0.6, cutBy.a + (fine - 0.5) * 0.3);
        vec3 stripe = mix(shortTint, cutBy.rgb / max(cutBy.a, 0.01), ${TINT}) * (0.9 + fine * 0.2);
        vec3 uncut = tallTint * (0.62 + fine * 0.42 + broad * 0.34);
        // The long grass is darker right by a cut, as if it stood up above it.
        uncut *= 1.0 - 0.3 * smoothstep(0.05, 0.4, cutBy.a);
        diffuseColor.rgb = mix(uncut, stripe, isCut);`);
  };

  /** Blades of long grass, always around the camera. Each keeps its place on the map until it's out of range. */
  const shape = new THREE.InstancedBufferGeometry();
  const points: number[] = [];
  for (let blade = 0; blade < 4; blade++) {
    const angle = (blade / 4) * Math.PI + 0.3;
    const lean = blade % 2 ? 0.32 : -0.32;
    const [x, z] = [Math.cos(angle * 2) * 0.32, Math.sin(angle * 2) * 0.32];
    const [wx, wz] = [Math.cos(angle) * 0.17, Math.sin(angle) * 0.17];
    points.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x + lean * wz * 6, 0.75 + blade * 0.09, z - lean * wx * 6);
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const spots = new Float32Array(blades * 3);
  for (let i = 0; i < spots.length; i++) spots[i] = random();
  shape.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 3));
  shape.instanceCount = blades;
  const around = { middle: { value: new THREE.Vector2() }, range: { value: range }, time: { value: 0 } };
  const long = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  long.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, around);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 spot;
        varying float vUp;
        varying float vShade;
        uniform sampler2D cutMap;
        uniform sampler2D lawnMap;
        uniform vec2 corner;
        uniform vec2 span;
        uniform vec2 middle;
        uniform float range;
        uniform float time;`)
      .replace('#include <begin_vertex>', `
        vec2 away = mod(spot.xy * range - middle + range * 0.5, range) - range * 0.5;
        vec2 at = away + middle;
        vec2 onMap = (at - corner) / span;
        float up = step(0.6, texture2D(lawnMap, onMap).r) * (1.0 - smoothstep(0.25, 0.55, texture2D(cutMap, onMap).a));
        up *= 1.0 - smoothstep(0.4, 0.5, length(away) / range);
        float turn = spot.z * 6.283;
        vec2 blade = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xz * step(0.01, up);
        float high = position.y * up * ${TALL} * (0.7 + spot.z * 0.5);
        blade += vec2(sin(time * 2.1 + at.x * 0.35 + at.y * 0.2)) * high * 0.13;
        vec3 transformed = vec3(at.x + blade.x, high, at.y + blade.y);
        vUp = position.y;
        vShade = 0.85 + spot.z * 0.4;`)
      // Blades are lit like the ground they stand on, whichever way they face.
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vUp;\nvarying float vShade;\nuniform vec3 tallTint;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = tallTint * vShade * (0.62 + vUp * 0.95);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  const field = new THREE.Mesh(shape, long);
  field.frustumCulled = false;

  return {
    ground,
    field,
    /** A new age: what's grass, and all of it long again. */
    grow(mask: Uint8Array, colors: GrassColors) {
      for (let i = 0; i < CELLS; i++) lawn[i] = mask[i] ? 255 : 0;
      cuts.fill(0);
      whole = true;
      cutMap.clearUpdateRanges();
      cutMap.needsUpdate = lawnMap.needsUpdate = true;
      shared.tallTint.value.set(colors.tall);
      shared.shortTint.value.set(colors.short);
    },
    cut(cell: number, color: THREE.Color) {
      cuts[cell * 4] = color.r * 255;
      cuts[cell * 4 + 1] = color.g * 255;
      cuts[cell * 4 + 2] = color.b * 255;
      cuts[cell * 4 + 3] = 255;
      changed(cell);
    },
    /** It turned out nobody cut this after all. */
    uncut(cell: number) {
      cuts.fill(0, cell * 4, cell * 4 + 4);
      changed(cell);
    },
    /** Puts the blades around a point on the map. */
    around(x: number, z: number, time: number) {
      around.middle.value.set(x, z);
      around.time.value = time;
    },
    fewer() {
      shape.instanceCount = Math.round(shape.instanceCount / 2);
    },
    dispose() {
      for (const map of [cutMap, lawnMap, noiseMap]) map.dispose();
      ground.dispose();
      long.dispose();
      shape.dispose();
    },
  };
}

export type Grass = ReturnType<typeof createGrass>;
