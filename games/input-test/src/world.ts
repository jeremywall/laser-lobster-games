/**
 * The test ground: a walled field with targets to shoot, cones to knock about and a car.
 * It all runs in the browser, one step per frame. Distances are in metres and times in seconds.
 * Up the screen is negative y, and angles are measured from +x toward +y.
 */

export const FIELD = { width: 80, height: 50 };

export const PLAYER = {
  radius: 0.5,
  /** Running speed, m/s. */
  speed: 7,
  /** Share of running speed while looking down a scope. */
  scopedSpeed: 0.45,
};

export const MG = {
  /** Shots per second while the trigger is held. */
  rate: 12,
  speed: 70,
  range: 32,
  /** Each shot wanders up to this far either way, in radians, and less while scoped. */
  spread: 0.06,
  scopedSpread: 0.025,
  damage: 1,
};

export const SNIPER = {
  /** Seconds between shots. */
  reload: 1.2,
  range: 90,
  /** Hip shots wander up to this far either way; scoped shots go dead straight. */
  hipSpread: 0.08,
  damage: 6,
};

/** Seconds a weapon swap takes before it can fire. */
export const SWAP_TIME = 0.25;

export const TARGET = { radius: 0.9, hp: 12, respawn: 3 };
export const CONE = { radius: 0.35, friction: 2.2 };

export const CAR = {
  /** Collision circle round the middle; the body is drawn 4.2 by 2 m. */
  radius: 1.3,
  length: 4.2,
  width: 2,
  /** How close you have to be to get in. */
  enterRange: 3.2,
  accel: 16,
  topSpeed: 26,
  brake: 30,
  reverseAccel: 9,
  reverseTop: 8,
  /** Slowing per second as a share of speed, plus a little more when coasting. */
  drag: 0.35,
  roll: 2,
  /** Turn rate at full lock, rad/s, reached once going `fullTurnAt` m/s. */
  turn: 2.6,
  fullTurnAt: 6,
  /** How fast sideways sliding dies away, per second; low with the handbrake on, so it drifts. */
  grip: 9,
  handbrakeGrip: 1.2,
  handbrakeSlow: 6,
  /** Share of speed kept when bouncing off a wall. */
  bounce: 0.4,
};

export type Weapon = 'mg' | 'sniper';

/** What the player is trying to do this frame, from whichever device. */
export interface Intent {
  /** On foot: -1 to 1 each way. */
  move: [number, number];
  /** Which way to face, or null to face the way you're moving. */
  aim: [number, number] | null;
  fire: boolean;
  scope: boolean;
  /** Pressed this frame: pick a weapon, or swap to the other. */
  weapon: Weapon | 'swap' | null;
  /** Pressed this frame: get in or out of the car. */
  car: boolean;
  /** In the car: steering -1 (left) to 1, and gas -1 (brake, then reverse) to 1. */
  steer: number;
  gas: number;
  handbrake: boolean;
}

export const idle = (): Intent => ({
  move: [0, 0], aim: null, fire: false, scope: false, weapon: null, car: false, steer: 0, gas: 0, handbrake: false,
});

export interface Body { x: number; y: number; vx: number; vy: number }
export interface Target { x: number; y: number; hp: number; /** Seconds until it's back, or 0 while standing. */ down: number; flash: number }
export interface Bullet extends Body { life: number }
export interface Trace { x1: number; y1: number; x2: number; y2: number; life: number }

/** Things that happened this step, for rumble and effects. */
export type Event = 'mg' | 'sniper' | 'hit' | 'pop' | 'enter' | 'exit' | 'bump';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where a ray from (x, y) going (dx, dy) (unit length) first meets a circle, or Infinity. */
export function rayCircle(x: number, y: number, dx: number, dy: number, cx: number, cy: number, r: number): number {
  const ox = cx - x;
  const oy = cy - y;
  const along = ox * dx + oy * dy;
  const miss = ox * ox + oy * oy - along * along;
  if (miss > r * r) return Infinity;
  const t = along - Math.sqrt(r * r - miss);
  return t >= 0 ? t : Infinity;
}

