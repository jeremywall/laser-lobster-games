import * as THREE from 'three';
import { HALF } from './arena.ts';
import { squareDetailAt } from './detail.ts';
import type { Detail } from './detail.ts';
import { lightShadow } from './sculpt.ts';

/**
 * The map's high-poly things, a square at a time. The simple map is always there, merged into big
 * chunks (see world.ts). On top of it, the map is cut into smaller squares, and the ones near you
 * draw high-poly things: full in the closest, lighter further out. Some of those take a simple
 * thing's place, so while a square's high-poly things are drawn, its simple ones are left out of
 * their chunk's mesh. Past SQUARE_LIGHTER_RANGE it's the simple map alone, all the way out to the
 * fog, so nothing that stops a shot is ever missing.
 *
 * A square's meshes are made the first time you come near it, so a map doesn't take longer to
 * load. Everything of one kind in a square is one draw: many copies of one shape.
 */

/** How wide a square is: a third of a chunk. */
export const SQUARE = 35;
const ACROSS = Math.ceil((HALF * 2) / SQUARE);
/** From this high up, everything counts as further away, by how much higher you are: from the pigeon it's all the simple map. */
export const HIGH_UP = 12;

/** Which square somewhere is in. Just past the map's edge counts as the nearest one. */
export function squareOf(x: number, z: number): number {
  const cell = (n: number) => Math.max(0, Math.min(ACROSS - 1, Math.floor((n + HALF) / SQUARE)));
  return cell(z) * ACROSS + cell(x);
}

/** Something to draw copies of: its full and lighter shapes, and how. */
export interface Stamp {
  shape: { full: THREE.BufferGeometry; lighter: THREE.BufferGeometry };
  material: THREE.Material;
  /** Its shadow's material, if it sways. */
  shadow?: THREE.Material | null;
  /** Whether it casts a shadow. Trim on a wall doesn't: the wall does. */
  casts: boolean;
}

interface Copies { stamp: Stamp; matrices: number[]; colors: number[]; mesh: THREE.InstancedMesh | null }

/** Shrinks one copy in a list of them to nothing, where it stands. */
export const shrink = (matrices: number[] | THREE.TypedArray, copy: number) => matrices.fill(0, copy * 16, copy * 16 + 12);
/** Takes something off the map for good. */
export type Remove = () => void;

/** A simple mesh with things from several squares in it, that can leave some out. */
type Swap = { squares: Set<number>; show(hidden: (square: number) => boolean): void };

