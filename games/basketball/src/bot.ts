import { DUNK_RANGE, STEAL_RANGE } from './match.ts';
import type { Match } from './match.ts';
import { ARC, distToHoop, HOOP, METER_PEAK, TICK_S } from './shared.ts';
import type { LobsterView, Team } from './shared.ts';

/**
 * A computer player for one lobster. It plays whenever nobody steers that lobster: from the start
 * for bots, and after a person leaves or switches away. Good enough to make a 1-person 2v2 fun,
 * and dumb enough to beat: every bot gets its own mix of these.
 */

/** How far a bot's let-go lands from the meter's peak, typically: the sloppiest and the steadiest. */
const MOST_SLOPPY = 0.2;
const LEAST_SLOPPY = 0.06;
/** How late a bot notices things, in seconds. */
const SLOWEST = 0.45;
const QUICKEST = 0.15;
/** Steal swipes a second when right on the ball, at the least and most eager. */
const LEAST_GRABBY = 0.3;
const MOST_GRABBY = 0.9;
/** The chance, each time a pass is in the air, of stepping into its lane. */
const LANE_CHANCE = 0.2;
/** A lane to the hoop is open if no defender is this close to the line there. */
const LANE_ROOM = 1.3;

type Spot = [number, number];
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  readonly id: string;
  private random: () => number;
  private sloppy: number;
  private reaction: number;
  private grabby: number;
  /** Shoots from deep more or less often. */
  private shooter: number;
  /** How often it jumps at a shooter it's guarding. */
  private blocker: number;
  /** Planning a shot: when it began and how long to hold. */
  private windupAt = -1;
  private hold = 0;
  private jumpAt = -1;
  private gotAt = -1;
  private hadBall = false;
  /** A short run to the rim, to get open, until this time. */
  private cutUntil = -1;
  private laneFor = -1;
  private chasingLane = false;
  private driving = false;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    const skill = random();
    this.sloppy = MOST_SLOPPY + (LEAST_SLOPPY - MOST_SLOPPY) * skill;
    this.reaction = SLOWEST + (QUICKEST - SLOWEST) * random();
    this.grabby = LEAST_GRABBY + (MOST_GRABBY - LEAST_GRABBY) * random();
    this.shooter = 0.3 + random() * 0.7;
    this.blocker = 0.15 + random() * 0.3;
  }

  private chance(perSecond: number) {
    return this.random() < perSecond * TICK_S;
  }

  /** A bell-curve number, mostly between -2 and 2. */
  private wobble() {
    return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random());
  }

  think(match: Match): void {
    const me = match.lobster(this.id);
    if (!me || me.owner !== null) {
      this.windupAt = -1;
      return;
    }
    const go = (x: number, z: number, sprint = false, stop = 0.25) => {
      const dx = x - me.x;
      const dz = z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < stop) match.input(me.id, 0, 0, false);
      else match.input(me.id, dx / d, dz / d, sprint && d > 2);
    };
    if (!match.active) {
      match.input(me.id, 0, 0, false);
      this.windupAt = -1;
      return;
    }
    const time = match.time;
    const ball = match.ball;
    const holder = match.holder;
    const team = match.roster.find((r) => r.id === me.id)!.team;
    const mates = match.lobsters.filter((l) => l.team === team && l.id !== me.id);
    const opps = match.lobsters.filter((l) => l.team !== team);
    const mine = holder?.id === me.id;
    if (mine && !this.hadBall) {
      this.gotAt = time;
      this.driving = false;
    }
    this.hadBall = mine;

    // Winding up: let go when planned.
    if (me.act === 'windup') {
      if (this.windupAt < 0) {
        this.windupAt = time;
        this.hold = Math.max(0.15, METER_PEAK + this.wobble() * this.sloppy);
      }
      if (time - this.windupAt >= this.hold - 1e-6) {
        match.release(me.id, this.hold);
        this.windupAt = -1;
      }
      if (me.dunk) go(HOOP.x, HOOP.z);
      else match.input(me.id, 0, 0, false);
      return;
    }
    this.windupAt = -1;

    // A jump planned to block a shot.
    if (this.jumpAt >= 0 && time >= this.jumpAt) {
      this.jumpAt = -1;
      if (match.ball.holder !== me.id) match.primary(me.id);
    }

    if (mine) {
      this.withBall(match, me, team, mates, opps, go);
      return;
    }
    const f = ball.flight;
    if (f?.kind === 'shot' || match.dead) {
      // Crash the boards: everyone heads in toward the rim, on their side.
      const side = Math.atan2(me.x - HOOP.x, me.z - HOOP.z);
      const r = team === match.offense ? 2.6 : 2.0;
      go(HOOP.x + Math.sin(side) * r, HOOP.z + Math.cos(side) * Math.max(0.6, r));
      return;
    }
    if (!holder && !(f?.kind === 'pass')) {
      // Loose (or waiting for a team): the nearest of us goes for it.
      const spot = f ? { x: f.to[0], z: f.to[2] } : { x: ball.x, z: ball.z };
      const ours = ball.reserved === null || ball.reserved === team;
      const nearest = [me, ...mates].sort((a, b) => dist(a, spot) - dist(b, spot))[0]!;
      if (ours && nearest.id === me.id) {
        go(spot.x, spot.z, true, 0);
        // A rebound up high: jump for it as it comes down near.
        if (f && dist(me, spot) < 1.2 && time - f.start > f.lasts * 0.35 && this.random() < 0.3) match.primary(me.id);
        return;
      }
      if (ball.reserved === null || ball.reserved === team) this.spotUp(match, me, team, mates, go);
      else this.guard(match, me, team, opps, go);
      return;
    }
    const offence = (holder?.team ?? match.lobster(f?.target)?.team) === team;
    if (offence) this.spotUp(match, me, team, mates, go);
    else this.defend(match, me, team, opps, go);
  }

  private withBall(
    match: Match, me: LobsterView, team: Team, mates: LobsterView[], opps: LobsterView[],
    go: (x: number, z: number, sprint?: boolean, stop?: number) => void,
  ) {
    const time = match.time;
    const held = time - this.gotAt;
    const d = distToHoop(me.x, me.z);
    const nearestOpp = Math.min(...opps.map((o) => dist(o, me)));
    if (!match.cleared) {
      // Clear it past the arc first.
      const side = Math.atan2(me.x - HOOP.x, me.z - HOOP.z);
      go(HOOP.x + Math.sin(side) * (ARC + 1.4), HOOP.z + Math.cos(side) * (ARC + 1.4), true, 0);
      if (nearestOpp < 1 && this.chance(1.2)) match.spin(me.id);
      return;
    }
    if (held < this.reaction) {
      match.input(me.id, 0, 0, false);
      return;
    }
    // Close to the rim: go up (a dunk if still running at it).
    if (d < DUNK_RANGE - 0.4 || (this.driving && d < DUNK_RANGE)) {
      if (this.driving) go(HOOP.x, HOOP.z, true, 0);
      match.primary(me.id);
      return;
    }
    if (match.shotClock < 2.2) {
      match.primary(me.id);
      return;
    }
    // A person on our team who's open gets the ball.
    const openMate = (m: LobsterView) => Math.min(...opps.map((o) => dist(o, m)));
    const person = mates.find((m) => m.owner !== null && openMate(m) > 2.5);
    if (person && held > 0.6 && this.chance(1.5)) {
      match.secondaryTo(me.id, person.id);
      return;
    }
    if (this.driving) {
      if (!this.laneOpen(me, opps) && match.lobster(me.id)!.act !== 'spin' && this.chance(1.5)) this.driving = false;
      go(HOOP.x, HOOP.z, true, 0);
      return;
    }
    if (d < 9 && this.chance(this.laneOpen(me, opps) ? 1.4 : 0.35)) {
      // Blocked in? Spin past first.
      if (nearestOpp < 1.4) match.spin(me.id);
      this.driving = true;
      return;
    }
    if (nearestOpp > 1.2 && held > 0.5 && this.chance(d > ARC ? this.shooter * 1.2 : 1)) {
      match.primary(me.id);
      return;
    }
    if (held > 0.8 + this.shooter && this.chance(1.2)) {
      match.primary(me.id);
      return;
    }
    if ((held > 1.4 + this.shooter || nearestOpp < 0.9) && this.chance(2.5)) {
      const best = [...mates].sort((a, b) => openMate(b) - openMate(a))[0];
      if (best && openMate(best) > nearestOpp) {
        match.secondaryTo(me.id, best.id);
        return;
      }
      if (nearestOpp < 1.1) match.spin(me.id);
    }
    // Spot up beyond the arc, or work toward the hoop if already out there.
    const [x, z] = this.spot(match, me, team, mates);
    go(x, z, false, 0.4);
  }

  /** Is the way to the hoop free of defenders? */
  private laneOpen(me: LobsterView, opps: LobsterView[]) {
    const dx = HOOP.x - me.x;
    const dz = HOOP.z - me.z;
    const len = Math.hypot(dx, dz) || 1;
    return opps.every((o) => {
      const t = ((o.x - me.x) * dx + (o.z - me.z) * dz) / (len * len);
      if (t < 0 || t > 1) return true;
      const px = me.x + dx * t;
      const pz = me.z + dz * t;
      return Math.hypot(o.x - px, o.z - pz) > LANE_ROOM;
    });
  }

  /** This bot's place on offence: round the arc, spread by its place in the team. */
  private spot(match: Match, me: LobsterView, team: Team, mates: LobsterView[]): Spot {
    const all = match.lobsters.filter((l) => l.team === team);
    const i = all.findIndex((l) => l.id === me.id);
    const n = all.length;
    const angle = n === 1 ? 0 : -0.95 + (1.9 * i) / (n - 1);
    const r = i % 2 === 1 && n > 2 ? ARC - 2.2 : ARC + 0.7;
    void mates;
    return [HOOP.x + Math.sin(angle) * r, HOOP.z + Math.cos(angle) * r];
  }

  private spotUp(
    match: Match, me: LobsterView, team: Team, mates: LobsterView[],
    go: (x: number, z: number, sprint?: boolean, stop?: number) => void,
  ) {
    const time = match.time;
    if (time < this.cutUntil) {
      go(HOOP.x + (me.x > 0 ? 1.2 : -1.2), HOOP.z + 1.2, true);
      return;
    }
    if (match.cleared && this.chance(0.12)) this.cutUntil = time + 1.2;
    const [x, z] = this.spot(match, me, team, mates);
    go(x, z, false, 0.4);
  }

  /** The opponent this bot guards: the same place in their team as ours. */
  private man(match: Match, me: LobsterView, team: Team, opps: LobsterView[]): LobsterView | undefined {
    const ours = match.lobsters.filter((l) => l.team === team);
    return opps[Math.max(0, ours.findIndex((l) => l.id === me.id)) % Math.max(1, opps.length)];
  }

  private guard(
    match: Match, me: LobsterView, team: Team, opps: LobsterView[],
    go: (x: number, z: number, sprint?: boolean, stop?: number) => void,
  ) {
    const man = this.man(match, me, team, opps);
    if (!man) return;
    const toHoop = Math.atan2(HOOP.x - man.x, HOOP.z - man.z);
    go(man.x + Math.sin(toHoop) * 1.6, man.z + Math.cos(toHoop) * 1.6, false, 0.3);
  }

  private defend(
    match: Match, me: LobsterView, team: Team, opps: LobsterView[],
    go: (x: number, z: number, sprint?: boolean, stop?: number) => void,
  ) {
    const time = match.time;
    const holder = match.holder;
    const f = match.ball.flight;
    // Step into a passing lane now and then.
    if (f?.kind === 'pass') {
      if (this.laneFor !== f.start) {
        this.laneFor = f.start;
        this.chasingLane = this.random() < LANE_CHANCE;
      }
      if (this.chasingLane) {
        const [x, , z] = match.ballAt();
        if (Math.hypot(x - me.x, z - me.z) < 3) {
          go(x, z, true, 0);
          return;
        }
      }
    }
    const man = this.man(match, me, team, opps);
    if (!man) return;
    if (holder && holder.id === man.id) {
      // On the ball: tight, between them and the hoop, swiping now and then.
      const toHoop = Math.atan2(HOOP.x - man.x, HOOP.z - man.z);
      go(man.x + Math.sin(toHoop) * 1.3, man.z + Math.cos(toHoop) * 1.3, distToHoop(man.x, man.z) < 4, 0.15);
      const near = dist(me, man);
      if (near < STEAL_RANGE && holder.act !== 'windup' && this.chance(this.grabby)) match.secondary(me.id);
      if (holder.act === 'windup' && near < 1.7 && this.jumpAt < 0 && holder.actT < 0.1 && this.random() < this.blocker) {
        // Jump to meet the release, a bit early or late.
        this.jumpAt = time + Math.max(0, METER_PEAK - holder.actT - 0.3 + this.wobble() * 0.2 + this.reaction * 0.3);
      }
      return;
    }
    // Off the ball: between your player and the hoop, shading toward the ball.
    const [bx, , bz] = match.ballAt();
    const toHoop = Math.atan2(HOOP.x - man.x, HOOP.z - man.z);
    const x = man.x + Math.sin(toHoop) * 1.5 + (bx - man.x) * 0.15;
    const z = man.z + Math.cos(toHoop) * 1.5 + (bz - man.z) * 0.15;
    go(x, z, false, 0.3);
    // Help on a shooter close by.
    if (holder && holder.act === 'windup' && dist(me, holder) < 1.5 && this.jumpAt < 0 && holder.actT < 0.1 && this.random() < this.blocker / 2) {
      this.jumpAt = time + Math.max(0, METER_PEAK - holder.actT - 0.3 + this.wobble() * 0.15);
    }
  }
}
