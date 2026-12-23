import type { Arena } from './arena.ts';
import { floorAt } from './arena.ts';
import { floatGhost } from './ghost.ts';
import { angleTo, isGrounded, JUMP, stepFlight, stepsFor } from './physics.ts';
import type { Body, Cap, Flight } from './physics.ts';
import type { PlayerView } from './shared.ts';
import { holdSprint, jumpOut, newSlide, slideAfter, stepSlide } from './slide.ts';
import type { Slide } from './slide.ts';
import { newSprint, stepSprint } from './sprint.ts';
import type { Sprint } from './sprint.ts';
import { stepDrive, vehiclesTouch } from './vehicles.ts';
import type { Drive, DriveStep, Seen, VehicleKind } from './vehicles.ts';

/**
 * Moves your own player straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in.
 */

/** Further out than this means something happened that we couldn't know about. */
const BIG_MISS = 3;
/** And so does a vehicle facing further off than this, in radians. */
const BIG_TURN = 1.2;
const KEEP_MS = 1500;
/** Our sprint bar is put right when the server's is further off than this from ours back then. */
const SPRINT_MISS = 0.1;

type Spot = { x: number; y: number; z: number; at: number };

export class Self {
  body: Body;
  /** Floating down, rising off a bounce pad, and when the next pad can throw us. */
  flight: Flight;
  /** Our sprint bar, run just as the server runs it (see sprint.ts). */
  sprint: Sprint;
  /** Our slide, run just as the server runs it (see slide.ts). */
  slide: Slide = newSlide();
  private arena: Arena;
  private past: (Spot & { bar: number })[] = [];

  constructor(arena: Arena, view: PlayerView) {
    const { x, y, z, vy } = view;
    this.arena = arena;
    this.body = { x, y, z, vy };
    this.flight = { gliding: view.gliding, rising: false, padReady: 0 };
    this.sprint = { ...newSprint(), bar: view.sprint };
  }

  /**
   * Steps our sprint the way the server does, before a `step` of the same length. `blocked` is
   * aiming, firing, dancing or being washed along; floating down blocks it here too. Returns
   * whether we're sprinting. `free` is a gift's sugar rush: sprinting doesn't drain the bar.
   */
  sprintStep(want: boolean, blocked: boolean, move: readonly [number, number], yaw: number, dt: number, free = false): boolean {
    const floating = this.flight.gliding || this.flight.rising;
    return stepSprint(this.sprint, want, blocked || floating, move, yaw, dt, free);
  }

  /**
   * Steps our slide the way the server does, before a `step` of the same length. `blocked` is
   * aiming, dancing, being washed along or not being in the fight; floating down blocks it here
   * too. Returns the move to make while sliding (or in a slide-jump), or null to walk or sprint as
   * usual: then call `sprintStep`.
   */
  slideStep(crouch: boolean, wantSprint: boolean, blocked: boolean, move: readonly [number, number], dt: number): [number, number] | null {
    const floating = this.flight.gliding || this.flight.rising;
    const glide = stepSlide(this.slide, this.sprint, {
      crouch, blocked: blocked || floating, grounded: isGrounded(this.arena, this.body, true), move,
    }, dt);
    if (glide) holdSprint(this.sprint, wantSprint);
    return glide;
  }

  get gliding(): boolean {
    return this.flight.gliding;
  }

  jump(): boolean {
    if (this.flight.gliding || this.flight.rising || !isGrounded(this.arena, this.body, true)) return false;
    this.body.vy = JUMP;
    jumpOut(this.slide);
    return true;
  }

  /**
   * Knocked up off the ground, by a mallet. The server's answers carry us back across the ground,
   * but leave jumps to us, so the way up starts here.
   */
  pop(up: number): void {
    if (this.flight.gliding || this.flight.rising || !isGrounded(this.arena, this.body, true)) return;
    this.body.vy = up;
  }

