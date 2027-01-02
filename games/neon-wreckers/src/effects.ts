import * as THREE from 'three';
import { groundAt } from './arena.ts';
import { Crew } from './crew.ts';
import { NEON } from './looks.ts';
import { bitShape, chuteShape, WHEEL_RADIUS } from './models.ts';

/** Bits that fly about for show: sparks, smoke, the burst when a car's wrecked, loose tires, and the driver's parachute. */

interface Bit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
  lasts: number;
  size: number;
  color: THREE.Color;
  /** Smoke grows and drifts up; everything else falls and bounces. */
  smoke: boolean;
  turn: number;
}
interface Tire { x: number; y: number; z: number; vx: number; vy: number; vz: number; roll: number; yaw: number; age: number }
interface Chute { x: number; y: number; z: number; vx: number; vz: number; age: number; color: THREE.Color }

export const MOST_BITS = 180;
const TIRE_LASTS = 3;
const CHUTE_LASTS = 4.5;
const any = (size: number) => (Math.random() - 0.5) * 2 * size;
const SMOKE = [new THREE.Color('#6a5a86'), new THREE.Color('#3b2f54')] as const;
const SPARK = new THREE.Color(NEON.orange);
const SHARDS = [new THREE.Color(NEON.magenta), new THREE.Color(NEON.cyan), new THREE.Color(NEON.white)];

export class Effects {
  private bits: Crew;
  private chutes: Crew;
  private live: Bit[] = [];
  private tires: Tire[] = [];
  private down: Chute[] = [];
  /** The most bits in the air at once. */
  most: number = MOST_BITS;

  constructor(paint: THREE.Material) {
    this.bits = new Crew(new THREE.InstancedMesh(bitShape(), paint, MOST_BITS));
    this.chutes = new Crew(new THREE.InstancedMesh(chuteShape(), paint, 8));
  }

  get meshes(): THREE.Object3D[] {
    return [this.bits.mesh, this.chutes.mesh];
  }

  private add(b: Bit): void {
    while (this.live.length >= this.most) this.live.shift();
    this.live.push(b);
  }

  sparks(x: number, y: number, z: number, count: number, color: THREE.Color = SPARK): void {
    for (let i = 0; i < count; i++) {
      this.add({ x, y, z, vx: any(9), vy: 3 + Math.random() * 7, vz: any(9), age: 0, lasts: 0.35 + Math.random() * 0.3, size: 0.2, color, smoke: false, turn: any(9) });
    }
  }

  smoke(x: number, y: number, z: number, dark: boolean): void {
    this.add({ x: x + any(0.4), y, z: z + any(0.4), vx: any(0.8), vy: 2.5, vz: any(0.8), age: 0, lasts: 0.9, size: 0.4, color: SMOKE[dark ? 1 : 0], smoke: true, turn: any(2) });
  }

  /** A mirror ball goes up in bits of every color. */
  disco(x: number, y: number, z: number): void {
    for (let i = 0; i < 26; i++) {
      this.add({
        x, y, z, vx: any(16), vy: 6 + Math.random() * 12, vz: any(16), age: 0, lasts: 0.8 + Math.random() * 0.7, size: 0.3 + Math.random() * 0.25,
        color: [...SHARDS, SPARK][i % 4]!, smoke: false, turn: any(8),
      });
    }
  }

  /** A car bursts into neon bits and bouncing tires, and its driver floats off. */
  burst(x: number, y: number, z: number, color: THREE.Color, vx: number, vz: number): void {
    for (let i = 0; i < 26; i++) {
      this.add({
        x: x + any(0.9), y: y + 0.6 + Math.random(), z: z + any(0.9), vx: any(13) + vx * 0.3, vy: 5 + Math.random() * 12, vz: any(13) + vz * 0.3,
        age: 0, lasts: 1.2 + Math.random() * 0.9, size: 0.3 + Math.random() * 0.4, color: i % 2 ? color : SHARDS[i % 3]!, smoke: false, turn: any(8),
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + any(0.5);
      this.tires.push({ x, y: y + 0.8, z, vx: Math.cos(a) * 8 + vx * 0.4, vy: 9 + Math.random() * 5, vz: Math.sin(a) * 8 + vz * 0.4, roll: 0, yaw: Math.atan2(Math.cos(a), Math.sin(a)), age: 0 });
    }
    if (this.tires.length > 16) this.tires.splice(0, this.tires.length - 16);
    this.down.push({ x, y: y + 1, z, vx: any(2.5), vz: any(2.5), age: 0, color });
    if (this.down.length > 8) this.down.shift();
  }

  /** Loose tires are drawn with the cars' wheels, so they're added to those. */
  update(dt: number, wheels: Crew): void {
    const at = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const way = new THREE.Euler();
    const size = new THREE.Vector3();

    this.live = this.live.filter((b) => (b.age += dt) < b.lasts);
    this.bits.start();
    for (const b of this.live) {
      if (!b.smoke) b.vy -= 28 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      const floor = groundAt(b.x, b.z, b.y).y + 0.1;
      if (!b.smoke && b.y < floor) {
        b.y = floor;
        b.vy = Math.abs(b.vy) * 0.45;
        b.vx *= 0.7;
        b.vz *= 0.7;
      }
      const t = b.age / b.lasts;
      const s = b.size * (b.smoke ? Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) * (1 + t) : 1 - t * t);
      at.compose(spot.set(b.x, b.y, b.z), turn.setFromEuler(way.set(b.turn * b.age, b.turn * b.age * 1.3, 0)), size.setScalar(Math.max(0.01, s)));
      this.bits.add(at, b.color);
    }
    this.bits.finish();

    this.tires = this.tires.filter((t) => (t.age += dt) < TIRE_LASTS);
    for (const t of this.tires) {
      t.vy -= 28 * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;
      t.roll += dt * 14;
      const floor = groundAt(t.x, t.z, t.y).y + WHEEL_RADIUS;
      if (t.y < floor) {
        t.y = floor;
        t.vy = Math.abs(t.vy) * 0.62;
      }
      const s = Math.min(1, (TIRE_LASTS - t.age) * 2);
      wheels.add(at.compose(spot.set(t.x, t.y, t.z), turn.setFromEuler(way.set(t.roll, t.yaw, 0, 'YXZ')), size.setScalar(s)));
    }

    this.down = this.down.filter((c) => (c.age += dt) < CHUTE_LASTS);
    this.chutes.start();
    for (const c of this.down) {
      // Up with a pop, then a slow swing down.
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      c.y += (c.age < 0.6 ? 16 * (1 - c.age / 0.6) : -1.3) * dt;
      const open = Math.min(1, 0.25 + c.age * 1.6) * Math.min(1, (CHUTE_LASTS - c.age) * 2);
      at.compose(spot.set(c.x, c.y, c.z), turn.setFromEuler(way.set(Math.sin(c.age * 2) * 0.16, c.age * 0.5, Math.cos(c.age * 1.7) * 0.16)), size.setScalar(1.25 * open));
      this.chutes.add(at, c.color);
    }
    this.chutes.finish();
  }
}
