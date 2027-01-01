import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, canSee, floorAt, groundAt, MAP_KINDS, pushOut, raiseAt, rayHit, seeded } from '../src/arena.ts';
import type { Arena, Box, MapKind } from '../src/arena.ts';
import { BITES_MOST } from '../src/bites.ts';
import { canCrack, CRACK_SIZE, DAMAGED, HIT_NEAR, hitBuildings, layCracks, layRubble, MOST_CORNERS, packHits, placesOf, RUBBLE_HIGH, trimGone, unpackHits, wearOf, windowsOf, WINDOWS_MOST, WRECKED } from '../src/cracks.ts';
import type { Hits } from '../src/cracks.ts';
import { createCrackwork, RUBBLE_AT, SMOKE_AT } from '../src/crackwork.ts';
import { Match } from '../src/match.ts';
import { LEVELS } from '../src/quality.ts';
import type { Level } from '../src/quality.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import { giveGuns } from './guns.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const LEVEL_NAMES = ['low', 'medium', 'high'] as const;
const KINDS = { city: 'building', suburbs: 'house', forest: 'cabin', island: 'hut' } as const;
const EVENTS = ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'discoAt', 'lowGravityAt', 'nightAt', 'mushroomAt'] as const;

/** A fight on a real map with no surprises, and everyone well out of the way. */
function fight(kind: MapKind, ids = ['a', 'b'], seed = 5) {
  const match = new Match(ids, seeded(1));
  match.useMap(kind, seed);
  for (const at of EVENTS) match[at] = Infinity;
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players, 'rpg');
  match.players.forEach((p, i) => Object.assign(p, { x: -205 + i * 2, z: -205, y: 300, vy: 0, gliding: false, dropping: false, past: [] }));
  return match;
}
/** Sets a rocket off right here. */
function blast(match: Match, x: number, y: number, z: number) {
  match.rockets.push({ id: 9000, owner: 'a', x, y, z, vx: 0, vy: -0.01, vz: 0, until: match.now });
  match.tick();
  assert.equal(match.rockets.length, 0);
}
/** Just off a wall: 0 and 1 are its two sides along z, 2 and 3 along x, and 4 is the top of it. */
function spotOn(b: Box, side: number, along: number, up: number, off = 0.05): [number, number, number] {
  const [mx, mz, y] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.y ?? 0];
  const [x, z, at] = [mx + (along * (b.x1 - b.x0)) / 2, mz + (along * (b.z1 - b.z0)) / 2, y + up * (b.h - y)];
  if (side === 4) return [x, (b.roof ? Math.min(...b.roof.slopes.map(([nx, nz, d]) => d - nx * x - nz * mz)) : b.h) + off, mz];
  return side < 2 ? [x, at, side ? b.z0 - off : b.z1 + off] : [side === 2 ? b.x1 + off : b.x0 - off, at, z];
}
const buildingsOf = (a: Arena) => a.boxes.flatMap((b, i) => (canCrack(b) ? [i] : []));
/** A few buildings of each kind, hit this many times at random. */
function* battered(rockets: number, each = 25) {
  const random = seeded(rockets + 3);
  for (const kind of MAP_KINDS) for (const seed of [5, 77]) {
    const a = buildArena(kind, seed);
    for (const index of buildingsOf(a).filter((_, i, all) => i % Math.ceil(all.length / each) === 0)) {
      const hits: Hits = new Map();
      const b = a.boxes[index]!;
      for (let i = 0; i < rockets; i++) hitBuildings(a, hits, ...spotOn(b, Math.floor(random() * 5), random() * 1.9 - 0.95, random()));
      assert.equal(hits.get(index)!.length, Math.min(rockets, WRECKED) * 3);
      yield { a, index, b, spots: hits.get(index)!, name: `${kind} ${seed} ${index}` };
    }
  }
}

