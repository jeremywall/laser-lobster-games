import * as THREE from 'three';
import { VARIETIES, varietiesFor } from './fractal.ts';
import type { TreeKind } from './fractal.ts';
import { treeShapes } from './foliage.ts';
import { treeFades } from './detail.ts';
import type { TreeFades } from './detail.ts';
import { HIGH_UP } from './squares.ts';

/**
 * The high-poly trees near you (their shapes are in foliage.ts). The simple ones are always there, in
 * big chunks (see world.ts), and make way for these. Unlike the map's other things, which go by the
 * square, each tree goes by how far off it is itself.
 *
 * - A forest has a thousand trees but only a few shapes: `VARIETIES` of each kind, grown from the map's
 *   seed. Every tree near you that's the same shape is one draw, wood and leaves together.
 * - Nothing pops: over the last stretch, one version melts into the next, a scatter of pixels at a
 *   time (`fades`). Both are drawn there, each filling in the pixels the other leaves out.
 * - Only the ones the camera sees are drawn, and the rest only cast their shadows.
 */

/** A tree, and how its copy of a shape is placed and colored. `y` is its foot. */
export interface Standing { kind: TreeKind; x: number; y: number; z: number; size: number; matrix: THREE.Matrix4; color: THREE.Color }

/** What the shaders need to fade trees: where you are, and between which distances the full and the lighter version go. */
export interface Fading { eye: { value: THREE.Vector3 }; full: { value: THREE.Vector2 }; lighter: { value: THREE.Vector2 } }
export const createFading = (): Fading => ({
  eye: { value: new THREE.Vector3() }, full: { value: new THREE.Vector2(-2, -1) }, lighter: { value: new THREE.Vector2(-2, -1) },
});
export type TreeVersion = 'full' | 'lighter' | 'simple';

/**
 * Makes a material (or a shadow's) draw only this version's share of the pixels of each tree. It can go on
 * one that has shader changes already. Every pixel of a tree is some version's, and only one's.
 */
export function fades(material: THREE.Material, fading: Fading, version: TreeVersion): void {
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { uTreeEye: fading.eye, uTreeFull: fading.full, uTreeLighter: fading.lighter });
    shader.vertexShader = `uniform vec3 uTreeEye;\nuniform vec2 uTreeFull;\nuniform vec2 uTreeLighter;\nvarying vec2 vTreeShare;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 foot = vec3(0.0);
        #ifdef USE_INSTANCING
          foot = instanceMatrix[3].xyz;
        #endif
        float away = length(vec3(foot.x - uTreeEye.x, uTreeEye.y, foot.z - uTreeEye.z));
        vTreeShare = vec2(1.0 - clamp((away - uTreeFull.x) / (uTreeFull.y - uTreeFull.x), 0.0, 1.0), 1.0 - clamp((away - uTreeLighter.x) / (uTreeLighter.y - uTreeLighter.x), 0.0, 1.0));
      }`)}`;
    shader.fragmentShader = `varying vec2 vTreeShare;\n${shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      {
        // An even scatter of numbers from 0 to 1, different for each pixel.
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        ${version === 'full' ? 'if (grain >= vTreeShare.x) discard;' : version === 'lighter' ? 'if (grain < vTreeShare.x || grain >= vTreeShare.y) discard;' : 'if (grain < vTreeShare.y) discard;'}
      }`)}`;
  };
  material.customProgramCacheKey = () => `${key}/fades ${version}`;
}

/** How big a ball round a tree is, for its size, with room for leaning in the wind: it's this far up, and this wide. */
const BALL = { up: 3.9, r: 5 };

/** The simple trees in one chunk, that can leave some out. */
interface Chunk { mesh: THREE.InstancedMesh; trees: number[]; matrices: Float32Array; colors: Float32Array | null; shown: string }
/** Every copy of one shape. The ones the camera sees come first. */
interface Copies { mesh: THREE.InstancedMesh; drawn: string }

