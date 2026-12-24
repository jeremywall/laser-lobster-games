import * as THREE from 'three';
import { BALL } from './folds.ts';
import { supplyShape } from './gadgets.ts';
import { dice } from './shapes.ts';
import { CLIP, STICKY } from './supplies.ts';

/** The four folds, each out of a few flat triangles of whatever paper they've picked, with the player's color on it. They face +z. */

type P = readonly [number, number, number];
const PAPER = new THREE.Color(0xfffdf4);

/** Flat triangles with a color each. */
class Sheet {
  private at: number[] = [];
  private colors: number[] = [];
  /** Where each corner is on the picture on the paper: straight down through it, as if it had been laid on top. */
  private spots: number[] = [];
  tri(color: THREE.Color, a: P, b: P, c: P, on: readonly [P, P, P] = [a, b, c]): this {
    for (const [i, p] of [a, b, c].entries()) {
      this.at.push(...p);
      this.colors.push(color.r, color.g, color.b);
      this.spots.push(0.5 + on[i]![0] / 2.7, 0.5 + (on[i]![2] + on[i]![1] * 0.6) / 2.9);
    }
    return this;
  }
  quad(color: THREE.Color, a: P, b: P, c: P, d: P): this { return this.tri(color, a, b, c).tri(color, a, c, d); }
  /** Crumpled this much: every triangle in small pieces, knocked about, sagging toward the wing tips, some in shadow. */
  rumple(level: number, sag: number): this {
    if (level === 0) return this;
    const [at, colors] = [this.at, this.colors];
    [this.at, this.colors, this.spots] = [[], [], []];
    const hash = (n: number) => { const s = Math.sin(n) * 43758.5453; return s - Math.floor(s) - 0.5; };
    // The same corner always goes to the same place, so nothing comes apart.
    const knock = ([x, y, z]: P): P => {
      const key = Math.round(x * 50) * 1.7 + Math.round(y * 50) * 9.1 + Math.round(z * 50) * 3.3;
      const by = 0.11 * level;
      return [x + hash(key) * by * 0.7, y + hash(key + 5) * by * 1.25 - Math.abs(x) ** 1.4 * sag * level, z + hash(key + 9) * by * 0.8];
    };
    const middle = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const cut = (color: THREE.Color, a: P, b: P, c: P, times: number): void => {
      if (times === 0) {
        const dark = 1 - Math.max(0, hash(a[0] * 31 + b[1] * 57 + c[2] * 83)) * 0.24 * level;
        this.tri(color.clone().multiplyScalar(dark), knock(a), knock(b), knock(c), [a, b, c]);
        return;
      }
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      cut(color, a, ab, ca, times - 1);
      cut(color, ab, b, bc, times - 1);
      cut(color, ca, bc, c, times - 1);
      cut(color, ab, bc, ca, times - 1);
    };
    const p = (i: number): P => [at[i]!, at[i + 1]!, at[i + 2]!];
    for (let i = 0; i < at.length; i += 9) cut(new THREE.Color(colors[i]!, colors[i + 1]!, colors[i + 2]!), p(i), p(i + 3), p(i + 6), 2);
    return this;
  }
  shape(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(this.spots, 2));
    shape.computeVertexNormals();
    return shape;
  }
}

/** The same on both sides: `side` flips x. */
const both = (draw: (side: number, m: (p: P) => P) => void) => { for (const side of [-1, 1]) draw(side, ([x, y, z]) => [x * side, y, z]); };

