import { aimFrom, windAt } from './air.ts';
import { BALL, FOLDS } from './folds.ts';
import type { Match, Plane } from './match.ts';
import { flipsOf } from './office.ts';
import type { Office, Spot } from './office.ts';
import { PAPERS } from './papers.ts';
import { angleTo, clamp } from './physics.ts';
import type { Fly } from './physics.ts';
import { catAt, gustsAt, stageOf, vacuumAt } from './surprise.ts';
import { CAT_NEAR, DRAWER_REST, VACUUM_WIDE } from './tuning.ts';

/**
 * Computer planes. They see what players see and only steer, point the nose and throw. They ride the air, look in drawers, go for the
 * tape once they're crumpled, sometimes take a duct, and get it wrong now and then.
 */

/** Somewhere a bot's decided to fly to on its way. */
interface Detour extends Spot { along: number }
interface Spots { drawers: Detour[]; tapes: Detour[]; /** The fans that are worth turning on, since they're usually off, and where their cords are. */ cords: (Detour & { off: boolean })[] }
const known = new WeakMap<Office, Spots>();
/** Where everything worth going to is in an office. */
function spotsIn(office: Office): Spots {
  let spots = known.get(office);
  if (!spots) {
    const detour = ({ x, z }: Spot): Detour => ({ x, z, along: office.progressAt(x, 5, z) });
    spots = { drawers: office.drawers.map(detour), tapes: office.tapes.map(detour), cords: office.switches.map((s) => ({ ...detour(s), off: s.fan.off === true })) };
    known.set(office, spots);
  }
  return spots;
}

/** High enough to get into one. */
const DUCT_LOW = 15;

type Slip = 'left' | 'right' | 'dive' | 'climb' | 'doze';
const SLIPS: readonly Slip[] = ['left', 'right', 'dive', 'climb', 'doze'];

/** From 0 (clumsy) to 1 (sharp), spread out so they aren't all as good as each other. */
export const spreadSkills = (many: number): number[] => Array.from({ length: many }, (_, i) => (many === 1 ? 0.5 : 0.15 + (0.75 * ((i * 3) % many)) / Math.max(1, many - 1)));

export class Bot {
  readonly id: string;
  private readonly skill: number;
  private readonly random: () => number;
  private phase = '';
  /** Seconds until it picks its fold. */
  private picksIn = 0;
  /** How long before the throw it points its nose down for the boost: too soon gets nothing. */
  private dips = 0;
  /** Which ducts it means to take this race, and where it's got to along the one it's in. */
  private ducts: boolean[] = [];
  private duct: { way: number; next: number } | null = null;
  /** Seconds since it set off for it. */
  private ductFor = 0;
  private cords: boolean[] = [];
  /** Flies this far to one side, so they don't all go nose to tail. */
  private side = 0;
  private slip: Slip | null = null;
  private slipFor = 0;
  private slipIn = 4;
  /** Seconds until it throws what it's holding. */
  private throwIn = 0;
  private held: number | null = null;

  constructor(id: string, skill = 0.5, random: () => number = Math.random) {
    this.id = id;
    this.skill = skill;
    this.random = random;
  }

  /** Call before every tick. */
  think(match: Match, dt: number): void {
    const p = match.plane(this.id);
    if (!p) return;
    if (match.phase !== this.phase) {
      this.phase = match.phase;
      if (match.phase === 'pick') this.picksIn = 1 + this.random() * 5;
      if (match.phase === 'ready') this.plan(match.office);
    }
    if (match.phase === 'pick' && this.picksIn > 0 && (this.picksIn -= dt) <= 0) {
      match.choose(this.id, this.pickFold(match));
      match.dress(this.id, Math.floor(this.random() * PAPERS.length));
    }
    if (match.phase === 'ready') match.steer(this.id, { steer: 0, nose: match.clock <= this.dips ? -1 : 0, easy: false }, 0);
    if (match.phase !== 'race' || p.out !== null) return;
    if (p.gone > 0) {
      this.duct = null;
      this.slip = null;
      return;
    }
    match.steer(this.id, this.fly(match, p, dt), 0);
    this.maybeThrow(match, p, dt);
  }

