import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { crownRadius, crownTop, MAP_KINDS, trunkHeight, trunkRadius } from '../src/arena.ts';
import { TREE_FULL_FADE, TREE_LIGHTER_FADE, treeFades } from '../src/detail.ts';
import { treeShapes } from '../src/foliage.ts';
import { flexOn, frondShare, growTree, headingOn, insideCrown, LEAFY, longOf, outlineAt, PALM, pineShare, spotOn, thickOn, VARIETIES, varietiesFor } from '../src/fractal.ts';
import type { Limb, TreeKind } from '../src/fractal.ts';
import { createFading, createGrove } from '../src/grove.ts';
import type { Standing } from '../src/grove.ts';
import { LEVELS } from '../src/quality.ts';
import { shadowOf, trianglesOf } from '../src/sculpt.ts';
import { mapOf } from './maps.ts';

const KINDS: TreeKind[] = ['round', 'pine', 'palm'];
const SEEDS = [1, 2, 3, 40, 500];
const each = (check: (kind: TreeKind, seed: number, limbs: Limb[]) => void) => {
  for (const kind of KINDS) for (const seed of SEEDS) check(kind, seed, growTree(kind, seed));
};
/** The corners a version draws, or that cast its shadow. */
function corners(g: THREE.BufferGeometry, shadow = false): THREE.Vector3[] {
  const [from, count] = shadow ? g.userData.shadow as [number, number] : [g.drawRange.start, g.drawRange.count];
  const used = new Set(Array.from(g.index!.array.slice(from, from + count)));
  return [...used].map((i) => new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), i));
}

test('the same seed grows the same tree, down to the last leaf, and another seed a different one', () => {
  each((kind, seed, limbs) => {
    assert.deepEqual(growTree(kind, seed), limbs, `${kind} ${seed}`);
    assert.notDeepEqual(growTree(kind, seed + 1), limbs, `${kind} ${seed}`);
  });
  for (const kind of KINDS) {
    const [a, b, other] = [treeShapes(kind, 7), treeShapes(kind, 7), treeShapes(kind, 8)];
    for (const version of ['full', 'lighter'] as const) {
      const bytes = (g: THREE.BufferGeometry) => Object.values(g.attributes).map((one) => [...one.array]);
      assert.deepEqual(bytes(a[version]), bytes(b[version]), `${kind} ${version}`);
      assert.notDeepEqual([...a[version].getAttribute('position').array], [...other[version].getAttribute('position').array], `${kind} ${version}`);
    }
  }
});

test('every limb is shorter and thinner than the one it grows from, and joined to it', () => {
  each((kind, seed, limbs) => {
    assert.equal(limbs[0]!.level, 0);
    for (const [i, limb] of limbs.entries()) {
      if (i === 0) continue;
      const stem = limbs[limb.parent]!;
      const what = `${kind} ${seed}: limb ${i}, level ${limb.level}`;
      assert.ok(limb.parent < i && limb.level === stem.level + 1, what);
      assert.ok(longOf(limb) < longOf(stem) * 0.75, `${what} is ${longOf(limb)} long, on one that's ${longOf(stem)}`);
      assert.ok(limb.thick[0] <= thickOn(stem, limb.at) + 1e-9 && limb.thick[0] <= stem.thick[0] * 0.5 + 1e-9, `${what} is as thick as what it's on`);
      assert.ok(limb.thick[1] <= limb.thick[0], `${what} gets thicker`);
      assert.ok(limb.curve[0].distanceTo(spotOn(stem, limb.at)) < 1e-9, `${what} is ${limb.curve[0].distanceTo(spotOn(stem, limb.at))} off its stem`);
      // In the wind it moves with what it's on, and more toward its end.
      assert.ok(Math.abs(limb.flex[0] - flexOn(stem, limb.at)) < 1e-9 && limb.flex[1] > limb.flex[0], `${what} comes off in the wind`);
      for (const n of [...limb.curve.flatMap((v) => v.toArray()), ...headingOn(limb, 0.5).toArray(), ...limb.top.toArray()]) assert.ok(Number.isFinite(n), what);
    }
  });
});

