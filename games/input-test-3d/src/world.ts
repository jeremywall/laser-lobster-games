/**
 * The 3D test ground: a walled field with targets to shoot, crates to climb, cones to knock about
 * and a car. It all runs in the browser, one step per frame. Distances are in meters and times in
 * seconds.
 *
 * The ground is x (east) by y (south), as in Input Test 2D, and z is height. Yaw is measured from
 * +x toward +y, so turning right raises it; pitch is up from level.
 */

export const FIELD = { width: 80, height: 50, /** How tall the walls round the field are. */ wall: 1.2 };

export const PLAYER = {
  radius: 0.4,
  /** Eye height above your feet. */
  eye: 1.6,
  /** Walking speed, m/s, times `sprint` while sprinting and `scopedSpeed` while scoped. */
  speed: 6,
  sprint: 1.6,
  scopedSpeed: 0.45,
  /** Take-off speed, m/s, and gravity, m/s². About 1.45 m high. */
  jump: 8,
  gravity: 22,
  /** Ledges this low are walked up without jumping. */
  step: 0.3,
};

/** How far you can look up or down, radians. */
export const PITCH_LIMIT = 1.45;

export const MG = {
  /** Shots per second while the trigger is held. */
  rate: 12,
  speed: 90,
  range: 40,
  /** Each shot wanders up to this far each way, in radians, and less while scoped. */
  spread: 0.035,
  scopedSpread: 0.012,
  damage: 1,
};

export const SNIPER = {
  /** Seconds between shots. */
  reload: 1.2,
  range: 120,
  /** Hip shots wander up to this far each way; scoped shots go dead straight. */
  hipSpread: 0.05,
  damage: 6,
};

/** Seconds a weapon swap takes before it can fire. */
export const SWAP_TIME = 0.25;

/** A round board on a post, its middle `height` up. Its post blocks walking out to `block`. */
export const TARGET = { radius: 0.8, height: 1.5, block: 0.5, hp: 12, respawn: 3 };
export const CONE = { radius: 0.35, height: 0.7, friction: 2.2 };
/** Crates are this wide each way, and each one stacked is 1 m tall. */
export const CRATE = { size: 1.4, layer: 1 };

export const CAR = {
  /** Collision circle round the middle; the body is 4.2 by 2 m and `height` tall. */
  radius: 1.3,
  length: 4.2,
  width: 2,
  height: 1.5,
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
  /** On foot: right (+) or left, and back (+) or forward, -1 to 1 each, relative to where you look. */
  move: [number, number];
  /** How far to turn this frame, radians: right (+) and up (+). */
  look: [number, number];
  fire: boolean;
  scope: boolean;
  sprint: boolean;
  /** Held: jumps whenever you're on the ground. */
  jump: boolean;
  /** Pressed this frame: pick a weapon, or swap to the other. */
  weapon: Weapon | 'swap' | null;
  /** Pressed this frame: get in or out of the car. */
  car: boolean;
  /** Pressed this frame: switch between first and third person. Only the camera cares. */
  view: boolean;
  /** In the car: steering -1 (left) to 1, and gas -1 (brake, then reverse) to 1. */
  steer: number;
  gas: number;
  handbrake: boolean;
}

export const idle = (): Intent => ({
  move: [0, 0], look: [0, 0], fire: false, scope: false, sprint: false, jump: false, weapon: null, car: false,
  view: false, steer: 0, gas: 0, handbrake: false,
});

export interface Vec3 { x: number; y: number; z: number }
export interface Body { x: number; y: number; vx: number; vy: number }
export interface Target { x: number; y: number; hp: number; /** Seconds until it's back, or 0 while standing. */ down: number; flash: number }
export interface Bullet extends Vec3 { vx: number; vy: number; vz: number; life: number }
export interface Trace { from: Vec3; to: Vec3; life: number }
/** A stack of crates: its footprint and top. */
export interface Crate { x: number; y: number; layers: number }

/** What a shot meets first. */
export interface Hit { dist: number; what: 'target' | 'crate' | 'car' | 'ground' | 'wall' | 'nothing'; target?: Target }

/** Things that happened this step, for rumble and effects. */
export type Event = 'mg' | 'sniper' | 'hit' | 'pop' | 'enter' | 'exit' | 'bump' | 'jump' | 'land';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The direction you look, as a unit vector. */
export function lookDir(yaw: number, pitch: number): Vec3 {
  return { x: Math.cos(pitch) * Math.cos(yaw), y: Math.cos(pitch) * Math.sin(yaw), z: Math.sin(pitch) };
}