function foldShape(fold: number, main: THREE.Color, crumple = 0): THREE.BufferGeometry {
  const s = new Sheet();
  const pale = PAPER.clone().lerp(main, 0.16);
  const deep = main.clone().multiplyScalar(0.75);
  if (fold === BALL) {
    // Scrunched up: a ball with its corners knocked in and out, and scraps of color showing.
    const random = dice(5);
    const ball = new THREE.IcosahedronGeometry(0.72, 1);
    const at = ball.getAttribute('position');
    const knocked = new Map<string, number>();
    const corner = (i: number): P => {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      const key = `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`;
      const r = knocked.get(key) ?? 0.8 + random() * 0.36;
      knocked.set(key, r);
      return [x * r, y * r, z * r];
    };
    for (let i = 0; i < at.count; i += 3) s.tri(i % 4 === 0 ? main : i % 5 === 0 ? pale.clone().multiplyScalar(0.82) : pale, corner(i), corner(i + 1), corner(i + 2));
    ball.dispose();
    // It can't sag, but it gets dented and scruffy.
    return s.rumple(crumple, 0).shape();
  }
  if (fold === 0) {
    // The Dart: long and thin.
    both((_, m) => {
      s.tri(pale, m([0.04, 0.06, 1.45]), m([0.5, 0.16, -0.95]), m([0.05, 0.05, -0.95]));
      s.tri(main, m([0.04, 0.07, 1.45]), m([0.72, 0.2, -0.95]), m([0.5, 0.165, -0.95]));
      s.tri(deep, m([0.03, 0.05, 1.45]), m([0.05, 0.05, -0.95]), m([0, -0.42, -0.95]));
    });
  } else if (fold === 1) {
    // The Glider: a blunt nose and great wide wings.
    both((_, m) => {
      s.quad(pale, m([0.05, 0.08, 0.95]), m([0.85, 0.18, 0.42]), m([0.85, 0.18, -0.3]), m([0.05, 0.05, -0.55]));
      s.quad(main, m([0.85, 0.18, 0.42]), m([1.32, 0.27, 0.16]), m([1.32, 0.27, -0.32]), m([0.85, 0.18, -0.3]));
      s.tri(main, m([0.05, 0.09, 0.95]), m([0.5, 0.145, 0.69]), m([0.05, 0.075, 0.45]));
      s.quad(deep, m([0.04, 0.05, 0.95]), m([0.04, 0.05, -0.55]), m([0, -0.34, -0.55]), m([0, -0.3, 0.6]));
      s.quad(pale, m([0.05, 0.05, -0.55]), m([0.42, 0.12, -0.95]), m([0.42, 0.12, -1.25]), m([0.03, 0.05, -1.2]));
      s.tri(deep, m([0.02, 0.02, -0.5]), m([0.02, 0.05, -1.2]), m([0, 0.4, -1.25]));
    });
  } else {
    // The Stunt: a short swept wing with its tips turned up.
    both((_, m) => {
      s.tri(pale, m([0.04, 0.06, 1.1]), m([0.78, 0.1, -0.6]), m([0.05, 0.05, -0.78]));
      s.tri(main, m([0.3, 0.075, 0.52]), m([0.98, 0.13, -0.42]), m([0.78, 0.101, -0.6]));
      s.quad(main, m([0.78, 0.1, -0.6]), m([0.98, 0.13, -0.42]), m([1.06, 0.62, -0.78]), m([0.9, 0.62, -0.9]));
      s.tri(deep, m([0.03, 0.05, 1.1]), m([0.05, 0.05, -0.78]), m([0, -0.4, -0.78]));
    });
  }
  return s.rumple(crumple, 0.13).shape();
}

export interface PlanePose {
  dt: number;
  time: number;
  yaw: number;
  pitch: number;
  /** Turning, -1 (left) to 1 (right). */
  turn: number;
  speed: number;
  stalled: boolean;
  /** For people who asked for less motion. */
  still: boolean;
}

/** What's been done to a plane, and what it's holding (an index into SUPPLIES, or null). */
export interface PlaneState { soggy: boolean; /** Soggy with water, not coffee. */ water: boolean; stuck: boolean; heavy: boolean; holds: number | null }

const DRY = new THREE.Color(0xffffff);
const WET = new THREE.Color(0xc49a6c);
const SOAKED = new THREE.Color(0x9fb4d6);

