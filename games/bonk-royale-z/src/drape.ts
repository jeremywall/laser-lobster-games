import * as THREE from 'three';
import { groundAt, PAD_RADIUS, raiseUnder, standAt, upAt } from './arena.ts';
import type { Arena, LootBox, Pad } from './arena.ts';
import { STANDS } from './ground.ts';
import type { GroundItem } from './ground.ts';
import { axesOf, UPRIGHT } from './lean.ts';
import type { Rest, Up } from './lean.ts';
import type { LootBoxModel, TargetMarker } from './models.ts';
import type { World } from './world.ts';

/**
 * Laying flat things along the ground, and standing models on it, as `STANDS` in ground.ts says each does. A hill is drawn as a mesh, which in a fold between two of its corners is
 * a little above where the ground really is, and roads, sidewalks and lawns are a hair above it everywhere (`raiseAt` in arena.ts), so whatever lies on the ground has to clear
 * them all, and whatever stands on it stands on what's drawn there.
 */

/** How high a hilly map's plain ground is drawn anywhere on it. The mesh is a grid or a disc of rings, lying flat round (0, 0) before it was raised. */
export function drawnAt(geometry: THREE.BufferGeometry): (x: number, z: number) => number {
  const position = geometry.getAttribute('position');
  /** The height at (x, z) on the triangle between three of its corners, or null if it's outside it. */
  const within = (a: number, b: number, c: number, x: number, z: number): number | null => {
    const [ax, az, bx, bz, cx, cz] = [position.getX(a), position.getZ(a), position.getX(b), position.getZ(b), position.getX(c), position.getZ(c)];
    const size = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / size;
    const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / size;
    if (!(u >= -1e-4 && v >= -1e-4 && u + v <= 1 + 1e-4)) return null;
    return u * position.getY(a) + v * position.getY(b) + (1 - u - v) * position.getY(c);
  };
  /** Each square of the mesh is two triangles: `a` is its first corner and `across` is how many there are in a row. */
  const square = (a: number, across: number, x: number, z: number) => within(a, a + across, a + 1, x, z) ?? within(a + across, a + across + 1, a + 1, x, z) ?? 0;
  if (geometry instanceof THREE.PlaneGeometry) {
    const { width, height, widthSegments, heightSegments } = geometry.parameters;
    return (x, z) => {
      if (Math.abs(x) > width / 2 || Math.abs(z) > height / 2) return 0;
      const [i, k] = [Math.min(widthSegments - 1, Math.floor(((x + width / 2) / width) * widthSegments)), Math.min(heightSegments - 1, Math.floor(((z + height / 2) / height) * heightSegments))];
      return square(k * (widthSegments + 1) + i, widthSegments + 1, x, z);
    };
  }
  const { innerRadius, outerRadius, thetaSegments, phiSegments } = (geometry as THREE.RingGeometry).parameters;
  const slice = (Math.PI * 2) / thetaSegments;
  return (x, z) => {
    const way = (Math.atan2(-z, x) + Math.PI * 2) % (Math.PI * 2);
    const i = Math.min(thetaSegments - 1, Math.floor(way / slice));
    // Its rings have straight sides, so partway along one they're a bit further in.
    const out = (Math.hypot(x, z) * Math.cos(way - (i + 0.5) * slice)) / Math.cos(slice / 2);
    const k = Math.floor(((out - innerRadius) / (outerRadius - innerRadius)) * phiSegments);
    return k < 0 || k >= phiSegments ? 0 : square(k * (thetaSegments + 1) + i, thetaSegments + 1, x, z);
  };
}

/** Where each marker was laid, and how finely the ground was drawn. */
const laid = new WeakMap<TargetMarker, { x: number; y: number; z: number; arena: Arena; fineness: World['fineness'] }>();

/**
 * Lays a target marker down at (x, y, z): along the ground, or flat if it's up on something. It's fine to call
 * every frame: it only does any work when the marker has moved, or the ground's drawn differently.
 */
export function layDown(marker: TargetMarker, arena: Arena, world: Pick<World, 'over' | 'fineness'> | null, x: number, y: number, z: number): void {
  const fineness = world?.fineness ?? null;
  const was = laid.get(marker);
  if (was && was.x === x && was.y === y && was.z === z && was.arena === arena && was.fineness === fineness) return;
  laid.set(marker, { x, y, z, arena, fineness });
  const grounded = y - groundAt(arena, x, z) < GROUNDED;
  const raise = grounded ? raiseUnder(arena, x - marker.radius, x + marker.radius, z - marker.radius, z + marker.radius)[1] : 0;
  if (grounded && arena.hills.length > 0) marker.lay(x, y, z, (px, pz) => groundAt(arena, px, pz) + (world?.over(px, pz) ?? 0) + raise);
  else marker.lay(x, y + raise, z);
}
/** Anything lower over the ground than this is on it, and not up on something. */
const GROUNDED = 0.3;

export const UP = new THREE.Vector3(0, 1, 0);
/** The turn that tips something upright so it leans this way (see lean.ts). */
export const leaning = (up: Up): THREE.Quaternion => new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...up));

type Ground = Pick<World, 'over'> | null;