test('two rockets leave a building damaged, five badly damaged, and more change nothing but the marks', () => {
  assert.deepEqual([DAMAGED, WRECKED], [2, 5]);
  for (const kind of MAP_KINDS) {
    const match = fight(kind);
    const a = match.arena!;
    const index = buildingsOf(a).find((i) => a.boxes[i]!.look === KINDS[kind] && a.boxes.every((o, k) => k === i || o.x0 > a.boxes[i]!.x1 + 3 || o.x1 < a.boxes[i]!.x0 - 3 || o.z0 > a.boxes[i]!.z1 + 3 || o.z1 < a.boxes[i]!.z0 - 3))!;
    const b = a.boxes[index]!;
    const looks: string[] = [];
    let last = '';
    for (let n = 1; n <= 9; n++) {
      blast(match, ...spotOn(b, 0, (n % 5) / 4 - 0.5, 0.5));
      const { cracked, scorches } = match.view('a');
      assert.equal(scorches.length, n, 'every one leaves a mark');
      looks.push(wearOf((unpackHits(cracked).get(index) ?? '').length / 3));
      if (n > WRECKED) assert.equal(cracked, last);
      last = cracked;
    }
    assert.deepEqual(looks, ['whole', 'damaged', 'damaged', 'damaged', 'bad', 'bad', 'bad', 'bad', 'bad'], kind);
  }
});

test('only buildings, houses, huts and cabins show it, and only for a rocket that hit them', () => {
  const match = fight('island');
  const a = match.arena!;
  for (const [i, b] of a.boxes.entries()) {
    if (!['tower', 'rock'].includes(b.look) || a.boxes.some((o) => canCrack(o) && Math.hypot(o.x0 - b.x0, o.z0 - b.z0) < 18)) continue;
    for (let n = 0; n < 3; n++) blast(match, ...spotOn(b, 0, 0, 0.5));
    assert.equal(match.view('a').cracked, '', `${b.look} ${i} ${JSON.stringify(b)}`);
  }
  const hut = a.boxes.find(canCrack)!;
  for (let n = 0; n < 3; n++) blast(match, hut.x1 + 0.9 + HIT_NEAR + 0.3, hut.h, (hut.z0 + hut.z1) / 2);
  assert.equal(match.view('a').cracked, '', 'too far off');
  for (let n = 0; n < 2; n++) blast(match, hut.x1 + HIT_NEAR - 0.1, hut.h - 2, (hut.z0 + hut.z1) / 2);
  assert.equal(unpackHits(match.view('a').cracked).size, 1, 'at its foot is near enough');
  // Neither do cannonballs, or other guns.
  const other = fight('island');
  other.pirateAt = other.playTime;
  const target = other.arena!.boxes.find(canCrack)!;
  for (let i = 0; i < 1200; i++) {
    other.players.forEach((p) => { p.hp = 100; });
    // Always loaded, or it would switch to the rocket launcher.
    giveGuns(other.players, 'smg');
    Object.assign(other.players[0]!, { x: target.x0 + 3, z: target.z1 + 4, y: groundAt(other.arena!, target.x0 + 3, target.z1 + 4) });
    other.input('a', [0, 0], [Math.PI, 0], true, i, 0);
    other.tick();
  }
  assert.equal(other.view('a').cracked, '');
});

