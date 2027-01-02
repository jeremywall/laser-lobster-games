import * as THREE from 'three';

export type V = readonly [number, number, number];

/** How a face is colored. The numbers are what the shader in scene.ts reads. */
export const FINISH = {
  /** Plain color, a little lighter on top. */
  matte: 0,
  /** The same, in the player's color. */
  paint: 1,
  /** Full brightness, for lights and edges. */
  glow: 2,
  /** Full brightness in the player's color. */
  paintGlow: 3,
  /** The floor, with grid lines. */
  grid: 4,
  /** Dark glass, which mirrors the sky at High. */
  glass: 5,
} as const;
export type Finish = keyof typeof FINISH;

/** Parts of a car that move by themselves, or never get dented. */
export const PART = { body: 0, bumper: 1, lamps: 2, driver: 3 } as const;

const raised = (p: V, up: number): V => [p[0], p[1] + up, p[2]];

/** Puts flat-colored shapes together into one mesh, so a whole car or the arena is one draw. */
export class Build {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private fin: number[] = [];
  private prt: number[] = [];
  /** What the next faces belong to (`PART`), and how high up it's hinged. */
  part: readonly [part: number, hinge: number] = [PART.body, 0];

  /** A flat face, its corners counterclockwise seen from the front. */
  face(points: readonly V[], color: string, finish: Finish = 'matte'): this {
    const [a, b, c] = points as [V, V, V];
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    const k = new THREE.Color(color);
    for (let i = 1; i < points.length - 1; i++) {
      for (const p of [a, points[i]!, points[i + 1]!]) {
        this.pos.push(...p);
        this.nor.push(n.x, n.y, n.z);
        this.col.push(k.r, k.g, k.b);
        this.fin.push(FINISH[finish]);
        this.prt.push(...this.part);
      }
    }
    return this;
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, finish: Finish = 'matte'): this {
    return this.prism([[z - d / 2, y - h / 2], [z + d / 2, y - h / 2], [z + d / 2, y + h / 2], [z - d / 2, y + h / 2]], x, w, w, color, finish);
  }

  /**
   * A side view, as [z, y] corners counterclockwise with z to the right, given width along x.
   * It can taper: `wTop` is the width at its highest corner.
   */
  prism(side: readonly (readonly [number, number])[], x: number, w: number, wTop: number, color: string, finish: Finish = 'matte'): this {
    const ys = side.map((p) => p[1]);
    const low = Math.min(...ys);
    const span = Math.max(1e-6, Math.max(...ys) - low);
    const at = ([z, y]: readonly [number, number], s: number): V => [x + (s * (w + (wTop - w) * ((y - low) / span))) / 2, y, z];
    // Seen from -x, z runs to the right.
    this.face(side.map((p) => at(p, -1)), color, finish);
    this.face([...side].reverse().map((p) => at(p, 1)), color, finish);
    side.forEach((p, i) => {
      const q = side[(i + 1) % side.length]!;
      this.face([at(q, -1), at(p, -1), at(p, 1), at(q, 1)], color, finish);
    });
    return this;
  }

  /** An upright drum. It has a top unless `lid` is false. */
  drum(x: number, y: number, z: number, r0: number, r1: number, h: number, sides: number, color: string, finish: Finish = 'matte', lid = true): this {
    const at = (i: number, r: number, up: number): V => [x + Math.cos((i / sides) * Math.PI * 2) * r, y + up, z + Math.sin((i / sides) * Math.PI * 2) * r];
    for (let i = 0; i < sides; i++) this.face([at(i, r0, 0), at(i, r1, h), at(i + 1, r1, h), at(i + 1, r0, 0)], color, finish);
    if (r1 > 0 && lid) this.face(Array.from({ length: sides }, (_, i) => at(sides - i, r1, h)), color, finish);
    return this;
  }

  /** A strip of glowing light from one point to another. */
  strip(a: V, b: V, size: number, color: string, finish: Finish = 'glow'): this {
    const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(along);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().multiplyScalar(size / 2);
    const up = along.clone().cross(side).normalize().multiplyScalar(size / 2);
    const at = (p: V, s: number, u: number): V => [p[0] + side.x * s + up.x * u, p[1] + side.y * s + up.y * u, p[2] + side.z * s + up.z * u];
    const ring: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    ring.forEach(([s, u], i) => {
      const [s2, u2] = ring[(i + 1) % 4]!;
      this.face([at(a, s, u), at(a, s2, u2), at(b, s2, u2), at(b, s, u)], color, finish);
    });
    return this;
  }

  /** A ridge of glowing light along an edge, like a tent: half the faces of a strip. */
  ridge(a: V, b: V, size: number, color: string): this {
    const side = new THREE.Vector3(b[2] - a[2], 0, a[0] - b[0]).normalize().multiplyScalar(size / 2);
    const at = (p: V, s: number, up: number): V => [p[0] + side.x * s, p[1] + up, p[2] + side.z * s];
    const [low, high] = [-size * 0.3, size * 0.6];
    return this.face([at(b, 1, low), at(a, 1, low), raised(a, high), raised(b, high)], color, 'glow').face([at(a, -1, low), at(b, -1, low), raised(b, high), raised(a, high)], color, 'glow');
  }

  /** Turns and moves what's been built so far. */
  place(m: THREE.Matrix4): this {
    const p = new THREE.Vector3();
    const turn = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < this.pos.length; i += 3) {
      p.fromArray(this.pos, i).applyMatrix4(m).toArray(this.pos, i);
      p.fromArray(this.nor, i).applyMatrix3(turn).normalize().toArray(this.nor, i);
    }
    return this;
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('finish', new THREE.Float32BufferAttribute(this.fin, 1));
    g.setAttribute('part', new THREE.Float32BufferAttribute(this.prt, 2));
    return g;
  }
}
