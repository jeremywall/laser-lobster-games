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
 * tape once they're crumpled, and sometimes take a duct. They fly like people still learning: they notice things late, aim loosely, climb
 * for too long, and get it wrong now and then. How much depends on the bot skill the host picked.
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

/** How good the bots are: the host picks it in the lobby (`botSkill` in manifest.ts). */
export type BotSkill = 'easy' | 'normal' | 'hard';
/** The one the host picked, from the lobby's options. Anything it doesn't know is Normal. */
export function botSkillOf(options: Readonly<Record<string, string>>): BotSkill {
  const picked = options.botSkill;
  return picked === 'easy' || picked === 'hard' ? picked : 'normal';
}

/** Between how it is for the clumsiest (skill 0) and the sharpest (skill 1). */
type Range = readonly [clumsy: number, sharp: number];
/** How far from perfect they fly. Times are in seconds, and distances in units. */
interface Flying {
  /** How late they notice things. */
  late: Range;
  /** How far to the side of what they're heading for they aim, at most. */
  miss: Range;
  /** How hard they turn for each radian they're off. Less is wider. */
  turns: Range;
  /** Where they hold their nose out of rising air. Higher is slower. */
  glides: Range;
  /** How often they climb too long in rising air. */
  greedy: Range;
  /** How often they time the nose-down for the boost. */
  boosts: Range;
  /** How often they mean to take a duct: one a race at most, or with `everyDuct`, that often for each there is. */
  ducts: Range;
  everyDuct: boolean;
  /** The longest a slip goes on, and how long it is until the next. */
  slipMost: Range;
  slipEvery: Range;
  /** How long they hold what they've found before they throw it. */
  holds: Range;
}
/**
 * What the host's pick changes: only how well they fly, and how soon they throw. Their planes, the physics and the boosts are the same as
 * everybody's at every one of them.
 */
export const BOT_SKILLS: Record<BotSkill, Flying> = {
  // For somebody's first game.
  easy: {
    late: [1.1, 0.6], miss: [8, 4.5], turns: [0.95, 1.5], glides: [-0.02, -0.045], greedy: [0.75, 0.5], boosts: [0, 0.2],
    ducts: [0.1, 0.25], everyDuct: false, slipMost: [1.8, 1.2], slipEvery: [2, 5], holds: [110, 82],
  },
  // More than one duct a race and they'd beat somebody flying well the long way.
  normal: {
    late: [0.8, 0.25], miss: [7, 2.5], turns: [1.1, 2.1], glides: [-0.045, -0.075], greedy: [0.6, 0.25], boosts: [0.1, 0.55],
    ducts: [0.3, 0.6], everyDuct: false, slipMost: [1.4, 0.8], slipEvery: [3, 8], holds: [35, 20],
  },
  // For people who know the game: about as good as they were before #480, when even the clumsy ones noticed at once and flew straight at it.
  hard: {
    late: [0.35, 0], miss: [3, 0], turns: [2, 2.6], glides: [-0.065, -0.13], greedy: [0.1, 0], boosts: [0.25, 0.8],
    ducts: [0.15, 0.5], everyDuct: true, slipMost: [1.2, 0.7], slipEvery: [2.5, 10], holds: [20, 12],
  },
};
/** How they turn and glide when they're careful. The way through can always be flown like this (see test/stuck.test.ts). */
const CAREFUL_TURN = 2.5;
const CAREFUL_GLIDE = -0.1;
/** How slow they are before they stop climbing, and how far up their nose is, when they climb too long. */
const GREEDY_SLOW = 8;
const GREEDY_NOSE = 0.3;
/** The shortest a slip goes on, and how much longer it can be until the next. */
const SLIP_LEAST = 0.4;
const SLIP_SPREAD = 5;
/** How much longer they can hold what they've found. */
const HOLDS_SPREAD = 25;

/** The lowest and highest skill there is, and the middle one. */
const LEAST = 0.1;
const MOST = 0.75;
/**
 * From 0 (clumsy) to 1 (sharp): mostly in the middle, with a couple of clumsy ones and a couple of good ones. Shuffled a bit, so they aren't in
 * order in the lobby.
 */
export const spreadSkills = (many: number): number[] => Array.from({ length: many }, (_, i) => {
  if (many === 1) return 0.5;
  const step = many % 3 === 0 ? 5 : 3;
  const at = (2 * ((i * step) % many)) / (many - 1) - 1;
  return (LEAST + MOST) / 2 + ((MOST - LEAST) / 4) * (at + at ** 3);
});

/** What a bot sees, and only acts on a moment later. */
interface Seen { time: number; aim: Spot; rising: boolean }

export class Bot {
  readonly id: string;
  /** From 0 to 1, how good it is next to the others (see spreadSkills). */
  private readonly skill: number;
  private readonly flying: Flying;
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
  /** How far it had got when it last crashed. Until it's past there it's careful, and flies the way through properly, so it doesn't crash in the same place all race. */
  private crashedAt = 0;
  private careful = false;
  /** Seconds until it throws what it's holding. */
  private throwIn = 0;
  private held: number | null = null;
  /** What it's seen and not acted on yet, oldest first. The first is what it's acting on now. */
  private seen: Seen[] = [];
  /** What it was heading for, how far to the side of it it's going, and whether it'll climb too long when it gets there. */
  private going: Spot = { x: 0, z: 0 };
  private miss = 0;
  private greedy = false;

  constructor(id: string, skill = 0.5, random: () => number = Math.random, level: BotSkill = 'normal') {
    this.id = id;
    this.skill = skill;
    this.random = random;
    this.flying = BOT_SKILLS[level];
  }

