import { line, LINES, ROAD } from './city.ts';
import { clamp } from './physics.ts';

/** Cars that follow the streets, keep right, queue politely, and never stop for lobsters. */

export const CAR_LENGTH = 4.8;
export const CAR_WIDTH = 2.4;
const LANE = 3.5;
const STREET = 36;
/** Where cars wait for a busy crossing. */
const STOP_AT = STREET - 3;
const SPACE = 8;

// Directions: 0 is +x, 1 is +z, 2 is -x, 3 is -z.
const DX = [1, 0, -1, 0] as const;
const DZ = [0, 1, 0, -1] as const;

interface Turn { to: number; length: number; done: number }

export interface Car {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  topSpeed: number;
  /** The crossing it left, which way it's going, and how far it has got. */
  i: number;
  j: number;
  dir: number;
  along: number;
  turn: Turn | null;
}

const inCity = (i: number, j: number) => i >= 0 && j >= 0 && i < LINES && j < LINES;

/** A point in the right-hand lane, `distance` past crossing (i, j). */
function lanePoint(i: number, j: number, dir: number, distance: number): [number, number] {
  const dx = DX[dir]!;
  const dz = DZ[dir]!;
  return [line(i) + dx * distance - dz * LANE, line(j) + dz * distance + dx * LANE];
}

export class Traffic {
  cars: Car[] = [];
  /** Which car is in each crossing. */
  private crossings = new Map<string, Car>();
  private random: () => number;

  constructor(count: number, random: () => number) {
    this.random = random;
    const streets: { i: number; j: number; dir: number }[] = [];
    for (let i = 0; i < LINES; i++) {
      for (let j = 0; j < LINES; j++) {
        for (let dir = 0; dir < 4; dir++) {
          if (inCity(i + DX[dir]!, j + DZ[dir]!)) streets.push({ i, j, dir });
        }
      }
    }
    for (let n = 0; n < count && streets.length > 0; n++) {
      const [street] = streets.splice(Math.floor(random() * streets.length), 1);
      const car: Car = {
        ...street!, x: 0, z: 0, yaw: 0, speed: 8, topSpeed: 10 + random() * 5,
        along: 8 + random() * 16, turn: null,
      };
      this.place(car);
      this.cars.push(car);
    }
  }

  step(dt: number): void {
    for (const car of this.cars) {
      if (car.turn) this.cross(car, car.turn, dt);
      else this.drive(car, dt);
      this.place(car);
    }
  }

  private drive(car: Car, dt: number): void {
    const i = car.i + DX[car.dir]!;
    const j = car.j + DZ[car.dir]!;
    const key = `${i},${j}`;
    let room = Infinity;
    for (const other of this.cars) {
      if (other === car || other.turn || other.i !== car.i || other.j !== car.j || other.dir !== car.dir) continue;
      if (other.along > car.along) room = Math.min(room, other.along - car.along - SPACE);
    }
    // Slow down for a busy crossing, but roll straight through a clear one.
    const held = this.crossings.get(key);
    if (held && held !== car) room = Math.min(room, STOP_AT - car.along);
    this.speedUp(car, room, dt);
    car.along += car.speed * dt;
    if (car.along > 6 && this.crossings.get(`${car.i},${car.j}`) === car) {
      this.crossings.delete(`${car.i},${car.j}`);
    }
    if (car.along < STOP_AT) return;
    if (held && held !== car) {
      car.along = STOP_AT;
      car.speed = 0;
      return;
    }
    const choices = [0, 1, 2, 3].filter((dir) =>
      dir !== (car.dir + 2) % 4 && inCity(i + DX[dir]!, j + DZ[dir]!)
      && !this.cars.some((c) => !c.turn && c.i === i && c.j === j && c.dir === dir && c.along < SPACE + 2));
    if (choices.length === 0) {
      car.along = STOP_AT;
      car.speed = 0;
      return;
    }
    this.crossings.set(key, car);
    const to = choices[Math.floor(this.random() * choices.length)]!;
    const straight = to === car.dir;
    const right = to === (car.dir + 1) % 4;
    // It starts from the stop line, a little before the crossing itself.
    const length = STREET - STOP_AT + (straight ? ROAD : right ? 5.5 : 17);
    car.turn = { to, length, done: car.along - STOP_AT };
    car.along = STOP_AT;
  }

  private cross(car: Car, turn: Turn, dt: number): void {
    this.speedUp(car, turn.to === car.dir ? Infinity : 6, dt);
    turn.done += Math.max(car.speed, 3) * dt;
    if (turn.done < turn.length) return;
    car.i += DX[car.dir]!;
    car.j += DZ[car.dir]!;
    car.dir = turn.to;
    car.along = turn.done - turn.length;
    car.turn = null;
  }

  private speedUp(car: Car, room: number, dt: number): void {
    const wanted = Math.min(car.topSpeed, Math.max(0, room) * 1.6);
    car.speed += clamp(wanted - car.speed, -30 * dt, 8 * dt);
  }

  private place(car: Car): void {
    if (!car.turn) {
      [car.x, car.z] = lanePoint(car.i, car.j, car.dir, ROAD / 2 + car.along);
      car.yaw = Math.atan2(DX[car.dir]!, DZ[car.dir]!);
      return;
    }
    // Curve from one lane to the other, by way of the corner where they meet.
    const i = car.i + DX[car.dir]!;
    const j = car.j + DZ[car.dir]!;
    const { to } = car.turn;
    const [ax, az] = lanePoint(car.i, car.j, car.dir, ROAD / 2 + STOP_AT);
    const [cx, cz] = lanePoint(i, j, to, ROAD / 2);
    const [bx, bz] = to === car.dir ? [(ax + cx) / 2, (az + cz) / 2] : DX[car.dir] ? [cx, az] : [ax, cz];
    const t = Math.min(1, car.turn.done / car.turn.length);
    const u = 1 - t;
    car.x = u * u * ax + 2 * u * t * bx + t * t * cx;
    car.z = u * u * az + 2 * u * t * bz + t * t * cz;
    car.yaw = Math.atan2(u * (bx - ax) + t * (cx - bx), u * (bz - az) + t * (cz - bz));
  }
}

/** How deep a circle overlaps a car, and the way out. Null if they aren't touching. */
export function touchCar(car: { x: number; z: number; yaw: number }, x: number, z: number, radius: number) {
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  const dx = x - car.x;
  const dz = z - car.z;
  const forward = dx * sin + dz * cos;
  const side = dx * cos - dz * sin;
  const overLength = CAR_LENGTH / 2 + radius - Math.abs(forward);
  const overWidth = CAR_WIDTH / 2 + radius - Math.abs(side);
  if (overLength <= 0 || overWidth <= 0) return null;
  const out = overLength < overWidth
    ? [Math.sign(forward) * sin * overLength, Math.sign(forward) * cos * overLength]
    : [Math.sign(side) * cos * overWidth, -Math.sign(side) * sin * overWidth];
  return { outX: out[0]!, outZ: out[1]! };
}