test('each kind splits by its own rule, again and again', () => {
  each((kind, seed, limbs) => {
    const count = (level: number) => limbs.filter((l) => l.level === level).length;
    if (kind === 'round') {
      // Trunk, limbs, branches, twigs, smaller twigs, and then leaves: 5 splits.
      assert.ok(LEAFY.split.length + 1 >= 4);
      let all = 1;
      for (const [i, n] of LEAFY.split.entries()) assert.equal(count(i + 1), all *= n, `leafy ${seed}`);
    } else if (kind === 'pine') {
      // One straight trunk with rings of boughs, longer at the bottom, and every bough the same with its own.
      assert.equal(count(0), 1);
      assert.ok(limbs[0]!.curve[2].x === 0 && limbs[0]!.curve[2].z === 0);
      for (const stem of limbs.filter((l) => l.level < 2)) {
        const on = limbs.filter((l) => limbs[l.parent] === stem).sort((a, b) => a.at - b.at);
        assert.ok(on.length >= 12);
        const [low, high] = [on.slice(0, 4), on.slice(-4)].map((some) => some.reduce((sum, l) => sum + longOf(l), 0));
        assert.ok(low! > high! * 2, `pine ${seed}: ${low} against ${high}`);
      }
      assert.ok(pineShare(0.2) > pineShare(0.6) && pineShare(1) === 0);
    } else {
      // One trunk that never branches, and leaflets down both sides of every frond.
      const fronds = limbs.filter((l) => l.level === 1);
      assert.ok(fronds.length >= PALM.fronds[0] + PALM.young[0] && fronds.every((f) => f.at === 1), 'fronds grow from the top');
      assert.equal(count(2), fronds.length * PALM.pairs * 2);
      for (const t of [0.05, 0.3, 0.6, 0.95]) assert.ok(frondShare(t) > 0 && frondShare(t) <= PALM.share);
    }
  });
});

test('crowns stay inside the outline of the simple trees, close to all of it, and clear of your head', () => {
  each((kind, seed) => {
    const shapes = treeShapes(kind, seed);
    for (const version of ['full', 'lighter'] as const) {
      for (const shadow of [false, true]) {
        const what = `${kind} ${seed} ${version}${shadow ? "'s shadow" : ''}`;
        const all = corners(shapes[version], shadow);
        const box = new THREE.Box3().setFromPoints(all);
        const wide = Math.max(...all.filter((v) => v.y > 1.6).map((v) => Math.hypot(v.x - (kind === 'palm' ? 0.5 : 0), v.z)));
        const [most, top] = kind === 'round' ? [2.95, [6.1, 6.75]] : kind === 'pine' ? [2.75, [7.8, 8.3]] : [3.75, [6.4, 7.5]];
        assert.ok(wide < most! && wide > most! * 0.7, `${what} is ${wide.toFixed(2)} wide`);
        assert.ok(box.max.y > top[0]! && box.max.y < top[1]!, `${what} is ${box.max.y.toFixed(2)} high`);
        for (const v of all) {
          // All of the green, and the limbs in it. The wood under it is the trunk, as wide as a shot's cylinder, with roots that stay low.
          const out = Math.hypot(v.x, v.z);
          if (v.y > 0.35 && v.y < (kind === 'pine' ? 1.6 : 1.9)) assert.ok(out < 0.52, `${what} is ${out.toFixed(2)} wide at ${v.y.toFixed(2)}`);
          else if (v.y <= 0.35) assert.ok(out < 0.8, `${what}'s roots reach ${out.toFixed(2)}`);
          else if (kind !== 'palm') assert.ok(outlineAt(kind, v) < (kind === 'pine' ? 1.3 : 1.17) || out < 0.5, `${what} is out at ${outlineAt(kind, v).toFixed(2)}: ${v.toArray().map((n) => n.toFixed(2))}`);
        }
      }
    }
  });
  assert.ok(insideCrown('round', new THREE.Vector3(0, 5, 0)) && !insideCrown('round', new THREE.Vector3(3, 5, 0)));
});