test('it always stays standing, and its solid shape never changes', () => {
  for (const kind of MAP_KINDS) {
    const match = fight(kind);
    const a = match.arena!;
    const whole = buildArena(kind, 5);
    const list = buildingsOf(a).slice(0, 8);
    for (const index of list) for (let n = 0; n < 8; n++) blast(match, ...spotOn(whole.boxes[index]!, n % 5, 0.3 - (n % 3) * 0.3, 0.5));
    const hits = unpackHits(match.view('a').cracked);
    for (const index of list) {
      assert.equal(hits.get(index)!.length, WRECKED * 3);
      const b = whole.boxes[index]!;
      assert.ok(a.boxes.some((o) => JSON.stringify(o) === JSON.stringify(b)), `${kind} ${index} is the same box it was`);
      // Just this one, before and after: walking into it, shooting at it, hiding behind it, and landing on it.
      const [only, was] = [a, whole].map((m) => ({ ...m, trees: [], boxes: m.boxes.filter((o) => JSON.stringify(o) === JSON.stringify(b)) })) as unknown as [Arena, Arena];
      assert.equal(only.boxes.length, 1);
      for (let side = 0; side < 4; side++) for (const along of [-0.9, -0.3, 0.3, 0.9]) for (const up of [0.1, 0.5, 0.9]) {
        const [x, y, z] = spotOn(b, side, along, up, 3);
        const [tx, , tz] = spotOn(b, side, along, up, -3);
        const way = [(tx - x) / 6, 0, (tz - z) / 6] as const;
        const far = rayHit(only, x, y, z, ...way, 50);
        assert.ok(far < 3.2, 'a shot stops at the wall');
        assert.equal(far, rayHit(was, x, y, z, ...way, 50));
        assert.ok(!canSee(only, x, y, z, 2 * tx - x, y, 2 * tz - z));
        const [body, before] = [only, was].map((m) => {
          const [bx, by, bz] = spotOn(b, side, along, up, 0.1);
          const at = { x: bx, y: by, z: bz };
          assert.ok(pushOut(m, at, 0.4), 'nobody walks into it');
          return at;
        });
        assert.deepEqual(body, before);
      }
      const top = spotOn(b, 4, 0.3, 0);
      assert.equal(floorAt(only, top[0], top[2], 100, true), floorAt(was, top[0], top[2], 100, true));
    }
  }
});

test('everyone sees the same, and so does someone who comes back; and the next match is whole', () => {
  for (const kind of MAP_KINDS) {
    const match = fight(kind, ['a', 'b', 'c']);
    const arena = buildArena(kind, 5);
    for (const level of LEVEL_NAMES) {
      const world = createWorld(arena, LEVELS[level]);
      const [stayed, back] = [createCrackwork(new THREE.Scene(), level), createCrackwork(new THREE.Scene(), level)];
      stayed.show({ cracked: '' }, arena, world);
      const list = buildingsOf(arena).slice(0, 12);
      for (let n = 0; n < WRECKED; n++) for (const index of list) {
        blast(match, ...spotOn(arena.boxes[index]!, n % 5, 0.6 - n * 0.3, 0.4));
        stayed.show(match.view('a'), arena, world);
      }
      assert.deepEqual(match.view('b').cracked, match.view('a').cracked);
      const again = createWorld(arena, LEVELS[level]);
      back.show(match.view('c'), arena, again);
      // Laid in another order, so it's the same triangles whatever order they're in.
      const corners = ({ cracks }: ReturnType<typeof createCrackwork>) => {
        const [position, uv, index] = [cracks!.geometry.getAttribute('position'), cracks!.geometry.getAttribute('uv'), cracks!.geometry.index!];
        return Array.from({ length: cracks!.geometry.drawRange.count / 3 }, (_, i) => [0, 1, 2].map((k) => index.getX(i * 3 + k))
          .map((c) => [position.getX(c), position.getY(c), position.getZ(c), uv.getX(c), uv.getY(c)].join()).join()).sort();
      };
      assert.deepEqual(corners(back), corners(stayed), `${kind} at ${level}`);
      assert.ok(corners(back).length > list.length * 5);
      assert.equal(back.counts().rubble, stayed.counts().rubble);
      assert.ok(back.counts().rubble > 0, `${kind} ${level} ${JSON.stringify(back.counts())}`);
      const next = buildArena(kind, 77);
      back.show({ cracked: '' }, next, again);
      assert.deepEqual([back.counts().buildings, back.counts().triangles, back.counts().rubble], [0, 0, 0]);
      for (const w of [world, again]) disposeAll(w.group);
    }
  }
  assert.equal(new Match(['a', 'b'], seeded(1)).view('a').cracked, '');
});

