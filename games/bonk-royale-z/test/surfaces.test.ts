import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, HALF, MAP_KINDS } from '../src/arena.ts';
import type { Arena } from '../src/arena.ts';
import { readStuff, setCladding } from '../src/cladding.ts';
import { face, facingsNow, surfaceMaterial } from '../src/facing.ts';
import { GOOD_NAMES, goodMesh, lootBody, lootLid, mushroomGills, mushroomStem, padFrame, padMat } from '../src/goods.ts';
import { libraryBytes } from '../src/materials.ts';
import { LEVELS } from '../src/quality.ts';
import { mapMaterial, PROP_NAMES, propShape } from '../src/scenery.ts';
import { clayMaterial } from '../src/sculpt.ts';
import { SKYLINE_SIZE, skylineOf } from '../src/skyline.ts';
import { driftPicture, SURFACE_NAMES, surfaceBytes, surfacePictures, SURFACES, surfaceSize } from '../src/surfaces.ts';
import type { SurfaceName, SurfacePictures } from '../src/surfaces.ts';
import { createWorld, disposeAll } from '../src/world.ts';

// The older surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const WINDOWS: readonly SurfaceName[] = ['office', 'shop', 'siding'];
const made = new Map<SurfaceName, SurfacePictures>();
const pictures = (name: SurfaceName) => {
  if (!made.has(name)) made.set(name, surfacePictures(name, surfaceSize(name, 'light')));
  return made.get(name)!;
};
const average = (list: ArrayLike<number>) => Array.from(list).reduce((a, b) => a + b, 0) / list.length;
/** Every number of one kind in a picture: 0 to 3. */
const only = (from: Uint8Array, k: number) => from.filter((_, i) => i % 4 === k);

test('every surface has its full set: color, creases, relief and roughness, and glass where there are windows', () => {
  assert.deepEqual([...SURFACE_NAMES].sort(), ['asphalt', 'bark', 'boards', 'crate', 'dirt', 'grass', 'gravel', 'leaves', 'office', 'paving', 'sand', 'shingles', 'shop', 'siding']);
  for (const name of SURFACE_NAMES) {
    const { size, tint, relief } = pictures(name);
    assert.equal(size, SURFACES[name].pixels / 2);
    assert.equal(tint.length, size * size * 4);
    assert.equal(relief.length, tint.length);
    const spread = (from: Uint8Array, k: number) => {
      const all = only(from, k).sort();
      return all[Math.floor(all.length * 0.98)]! - all[Math.floor(all.length * 0.02)]!;
    };
    assert.ok(spread(tint, 1) > 10, `${name}'s color varies by ${spread(tint, 1)}`);
    assert.ok(spread(tint, 3) > 5, `${name}'s creases vary by ${spread(tint, 3)}`);
    assert.ok(spread(relief, 0) > 20 || spread(relief, 1) > 20, `${name} is flat`);
    assert.ok(spread(relief, 2) > 5, `${name}'s roughness varies by ${spread(relief, 2)}`);
    const glass = average(only(relief, 3)) / 255;
    if (WINDOWS.includes(name)) assert.ok(glass > 0.1 && glass < 0.7, `${name} is ${glass} glass`);
    else assert.equal(glass, 0, `${name} has glass in it`);
    // Only glass is shiny enough to flash as you walk past.
    for (let i = 0; i < size * size; i++) if (relief[i * 4 + 3] === 0) assert.ok(relief[i * 4 + 2]! > 0.25 * 255, `${name} is too shiny`);
  }
});

test('every surface repeats without a seam: its edges meet as smoothly as its middle', () => {
  const check = (name: string, size: number, at: (x: number, y: number) => number) => {
    const all = Array.from({ length: size }, (_, i) => i);
    const columns = all.map((x) => all.reduce((sum, y) => sum + Math.abs(at(x, y) - at((x + 1) % size, y)), 0) / size);
    const rows = all.map((y) => all.reduce((sum, x) => sum + Math.abs(at(x, y) - at(x, (y + 1) % size)), 0) / size);
    for (const [way, steps] of [['across', columns], ['up', rows]] as const) {
      const biggest = steps.slice(0, -1).reduce((a, b) => Math.max(a, b), 0);
      assert.ok(steps.at(-1)! <= biggest * 1.3 + 0.01, `${name} has a seam ${way} it (${steps.at(-1)} against ${biggest})`);
    }
  };
  for (const name of SURFACE_NAMES) {
    const { size, tint, relief } = pictures(name);
    for (let k = 0; k < 4; k++) {
      check(`${name}: tint ${k}`, size, (x, y) => tint[(y * size + x) * 4 + k]! / 255);
      check(`${name}: relief ${k}`, size, (x, y) => relief[(y * size + x) * 4 + k]! / 255);
    }
  }
  const drift = driftPicture(64);
  for (let k = 0; k < 3; k++) check(`drift ${k}`, 64, (x, y) => drift[(y * 64 + x) * 4 + k]! / 255);
});

