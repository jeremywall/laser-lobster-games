import { isLoose, isOut } from './ghosts.ts';
import type { Ghost } from './ghosts.ts';
import { angleTo, crossing, middle, van } from './hotel.ts';
import type { Room } from './hotel.ts';
import { isSliding, scanFrom } from './match.ts';
import type { Match, Person, Trap } from './match.ts';
import { Way } from './paths.ts';
import { BOSS_REACH, DROP_HIT, FLUSH_SECONDS } from './tuning.ts';

/**
 * Bot crewmates. They play through the same `steer` and `use` a browser sends, and only know what a
 * person would: the ghosts that are out, and their own scanner's reading for the ones that aren't.
 *
 * They help rather than lead. While somebody's playing, bots leave the traps to them, look for hidden ghosts at a
 * stroll, and only hold on to a loose ghost for a while. They drop everything to join in with a person who has one.
 */

// Bot skill. Times are in seconds, distances in meters and angles in radians.
/** Bots stroll a little slower than people can. */
const PACE = 0.9;
/** How far a bot can turn in one tick. */
const TURN = 0.17;
/** A pause between presses of Use. */
const PRESS_EVERY = 0.7;
/** How long a bot takes to notice its beam crossing another, and how often it's far too slow. */
const NOTICE: [number, number] = [0.1, 0.45];
const DOZY: [number, number] = [0.9, 1.4];
const DOZY_CHANCE = 0.12;
/** After pulling its beam away from another, it keeps it off this long. */
const BACK_OFF = 0.7;
/** How often a bot does something about a ghost about to swoop at it. The rest of the time it doesn't notice. */
const DODGE_CHANCE = 0.55;
/** How often a bot watches its beam's heat and lets go in time, when someone else has the ghost too. */
const COOL_HEAD_CHANCE = 0.75;
const LET_GO_HEAT = 0.85;
/** It starts again once its beam is this cool. */
const COOL_ENOUGH = 0.15;
/** A trap job is left this long for people who are playing, and this long when they're all away, slimed or possessed. */
export const PATIENCE = 25;
export const NOBODY_FREE = 2.5;
/** Someone who hasn't touched the controls for this long isn't playing. */
export const AWAY = 20;
/** Holding a ghost by itself while somebody's playing, a bot lets go after somewhere between these, or once it's this tired, and leaves it be for a while. */
export const GRIP: [number, number] = [2.5, 4.5];
const NEARLY_TIRED = 0.75;
const LET_BE = 7;
/** It won't start on one that's more tired than this: that's for people to finish off. */
const TOO_TIRED = 0.45;
/** How often it hangs on and finishes the job anyway: with somebody playing, and with nobody. */
const STUBBORN_CHANCE = 0.12;
const LEFT_TO_IT_CHANCE = 0.35;
/** How close to a ghost, or furniture, a bot stands to beam it. */
const BEAM_FROM = 5.5;
/** How far a bot goes to help with a ghost, or to clean someone. */
const HELP_WITHIN = 24;
/** A person holding one alone is worth coming further for. */
const JOIN_WITHIN = 40;
const CLEAN_WITHIN = 13;
/** Someone possessed is worth running further for. */
const EXPEL_WITHIN = 22;
/** It sidesteps food this close that would pass within this much of it. */
const DUCK_WITHIN = 6;
const DUCK_WIDE = 1.1;
/** How often it gets out from under falling furniture. The rest of the time it doesn't look up. */
const LOOK_UP_CHANCE = 0.7;
/** How far from the boss a bot stands to beam him, and where it puts the traps down for him: the middle of the roof. */
const BOSS_FROM = 7;
const BOSS_SPOT = { x: 6, z: 6 };
/** How long it takes over each hiding place before trying another, and how long before trying the same one again. */
const PONDER: [number, number] = [4, 9];
const TRIED_FOR = 14;
/** In between, it tags along this close behind someone who's playing. */
const FOLLOW_FROM = 3.5;
/** Or stands guard this close to a full trap, and sees off any ghost that comes within this much of it. */
const GUARD_FROM = 2.4;
const GUARD_REACH = 9;