/** Turns something that leans this way by `yaw`, about its own way up. */
export function turnOn(thing: THREE.Object3D, { up }: Pick<Rest, 'up'>, yaw: number): void {
  thing.rotation.set(0, yaw, 0);
  if (up !== UPRIGHT) thing.quaternion.premultiply(leaning(up));
}

/** How far something standing on the ground is drawn above where it really is, to be on the road, the sidewalk or the lawn that's drawn there. */
export function raiseFor(arena: Arena, item: GroundItem, x: number, z: number, yaw = 0, size = 0): number {
  const { foot, way } = STANDS[item];
  const [wide, deep] = foot ?? (way === 'upright' ? [size * 2, size * 2] : [size, size]);
  const [sin, cos] = STANDS[item].round ? [0, 1] : [Math.abs(Math.sin(yaw)), Math.abs(Math.cos(yaw))];
  const [dx, dz] = [(wide * cos + deep * sin) / 2, (wide * sin + deep * cos) / 2];
  return raiseUnder(arena, x - dx, x + dx, z - dz, z + dz)[0];
}

/** How this kind of thing is drawn standing on the ground at (x, z). `size` is for what comes in several (see `standAt`). */
export function drawnRest(arena: Arena, item: GroundItem, x: number, z: number, yaw = 0, size = 0): Rest {
  const rest = standAt(arena, item, x, z, yaw, size);
  return { y: rest.y + raiseFor(arena, item, x, z, yaw, size), up: rest.up };
}

/** Stands a model on the ground at (x, z), the way this kind of thing does. */
export function standOn(thing: THREE.Object3D, arena: Arena, item: GroundItem, x: number, z: number, yaw = 0, size = 0): Rest {
  const rest = drawnRest(arena, item, x, z, yaw, size);
  const wide = STANDS[item].foot?.[0] ?? size;
  thing.position.set(x, rest.y, z);
  turnOn(thing, rest, yaw);
  // A beam of light goes straight up whatever it's on, from just far enough down that its foot is in the ground all the way round.
  const beam = thing.getObjectByName('beam');
  if (beam) {
    beam.quaternion.copy(thing.quaternion).invert();
    beam.position.set(0, -Math.sqrt(1 - rest.up[1] ** 2) * (wide / 2), 0).applyQuaternion(beam.quaternion);
  }
  return rest;
}

/** How far a ring from `inner` to `outer` across the middle of something has to be up from its foot, for the ground to cover none of it. */
export function clearOf(arena: Arena, world: Ground, { y, up }: Rest, x: number, z: number, inner: number, outer: number): number {
  const raise = raiseUnder(arena, x - outer, x + outer, z - outer, z + outer)[1];
  if (arena.hills.length === 0) return Math.max(0, raise - y);
  const [ax, , az] = axesOf(up);
  let most = 0;
  for (let i = 0; i < 20; i++) {
    const [sin, cos] = [Math.sin((i / 10) * Math.PI), Math.cos((i / 10) * Math.PI)];
    for (const out of [inner, (inner + outer) / 2, outer]) {
      const [u, w] = [sin * out, cos * out];
      const [px, pz] = [x + ax[0] * u + az[0] * w, z + ax[2] * u + az[2] * w];
      most = Math.max(most, (groundAt(arena, px, pz) + (world?.over(px, pz) ?? 0) + raise - y - ax[1] * u - az[1] * w) * up[1]);
    }
  }
  return most;
}

/** How wide the ring under a pickup is (see createPickup in models.ts), and how far clear of the ground it lies. */
const PICKUP_RING = [0.55, 0.75] as const;
const RING_CLEAR = 0.05;
/** Lays the ring under a pickup along the ground, or along whatever it's up on. The pickup's foot is at (x, y, z). */
export function layRing(pickup: THREE.Object3D, arena: Arena, world: Ground, x: number, y: number, z: number): void {
  const ring = pickup.getObjectByName('ring')!;
  const was = ring.userData.laid as [number, number, number] | undefined;
  if (was && was[0] === x && was[1] === y && was[2] === z) return;
  ring.userData.laid = [x, y, z];
  const grounded = y - groundAt(arena, x, z) < GROUNDED;
  const rest = grounded ? drawnRest(arena, 'pickup', x, z) : { y, up: upAt(arena, x, z, y) };
  turnOn(ring, rest, 0);
  const clear = grounded ? clearOf(arena, world, rest, x, z, ...PICKUP_RING) / rest.up[1] : 0;
  ring.position.y = rest.y + clear + RING_CLEAR - pickup.position.y;
}

/** Stands a loot box on the ground, leaning with its lid, its glow and its ring. */
export function standLoot({ group, near }: LootBoxModel, arena: Arena, world: Ground, { x, z, yaw }: LootBox): void {
  const rest = standOn(group, arena, 'loot', x, z, yaw);
  near.getObjectByName('ring')!.position.y += clearOf(arena, world, rest, x, z, 1.05, 1.3);
}
/** And a bounce pad. */
export function standPad(model: THREE.Object3D, arena: Arena, world: Ground, { x, z }: Pad): void {
  const rest = standOn(model, arena, 'pad', x, z);
  model.getObjectByName('ring')!.position.y += clearOf(arena, world, rest, x, z, PAD_RADIUS + 0.45, PAD_RADIUS + 0.85);
}
