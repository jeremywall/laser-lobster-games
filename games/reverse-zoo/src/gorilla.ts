import type { Match, Person, Prop } from './match.ts';
import { wayRound } from './paths.ts';
import { angleTo, bin, chair, clamp, distance, door, middleOf, outside, pushOut } from './room.ts';
import type { Spot } from './room.ts';
import { TICK_MS } from './shared.ts';
import type { GorillaDoes, GorillaView } from './shared.ts';
import {
  GORILLA_RADIUS, GORILLA_REACH, GORILLA_RUSH, GORILLA_TURN, GORILLA_WALK, KNOCK_SECONDS, LOOK_SECONDS, LOOK_TURN, SIGHT_FAR, SIGHT_WIDE,
} from './tuning.ts';

/**
 * The zookeeper. He knocks, comes in, and tidies props into his bin, stopping to look round after each. Someone he
 * sees shoving gets carried to the time-out chair. Then he leaves, and might drop his keys as he goes.
 */

const DT = TICK_MS / 1000;
const TINY = 1e-6;
/** Where he stands when there's nothing to tidy. */
const LOOKOUT: Spot = { x: -1, z: 1.6 };

/** Whoever holds a prop has their id in its `by`. This is his. */
export const GORILLA = 'gorilla';

export interface Visit {
  /** How long he stays, in seconds. */
  stays: number;
  /** Whether he drops his keys as he goes, and whether he's come back for them. */
  dropsKeys?: boolean;
  forKeys?: boolean;
}

export class Gorilla implements Spot {
  x = outside.x;
  z = outside.z;
  yaw = 0;
  /** How far his head is turned from the way his body faces. */
  head = 0;
  does: GorillaDoes = 'away';
  /** Who he's caught or is carrying. */
  who: Person | null = null;
  private readonly match: Match;
  private visit: Visit = { stays: 0 };
  private leaveAt = 0;
  /** When he started what he's doing. */
  private since = 0;
  /** The prop he's after, or has. */
  private prop: Prop | null = null;

  constructor(match: Match) {
    this.match = match;
  }

  /** Knocks, and comes in a moment later. */
  come(visit: Visit): void {
    if (this.does !== 'away') return;
    this.visit = visit;
    Object.assign(this, { ...outside, yaw: 0, head: 0, who: null, prop: null });
    this.start('knock');
  }

  /** Off he goes at once, such as at the end of a day. */
  vanish(): void {
    this.does = 'away';
    this.who = this.prop = null;
  }

  /** Time he was going, once he's finished what he's doing. */
  hurry(): void {
    this.leaveAt = Math.min(this.leaveAt, this.match.now);
  }

  get isIn(): boolean {
    return this.does !== 'away' && this.does !== 'knock';
  }

  /** Which way he's looking. */
  get look(): number {
    return this.yaw + this.head;
  }

  /** Whether someone's in front of his eyes. He only has eyes for whoever he's dealing with, once he's caught someone. */
  sees(at: Spot): boolean {
    if (!this.isIn || this.does === 'enter' || this.does === 'catch' || this.does === 'carry') return false;
    return distance(this, at) <= SIGHT_FAR && Math.abs(angleTo(this.look, Math.atan2(at.x - this.x, at.z - this.z))) <= SIGHT_WIDE;
  }

  /** He saw this person shove someone. */
  catches(p: Person): void {
    if (this.does === 'catch' || this.does === 'carry') return;
    if (this.does === 'bin' && this.prop) this.match.letGo(this.prop, this);
    this.prop = null;
    this.who = p;
    this.match.stopThem(p);
    this.start('catch');
  }

  private start(does: GorillaDoes): void {
    this.does = does;
    this.since = this.match.now;
  }

  /** What to do, now he's finished the last thing. */
  private next(): void {
    const { match } = this;
    this.prop = null;
    if (this.visit.forKeys && match.keys) return this.start('keys');
    if (this.visit.forKeys || match.now >= this.leaveAt - TINY) {
      if (this.visit.dropsKeys) match.dropKeys(this);
      this.visit.dropsKeys = false;
      return this.start('leave');
    }
    this.prop = this.nearestMess();
    this.start('tidy');
  }

  private nearestMess(): Prop | null {
    const mess = this.match.props.filter((p) => p.by === null && !p.binned);
    return mess.length === 0 ? null : mess.reduce((a, b) => (distance(b, this) < distance(a, this) ? b : a));
  }