  /** One that not many of the others have, and not the same as last time if there's a choice. */
  private pickFold(match: Match): number {
    const mine = match.plane(this.id)!.fold;
    const score = FOLDS.map((_, f) => match.planes.filter((o) => o.id !== this.id && o.fold === f).length + (f === mine && match.race > 0 ? 1 : 0) + this.random() * 0.9);
    return score.indexOf(Math.min(...score));
  }

  private plan(office: Office): void {
    this.dips = this.random() < 0.25 + this.skill * 0.55 ? 0.3 + this.random() * 0.6 : this.random() < 0.5 ? 1.3 + this.random() : 0;
    this.ducts = office.ducts.map(() => this.random() < 0.15 + this.skill * 0.35);
    this.cords = spotsIn(office).cords.map((c) => this.random() < (c.off ? 0.55 : 0.25));
    this.side = (this.random() - 0.5) * 7;
    this.duct = null;
    this.slip = null;
    this.slipIn = 3 + this.random() * 6;
    this.held = null;
  }

  private fly(match: Match, p: Plane, dt: number): Fly {
    const { office } = match;
    const along = office.progressAt(p.x, p.y, p.z);
    this.watchDuct(office, p, along, dt);
    const aim = this.duct ? office.ducts[this.duct.way]!.points[this.duct.next]! : this.dodge(match, p, this.aim(match, p, along));
    const off = angleTo(p.yaw, Math.atan2(aim.x - p.x, aim.z - p.z));
    let steer = clamp(-off * 2.5, -1, 1);
    let nose = clamp((this.height(match, p) - p.pitch) * 4, -1, 1);
    // A note in the face: it carries on about the way it was going, all over the place.
    if (p.stuck > 0) steer = Math.sin(match.time * 3 + p.number) * 0.6;
    this.slipFor -= dt;
    if (this.slipFor <= 0) this.slip = null;
    this.slipIn -= dt;
    if (this.slipIn <= 0) {
      this.slip = SLIPS[Math.floor(this.random() * SLIPS.length)]!;
      this.slipFor = 0.3 + this.random() * (0.8 - this.skill * 0.35);
      this.slipIn = 3 + this.skill * 7 + this.random() * 6;
    }
    // Not even a clumsy one lets go in a duct.
    if (this.slip && !this.duct) {
      if (this.slip === 'left') steer = -1;
      else if (this.slip === 'right') steer = 1;
      else if (this.slip === 'dive') nose = -1;
      else if (this.slip === 'climb') nose = 1;
      else [steer, nose] = [0, 0];
    }
    return { steer, nose, easy: false };
  }

  /** Where it wants its nose: up in rising air, down a bit out of it, and lower and faster the better it is. */
  private height(match: Match, p: Plane): number {
    if (p.fold === BALL) return p.y > 6 ? -0.25 : 0;
    const rising = windAt(match.office, p.x, p.y, p.z, undefined, flipsOf(match.flips), gustsAt(match.office, match.surprises, match.time)).y > 3;
    if (p.speed < 10.5) return -0.25;
    if (this.duct) return p.y < 17 ? (p.speed > 11 ? 0.32 : 0.1) : p.y > 21 ? -0.2 : 0.02;
    if (p.y < 7) return p.speed > 12 ? 0.25 : -0.05;
    if (p.y > 18) return -0.3;
    return rising ? 0.05 : p.y > 11 ? -0.08 - this.skill * 0.05 : -0.08;
  }