/** Where a ray from `o` going `d` (unit length) first meets a ball, or Infinity. */
export function raySphere(o: Vec3, d: Vec3, c: Vec3, r: number): number {
  const [ox, oy, oz] = [c.x - o.x, c.y - o.y, c.z - o.z];
  const along = ox * d.x + oy * d.y + oz * d.z;
  const miss = ox * ox + oy * oy + oz * oz - along * along;
  if (miss > r * r) return Infinity;
  const t = along - Math.sqrt(r * r - miss);
  return t >= 0 ? t : Infinity;
}

/** Where a ray first enters a box (lo to hi on each axis), or Infinity. A ray starting inside misses. */
export function rayBox(o: Vec3, d: Vec3, lo: Vec3, hi: Vec3): number {
  let near = -Infinity;
  let far = Infinity;
  for (const k of ['x', 'y', 'z'] as const) {
    if (Math.abs(d[k]) < 1e-12) {
      if (o[k] < lo[k] || o[k] > hi[k]) return Infinity;
      continue;
    }
    let t1 = (lo[k] - o[k]) / d[k];
    let t2 = (hi[k] - o[k]) / d[k];
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1);
    far = Math.min(far, t2);
  }
  return near <= far && near >= 0 ? near : Infinity;
}

/** Pushes a circle out of another one. Returns the push direction, or null if they don't touch. */
function separate(a: { x: number; y: number }, ar: number, bx: number, by: number, br: number): [number, number] | null {
  const dx = a.x - bx;
  const dy = a.y - by;
  const d = Math.hypot(dx, dy);
  if (d >= ar + br) return null;
  const [nx, ny] = d > 1e-6 ? [dx / d, dy / d] : [1, 0];
  a.x = bx + nx * (ar + br);
  a.y = by + ny * (ar + br);
  return [nx, ny];
}

/** The footprint of a crate stack. */
const footprint = (c: Crate) => {
  const h = CRATE.size / 2;
  return { x0: c.x - h, y0: c.y - h, x1: c.x + h, y1: c.y + h };
};

