import * as THREE from 'three';
import { createRibbonPaint, createSparkPaint, SPARK } from './paint.ts';

/** Ribbons and sparks of light. Each kind is one draw, however many there are. */

type Spot = readonly [x: number, y: number, z: number];

/** Corners in a ribbon, at most. */
const POINTS = 26;

interface Point { x: number; y: number; z: number; age: number }

export interface RibbonLook {
  /** Half as wide as it is. */
  wide: number;
  /** Seconds until each bit of it has faded. */
  lasts: number;
  /** How bright it is. */
  alpha: number;
  /** Dark down both sides, to show up on the sun. */
  rim: boolean;
  /** It isn't drawn closer to the camera than this. */
  clear: number;
}

/** A trail behind something. Move it with `to`, and it fades by itself once that stops. */
export class Ribbon {
  readonly color: THREE.Color;
  readonly look: RibbonLook;
  alpha = 1;
  points: Point[] = [];
  private moved = false;

  constructor(color: THREE.Color, look: RibbonLook) {
    this.color = color;
    this.look = look;
  }

  to(x: number, y: number, z: number): void {
    const [head, neck] = [this.points[0], this.points[1]];
    this.moved = true;
    // The first point always stays with whatever's ahead of it, and leaves another behind every so often.
    if (head && neck && neck.age < (this.look.lasts / (POINTS - 3))) Object.assign(head, { x, y, z, age: 0 });
    else this.points.unshift({ x, y, z, age: 0 });
    if (this.points.length > POINTS) this.points.pop();
  }

  /** Call once a frame, after `to`. Returns whether there's anything left of it. */
  fade(dt: number): boolean {
    for (const [i, p] of this.points.entries()) if (i > 0 || !this.moved) p.age += dt;
    this.moved = false;
    while (this.points.length > 0 && this.points.at(-1)!.age > this.look.lasts) this.points.pop();
    return this.points.length > 0;
  }
}

export class Ribbons {
  readonly mesh: THREE.Mesh;
  private all: { name: string; max: number; size: number; data: Float32Array; attribute: THREE.BufferAttribute }[];
  private index: Uint16Array;

  constructor(most: number) {
    const shape = new THREE.BufferGeometry();
    const corners = most * POINTS * 2;
    this.all = ([['position', 3], ['way', 3], ['tint', 4], ['shape', 3]] as const).map(([name, size]) => {
      const data = new Float32Array(corners * size);
      const attribute = new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage);
      shape.setAttribute(name, attribute);
      return { name, max: corners, size, data, attribute };
    });
    this.index = new Uint16Array(most * (POINTS - 1) * 6);
    shape.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    shape.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(shape, createRibbonPaint());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  draw(ribbons: Iterable<Ribbon>): void {
    const [pos, way, tint, form] = this.all.map((a) => a.data) as [Float32Array, Float32Array, Float32Array, Float32Array];
    let [n, k] = [0, 0];
    for (const r of ribbons) {
      const { points, color, look } = r;
      if (points.length < 2 || n + points.length * 2 > this.all[0]!.max) continue;
      points.forEach((p, i) => {
        const [before, after] = [points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!];
        const left = Math.max(0, 1 - p.age / look.lasts);
        for (const side of [-1, 1]) {
          pos.set([p.x, p.y, p.z], n * 3);
          way.set([before.x - after.x, before.y - after.y, before.z - after.z], n * 3);
          tint.set([color.r, color.g, color.b, look.alpha * r.alpha * (look.rim ? Math.min(1, left * 2) : left)], n * 4);
          // Thinner toward its end.
          form.set([side * look.wide * (0.25 + 0.75 * left), look.rim ? 1 : 0, look.clear], n * 3);
          n++;
        }
        if (i === 0) return;
        this.index.set([n - 4, n - 3, n - 2, n - 3, n - 1, n - 2], k);
        k += 6;
      });
    }
    this.mesh.geometry.setDrawRange(0, k);
    this.mesh.visible = k > 0;
    for (const { attribute, size } of this.all) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, n * size);
      attribute.needsUpdate = true;
    }
    const index = this.mesh.geometry.index!;
    index.clearUpdateRanges();
    index.addUpdateRange(0, k);
    index.needsUpdate = true;
  }
}

/** Bolts, sparks and glows: see `SPARK`. Put them all in again every frame. */
export class Sparks {
  readonly mesh: THREE.Mesh;
  private shape = new THREE.InstancedBufferGeometry();
  private most: number;
  private n = 0;
  private all: Record<'a' | 'b' | 'tint' | 'shape', THREE.InstancedBufferAttribute>;

  constructor(most: number) {
    this.most = most;
    // `x` is along it and `y` across it.
    this.shape.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    this.shape.setIndex([0, 1, 2, 0, 2, 3]);
    const put = (name: string, size: number) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage);
      this.shape.setAttribute(name, attribute);
      return attribute;
    };
    this.all = { a: put('a', 3), b: put('b', 3), tint: put('tint', 4), shape: put('shape', 2) };
    this.shape.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.shape, createSparkPaint());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  put(kind: keyof typeof SPARK, a: Spot, b: Spot, color: THREE.Color, wide: number, alpha: number): void {
    if (this.n >= this.most) return;
    const i = this.n++;
    this.all.a.setXYZ(i, ...a);
    this.all.b.setXYZ(i, ...b);
    this.all.tint.setXYZW(i, color.r, color.g, color.b, alpha);
    this.all.shape.setXY(i, wide, SPARK[kind]);
  }

  /** Once they're all in. */
  draw(): void {
    this.shape.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const attribute of Object.values(this.all)) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.n * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    this.n = 0;
  }
}
