import * as THREE from 'three';
import { floorAt, groundAt, rayHit } from './arena.ts';
import type { Arena, Look, Tree } from './arena.ts';
import { runFoot } from './lean.ts';
import { litMaterial } from './lighting.ts';
import { NEON } from './neonlook.ts';
import type { Level } from './quality.ts';
import { builtOf, middleOf, ruin, thingOf, TREE_LEAN, unpackIds, unpackSinged, yawOf } from './smash.ts';
import type { State } from './shared.ts';
import { STUMP } from './world.ts';
import type { World } from './world.ts';

/**
 * Draws trees and smaller things breaking when a rocket destroys them (see smash.ts for what goes, and when). Whatever's gone is
 * taken off the drawn map the moment the server says so, which only moves a few numbers about (`World.remove`). Trees tip over first,
 * away from the blast. Then the pieces fly, and a tree leaves a stump. None of it is solid, and none of it hurts anyone.
 *
 * All the pieces are one draw, and so are all the stumps. Both are made with the map, with room for everything, so a rocket makes nothing new.
 */

// Change these to tune it.
/** How many pieces something bursts into: small things, and a tree or a shed. */
export const PIECES_AT: Record<Level, { small: number; big: number }> = { low: { small: 5, big: 10 }, medium: { small: 10, big: 20 }, high: { small: 16, big: 32 } };
/** How many there can be at once. Past it, the oldest make way. */
export const PIECES_MOST = 360;
/** How long a piece lasts, in seconds, at least and how much more at most, and the share of that it spends shrinking away. */
const PIECE_LASTS = [1.6, 1.1] as const;
const PIECE_FADES = 0.25;
/** How long a tree of size 1 takes to come down, in seconds, and how long any takes to start leaning. */
export const FALL_SECONDS = 1.1;
export const LEAN_SECONDS = 0.45;
/** A falling tree stops this much short of flat along the ground, in radians: its leaves get there first. */
const FALL_SHORT = 0.16;
/** How much of a tree could catch on a wall as it falls, up from its foot, for its size. */
const FALL_LONG = 5;

type Stuff = 'plank' | 'board' | 'bark' | 'leaves' | 'metal' | 'slate' | 'pot';
/** What each is like: the colors it comes in, how long, thick and wide a piece is in units, and how fast it falls. */
const STUFF: Record<Stuff, { colors: readonly number[]; size: readonly [number, number, number]; falls: number; light?: number }> = {
  plank: { colors: [0xc79a62, 0xa87c4a, 0xd8b27c], size: [0.72, 0.07, 0.2], falls: 17 },
  board: { colors: [0xefe9dc, 0xd9d2c2, 0xcfc4ad], size: [0.8, 0.06, 0.13], falls: 17 },
  bark: { colors: [0x6e4a2e, 0x8a6a4e, 0xc19a66], size: [0.55, 0.17, 0.2], falls: 18 },
  leaves: { colors: [0x4f9a3f, 0x3f7d3a, 0x2f6b3a, 0x6fae48], size: [0.34, 0.03, 0.24], falls: 5.5, light: 0.6 },
  metal: { colors: [0x8a8f96, 0x667277, 0x94a2a7], size: [0.4, 0.05, 0.28], falls: 18 },
  slate: { colors: [0x5a5f66, 0x6d7279], size: [0.8, 0.05, 0.5], falls: 18 },
  pot: { colors: [0xd8382f, 0x2f6fb5, 0xf3d6bd, 0xf4f1ea], size: [0.16, 0.06, 0.13], falls: 18 },
};
const MADE_OF: Partial<Record<Look, readonly Stuff[]>> = {
  crate: ['plank'], fence: ['board'], hedge: ['leaves', 'leaves', 'bark'], bench: ['plank', 'plank', 'metal'], shed: ['plank', 'plank', 'slate'], log: ['bark'],
};

interface Piece { at: THREE.Vector3; speed: THREE.Vector3; turn: THREE.Euler; spin: [number, number]; size: readonly [number, number, number]; falls: number; floor: number; left: number; lasts: number; color: THREE.Color }
/** A tree on its way over: from one angle to another, toward `way`. Once it's down it breaks up, or if it's only leaning it stays. */
interface Falling { index: number; tree: Tree; way: number; from: number; to: number; time: number; lasts: number; breaks: boolean }