/** Pushes a circle out of a crate stack's footprint. Returns the push direction, or null if they don't touch. */
function separateBox(a: { x: number; y: number }, r: number, crate: Crate): [number, number] | null {
  const f = footprint(crate);
  const cx = clamp(a.x, f.x0, f.x1);
  const cy = clamp(a.y, f.y0, f.y1);
  const dx = a.x - cx;
  const dy = a.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= r) return null;
  if (d > 1e-6) {
    a.x = cx + (dx / d) * r;
    a.y = cy + (dy / d) * r;
    return [dx / d, dy / d];
  }
  // The middle is inside: out through the nearest side.
  const sides: [number, number, number][] = [[a.x - f.x0, -1, 0], [f.x1 - a.x, 1, 0], [a.y - f.y0, 0, -1], [f.y1 - a.y, 0, 1]];
  const [, nx, ny] = sides.reduce((best, s) => (s[0] < best[0] ? s : best));
  if (nx) a.x = (nx < 0 ? f.x0 : f.x1) + nx * r;
  else a.y = (ny < 0 ? f.y0 : f.y1) + ny * r;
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
  /** `z` is how high your feet are. */
  player = { x: 16, y: 25, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: true };
  car = { x: 46, y: 38, vx: 0, vy: 0, angle: 0 };
  inCar = false;
  weapon: Weapon = 'mg';
  scoped = false;
  sprinting = false;
  /** Seconds until the weapon can fire again. */
  cooldown = 0;
  /**
   * Where the camera is, when it isn't at your eyes (third person). Shots then go from the gun
   * toward whatever is under the middle of the screen, so the crosshair stays true.
   */
  aimFrom: Vec3 | null = null;
  bullets: Bullet[] = [];
  traces: Trace[] = [];
  targets: Target[] = [];
  cones: Body[] = [];
  crates: Crate[] = [];
  stats = { shots: 0, hits: 0, pops: 0, jumps: 0 };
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
    // A staircase of crates to jump up, 1, 2 and 3 high, and a few lone ones.
    for (let i = 0; i < 3; i++) this.crates.push({ x: 18 + i * CRATE.size, y: 32, layers: i + 1 });
    for (const [x, y] of [[10, 16], [26, 14], [34, 30]] as const) this.crates.push({ x, y, layers: 1 });
  }

  private addTarget(x: number, y: number) {
    this.targets.push({ x, y, hp: TARGET.hp, down: 0, flash: 0 });
  }

  /** Spread from -1 to 1, as a share of the most a shot may wander. */
  private wobble(): number {
    return this.random() * 2 - 1;
  }

  /** Where the player is on the ground: in the car, that's the car. */
  get position(): { x: number; y: number } {
    return this.inCar ? this.car : this.player;
  }

  get carSpeed(): number {
    return Math.hypot(this.car.vx, this.car.vy);
  }

  /** Your eyes. */
  get eye(): Vec3 {
    const p = this.player;
    return { x: p.x, y: p.y, z: p.z + PLAYER.eye };
  }

  /** Where shots leave from: just in front of your eyes. */
  get muzzle(): Vec3 {
    const p = this.player;
    return { x: p.x + Math.cos(p.yaw) * 0.3, y: p.y + Math.sin(p.yaw) * 0.3, z: p.z + PLAYER.eye - 0.1 };
  }

  /** The ground under you, counting any crate you're over and high enough to stand on. */
  floorAt(x: number, y: number, feet: number): number {
    let floor = 0;
    const edge = PLAYER.radius * 0.5;
    for (const c of this.crates) {
      const f = footprint(c);
      const top = c.layers * CRATE.layer;
      if (x > f.x0 - edge && x < f.x1 + edge && y > f.y0 - edge && y < f.y1 + edge && top <= feet + PLAYER.step) {
        floor = Math.max(floor, top);
      }
    }
    return floor;
  }

  /** What a ray from `o` going `d` (unit length) meets first, out to `max`. */
  cast(o: Vec3, d: Vec3, max: number): Hit {
    let hit: Hit = { dist: max, what: 'nothing' };
    const closer = (dist: number, what: Hit['what'], target?: Target) => {
      if (dist < hit.dist) hit = { dist, what, target };
    };
    for (const t of this.targets) {
      if (t.down === 0) closer(raySphere(o, d, { x: t.x, y: t.y, z: TARGET.height }, TARGET.radius), 'target', t);
    }
    for (const c of this.crates) {
      const f = footprint(c);
      closer(rayBox(o, d, { x: f.x0, y: f.y0, z: 0 }, { x: f.x1, y: f.y1, z: c.layers * CRATE.layer }), 'crate');
    }
    // The car, turned into its own frame so it's a plain box.
    const k = this.car;
    const [fx, fy] = [Math.cos(k.angle), Math.sin(k.angle)];
    const rel = { x: o.x - k.x, y: o.y - k.y };
    const lo = { x: rel.x * fx + rel.y * fy, y: -rel.x * fy + rel.y * fx, z: o.z };
    const ld = { x: d.x * fx + d.y * fy, y: -d.x * fy + d.y * fx, z: d.z };
    if (!this.inCar) {
      closer(rayBox(lo, ld, { x: -CAR.length / 2, y: -CAR.width / 2, z: 0 }, { x: CAR.length / 2, y: CAR.width / 2, z: CAR.height }), 'car');
    }
    if (d.z < 0) closer(-o.z / d.z, 'ground');
    const tx = d.x > 0 ? (FIELD.width - o.x) / d.x : d.x < 0 ? -o.x / d.x : Infinity;
    const ty = d.y > 0 ? (FIELD.height - o.y) / d.y : d.y < 0 ? -o.y / d.y : Infinity;
    const tw = Math.min(tx, ty);
    // Over the top of the wall, it flies on out of the field.
    if (o.z + d.z * tw <= FIELD.wall) closer(tw, 'wall');
    return hit;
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
      p.z = this.floorAt(p.x, p.y, 0);
      p.vz = 0;
      p.onGround = true;
      p.yaw = a;
      p.pitch = 0;
      this.inCar = false;
      this.events.push('exit');
    } else if (Math.hypot(p.x - this.car.x, p.y - this.car.y) <= CAR.enterRange && p.z < CAR.height) {
      this.inCar = true;
      this.scoped = false;
      this.sprinting = false;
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
    p.yaw += intent.look[0];
    p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));
    p.pitch = clamp(p.pitch + intent.look[1], -PITCH_LIMIT, PITCH_LIMIT);

    // Moving is relative to where you look: forward is the way you face, flat on the ground.
    let [right, back] = intent.move;
    const size = Math.hypot(right, back);
    if (size > 1) [right, back] = [right / size, back / size];
    const [fx, fy] = [Math.cos(p.yaw), Math.sin(p.yaw)];
    const [rx, ry] = [-fy, fx];
    // Sprinting only while heading forward, and never while scoped.
    this.sprinting = intent.sprint && !this.scoped && back < -0.3;
    const speed = PLAYER.speed * (this.scoped ? PLAYER.scopedSpeed : this.sprinting ? PLAYER.sprint : 1);
    p.vx = (rx * right - fx * back) * speed;
    p.vy = (ry * right - fy * back) * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PLAYER.radius, FIELD.width - PLAYER.radius);
    p.y = clamp(p.y, PLAYER.radius, FIELD.height - PLAYER.radius);
    for (const t of this.targets) if (t.down === 0) separate(p, PLAYER.radius, t.x, t.y, TARGET.block);
    if (p.z < CAR.height) separate(p, PLAYER.radius, this.car.x, this.car.y, CAR.radius);
    for (const c of this.crates) if (p.z < c.layers * CRATE.layer - PLAYER.step) separateBox(p, PLAYER.radius, c);

    // Jumping and falling, onto crates and off them.
    if (p.onGround && intent.jump) {
      p.vz = PLAYER.jump;
      p.onGround = false;
      this.stats.jumps++;
      this.events.push('jump');
    }
    const floor = this.floorAt(p.x, p.y, p.z);
    if (p.onGround && p.z - floor > PLAYER.step) p.onGround = false;
    if (!p.onGround) {
      p.vz -= PLAYER.gravity * dt;
      p.z += p.vz * dt;
      if (p.z <= floor && p.vz <= 0) {
        p.z = floor;
        p.vz = 0;
        p.onGround = true;
        this.events.push('land');
      }
    } else {
      p.z = floor;
    }

    // Time left over from the last shot counts toward the next, so the rate is right at any frame rate.
    this.cooldown -= dt;
    if (!intent.fire) this.cooldown = Math.max(0, this.cooldown);
    // Loop so a slow frame still fires every shot it should have.
    while (intent.fire && this.cooldown <= 1e-9) {
      if (this.weapon === 'mg') this.fireMg();
      else this.fireSniper();
    }
  }

  /**
   * Which way a shot leaves the gun: at whatever is under the crosshair, then wandering up to
   * `spread` each way.
   */
  private shotDir(spread: number): Vec3 {
    const p = this.player;
    const look = lookDir(p.yaw, p.pitch);
    let dir = look;
    if (this.aimFrom) {
      const far = this.cast(this.aimFrom, look, SNIPER.range).dist;
      const m = this.muzzle;
      const to = { x: this.aimFrom.x + look.x * far - m.x, y: this.aimFrom.y + look.y * far - m.y, z: this.aimFrom.z + look.z * far - m.z };
      const len = Math.hypot(to.x, to.y, to.z);
      // Unless the crosshair is on something behind the gun, such as the ground at your heels.
      if (len > 1e-6 && to.x * look.x + to.y * look.y + to.z * look.z > 1) dir = { x: to.x / len, y: to.y / len, z: to.z / len };
    }
    if (spread === 0) return dir;
    const yaw = Math.atan2(dir.y, dir.x) + this.wobble() * spread;
    const pitch = Math.asin(clamp(dir.z, -1, 1)) + this.wobble() * spread;
    return lookDir(yaw, pitch);
  }

  private fireMg() {
    const d = this.shotDir(this.scoped ? MG.scopedSpread : MG.spread);
    const m = this.muzzle;
    this.bullets.push({ ...m, vx: d.x * MG.speed, vy: d.y * MG.speed, vz: d.z * MG.speed, life: MG.range / MG.speed });
    this.cooldown += 1 / MG.rate;
    this.stats.shots++;
    this.events.push('mg');
  }

  private fireSniper() {
    const d = this.shotDir(this.scoped ? 0 : SNIPER.hipSpread);
    const m = this.muzzle;
    const hit = this.cast(m, d, SNIPER.range);
    if (hit.target) this.damage(hit.target, SNIPER.damage);
    this.traces.push({ from: m, to: { x: m.x + d.x * hit.dist, y: m.y + d.y * hit.dist, z: m.z + d.z * hit.dist }, life: 0.3 });
    this.cooldown += SNIPER.reload;
    this.stats.shots++;
    this.events.push('sniper');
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
      const step = MG.speed * dt;
      const d = { x: b.vx / MG.speed, y: b.vy / MG.speed, z: b.vz / MG.speed };
      const hit = this.cast(b, d, step);
      if (hit.what !== 'nothing') {
        if (hit.target) this.damage(hit.target, MG.damage);
        return false;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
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

  /** Moves the car (it rolls on when you get out) and bumps it off walls, targets, crates and cones. */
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
    const bounce = (n: [number, number] | null) => {
      if (!n) return;
      const into = c.vx * n[0] + c.vy * n[1];
      if (into < 0) {
        c.vx -= (1 + CAR.bounce) * into * n[0];
        c.vy -= (1 + CAR.bounce) * into * n[1];
        bumped = true;
      }
    };
    for (const t of this.targets) if (t.down === 0) bounce(separate(c, CAR.radius, t.x, t.y, TARGET.block));
    for (const k of this.crates) bounce(separateBox(c, CAR.radius, k));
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
      for (const c of this.crates) {
        const n = separateBox(k, CONE.radius, c);
        if (n) {
          const into = k.vx * n[0] + k.vy * n[1];
          if (into < 0) {
            k.vx -= 1.5 * into * n[0];
            k.vy -= 1.5 * into * n[1];
          }
        }
      }
    }
  }
}