test("a surface's pictures agree: it leans the way its height does, and only low spots are in the shade", () => {
  for (const name of SURFACE_NAMES) {
    const { size, tint, relief, height } = pictures(name);
    const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]!;
    for (let y = 0; y < size; y += 7) {
      for (let x = 0; x < size; x += 7) {
        const i = (y * size + x) * 4;
        for (const [k, slope] of [[0, at(x - 1, y) - at(x + 1, y)], [1, at(x, y - 1) - at(x, y + 1)]] as const) {
          const lean = relief[i + k]! - 128;
          assert.ok(Math.abs(lean) <= 1 || lean * slope > 0, `${name} at ${x}, ${y}: leans ${lean} on a slope of ${slope}`);
        }
        if (tint[i + 3]! > 250) continue;
        const reach = Math.max(1, Math.round(size / 64));
        let sum = 0;
        for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) sum += at(x + dx, y + dy);
        assert.ok(at(x, y) < sum / (reach * 2 + 1) ** 2 + 1e-4, `${name} at ${x}, ${y} is shaded, but it isn't low`);
      }
    }
  }
});

test('no map is lighter or darker for it: each surface is as bright as the old one, once its creases have had their share', () => {
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (const name of SURFACE_NAMES) {
    const { mean } = SURFACES[name];
    if (mean === undefined) continue;
    const { tint } = pictures(name);
    let light = 0;
    for (let i = 0; i < tint.length; i += 4) light += ((linear(tint[i]! / 255) + linear(tint[i + 1]! / 255) + linear(tint[i + 2]! / 255)) / 3) * (0.5 + (0.5 * tint[i + 3]!) / 255);
    light /= tint.length / 4;
    assert.ok(Math.abs(light / mean - 1) < 0.06, `${name}: ${light} against ${mean}`);
  }
});

test("whichever window, slab or board is picked for a place, it meets the one next to it", () => {
  for (const name of SURFACE_NAMES) {
    const { cells } = SURFACES[name];
    if (!cells) continue;
    const { size, tint, relief } = pictures(name);
    const [wide, tall] = [size / cells.across, size / cells.up];
    assert.ok(Number.isInteger(wide) && Number.isInteger(tall), `${name}'s cells are whole pixels`);
    const at = (x: number, y: number) => tint[(y * size + x) * 4 + 1]! / 255;
    for (let a = 0; a < cells.across; a++) for (let b = 0; b < cells.across; b++) {
      let apart = 0;
      for (let y = 0; y < size; y++) {
        // The end of one, and the start of any other.
        apart += Math.abs(at((a + 1) * wide - 1, y) - at(b * wide, (y + tall * 0) % size)) / size;
        assert.equal(relief[(y * size + b * wide) * 4 + 3], 0, `${name}: a window is cut in two`);
      }
      assert.ok(apart < 0.09, `${name}: cell ${a} and cell ${b} don't meet (${apart})`);
    }
  }
});

const sizeOf = (t: THREE.Texture | null) => (t?.image as { width: number } | undefined)?.width;

test('each quality level gets its own: the older surfaces at Low, small pictures at Medium and big ones at High, at any time', () => {
  const material = surfaceMaterial('grass');
  const swaying = new THREE.MeshStandardMaterial();
  let swayed = 0;
  swaying.onBeforeCompile = () => { swayed++; };
  face(swaying, 'leaves', { repeat: 3 });
  for (const [cladding, define] of [['none', undefined], ['light', 1], ['full', 2], ['light', 1], ['none', undefined], ['full', 2]] as const) {
    const before = material.version;
    setCladding(cladding);
    assert.equal(material.defines!.FACING, define);
    if (cladding !== 'none') assert.ok(material.version > before, 'the shader is built again');
    // At Low there's the old color picture, with the light and shade on its bumps painted in.
    assert.equal(!!material.map, cladding === 'none');
    assert.equal(material.bumpMap, null);
    const uniforms: Record<string, { value: unknown }> = {};
    const shader = { uniforms, vertexShader: '', fragmentShader: '#include <color_fragment>' };
    material.onBeforeCompile(shader as never, null as never);
    if (cladding !== 'none') {
      assert.equal(sizeOf(uniforms.faceTint!.value as THREE.Texture), surfaceSize('grass', cladding));
      assert.equal(sizeOf(uniforms.faceRelief!.value as THREE.Texture), surfaceSize('grass', cladding));
    }
    assert.equal(facingsNow().bytes, surfaceBytes(['grass', 'leaves'], cladding));
  }
  // A material keeps the shader changes it had.
  swaying.onBeforeCompile({ uniforms: {}, vertexShader: '', fragmentShader: '' } as never, null as never);
  assert.equal(swayed, 1);
  material.dispose();
  swaying.dispose();
  assert.deepEqual(facingsNow().names, []);
  setCladding('none');
});

