import { bikeSpots, coinSpots, spawnSpot } from './city.ts';
import {
  BIKE_RADIUS, clamp, floorAt, isGrounded, JUMP, pushOut, stepFly, stepRide, stepWalk, WALKER_RADIUS,
} from './physics.ts';
import type { Body } from './physics.ts';
import { BONK_REACH, GAME_SECONDS, MOUNT_REACH, TICK_MS } from './shared.ts';
import type { Mode, State } from './shared.ts';
import { touchCar, Traffic } from './traffic.ts';

// Change these to tune the game. Times are in seconds.
const READY_SECONDS = 4;
const DONE_SECONDS = 7;
const CARS = 20;
const COIN_BACK_AFTER = 9;
/** How many coins you drop when something knocks you over. */
const COINS_LOST = 3;
const DROPPED_LASTS = 12;
/** Nobody can grab a dropped coin until it has bounced clear. */
const DROPPED_WAIT = 0.7;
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
  coins: number;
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

export interface Dropped { id: number; x: number; y: number; z: number; from: number; until: number }

const round = (n: number) => Math.round(n * 100) / 100;

export class Match {
  phase: State['phase'] = 'ready';
  players: Runner[];
  traffic: Traffic;
  bikes: Bike[] = bikeSpots.map((s, home) => ({ ...s, y: 0, home, ridden: false, leftAt: 0 }));
  /** When each coin comes back. Anything up to now means it's there. */
  coinsBackAt: number[] = coinSpots.map(() => 0);
  dropped: Dropped[] = [];
  now = 0;
  /** The server's clock when this tick ran, in milliseconds. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  private phaseEnds = READY_SECONDS;
  private random: () => number;
  private nextId = 1;

  constructor(ids: string[], random: () => number = Math.random) {
    this.random = random;
    this.traffic = new Traffic(CARS, random);
    this.players = ids.map((id, i): Runner => ({
      id, ...spawnSpot(i, ids.length), y: 0, vy: 0, vx: 0, vz: 0, speed: 0,
      mode: 'walk', coins: 0, bike: null, move: [0, 0], moveUntil: 0, seen: 0,
      jump: false, bonkedAt: -9, dizzyUntil: 0, safeUntil: 0,
    }));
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
    if (!p || this.phase !== 'play' || !this.isUp(p) || this.now - p.bonkedAt < BONK_WAIT) return;
    p.bonkedAt = this.now;
    for (const other of this.players) {
      if (!this.canBonk(p, other)) continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      const far = Math.hypot(dx, dz) || 1;
      this.launch(other, (dx / far) * 11, 10, (dz / far) * 11);
    }
  }

  /** Whether a swing right now would connect. */
  canBonk(p: Runner, other: Runner): boolean {
    if (other === p || !this.isUp(other) || this.isSafe(other) || Math.abs(other.y - p.y) > 2) return false;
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
    if (!p || this.phase !== 'play') return;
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
  }

  winnerIds(): string[] {
    const best = Math.max(0, ...this.players.map((p) => p.coins));
    return best > 0 ? this.players.filter((p) => p.coins === best).map((p) => p.id) : [];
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
      this.collectCoins();
    }
    this.tidyBikes();
    this.dropped = this.dropped.filter((c) => c.until > this.now);

    if (this.now < this.phaseEnds - 1e-6) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.now + GAME_SECONDS;
    } else if (this.phase === 'play') {
      this.phase = 'done';
      this.phaseEnds = this.now + DONE_SECONDS;
    } else {
      this.finished = true;
    }
  }

  private moveRunner(p: Runner): void {
    const jump = p.jump && this.phase === 'play';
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
      const [a, b] = this.phase === 'play' && p.moveUntil > this.now ? p.move : [0, 0];
      if (jump && isGrounded(p)) p.vy = JUMP;
      if (p.mode === 'walk') stepWalk(p, a, b, DT);
      else stepRide(p, b, a, DT);
    }
  }

  /** Sends someone tumbling, and scatters some of their coins. */
  private launch(p: Runner, vx: number, vy: number, vz: number): void {
    this.dropBike(p);
    p.mode = 'fly';
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.move = [0, 0];
    const lost = Math.min(COINS_LOST, p.coins);
    p.coins -= lost;
    const start = this.random() * Math.PI * 2;
    for (let i = 0; i < lost; i++) {
      const angle = start + (i / lost) * Math.PI * 2;
      const coin = { x: p.x + Math.sin(angle) * 3, y: p.y, z: p.z + Math.cos(angle) * 3 };
      pushOut(coin, WALKER_RADIUS);
      coin.y = floorAt(coin.x, coin.z, coin.y);
      this.dropped.push({
        id: this.nextId++, ...coin, from: this.now + DROPPED_WAIT, until: this.now + DROPPED_LASTS,
      });
    }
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
          if (this.isSafe(other)) continue;
          this.launch(other, Math.sin(p.yaw) * p.speed * 0.8, 12, Math.cos(p.yaw) * p.speed * 0.8);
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

  private collectCoins(): void {
    for (const p of this.players) {
      if (!this.isUp(p)) continue;
      const reach = p.mode === 'ride' ? 2.4 : 1.8;
      const isTouching = (x: number, y: number, z: number) =>
        Math.abs(p.y - y) < 2.5 && Math.hypot(p.x - x, p.z - z) < reach;
      coinSpots.forEach((c, i) => {
        if (this.coinsBackAt[i]! > this.now || !isTouching(c.x, 0, c.z)) return;
        this.coinsBackAt[i] = this.now + COIN_BACK_AFTER;
        p.coins++;
      });
      this.dropped = this.dropped.filter((c) => {
        if (c.from > this.now || !isTouching(c.x, c.y, c.z)) return true;
        p.coins++;
        return false;
      });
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

  view(): State {
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      players: this.players.map((p) => ({
        id: p.id,
        mode: p.mode,
        x: round(p.x),
        y: round(p.y),
        z: round(p.z),
        vy: round(p.vy),
        yaw: round(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))),
        speed: round(p.speed),
        coins: p.coins,
        bonking: this.now - p.bonkedAt < BONK_SHOWS,
        safe: this.isSafe(p),
        seen: p.seen,
      })),
      cars: this.traffic.cars.map((c) => [round(c.x), round(c.z), round(c.yaw)]),
      bikes: this.bikes.filter((b) => !b.ridden).map((b) => [round(b.x), round(b.y), round(b.z), round(b.yaw)]),
      taken: this.coinsBackAt.flatMap((at, i) => (at > this.now ? [i] : [])),
      dropped: this.dropped.map((c) => [c.id, round(c.x), round(c.y), round(c.z)]),
    };
  }
}
