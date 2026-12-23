import {
  Color3, Constants, CreateBoxVertexData, CreateCapsuleVertexData, CreateCylinderVertexData, CreateIcoSphereVertexData,
  CreateSphereVertexData, CreateTorusVertexData, DynamicTexture, Material, MaterialPluginBase, Matrix, Mesh, PBRMaterial, Quaternion, Texture, TransformNode, Vector3,
  VertexData,
} from '@babylonjs/core';
import { AbstractMesh as AbstractMeshClass } from '@babylonjs/core';
import type { AbstractMesh, InstancedMesh, Node, Scene } from '@babylonjs/core';

/**
 * Bonk Royale X's building blocks on top of Babylon.js: the scene everything is made in, shapes
 * that can be moved about before they become meshes, materials, and textures drawn on canvases.
 *
 * The scene runs right-handed (see client.ts), so positions, turns and matrices work just as they
 * do in Bonk Royale HD's three.js code: +y up, a camera looks down -z, and faces wind
 * counterclockwise seen from the front.
 */

let current: Scene | null = null;

/** Everything made from now on goes into this scene. Set it before building anything. */
export function setScene(scene: Scene | null): void {
  current = scene;
  sources.clear();
  baked.clear();
  bakery = null;
  paints.clear();
}

export function scene(): Scene {
  if (!current) throw new Error('No scene yet');
  return current;
}

export type ColorLike = number | string;