test("what's sent stays small, and comes back the same", () => {
  const a = buildArena('city', 5);
  const hits: Hits = new Map();
  const list = buildingsOf(a).slice(0, 20);
  for (const index of list) for (let n = 0; n < 7; n++) hitBuildings(a, hits, ...spotOn(a.boxes[index]!, n % 5, 0, 0.5));
  const text = packHits(hits);
  assert.deepEqual([...unpackHits(text)], [...hits].filter(([, s]) => s.length >= 6));
  for (const index of list) assert.equal(unpackHits(text).get(index)!.length, 15);
  assert.ok(text.length <= hits.size * 18, '18 letters at most for each building');
  // Each place comes back close to where it was hit.
  for (const index of list) {
    const b = a.boxes[index]!;
    const spot = spotOn(b, 0, 0, 0.5, 0);
    assert.ok(placesOf(b, hits.get(index)!).some(({ at }) => Math.hypot(at[0] - spot[0], at[1] - spot[1], at[2] - spot[2]) < 0.6));
  }
});

test('cracks lie on the building, round where it was hit, and never under the ground or past an edge', () => {
  let down = 0;
  for (const rockets of [2, 5]) for (const { a, index, b, spots, name } of battered(rockets)) {
    const laid = layCracks(a, index, spots, true);
    const r = b.roof ?? b;
    const foot = b.foot ?? b.y ?? 0;
    const places = placesOf(b, spots);
    const reach = (rockets === 5 ? CRACK_SIZE.bad : CRACK_SIZE.damaged) + CRACK_SIZE.more * 4;
    assert.ok(laid.triangles.length > 0 && laid.nearer.length < MOST_CORNERS, `${name} ${laid.nearer.length}`);
    for (let i = 0; i < laid.nearer.length; i++) {
      const [x, y, z] = laid.at.slice(i * 3, i * 3 + 3) as [number, number, number];
      assert.ok(x > r.x0 - 0.26 && x < r.x1 + 0.26 && z > r.z0 - 0.26 && z < r.z1 + 0.26 && y > foot - 1e-6 && y < (b.roof?.top ?? b.h) + 1e-6, `${name}: past an edge`);
      assert.ok(y > groundAt(a, x, z) + raiseAt(a, x, z) - 0.09, `${name}: ${groundAt(a, x, z) - y} under the ground`);
      const windows = laid.nearer[i]! < 0.01;
      // A corner of a square is further than its side, and the nearest window is always broken.
      if (!windows) assert.ok(places.some(({ at }) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < reach * 1.5), `${name}: nowhere near where it was hit`);
      if (b.foot !== undefined && y < b.y! - 0.1) down++;
      const [u, v] = [laid.on[i * 2]!, laid.on[i * 2 + 1]!];
      assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
    }
    // Every triangle faces out of the wall it's on.
    for (let t = 0; t < laid.triangles.length; t += 3) {
      const [p, q, s] = laid.triangles.slice(t, t + 3).map((c) => new THREE.Vector3(...laid.at.slice(c * 3, c * 3 + 3)));
      const out = new THREE.Vector3(...laid.out.slice(laid.triangles[t]! * 3, laid.triangles[t]! * 3 + 3));
      assert.ok(q!.sub(p!).cross(s!.sub(p!)).dot(out) > -1e-6, name);
    }
    assert.equal(!!laid.smoke, rockets === 5);
  }
  assert.ok(down > 50, 'foundations are cracked too');
});

test('on a big building only the part that was hit shows anything', () => {
  const a = buildArena('city', 5);
  const index = buildingsOf(a).find((i) => a.boxes[i]!.x1 - a.boxes[i]!.x0 > 20 && a.boxes[i]!.z1 - a.boxes[i]!.z0 > 20)!;
  const b = a.boxes[index]!;
  const hits: Hits = new Map();
  for (let n = 0; n < 5; n++) hitBuildings(a, hits, ...spotOn(b, 0, -0.9 + n * 0.1, 0.4));
  const { at } = layCracks(a, index, hits.get(index)!, true);
  for (let i = 0; i < at.length; i += 3) assert.ok(at[i]! < b.x0 + 12 && at[i + 2]! > b.z1 - 7);
});