  private get(what: Exclude<keyof Flying, 'everyDuct'>): number {
    const [clumsy, sharp] = this.flying[what];
    return clumsy + (sharp - clumsy) * this.skill;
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
      this.seen = [];
      this.crashedAt = p.far;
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
    this.dips = this.random() < this.get('boosts') ? 0.3 + this.random() * 0.6 : this.random() < 0.5 ? 1.3 + this.random() : 0;
    if (this.flying.everyDuct) this.ducts = office.ducts.map(() => this.random() < this.get('ducts'));
    else {
      const duct = this.random() < this.get('ducts') ? Math.floor(this.random() * office.ducts.length) : -1;
      this.ducts = office.ducts.map((_, i) => i === duct);
    }
    this.cords = spotsIn(office).cords.map((c) => this.random() < (c.off ? 0.55 : 0.25));
    this.side = (this.random() - 0.5) * 7;
    this.duct = null;
    this.slip = null;
    this.slipIn = 3 + this.random() * 6;
    this.held = null;
    this.seen = [];
    this.crashedAt = 0;
    this.careful = false;
  }

  /** What it's acting on: what it saw a moment ago. */
  private notice(match: Match, p: Plane, along: number): Seen {
    const rising = windAt(match.office, p.x, p.y, p.z, undefined, flipsOf(match.flips), gustsAt(match.office, match.surprises, match.time)).y > 3;
    this.seen.push({ time: match.time, aim: this.aim(match, p, along), rising });
    while (this.seen.length > 1 && this.seen[1]!.time <= match.time - (this.careful ? 0 : this.get('late'))) this.seen.shift();
    const now = this.seen[0]!;
    // Somewhere new to go, rather than a bit further along: it aims at that better or worse than the last.
    if (Math.hypot(now.aim.x - this.going.x, now.aim.z - this.going.z) > 5) {
      this.miss = (this.random() * 2 - 1) * this.get('miss');
      this.greedy = this.random() < this.get('greedy');
    }
    this.going = now.aim;
    return now;
  }

  private fly(match: Match, p: Plane, dt: number): Fly {
    const { office } = match;
    const along = office.progressAt(p.x, p.y, p.z);
    this.careful = along < this.crashedAt;
    this.watchDuct(office, p, along, dt);
    const { aim, rising } = this.notice(match, p, along);
    let steer: number;
    if (this.duct) {
      // Careful in a duct, however clumsy it is, or it'd never get in.
      const to = office.ducts[this.duct.way]!.points[this.duct.next]!;
      steer = clamp(-angleTo(p.yaw, Math.atan2(to.x - p.x, to.z - p.z)) * 2.5, -1, 1);
    } else {
      const yaw = Math.atan2(aim.x - p.x, aim.z - p.z);
      // Less wide of it from close by, or it'd fly sideways.
      const miss = this.careful ? 0 : this.miss * Math.min(1, Math.hypot(aim.x - p.x, aim.z - p.z) / 20);
      const to = this.dodge(match, p, { x: aim.x + Math.cos(yaw) * miss, z: aim.z - Math.sin(yaw) * miss });
      const off = angleTo(p.yaw, Math.atan2(to.x - p.x, to.z - p.z));
      // Just past what it was heading for, and it hasn't noticed what's next: straight on.
      const past = Math.abs(off) > 1.4 && Math.hypot(to.x - p.x, to.z - p.z) < 14;
      steer = past ? 0 : clamp(-off * (this.careful ? CAREFUL_TURN : this.get('turns')), -1, 1);
    }
    let nose = clamp((this.height(p, rising) - p.pitch) * 4, -1, 1);
    // A note in the face: it carries on about the way it was going, all over the place.
    if (p.stuck > 0) steer = Math.sin(match.time * 3 + p.number) * 0.6;
    this.slipFor -= dt;
    if (this.slipFor <= 0) this.slip = null;
    this.slipIn -= dt;
    if (this.slipIn <= 0 && !this.careful) {
      this.slip = SLIPS[Math.floor(this.random() * SLIPS.length)]!;
      this.slipFor = SLIP_LEAST + this.random() * (this.get('slipMost') - SLIP_LEAST);
      this.slipIn = this.get('slipEvery') + this.random() * SLIP_SPREAD;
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

  /** Where it wants its nose: up in rising air, sometimes for too long, down a bit out of it, and lower and faster the better it is. */
  private height(p: Plane, rising: boolean): number {
    if (p.fold === BALL) return p.y > 6 ? -0.25 : 0;
    const climbing = this.greedy && !this.careful && rising && !this.duct && p.y < 18;
    if (climbing && p.speed > GREEDY_SLOW) return GREEDY_NOSE;
    if (p.speed < 10.5) return -0.25;
    if (this.duct) return p.y < 17 ? (p.speed > 11 ? 0.32 : 0.1) : p.y > 21 ? -0.2 : 0.02;
    if (p.y < 7) return p.speed > 12 ? 0.25 : -0.05;
    if (p.y > 18) return -0.3;
    return rising ? 0.05 : this.careful ? CAREFUL_GLIDE : this.get('glides');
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
    if (this.careful) return aimFrom(office, p.x, p.y, p.z);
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
      this.throwIn = this.get('holds') + this.random() * HOLDS_SPREAD;
    }
    if (p.holds === null || (this.throwIn -= dt) > 0) return;
    this.throwIn = 1;
    if (match.targetOf(p)) match.throw(this.id);
  }
}