test('all the materials fit on the graphics card: about 100 MB at High on every map, and a quarter of that at Medium', () => {
  for (const kind of MAP_KINDS) {
    const world = createWorld(buildArena(kind, 5), LEVELS.high);
    const { names } = facingsNow();
    // Neon draws its own ground and walls.
    assert.ok(names.length >= (kind === 'neon' ? 3 : 5), `${kind} has only ${names}`);
    const full = surfaceBytes(names, 'full') + libraryBytes('full');
    const light = surfaceBytes(names, 'light') + libraryBytes('light');
    assert.ok(full < 100e6, `${kind}: ${full}`);
    assert.ok(light < 27e6, `${kind}: ${light}`);
    disposeAll(world.group);
    assert.deepEqual(facingsNow().names, [], 'its surfaces go with it');
  }
});

/** What every corner of a shape says it's made of. */
function stuffIn(shape: THREE.BufferGeometry): Set<string> {
  const finish = shape.getAttribute('finish');
  assert.equal(finish.itemSize, 4);
  const codes = new Set(Array.from({ length: finish.count }, (_, i) => finish.getW(i)));
  return new Set([...codes].map((code) => readStuff(code).name ?? `nothing (${code})`));
}

test("every bit of the maps' high-poly things and of the pickups says what it's made of", () => {
  for (const name of PROP_NAMES) {
    for (const fine of [true, false]) {
      const stuff = stuffIn(propShape(name, fine));
      assert.ok(!stuff.has('plain') && ![...stuff].some((s) => s.startsWith('nothing')), `${name}: ${[...stuff]}`);
    }
  }
  for (const [name, material] of [['crate', 'timber'], ['car', 'gloss'], ['car', 'glass'], ['rock0', 'stone'], ['log', 'bark'], ['cabinWalls', 'bark'], ['trashcan', 'metal'], ['duck', 'plastic'], ['houseWalls', 'glass']] as const) {
    assert.ok(stuffIn(propShape(name, true)).has(material), `no ${material} on a ${name}`);
  }
  for (const version of ['full', 'lighter'] as const) {
    // A disguise's leaves are the only plain things: they have colors of their own.
    for (const kind of GOOD_NAMES) if (!['bush', 'tree', 'palm'].includes(kind)) assert.ok(!stuffIn(goodMesh(kind, version).geometry).has('plain'), kind);
    for (const mesh of [lootBody(version), lootLid(version), padFrame(1.7, version), padMat(1.7, version), mushroomStem(version), mushroomGills(version)]) assert.ok(!stuffIn(mesh.geometry).has('plain'));
  }
  // The map's things and everyone else's are the same materials, switched together.
  setCladding('full');
  for (const material of [mapMaterial(), clayMaterial()]) assert.equal(material.defines!.CLADDING, 2);
  setCladding('none');
  for (const material of [mapMaterial(), clayMaterial()]) assert.equal(material.defines!.CLADDING, undefined);
});

test('the skyline is high on both sides of a narrow street, low along it, and flat out on a beach', () => {
  const cell = (HALF * 2) / SKYLINE_SIZE;
  const at = (picture: Uint8Array, x: number, z: number) => {
    const i = (Math.floor((z + HALF) / cell) * SKYLINE_SIZE + Math.floor((x + HALF) / cell)) * 4;
    return [...picture.slice(i, i + 4)].map((n) => n / 255) as [number, number, number, number];
  };
  const wall = (x0: number, x1: number, z0: number, z1: number, h: number) => ({ x0, x1, z0, z1, h, look: 'building', tint: 0 });
  // A street along x, 12 wide, between walls 20 high, and a car.
  const street = { boxes: [wall(-60, 60, 6, 20, 20), wall(-60, 60, -20, -6, 20), { ...wall(3, 5, -1, 1, 1.5), look: 'car' }], trees: [] } as unknown as Arena;
  const [east, west, south, north] = at(skylineOf(street), 0, 0);
  assert.ok(east < 0.05 && west < 0.05, `${east}, ${west}`);
  assert.ok(south > 0.88 && north > 0.88, `${south}, ${north}`);
  // From on top of a building there's nothing higher.
  assert.deepEqual(at(skylineOf(street), 0, 12), [0, 0, 0, 0]);
  const island = buildArena('island', 5);
  const [, , , shore] = at(skylineOf(island), 0, -205);
  assert.equal(shore, 0, 'nothing out to sea');
  // On average there's a lot more in the way in the City than on the Island.
  assert.ok(average(skylineOf(buildArena('city', 5))) > average(skylineOf(island)) * 1.5);
});
