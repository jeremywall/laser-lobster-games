import * as THREE from 'three';

/** Ribbons of light behind cars using turbo, one from each side of the tail. They're only for show. All of them are one draw. */

/** How long a bit of ribbon lasts, in seconds, and how often a new one's laid. */
export const TRAIL_LASTS = 0.75;
const EVERY = 0.035;
const MOST = Math.ceil(TRAIL_LASTS / EVERY) + 2;
const CARS = 8;
/** Half as wide as a ribbon is at its widest, how high up, and how far to each side. */
const HALF = 0.17;
const HIGH = 0.72;
const ASIDE = 0.82;
/** Further apart than this, the car's jumped somewhere else. */
const JUMP = 14;
/** How bright they are where they leave the car. */
const BRIGHT = 0.85;

/** Where the car's tail was: its middle, and which way its right was. */
interface Knot { at: THREE.Vector3; right: THREE.Vector3; age: number; last: boolean }

export class Trails {
  readonly mesh: THREE.Mesh;
  private ribbons = new Map<string, { knots: Knot[]; wait: number; color: THREE.Color; on: boolean }>();
  private place: THREE.BufferAttribute;
  private shade: THREE.BufferAttribute;

  constructor() {
    const g = new THREE.BufferGeometry();
    const corners = CARS * 2 * (MOST - 1) * 6;
    this.place = new THREE.BufferAttribute(new Float32Array(corners * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.shade = new THREE.BufferAttribute(new Float32Array(corners * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.place);
    g.setAttribute('shade', this.shade);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 shade; varying vec4 c; void main() { c = shade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      // White hot down the middle, and soft at the edges. c.a goes from -1 to 1 across.
      fragmentShader: /* glsl */ `
        varying vec4 c;
        void main() {
          float inside = 1.0 - abs(c.a);
          float most = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(pow(c.rgb, vec3(0.55)) * smoothstep(0.0, 0.5, inside) + vec3(0.55 * most) * smoothstep(0.55, 1.0, inside), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  /** Call for each car, each frame. `tail` is how far back its tail is. */
  follow(id: string, pose: THREE.Matrix4, tail: number, color: THREE.Color, boosting: boolean, dt: number): void {
    let r = this.ribbons.get(id);
    if (!r) {
      if (!boosting) return;
      this.ribbons.set(id, r = { knots: [], wait: 0, color, on: false });
    }
    const newest = r.knots.at(-1);
    if (!boosting) {
      if (newest) newest.last = true;
      r.on = false;
      return;
    }
    const at = new THREE.Vector3(0, HIGH, tail).applyMatrix4(pose);
    if (newest && !newest.last && newest.at.distanceTo(at) > JUMP) newest.last = true;
    const knot = { at, right: new THREE.Vector3().setFromMatrixColumn(pose, 0), age: 0, last: false };
    r.wait -= dt;
    // The newest one stays on the car until it's time for the next.
    if (r.on && r.wait > 0 && newest && !newest.last) Object.assign(newest, knot);
    else {
      r.knots.push(knot);
      if (r.knots.length > MOST) r.knots.shift();
      r.wait = EVERY;
    }
    r.on = true;
  }

  update(dt: number): void {
    let n = 0;
    const put = (k: Knot, aside: number, edge: number, color: THREE.Color) => {
      const fade = Math.max(0, 1 - k.age / TRAIL_LASTS);
      const x = aside + edge * HALF * (0.35 + 0.65 * fade);
      this.place.setXYZ(n, k.at.x + k.right.x * x, k.at.y + k.right.y * x, k.at.z + k.right.z * x);
      const b = BRIGHT * fade * fade;
      this.shade.setXYZW(n++, color.r * b, color.g * b, color.b * b, edge);
    };
    for (const [id, r] of this.ribbons) {
      for (const k of r.knots) k.age += dt;
      while (r.knots.length > 0 && r.knots[0]!.age > TRAIL_LASTS) r.knots.shift();
      if (r.knots.length === 0) {
        this.ribbons.delete(id);
        continue;
      }
      for (let i = 1; i < r.knots.length; i++) {
        const [a, b] = [r.knots[i - 1]!, r.knots[i]!];
        if (a.last || n + 12 > this.place.count) continue;
        for (const aside of [-ASIDE, ASIDE]) {
          put(a, aside, -1, r.color);
          put(a, aside, 1, r.color);
          put(b, aside, 1, r.color);
          put(a, aside, -1, r.color);
          put(b, aside, 1, r.color);
          put(b, aside, -1, r.color);
        }
      }
    }
    this.mesh.visible = n > 0;
    this.mesh.geometry.setDrawRange(0, n);
    this.place.needsUpdate = this.shade.needsUpdate = true;
  }
}