  /**
   * Floating up in a bubble, instead of a `step`: it's worked out from when the bubble caught us
   * (see floatAt in bubble.ts), so we're just put there. `now` is in milliseconds.
   */
  float({ x, y, z }: { x: number; y: number; z: number }, now: number): void {
    Object.assign(this.body, { x, y, z, vy: 0 });
    Object.assign(this.flight, { gliding: false, rising: false });
    this.slide = newSlide();
    this.past.push({ at: now, x, y, z, bar: this.sprint.bar });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /**
   * `now` is in milliseconds. `pads` says whether bounce pads work yet. `gravity` is a share of
   * normal, worked out the same way as the server's (see gravity.ts). `wash`, while the tsunami is
   * washing us along, carries us with it (see tsunami.ts). `caps` are the mushroom caps that
   * bounce right now (see mushrooms.ts). Returns the pad that threw us this step, CAP_HIT + the
   * cap's id for a mushroom cap, or -1.
   */
  step(
    move: [number, number], dt: number, now: number, pads: boolean, gravity = 1, wash?: (body: Body) => void, caps: readonly Cap[] = [],
  ): number {
    const from = { ...this.body };
    // Split up just as the server splits it (see stepsFor), so jumps land when the server's do.
    const steps = stepsFor(move[0], move[1], dt);
    let pad = -1;
    for (let i = 0; i < steps; i++) {
      const hit = stepFlight(this.arena, this.body, this.flight, move[0], move[1], dt / steps, now / 1000, pads, gravity, caps);
      if (pad < 0) pad = hit;
    }
    const { body } = this;
    slideAfter(this.slide, Math.hypot(body.x - from.x, body.z - from.z), body.y - from.y, isGrounded(this.arena, body, true), dt, gravity);
    wash?.(this.body);
    const { x, y, z } = this.body;
    this.past.push({ at: now, x, y, z, bar: this.sprint.bar });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
    return pad;
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlayerView, then: number): void {
    // The server says we've landed. Only believe it once we're down here too: during a bounce
    // its news is a little old, and it hasn't seen our parachute open yet.
    const { body } = this;
    if (!view.gliding && !this.flight.rising && body.y - floorAt(this.arena, body.x, body.z, body.y, true) < 0.3) this.flight.gliding = false;
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    // The sprint bar too, when the server's has gone a different way from ours.
    const barMiss = view.sprint - was.bar;
    if (Math.abs(barMiss) > SPRINT_MISS) {
      this.sprint.bar = Math.max(0, Math.min(1, this.sprint.bar + barMiss));
      for (const spot of this.past.slice(i)) spot.bar += barMiss;
    }
    const missed = Math.hypot(view.x - was.x, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const dy = view.y - was.y;
    const fix = {
      x: (view.x - was.x) * share,
      // Jumps look after themselves, unless we're somewhere else altogether, or still floating down.
      y: Math.abs(dy) > BIG_MISS || view.gliding ? dy * share : 0,
      z: (view.z - was.z) * share,
    };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.y += fix.y;
      spot.z += fix.z;
    }
  }
}

/**
 * The vehicle you're driving, moved straight away like your player (see Self). The server's answer
 * is blended in the same way, and turns it too. While it's being washed along or lying on its side
 * nobody's driving it, so it just goes where the server says.
 */
export class DriveSelf {
  readonly id: number;
  readonly kind: VehicleKind;
  body: Drive;
  /** Going where the server has it, as nobody can drive it just now (see `hold`). */
  held = false;
  private arena: Arena;
  private past: (Spot & { yaw: number })[] = [];

  constructor(arena: Arena, seen: Seen) {
    this.arena = arena;
    this.id = seen.id;
    this.kind = seen.kind;
    const { x, y, z, yaw, vx, vz } = seen;
    this.body = { x, y, z, yaw, vx, vz, vy: 0 };
  }