export function createSquares(world: THREE.Object3D) {
  const copies = new Map<number, Map<string, Copies>>();
  const versions: Detail[] = Array.from({ length: ACROSS * ACROSS }, () => 'simple');
  const swaps: Swap[] = [];
  const hidden = (square: number) => square >= 0 && versions[square] !== 'simple';

  function draw(square: number, version: Detail) {
    for (const [name, c] of copies.get(square) ?? []) {
      if (version === 'simple') {
        if (c.mesh) c.mesh.visible = false;
        continue;
      }
      if (!c.mesh) {
        const { shape, material, shadow, casts } = c.stamp;
        const count = c.matrices.length / 16;
        const mesh = (c.mesh = lightShadow(new THREE.InstancedMesh(shape.full, material, 0)));
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(c.matrices), 16);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c.colors), 3);
        mesh.name = name;
        mesh.count = count;
        mesh.castShadow = casts;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        if (shadow) mesh.customDepthMaterial = shadow;
        mesh.computeBoundingSphere();
        // So both get freed with the map (see disposeAll in world.ts).
        mesh.userData.shapes = [shape.full, shape.lighter];
        c.matrices = c.colors = [];
        world.add(mesh);
      }
      c.mesh.geometry = c.stamp.shape[version];
      c.mesh.visible = true;
    }
  }

  return {
    /** Stands a copy here. `name` says which stamp it is, so a square draws all of one kind at once. `square` is the one it goes in, if that isn't where its middle is. */
    stand(name: string, stamp: Stamp, matrix: THREE.Matrix4, color: THREE.Color, square = squareOf(matrix.elements[12]!, matrix.elements[14]!)): Remove {
      let kinds = copies.get(square);
      if (!kinds) copies.set(square, (kinds = new Map()));
      let c = kinds.get(name);
      if (!c) kinds.set(name, (c = { stamp, matrices: [], colors: [], mesh: null }));
      const [all, copy] = [c, c.matrices.length / 16];
      c.matrices.push(...matrix.elements);
      c.colors.push(color.r, color.g, color.b);
      return () => {
        if (!all.mesh) return void shrink(all.matrices, copy);
        const { instanceMatrix } = all.mesh;
        shrink(instanceMatrix.array, copy);
        instanceMatrix.addUpdateRange(copy * 16, 16);
        instanceMatrix.needsUpdate = true;
      };
    },
    /**
     * A merged mesh whose corners belong to these squares in turn: [square, how many corners], with
     * -1 for what's always drawn. Leaving some out only changes the list of corners to draw.
     */
    swapMerged(geometry: THREE.BufferGeometry, runs: readonly (readonly [square: number, corners: number])[]) {
      const squares = new Set(runs.map(([square]) => square).filter((square) => square >= 0));
      if (squares.size === 0) return;
      const total = geometry.getAttribute('position').count;
      const index = total > 65535 ? new Uint32Array(total) : new Uint16Array(total);
      const attribute = new THREE.BufferAttribute(index, 1);
      const show = (skip: (square: number) => boolean) => {
        let [n, at] = [0, 0];
        for (const [square, corners] of runs) {
          if (!skip(square)) for (let i = 0; i < corners; i++) index[n++] = at + i;
          at += corners;
        }
        attribute.needsUpdate = true;
        geometry.setDrawRange(0, n);
      };
      geometry.setIndex(attribute);
      show(() => false);
      swaps.push({ squares, show });
    },
    /** Copies of a simple shape, each in the square it stands in. What it gives back takes one of them away. */
    swapCopies(mesh: THREE.InstancedMesh): (copy: number) => void {
      const matrices = (mesh.instanceMatrix.array as Float32Array).slice();
      const colors = mesh.instanceColor ? (mesh.instanceColor.array as Float32Array).slice() : null;
      const where = Array.from({ length: mesh.count }, (_, i) => squareOf(matrices[i * 16 + 12]!, matrices[i * 16 + 14]!));
      const gone = new Set<number>();
      const swap: Swap = {
        squares: new Set(where),
        show(skip) {
          let n = 0;
          where.forEach((square, i) => {
            if (gone.has(i) || skip(square)) return;
            mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), n * 16);
            if (colors) mesh.instanceColor!.array.set(colors.subarray(i * 3, i * 3 + 3), n * 3);
            n++;
          });
          mesh.count = n;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        },
      };
      swaps.push(swap);
      return (copy) => {
        gone.add(copy);
        swap.show(hidden);
      };
    },
    /** The version somewhere on the map is drawn as now. */
    versionAt: (x: number, z: number): Detail => versions[squareOf(x, z)]!,
    /** Draws the squares round (x, z), `y` up, as this rung of the quality ladder has them. It only does any work when one changes. */
    follow(rung: number, x: number, y: number, z: number) {
      const changed = new Set<number>();
      const up = Math.max(0, y - HIGH_UP);
      for (let square = 0; square < versions.length; square++) {
        const cx = ((square % ACROSS) + 0.5) * SQUARE - HALF;
        const cz = (Math.floor(square / ACROSS) + 0.5) * SQUARE - HALF;
        const away = Math.hypot(Math.max(0, Math.abs(x - cx) - SQUARE / 2), Math.max(0, Math.abs(z - cz) - SQUARE / 2), up);
        const [was, next] = [versions[square]!, squareDetailAt(rung, away, versions[square]!)];
        if (was === next) continue;
        versions[square] = next;
        draw(square, next);
        // Going from full to lighter doesn't change which simple things are out of the way.
        if ((was === 'simple') !== (next === 'simple')) changed.add(square);
      }
      if (changed.size === 0) return;
      for (const swap of swaps) if ([...changed].some((square) => swap.squares.has(square))) swap.show(hidden);
    },
  };
}
export type Squares = ReturnType<typeof createSquares>;