  tick(): void {
    const { match } = this;
    let glance = 0;
    switch (this.does) {
      case 'away': return;
      case 'knock':
        // Someone got the keys to the door while he was knocking, so there's nothing to come back for.
        if (this.visit.forKeys && !match.keys) this.vanish();
        else if (match.now >= this.since + KNOCK_SECONDS - TINY) this.start('enter');
        return;
      case 'enter':
        if (!this.stride(door, GORILLA_WALK, 0.1)) break;
        this.leaveAt = match.now + this.visit.stays;
        if (this.visit.forKeys) this.next();
        else this.start('look');
        break;
      case 'look': {
        const t = (match.now - this.since) / LOOK_SECONDS;
        glance = Math.sin(t * Math.PI * 2) * LOOK_TURN;
        if (t >= 1 - TINY) this.next();
        break;
      }
      case 'tidy':
        if (match.now >= this.leaveAt - TINY) {
          // His keys only fall out when he's away from the door, or it would be too easy.
          if (!this.visit.dropsKeys || distance(this, door) > 5 || this.walk(LOOKOUT, GORILLA_WALK, 0.3)) this.next();
        } else if (!this.prop) {
          if (this.walk(LOOKOUT, GORILLA_WALK, 0.3)) this.start('look');
        } else if (this.prop.by !== null || this.prop.binned || !match.props.includes(this.prop)) {
          this.prop = this.nearestMess();
        } else if (this.walk(this.prop, GORILLA_WALK, GORILLA_REACH * 0.7)) {
          this.prop.by = GORILLA;
          this.start('bin');
        }
        break;
      case 'bin':
        if (!this.walk(middleOf(bin), GORILLA_WALK, GORILLA_REACH)) break;
        if (this.prop) match.putInBin(this.prop);
        this.start('look');
        break;
      case 'catch':
        if (!this.who || !match.players.includes(this.who)) this.next();
        // Nobody's left frozen for long, whatever's in his way.
        else if (this.walk(this.who, GORILLA_RUSH, GORILLA_REACH * 0.8) || match.now - this.since > 3) {
          this.who.out = 'carried';
          this.start('carry');
        }
        break;
      case 'carry':
        if (!this.who || !match.players.includes(this.who)) {
          this.next();
          break;
        }
        if (this.walk(middleOf(chair), GORILLA_RUSH, GORILLA_REACH)) {
          match.sitOut(this.who);
          this.who = null;
          this.start('look');
        } else {
          this.who.x = this.x;
          this.who.z = this.z;
          this.who.yaw = this.yaw;
        }
        break;
      case 'keys':
        if (!match.keys) this.next();
        else if (this.walk(match.keys, GORILLA_RUSH, GORILLA_REACH)) {
          match.keys = null;
          this.next();
        }
        break;
      case 'leave':
        if (this.z <= door.z + 0.02) {
          if (this.stride(outside, GORILLA_WALK, 0.1)) this.vanish();
        } else if (this.walk(door, GORILLA_WALK, 0.05)) {
          this.z = door.z;
        }
        break;
    }
    this.head += clamp(glance - this.head, -GORILLA_TURN * DT, GORILLA_TURN * DT);
  }

  /** Walks round the furniture toward somewhere. True once he's near enough. */
  private walk(to: Spot, speed: number, near: number): boolean {
    const goal = { x: to.x, z: to.z };
    if (distance(this, goal) <= near) return true;
    const isThere = this.stride(wayRound(this, goal, GORILLA_RADIUS), speed, 0.01);
    pushOut(this, GORILLA_RADIUS);
    // As near as he can get, if something's in a corner he's too big for.
    return distance(this, goal) <= near || (isThere && distance(this, goal) <= near + 0.8);
  }

  private stride(to: Spot, speed: number, near: number): boolean {
    const far = distance(this, to);
    if (far <= near) return true;
    const turn = angleTo(this.yaw, Math.atan2(to.x - this.x, to.z - this.z));
    const most = GORILLA_TURN * DT * (speed > GORILLA_WALK ? 3 : 1);
    this.yaw += clamp(turn, -most, most);
    // He slows down to turn round, so his eyes always lead the way.
    const step = Math.min(far, speed * DT * (speed > GORILLA_WALK ? 1 : clamp(Math.cos(turn), 0, 1)));
    this.x += ((to.x - this.x) / far) * step;
    this.z += ((to.z - this.z) / far) * step;
    return far - step <= near;
  }

  view(): GorillaView | null {
    if (this.does === 'away') return null;
    const round = (n: number) => Math.round(n * 100) / 100;
    return { does: this.does, x: round(this.x), z: round(this.z), yaw: round(angleTo(0, this.yaw)), look: round(angleTo(0, this.look)) };
  }
}