export interface GroveLook { material: THREE.Material; shadow: THREE.Material }

/**
 * `looks` are the full and lighter trees' materials, and `most` how many trees that aren't the map's there can be at once (people in disguise).
 */
export function createGrove(world: THREE.Object3D, seed: number, trees: readonly Standing[], looks: Record<'full' | 'lighter', GroveLook>, fading: Fading, kinds: readonly TreeKind[], most: number) {
  const variety = new Map<Standing, number>();
  const ofKind = (kind: TreeKind) => trees.filter((t) => t.kind === kind);
  for (const kind of kinds) varietiesFor(ofKind(kind)).forEach((v, i) => variety.set(ofKind(kind)[i]!, v));

  const copies = new Map<string, Copies>();
  for (const [n, kind] of kinds.entries()) {
    for (let v = 0; v < VARIETIES; v++) {
      const grown = seed * 97 + n * 31 + v * 7 + 1;
      const shapes = treeShapes(kind, grown);
      const count = trees.filter((t) => t.kind === kind && variety.get(t) === v).length + most;
      for (const version of ['full', 'lighter'] as const) {
        const shape = shapes[version];
        const mesh = new THREE.InstancedMesh(shape, looks[version].material, count);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
        mesh.name = `${kind} tree ${version} ${v}`;
        mesh.customDepthMaterial = looks[version].shadow;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = mesh.visible = mesh.matrixAutoUpdate = false;
        mesh.count = 0;
        const part = shape.userData.shadow as [number, number];
        // Every copy casts a shadow, but only the first few are on the screen.
        let seen = 0;
        mesh.onBeforeShadow = () => {
          seen = mesh.count;
          mesh.count = mesh.userData.all as number;
          shape.setDrawRange(...part);
        };
        mesh.onAfterShadow = () => {
          mesh.count = seen;
          shape.setDrawRange(0, part[0]);
        };
        world.add(mesh);
        copies.set(`${kind}/${version}/${v}`, { mesh, drawn: '' });
      }
    }
  }

  const chunks: Chunk[] = [];
  const number = new Map(trees.map((t, i) => [t, i]));
  /** The ones that have been destroyed. */
  const removed = new Set<number>();
  /** The chunks each one's simple version is in, and its place there. */
  const inChunks = new Map<number, [Chunk, number][]>();
  let props: Standing[] = [];
  let fade: TreeFades = treeFades(0);
  const [view, seen, ball] = [new THREE.Frustum(), new THREE.Matrix4(), new THREE.Sphere()];

  return {
    /** A chunk of simple trees: which ones are in it, in order. */
    leaveOut(mesh: THREE.InstancedMesh, list: readonly Standing[]) {
      const chunk: Chunk = {
        mesh, trees: list.map((t) => number.get(t)!), shown: 'all',
        matrices: (mesh.instanceMatrix.array as Float32Array).slice(), colors: mesh.instanceColor ? (mesh.instanceColor.array as Float32Array).slice() : null,
      };
      chunks.push(chunk);
      chunk.trees.forEach((i, k) => inChunks.set(i, [...(inChunks.get(i) ?? []), [chunk, k]]));
    },
    /** Draws one of the map's trees how it's set now, its `matrix` and `color` having changed, or not at all. It shows from the next `follow`. */
    change(tree: Standing, gone: boolean) {
      const i = number.get(tree)!;
      if (gone) removed.add(i);
      for (const [chunk, k] of inChunks.get(i) ?? []) {
        chunk.matrices.set(tree.matrix.elements, k * 16);
        chunk.colors?.set([tree.color.r, tree.color.g, tree.color.b], k * 3);
        chunk.shown = '?';
      }
      for (const version of ['full', 'lighter'] as const) copies.get(`${tree.kind}/${version}/${variety.get(tree)!}`)!.drawn = '';
    },
    /** Trees that aren't the map's: what people in disguise have turned into. They're a variety that suits the ones round them. */
    setProps(next: readonly Standing[]) {
      for (const p of props) variety.delete(p);
      props = [...next];
      for (const p of props) variety.set(p, varietiesFor([p], ofKind(p.kind).map((t) => ({ x: t.x, z: t.z, variety: variety.get(t)! })))[0]!);
    },
    /** How far off a tree at (x, z) counts as, for someone at (px, py, pz), and whether the simple one is drawn there at all. */
    simpleAt: (away: number): boolean => away > fade.lighter[0] - 0.5,
    /** Draws the trees round (x, z), `y` up, as this rung of the quality ladder has them. With a camera, only the ones it sees. */
    follow(rung: number, x: number, y: number, z: number, camera?: THREE.Camera) {
      fade = treeFades(rung);
      const up = Math.max(0, y - HIGH_UP);
      fading.eye.value.set(x, up, z);
      fading.full.value.set(...fade.full);
      fading.lighter.value.set(...fade.lighter);
      if (camera) {
        camera.updateMatrixWorld();
        view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
      }
      /** The trees each shape has now, on the screen and off it. */
      const now = new Map<string, [number[], number[]]>();
      const every = props.length > 0 ? [...trees, ...props] : trees;
      const gone = new Set<number>();
      for (let i = 0; i < every.length; i++) {
        const t = every[i]!;
        if (removed.has(i)) {
          gone.add(i);
          continue;
        }
        const away = Math.hypot(t.x - x, up, t.z - z);
        if (away >= fade.lighter[1]) continue;
        if (away < fade.lighter[0] - 0.5) gone.add(i);
        const onScreen = !camera || view.intersectsSphere(ball.set(ball.center.set(t.x, t.y + BALL.up * t.size, t.z), BALL.r * t.size));
        for (const version of ['full', 'lighter'] as const) {
          if (version === 'full' ? away >= fade.full[1] : away <= fade.full[0]) continue;
          const key = `${t.kind}/${version}/${variety.get(t)!}`;
          let lists = now.get(key);
          if (!lists) now.set(key, (lists = [[], []]));
          lists[onScreen ? 0 : 1].push(i);
        }
      }
      for (const [key, c] of copies) {
        const [on, off] = now.get(key) ?? [[], []];
        const all = [...on, ...off];
        c.mesh.count = on.length;
        c.mesh.userData.all = all.length;
        c.mesh.visible = all.length > 0;
        const drawn = all.map((i) => (i < trees.length ? i : `${every[i]!.x} ${every[i]!.z}`)).join();
        if (drawn === c.drawn || all.length === 0) continue;
        c.drawn = drawn;
        all.forEach((i, k) => {
          c.mesh.setMatrixAt(k, every[i]!.matrix);
          c.mesh.setColorAt(k, every[i]!.color);
        });
        for (const [attribute, size] of [[c.mesh.instanceMatrix, 16], [c.mesh.instanceColor!, 3]] as const) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, all.length * size);
          attribute.needsUpdate = true;
        }
        // Worked out again if anything asks.
        c.mesh.boundingSphere = c.mesh.boundingBox = null;
      }
      for (const c of chunks) {
        const left = c.trees.map((_, k) => k).filter((k) => !gone.has(c.trees[k]!));
        const shown = left.length === c.trees.length ? 'all' : left.join();
        if (shown === c.shown) continue;
        c.shown = shown;
        left.forEach((k, n) => {
          c.mesh.instanceMatrix.array.set(c.matrices.subarray(k * 16, k * 16 + 16), n * 16);
          if (c.colors) c.mesh.instanceColor!.array.set(c.colors.subarray(k * 3, k * 3 + 3), n * 3);
        });
        c.mesh.count = left.length;
        c.mesh.instanceMatrix.needsUpdate = true;
        if (c.mesh.instanceColor) c.mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
export type Grove = ReturnType<typeof createGrove>;
