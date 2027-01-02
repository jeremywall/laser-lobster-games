import * as THREE from 'three';

export type V = readonly [x: number, y: number, z: number];

/** How a face is colored. The numbers are what the shader in paint.ts reads. */
export const KIND = {
  /** Its lines are the color they were built with. */
  fixed: 0,
  /** Its lines are the player's color. */
  lines: 1,
  /** The same, with the player's color between them too. */
  lit: 2,
  /** All of it glows. */
  glow: 3,
  /** The same, and it gets longer as the engines work harder. */
  flame: 4,
} as const;
export type Kind = keyof typeof KIND;

export interface Face {
  /** What's between the lines. */
  fill: string;
  line?: string;
  kind?: Kind;
  /** Which edges have a glowing line: `edges[i]` is the one from corner `i` to the next. All of them without it. */
  edges?: readonly boolean[];
  /** For a tower's wall: how far along and up each corner is, in windows, and a number of its own. */
  wall?: { at: readonly (readonly [along: number, up: number])[]; seed: number };
}

/** An edge with no line is this far from everywhere. */
const NO_LINE = 1e3;

const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const size = (a: V): number => Math.hypot(...a);

/**
 * Puts flat faces together into one shape, so a whole jet or the whole city is one draw. Each corner knows how far it is
 * from the edges of its triangle, so the shader can draw glowing lines along them with no extra shapes.
 */
export class Build {
  private pos: number[] = [];
  private nor: number[] = [];
  private fill: number[] = [];
  private line: number[] = [];
  private edge: number[] = [];
  private kind: number[] = [];
  private wall: number[] = [];

  /** A flat face with its corners going anticlockwise, seen from outside. */
  face(corners: readonly V[], { fill, line = fill, kind = 'fixed', edges, wall }: Face): this {
    const last = corners.length - 1;
    const [f, l] = [new THREE.Color(fill), new THREE.Color(line)];
    const has = (i: number) => edges?.[i] ?? true;
    for (let i = 1; i < last; i++) {
      const tri = [corners[0]!, corners[i]!, corners[i + 1]!] as const;
      const out = cross(minus(tri[1], tri[0]), minus(tri[2], tri[0]));
      const area = size(out);
      if (area < 1e-9) continue;
      // The edge across from each corner.
      const lined = [has(i), i + 1 === last && has(last), i === 1 && has(0)];
      const high = [0, 1, 2].map((k) => area / size(minus(tri[(k + 1) % 3]!, tri[(k + 2) % 3]!)));
      for (let k = 0; k < 3; k++) {
        this.pos.push(...tri[k]!);
        this.nor.push(out[0] / area, out[1] / area, out[2] / area);
        this.fill.push(f.r, f.g, f.b);
        this.line.push(l.r, l.g, l.b);
        for (let e = 0; e < 3; e++) this.edge.push(!lined[e] ? NO_LINE : e === k ? high[k]! : 0);
        this.kind.push(KIND[kind]);
        const at = wall?.at[k === 0 ? 0 : i + k - 1];
        this.wall.push(at?.[0] ?? 0, at?.[1] ?? 0, wall?.seed ?? -1);
      }
    }
    return this;
  }

  /** Faces between rows of corners: a skin. `along` and `across` say which of the lines along it and round it glow. */
  skin(rings: readonly (readonly V[])[], face: Omit<Face, 'edges'>, along: (corner: number) => boolean = () => true, across: (ring: number) => boolean = () => true): this {
    for (let k = 0; k < rings.length - 1; k++) {
      const [a, b] = [rings[k]!, rings[k + 1]!];
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        this.face([a[i]!, a[j]!, b[j]!, b[i]!], { ...face, edges: [across(k), along(j), across(k + 1), along(i)] });
      }
    }
    return this;
  }

  /** A thin flat plate. `thick` is how thick, and across it. Its edge glows. */
  plate(shape: readonly V[], thick: V, face: Omit<Face, 'edges'>): this {
    const out = cross(minus(shape[1]!, shape[0]!), minus(shape[2]!, shape[0]!));
    const corners = out[0] * thick[0] + out[1] * thick[1] + out[2] * thick[2] < 0 ? [...shape].reverse() : shape;
    const moved = (by: number) => corners.map(([x, y, z]): V => [x + thick[0] * by, y + thick[1] * by, z + thick[2] * by]);
    const [front, back] = [moved(0.5), moved(-0.5)];
    this.face(front, face).face([...back].reverse(), face);
    front.forEach((a, i) => {
      const j = (i + 1) % front.length;
      this.face([back[i]!, back[j]!, front[j]!, a], { fill: face.line ?? face.fill, kind: face.kind === 'lines' ? 'glow' : 'fixed' });
    });
    return this;
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const put = (name: string, all: number[], each: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(all, each));
    put('position', this.pos, 3);
    put('normal', this.nor, 3);
    put('fill', this.fill, 3);
    put('line', this.line, 3);
    put('edge', this.edge, 3);
    put('kind', this.kind, 1);
    if (this.wall.some((w, i) => i % 3 === 2 && w >= 0)) put('wall', this.wall, 3);
    return g;
  }
}

/** The same shape with its corners' normals shared, so its dark edge has no gaps. Flames have none. */
export function rounded(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const [pos, nor, kind] = [shape.getAttribute('position'), shape.getAttribute('normal'), shape.getAttribute('kind')];
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((n) => Math.round(n * 200)).join();
  const one = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) sums.set(key(i), (sums.get(key(i)) ?? new THREE.Vector3()).add(one.fromBufferAttribute(nor, i)));
  const [at, out]: [number[], number[]] = [[], []];
  for (let i = 0; i < pos.count; i++) {
    if (kind.getX(i) === KIND.flame) continue;
    at.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    out.push(...one.copy(sums.get(key(i))!).normalize().toArray());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3));
  return g;
}