/** What's another color on Neon: its crates and its palms. */
const NEON_STUFF: Partial<Record<Stuff, readonly number[]>> = { plank: [0x6d5ba6, 0x584a8c, 0xff9a3c], leaves: [...NEON.leaves, 0xc2468a], bark: [0x4a3d72, 0x372c58, 0x6a5a9a] };

/** What a state's news sounds like: where things broke, and where trees started to fall. */
export interface Heard { breaks: [x: number, z: number][]; falls: [x: number, z: number][] }

export interface Rubble {
  /**
   * Brings the map up to date with a state: takes what's gone out of `arena`, and off the drawn map. What's new since last time
   * breaks where you can see it. The first time there's nothing to compare with, so someone who comes back just sees the map as it is.
   * `changed` is what's just gone, for anything else that draws the map.
   */
  show(state: Pick<State, 'smashed' | 'singed' | 'booms'>, arena: Arena, world: World): { changed: readonly number[]; heard: Heard };
  setLevel(level: Level): void;
  update(dt: number): void;
  /** What's drawn now, for the tests and for measuring. */
  counts(): { pieces: number; stumps: number; falling: number; draws: number };
  pieces: THREE.InstancedMesh;
}

/** Drawn with nothing to see for this many frames after they're made, so the graphics card has everything ready before the first rocket. */
const WARM_FRAMES = 3;
/** How much of a stump is in the ground, and its sides. */
const STUMP_DEEP = 0.3;
const STUMP_SIDES = 11;