/** `papers` is a picture for each of PAPERS. */
export function createPlane(color: string, number: number, papers: readonly THREE.Texture[]) {
  const main = new THREE.Color(color);
  const root = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, map: papers[0]! });
  const body = new THREE.Mesh(undefined, material);
  body.scale.setScalar(1.15);
  root.add(body);
  // Whatever's stuck on it: a note over the front, a paper clip on the nose, and what it's holding, underneath.
  const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
  const shapes = [0, 1, 2].map(supplyShape);
  const extra = (onto: THREE.Object3D, kind: number, size: number, at: P, tip = 0) => {
    const mesh = new THREE.Mesh(shapes[kind], paint);
    mesh.scale.setScalar(size);
    mesh.position.set(...at);
    mesh.rotation.x = tip;
    mesh.visible = false;
    onto.add(mesh);
    return mesh;
  };
  const note = extra(body, STICKY, 1.15, [0, 0.45, 0.35], -0.9);
  const clip = extra(body, CLIP, 1.1, [0, 0.1, 1.45], 1.4);
  const held = extra(root, STICKY, 0.62, [0, -0.75, -0.2]);
  let [folded, crumpled] = [-1, 0];
  let [lean, spin] = [0, 0];
  return {
    root,
    body,
    fold(which: number, crumple = 0) {
      if (which === folded && crumple === crumpled) return;
      if (which !== folded) body.rotation.set(0, 0, 0);
      [folded, crumpled] = [which, crumple];
      body.geometry.dispose();
      body.geometry = foldShape(which, main, crumple);
    },
    paper(which: number) { material.map = papers[which] ?? papers[0]!; },
    show({ soggy, water, stuck, heavy, holds }: PlaneState, time: number) {
      material.color.copy(soggy ? (water ? SOAKED : WET) : DRY);
      note.visible = stuck;
      clip.visible = heavy;
      held.visible = holds !== null;
      if (holds !== null) held.geometry = shapes[holds]!;
      held.rotation.y = time * 2.4;
    },
    pose({ dt, time, yaw, pitch, turn, speed, stalled, still }: PlanePose) {
      root.rotation.y = yaw;
      if (folded === BALL) {
        spin += speed * dt * 1.25;
        body.rotation.set(spin, 0.4, 0);
        return;
      }
      lean += (turn * 0.85 - lean) * (1 - Math.exp(-dt * 9));
      const shiver = still ? 0 : Math.sin(time * (stalled ? 31 : 13) + number) * (stalled ? 0.12 : 0.025);
      // Positive x tips the nose down.
      body.rotation.set(-pitch, 0, lean + shiver, 'YXZ');
    },
    dispose() {
      body.geometry.dispose();
      material.dispose();
      for (const shape of shapes) shape.dispose();
      paint.dispose();
    },
  };
}
export type PlaneModel = ReturnType<typeof createPlane>;

/** Faint streaks off a plane's wing tips, in its color, so you can see where everyone's been. */
export function createTrail(color: string, points = 20) {
  // Two ribbons, each two edges wide.
  const at = new Float32Array(points * 12);
  const colors = new Float32Array(points * 12);
  const tint = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35);
  const index: number[] = [];
  for (let tip = 0; tip < 2; tip++) {
    for (let i = 0; i < points; i++) {
      // Added on to what's behind it, so black is nothing.
      const fade = (1 - i / (points - 1)) ** 1.4 * 0.8;
      const first = (tip * points + i) * 2;
      for (let k = 0; k < 2; k++) colors.set([tint.r * fade, tint.g * fade, tint.b * fade], (first + k) * 3);
      if (i > 0) index.push(first - 2, first - 1, first, first - 1, first + 1, first);
    }
  }
  const shape = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(at, 3);
  shape.setAttribute('position', position);
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  shape.setIndex(index);
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const spots: { x: number; y: number; z: number; sin: number; cos: number }[] = [];
  let since = 0;
  return {
    mesh,
    clear() {
      spots.length = 0;
      mesh.visible = false;
    },
    /** `span` is how far out its wing tips are. */
    update(dt: number, x: number, y: number, z: number, yaw: number, span: number) {
      const here = { x, y, z, sin: Math.sin(yaw), cos: Math.cos(yaw) };
      since += dt;
      if (spots.length === 0 || since > 0.045) {
        since = 0;
        spots.unshift(here);
        if (spots.length > points) spots.pop();
      } else spots[0] = here;
      for (let tip = 0; tip < 2; tip++) {
        for (let i = 0; i < points; i++) {
          const s = spots[Math.min(i, spots.length - 1)]!;
          const [near, far] = tip ? [span - 0.045, span + 0.045] : [-span - 0.045, -span + 0.045];
          at.set([s.x + s.cos * near, s.y, s.z - s.sin * near, s.x + s.cos * far, s.y, s.z - s.sin * far], (tip * points + i) * 6);
        }
      }
      position.needsUpdate = true;
      mesh.visible = spots.length > 2;
    },
  };
}
