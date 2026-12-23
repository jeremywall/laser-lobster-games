import * as THREE from 'three';
import type { Lamp } from './office.ts';
import { HERE } from './place.ts';
import type { Place } from './place.ts';

/**
 * The office's light is worked out once, when it's built, and painted into the corners of everything. So a room full of desk lamps
 * and moonlight costs nothing to draw, even on a phone. Big surfaces are cut into small squares, so the light has somewhere to land.
 */

export type Vec = readonly [number, number, number];

/** Moonlight comes in through the windows, from up and to one side. */
const MOON = new THREE.Vector3(-0.45, 0.7, -0.55).normalize();
const LAMP_REACH = 31;
/** Nothing's ever blacker than this. */
const NIGHT = { r: 0.17, g: 0.215, b: 0.4 };
const MOONLIGHT = { r: 0.17, g: 0.25, b: 0.5 };
const WARM = { r: 2.3, g: 1.25, b: 0.5 };

/** Squares of moonlight on the floor, under the windows: [x0, x1, z0, z1]. */
export type Patch = readonly [number, number, number, number];

const tint = new THREE.Color();

/** Collects boxes and panels, lights them, and joins them into a few meshes by where they are, so only what's in view is drawn. */
export class Baker {
  private chunks = new Map<string, { at: number[]; colors: number[]; index: number[] }>();
  private readonly patches: readonly Patch[];
  private readonly lamps: readonly Lamp[];
  private place: Place = HERE;
  constructor(lamps: readonly Lamp[] = [], patches: readonly Patch[] = []) {
    this.lamps = lamps;
    this.patches = patches;
  }

  /** Everything from here on is on this area's own plan, and is put wherever the area is. */
  within(place: Place): this {
    this.place = place;
    return this;
  }

  private light(x: number, y: number, z: number, nx: number, ny: number, nz: number): [number, number, number] {
    // Darker low down, where less gets to.
    const low = 0.7 + 0.3 * Math.min(1, y / 6);
    const sky = (0.75 + 0.25 * ny) * low;
    const moon = Math.max(0, nx * MOON.x + ny * MOON.y + nz * MOON.z) * low;
    let [r, g, b] = [NIGHT.r * sky + MOONLIGHT.r * moon, NIGHT.g * sky + MOONLIGHT.g * moon, NIGHT.b * sky + MOONLIGHT.b * moon];
    for (const lamp of this.lamps) {
      const [dx, dy, dz] = [lamp.x - x, lamp.y - y, lamp.z - z];
      const far = Math.hypot(dx, dy, dz);
      if (far > LAMP_REACH * lamp.size) continue;
      const facing = Math.max(0, (dx * nx + dy * ny + dz * nz) / Math.max(1, far));
      const fade = 1 - far / (LAMP_REACH * lamp.size);
      const glow = fade * fade * (0.22 + 0.78 * facing);
      r += WARM.r * glow;
      g += WARM.g * glow;
      b += WARM.b * glow;
    }
    if (ny > 0.9 && y < 0.5) {
      for (const [x0, x1, z0, z1] of this.patches) {
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        r += 0.4;
        g += 0.52;
        b += 0.8;
      }
    }
    return [r, g, b];
  }

  /**
   * A flat panel from a corner along two sides (`one` and `two`). It faces the way `one` turned toward `two` says. With `bright` it glows by itself, that
   * much; otherwise it's lit. `cell` is the biggest its squares can be, and `mottle` makes each a slightly different shade.
   */
  panel(color: THREE.ColorRepresentation, corner: Vec, one: Vec, two: Vec, { bright = 0, cell = 7, mottle = 0 }: { bright?: number; cell?: number; mottle?: number } = {}): this {
    let [from, u, v] = [corner, one, two];
    if (this.place !== HERE) {
      const [p, a, b] = [this.place.spot({ x: from[0], z: from[2] }), this.place.way(u[0], u[2]), this.place.way(v[0], v[2])];
      [from, u, v] = [[p.x, from[1], p.z], [a.x, u[1], a.z], [b.x, v[1], b.z]];
      // The other way round, it would face backward, so it starts from the other corner.
      if (this.place.flip) [from, u] = [[from[0] + u[0], from[1] + u[1], from[2] + u[2]], [-u[0], -u[1], -u[2]]];
    }
    const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)];
    const [nu, nv] = bright > 0 ? [1, 1] : [Math.max(1, Math.ceil(lu / cell)), Math.max(1, Math.ceil(lv / cell))];
    let [nx, ny, nz] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(nx, ny, nz) || 1;
    [nx, ny, nz] = [nx / size, ny / size, nz / size];
    const { r, g, b } = tint.set(color);
    for (let i = 0; i < nu; i++) {
      for (let k = 0; k < nv; k++) {
        const middle = [from[0] + (u[0] * (i + 0.5)) / nu + (v[0] * (k + 0.5)) / nv, from[2] + (u[2] * (i + 0.5)) / nu + (v[2] * (k + 0.5)) / nv];
        const key = `${Math.floor(middle[0]! / 64)},${Math.floor(middle[1]! / 64)}`;
        let chunk = this.chunks.get(key);
        if (!chunk) this.chunks.set(key, chunk = { at: [], colors: [], index: [] });
        const first = chunk.at.length / 3;
        const shade = 1 + mottle * ((((i * 7 + k * 13 + Math.floor(middle[0]! + middle[1]!)) % 5) + 5) % 5 / 2.5 - 0.8);
        for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          const p = [0, 1, 2].map((n) => from[n]! + (u[n]! * (i + s)) / nu + (v[n]! * (k + t)) / nv) as [number, number, number];
          chunk.at.push(...p);
          const [lr, lg, lb] = bright > 0 ? [bright, bright, bright] : this.light(...p, nx, ny, nz);
          chunk.colors.push(r * lr * shade, g * lg * shade, b * lb * shade);
        }
        chunk.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
    return this;
  }

  /** A box by its middle and size, turned by `yaw`. Its bottom's left off, since nobody sees it, unless it's `hung` up. */
  box(color: THREE.ColorRepresentation, [x, y, z]: Vec, [w, h, d]: Vec, { yaw = 0, bright = 0, hung = false, cell }: { yaw?: number; bright?: number; hung?: boolean; cell?: number } = {}): this {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (dx: number, dy: number, dz: number): Vec => [x + dx * cos + dz * sin, y + dy, z - dx * sin + dz * cos];
    const across: Vec = [w * cos, 0, -w * sin];
    const deep: Vec = [d * sin, 0, d * cos];
    const back = (v: Vec): Vec => [-v[0], -v[1], -v[2]];
    const [X, Y, Z] = [w / 2, h / 2, d / 2];
    const how = { bright, ...(cell ? { cell } : {}) };
    this.panel(color, at(-X, -Y, Z), across, [0, h, 0], how);
    this.panel(color, at(X, -Y, -Z), back(across), [0, h, 0], how);
    this.panel(color, at(X, -Y, Z), back(deep), [0, h, 0], how);
    this.panel(color, at(-X, -Y, -Z), deep, [0, h, 0], how);
    this.panel(color, at(-X, Y, Z), across, back(deep), how);
    if (hung) this.panel(color, at(-X, -Y, -Z), across, deep, how);
    return this;
  }

  /** Joins it all up. */
  build(): THREE.Group {
    const group = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const { at, colors, index } of this.chunks.values()) {
      const shape = new THREE.BufferGeometry();
      shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      shape.setIndex(index);
      shape.computeBoundingSphere();
      group.add(new THREE.Mesh(shape, material));
    }
    this.chunks.clear();
    return group;
  }
}
