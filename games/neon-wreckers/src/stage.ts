import * as THREE from 'three';
import { CARS } from './bodies.ts';
import { Pose } from './cars.ts';
import type { Garage } from './cars.ts';
import { Crew } from './crew.ts';
import type { Effects } from './effects.ts';
import { NEON, SUN } from './looks.ts';
import { driverShape } from './models.ts';
import type { Names } from './names.ts';
import { Build } from './shapes.ts';
import type { V } from './shapes.ts';

/** The ending: the top three cars on a neon stage high over the arena, in front of the sun, with their drivers jumping about on top. */

export interface Finisher { id: string; kind: number; score: number; color: THREE.Color }
/** Their place: everyone with the same score has the same one. */
export const placeOf = (scores: readonly number[], score: number) => 1 + scores.filter((s) => s > score).length;

const HEIGHT = 76;
/** How high each place's block is, and how far to the side each spot is: the middle, the left, then the right. */
const STEP = [3.4, 2.2, 1.2] as const;
const SPOTS = [0, -5.8, 5.8] as const;
const BLOCK = { wide: 5, deep: 6.2 } as const;
/** How wide the picture has to be to get all of it in. */
const WIDTH = 19;
const CONFETTI_EVERY = 0.55;

/** Which way it faces: +z points away from the sun. */
const SUN_BEHIND = Math.atan2(-Math.cos(SUN), -Math.sin(SUN));

/** The bars lit for each place's number, like a clock radio's. Each goes across (-1 to 1) and up (-1 to 1). */
const BARS: Record<number, readonly (readonly [number, number, number, number])[]> = {
  1: [[0, -1, 0, 1], [-0.5, 0.65, 0, 1]],
  2: [[-1, 1, 1, 1], [1, 1, 1, 0], [1, 0, -1, 0], [-1, 0, -1, -1], [-1, -1, 1, -1]],
  3: [[-1, 1, 1, 1], [1, 1, 1, -1], [1, 0, -0.6, 0], [-1, -1, 1, -1]],
};
const TRIM = [NEON.orange, NEON.cyan, NEON.magenta] as const;

export class Stage {
  readonly group = new THREE.Group();
  /** From the stage to the world. It faces away from the sun, so the sun's behind it. */
  private frame = new THREE.Matrix4().makeRotationY(SUN_BEHIND).setPosition(0, HEIGHT, 0);
  private cars: { who: Finisher; pose: Pose; top: number }[] = [];
  private drivers: Crew;
  private age = 0;
  private wait = 0;

  constructor(paint: THREE.Material, best: readonly Finisher[]) {
    const b = new Build();
    // The floor, its glowing edge, and a taper underneath.
    b.drum(0, -0.8, 0, 12.6, 13, 0.8, 24, '#1d0f42').drum(0, -0.62, 0, 13.1, 13.1, 0.36, 24, NEON.magenta, 'glow', false);
    b.drum(0, -4, 0, 5, 12.4, 3.2, 24, '#140930');
    for (const r of [11.6, 9.8]) b.drum(0, 0.02, 0, r, r - 0.18, 0.04, 24, r > 10 ? NEON.cyan : NEON.violet, 'glow', false);
    // Two neon triangles standing behind it.
    for (const [wide, tall, low, color] of [[10.5, 15, 0.4, NEON.magenta], [8.6, 12.9, 1.4, NEON.cyan]] as const) {
      const z = color === NEON.cyan ? -5.6 : -6;
      const [l, r, top]: [V, V, V] = [[-wide, low, z], [wide, low, z], [0, tall, z]];
      b.strip(l, r, 0.32, color).strip(r, top, 0.32, color).strip(top, l, 0.32, color);
    }
    const scores = best.map((f) => f.score);
    best.slice(0, 3).forEach((who, i) => {
      const place = Math.min(3, placeOf(scores, who.score));
      const high = STEP[place - 1]!;
      const x = SPOTS[i]!;
      const trim = TRIM[place - 1]!;
      const [w, d] = [BLOCK.wide / 2, BLOCK.deep / 2];
      b.box(x, high / 2, 0, BLOCK.wide, high, BLOCK.deep, '#3b2470');
      const top: V[] = [[x - w, high, d], [x + w, high, d], [x + w, high, -d], [x - w, high, -d]];
      top.forEach((p, k) => b.strip(p, top[(k + 1) % 4]!, 0.16, trim));
      const size = Math.min(0.85, high * 0.34);
      for (const [x0, y0, x1, y1] of BARS[place]!) {
        const at = (u: number, v: number): V => [x + u * size * 0.62, high / 2 + v * size, d + 0.06];
        b.strip(at(x0, y0), at(x1, y1), 0.2, NEON.white);
      }
      const pose = new Pose();
      // Turned a little, so you see some of its side.
      pose.park(this.frame.clone().multiply(new THREE.Matrix4().makeRotationY([0.35, 0.5, -0.5][i]!).setPosition(x, high, 0)));
      this.cars.push({ who, pose, top: high });
    });
    const mesh = new THREE.Mesh(b.done(), paint);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(this.frame);
    mesh.matrixWorldNeedsUpdate = true;
    this.drivers = new Crew(new THREE.InstancedMesh(driverShape(), paint, 3));
    this.group.add(mesh, this.drivers.mesh);
  }

  /** Call once a frame, between the garage's `start` and `finish`. */
  update(dt: number, garage: Garage, names: Names, effects: Effects): void {
    this.age += dt;
    this.drivers.start();
    const at = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    this.cars.forEach(({ who, pose }, i) => {
      garage.show(who.kind, pose, who.color);
      const [y, z] = CARS[who.kind]!.stand;
      const hop = Math.abs(Math.sin(this.age * 3.4 + i * 1.1)) * (i === 0 ? 0.9 : 0.5);
      at.copy(pose.at).multiply(new THREE.Matrix4().makeRotationY(Math.sin(this.age * 1.7 + i) * 0.5).scale(spot.setScalar(1.35)).setPosition(0, y + hop, z));
      this.drivers.add(at, who.color);
      spot.set(0, y + 3.6, z).applyMatrix4(pose.at);
      names.add(who.id, spot.x, spot.y, spot.z, 1.05);
    });
    this.drivers.finish();
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = CONFETTI_EVERY;
      const aside = Math.random() < 0.5 ? -9.5 : 9.5;
      spot.set(aside, 1, -1).applyMatrix4(this.frame);
      effects.disco(spot.x, spot.y, spot.z);
    }
  }

  /** Puts the camera in front, drifting slowly from side to side, far enough back for the shape of the screen. `low` is how much of the bottom of the screen the titles cover. */
  aim(camera: THREE.PerspectiveCamera, low: number): void {
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    const back = Math.max(21 / (1 - low), WIDTH / 2 / (tall * camera.aspect));
    const sway = Math.sin(this.age * 0.35) * 0.16;
    camera.position.set(Math.sin(sway) * back, 5.5, Math.cos(sway) * back).applyMatrix4(this.frame);
    // Looking below the stage's middle lifts it clear of the titles.
    const look = new THREE.Vector3(0, 4.2 - low * tall * back, 0).applyMatrix4(this.frame);
    camera.lookAt(look);
  }

  dispose(): void {
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.drivers.mesh.dispose();
  }
}
