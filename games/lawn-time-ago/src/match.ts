import { autoDrive } from './driver.ts';
import { fromSpot, groundFor, inPond, LAST_AGE, noHistory, safeSpot, SPOTS, youngSpots } from './history.ts';
import type { Ground } from './history.ts';
import { Lawn } from './lawn.ts';
import { clamp, collide, newBody, stepMower } from './physics.ts';
import type { Body, Drive } from './physics.ts';
import type { LawnView, MowerView, Result, State } from './shared.ts';
import { gap, gridSpot, LENGTH, locate, pointAt } from './track.ts';
import {
  BUMP_FELT, DECK, DONE_SECONDS, DUNK_SECONDS, GRASS_POINTS, HEDGE_SLOW, LAST_CHANCE_SECONDS, MAX_AGE_SECONDS, PLACE_POINTS,
  READY_SECONDS, RELEASE_GAP, RELEASE_SPEED, SPOT_REACH, STORM_SECONDS, STUCK_DISTANCE, STUCK_SECONDS, TICK_MS,
} from './tuning.ts';

const DT = TICK_MS / 1000;

export interface Mower extends Body {
  id: string;
  /** Their number in `Match.crew`, which the lawn uses. */
  number: number;
  drive: Drive;
  /** The last `n` we got from their browser. */
  seen: number;
  /** How far round this lap they've got, in units. It starts a bit below zero, behind the line, and driving backward takes it down. */
  progress: number;
  /** Where on the lap they were last tick, so the next tick knows how far they went. */
  s: number;
  hold: number;
  dunk: number;
  bumps: number;
  hit: number;
  /** Squares of grass cut, all race. */
  cut: number;
  /** Seconds into the race when they finished, or -1. */
  finishedAt: number;
  /** For spotting someone who's stuck: where they were, and how long they've been trying to leave. */
  stuck: { x: number; z: number; time: number };
}

/** On the track and in charge of their own mower. */
const racing = (m: Mower) => m.hold <= 0 && m.dunk <= 0 && m.finishedAt < 0;

export class Match {
  phase: State['phase'] = 'ready';
  age = 0;
  /** Seconds left in `ready`, `storm` and `done`; seconds since this age began in `play`. */
  clock = READY_SECONDS;
  /** Seconds of racing in all, without the storms. */
  raced = 0;
  /** When the current tick was due, in ms since the round began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  /** Everyone who started, so the lawn can call them by number. */
  readonly crew: string[];
  mowers: Mower[];
  /** Who mowed each spot, or null. */
  history = noHistory();
  ground: Ground;
  lawn: Lawn;
  lastChance = -1;
  results: Result[] | null = null;
  private ticks = 0;
  /** How much of the log each player has been sent, for `news`. */
  private sent = new Map<string, number>();

  constructor(ids: string[]) {
    this.crew = [...ids];
    this.ground = groundFor(0, this.history);
    this.lawn = new Lawn(this.ground);
    this.mowers = ids.map((id, number) => {
      const at = gridSpot(number);
      const s = locate(at.x, at.z).s;
      return {
        ...newBody(at), id, number, drive: { steer: 0, gas: 0, drift: false }, seen: 0, progress: gap(0, s), s,
        hold: 0, dunk: 0, bumps: 0, hit: 0, cut: 0, finishedAt: -1, stuck: { x: at.x, z: at.z, time: 0 },
      };
    });
  }

  mower(id: string): Mower | undefined {
    return this.mowers.find((m) => m.id === id);
  }

  steer(id: string, steer: number, gas: number, drift: boolean, n: number): void {
    const m = this.mower(id);
    if (!m) return;
    m.drive = { steer: clamp(steer, -1, 1), gas: clamp(gas, -1, 1), drift };
    m.seen = n;
  }

  leave(id: string): void {
    this.mowers = this.mowers.filter((m) => m.id !== id);
    this.sent.delete(id);
  }