/** Pushes a circle out of another one. Returns the push direction, or null if they don't touch. */
function separate(a: Body, ar: number, bx: number, by: number, br: number): [number, number] | null {
  const dx = a.x - bx;
  const dy = a.y - by;
  const d = Math.hypot(dx, dy);
  if (d >= ar + br) return null;
  const [nx, ny] = d > 1e-6 ? [dx / d, dy / d] : [1, 0];
  a.x = bx + nx * (ar + br);
  a.y = by + ny * (ar + br);
  return [nx, ny];
}

/** Keeps a body inside the walls, bouncing it with `keep` of its speed. Returns whether it hit one. */
function walls(b: Body, r: number, keep: number): boolean {
  let hit = false;
  if (b.x < r || b.x > FIELD.width - r) {
    b.x = clamp(b.x, r, FIELD.width - r);
    b.vx = -b.vx * keep;
    hit = true;
  }
  if (b.y < r || b.y > FIELD.height - r) {
    b.y = clamp(b.y, r, FIELD.height - r);
    b.vy = -b.vy * keep;
    hit = true;
  }
  return hit;
}

export class World {
  player = { x: 16, y: 25, vx: 0, vy: 0, angle: 0 };
  car = { x: 46, y: 38, vx: 0, vy: 0, angle: 0 };
  inCar = false;
  weapon: Weapon = 'mg';
  scoped = false;
  /** Seconds until the weapon can fire again. */
  cooldown = 0;
  bullets: Bullet[] = [];
  traces: Trace[] = [];
  targets: Target[] = [];
  cones: Body[] = [];
  stats = { shots: 0, hits: 0, pops: 0 };
  events: Event[] = [];
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
    // A firing range along the top, and a few dotted round the field.
    for (let i = 0; i < 6; i++) this.addTarget(14 + i * 9, 5);
    for (const [x, y] of [[30, 20], [64, 18], [22, 40], [72, 32]] as const) this.addTarget(x, y);
    // A slalom of cones for the car.
    for (let i = 0; i < 7; i++) this.cones.push({ x: 40 + i * 5, y: 44, vx: 0, vy: 0 });
    for (let i = 0; i < 4; i++) this.cones.push({ x: 52 + (i % 2) * 2, y: 26 + i * 2.2, vx: 0, vy: 0 });
  }

  private addTarget(x: number, y: number) {
    this.targets.push({ x, y, hp: TARGET.hp, down: 0, flash: 0 });
  }

  /** Spread from -1 to 1, as a share of the most a shot may wander. */
  private wobble(): number {
    return this.random() * 2 - 1;
  }

  /** Where the player is: in the car, that's the car. */
  get position(): { x: number; y: number } {
    return this.inCar ? this.car : this.player;
  }

  get carSpeed(): number {
    return Math.hypot(this.car.vx, this.car.vy);
  }

  step(dt: number, intent: Intent): void {
    this.events = [];
    if (intent.car) this.toggleCar();
    if (this.inCar) this.drive(dt, intent);
    else this.walk(dt, intent);
    this.carHits(dt);
    this.moveBullets(dt);
    this.moveCones(dt);
    for (const t of this.targets) {
      t.flash = Math.max(0, t.flash - dt);
      if (t.down > 0) {
        t.down = Math.max(0, t.down - dt);
        if (t.down === 0) t.hp = TARGET.hp;
      }
    }
    for (const tr of this.traces) tr.life -= dt;
    this.traces = this.traces.filter((tr) => tr.life > 0);
  }

  private toggleCar() {
    const p = this.player;
    if (this.inCar) {
      // Out of the driver's side: the car's left.
      const a = this.car.angle;
      p.x = clamp(this.car.x + Math.sin(a) * 2.2, PLAYER.radius, FIELD.width - PLAYER.radius);
      p.y = clamp(this.car.y - Math.cos(a) * 2.2, PLAYER.radius, FIELD.height - PLAYER.radius);
      p.angle = a;
      this.inCar = false;
      this.events.push('exit');
    } else if (Math.hypot(p.x - this.car.x, p.y - this.car.y) <= CAR.enterRange) {
      this.inCar = true;
      this.scoped = false;
      this.events.push('enter');
    }
  }

  private walk(dt: number, intent: Intent) {
    const p = this.player;
    this.scoped = intent.scope;
    if (intent.weapon) {
      const next = intent.weapon === 'swap' ? (this.weapon === 'mg' ? 'sniper' : 'mg') : intent.weapon;
      if (next !== this.weapon) {
        this.weapon = next;
        this.cooldown = Math.max(this.cooldown, SWAP_TIME);
      }
    }
    let [mx, my] = intent.move;
    const size = Math.hypot(mx, my);
    if (size > 1) [mx, my] = [mx / size, my / size];
    const speed = PLAYER.speed * (this.scoped ? PLAYER.scopedSpeed : 1);
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    walls(p, PLAYER.radius, 0);
    for (const t of this.targets) if (t.down === 0) separate(p, PLAYER.radius, t.x, t.y, TARGET.radius);
    separate(p, PLAYER.radius, this.car.x, this.car.y, CAR.radius);
    if (intent.aim && (intent.aim[0] || intent.aim[1])) p.angle = Math.atan2(intent.aim[1], intent.aim[0]);
    else if (mx || my) p.angle = Math.atan2(my, mx);

    // Time left over from the last shot counts toward the next, so the rate is right at any frame rate.
    this.cooldown -= dt;
    if (!intent.fire) this.cooldown = Math.max(0, this.cooldown);
    // Loop so a slow frame still fires every shot it should have.
    while (intent.fire && this.cooldown <= 1e-9) {
      if (this.weapon === 'mg') this.fireMg();
      else this.fireSniper();
    }
  }

  private fireMg() {
    const p = this.player;
    const a = p.angle + this.wobble() * (this.scoped ? MG.scopedSpread : MG.spread);
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    this.bullets.push({ x: p.x + dx * 0.8, y: p.y + dy * 0.8, vx: dx * MG.speed, vy: dy * MG.speed, life: MG.range / MG.speed });
    this.cooldown += 1 / MG.rate;
    this.stats.shots++;
    this.events.push('mg');
  }

  private fireSniper() {
    const p = this.player;
    const a = p.angle + (this.scoped ? 0 : this.wobble() * SNIPER.hipSpread);
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const [x, y] = [p.x + dx * 0.8, p.y + dy * 0.8];
    let far = this.toWall(x, y, dx, dy);
    let struck: Target | null = null;
    for (const t of this.targets) {
      if (t.down > 0) continue;
      const d = rayCircle(x, y, dx, dy, t.x, t.y, TARGET.radius);
      if (d < far) [far, struck] = [d, t];
    }
    far = Math.min(far, SNIPER.range);
    if (struck) this.damage(struck, SNIPER.damage);
    this.traces.push({ x1: x, y1: y, x2: x + dx * far, y2: y + dy * far, life: 0.3 });
    this.cooldown += SNIPER.reload;
    this.stats.shots++;
    this.events.push('sniper');
  }

  /** How far a ray goes before it leaves the field. */
  private toWall(x: number, y: number, dx: number, dy: number): number {
    const tx = dx > 0 ? (FIELD.width - x) / dx : dx < 0 ? -x / dx : Infinity;
    const ty = dy > 0 ? (FIELD.height - y) / dy : dy < 0 ? -y / dy : Infinity;
    return Math.min(tx, ty);
  }

  private damage(t: Target, amount: number) {
    t.hp -= amount;
    t.flash = 0.12;
    this.stats.hits++;
    this.events.push('hit');
    if (t.hp <= 0) {
      t.hp = 0;
      t.down = TARGET.respawn;
      this.stats.pops++;
      this.events.push('pop');
    }
  }

  private moveBullets(dt: number) {
    this.bullets = this.bullets.filter((b) => {
      const step = Math.hypot(b.vx, b.vy) * dt;
      const [dx, dy] = [b.vx / MG.speed, b.vy / MG.speed];
      for (const t of this.targets) {
        if (t.down > 0) continue;
        if (rayCircle(b.x, b.y, dx, dy, t.x, t.y, TARGET.radius) <= step) {
          this.damage(t, MG.damage);
          return false;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      return b.life > 0 && b.x >= 0 && b.x <= FIELD.width && b.y >= 0 && b.y <= FIELD.height;
    });
  }

  private drive(dt: number, intent: Intent) {
    const c = this.car;
    const [fx, fy] = [Math.cos(c.angle), Math.sin(c.angle)];
    const [rx, ry] = [-fy, fx];
    let forward = c.vx * fx + c.vy * fy;
    let side = c.vx * rx + c.vy * ry;
    const gas = clamp(intent.gas, -1, 1);

    if (gas > 0) {
      if (forward < 0) forward = Math.min(0, forward + CAR.brake * gas * dt);
      else forward = Math.min(CAR.topSpeed, forward + CAR.accel * gas * dt);
    } else if (gas < 0) {
      if (forward > 0) forward = Math.max(0, forward + CAR.brake * gas * dt);
      else forward = Math.max(-CAR.reverseTop, forward + CAR.reverseAccel * gas * dt);
    } else {
      forward -= Math.sign(forward) * Math.min(Math.abs(forward), CAR.roll * dt);
    }
    forward -= forward * CAR.drag * dt;
    if (intent.handbrake) forward -= Math.sign(forward) * Math.min(Math.abs(forward), CAR.handbrakeSlow * dt);
    side *= Math.exp(-(intent.handbrake ? CAR.handbrakeGrip : CAR.grip) * dt);

    // Steering turns harder the faster you go, up to full lock, and backwards when reversing.
    c.angle += clamp(intent.steer, -1, 1) * CAR.turn * clamp(forward / CAR.fullTurnAt, -1, 1) * dt;
    c.vx = fx * forward + rx * side;
    c.vy = fy * forward + ry * side;
  }

  /** Moves the car (it rolls on when you get out) and bumps it off walls, targets and cones. */
  private carHits(dt: number) {
    const c = this.car;
    if (!this.inCar) {
      // Coasts to a stop with nobody in it.
      const keep = Math.exp(-3 * dt);
      c.vx *= keep;
      c.vy *= keep;
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    const before = Math.hypot(c.vx, c.vy);
    let bumped = walls(c, CAR.radius, CAR.bounce);
    for (const t of this.targets) {
      if (t.down > 0) continue;
      const n = separate(c, CAR.radius, t.x, t.y, TARGET.radius);
      if (!n) continue;
      const into = c.vx * n[0] + c.vy * n[1];
      if (into < 0) {
        c.vx -= (1 + CAR.bounce) * into * n[0];
        c.vy -= (1 + CAR.bounce) * into * n[1];
        bumped = true;
      }
    }
    for (const k of this.cones) {
      const dx = k.x - c.x;
      const dy = k.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d >= CAR.radius + CONE.radius) continue;
      const [nx, ny] = d > 1e-6 ? [dx / d, dy / d] : [1, 0];
      k.x = c.x + nx * (CAR.radius + CONE.radius);
      k.y = c.y + ny * (CAR.radius + CONE.radius);
      // Cones fly off a bit faster than the car, the way it pushes them.
      const push = Math.max(0, c.vx * nx + c.vy * ny) * 1.3 + 1;
      k.vx = c.vx * 0.6 + nx * push;
      k.vy = c.vy * 0.6 + ny * push;
    }
    if (bumped && before > 4 && this.inCar) this.events.push('bump');
  }

  private moveCones(dt: number) {
    const keep = Math.exp(-CONE.friction * dt);
    for (const k of this.cones) {
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vx *= keep;
      k.vy *= keep;
      walls(k, CONE.radius, 0.5);
    }
  }
}
