import { bikeSpots, spawnSpot } from './city.ts';
import {
  BIKE_RADIUS, clamp, floorAt, isGrounded, JUMP, pushOut, stepFly, stepRide, stepWalk, WALKER_RADIUS,
} from './physics.ts';
import type { Body } from './physics.ts';
import { BONK_REACH, GAME_SECONDS, MOUNT_REACH, TICK_MS } from './shared.ts';
import type { Mode, State } from './shared.ts';
import { touchCar, Traffic } from './traffic.ts';

// Change these to tune the game. Times are in seconds.
/** The seeker waits this long, blind, while everyone else runs and hides. */
const READY_SECONDS = 12;
const DONE_SECONDS = 7;
const CARS = 20;
const DIZZY_SECONDS = 1;
const SAFE_SECONDS = 2;
const BONK_WAIT = 0.6;
const BONK_SHOWS = 0.3;
/** Riding faster than this into someone sends them flying. */
const RAM_SPEED = 10;
/** Motorcycles left lying around go home after this long. */
const BIKE_HOME_AFTER = 20;
/** Keep still if a player's browser goes quiet. */
const INPUT_LASTS = 1.5;
/** Jump higher than this and a car passes underneath. */
const CAR_HEIGHT = 1.6;

const DT = TICK_MS / 1000;

export interface Runner extends Body {
  id: string;
  mode: Mode;
  vx: number;
  vz: number;
  /** Looking for hiders. */
  seeker: boolean;
  bike: Bike | null;
  move: [number, number];
  moveUntil: number;
  seen: number;
  jump: boolean;
  bonkedAt: number;
  dizzyUntil: number;
  safeUntil: number;
}

export interface Bike {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Which parking spot it belongs to. */
  home: number;
  ridden: boolean;
  leftAt: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

export class Match {
  phase: State['phase'] = 'ready';
  players: Runner[];
  traffic: Traffic;
  bikes: Bike[] = bikeSpots.map((s, home) => ({ ...s, y: 0, home, ridden: false, leftAt: 0 }));
  now = 0;
  /** When this tick was due, in ms since the round began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  private phaseEnds = READY_SECONDS;
  private random: () => number;
  /** Who won. Filled in when the round ends. */
  winners: string[] = [];

  constructor(ids: string[], random: () => number = Math.random) {
    this.random = random;
    this.traffic = new Traffic(CARS, random);
    this.players = ids.map((id, i): Runner => ({
      id, ...spawnSpot(i, ids.length), y: 0, vy: 0, vx: 0, vz: 0, speed: 0,
      mode: 'walk', seeker: false, bike: null, move: [0, 0], moveUntil: 0, seen: 0,
      jump: false, bonkedAt: -9, dizzyUntil: 0, safeUntil: 0,
    }));
    // Someone seeks from the start. Alone, there's no one to seek, so you just practise hiding.
    if (this.players.length > 1) this.players[Math.floor(random() * this.players.length)]!.seeker = true;
  }

  // --- What players can do ---

  steer(id: string, a: number, b: number, ride: boolean, n: number): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    if (ride !== (p.mode === 'ride')) return;
    if (ride) {
      p.move = [clamp(a, -1, 1), clamp(b, -1, 1)];
    } else {
      const shrink = Math.max(1, Math.hypot(a, b));
      p.move = [a / shrink, b / shrink];
    }
    p.moveUntil = this.now + INPUT_LASTS;
  }

  jump(id: string): void {
    const p = this.find(id);
    if (p && this.isUp(p)) p.jump = true;
  }

  bonk(id: string): void {
    const p = this.find(id);
    if (!p || !p.seeker || this.phase !== 'play' || !this.isUp(p) || this.now - p.bonkedAt < BONK_WAIT) return;
    p.bonkedAt = this.now;
    for (const other of this.players) {
      if (!this.canBonk(p, other)) continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      const far = Math.hypot(dx, dz) || 1;
      this.tag(other, (dx / far) * 11, 10, (dz / far) * 11);
    }
  }

  /** A hider got caught, so they go flying and join the seekers. */
  private tag(p: Runner, vx: number, vy: number, vz: number): void {
    this.launch(p, vx, vy, vz);
    p.seeker = true;
  }