test('windows break near a hit, with at least one on anything that has glass, and none at Low', () => {
  for (const { a, index, b, spots, name } of battered(2)) {
    const [with_, without] = [true, false].map((glass) => layCracks(a, index, spots, glass).nearer.filter((n) => n < 0.01).length / 4) as [number, number];
    assert.equal(without, 0);
    if (b.look === 'hut') assert.ok(windowsOf(b).length === 0 && with_ === 0);
    else assert.ok(with_ >= 1 && with_ <= WINDOWS_MOST, `${name}: ${with_}`);
    for (const { at } of windowsOf(b)) assert.ok(at[0] > b.x0 - 0.3 && at[0] < b.x1 + 0.3 && at[1] > b.y! && at[1] < b.h && at[2] > b.z0 - 0.3 && at[2] < b.z1 + 0.3);
  }
});

test('rubble is low, lies on the ground round the foot of a badly damaged building, and is in nobody else', () => {
  for (const { a, index, spots } of battered(2, 5)) assert.equal(layRubble(a, index, spots, 20).length, 0);
  let [least, count] = [Infinity, 0];
  for (const { a, index, b, spots, name } of battered(5)) {
    const chunks = layRubble(a, index, spots, RUBBLE_AT.high);
    least = Math.min(least, chunks.length);
    count += chunks.length;
    for (const { at: [x, y, z], size } of chunks) {
      assert.ok(x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1, name);
      assert.ok(x > b.x0 - 3.5 && x < b.x1 + 3.5 && z > b.z0 - 3.5 && z < b.z1 + 3.5, `${name}: too far off`);
      const over = y + size[1] / 2 - groundAt(a, x, z) - raiseAt(a, x, z);
      assert.ok(over > 0 && over < RUBBLE_HIGH, `${name}: ${over}`);
      assert.ok(a.boxes.every((o) => x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1), `${name}: inside something`);
    }
  }
  assert.ok(least > 8 && count > 1000, `${least}`);
});

test('every building with a roof has a spot of its own for its missing trim', () => {
  for (const kind of MAP_KINDS) for (const seed of [1, 5, 77, 1234]) {
    const a = buildArena(kind, seed);
    const cells = a.boxes.filter((b) => canCrack(b) && b.roof).map((b) => [b.x0 + b.x1, b.z0 + b.z1].map((n) => Math.floor((n / 2 + 220) / 6)).join());
    assert.equal(new Set(cells).size, cells.length, `${kind} ${seed}`);
  }
  for (const { b, spots } of battered(5, 8)) {
    const gone = trimGone(b, spots);
    assert.ok(gone.length > 0 && gone.length <= BITES_MOST);
  }
});

test('an office block loses pieces of its trim, more the worse it gets, and the same for someone who comes back', () => {
  const a = buildArena('city', 5);
  const index = buildingsOf(a)[3]!;
  const hits: Hits = new Map();
  const b = a.boxes[index]!;
  /** Copies that have no size. */
  const gone = (world: ReturnType<typeof createWorld>) => {
    world.follow((b.x0 + b.x1) / 2, b.z1 + 3, 1);
    let n = 0;
    world.group.traverse((node) => {
      if (!(node instanceof THREE.InstancedMesh) || !/ledgeBlock|copingStone|officeWindow|drainpipe/.test(node.name)) return;
      for (let i = 0; i < node.count; i++) if (node.instanceMatrix.array[i * 16] === 0 && node.instanceMatrix.array[i * 16 + 5] === 0) n++;
    });
    return n;
  };
  const world = createWorld(a, LEVELS.high);
  const seen: number[] = [gone(world)];
  for (let n = 0; n < 5; n++) {
    hitBuildings(a, hits, ...spotOn(b, 0, -0.8 + n * 0.4, 0.3 + n * 0.1));
    world.strip(index, hits.get(index)!);
    seen.push(gone(world));
  }
  assert.ok(seen[0] === 0 && seen[1] === 0 && seen[2]! >= 2 && seen[5]! > seen[2]!, seen.join());
  const back = createWorld(a, LEVELS.high);
  back.strip(index, hits.get(index)!);
  assert.equal(gone(back), seen[5]);
  // There's none at Low, and that's fine.
  const low = createWorld(a, LEVELS.low);
  low.strip(index, hits.get(index)!);
  for (const w of [world, back, low]) disposeAll(w.group);
});

