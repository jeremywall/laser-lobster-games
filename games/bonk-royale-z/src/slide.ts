/**
 * Sliding, like Fortnite's on a controller: press crouch while sprinting and you drop low and
 * slide along the ground, faster than running at first, then slowing down. Letting go of crouch
 * doesn't end it: it runs on its momentum. Pressing crouch again cancels it. Downhill it keeps
 * going (or speeds up); uphill it stops sooner. Jumping out of a slide carries its speed into the
 * jump. Coming out of a slide, still holding sprint, you're sprinting again.
 *
 * The server decides it, like all movement, and your own browser runs the same code for your
 * own player (see self.ts), so your slide starts straight away. Each player only says whether
 * they're holding crouch (C, a controller's R3 or ○, or the touch Slide button); this works out
 * whether they slide, from each fresh press.
 */
import { angleTo, clamp, WALK_SPEED } from './physics.ts';
import { SPRINT_MOVING, SPRINT_REST } from './sprint.ts';
import type { Sprint } from './sprint.ts';

// Change these to tune sliding. Times are in seconds, speeds in units a second.
/** How fast a slide starts: a burst a bit faster than sprinting (SPRINT_SPEED, 13.5). */
export const SLIDE_SPEED = 16;
/** On flat ground it slows by this much a second, so it's down to walking speed in about 1.5 s. */
export const SLIDE_FRICTION = 4.7;
/**
 * How much a slope speeds it up (downhill) or slows it down (uphill): this times how steep the
 * ground is (rise over run), a second. Most hills are 0.1 to 0.3 steep, so most downhills keep it
 * going. The big ones are up to 0.7, which soon has it flat out (SLIDE_TOP).
 */
export const SLIDE_PULL = 60;
/** It never goes faster than this, however steep the hill. */
export const SLIDE_TOP = 22;
/** A slide that's still going after this long ends anyway, even on a long hill. */
export const SLIDE_LONGEST = 4;
/** You can't slide again until this long after the last slide ended. */
export const SLIDE_COOLDOWN = 1;
/** A slide takes this much of the sprint bar when it starts, and needs that much to start. */
export const SLIDE_COST = 0.2;
/** Steering while sliding (or in a slide-jump) turns you at most this fast, in radians a second. */
export const SLIDE_STEER = 0.9;
/** Moving less than this share of the way the slide should have gone in a step means it hit something. */
export const SLIDE_STUCK = 0.4;
/** How tall you are while sliding: about half your standing height (HEIGHT, 1.8). */
export const SLIDE_HEIGHT = 0.95;
/** From your feet to your eyes while sliding, where shots start (EYE, 1.55, standing). */
export const SLIDE_EYE = 0.75;

export interface Slide {
  /** Sliding right now. */
  on: boolean;
  /** How fast, in units a second. */
  speed: number;
  /** Which way, as a yaw: 0 is +z. */
  dir: number;
  /** Seconds into this slide. */
  time: number;
  /** Seconds until they can slide again. */
  cooldown: number;
  /** Holding crouch on the last step, so a slide starts (or is canceled) only on a new press. */
  held: boolean;
  /** Jumped (or slid off a ledge) out of a slide: the speed carried along `dir` until they land. 0 otherwise. */
  carry: number;
}

export const newSlide = (): Slide => ({ on: false, speed: 0, dir: 0, time: 0, cooldown: 0, held: false, carry: 0 });

/** What a step of sliding needs to know. */
export interface SlideInput {
  /** Holding crouch. */
  crouch: boolean;
  /** Anything that stops a slide or keeps one from starting: aiming, floating down, dancing, being washed along, not in the fight. */
  blocked: boolean;
  /** On the ground (after any jump this step). */
  grounded: boolean;
  /** [x, z] across the ground, never longer than 1. */
  move: readonly [number, number];
}

/** Ends a slide, starting the cooldown. */
function end(s: Slide): void {
  s.on = false;
  s.cooldown = SLIDE_COOLDOWN;
}