  /** Whether a swing right now would tag someone. Only seekers swing, and only at hiders. */
  canBonk(p: Runner, other: Runner): boolean {
    if (!p.seeker || other.seeker || other === p || !this.isUp(other) || this.isSafe(other) || Math.abs(other.y - p.y) > 2) return false;
    const dx = other.x - p.x;
    const dz = other.z - p.z;
    const far = Math.hypot(dx, dz);
    if (far > BONK_REACH + (p.mode === 'ride' ? 0.8 : 0)) return false;
    // Anyone who isn't behind you counts, so it's easy to land.
    return far < 1 || dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw) > 0;
  }

  /** Hops on the nearest motorcycle, or off the one you're riding. */
  useBike(id: string): void {
    const p = this.find(id);
    if (!p || this.phase === 'done' || (p.seeker && this.phase === 'ready')) return;
    if (p.mode === 'ride') {
      this.dropBike(p);
      p.mode = 'walk';
      p.move = [0, 0];
      p.x += Math.cos(p.yaw) * 1.4;
      p.z -= Math.sin(p.yaw) * 1.4;
      pushOut(p, WALKER_RADIUS);
      return;
    }
    if (p.mode !== 'walk') return;
    const bike = this.bikeNear(p);
    if (!bike) return;
    bike.ridden = true;
    p.mode = 'ride';
    p.bike = bike;
    p.move = [0, 0];
    p.vy = 0;
    p.speed = 0;
    ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw } = bike);
  }

  bikeNear(p: Runner): Bike | undefined {
    const far = (b: Bike) => Math.hypot(b.x - p.x, b.z - p.z);
    return this.bikes
      .filter((b) => !b.ridden && far(b) < MOUNT_REACH && Math.abs(b.y - p.y) < 2)
      .sort((a, b) => far(a) - far(b))[0];
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    this.dropBike(p);
    this.players = this.players.filter((other) => other !== p);
    // Keep the game going if the only seeker walks out.
    if (this.players.length > 1 && !this.players.some((o) => o.seeker)) {
      this.players[Math.floor(this.random() * this.players.length)]!.seeker = true;
    }
  }

  hiders(): Runner[] {
    return this.players.filter((p) => !p.seeker);
  }

  /** Hiders who are still free win. If they were all caught, the seekers win. */
  winnerIds(): string[] {
    const hiders = this.hiders();
    return (hiders.length > 0 ? hiders : this.players).map((p) => p.id);
  }

  isUp(p: Runner): boolean {
    return p.mode === 'walk' || p.mode === 'ride';
  }

  isSafe(p: Runner): boolean {
    return p.safeUntil > this.now;
  }

  private find(id: string): Runner | undefined {
    return this.players.find((p) => p.id === id);
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    this.traffic.step(DT);
    for (const p of this.players) this.moveRunner(p);
    if (this.phase === 'play') {
      this.keepApart();
      for (const p of this.players) this.checkCars(p);
    }
    this.tidyBikes();

    // Everyone's been caught.
    if (this.phase === 'play' && this.players.length > 1 && this.hiders().length === 0) {
      this.phaseEnds = this.now;
    }

    if (this.now < this.phaseEnds - 1e-6) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.now + GAME_SECONDS;
    } else if (this.phase === 'play') {
      this.phase = 'done';
      this.winners = this.winnerIds();
      this.phaseEnds = this.now + DONE_SECONDS;
    } else {
      this.finished = true;
    }
  }

  private moveRunner(p: Runner): void {
    // The seeker stays put until the countdown ends. Everyone else can already run.
    const free = this.phase === 'play' || (this.phase === 'ready' && !p.seeker);
    const jump = p.jump && free;
    p.jump = false;
    if (p.mode === 'fly') {
      if (!stepFly(p, DT)) return;
      p.mode = 'dizzy';
      p.dizzyUntil = this.now + DIZZY_SECONDS;
    } else if (p.mode === 'dizzy') {
      if (p.dizzyUntil > this.now) return;
      p.mode = 'walk';
      p.safeUntil = this.now + SAFE_SECONDS;
    } else {
      const [a, b] = free && p.moveUntil > this.now ? p.move : [0, 0];
      if (jump && isGrounded(p)) p.vy = JUMP;
      if (p.mode === 'walk') stepWalk(p, a, b, DT);
      else stepRide(p, b, a, DT);
    }
  }

  /** Sends someone tumbling. */
  private launch(p: Runner, vx: number, vy: number, vz: number): void {
    this.dropBike(p);
    p.mode = 'fly';
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.move = [0, 0];
  }

  private dropBike(p: Runner): void {
    const { bike } = p;
    p.speed = 0;
    if (!bike) return;
    p.bike = null;
    Object.assign(bike, {
      x: p.x, y: floorAt(p.x, p.z, p.y), z: p.z, yaw: p.yaw, ridden: false, leftAt: this.now,
    });
  }

  /** Stops people standing inside each other, unless one is fast enough to ram. */
  private keepApart(): void {
    const radiusOf = (p: Runner) => (p.mode === 'ride' ? BIKE_RADIUS : WALKER_RADIUS);
    for (const p of this.players) {
      for (const other of this.players) {
        if (p === other || !this.isUp(p) || !this.isUp(other) || Math.abs(p.y - other.y) > 1.5) continue;
        const dx = other.x - p.x;
        const dz = other.z - p.z;
        const far = Math.hypot(dx, dz);
        const reach = radiusOf(p) + radiusOf(other);
        if (far >= reach) continue;
        const toward = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) * p.speed > 0;
        if (Math.abs(p.speed) > RAM_SPEED && toward && other.mode === 'walk') {
          if (!p.seeker || other.seeker) continue;
          if (this.isSafe(other)) continue;
          this.tag(other, Math.sin(p.yaw) * p.speed * 0.8, 12, Math.cos(p.yaw) * p.speed * 0.8);
          p.speed *= 0.6;
          continue;
        }
        const push = (reach - far) / 2;
        const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
        other.x += nx * push;
        other.z += nz * push;
        pushOut(other, radiusOf(other));
      }
    }
  }

  private checkCars(p: Runner): void {
    if (!this.isUp(p) || this.isSafe(p) || p.y > CAR_HEIGHT) return;
    const radius = p.mode === 'ride' ? BIKE_RADIUS : WALKER_RADIUS;
    for (const car of this.traffic.cars) {
      const touch = touchCar(car, p.x, p.z, radius);
      if (!touch) continue;
      if (car.speed < 2 && Math.abs(p.speed) < RAM_SPEED) {
        p.x += touch.outX;
        p.z += touch.outZ;
        pushOut(p, radius);
        continue;
      }
      // Whoever was moving, you get the speed, a sideways nudge, and a big lift.
      const out = Math.hypot(touch.outX, touch.outZ) || 1;
      this.launch(
        p,
        Math.sin(car.yaw) * car.speed * 1.1 + Math.sin(p.yaw) * p.speed * 0.5 + (touch.outX / out) * 5,
        15 + Math.max(car.speed, Math.abs(p.speed)) * 0.3,
        Math.cos(car.yaw) * car.speed * 1.1 + Math.cos(p.yaw) * p.speed * 0.5 + (touch.outZ / out) * 5,
      );
      return;
    }
  }

  private tidyBikes(): void {
    for (const bike of this.bikes) {
      if (bike.ridden) continue;
      for (const car of this.traffic.cars) {
        const touch = bike.y < CAR_HEIGHT && touchCar(car, bike.x, bike.z, BIKE_RADIUS);
        if (!touch) continue;
        bike.x += touch.outX;
        bike.z += touch.outZ;
        pushOut(bike, BIKE_RADIUS);
      }
      if (this.now - bike.leftAt > BIKE_HOME_AFTER) Object.assign(bike, bikeSpots[bike.home], { y: 0 });
    }
  }

  /** What this player may see. The seeker doesn't see where everyone hides during the countdown. */
  view(viewer?: string): State {
    const blind = this.phase === 'ready' && !!viewer && this.find(viewer)?.seeker === true;
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      free: this.hiders().length,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      players: this.players.filter((p) => !blind || p.seeker).map((p) => ({
        id: p.id,
        mode: p.mode,
        x: round(p.x),
        y: round(p.y),
        z: round(p.z),
        vy: round(p.vy),
        yaw: round(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))),
        speed: round(p.speed),
        seeker: p.seeker,
        bonking: this.now - p.bonkedAt < BONK_SHOWS,
        safe: this.isSafe(p),
        seen: p.seen,
      })),
      cars: this.traffic.cars.map((c) => [round(c.x), round(c.z), round(c.yaw)]),
      bikes: this.bikes.filter((b) => !b.ridden).map((b) => [round(b.x), round(b.y), round(b.z), round(b.yaw)]),
      winners: this.winners,
    };
  }
}