type Spot = { x: number; z: number };
type Job = { trap: Trap; does: 'pickUp' | 'open' };

/** Somebody who's at the controls, so bots leave them the best bits. */
const isPlaying = (m: Match, p: Person) => !p.bot && m.now - p.activeAt < AWAY;
const somebodyPlaying = (m: Match) => m.players.some((p) => isPlaying(m, p));

const between = ([low, high]: readonly [number, number], random: () => number) => low + random() * (high - low);
const farFrom = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);
const inSight = (m: Match, a: Spot, b: Spot) => !m.floor.wallBetween(a.x, a.z, b.x, b.z);
const heart = (r: Room) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });

/** Where a trap for the boss should go: by the other one, if that's on the roof already. */
function bossSpot(m: Match, trap: Trap): Spot {
  const other = m.traps.find((t) => t !== trap)!;
  return other.carrier === null && m.floor.roomAt(other.x, other.z).id === 'roof' ? other : BOSS_SPOT;
}

export class Bot {
  readonly id: string;
  /** The hiding place it's looking in, so the others look elsewhere. */
  checking: number | null = null;
  private random: () => number;
  private way = new Way();
  private aim = 0;
  private useAt = 0;
  /** Hiding places it's tried lately, and when it would try again. */
  private tried = new Map<number, number>();
  private shoneFor = 0;
  private ponderUntil = 0;
  /** The room it's off to when its scanner is quiet, and when it was last in each. */
  private room: string | null = null;
  private visited = new Map<string, number>();
  /** The trap job it's thinking about, and since when. */
  private jobKey = '';
  private jobSince = 0;
  /** When it will notice that its beam is crossing another. */
  private noticeAt: number | null = null;
  private offUntil = 0;
  private side = 1;
  private cooling = false;
  private coolHead = true;
  /** The ghost it's holding by itself, when it'll let go, and whether it hangs on instead. */
  private gripping: number | null = null;
  private gripUntil = 0;
  private stubborn = false;
  /** Ghosts it's had enough of for now, and until when. */
  private letBe = new Map<number, number>();
  /** The swoop it's seen coming, and whether it does anything about it. */
  private swooper: number | null = null;
  private dodges = false;
  /** The same for food flying at it. */
  private ducking: number | null = null;
  private ducks = false;
  /** And for furniture falling on it. */
  private under: number | null = null;
  private looksUp = false;
  private stuckFor = 0;
  private last: Spot = { x: 0, z: 0 };
  private unstickUntil = 0;
  private round = '';

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
  }

  think(m: Match, crew: readonly Bot[] = [this]): void {
    const p = m.find(this.id);
    if (!p || m.phase !== 'play') return;
    const round = `${m.round},${m.losses}`;
    if (this.round !== round) this.startOver(round);
    this.aim = p.aim;
    // Possessed, it holds still, so someone can get to it with the hair dryer.
    if (p.possessed !== null) return m.steer(this.id, 0, 0, this.aim, false, 0);
    if (this.dodge(m, p) || this.duck(m, p) || this.lookOut(m, p)) return;
    const carried = m.carriedBy(p);
    if (carried) return this.carry(m, p, carried, crew);
    if (this.cleanSomeone(m, p)) return;
    const job = this.trapJob(m, p);
    if (job) return this.go(m, p, job.trap, 1.4, () => this.press(m));
    const post = this.guardPost(m, p);
    const ghost = this.pick(m, p, post);
    if (!ghost && post) return this.guard(m, p, post);
    if (!ghost) return this.search(m, p, crew);
    this.checking = null;
    this.hunt(m, p, ghost);
  }

  private startOver(round: string): void {
    this.round = round;
    this.checking = this.room = this.noticeAt = this.swooper = this.ducking = this.under = this.gripping = null;
    this.tried.clear();
    this.letBe.clear();
    this.visited.clear();
    this.jobKey = '';
    this.cooling = false;
  }

  // --- Slime ---

  /** Runs sideways from a ghost that's swooping at it, if it notices. */
  private dodge(m: Match, p: Person): boolean {
    const g = m.ghosts.find((o) => (o.mode === 'warn' || o.mode === 'swoop') && o.prey === this.id);
    if (!g) {
      this.swooper = null;
      return false;
    }
    if (this.swooper !== g.id) {
      this.swooper = g.id;
      this.dodges = this.random() < DODGE_CHANCE;
      this.side = this.random() < 0.5 ? -1 : 1;
    }
    if (!this.dodges || g.mode !== 'swoop') return false;
    const angle = towards(g, p) + (Math.PI / 2) * this.side;
    m.steer(this.id, Math.sin(angle), Math.cos(angle), this.aim, false, 0);
    return true;
  }

  /** Steps out of the way of a pie or a plate, if it notices. */
  private duck(m: Match, p: Person): boolean {
    for (const f of m.food) {
      if (f.down) continue;
      const speed = Math.hypot(f.vx, f.vz);
      const [nx, nz] = [f.vx / speed, f.vz / speed];
      const [dx, dz] = [p.x - f.x, p.z - f.z];
      const ahead = dx * nx + dz * nz;
      // How far to the side of its path the bot is, and which side.
      const wide = dx * nz - dz * nx;
      if (ahead < 0 || ahead > DUCK_WITHIN || Math.abs(wide) > DUCK_WIDE) continue;
      if (this.ducking !== f.id) {
        this.ducking = f.id;
        this.ducks = this.random() < DODGE_CHANCE;
      }
      if (!this.ducks) continue;
      const side = wide >= 0 ? 1 : -1;
      m.steer(this.id, nz * side, -nx * side, this.aim, p.lock !== null, 0);
      return true;
    }
    return false;
  }

  /** Gets out from under falling furniture, if it looks up. */
  private lookOut(m: Match, p: Person): boolean {
    const drop = m.drops.find((d) => !d.down && farFrom(d, p) < DROP_HIT + 0.3);
    if (!drop) return false;
    if (this.under !== drop.id) {
      this.under = drop.id;
      this.looksUp = this.random() < LOOK_UP_CHANCE;
      this.side = this.random() < 0.5 ? -1 : 1;
    }
    if (!this.looksUp) return false;
    // It lands right on top of you, so any way will do.
    const angle = farFrom(drop, p) > 0.2 ? towards(drop, p) : this.aim + (Math.PI / 2) * this.side;
    m.steer(this.id, Math.sin(angle), Math.cos(angle), this.aim, p.lock !== null, 0);
    return true;
  }

  /** Blows off slime, or blows out a possessor, which is worth letting go of a ghost for. */
  private cleanSomeone(m: Match, p: Person): boolean {
    const busy = p.lock !== null && m.holding(p.lock).length === 1;
    const needs = (o: Person) => (o.possessed !== null
      ? farFrom(o, p) < EXPEL_WITHIN
      : !busy && m.isSlimed(o) && o.slimedUntil - m.now > 1 && farFrom(o, p) < CLEAN_WITHIN);
    const friend = m.players
      .filter((o) => o !== p && needs(o))
      .sort((a, b) => Number(b.possessed !== null) - Number(a.possessed !== null))
      // Unless another bot is closer.
      .find((o) => !m.players.some((q) => q.bot && q !== p && q !== o && q.possessed === null && !m.carriedBy(q) && farFrom(q, o) < farFrom(p, o)));
    if (!friend) return false;
    this.go(m, p, friend, 1.9, () => this.press(m), true);
    return true;
  }

  // --- Traps ---

  /** Someone who can see to the traps, even if they're busy just now: not away, slimed or possessed. */
  private someoneCan(m: Match): boolean {
    return m.players.some((o) => isPlaying(m, o) && !m.isSlimed(o) && o.possessed === null);
  }

  /** A trap job for this bot, once it's waited long enough for a person to do it. */
  private trapJob(m: Match, p: Person): Job | null {
    const job = this.nextJob(m);
    const key = job ? `${job.trap.id} ${job.does}` : '';
    if (key !== this.jobKey) [this.jobKey, this.jobSince] = [key, m.now];
    if (!job || m.now - this.jobSince < (this.someoneCan(m) ? PATIENCE : NOBODY_FREE)) return null;
    // Whichever bot is handiest does it. One that can't beam just now is ideal.
    const cost = (o: Person) => farFrom(o, job.trap) + (o.lock ? (m.holding(o.lock).length > 1 ? 6 : 14) : 0) - (o.hot || m.isSlimed(o) ? 8 : 0);
    const best = m.players.filter((o) => o.bot && o.possessed === null && !m.carriedBy(o)).sort((a, b) => cost(a) - cost(b))[0];
    return best === p ? job : null;
  }

  /** What most needs doing with a trap, whoever does it. One that's slid opens by itself, so only one that was dropped needs opening. */
  private nextJob(m: Match): Job | null {
    if (m.boss) return this.bossJob(m);
    const loose = m.traps.filter((t) => t.carrier === null && !isSliding(t));
    const held = m.ghosts.filter((g) => m.holding(g).length > 0);
    const near = (t: Trap) => held.some((g) => farFrom(g, t) < 9 && inSight(m, g, t));
    const full = loose.find((t) => t.ghosts.length > 0 && !(t.state === 'open' && near(t)));
    if (full) return { trap: full, does: 'pickUp' };
    if (held.length === 0) return null;
    const ready = loose.filter((t) => !t.home && near(t));
    if (ready.some((t) => t.state === 'open')) return null;
    if (ready[0]) return { trap: ready[0], does: 'open' };
    // Someone's bringing one already.
    if (m.traps.some((t) => t.carrier !== null && t.ghosts.length < t.room)) return null;
    const far = (t: Trap) => Math.min(...held.map((g) => farFrom(g, t)));
    const fetch = loose.sort((a, b) => far(a) - far(b))[0];
    return fetch ? { trap: fetch, does: fetch.state === 'closed' && !fetch.home ? 'open' : 'pickUp' } : null;
  }

  /** The boss takes both traps, slid in side by side. Once he's in them, they both go to the van. */
  private bossJob(m: Match): Job | null {
    const idle = m.traps.filter((t) => t.carrier === null && !isSliding(t));
    const full = idle.find((t) => t.ghosts.length > 0);
    if (full) return { trap: full, does: 'pickUp' };
    if (!isLoose(m.boss!)) return null;
    for (const trap of idle) {
      if (farFrom(trap, bossSpot(m, trap)) > BOSS_REACH * 1.5) return { trap, does: trap.state === 'closed' && !trap.home ? 'open' : 'pickUp' };
      if (trap.state === 'closed') return { trap, does: 'open' };
    }
    return null;
  }

  /** Off to the van with a ghost, or to a ghost with an empty trap. */
  private carry(m: Match, p: Person, trap: Trap, crew: readonly Bot[]): void {
    if (trap.ghosts.length > 0) return this.go(m, p, { x: van.x1 + 1, z: (van.z0 + van.z1) / 2 }, 1.2, () => this.press(m));
    if (m.boss) {
      const spot = bossSpot(m, trap);
      return this.go(m, p, spot, 4.4, () => {
        const left = this.turn(towards(p, spot));
        m.steer(this.id, 0, 0, this.aim, false, 0);
        if (left < 0.2) this.press(m);
      }, true);
    }
    const nearest = (list: Ghost[]) => list.sort((a, b) => farFrom(a, p) - farFrom(b, p))[0];
    const ghost = nearest(m.ghosts.filter((g) => m.holding(g).length > 0)) ?? nearest(m.ghosts.filter(isOut));
    if (!ghost) return this.search(m, p, crew);
    this.go(m, p, ghost, 4.8, () => {
      const left = this.turn(towards(p, ghost));
      m.steer(this.id, 0, 0, this.aim, false, 0);
      if (left < 0.2) this.press(m);
    }, true);
  }

  /** The full trap this bot should stand guard over until someone banks it: the closest free bot does. */
  private guardPost(m: Match, p: Person): Trap | null {
    if (p.lock || m.boss || !somebodyPlaying(m)) return null;
    const posts = m.traps.filter((t) => t.carrier === null && t.ghosts.length > 0);
    const free = m.players.filter((o) => o.bot && !o.lock && o.possessed === null && !m.carriedBy(o));
    return posts.find((t) => free.every((o) => o === p || farFrom(p, t) < farFrom(o, t))) ?? null;
  }

  /** Stands by a full trap, looking about. */
  private guard(m: Match, p: Person, trap: Trap): void {
    this.checking = null;
    this.go(m, p, trap, GUARD_FROM, () => this.lookAbout(m), true);
  }

  private lookAbout(m: Match): void {
    this.turn(this.aim + Math.sin(m.now * 0.9 + this.id.length) * 0.05);
    m.steer(this.id, 0, 0, this.aim, false, 0);
  }

  // --- Beaming ghosts ---

  /** Whether a bot should leave a ghost to the people playing: another bot has it, it's had a go, or it's nearly worn out. */
  private leaves(m: Match, g: Ghost, post: Trap | null): boolean {
    if (m.holding(g).some((o) => !o.bot) || !somebodyPlaying(m)) return false;
    if (g.mode === 'raid') return false;
    if (post && farFrom(g, post) > GUARD_REACH) return true;
    return (this.letBe.get(g.id) ?? 0) > m.now || (m.holding(g).length > 0 && g.kind !== 'splitter') || (g.tired > TOO_TIRED && !g.sleepy);
  }

  /** Which ghost to beam: one a teammate is struggling with first, then whichever is closest. */
  private pick(m: Match, p: Person, post: Trap | null): Ghost | null {
    if (p.lock) return p.lock;
    if (m.boss) return isOut(m.boss) ? m.boss : null;
    let best: Ghost | null = null;
    let bestCost = Infinity;
    for (const g of m.ghosts) {
      const others = m.holding(g).length;
      const person = others === 1 && !m.holding(g)[0]!.bot;
      if (!isOut(g) || farFrom(g, p) > (person ? JOIN_WITHIN : HELP_WITHIN) || this.leaves(m, g, post)) continue;
      const big = this.costOfBig(m, p, g, others);
      const cost = farFrom(g, p) + big + (inSight(m, g, p) ? 0 : 7) + (person ? -25 : others === 1 ? -7 : others >= 2 ? 14 : 0)
        // Stop one with an armful of food before it empties it.
        - (g.mode === 'raid' ? 8 : 0) - (g.food > 0 ? 4 : 0) - (g.sleepy ? 5 : 0);
      if (cost < bestCost) [best, bestCost] = [g, cost];
    }
    return best;
  }

  /** A splitter is no use to anyone on their own: it needs someone who'll join in, and then it needs them soon. */
  private costOfBig(m: Match, p: Person, g: Ghost, others: number): number {
    if (g.kind !== 'splitter') return 0;
    if (others > 0) return others === 1 ? -7 : 0;
    const partner = m.players.some((o) => o !== p && !m.carriedBy(o) && !m.isSlimed(o) && o.possessed === null
      && (o.bot || m.now - o.activeAt < AWAY));
    return partner ? 3 : Infinity;
  }

  private hunt(m: Match, p: Person, g: Ghost): void {
    if (this.cooling && p.heat <= COOL_ENOUGH) this.cooling = false;
    const canBeam = !p.hot && !this.cooling && !m.isSlimed(p) && m.now >= this.offUntil;
    if (!p.lock) {
      this.coolHead = this.random() < COOL_HEAD_CHANCE;
      return this.go(m, p, g, g.kind === 'boss' ? BOSS_FROM : BEAM_FROM, () => {
        this.turn(towards(p, g));
        const crossed = this.wouldCross(m, p, g);
        // Get round to where the beam won't cross anyone's before turning it on.
        if (crossed) return this.stepAside(m, p, g);
        m.steer(this.id, 0, 0, this.aim, canBeam, 0);
      }, true);
    }
    if (this.crossed(m, p, g)) return;
    // Let go to cool down, as long as someone else has hold of it.
    if (this.coolHead && p.heat > LET_GO_HEAT && m.holding(g).some((o) => o !== p && o.heat < p.heat)) {
      this.cooling = true;
      return m.steer(this.id, 0, 0, this.aim, false, 0);
    }
    if (g.kind === 'boss') return this.holdBoss(m, p, g);
    if (this.neededElsewhere(m, p, g) || this.hadEnough(m, p, g)) {
      this.letBe.set(g.id, m.now + LET_BE);
      return m.steer(this.id, 0, 0, this.aim, false, 0);
    }
    const helpers = m.holding(g).filter((o) => o !== p);
    const trap = helpers.length > 0 || g.sleepy
      ? m.traps.filter((t) => t.state === 'open' && farFrom(t, g) < 10 && inSight(m, t, p)).sort((a, b) => farFrom(a, g) - farFrom(b, g))[0]
      : undefined;
    if (trap) {
      // Point at the trap from a few steps back, and the ghost comes round over it.
      this.turn(towards(p, trap));
      const far = farFrom(trap, p);
      const step = far > 3.8 ? PACE : far < 2.8 ? -PACE : 0;
      return this.walk(m, p, towards(p, trap), step, true);
    }
    // With a person, pull the way they're pulling. Otherwise just keep hold of it.
    const leader = helpers.find((o) => !o.bot);
    const to = leader ? { x: leader.x + Math.sin(leader.aim) * 3.5, z: leader.z + Math.cos(leader.aim) * 3.5 } : g;
    this.turn(towards(p, farFrom(to, p) > 1 ? to : g));
    this.walk(m, p, towards(p, g), farFrom(g, p) > 6 ? PACE : 0, true);
  }

  /** Someone who's playing is holding one alone, and this bot is the one to help: no other is free, or closer. */
  private neededElsewhere(m: Match, p: Person, g: Ghost): boolean {
    if (g.sleepy || m.holding(g).length > 1) return false;
    const alone = m.players.find((o) => isPlaying(m, o) && o.lock && m.holding(o.lock).length === 1 && farFrom(o.lock, p) < JOIN_WITHIN);
    if (!alone) return false;
    const cost = (o: Person) => farFrom(alone.lock!, o) + (o.lock ? 100 : 0);
    return !m.players.some((o) => o.bot && o !== p && !m.isSlimed(o) && o.possessed === null && !o.hot && !m.carriedBy(o) && cost(o) < cost(p));
  }

  /**
   * Bots hold a ghost so people can come and help, not to catch it themselves. If nobody comes, a bot soon lets go, before
   * the ghost is worn out. It keeps hold of one that's worn out already, for whoever did it. Two with a splitter see it
   * through: it only bursts, and the little ones are still there to catch.
   */
  private hadEnough(m: Match, p: Person, g: Ghost): boolean {
    if (m.holding(g).some((o) => !o.bot) || (g.kind === 'splitter' && m.holding(g).length > 1)) {
      this.gripping = null;
      return false;
    }
    if (this.gripping !== g.id) {
      this.gripping = g.id;
      this.gripUntil = m.now + between(GRIP, this.random);
      this.stubborn = this.random() < (somebodyPlaying(m) ? STUBBORN_CHANCE : LEFT_TO_IT_CHANCE);
    }
    if (this.stubborn) return false;
    return g.sleepy ? p.heat > LET_GO_HEAT : m.now >= this.gripUntil || g.tired > NEARLY_TIRED;
  }

  /** Keeps its beam on the boss, and drags him between the traps once he's worn out and they're both open. */
  private holdBoss(m: Match, p: Person, g: Ghost): void {
    const [a, b] = m.traps;
    const ready = g.sleepy && a?.state === 'open' && b?.state === 'open';
    const to = ready ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : g;
    this.turn(towards(p, to));
    const far = farFrom(to, p);
    this.walk(m, p, towards(p, to), ready ? (far > 3.8 ? PACE : far < 2.8 ? -PACE : 0) : far > 8.5 ? PACE : 0, true);
  }

  // --- Not crossing beams ---

  private crossers(m: Match, p: Person, to: Spot, ghost: Ghost | null): Person[] {
    return m.players.filter((o) => {
      if (o === p || (ghost && o.lock === ghost)) return false;
      const beam = m.beamOf(o);
      return !!beam && crossing(p, to, o, beam) !== null;
    });
  }

  private wouldCross(m: Match, p: Person, to: Ghost): boolean {
    return this.crossers(m, p, to, to).length > 0;
  }

  /** Its beam is crossing another. Once it notices, it pulls its own away, unless that's a job for the other bot. */
  private crossed(m: Match, p: Person, to: Spot): boolean {
    const others = this.crossers(m, p, to, p.lock);
    if (others.length === 0) {
      this.noticeAt = null;
      return false;
    }
    this.noticeAt ??= m.now + between(this.random() < DOZY_CHANCE ? DOZY : NOTICE, this.random);
    const mine = others.some((o) => !o.bot || m.players.indexOf(o) < m.players.indexOf(p));
    if (!mine || m.now < this.noticeAt) return false;
    this.noticeAt = null;
    this.offUntil = m.now + BACK_OFF;
    this.stepAside(m, p, to);
    return true;
  }

  private stepAside(m: Match, p: Person, from: Spot): void {
    if (this.random() < 0.02) this.side = -this.side;
    const angle = towards(p, from) + (Math.PI / 2) * this.side;
    this.walk(m, p, angle, PACE, false);
  }

  // --- Finding hidden ghosts ---

  /**
   * Follows its scanner to furniture that fits what it says, and shines at it. With no reading, tries another room. Between
   * one piece and the next, it tags along with somebody who's playing.
   */
  private search(m: Match, p: Person, crew: readonly Bot[]): void {
    const reading = m.scan(p);
    const { floor } = m;
    const spot = (i: number) => middle(floor.places[i]!);
    for (const r of floor.rooms) if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) this.visited.set(r.id, m.now);
    // How badly a hiding place fits the reading.
    const misfit = (i: number) => Math.abs(scanFrom(floor, p, spot(i)) - reading);
    if (this.checking !== null && (misfit(this.checking) > 0.2 || reading === 0)) this.giveUp(m);
    if (this.checking === null && reading > 0.04 && m.now >= this.ponderUntil) {
      const taken = new Set(crew.filter((b) => b !== this).map((b) => b.checking));
      const cost = (i: number) => farFrom(spot(i), p) + misfit(i) * 40 + (taken.has(i) ? 6 : 0);
      // The furniture, and anything standing about that could be a ghost pretending.
      this.checking = [...floor.hides.keys(), ...m.props.map((prop) => floor.hides.length + prop.nook)]
        .filter((i) => misfit(i) < 0.12 && !((this.tried.get(i) ?? 0) > m.now))
        .sort((a, b) => cost(a) - cost(b))[0] ?? null;
      this.shoneFor = 0;
    }
    if (this.checking === null) {
      const friend = this.friend(m, crew);
      return friend && m.now < this.ponderUntil ? this.follow(m, p, friend) : this.explore(m, p);
    }
    const at = spot(this.checking);
    this.go(m, p, at, BEAM_FROM, () => {
      const left = this.turn(towards(p, at));
      const beam = left < 0.15 && !p.hot && !m.isSlimed(p) && !m.carriedBy(p);
      if (beam && this.crossers(m, p, at, null).some((o) => m.shiningAt(o) !== this.checking || o.lock)) return this.stepAside(m, p, at);
      m.steer(this.id, 0, 0, this.aim, beam, 0);
      if (beam) this.shoneFor += 0.05;
      if (this.shoneFor > FLUSH_SECONDS + 0.4) this.giveUp(m);
    }, true);
  }

  private giveUp(m: Match): void {
    if (this.checking !== null) this.tried.set(this.checking, m.now + TRIED_FOR);
    this.checking = null;
    this.ponderUntil = m.now + between(PONDER, this.random);
  }

  /** Who this bot tags along with: bots share themselves out between everyone who's playing. */
  private friend(m: Match, crew: readonly Bot[]): Person | undefined {
    const playing = m.players.filter((o) => isPlaying(m, o));
    return playing[crew.indexOf(this) % Math.max(1, playing.length)];
  }

  /** Keeps close behind someone, out of the way of where they're pointing. */
  private follow(m: Match, p: Person, friend: Person): void {
    this.go(m, p, friend, FOLLOW_FROM, () => {
      // Too close, or in front of them: step round.
      const ahead = Math.abs(angleTo(friend.aim, towards(friend, p)));
      if (ahead > 0.9) return this.lookAbout(m);
      const side = angleTo(friend.aim, towards(friend, p)) >= 0 ? 1 : -1;
      this.walk(m, p, friend.aim + (Math.PI / 2) * side, PACE * 0.6, false);
    }, true);
  }

  private explore(m: Match, p: Person): void {
    const { rooms } = m.floor;
    const goal = rooms.find((r) => r.id === this.room);
    if (!goal || farFrom(heart(goal), p) < 3) {
      // Whichever room it hasn't seen for longest, or a close one.
      const cost = (r: Room) => farFrom(heart(r), p) + (this.visited.has(r.id) ? 60 - Math.min(50, m.now - this.visited.get(r.id)!) : 0) + this.random() * 10;
      this.room = rooms.filter((r) => r.id !== 'drive' && r !== goal).map((r) => [r, cost(r)] as const).sort((a, b) => a[1] - b[1])[0]![0].id;
      return this.explore(m, p);
    }
    this.go(m, p, heart(goal), 2.5, () => m.steer(this.id, 0, 0, this.aim, false, 0));
  }

  // --- Getting about ---

  /** Walks to within `reach` of somewhere (and in sight of it, with `see`), then does `then`. */
  private go(m: Match, p: Person, to: Spot, reach: number, then: () => void, see = false): void {
    if (farFrom(to, p) <= reach && (!see || inSight(m, p, to))) {
      this.stuckFor = 0;
      m.steer(this.id, 0, 0, this.aim, false, 0);
      then();
      return;
    }
    const angle = this.way.toward(m.floor, p, to);
    this.turn(angle);
    this.walk(m, p, angle, PACE, false);
  }

  private walk(m: Match, p: Person, angle: number, speed: number, beam: boolean): void {
    // Two of them in one doorway: step to one side for a moment.
    this.stuckFor = speed !== 0 && farFrom(p, this.last) < 0.04 ? this.stuckFor + 0.05 : 0;
    this.last = { x: p.x, z: p.z };
    if (this.stuckFor > 0.8) {
      this.unstickUntil = m.now + 0.5;
      this.side = this.random() < 0.5 ? -1 : 1;
      this.stuckFor = 0;
    }
    const way = m.now < this.unstickUntil ? angle + 1.9 * this.side : angle;
    m.steer(this.id, Math.sin(way) * speed, Math.cos(way) * speed, this.aim, beam, 0);
  }

  /** Turns to look somewhere, no faster than a person would. Returns how far is left to turn. */
  private turn(to: number): number {
    const left = angleTo(this.aim, to);
    this.aim += Math.max(-TURN, Math.min(TURN, left));
    return Math.abs(left);
  }

  /** Presses Use, but not over and over. */
  private press(m: Match): void {
    if (m.now < this.useAt) return;
    this.useAt = m.now + PRESS_EVERY;
    m.use(this.id, this.aim);
  }
}
