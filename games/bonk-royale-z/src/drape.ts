import * as THREE from 'three';
import { groundAt } from './arena.ts';
import type { Arena } from './arena.ts';
import type { TargetMarker } from './models.ts';
import type { World } from './world.ts';

/**
 * Laying flat things along the hills. A hill is drawn as a mesh, which in a fold between two of its corners is
 * a little above where the ground really is, so whatever lies on the ground has to clear both.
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
      const [i, k] = [Math.floor(((x + width / 2) / width) * widthSegments), Math.floor(((z + height / 2) / height) * heightSegments)];
      return i < 0 || k < 0 || i >= widthSegments || k >= heightSegments ? 0 : square(k * (widthSegments + 1) + i, widthSegments + 1, x, z);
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
  const grounded = y - groundAt(arena, x, z) < 0.3;
  if (grounded && arena.hills.length > 0) marker.lay(x, y, z, (px, pz) => groundAt(arena, px, pz) + (world?.over(px, pz) ?? 0));
  else marker.lay(x, y, z);
}
