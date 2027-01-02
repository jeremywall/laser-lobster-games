import * as THREE from 'three';
import { groundAt, RIM_RADIUS } from './arena.ts';
import { Assorted } from './assorted.ts';
import { CARS } from './bodies.ts';
import { Crew } from './crew.ts';
import { createBubbles, createUnderglow, flameShape, WHEEL_RADIUS, WHEELS, wheelShape } from './models.ts';
import { angleTo, clamp, speedOf, tipAt, tipOf, tipUp } from './physics.ts';
import type { Body } from './physics.ts';

/** Draws every car: a handful of draws however many there are. */

const MAX_CARS = 8;
/** Loose tires are drawn with the wheels. */
const MAX_TIRES = 16;
/** How high a car's middle is: it rolls round here. */
const MIDDLE = 0.75;

/** The back bumper comes loose at this much health. */
export const LOOSE_BUMPER = 50;
/** Dents and soot start showing below this much. */
const FIRST_DENT = 90;

/** How a car is sitting, eased from frame to frame. */
export class Pose {
  private up = new THREE.Vector3(0, 1, 0);
  private yaw = 0;
  private turn = 0;
  private lean = 0;
  private spun = 0;
  /** How battered it looks, and how far its bumper hangs, both eased. */
  hurt = 0;
  hang = 0;
  /** A bounce after landing or a crash, 0 to 1, fading. */
  jolt = 0;
  private air = 0;
  private drag = 0;
  private fresh = true;
  readonly at = new THREE.Matrix4();
  readonly wheels = WHEELS.map(() => new THREE.Matrix4());

  /** Starts over, such as when it comes back somewhere else. */
  reset(): void {
    this.fresh = true;
  }

  /** Dents, soot and the bumper, going by its health. They go again as it's repaired. */
  wear(health: number, dt: number, now: number): void {
    const ease = 1 - Math.exp(-dt * 10);
    this.hurt += (clamp((FIRST_DENT - health) / (FIRST_DENT - 10), 0, 1) - this.hurt) * ease;
    // Scraping along the ground, it jiggles.
    const loose = health > 0 && health < LOOSE_BUMPER ? 0.17 + Math.sin(now / 70) * 0.035 * this.drag : 0;
    this.hang += (loose - this.hang) * ease;
  }

  /** Parks it somewhere, good as new, such as on the stage at the end. */
  park(at: THREE.Matrix4): void {
    this.at.copy(at);
    this.hurt = this.hang = 0;
    WHEELS.forEach((w, i) => this.wheels[i]!.copy(at).multiply(part.makeTranslation(w.x, WHEEL_RADIUS, w.z)));
  }

  update(c: Body, dt: number, now: number): void {
    const fx = Math.sin(c.yaw);
    const fz = Math.cos(c.yaw);
    const speed = speedOf(c);
    const tip = tipOf(c);
    if (c.air > 0.06) {
      // Nose up on the way up, and down on the way down. Over the rim it stays tipped with the slope.
      const tilt = clamp(c.vy / Math.max(14, Math.abs(speed)), -0.5, 0.5) * 0.8 * (1 - tip.sin);
      want.set(-fx * tilt - tip.rx * tip.sin, tip.cos, -fz * tilt - tip.rz * tip.sin).normalize();
    } else {
      const g = groundAt(c.x, c.z, c.y);
      want.set(-g.gx, 1, -g.gz).normalize();
      // Coming down into the bowl is smooth.
      if (this.air > 0.35 && tip.sin < 0.5) this.jolt = 1;
    }
    this.air = c.air;
    if (this.fresh) {
      this.up.copy(want);
      this.yaw = c.yaw;
      this.turn = this.lean = this.jolt = 0;
      this.fresh = false;
    }
    this.up.lerp(want, 1 - Math.exp(-dt * 14)).normalize();
    const rate = dt > 0 ? angleTo(this.yaw, c.yaw) / dt : 0;
    this.yaw = c.yaw;
    const ease = 1 - Math.exp(-dt * 9);
    this.turn += (clamp(rate / 2.4, -1, 1) * 0.5 - this.turn) * ease;
    // Leans out of corners. Turning left is positive, and leaning right is too.
    this.lean += (clamp(rate * speed * 0.0016, -0.13, 0.13) - this.lean) * ease;
    this.jolt *= Math.exp(-dt * 7);
    this.spun += (speed * dt) / WHEEL_RADIUS;
    this.drag = Math.min(1, Math.abs(speed) / 30);

    nose.set(...tipUp(tip, fx, fz));
    side.crossVectors(this.up, nose).normalize();
    nose.crossVectors(side, this.up);
    frame.makeBasis(side, this.up, nose);
    const bob = this.jolt * Math.sin(now / 38) * 0.14;
    this.at.makeTranslation(c.x, c.y, c.z).multiply(frame);
    // Everything above rolls round the car's middle.
    if (c.roll !== 0) this.at.multiply(part.makeTranslation(0, MIDDLE, 0)).multiply(part.makeRotationZ(c.roll)).multiply(part.makeTranslation(0, -MIDDLE, 0));
    WHEELS.forEach((w, i) => {
      this.wheels[i]!.copy(this.at).multiply(part.makeTranslation(w.x, WHEEL_RADIUS, w.z));
      if (w.front) this.wheels[i]!.multiply(part.makeRotationY(this.turn));
      this.wheels[i]!.multiply(part.makeRotationX(this.spun));
    });
    this.at.multiply(part.makeRotationZ(this.lean + bob * 0.5)).multiply(part.makeTranslation(0, Math.abs(bob), 0));
  }
}