test('a trunk is drawn where it stops shots and people', () => {
  each((kind, seed) => {
    const [solid, high] = [trunkRadius({ size: 1 }), trunkHeight({ kind, size: 1 })];
    const shapes = treeShapes(kind, seed);
    for (const version of ['full', 'lighter'] as const) {
      const mesh = new THREE.Mesh(shapes[version], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      for (const y of [0.5, 1, 1.5, high * 0.5]) {
        for (let a = 0; a < 6; a += 0.7) {
          // A palm leans as it goes up, as it always has.
          const lean = kind === 'palm' ? (y / 1.55) * 0.12 : 0;
          const way = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
          const hit = new THREE.Raycaster(way.clone().multiplyScalar(-1).setY(y).add(new THREE.Vector3(lean, 0, 0)), way).intersectObject(mesh)[0];
          assert.ok(hit && Math.abs(1 - hit.distance - solid) < 0.22, `${kind} ${seed} ${version}: ${hit && 1 - hit.distance} at ${y}`);
        }
      }
    }
  });
});

test('the tops look solid enough to stand on, and leafy crowns have gaps to see the limbs through', () => {
  each((kind, seed) => {
    const shapes = treeShapes(kind, seed);
    const [top, reach] = [crownTop({ kind, size: 1 }), crownRadius({ kind, size: 1 })];
    for (const version of ['full', 'lighter'] as const) {
      const mesh = new THREE.Mesh(shapes[version], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      let under = 0;
      for (let i = 0; i < 100; i++) {
        const [a, r] = [i * 2.4, Math.sqrt((i + 0.5) / 100) * reach];
        const hit = new THREE.Raycaster(new THREE.Vector3(Math.sin(a) * r, 9, Math.cos(a) * r), new THREE.Vector3(0, -1, 0)).intersectObject(mesh)[0];
        if (hit && 9 - hit.distance > top - 1.3) under++;
      }
      assert.ok(under > 62, `${kind} ${seed} ${version}: something's under your feet in ${under} of 100 spots`);
    }
    if (kind !== 'round') return;
    // Looking in from outside: how often the first thing you see is a limb.
    const mesh = new THREE.Mesh(shapes.full, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const green = shapes.full.getAttribute('tree');
    let [wood, clear] = [0, 0];
    for (let i = 0; i < 300; i++) {
      const [a, y] = [i * 2.4, 2.9 + (i % 30) * 0.08];
      const from = new THREE.Vector3(Math.sin(a) * 9, 1.6, Math.cos(a) * 9);
      const hit = new THREE.Raycaster(from, new THREE.Vector3(Math.cos(a) * ((i % 7) - 3) * 0.3, y, -Math.sin(a) * ((i % 7) - 3) * 0.3).sub(from).normalize()).intersectObject(mesh)[0];
      if (!hit) clear++;
      else if (green.getY(hit.face!.a) === 0) wood++;
    }
    assert.ok(wood + clear > 30 && wood > 8, `leafy ${seed}: ${wood} limbs and ${clear} gaps in 300`);
  });
});

/** The most triangles each version takes, and its shadow. */
const MOST: Record<TreeKind, { full: number; lighter: number; shade: number }> = {
  round: { full: 7600, lighter: 2000, shade: 400 }, pine: { full: 6800, lighter: 1600, shade: 250 }, palm: { full: 7600, lighter: 3000, shade: 100 },
};
test('each version stays in its triangles', () => {
  each((kind, seed) => {
    const { full, lighter } = treeShapes(kind, seed);
    assert.ok(trianglesOf(full) <= MOST[kind].full && trianglesOf(full) > trianglesOf(lighter) * 2.2, `${kind} ${seed}: ${trianglesOf(full)}`);
    assert.ok(trianglesOf(lighter) <= MOST[kind].lighter, `${kind} ${seed}, lighter: ${trianglesOf(lighter)}`);
    assert.equal(shadowOf(full), trianglesOf(lighter), 'a full one casts the lighter one\'s shadow');
    assert.ok(shadowOf(lighter) <= MOST[kind].shade, `${kind} ${seed}, its shadow: ${shadowOf(lighter)}`);
  });
});

test('there are several different trees of each kind, and the nearest one is never the same', () => {
  assert.ok(VARIETIES >= 3);
  for (const map of MAP_KINDS) {
    const { trees } = mapOf(map, 5);
    for (const kind of KINDS) {
      const these = trees.filter((t) => t.kind === kind);
      const which = varietiesFor(these);
      assert.deepEqual(which, varietiesFor(these));
      if (these.length > 30) for (let v = 0; v < VARIETIES; v++) assert.ok(which.filter((w) => w === v).length > these.length / VARIETIES / 2, `${map} ${kind}: ${v}`);
      let same = 0;
      these.forEach((t, i) => {
        let [near, away] = [-1, Infinity];
        these.forEach((o, k) => {
          const far = Math.hypot(o.x - t.x, o.z - t.z);
          if (k !== i && far < away) [near, away] = [k, far];
        });
        if (near >= 0 && which[near] === which[i]) same++;
      });
      // Each picks what the ones before it haven't: a rare late one can still end up beside its double.
      assert.ok(same <= these.length * 0.06, `${map} ${kind}: ${same} of ${these.length} stand next to one the same`);
    }
  }
});

// --- Which are drawn where ---

const standing = (kind: TreeKind, x: number, z: number): Standing => ({ kind, x, y: 0, z, size: 1, matrix: new THREE.Matrix4().makeTranslation(x, 0, z), color: new THREE.Color(1, 1, 1) });
function groveOf(trees: Standing[]) {
  const world = new THREE.Group();
  const look = { material: new THREE.MeshBasicMaterial(), shadow: new THREE.MeshDepthMaterial() };
  const grove = createGrove(world, 5, trees, { full: look, lighter: look }, createFading(), ['pine', 'round'], 4);
  const simple = new THREE.InstancedMesh(new THREE.BoxGeometry(), look.material, trees.length);
  trees.forEach((t, i) => simple.setMatrixAt(i, t.matrix));
  grove.leaveOut(simple, trees);
  const copies = (version: string, all = false) => world.children.filter((o) => o.name.includes(version) && o.visible)
    .reduce((sum, o) => sum + (all ? o.userData.all as number : (o as THREE.InstancedMesh).count), 0);
  return { world, grove, simple, copies };
}

test('walking up to a tree, one version melts into the next: both are drawn on the way, and always at least one', () => {
  const { grove, simple, copies } = groveOf([standing('pine', 0, 0)]);
  let was = '';
  const seen: string[] = [];
  for (let away = 70; away >= 0; away -= 0.25) {
    grove.follow(LEVELS.high, away, 0, 0);
    const now = [simple.count && 'simple', copies('lighter') && 'lighter', copies('full') && 'full'].filter(Boolean).join('+');
    assert.ok(now, `nothing's drawn from ${away} off`);
    if (now !== was) seen.push(was = now);
  }
  assert.deepEqual(seen, ['simple', 'simple+lighter', 'lighter', 'lighter+full', 'full']);
  // Medium never has the full one, and Low only the simple one.
  grove.follow(LEVELS.medium, 1, 0, 0);
  assert.deepEqual([simple.count, copies('lighter'), copies('full')], [0, 1, 0]);
  grove.follow(LEVELS.low, 1, 0, 0);
  assert.deepEqual([simple.count, copies('lighter'), copies('full')], [1, 0, 0]);
  // From high up they're all simple.
  grove.follow(LEVELS.high, 1, 80, 0);
  assert.deepEqual([simple.count, copies('lighter'), copies('full')], [1, 0, 0]);
  for (const [a, b] of [TREE_FULL_FADE, TREE_LIGHTER_FADE]) assert.ok(b - a >= 5, 'a stretch long enough not to pop');
  assert.ok(TREE_FULL_FADE[1] < TREE_LIGHTER_FADE[0]);
  assert.ok(treeFades(LEVELS.low).lighter[1] < 0 && treeFades(LEVELS.medium).full[1] < 0);
});

test('trees behind you are not drawn, but still cast their shadows', () => {
  const { world, grove, copies } = groveOf([standing('pine', 0, -30), standing('pine', 6, -30), standing('round', 0, 30)]);
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 1400);
  camera.position.set(0, 1.6, 0);
  grove.follow(LEVELS.high, 0, 0, 0, camera);
  assert.equal(copies('lighter'), 2);
  assert.equal(copies('lighter', true), 3);
  for (const o of world.children as THREE.InstancedMesh[]) {
    if (!o.visible) continue;
    const [count, drawn] = [o.count, trianglesOf(o.geometry)];
    const cast = [] as unknown as Parameters<typeof o.onBeforeShadow>;
    o.onBeforeShadow(...cast);
    assert.equal(o.count, o.userData.all);
    assert.ok(trianglesOf(o.geometry) < drawn, 'with fewer triangles');
    o.onAfterShadow(...cast);
    assert.deepEqual([o.count, trianglesOf(o.geometry)], [count, drawn], 'and it goes back');
  }
});

test('someone disguised as a tree is drawn like the trees round them, and not the same as the nearest', () => {
  const trees = [standing('pine', 0, 0), standing('pine', 5, 0), standing('pine', 0, 5)];
  const { world, grove, copies } = groveOf(trees);
  grove.follow(LEVELS.high, 1, 0, 1);
  assert.equal(copies('full'), 3);
  const names = () => (world.children as THREE.InstancedMesh[]).filter((o) => o.visible && o.name.includes('full')).map((o) => `${o.name} ${o.count}`);
  const before = names();
  grove.setProps([standing('pine', 3, 3)]);
  grove.follow(LEVELS.high, 1, 0, 1);
  assert.equal(copies('full'), 4);
  assert.equal(names().length, before.length + 1, 'a kind of its own');
  grove.setProps([]);
  grove.follow(LEVELS.high, 1, 0, 1);
  assert.deepEqual(names(), before);
});