test('smoke only from badly damaged buildings, the nearest few, and none at Low', () => {
  const a = buildArena('suburbs', 5);
  const list = buildingsOf(a).slice(0, 30);
  const hits: Hits = new Map();
  for (const index of list) for (let n = 0; n < 2; n++) hitBuildings(a, hits, ...spotOn(a.boxes[index]!, 0, 0, 0.5));
  const plain = { lies: () => 0, painted: '', strip() {} };
  const middle = a.boxes[list[10]!]!;
  const eye = { position: new THREE.Vector3(middle.x0, 2, middle.z1 + 4), quaternion: new THREE.Quaternion() };
  const most: Record<Level, number> = { low: 0, medium: 4, high: 8 };
  assert.deepEqual(SMOKE_AT, most);
  for (const level of LEVEL_NAMES) {
    const work = createCrackwork(new THREE.Scene(), level);
    work.show({ cracked: '' }, a, plain);
    // Everything's drawn a few times with nothing to see, and then not at all.
    work.update(0.016, eye);
    assert.equal(work.counts().draws, 3);
    for (let i = 0; i < 5; i++) work.update(0.016, eye);
    assert.equal(work.counts().draws, 0);
    const buffers = () => [...Object.values(work.cracks!.geometry.attributes), work.cracks!.geometry.index!, work.rubble!.instanceMatrix, work.smoke.instanceMatrix].map((at) => at.array);
    const before = buffers();
    work.show({ cracked: packHits(hits) }, a, plain);
    work.update(1, eye);
    assert.deepEqual([work.counts().smoking, work.counts().draws, work.counts().rubble], [0, 1, 0], 'only cracks so far');
    const bad: Hits = new Map(hits);
    for (const index of list) for (let n = 0; n < 3; n++) hitBuildings(a, bad, ...spotOn(a.boxes[index]!, 2, 0, 0.5));
    work.show({ cracked: packHits(bad) }, a, plain);
    for (let i = 0; i < 40; i++) work.update(0.1, eye);
    assert.equal(work.counts().smoking, most[level]);
    assert.equal(work.counts().draws, level === 'low' ? 2 : 3);
    assert.ok(work.counts().rubble <= bad.size * RUBBLE_AT[level]);
    assert.ok(buffers().every((list_, i) => list_ === before[i]), 'nothing new is made for it');
    // Walking off, others take over, and never more at once than there's room for.
    const far = { ...eye, position: new THREE.Vector3(200, 2, 200) };
    for (let i = 0; i < 60; i++) {
      work.update(0.1, far);
      assert.ok(work.smoke.count <= work.smoke.instanceMatrix.count);
    }
    work.setLevel('low');
    for (let i = 0; i < 5; i++) work.update(0.1, eye);
    assert.equal(work.counts().smoking, 0);
  }
  assert.ok(RUBBLE_AT.low < RUBBLE_AT.medium && RUBBLE_AT.medium < RUBBLE_AT.high);
});

test('every building on the map can be badly damaged at once', () => {
  for (const kind of MAP_KINDS) {
    const a = buildArena(kind, 5);
    const hits: Hits = new Map();
    for (const index of buildingsOf(a)) for (let n = 0; n < 5; n++) hitBuildings(a, hits, ...spotOn(a.boxes[index]!, n % 5, 0.9 - n * 0.4, 0.2 + n * 0.15));
    const work = createCrackwork(new THREE.Scene(), 'high');
    work.show({ cracked: packHits(hits) }, a, { lies: () => 0, painted: '', strip() {} });
    assert.equal(work.counts().buildings, buildingsOf(a).length);
    const index = work.cracks!.geometry.index!;
    const corners = work.cracks!.geometry.getAttribute('position').count;
    for (let i = 0; i < work.cracks!.geometry.drawRange.count; i++) assert.ok(index.getX(i) < corners);
  }
});