  /**
   * `steer` and `gas` are -1 to 1, `now` is in milliseconds, and the rest are as for Self.step.
   * `others` are the other vehicles, as they're drawn: it doesn't go through them.
   */
  step(steer: number, gas: number, dt: number, now: number, pads: boolean, gravity = 1, caps: readonly Cap[] = [], others: readonly Seen[] = []): DriveStep {
    const { body, kind } = this;
    this.held = false;
    const step = stepDrive(this.arena, body, kind, steer, gas, dt, gravity, pads, caps);
    for (const o of others) {
      const over = o.id === this.id ? null : vehiclesTouch(body, kind, o, o.kind);
      if (!over) continue;
      // The other one gives way too, but only the server knows how far.
      body.x += over.nx * over.depth * 0.5;
      body.z += over.nz * over.depth * 0.5;
      const into = (o.vx - body.vx) * over.nx + (o.vz - body.vz) * over.nz;
      if (into <= 0) continue;
      body.vx += over.nx * into * 0.5;
      body.vz += over.nz * into * 0.5;
    }
    this.remember(now);
    return step;
  }

  /**
   * Washed along or lying on its side: put where the server has it. Returns how far that moved it,
   * the first time, so it can be drawn gliding there. After that it's just following along.
   */
  hold({ x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }, now: number): { x: number; y: number; z: number } | null {
    const { body } = this;
    const jump = this.held ? null : { x: x - body.x, y: y - body.y, z: z - body.z };
    this.held = true;
    Object.assign(body, { x, y, z, yaw, vx: 0, vz: 0, vy: 0 });
    this.remember(now);
    return jump;
  }

  private remember(now: number): void {
    const { x, y, z, yaw } = this.body;
    this.past.push({ at: now, x, y, z, yaw });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /**
   * `then` is the moment in our own past that the server's answer is about. While nobody can drive
   * it, there's nothing to put right: `hold` puts it where the server says.
   */
  correct(seen: Seen, then: number): void {
    if (this.held || seen.mode !== 0) return;
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const turned = angleTo(was.yaw, seen.yaw);
    const lost = Math.hypot(seen.x - was.x, seen.z - was.z) > BIG_MISS || Math.abs(turned) > BIG_TURN;
    const share = lost ? 1 : 0.2;
    const dy = seen.y - was.y;
    const fix = {
      x: (seen.x - was.x) * share, z: (seen.z - was.z) * share, yaw: turned * share,
      // Bounces look after themselves, like jumps.
      y: Math.abs(dy) > BIG_MISS || lost ? dy * share : 0,
    };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.y += fix.y;
      spot.z += fix.z;
      spot.yaw += fix.yaw;
    }
    // Something stopped it or spun it round: it's going the way the server says now.
    if (lost) Object.assign(this.body, { vx: seen.vx, vz: seen.vz });
  }
}

/**
 * Your own ghost, moved straight away like your player (see Self), with the server's answer
 * blended in the same way. Ghosts float through everything, so up and down are blended too.
 */
export class GhostSelf {
  body: { x: number; y: number; z: number };
  private arena: Arena;
  private past: Spot[] = [];

  constructor(arena: Arena, view: PlayerView) {
    this.arena = arena;
    this.body = { x: view.x, y: view.y, z: view.z };
  }

  /** `rise` is -1 (down) to 1 (up). `now` is in milliseconds. */
  step(move: readonly [number, number], rise: number, dt: number, now: number): void {
    floatGhost(this.arena, this.body, move, rise, dt);
    const { x, y, z } = this.body;
    this.past.push({ at: now, x, y, z });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** `then` is the moment in our own past that the server's answer is about. */
  correct(view: PlayerView, then: number): void {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return;
    const missed = Math.hypot(view.x - was.x, view.y - was.y, view.z - was.z);
    const share = missed > BIG_MISS ? 1 : 0.2;
    const fix = { x: (view.x - was.x) * share, y: (view.y - was.y) * share, z: (view.z - was.z) * share };
    for (const spot of [this.body, ...this.past.slice(i)]) {
      spot.x += fix.x;
      spot.y += fix.y;
      spot.z += fix.z;
    }
  }
}
