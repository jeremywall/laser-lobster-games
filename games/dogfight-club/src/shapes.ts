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
  /** Its own color, with darker bands by how high it is. */
  rock: 4,
  /** Its own color, and shiny like a toy. The player's color is too, on a plane. */
  gloss: 5,
  /** Its puppy's colors, from breeds.ts. */
  fur: 6,
  muzzle: 7,
} as const;
export type Finish = keyof typeof FINISH;

/** Parts that move by themselves, about a point (`pivot`). How is in the shader in paint.ts. */
export const PARTS = { leftFlap: 1, rightFlap: 2, elevator: 3, rudder: 4, engine: 5, scarf: 6, ear: 7, wave: 8, jaw: 9, wing: 10 } as const;

/** Parts that only some have. From 1 to 6 it's a breed, in the order of `BREEDS`. */
export const ONLY = { beagle: 1, corgi: 2, dalmatian: 3, husky: 4, poodle: 5, pug: 6, floating: 7, hurt: 8 } as const;

interface Put {
  at?: V;
  turn?: Turn;
  size?: V;
  finish?: Finish;
  part?: keyof typeof PARTS;
  pivot?: V;
  only?: keyof typeof ONLY;
  /** Too small to need an outline. */
  fine?: boolean;
  /** Where nobody can see, such as under the ground. Faces that are all in there are left out. */
  hidden?: (p: THREE.Vector3) => boolean;
}

/** Puts colored parts together into one shape, so a whole plane or every island is one draw. */
export class Build {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private fin: number[] = [];
  private par: number[] = [];
  private onl: number[] = [];
  private piv: number[] = [];
  private moves = false;
  /** Which corners are in the outline. */
  private edge: boolean[] = [];

  /** Adds a three.js shape, moved, turned and stretched. */
  add(shape: THREE.BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], finish = 'plain', part, pivot = [0, 0, 0], only, fine = false, hidden }: Put = {}): this {
    if (part || only) this.moves = true;
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), new THREE.Vector3(...size)));
    const k = new THREE.Color(color);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const corner = new THREE.Vector3();
    const middle = new THREE.Vector3();
    /** All three corners of a face are hidden, and so is its middle. */
    const gone = (i: number) => {
      middle.set(0, 0, 0);
      for (let k = i; k < i + 3; k++) {
        if (!hidden!(corner.fromBufferAttribute(pos, k))) return false;
        middle.addScaledVector(corner, 1 / 3);
      }
      return hidden!(middle);
    };
    for (let i = 0; i < pos.count; i++) {
      if (hidden && i % 3 === 0 && gone(i)) {
        i += 2;
        continue;
      }
      this.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.col.push(k.r, k.g, k.b);
      this.fin.push(FINISH[finish]);
      this.par.push(part ? PARTS[part] : 0);
      this.onl.push(only ? ONLY[only] : 0);
      this.piv.push(...pivot);
      this.edge.push(!fine);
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
        this.par.push(0);
        this.onl.push(0);
        this.piv.push(0, 0, 0);
        this.edge.push(true);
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
    g.userData.edge = this.edge;
    if (this.moves) {
      g.setAttribute('part', new THREE.Float32BufferAttribute(this.par, 1));
      g.setAttribute('only', new THREE.Float32BufferAttribute(this.onl, 1));
      g.setAttribute('pivot', new THREE.Float32BufferAttribute(this.piv, 3));
    }
    return g;
  }
}

/** A shape's outline: the same without its fine parts, and with its corners' normals shared so there are no gaps at the edges. */
export function rounded(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const edge = shape.userData.edge as boolean[];
  const g = new THREE.BufferGeometry();
  for (const [name, all] of Object.entries(shape.attributes)) {
    if (name === 'color' || name === 'finish') continue;
    const size = all.itemSize;
    g.setAttribute(name, new THREE.Float32BufferAttribute((all.array as Float32Array).filter((_, i) => edge[Math.floor(i / size)]), size));
  }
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
export function plate(corners: readonly (readonly [number, number])[], thick: number, soft: number, segments = 1): THREE.BufferGeometry {
  const shape = new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: segments, curveSegments: 1 });
  // Lying flat, with what was up now pointing at +z.
  g.rotateX(Math.PI / 2);
  return g;
}
