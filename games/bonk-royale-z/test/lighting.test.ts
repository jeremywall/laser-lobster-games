import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import * as THREE from 'three';
import { buildArena, MAP_KINDS } from '../src/arena.ts';
import { setCladding } from '../src/cladding.ts';
import { claddingAt } from '../src/detail.ts';
import { isCheap, litMaterial } from '../src/lighting.ts';
import { createAlien, createPerson, createPigeon, createSasquatch, createUfo } from '../src/models.ts';
import { LADDER, LEVELS } from '../src/quality.ts';
import { clayMaterial } from '../src/sculpt.ts';
import { paint } from '../src/shapes.ts';
import { createWorld, disposeAll } from '../src/world.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
after(() => setCladding('none'));

/** The shader three.js would draw a material with now: it gets it ready the same way. */
function shaderOf(material: THREE.Material): string {
  (material.onBeforeRender as () => void).call(material);
  const from = THREE.ShaderLib.physical;
  const shader = { uniforms: {}, vertexShader: from.vertexShader, fragmentShader: from.fragmentShader };
  material.onBeforeCompile(shader as never, null as never);
  return Object.keys(material.defines ?? {}).map((d) => `#define ${d}\n`).join('') + shader.fragmentShader;
}
const COSTLY = /lights_physical|#define STANDARD/;
const lightFalls = (m: THREE.Material): m is THREE.MeshStandardMaterial => m instanceof THREE.MeshStandardMaterial;
/** Every material in something that takes light, and where it is. */
function litIn(root: THREE.Object3D): Map<THREE.MeshStandardMaterial, string> {
  const found = new Map<THREE.MeshStandardMaterial, string>();
  root.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) if (lightFalls(m)) found.set(m, `${o.type} ${o.name} #${m.color.getHexString()}`);
  });
  return found;
}

test('at Low nothing on any map uses the costly lighting, and it goes on and off with the quality', () => {
  for (const kind of MAP_KINDS) {
    for (const first of ['low', 'high'] as const) {
      setCladding(claddingAt(LEVELS[first]));
      const world = createWorld(buildArena(kind, 5), LEVELS[first]);
      for (const level of ['low', 'medium', 'high', 'low', 'high', 'medium', 'low'] as const) {
        world.setRung(LEVELS[level]);
        setCladding(claddingAt(LEVELS[level]));
        const all = litIn(world.group);
        assert.ok(all.size >= 6, `${kind} has ${all.size} materials`);
        for (const [material, where] of all) {
          const shader = shaderOf(material);
          assert.equal(isCheap(material), level === 'low', `${kind}, ${level}: ${where}`);
          assert.equal(COSTLY.test(shader), level !== 'low', `${kind}, ${level}: ${where}`);
          assert.equal(/CheapMaterial/.test(shader), level === 'low', `${kind}, ${level}: ${where}`);
        }
      }
      disposeAll(world.group);
    }
  }
});

test('people, creatures and the rest follow along, even what was hidden or kept for later when the quality changed', () => {
  setCladding('none');
  const things = [createPerson('#ff5d5d', 0).group, createAlien(), createUfo(), createSasquatch(), createPigeon()].map((t) => ('group' in t ? t.group : t) as THREE.Object3D);
  const kept = [paint(0x123456), clayMaterial()];
  for (const cladding of ['none', 'full', 'light', 'none'] as const) {
    setCladding(cladding);
    const made = litMaterial();
    const all = [...things.flatMap((t) => [...litIn(t).keys()]), ...kept, made];
    assert.ok(all.length > 10);
    for (const material of all) assert.equal(COSTLY.test(shaderOf(material)), cladding !== 'none');
  }
});

test('a material is only built again when it has to be, and each look always has the same shader, so changing back builds nothing', () => {
  const material = litMaterial({ roughness: 0.9 });
  const keyOf = () => `${material.customProgramCacheKey()} ${JSON.stringify(material.defines)}`;
  const seen = new Map<string, string>();
  for (const cladding of ['none', 'light', 'none', 'full', 'none'] as const) {
    setCladding(cladding);
    shaderOf(material);
    const { version } = material;
    shaderOf(material);
    assert.equal(material.version, version, 'drawn again, with nothing changed');
    const look = cladding === 'none' ? 'cheap' : 'realistic';
    assert.equal(seen.get(look) ?? keyOf(), keyOf());
    seen.set(look, keyOf());
  }
  assert.equal(new Set(seen.values()).size, 2);
});

test('only smooth and metal things pay for a bit of shine at Low, and every rung without the materials is lit cheaply', () => {
  setCladding('none');
  const shiny = (look: THREE.MeshStandardMaterialParameters) => /#define SHINY/.test(shaderOf(litMaterial(look)));
  assert.equal(shiny({ roughness: 0.9 }), false);
  assert.equal(shiny({ roughness: 0.06 }), true);
  assert.equal(shiny({ roughness: 0.6, metalness: 0.6 }), true);
  assert.equal(shiny({}), false);
  for (let rung = 0; rung <= LADDER.length; rung++) {
    setCladding(claddingAt(rung));
    assert.equal(isCheap(paint(0xffffff)), rung <= LADDER.indexOf('materials'));
  }
});

test('the cheap lighting still has all three.js needs for the night, fog and tints, and steps with the same names for other changes to go on', () => {
  setCladding('none');
  const shader = shaderOf(litMaterial());
  for (const step of ['map_fragment', 'color_fragment', 'alphatest_fragment', 'clipping_planes_fragment', 'normal_fragment_begin', 'normal_fragment_maps', 'emissivemap_fragment', 'lights_fragment_begin', 'shadowmap_pars_fragment', 'tonemapping_fragment', 'fog_fragment']) {
    assert.ok(shader.includes(`#include <${step}>`), step);
  }
  // Left as three.js has them, they'd be there twice or need what isn't.
  assert.ok(!shader.includes('lambert_pars_fragment') && !shader.includes('<envmap_fragment>'));
});

test('nothing makes a realistic material that would stay costly at Low', () => {
  const src = new URL('../src/', import.meta.url);
  for (const file of readdirSync(src)) {
    if (!file.endsWith('.ts') || file === 'lighting.ts') continue;
    assert.doesNotMatch(readFileSync(new URL(file, src), 'utf8'), /new THREE\.Mesh(Standard|Physical)Material/, `${file}: use litMaterial`);
  }
});