  /** Starts on a duct it means to take, keeps track of where it's got to, and thinks better of it if it's too low to get in. */
  private watchDuct(office: Office, p: Plane, along: number, dt: number): void {
    if (!this.duct) {
      // The ball's thrown up too slowly for some, and there's a shredder under one.
      const way = office.ducts.findIndex((d, i) => this.ducts[i] && p.fold !== BALL && along > d.start && along < d.start + 26);
      if (way === -1) return;
      this.ducts[way] = false;
      this.duct = { way, next: 0 };
      this.ductFor = 0;
    }
    const { points } = office.ducts[this.duct.way]!;
    const to = points[this.duct.next]!;
    const far = Math.hypot(to.x - p.x, to.z - p.z);
    if (this.duct.next === 1 && far < 19 && far > 6 && p.y < DUCT_LOW) this.duct = null;
    else {
      // Close enough, or blown past it: nearer to the one after than it is.
      const then = points[this.duct.next + 1];
      const past = this.duct.next > 1 && !!then && Math.hypot(then.x - p.x, then.z - p.z) < Math.hypot(then.x - to.x, then.z - to.z) - 2;
      if ((far < (this.duct.next === 0 ? 5 : 6) || past) && ++this.duct.next === points.length) this.duct = null;
    }
    // It's gone wrong somehow, so back to the way through.
    if (this.duct && (this.ductFor += dt) > 12) this.duct = null;
  }

  /** Keeps clear of the vacuum and the cat, once they're up to something. The better it is, the wider it goes. */
  private dodge(match: Match, p: Plane, aim: Spot): Spot {
    for (const s of match.surprises) {
      if ((s.kind !== 'vacuum' && s.kind !== 'cat') || stageOf(s, match.time).stage !== 'going' || (s.kind === 'vacuum' && p.y > 9)) continue;
      const from = s.kind === 'cat' ? catAt(match.office, s) : vacuumAt(match.office, s, match.time);
      const wide = (s.kind === 'cat' ? CAT_NEAR + 1 : VACUUM_WIDE) * (0.4 + this.skill * 0.6);
      const [dx, dz] = [aim.x - p.x, aim.z - p.z];
      const far = Math.hypot(dx, dz);
      if (far < 1) continue;
      const on = ((from.x - p.x) * dx + (from.z - p.z) * dz) / far;
      if (on < 0 || on > 34) continue;
      // How far off the line it's flying the trouble is, and to which side.
      const across = ((from.x - p.x) * dz - (from.z - p.z) * dx) / far;
      if (Math.abs(across) > wide) continue;
      const by = -(Math.sign(across) || 1) * (wide - Math.abs(across));
      return { x: p.x + (dx / far) * Math.max(8, on) + (dz / far) * by, z: p.z + (dz / far) * Math.max(8, on) - (dx / far) * by };
    }
    return aim;
  }

  private aim(match: Match, p: Plane, along: number): Spot {
    const { office } = match;
    const { drawers, tapes, cords } = spotsIn(office);
    const handy = (d: Detour, most: number) => {
      const ahead = d.along - along;
      return ahead > 2 && ahead < 38 && Math.abs(angleTo(p.yaw, Math.atan2(d.x - p.x, d.z - p.z))) < most;
    };
    if (p.crumple > 0) {
      const tape = tapes.find((t) => handy(t, 0.7));
      // Just past it, on the side the way through is, and not into the stand.
      if (tape) {
        const on = office.routeAt(tape.along);
        const wide = Math.hypot(on.x - tape.x, on.z - tape.z);
        return { x: tape.x + ((on.x - tape.x) * 4.5) / wide, z: tape.z + ((on.z - tape.z) * 4.5) / wide };
      }
    }
    const cord = cords.findIndex((c, i) => this.cords[i] && match.flips[i] === 0 && handy(c, 0.6));
    if (cord !== -1) return cords[cord]!;
    if (p.holds === null) {
      const drawer = drawers.find((d, i) => match.time - (p.looked.get(i) ?? -Infinity) > DRAWER_REST && handy(d, 0.5));
      if (drawer) return drawer;
    }
    const aim = aimFrom(office, p.x, p.y, p.z);
    const yaw = Math.atan2(aim.x - p.x, aim.z - p.z);
    const side = this.side * 0.5;
    return { x: aim.x + Math.cos(yaw) * side, z: aim.z - Math.sin(yaw) * side };
  }

  private maybeThrow(match: Match, p: Plane, dt: number): void {
    if (p.holds !== this.held) {
      this.held = p.holds;
      this.throwIn = 1.5 + this.random() * (6 - this.skill * 3);
    }
    if (p.holds === null || (this.throwIn -= dt) > 0) return;
    this.throwIn = 1;
    if (match.targetOf(p)) match.throw(this.id);
  }
}