/** Turns `dir` a little toward the way they're pushing, unless they're pulling back. */
function steer(s: Slide, move: readonly [number, number], dt: number): void {
  if (Math.hypot(move[0], move[1]) < SPRINT_MOVING) return;
  const turn = angleTo(s.dir, Math.atan2(move[0], move[1]));
  if (Math.abs(turn) < 2) s.dir += clamp(turn, -SLIDE_STEER * dt, SLIDE_STEER * dt);
}

/** The move a speed along `dir` makes, in walking units (as stepWalk takes them). */
const along = (s: Slide, speed: number): [number, number] => [(Math.sin(s.dir) * speed) / WALK_SPEED, (Math.cos(s.dir) * speed) / WALK_SPEED];

/**
 * Jumping: out of a slide, the jump keeps the slide's speed until you land (the slide-jump).
 * Call it on the step the jump happens, before `stepSlide`.
 */
export function jumpOut(s: Slide): void {
  if (!s.on) return;
  s.carry = s.speed;
  end(s);
}

/**
 * Steps a slide by `dt` seconds, before the step's move. Starts one on a fresh press of crouch
 * while sprinting (as of the last step) on the ground, with the cooldown over and enough sprint
 * bar; a fresh press while one's going cancels it, and so does it being blocked or running its
 * longest. Letting go of crouch does nothing. Returns the move to make this step, in
 * walking units, while sliding or carrying a slide-jump's speed; null to walk (or sprint) as usual.
 */
export function stepSlide(s: Slide, sprint: Sprint, i: SlideInput, dt: number): [number, number] | null {
  s.cooldown = Math.max(0, s.cooldown - dt);
  const pressed = i.crouch && !s.held;
  s.held = i.crouch;
  if (s.on) {
    if (pressed || i.blocked || s.time >= SLIDE_LONGEST) {
      end(s);
    } else if (!i.grounded) {
      // Slid off a ledge: carry on through the air like a slide-jump.
      s.carry = s.speed;
      end(s);
    }
  } else if (pressed && sprint.on && i.grounded && !i.blocked && s.cooldown <= 0 && sprint.bar >= SLIDE_COST - 1e-9) {
    const length = Math.hypot(i.move[0], i.move[1]);
    s.on = true;
    s.speed = SLIDE_SPEED;
    s.dir = Math.atan2(i.move[0] / length, i.move[1] / length);
    s.time = 0;
    s.carry = 0;
    sprint.bar = Math.max(0, sprint.bar - SLIDE_COST);
  }
  if (s.on) {
    steer(s, i.move, dt);
    s.time += dt;
    return along(s, s.speed);
  }
  if (s.carry > 0) {
    // A slide-jump keeps its speed until they land, or something else takes over.
    if (i.grounded || i.blocked) {
      s.carry = 0;
      return null;
    }
    steer(s, i.move, dt);
    return along(s, s.carry);
  }
  return null;
}

/**
 * After the step's move: slows the slide down, or speeds it up downhill, and ends it once it's
 * down to walking speed or it hit something. `moved` is how far it went across the ground, `rise`
 * how far up (negative going down), `grounded` whether it's still on the ground, and `gravity` a
 * share of normal (see gravity.ts).
 */
export function slideAfter(s: Slide, moved: number, rise: number, grounded: boolean, dt: number, gravity = 1): void {
  if (!s.on) return;
  if (moved < s.speed * dt * SLIDE_STUCK) {
    end(s);
    return;
  }
  const steep = grounded ? clamp(-rise / moved, -1, 1) : 0;
  s.speed = Math.min(SLIDE_TOP, s.speed + (SLIDE_PULL * gravity * steep - SLIDE_FRICTION) * dt);
  if (s.speed <= WALK_SPEED) end(s);
}

/**
 * While sliding or in a slide-jump the sprint bar neither drains nor refills, and they aren't
 * sprinting. Letting go of sprint still lets a spent bar sprint again later.
 */
export function holdSprint(sprint: Sprint, want: boolean): void {
  if (!want) sprint.spent = false;
  sprint.on = false;
  sprint.rest = SPRINT_REST;
}

/** Whether a slide (or a slide-jump) is moving them along. */
export const isSliding = (s: Slide) => s.on || s.carry > 0;