  /** Everyone, from the front. Those who have finished come first, in the order they did. */
  order(): Mower[] {
    // Still in the storm means behind everyone who's out of it.
    const far = (m: Mower) => m.progress - m.hold * LENGTH;
    return [...this.mowers].sort((a, b) => {
      if (a.finishedAt >= 0 && b.finishedAt >= 0) return a.finishedAt - b.finishedAt;
      if (a.finishedAt >= 0 || b.finishedAt >= 0) return a.finishedAt >= 0 ? -1 : 1;
      return far(b) - far(a);
    });
  }

  /** Whoever has the most points of those still here. More than one is a tie. */
  winnerIds(): string[] {
    const here = (this.results ?? []).filter((r) => this.mower(r.id));
    const best = Math.max(...here.map((r) => r.total));
    return here.filter((r) => r.total === best).map((r) => r.id);
  }

  tick(): void {
    if (this.finished) return;
    this.ticks++;
    if (this.phase !== 'play') {
      this.clock -= DT;
      if (this.clock > 1e-9) return;
      if (this.phase === 'ready') {
        this.phase = 'play';
        this.clock = 0;
      } else if (this.phase === 'storm') this.nextAge();
      else this.finished = true;
      return;
    }

    this.clock += DT;
    this.raced += DT;
    // Take turns at going first, so nobody always wins a square they both reached at once.
    const n = this.mowers.length;
    for (let i = 0; i < n; i++) this.move(this.mowers[(i + this.ticks) % n]!);
    this.bump();

    const leader = this.mowers.reduce<Mower | null>((best, m) => (!best || m.progress > best.progress ? m : best), null);
    const late = this.clock >= MAX_AGE_SECONDS;
    if (this.age < LAST_AGE) {
      if (late || (leader && leader.progress >= LENGTH)) {
        this.phase = 'storm';
        this.clock = STORM_SECONDS;
      }
      return;
    }
    if (this.lastChance > 0) this.lastChance = Math.max(0, this.lastChance - DT);
    else if (this.lastChance < 0 && this.mowers.some((m) => m.finishedAt >= 0)) this.lastChance = LAST_CHANCE_SECONDS;
    if (late || this.lastChance === 0 || this.mowers.every((m) => m.finishedAt >= 0)) this.end();
  }

  private move(m: Mower): void {
    if (m.hold > 0) {
      m.hold = Math.max(0, m.hold - DT);
      if (m.hold < 1e-9) m.hold = 0;
      return;
    }
    if (m.dunk > 0) {
      m.dunk = Math.max(0, m.dunk - DT);
      if (m.dunk < 1e-9) {
        m.dunk = 0;
        this.putBack(m);
      }
      return;
    }
    const over = m.finishedAt >= 0;
    // Over the line, the mower rolls on by itself.
    const drive = over ? { ...autoDrive(m, m.s, this.ground, this.history), gas: m.speed > 12 ? 0 : 0.6 } : m.drive;
    const { x, z } = m;
    const s = stepMower(m, drive, this.ground, DT, m.s);
    m.progress += gap(m.s, s);
    m.s = s;
    if (over) return;

    m.cut += this.lawn.mow(m.number, x, z, m.x, m.z, DECK);
    for (const i of youngSpots(this.age, this.history)) {
      if (fromSpot(i, m.x, m.z) > SPOT_REACH) continue;
      this.history[i] = m.id;
      if (SPOTS[i]!.kind === 'hedge') m.speed *= 1 - HEDGE_SLOW;
    }
    if (inPond(m.x, m.z)) {
      m.dunk = DUNK_SECONDS;
      this.stop(m);
      return;
    }
    if (this.age === LAST_AGE && m.progress >= LENGTH) {
      // The moment they crossed, so two in the same tick are still told apart.
      m.finishedAt = Math.max(0, this.raced - Math.min(DT, (m.progress - LENGTH) / Math.max(1, Math.abs(m.speed))));
      return;
    }
    if (Math.hypot(m.x - m.stuck.x, m.z - m.stuck.z) > STUCK_DISTANCE) m.stuck = { x: m.x, z: m.z, time: 0 };
    else if (Math.abs(drive.gas) > 0.2) m.stuck.time += DT;
    if (m.stuck.time >= STUCK_SECONDS) this.putBack(m);
  }

  private stop(m: Mower): void {
    m.speed = m.kx = m.kz = m.drift = m.charge = m.boost = 0;
  }