/** The stump of a tree of size 1: a short flared trunk, splintered where it snapped, and pale inside. */
export function stumpShape(): THREE.BufferGeometry {
  const at: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const face = (spots: readonly (readonly [number, number, number])[], tone: number, shade: number) => {
    color.set(tone).multiplyScalar(shade);
    for (const spot of spots) {
      at.push(...spot);
      colors.push(color.r, color.g, color.b);
    }
  };
  /** How far up it's snapped off, each way round: low, with a few tall splinters. */
  const snapped = (i: number) => STUMP + [0.02, 0.2, -0.04, 0.09, 0.3, 0.03, -0.06, 0.15, 0.01, 0.24, -0.03][i % STUMP_SIDES]!;
  const ring = (i: number, r: number, y: number) => [Math.sin((i / STUMP_SIDES) * Math.PI * 2) * r, y, Math.cos((i / STUMP_SIDES) * Math.PI * 2) * r] as const;
  for (let i = 0; i < STUMP_SIDES; i++) {
    const shade = 0.8 + ((i * 37) % 10) / 30;
    const [flare, middle] = [0.53 + (i % 3) * 0.05, 0.43];
    const [flareNext, j] = [0.53 + (((i + 1) % STUMP_SIDES) % 3) * 0.05, (i + 1) % STUMP_SIDES];
    const [a, b, c, d] = [ring(i, flare, -STUMP_DEEP), ring(j, flareNext, -STUMP_DEEP), ring(j, middle, 0.13), ring(i, middle, 0.13)];
    const [e, f] = [ring(j, 0.4, snapped(j)), ring(i, 0.4, snapped(i))];
    face([a, b, c, a, c, d], 0x7a5c42, shade);
    face([d, c, e, d, e, f], 0x7a5c42, shade * 0.92);
    // Inside, down to its heart.
    face([f, e, [0, STUMP - 0.1, 0]], 0xd9b585, 0.75 + ((i * 53) % 10) / 30);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();
  return shape;
}

/** How far over a leaning tree is, in radians. */
const LEANS = Math.atan(TREE_LEAN);
const ball = () => (Math.random() - 0.5) * 2;
const NOTHING: Heard = { breaks: [], falls: [] };

export function createRubble(scene: THREE.Object3D, first: Level): Rubble {
  let level = first;
  const place = new THREE.Object3D();
  const pieces = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), litMaterial({ roughness: 0.9 }), PIECES_MOST);
  pieces.name = 'rubble';
  pieces.setColorAt(0, new THREE.Color());
  for (const list of [pieces.instanceMatrix, pieces.instanceColor!]) list.setUsage(THREE.DynamicDrawUsage);
  // They're wherever something broke, and it's only one draw.
  pieces.frustumCulled = false;
  pieces.castShadow = false;
  pieces.receiveShadow = true;
  scene.add(pieces);

  let on: { arena: Arena; world: World; stumps: THREE.InstancedMesh | null } | null = null;
  let flying: Piece[] = [];
  let falling: Falling[] = [];
  let [smashed, singed] = ['', ''];
  let gone = new Set<number>();
  let leaning = new Map<number, number>();
  let warm = WARM_FRAMES;
  let stumpCount = 0;

  /** One piece of `stuff`, flying out from `from`. */
  function toss(stuff: Stuff, from: THREE.Vector3, out: THREE.Vector3, floor: number, big = 1) {
    const { size, falls, light = 1 } = STUFF[stuff];
    const colors = (on?.arena.kind === 'neon' && NEON_STUFF[stuff]) || STUFF[stuff].colors;
    const much = big * (0.6 + Math.random() * 0.7);
    const lasts = PIECE_LASTS[0] + Math.random() * PIECE_LASTS[1];
    flying.push({
      at: from, speed: out.multiplyScalar(light), turn: new THREE.Euler(ball() * 3, ball() * 3, ball() * 3), spin: [ball() * 11, ball() * 11],
      size: [size[0] * much, size[1] * much, size[2] * much], falls, floor: floor + size[1] * much * 0.6, left: lasts, lasts,
      color: new THREE.Color(colors[Math.floor(Math.random() * colors.length)]!).multiplyScalar(0.85 + Math.random() * 0.25),
    });
  }
  /** Bursts something that isn't a tree, from all through where it was, away from the blast. Returns where that was. */
  function shatter(arena: Arena, id: number, blast: { x: number; z: number } | null): [number, number] {
    const { kind, index } = thingOf(arena, id);
    const counts = PIECES_AT[level];
    const box = kind === 'box' ? builtOf(arena).boxes[index]! : null;
    const middle = middleOf(arena, id);
    const stuff = box ? MADE_OF[box.look]! : ([kind === 'bush' ? 'leaves' : kind === 'trashcan' ? 'metal' : 'pot'] as const);
    const count = box?.look === 'shed' ? counts.big : counts.small;
    const [ax, az] = blast ? [middle.x - blast.x, middle.z - blast.z] : [0, 0];
    const away = Math.hypot(ax, az) || 1;
    const foot = box ? 0 : groundAt(arena, middle.x, middle.z);
    // It all comes down on much the same spot, so that's only looked up once for small things.
    const below = floorAt(arena, middle.x, middle.z, (box ? box.h : foot) + 0.5);
    for (let i = 0; i < count; i++) {
      const at = new THREE.Vector3();
      if (box) {
        const [u, v, w] = [Math.random(), Math.random(), Math.random()];
        at.set(box.x0 + (box.x1 - box.x0) * u, 0, box.z0 + (box.z1 - box.z0) * w);
        const low = box.run ? runFoot(box, box.run, at.x, at.z) : box.y ?? 0;
        at.y = low + (box.run ? box.run.tall : box.h - low) * v;
      } else at.set(middle.x + ball() * 0.35, foot + Math.random() * 0.9, middle.z + ball() * 0.35);
      const out = new THREE.Vector3((ax / away) * 3 + ball() * 2.6, 2.5 + Math.random() * 4, (az / away) * 3 + ball() * 2.6);
      const floor = box && Math.max(box.x1 - box.x0, box.z1 - box.z0) > 2 ? groundAt(arena, at.x + out.x * 0.4, at.z + out.z * 0.4) : below;
      toss(stuff[i % stuff.length]!, at, out, floor);
    }
    return [middle.x, middle.z];
  }
  /** Breaks up a tree that's come down: wood and leaves, all along where it's lying. */
  function breakUp(arena: Arena, { tree, way, to }: Falling) {
    const count = PIECES_AT[level].big;
    const [sin, cos, across] = [Math.sin(way), Math.cos(way), Math.sin(to)];
    for (let i = 0; i < count; i++) {
      const leafy = i % 3 !== 0;
      const along = (leafy ? 2.2 + Math.random() * 4 : 0.4 + Math.random() * 4.5) * tree.size;
      const wide = (leafy ? 1.3 : 0.2) * tree.size;
      const at = new THREE.Vector3(tree.x + sin * along * across + ball() * wide, tree.y + along * Math.cos(to) + Math.random() * wide + 0.3, tree.z + cos * along * across + ball() * wide);
      const floor = groundAt(arena, at.x, at.z);
      at.y = Math.max(at.y, floor + 0.15);
      toss(leafy ? 'leaves' : 'bark', at, new THREE.Vector3(ball() * 2.4 + sin, 1.5 + Math.random() * 3, ball() * 2.4 + cos), floor, leafy ? 1.5 : 1.4);
    }
  }
  /** How far over a tree gets, falling this way: flat along the ground, or until it's leaning on a wall. */
  function restsAt(arena: Arena, tree: Tree, way: number, from: number): number {
    const long = FALL_LONG * tree.size;
    const [sin, cos] = [Math.sin(way), Math.cos(way)];
    const drop = tree.y - groundAt(arena, tree.x + sin * long, tree.z + cos * long);
    const flat = Math.min(2.1, Math.max(0.9, Math.PI / 2 - FALL_SHORT + Math.atan2(drop, long)));
    const near = arena.boxes.filter((b) => b.h - tree.y > 2 && b.x0 < tree.x + long && b.x1 > tree.x - long && b.z0 < tree.z + long && b.z1 > tree.z - long);
    if (near.length === 0) return flat;
    const walls: Arena = { ...arena, boxes: near, trees: [], hills: [] };
    for (let to = from + 0.1; to < flat; to += 0.1) {
      const [out, up] = [Math.sin(to), Math.cos(to)];
      if (rayHit(walls, tree.x, tree.y + 0.5, tree.z, sin * out, up, cos * out, long, false) < long) return to;
    }
    return flat;
  }
  function stump(index: number) {
    const { stumps, world } = on!;
    if (!stumps) return;
    stumps.setMatrixAt(stumpCount, world.treeSpot(index));
    stumps.instanceMatrix.addUpdateRange(stumpCount * 16, 16);
    stumps.instanceMatrix.needsUpdate = true;
    stumpCount++;
  }

  return {
    pieces,
    show(state, arena, world) {
      const fresh = on?.arena !== arena;
      if (fresh) {
        if (on?.stumps) {
          scene.remove(on.stumps);
          on.stumps.geometry.dispose();
          (on.stumps.material as THREE.Material).dispose();
          on.stumps.dispose();
        }
        const { trees } = builtOf(arena);
        const stumps = trees.length > 0
          ? new THREE.InstancedMesh(stumpShape(), litMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), trees.length) : null;
        if (stumps) {
          stumps.name = 'stumps';
          stumps.frustumCulled = false;
          stumps.receiveShadow = true;
          // One with no size, until there's a real one.
          stumps.setMatrixAt(0, place.matrix.makeScale(0, 0, 0));
          scene.add(stumps);
        }
        on = { arena, world, stumps };
        stumpCount = 0;
        [smashed, singed, gone, leaning, flying, falling, warm] = ['', '', new Set(), new Map(), [], [], WARM_FRAMES];
      }
      if (state.smashed === smashed && state.singed === singed) return { changed: [], heard: NOTHING };
      [smashed, singed] = [state.smashed, state.singed];
      const [nowGone, nowLeaning] = [unpackIds(smashed), unpackSinged(singed)];
      // First of all, so everything that asks about the map from here on has it right.
      ruin(arena, nowGone, nowLeaning);

      const changed = nowGone.filter((id) => !gone.has(id));
      const heard: Heard = { breaks: [], falls: [] };
      const treesFrom = builtOf(arena).boxes.length;
      const blasts = state.booms.filter(([, , , by]) => by !== 'pirates');
      /** The blast nearest to somewhere. */
      const blastBy = (x: number, z: number) => blasts.reduce<{ x: number; z: number } | null>((best, [bx, , bz]) => (
        !best || Math.hypot(bx - x, bz - z) < Math.hypot(best.x - x, best.z - z) ? { x: bx, z: bz } : best), null);
      for (const id of changed) {
        gone.add(id);
        const { kind, index } = thingOf(arena, id);
        if (kind !== 'tree') {
          world.remove(id);
          const { x, z } = middleOf(arena, id);
          if (!fresh) heard.breaks.push(shatter(arena, id, blastBy(x, z)));
          continue;
        }
        const tree = builtOf(arena).trees[index]!;
        const was = falling.find((f) => f.index === index);
        falling = falling.filter((f) => f.index !== index);
        stump(index);
        if (fresh) {
          world.setTree(index, null);
          continue;
        }
        const blast = blastBy(tree.x, tree.z);
        const leant = leaning.get(id);
        const way = blast ? Math.atan2(tree.x - blast.x, tree.z - blast.z) : leant ?? tree.x + tree.z;
        // One that's leaning another way already swings round as it goes, which is too quick to see.
        const from = leant === undefined ? 0 : Math.max(0, LEANS * Math.cos(way - leant)) * (was ? Math.min(1, was.time / was.lasts) : 1);
        falling.push({ index, tree, way, from, to: restsAt(arena, tree, way, from), time: 0, lasts: FALL_SECONDS * Math.sqrt(tree.size), breaks: true });
        heard.falls.push([tree.x, tree.z]);
        // A few splinters where it snaps.
        for (let i = 0; i < PIECES_AT[level].small / 2; i++) {
          toss('bark', new THREE.Vector3(tree.x, tree.y + STUMP * tree.size, tree.z), new THREE.Vector3(Math.sin(way) * 3 + ball() * 2.5, 2 + Math.random() * 3, Math.cos(way) * 3 + ball() * 2.5), groundAt(arena, tree.x, tree.z), 0.7);
        }
      }
      for (const [id, turn] of nowLeaning) {
        if (leaning.has(id)) continue;
        const [index, way] = [id - treesFrom, yawOf(turn)];
        const tree = builtOf(arena).trees[index]!;
        if (fresh) world.setTree(index, { way, angle: LEANS });
        else {
          falling.push({ index, tree, way, from: 0, to: LEANS, time: 0, lasts: LEAN_SECONDS, breaks: false });
          heard.breaks.push([tree.x, tree.z]);
          for (let i = 0; i < PIECES_AT[level].small; i++) {
            toss(i % 3 ? 'leaves' : 'bark', new THREE.Vector3(tree.x + ball(), tree.y + (1 + Math.random() * 4) * tree.size, tree.z + ball()), new THREE.Vector3(Math.sin(way) * 2 + ball() * 2, Math.random() * 3, Math.cos(way) * 2 + ball() * 2), groundAt(arena, tree.x, tree.z));
          }
        }
      }
      leaning = new Map(nowLeaning.map(([id, turn]) => [id, yawOf(turn)]));
      if (flying.length > PIECES_MOST) flying = flying.slice(-PIECES_MOST);
      return { changed, heard };
    },
    setLevel(next) {
      level = next;
      warm = WARM_FRAMES;
    },
    update(dt) {
      if (on) for (const f of falling) {
        f.time += dt;
        const t = Math.min(1, f.time / f.lasts);
        // It goes slowly and then all at once. One that only leans gives, and creaks back a little.
        const over = f.breaks ? t ** 2.4 : 1 - Math.exp(-5 * t) * Math.cos(t * 9) * (1 - t);
        if (t < 1 || !f.breaks) on.world.setTree(f.index, { way: f.way, angle: f.from + (f.to - f.from) * over });
        else {
          on.world.setTree(f.index, null);
          breakUp(on.arena, f);
        }
      }
      falling = falling.filter((f) => f.time < f.lasts);
      if (flying.length > PIECES_MOST) flying = flying.slice(-PIECES_MOST);

      flying = flying.filter((p) => (p.left -= dt) > 0);
      flying.forEach((p, i) => {
        p.speed.y -= p.falls * dt;
        p.at.addScaledVector(p.speed, dt);
        if (p.at.y < p.floor && p.speed.y < 0) {
          // It lands, flat, and stays there.
          p.at.y = p.floor;
          p.speed.set(0, 0, 0);
          p.spin = [0, 0];
          p.turn.x = p.turn.z = 0;
        }
        p.turn.x += p.spin[0] * dt;
        p.turn.y += p.spin[1] * dt;
        place.position.copy(p.at);
        place.rotation.copy(p.turn);
        place.scale.set(...p.size).multiplyScalar(Math.min(1, p.left / (p.lasts * PIECE_FADES)));
        place.updateMatrix();
        pieces.setMatrixAt(i, place.matrix);
        pieces.setColorAt(i, p.color);
      });
      pieces.count = Math.max(flying.length, warm > 0 ? 1 : 0);
      if (flying.length === 0 && warm > 0) pieces.setMatrixAt(0, place.matrix.makeScale(0, 0, 0));
      if (pieces.count > 0) {
        for (const list of [pieces.instanceMatrix, pieces.instanceColor!]) {
          list.clearUpdateRanges();
          list.addUpdateRange(0, pieces.count * list.itemSize);
          list.needsUpdate = true;
        }
      }
      pieces.visible = pieces.count > 0;
      if (on?.stumps) {
        on.stumps.count = Math.max(stumpCount, warm > 0 ? 1 : 0);
        on.stumps.visible = on.stumps.count > 0;
      }
      if (warm > 0) warm--;
    },
    counts: () => ({
      pieces: flying.length, stumps: stumpCount, falling: falling.length, draws: (pieces.visible ? 1 : 0) + (on?.stumps?.visible ? 1 : 0),
    }),
  };
}