function hexOf(color: ColorLike): string {
  if (typeof color === 'number') return `#${color.toString(16).padStart(6, '0')}`;
  // '#rgb' and '#rrggbbaa' become '#rrggbb'.
  if (color.length === 4) return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`;
  return color.slice(0, 7);
}

/** A color as it looks on screen. */
export const srgb = (color: ColorLike): Color3 => Color3.FromHexString(hexOf(color));
/** A color as the lighting works with it: what materials and vertex colors want. */
export const lin = (color: ColorLike): Color3 => srgb(color).toLinearSpace();

/** A color from hue, saturation and lightness, all 0 to 1, in linear terms. */
export function hsl(h: number, s: number, l: number): Color3 {
  const k = (n: number) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return new Color3(f(0), f(8), f(4)).toLinearSpace();
}

export type Vec = [number, number, number];

/** A turn made x first, then y, then z, as three.js's default order does. */
export function turnXYZ(x: number, y: number, z: number): Quaternion {
  const m = Matrix.RotationZ(z).multiply(Matrix.RotationY(y)).multiply(Matrix.RotationX(x));
  return Quaternion.FromRotationMatrix(m);
}

/** The faces turned to front, the same way everywhere: counterclockwise, as in three.js. */
export const FRONT = Material.CounterClockWiseSideOrientation;

/**
 * A shape not yet on the graphics card. It can be moved, turned, scaled, painted and merged with
 * others, then made into a mesh. Its faces wind counterclockwise seen from the front.
 */
export class Geo {
  positions: number[];
  indices: number[];
  normals: number[];
  uvs: number[];
  colors: number[] | null;

  constructor(positions: number[], indices: number[], normals: number[], uvs: number[] = [], colors: number[] | null = null) {
    this.positions = positions;
    this.indices = indices;
    this.normals = normals;
    this.uvs = uvs;
    this.colors = colors;
  }

  /** Babylon's own shapes wind the other way, so they're turned round on the way in. */
  static from(data: VertexData): Geo {
    const indices = Array.from(data.indices ?? []);
    for (let t = 0; t < indices.length; t += 3) [indices[t + 1], indices[t + 2]] = [indices[t + 2]!, indices[t + 1]!];
    return new Geo(Array.from(data.positions ?? []), indices, Array.from(data.normals ?? []), Array.from(data.uvs ?? []));
  }

  get count(): number {
    return this.positions.length / 3;
  }

  clone(): Geo {
    return new Geo([...this.positions], [...this.indices], [...this.normals], [...this.uvs], this.colors ? [...this.colors] : null);
  }

  /** Moves, turns and scales every corner. A mirroring matrix turns the faces round so they still face out. */
  apply(m: Matrix): this {
    const normalMatrix = m.clone();
    normalMatrix.setTranslationFromFloats(0, 0, 0);
    normalMatrix.invert().transpose();
    const v = new Vector3();
    const out = new Vector3();
    for (let i = 0; i < this.positions.length; i += 3) {
      v.set(this.positions[i]!, this.positions[i + 1]!, this.positions[i + 2]!);
      Vector3.TransformCoordinatesToRef(v, m, out);
      this.positions[i] = out.x;
      this.positions[i + 1] = out.y;
      this.positions[i + 2] = out.z;
      if (this.normals.length > i) {
        v.set(this.normals[i]!, this.normals[i + 1]!, this.normals[i + 2]!);
        Vector3.TransformNormalToRef(v, normalMatrix, out);
        out.normalize();
        this.normals[i] = out.x;
        this.normals[i + 1] = out.y;
        this.normals[i + 2] = out.z;
      }
    }
    if (m.determinant() < 0) {
      for (let t = 0; t < this.indices.length; t += 3) [this.indices[t + 1], this.indices[t + 2]] = [this.indices[t + 2]!, this.indices[t + 1]!];
    }
    return this;
  }

  translate(x: number, y: number, z: number): this {
    return this.apply(Matrix.Translation(x, y, z));
  }

  rotateX(a: number): this {
    return this.apply(Matrix.RotationX(a));
  }

  rotateY(a: number): this {
    return this.apply(Matrix.RotationY(a));
  }

  rotateZ(a: number): this {
    return this.apply(Matrix.RotationZ(a));
  }

  scale(x: number, y = x, z = x): this {
    return this.apply(Matrix.Scaling(x, y, z));
  }

  /** Sized, turned (x, then y, then z) and moved into place. */
  place(at: Vec, size: Vec, turn: Vec = [0, 0, 0]): this {
    return this.apply(Matrix.Compose(new Vector3(...size), turnXYZ(...turn), new Vector3(...at)));
  }

  /** Repeats a texture `u` times across and `v` times up. */
  repeat(u: number, v = u): this {
    for (let i = 0; i < this.uvs.length; i += 2) {
      this.uvs[i] = this.uvs[i]! * u;
      this.uvs[i + 1] = this.uvs[i + 1]! * v;
    }
    return this;
  }

  /** Every corner one color, in linear terms. */
  paint(color: ColorLike | Color3): this {
    const c = color instanceof Color3 ? color : lin(color);
    this.colors = [];
    for (let i = 0; i < this.count; i++) this.colors.push(c.r, c.g, c.b, 1);
    return this;
  }

  /** Every triangle with its own three corners, so each can have its own color or a flat normal. */
  unindexed(): this {
    const pick = (list: number[], size: number) => this.indices.flatMap((i) => list.slice(i * size, i * size + size));
    this.positions = pick(this.positions, 3);
    this.normals = this.normals.length ? pick(this.normals, 3) : [];
    this.uvs = this.uvs.length ? pick(this.uvs, 2) : [];
    this.colors = this.colors ? pick(this.colors, 4) : null;
    this.indices = Array.from({ length: this.positions.length / 3 }, (_, i) => i);
    return this;
  }

  /** Works the normals out again from the faces: smooth where corners are shared, flat where they aren't. */
  computeNormals(): this {
    const normals: number[] = [];
    VertexData.ComputeNormals(this.positions, this.indices, normals, { useRightHandedSystem: true });
    this.normals = normals;
    return this;
  }

  /** Flat faces, each lit as one piece. */
  flat(): this {
    return this.unindexed().computeNormals();
  }

  /** Changes every corner's position. */
  morph(change: (x: number, y: number, z: number) => Vec): this {
    for (let i = 0; i < this.positions.length; i += 3) {
      const [x, y, z] = change(this.positions[i]!, this.positions[i + 1]!, this.positions[i + 2]!);
      this.positions[i] = x;
      this.positions[i + 1] = y;
      this.positions[i + 2] = z;
    }
    return this;
  }

  /** The middle of its corners' box, on the ground. */
  center(): [number, number] {
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < this.positions.length; i += 3) {
      x0 = Math.min(x0, this.positions[i]!);
      x1 = Math.max(x1, this.positions[i]!);
      z0 = Math.min(z0, this.positions[i + 2]!);
      z1 = Math.max(z1, this.positions[i + 2]!);
    }
    return [(x0 + x1) / 2, (z0 + z1) / 2];
  }

  static merge(list: Geo[]): Geo {
    const out = new Geo([], [], [], [], list.some((g) => g.colors) ? [] : null);
    const withUv = list.every((g) => g.uvs.length > 0);
    for (const g of list) {
      const base = out.count;
      out.positions.push(...g.positions);
      out.normals.push(...g.normals);
      if (withUv) out.uvs.push(...g.uvs);
      if (out.colors) {
        if (g.colors) out.colors.push(...g.colors);
        else for (let i = 0; i < g.count; i++) out.colors.push(1, 1, 1, 1);
      }
      for (const i of g.indices) out.indices.push(base + i);
    }
    return out;
  }

  /** Makes it a mesh. */
  mesh(name: string, material: Material | null, parent: Node | null = null): Mesh {
    const mesh = new Mesh(name, scene());
    const data = new VertexData();
    data.positions = this.positions;
    data.indices = this.indices;
    data.normals = this.normals;
    if (this.uvs.length) data.uvs = this.uvs;
    if (this.colors) data.colors = this.colors;
    data.applyToMesh(mesh, false);
    mesh.material = material;
    mesh.isPickable = false;
    if (parent) mesh.parent = parent;
    return mesh;
  }
}

// --- Shapes ---

export const shapes = {
  sphere: (radius = 1, segments = 16) => Geo.from(CreateSphereVertexData({ diameter: radius * 2, segments })),
  box: (x = 1, y = x, z = x) => Geo.from(CreateBoxVertexData({ width: x, height: y, depth: z })),
  /** Along y, centered on the origin. */
  cylinder: (top: number, bottom: number, height: number, sides = 12, open = false) => Geo.from(CreateCylinderVertexData({
    diameterTop: top * 2, diameterBottom: bottom * 2, height, tessellation: sides, cap: open ? Mesh.NO_CAP : Mesh.CAP_ALL,
  })),
  cone: (radius: number, height: number, sides = 12, open = false) => shapes.cylinder(0, radius, height, sides, open),
  /** A capsule `length` long between the middles of its round ends, so it's `length + 2 * radius` tall in all. */
  capsule: (radius: number, length: number, sides = 12) => Geo.from(CreateCapsuleVertexData({
    radius, height: length + radius * 2, tessellation: sides, subdivisions: 1, capSubdivisions: 6,
  })),
  ico: (radius: number, subdivisions: number, flat = true) => Geo.from(CreateIcoSphereVertexData({ radius, subdivisions, flat })),
  /** A ring as thick as `tube` round y, `radius` from its middle to the middle of the tube. */
  torus: (radius: number, tube: number, sides = 24) => Geo.from(CreateTorusVertexData({ diameter: radius * 2, thickness: tube * 2, tessellation: sides })),
  /** A flat ring lying on the ground, facing up. Its texture runs round it in u and outwards in v. */
  ring: (inner: number, outer: number, around = 32, rings = 1) => {
    const g = new Geo([], [], [], []);
    for (let r = 0; r <= rings; r++) {
      const radius = inner + ((outer - inner) * r) / rings;
      for (let a = 0; a <= around; a++) {
        const angle = (a / around) * Math.PI * 2;
        g.positions.push(Math.cos(angle) * radius, 0, -Math.sin(angle) * radius);
        g.normals.push(0, 1, 0);
        g.uvs.push(a / around, r / rings);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let a = 0; a < around; a++) {
        const i = r * (around + 1) + a;
        const j = i + around + 1;
        g.indices.push(i, j + 1, i + 1, i, j, j + 1);
      }
    }
    return g;
  },
  disc: (radius: number, around = 32) => shapes.ring(0.0001, radius, around),
  /** A flat rectangle facing +z, centered on the origin. */
  plane: (w: number, h: number, wSeg = 1, hSeg = 1) => {
    const g = new Geo([], [], [], []);
    for (let j = 0; j <= hSeg; j++) {
      for (let i = 0; i <= wSeg; i++) {
        g.positions.push(-w / 2 + (w * i) / wSeg, -h / 2 + (h * j) / hSeg, 0);
        g.normals.push(0, 0, 1);
        g.uvs.push(i / wSeg, j / hSeg);
      }
    }
    for (let j = 0; j < hSeg; j++) {
      for (let i = 0; i < wSeg; i++) {
        const a = j * (wSeg + 1) + i;
        const b = a + wSeg + 1;
        g.indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
    return g;
  },
};

// --- Materials ---

/** A matte or shiny surface lit by the sun and the sky. */
export function pbr(name: string, options: {
  color?: ColorLike | Color3; rough?: number; metal?: number; glow?: number; vertexColors?: boolean; alpha?: number; doubleSide?: boolean;
  fog?: boolean; emissive?: ColorLike;
} = {}): PBRMaterial {
  const m = new PBRMaterial(name, scene());
  const c = options.color ?? 0xffffff;
  m.albedoColor = c instanceof Color3 ? c : lin(c);
  m.roughness = options.rough ?? 0.7;
  m.metallic = options.metal ?? 0;
  // The sun, the sky, and the four flashes of light from guns and blasts.
  m.maxSimultaneousLights = 6;
  if (options.glow) m.emissiveColor = m.albedoColor.scale(options.glow);
  if (options.emissive !== undefined) m.emissiveColor = lin(options.emissive);
  if (options.alpha !== undefined && options.alpha < 1) {
    m.alpha = options.alpha;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  }
  if (options.doubleSide) {
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
  }
  if (options.fog === false) m.fogEnabled = false;
  m.sideOrientation = FRONT;
  return m;
}

const paints = new Map<string, PBRMaterial>();
/** Slightly glossy paint, shared between everything of the same color. */
/** What each plain paint is, so parts painted with them can be baked into one mesh, colored by vertex. */
const paintOf = new WeakMap<Material, { color: Color3; rough: number; metal: number }>();

/** The vertex data that says how metallic and how rough each corner of a baked part is. */
const FINISH = 'paintFinish';

/**
 * Takes each corner's metalness and roughness from its vertex data, not the material, so parts
 * in every plain paint can be one mesh with one material.
 */
class Finish extends MaterialPluginBase {
  constructor(material: PBRMaterial) {
    super(material, 'Finish', 210, {}, true, true);
  }

  override getClassName(): string {
    return 'Finish';
  }

  override getAttributes(attributes: string[]): void {
    attributes.push(FINISH);
  }

  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `attribute vec2 ${FINISH};\nvarying vec2 vFinish;`,
        CUSTOM_VERTEX_MAIN_BEGIN: `vFinish = ${FINISH};`,
      };
    }
    // The material's own metalness and roughness are the first two of vReflectivityColor.
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec2 vFinish;',
      '!reflectivityBlock\\(\\s*vReflectivityColor': 'reflectivityBlock(vec4(vFinish, vReflectivityColor.zw)',
    };
  }
}

/**
 * The material every baked part in a plain paint shares, each keeping its color, metalness and
 * roughness in its vertices: a player's arm, sleeve, glove and all, is drawn at once.
 */
function paintedLook(): PBRMaterial {
  let material = paints.get('painted');
  if (!material) {
    material = pbr('painted', { color: 0xffffff });
    new Finish(material);
    material.freeze();
    paints.set('painted', material);
  }
  return material;
}

export function paint(color: ColorLike, rough = 0.7, metal = 0, glow = 0): PBRMaterial {
  const key = `${hexOf(color)}/${rough}/${metal}/${glow}`;
  let material = paints.get(key);
  if (!material) {
    material = pbr(`paint ${key}`, { color, rough, metal, glow });
    // Shared, so nothing ever changes it: frozen, Babylon needn't check it again every frame.
    material.freeze();
    paints.set(key, material);
    if (!glow) paintOf.set(material, { color: lin(color), rough, metal });
  }
  return material;
}

/**
 * Something that shines by itself and isn't lit: lights, beams, flashes and fire. `bright` over 1
 * makes it brighter than white, so it glows.
 */
export function shine(name: string, color: ColorLike | Color3, options: {
  bright?: number; alpha?: number; additive?: boolean; doubleSide?: boolean; fog?: boolean; depthWrite?: boolean; vertexColors?: boolean;
} = {}): PBRMaterial {
  const m = new PBRMaterial(name, scene());
  m.unlit = true;
  m.albedoColor = (color instanceof Color3 ? color : lin(color)).scale(options.bright ?? 1);
  const blended = options.alpha !== undefined || options.additive;
  if (blended) {
    m.alpha = options.alpha ?? 1;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    if (options.additive) m.alphaMode = Constants.ALPHA_ADD;
    if (options.depthWrite !== true) m.disableDepthWrite = true;
  }
  if (options.doubleSide) m.backFaceCulling = false;
  if (options.fog === false) m.fogEnabled = false;
  m.sideOrientation = FRONT;
  return m;
}

// --- Things made of parts ---

/** Marks a mesh as one that casts shadows. The sun's shadow map picks these up every frame. */
export function caster<T extends AbstractMesh>(mesh: T, casts = true): T {
  mesh.metadata = { ...(mesh.metadata ?? {}), caster: casts };
  return mesh;
}
export const casts = (mesh: AbstractMesh): boolean => !!mesh.metadata?.caster;

/**
 * The scene's meshes that pass `test`, for a render target to draw: shadows or a mirror. It's
 * checked again every `every` frames, and only changed when who's in it changes. A render target's
 * own renderListPredicate is run every frame instead, and each mesh it lists marks its materials
 * to be worked out again, which on a laptop took most of each frame. Hidden and switched-off meshes
 * can stay in: they're skipped when drawn.
 */
export function meshList(test: (mesh: AbstractMesh) => boolean, every = 30): AbstractMesh[] {
  const s = scene();
  const list: AbstractMesh[] = [];
  const refresh = () => {
    const want = s.meshes.filter(test);
    if (want.length === list.length && want.every((m, i) => list[i] === m)) return;
    list.length = 0;
    list.push(...want);
  };
  refresh();
  let frame = 0;
  s.onBeforeRenderObservable.add(() => {
    if (++frame % every === 0) refresh();
  });
  return list;
}

/** An empty node to hang parts on and turn them round. */
export function pivot(parent: Node | null, x = 0, y = 0, z = 0, name = 'pivot'): TransformNode {
  const node = new TransformNode(name, scene());
  node.position.set(x, y, z);
  if (parent) node.parent = parent;
  return node;
}

/** Hidden meshes that parts are copies of: one per shape and material, so copies are drawn together. */
const sources = new Map<string, Mesh>();
/** The shape each hidden source mesh was made from, so copies of it can be baked together. */
const shapeOf = new WeakMap<Mesh, Geo>();
const shapeIds = new WeakMap<Geo, number>();
let nextShape = 0;

/** One copy of `shape` in `material`, sized, turned (x, then y, then z) and moved into place. */
export function part(parent: Node, shape: Geo, material: Material, at: Vec, size: Vec, turn: Vec = [0, 0, 0]): InstancedMesh {
  let id = shapeIds.get(shape);
  if (id === undefined) shapeIds.set(shape, (id = nextShape++));
  const key = `${id}/${material.uniqueId}`;
  let source = sources.get(key);
  if (!source) {
    source = shape.mesh(`source ${key}`, material);
    shapeOf.set(source, shape);
    source.isVisible = false;
    source.receiveShadows = true;
    sources.set(key, source);
  }
  const mesh = source.createInstance('part');
  mesh.parent = parent;
  mesh.position.set(...at);
  mesh.scaling.set(...size);
  if (turn[0] && turn[1]) mesh.rotationQuaternion = turnXYZ(...turn);
  else mesh.rotation.set(...turn);
  mesh.isPickable = false;
  return caster(mesh);
}

/** Where a point in `node`'s own space is in the world. */
export function toWorld(node: TransformNode, local: Vector3, out = new Vector3()): Vector3 {
  // Worked out from the top down, so a parent moved this frame is counted.
  const chain: TransformNode[] = [];
  for (let n: Node | null = node; n; n = n.parent) if (n instanceof TransformNode) chain.unshift(n);
  for (const n of chain) n.computeWorldMatrix(true);
  return Vector3.TransformCoordinatesToRef(local, node.getWorldMatrix(), out);
}

/**
 * Makes every part under `root` its own mesh instead of a copy, so it can be drawn in its own
 * rendering group, such as the gun in your hands, which is drawn on top of everything.
 */
export function ownParts(root: TransformNode, group: number): void {
  for (const node of root.getDescendants(false)) {
    if (!(node instanceof Mesh) && 'sourceMesh' in node) {
      const copy = node as InstancedMesh;
      const mesh = copy.sourceMesh.clone('own part', copy.parent, true, false);
      mesh.isVisible = true;
      mesh.position.copyFrom(copy.position);
      mesh.scaling.copyFrom(copy.scaling);
      if (copy.rotationQuaternion) mesh.rotationQuaternion = copy.rotationQuaternion.clone();
      else mesh.rotation.copyFrom(copy.rotation);
      mesh.renderingGroupId = group;
      mesh.metadata = { ...(copy.metadata ?? {}) };
      copy.dispose();
    } else if (node instanceof Mesh) {
      node.renderingGroupId = group;
    }
  }
}

/** Merged meshes already made, by exactly what went into them, so identical pivots share them. */
const baked = new Map<string, Mesh[]>();
/** A hidden node the merged meshes hang on: they're only ever drawn through their copies. */
let bakery: TransformNode | null = null;

/**
 * Merges every part under `root` into one mesh per material, so a model that doesn't move inside
 * itself costs a few meshes instead of dozens: Babylon checks each mesh every frame, which adds up
 * on a laptop. Identical models share the merged meshes, each drawing them through its own cheap
 * copies, so all of them together still cost one draw for each material. Parts under a node in
 * `keep`, and parts marked `moving`, are left as they are. The copies cast shadows if any of
 * their parts did.
 */
export function bake(root: TransformNode, keep: TransformNode[] = []): InstancedMesh[] {
  const kept = (node: Node) => keep.some((k) => node === k || node.isDescendantOf(k));
  // Worked out from the top down, so each part's place counts everything above it.
  const nodes = root.getDescendants(false);
  root.computeWorldMatrix(true);
  for (const node of nodes) if (node instanceof TransformNode) node.computeWorldMatrix(true);
  const into = root.getWorldMatrix().clone().invert();
  const parts: { copy: InstancedMesh; shape: Geo; material: Material; place: Matrix }[] = [];
  for (const node of nodes) {
    if (node instanceof Mesh || !('sourceMesh' in node) || kept(node) || moves(node as InstancedMesh)) continue;
    const copy = node as InstancedMesh;
    const shape = shapeOf.get(copy.sourceMesh);
    const material = copy.sourceMesh.material;
    if (!shape || !material) continue;
    parts.push({ copy, shape, material, place: copy.getWorldMatrix().multiply(into) });
  }
  if (parts.length === 0) return [];
  const key = parts.map(({ copy, shape, material, place }) => `${shapeIds.get(shape)}/${material.uniqueId}/${casts(copy) ? 1 : 0}/${Array.from(place.m, (v) => v.toFixed(4)).join(',')}`).join(';');
  let meshes = baked.get(key);
  if (!meshes) {
    bakery ??= new TransformNode('bakery', scene());
    // Plain paints all share one material, with each part's paint kept in its vertices.
    const groups = new Map<Material, { shapes: Geo[]; finish: number[]; casts: boolean }>();
    for (const { copy, shape, material, place } of parts) {
      const plain = paintOf.get(material);
      const look = plain ? paintedLook() : material;
      const group = groups.get(look) ?? { shapes: [], finish: [], casts: false };
      const placed = shape.clone().apply(place);
      if (plain) {
        group.shapes.push(placed.paint(plain.color));
        for (let i = 0; i < placed.count; i++) group.finish.push(plain.metal, plain.rough);
      } else group.shapes.push(placed);
      group.casts ||= casts(copy);
      groups.set(look, group);
    }
    meshes = [...groups].map(([material, { shapes, finish, casts: shadow }]) => {
      const mesh = Geo.merge(shapes).mesh('baked', material, bakery);
      if (finish.length > 0) mesh.setVerticesData(FINISH, finish, false, 2);
      mesh.isVisible = false;
      mesh.receiveShadows = true;
      return caster(mesh, shadow);
    });
    baked.set(key, meshes);
  }
  for (const { copy } of parts) copy.dispose();
  return meshes.map((mesh) => {
    const copy = mesh.createInstance('baked');
    copy.parent = root;
    copy.isPickable = false;
    return caster(copy, casts(mesh));
  });
}

/**
 * Bakes the parts hanging straight off `root` and off every pivot under it, each into its own
 * pivot, so a model's joints still bend: an arm's parts become one mesh that swings with the arm.
 */
export function bakeEach(root: TransformNode): void {
  const pivots = [root, ...root.getDescendants(false).filter((n): n is TransformNode => n instanceof TransformNode && !(n instanceof AbstractMeshClass))];
  for (const pivot of pivots) {
    bake(pivot, pivot.getChildren((n): n is TransformNode => n instanceof TransformNode && !(n instanceof AbstractMeshClass), true));
  }
}

/** Marks a part that moves by itself, such as a googly eye's pupil, so it isn't baked. */
export function moving<T extends AbstractMesh>(mesh: T): T {
  mesh.metadata = { ...(mesh.metadata ?? {}), moves: true };
  return mesh;
}
const moves = (mesh: AbstractMesh): boolean => !!mesh.metadata?.moves;

/** The first node under `root` with this name. */
export function named(root: TransformNode, name: string): TransformNode {
  const found = root.getDescendants(false, (n) => n.name === name)[0];
  if (!found) throw new Error(`No ${name}`);
  return found as TransformNode;
}

/** Shows or hides a node and everything on it. */
export const show = (node: TransformNode, on: boolean): void => {
  if (node.isEnabled(false) !== on) node.setEnabled(on);
};
export const shown = (node: TransformNode): boolean => node.isEnabled(false);

// --- Textures ---

/** A texture from a canvas, repeating both ways. `color` is false for data, such as normals or roughness. */
export function canvasTexture(source: HTMLCanvasElement, color = true, clamp = false): Texture {
  const t = new DynamicTexture('canvas', source, scene(), true, Texture.TRILINEAR_SAMPLINGMODE);
  t.update(true);
  t.wrapU = t.wrapV = clamp ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 16;
  t.gammaSpace = color;
  return t;
}

/**
 * A normal map worked out from how light and dark a canvas is, standing in for three.js's bump
 * maps: dark lines become grooves and light spots bumps. `strength` is how deep they look.
 */
export function bumpsFrom(source: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const { width: w, height: h } = source;
  const pixels = source.getContext('2d')!.getImageData(0, 0, w, h).data;
  const height = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) height[i] = (pixels[i * 4]! * 0.3 + pixels[i * 4 + 1]! * 0.59 + pixels[i * 4 + 2]! * 0.11) / 255;
  const at = (x: number, y: number) => height[((y + h) % h) * w + ((x + w) % w)]!;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d')!;
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel: how steeply the height changes across and up, from the eight pixels around.
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      // Canvas rows run down, texture v runs up.
      const nx = -dx * strength;
      const ny = dy * strength;
      const length = Math.hypot(nx, ny, 1);
      const i = (y * w + x) * 4;
      image.data[i] = (nx / length * 0.5 + 0.5) * 255;
      image.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      image.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return out;
}

// --- Many copies of one mesh ---

/**
 * Lots of copies of one mesh, each with its own place and maybe color, drawn in one go. Babylon's
 * thin instances: set how many there are, write their matrices, then call `done`.
 */
export class Copies {
  readonly matrices: Float32Array;
  readonly colors: Float32Array | null;
  private shown = 0;

  readonly mesh: Mesh;
  readonly most: number;

  constructor(mesh: Mesh, most: number, withColors = false) {
    this.mesh = mesh;
    this.most = most;
    this.matrices = new Float32Array(16 * Math.max(1, most));
    this.colors = withColors ? new Float32Array(4 * Math.max(1, most)).fill(1) : null;
    mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    if (this.colors) mesh.thinInstanceSetBuffer('color', this.colors, 4, false);
    mesh.thinInstanceCount = 0;
    mesh.isPickable = false;
  }

  /** Copy `i`'s place. */
  set(i: number, m: Matrix): void {
    m.copyToArray(this.matrices, i * 16);
  }

  /** Copy `i`'s color, in linear terms. */
  color(i: number, c: Color3): void {
    if (!this.colors) return;
    this.colors.set([c.r, c.g, c.b, 1], i * 4);
  }

  /** Draws the first `count` copies. `fixed` says they won't move again, so the bounds can be worked out once. */
  done(count: number, fixed = false): void {
    this.shown = Math.min(count, this.most);
    this.mesh.thinInstanceCount = this.shown;
    this.mesh.thinInstanceBufferUpdated('matrix');
    if (this.colors) this.mesh.thinInstanceBufferUpdated('color');
    if (fixed) this.mesh.thinInstanceRefreshBoundingInfo(false);
    else this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.isVisible = this.shown > 0;
  }

  get count(): number {
    return this.shown;
  }
}

/** A place, made of where, which way and how big: three.js's Object3D matrix. `order` 'YXZ' is Babylon's own. */
export function placeAt(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | Vec = 1, order: 'XYZ' | 'YXZ' = 'XYZ'): Matrix {
  const turn = order === 'YXZ' ? Quaternion.RotationYawPitchRoll(ry, rx, rz) : turnXYZ(rx, ry, rz);
  const size = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s);
  return Matrix.Compose(size, turn, new Vector3(x, y, z));
}