const want = new THREE.Vector3();
const nose = new THREE.Vector3();
const side = new THREE.Vector3();
const frame = new THREE.Matrix4();
const part = new THREE.Matrix4();
const one = new THREE.Vector3(1, 1, 1);
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion();

export class Garage {
  readonly wheels: Crew;
  private bodies: Assorted;
  /** How far up everyone's pop-up headlights are, from 0 to 1. */
  lamps = 0;
  private glows: Crew;
  private flames: Crew;
  private bubbles: Crew;

  constructor(paint: THREE.ShaderMaterial) {
    this.bodies = new Assorted(CARS.map((c) => c.build()), paint, MAX_CARS);
    this.wheels = new Crew(new THREE.InstancedMesh(wheelShape(), paint, MAX_CARS * WHEELS.length + MAX_TIRES));
    this.flames = new Crew(new THREE.InstancedMesh(flameShape(), paint, MAX_CARS));
    this.glows = new Crew(createUnderglow(MAX_CARS));
    this.bubbles = new Crew(createBubbles(MAX_CARS));
    this.glows.mesh.renderOrder = 2;
    this.bubbles.mesh.renderOrder = 2;
  }

  private get all(): Crew[] {
    return [this.bodies, this.wheels, this.flames, this.glows, this.bubbles];
  }

  /** What the bodies are painted with. */
  get paint(): THREE.ShaderMaterial {
    return this.bodies.mesh.material as THREE.ShaderMaterial;
  }

  get meshes(): THREE.Object3D[] {
    return this.all.map((c) => c.mesh);
  }

  start(): void {
    for (const c of this.all) c.start();
  }

  /** One with nothing under it or round it, such as on the stage at the end. */
  show(kind: number, pose: Pose, color: THREE.Color): void {
    this.bodies.put(pose.at, { shape: kind, hurt: pose.hurt, hang: pose.hang, lamps: this.lamps }, color);
    for (const w of pose.wheels) this.wheels.add(w);
  }

  add(c: Body & { safe: number; kind: number }, pose: Pose, color: THREE.Color, now: number): void {
    this.show(c.kind, pose, color);
    if (c.boosting) this.flames.add(part.copy(pose.at).multiply(frame.makeTranslation(0, 0.62, CARS[c.kind]!.back)).multiply(frame.makeScale(1, 1, 0.9 + 0.12 * Math.sin(now / 50))));
    if (c.safe > 0) this.bubbles.add(frame.makeTranslation(c.x, c.y + MIDDLE, c.z));
    // On whatever's under it, so you can see where it'll come down.
    const back = Math.min(1, (RIM_RADIUS - 0.05) / Math.max(1, Math.hypot(c.x, c.z)));
    const [x, z] = [c.x * back, c.z * back];
    const g = groundAt(x, z, c.y);
    want.set(-g.gx, 1, -g.gz).normalize();
    nose.set(...tipUp(tipAt(x, z, false), Math.sin(c.yaw), Math.cos(c.yaw)));
    side.crossVectors(want, nose).normalize();
    nose.crossVectors(side, want);
    turn.setFromRotationMatrix(frame.makeBasis(side, want, nose));
    this.glows.add(frame.compose(spot.set(x, g.y + 0.06, z), turn, one), color);
  }

  finish(): void {
    for (const c of this.all) c.finish();
  }
}
