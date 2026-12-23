import * as THREE from 'three';
import { BALL } from './folds.ts';
import { dice } from './shapes.ts';

/** The four folds, each out of a few flat triangles of paper, with the player's color on it. They face +z. */

type P = readonly [number, number, number];
const PAPER = new THREE.Color(0xfffdf4);

/** Flat triangles with a color each. */
class Sheet {
  private at: number[] = [];
  private colors: number[] = [];
  tri(color: THREE.Color, a: P, b: P, c: P): this {
    for (const p of [a, b, c]) {
      this.at.push(...p);
      this.colors.push(color.r, color.g, color.b);
    }
    return this;
  }
  quad(color: THREE.Color, a: P, b: P, c: P, d: P): this { return this.tri(color, a, b, c).tri(color, a, c, d); }
  shape(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    shape.computeVertexNormals();
    return shape;
  }
}

/** The same on both sides: `side` flips x. */
const both = (draw: (side: number, m: (p: P) => P) => void) => { for (const side of [-1, 1]) draw(side, ([x, y, z]) => [x * side, y, z]); };

function foldShape(fold: number, main: THREE.Color): THREE.BufferGeometry {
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
    return s.shape();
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
  return s.shape();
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

export function createPlane(color: string, number: number) {
  const main = new THREE.Color(color);
  const root = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  const body = new THREE.Mesh(undefined, material);
  body.scale.setScalar(1.15);
  root.add(body);
  let folded = -1;
  let [lean, spin] = [0, 0];
  return {
    root,
    body,
    fold(which: number) {
      if (which === folded) return;
      folded = which;
      body.geometry.dispose();
      body.geometry = foldShape(which, main);
      body.rotation.set(0, 0, 0);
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