  /** Back on the track, at or just behind where they left it. */
  private putBack(m: Mower): void {
    const at = safeSpot(this.ground, this.history, m.s);
    this.stop(m);
    m.x = at.x;
    m.z = at.z;
    m.yaw = at.yaw;
    m.progress += gap(m.s, at.s);
    m.s = locate(at.x, at.z, at.s).s;
    m.stuck = { x: m.x, z: m.z, time: 0 };
  }

  /** Mowers bounce off each other like bumper cars (`collide` in physics.ts). Finished ones are out of the way. */
  private bump(): void {
    const here = this.mowers.filter(racing);
    for (let i = 0; i < here.length; i++) {
      for (let j = i + 1; j < here.length; j++) {
        const [a, b] = [here[i]!, here[j]!];
        const hit = collide(a, b);
        if (hit < BUMP_FELT) continue;
        for (const m of [a, b]) {
          m.bumps++;
          m.hit = hit;
          m.drift = m.charge = 0;
        }
      }
    }
  }

  /** The storm lets everyone out into the next age, in their order, half a second apart. */
  private nextAge(): void {
    const order = this.order();
    this.age++;
    this.phase = 'play';
    this.clock = 0;
    this.ground = groundFor(this.age, this.history);
    this.lawn = new Lawn(this.ground);
    this.sent.clear();
    order.forEach((m, i) => {
      const at = pointAt(0, order.length === 1 ? 0 : i % 2 === 0 ? -3 : 3);
      this.stop(m);
      Object.assign(m, { x: at.x, z: at.z, yaw: at.yaw, speed: RELEASE_SPEED, s: 0, progress: 0, dunk: 0, hold: i * RELEASE_GAP });
      m.stuck = { x: m.x, z: m.z, time: 0 };
    });
  }

  private end(): void {
    this.phase = 'done';
    this.clock = DONE_SECONDS;
    const order = this.order();
    this.results = order
      .map((m, i) => {
        const forPlace = PLACE_POINTS[i] ?? 0;
        // The same amount of grass is the same bonus.
        const more = this.mowers.filter((o) => o.cut > m.cut).length;
        const forGrass = m.cut > 0 ? GRASS_POINTS[more] ?? 0 : 0;
        return { id: m.id, place: i + 1, cut: m.cut, forPlace, forGrass, total: forPlace + forGrass };
      })
      .sort((a, b) => b.total - a.total || a.place - b.place);
  }

  /** Their browser says it only has the first `have` squares, so the next state starts from there. */
  missed(id: string, have: number): void {
    if (this.mower(id) && Number.isSafeInteger(have) && have >= 0 && have <= this.lawn.log.length) this.sent.set(id, have);
  }

  /** The lawn since the last state this player was sent. The lobby sends every view it asks for, once and in order. */
  private news(id: string): LawnView {
    const from = this.sent.get(id) ?? 0;
    const rev = this.lawn.log.length;
    this.sent.set(id, rev);
    return { from, rev, cuts: this.lawn.since(from) };
  }

  view(playerId: string): State {
    const mowers: MowerView[] = this.mowers.map((m) => ({
      id: m.id, x: round(m.x), z: round(m.z), yaw: round(m.yaw, 200), speed: round(m.speed), kx: round(m.kx), kz: round(m.kz),
      drift: m.drift, charge: round(m.charge), boost: round(m.boost), hold: round(m.hold), dunk: round(m.dunk),
      bumps: m.bumps, hit: round(m.hit, 10), place: 0, cut: m.cut,
      finished: m.finishedAt >= 0 ? round(m.finishedAt, 100) : -1, seen: m.seen,
    }));
    this.order().forEach((m, i) => { mowers.find((v) => v.id === m.id)!.place = i + 1; });
    return {
      phase: this.phase, at: this.madeAt, age: this.age, clock: round(this.clock, 100),
      lastChance: this.lastChance < 0 ? -1 : round(this.lastChance, 10),
      mowers, spots: [...this.history], lawn: this.news(playerId), crew: this.crew, results: this.results,
    };
  }
}

function round(n: number, by = 20): number {
  // Adding 0 turns -0 into 0.
  return Math.round(n * by) / by + 0;
}
