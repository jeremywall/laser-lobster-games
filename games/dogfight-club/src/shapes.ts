import * as THREE from 'three';

type V = readonly [number, number, number];
type Turn = readonly [x: number, y: number, z: number];

/** How a part is colored. The numbers are what the shader in paint.ts reads. */
export const FINISH = {
  /** Its own color, in the sun. */
  plain: 0,
  /** The player's color. */
  paint: 1,
  /** Always bright, for flames and foam. */
  bright: 2,
  /** Sand, grass and darker grass, by how high it is. */
  land: 3,
} as const;
export type Finish = keyof typeof FINISH;

/** Puts colored parts together into one shape, so a whole plane or every island is one draw. */
export class Build {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private fin: number[] = [];

  /** Adds a three.js shape, moved, turned and stretched. */
  add(shape: THREE.BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], finish = 'plain' }: { at?: V; turn?: Turn; size?: V; finish?: Finish } = {}): this {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), new THREE.Vector3(...size)));
    const k = new THREE.Color(color);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      this.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.col.push(k.r, k.g, k.b);
      this.fin.push(FINISH[finish]);
    }
    shape.dispose();
    g.dispose();
    return this;
  }

  /** One face, with a normal for each corner. */
  face(points: readonly V[], normals: readonly V[], color: string, finish: Finish = 'plain'): this {
    const k = new THREE.Color(color);
    for (let i = 1; i < points.length - 1; i++) {
      for (const j of [0, i, i + 1]) {
        this.pos.push(...points[j]!);
        this.nor.push(...normals[j]!);
        this.col.push(k.r, k.g, k.b);
        this.fin.push(FINISH[finish]);
      }
    }
    return this;
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('finish', new THREE.Float32BufferAttribute(this.fin, 1));
    return g;
  }
}

/** The same shape with its corners' normals shared, so its outline has no gaps at the edges. */
export function rounded(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = shape.clone();
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const sums = new Map<string, THREE.Vector3>();
  const keys = Array.from({ length: pos.count }, (_, i) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((n) => Math.round(n * 500)).join());
  const one = new THREE.Vector3();
  keys.forEach((key, i) => {
    const sum = sums.get(key) ?? new THREE.Vector3();
    sums.set(key, sum.add(one.fromBufferAttribute(nor, i)));
  });
  keys.forEach((key, i) => {
    one.copy(sums.get(key)!).normalize();
    nor.setXYZ(i, one.x, one.y, one.z);
  });
  return g;
}

export const ball = (r: number, round = 14, tall = 10): THREE.BufferGeometry => new THREE.SphereGeometry(r, round, tall);

/** Skin round a row of ellipses, from the tail to the nose: [z, half width, half height, y]. */
export function skin(rings: readonly (readonly [z: number, w: number, h: number, y?: number])[], round: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (const [z, w, h, y = 0] of rings) {
    for (let i = 0; i < round; i++) pos.push(Math.cos((i / round) * Math.PI * 2) * w, Math.sin((i / round) * Math.PI * 2) * h + y, z);
  }
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < round; i++) {
      const [a, b] = [k * round + i, k * round + ((i + 1) % round)];
      index.push(a, b, a + round, b, b + round, a + round);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A flat shape from [x, z] corners, with some thickness and soft edges. */
export function plate(corners: readonly (readonly [number, number])[], thick: number, soft: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 2, curveSegments: 1 });
  // Lying flat, with what was up now pointing at +z.
  g.rotateX(Math.PI / 2);
  return g;
}
