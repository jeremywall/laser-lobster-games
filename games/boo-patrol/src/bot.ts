import { isOut } from './ghosts.ts';
import type { Ghost } from './ghosts.ts';
import { angleTo, crossing, hides, middle, rooms, van, wallBetween } from './hotel.ts';
import { scanFrom } from './match.ts';
import type { Match, Person, Trap } from './match.ts';
import { Way } from './paths.ts';
import { FLUSH_SECONDS } from './tuning.ts';

/**
 * Bot crewmates. They play through the same `steer` and `use` a browser sends, and only know what a
 * person would: the ghosts that are out, and their own scanner's reading for the ones that aren't.
 * They leave the traps to people unless nobody's free.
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
/** A trap job is left this long for people when one of them is free, and this long when none are. */
export const PATIENCE = 7;
export const NOBODY_FREE = 2.5;
/** Someone who hasn't touched the controls for this long isn't counted on, or a trap for this long. */
export const AWAY = 5;
export const NOT_KEEN = 40;
/** How close to a ghost, or furniture, a bot stands to beam it. */
const BEAM_FROM = 5.5;
/** How far a bot goes to help with a ghost, or to clean someone. */
const HELP_WITHIN = 24;
const CLEAN_WITHIN = 13;
/** A look round before trying each hiding place, and how long before trying the same one again. */
const PONDER: [number, number] = [0.6, 2];
const TRIED_FOR = 14;

type Spot = { x: number; z: number };
type Job = { trap: Trap; does: 'pickUp' | 'open' };

const between = ([low, high]: readonly [number, number], random: () => number) => low + random() * (high - low);
const farFrom = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);
const inSight = (a: Spot, b: Spot) => !wallBetween(a.x, a.z, b.x, b.z);

export class Bot {
  readonly id: string;
  /** The furniture it's looking in, so the others look elsewhere. */
  checking: number | null = null;
  private random: () => number;
  private way = new Way();
  private aim = 0;
  private useAt = 0;
  /** Furniture it's tried lately, and when it would try again. */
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
  /** The swoop it's seen coming, and whether it does anything about it. */
  private swooper: number | null = null;
  private dodges = false;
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
    if (this.dodge(m, p)) return;
    const carried = m.carriedBy(p);
    if (carried) return this.carry(m, p, carried, crew);
    if (this.cleanSomeone(m, p)) return;
    const job = this.trapJob(m, p);
    if (job) return this.go(m, p, job.trap, 1.4, () => this.press(m));
    const ghost = this.pick(m, p);
    if (!ghost) return this.search(m, p, crew);
    this.checking = null;
    this.hunt(m, p, ghost);
  }

  private startOver(round: string): void {
    this.round = round;
    this.checking = this.room = this.noticeAt = this.swooper = null;
    this.tried.clear();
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

  private cleanSomeone(m: Match, p: Person): boolean {
    if (p.lock && m.holding(p.lock).length === 1) return false;
    const friend = m.players
      .filter((o) => o !== p && m.isSlimed(o) && o.slimedUntil - m.now > 1 && farFrom(o, p) < CLEAN_WITHIN)
      // Unless another bot is closer.
      .find((o) => !m.players.some((q) => q.bot && q !== p && q !== o && !m.carriedBy(q) && farFrom(q, o) < farFrom(p, o)));
    if (!friend) return false;
    this.go(m, p, friend, 1.9, () => this.press(m), true);
    return true;
  }

  // --- Traps ---

  /** Someone who could see to a trap: not carrying one, slimed, beaming, away, or leaving the traps alone. */
  private someoneFree(m: Match): boolean {
    return m.players.some((o) => !o.bot && !m.carriedBy(o) && !m.isSlimed(o) && !o.wantsBeam && !o.lock && m.now - o.activeAt < AWAY && m.now - o.trapAt < NOT_KEEN);
  }

  /** A trap job for this bot, once it's waited long enough for a person to do it. */
  private trapJob(m: Match, p: Person): Job | null {
    const job = this.nextJob(m);
    const key = job ? `${job.trap.id} ${job.does}` : '';
    if (key !== this.jobKey) [this.jobKey, this.jobSince] = [key, m.now];
    if (!job || m.now - this.jobSince < (this.someoneFree(m) ? PATIENCE : NOBODY_FREE)) return null;
    // Whichever bot is handiest does it. One that can't beam just now is ideal.
    const cost = (o: Person) => farFrom(o, job.trap) + (o.lock ? (m.holding(o.lock).length > 1 ? 6 : 14) : 0) - (o.hot || m.isSlimed(o) ? 8 : 0);
    const best = m.players.filter((o) => o.bot && !m.carriedBy(o)).sort((a, b) => cost(a) - cost(b))[0];
    return best === p ? job : null;
  }

  /** What most needs doing with a trap, whoever does it. */
  private nextJob(m: Match): Job | null {
    const loose = m.traps.filter((t) => t.carrier === null && !t.slide[0] && !t.slide[1]);
    const held = m.ghosts.filter((g) => m.holding(g).length > 0);
    const near = (t: Trap) => held.some((g) => farFrom(g, t) < 9 && inSight(g, t));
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

  /** Off to the van with a ghost, or to a ghost with an empty trap. */
  private carry(m: Match, p: Person, trap: Trap, crew: readonly Bot[]): void {
    if (trap.ghosts.length > 0) return this.go(m, p, { x: van.x1 + 1, z: (van.z0 + van.z1) / 2 }, 1.2, () => this.press(m));
    const nearest = (list: Ghost[]) => list.sort((a, b) => farFrom(a, p) - farFrom(b, p))[0];
    const ghost = nearest(m.ghosts.filter((g) => m.holding(g).length > 0)) ?? nearest(m.ghosts.filter(isOut));
    if (!ghost) return this.search(m, p, crew);
    this.go(m, p, ghost, 4.8, () => {
      const left = this.turn(towards(p, ghost));
      m.steer(this.id, 0, 0, this.aim, false, 0);
      if (left < 0.2) this.press(m);
    }, true);
  }

  // --- Beaming ghosts ---

  /** Which ghost to beam: one a teammate is struggling with first, then whichever is closest. */
  private pick(m: Match, p: Person): Ghost | null {
    if (p.lock) return p.lock;
    let best: Ghost | null = null;
    let bestCost = Infinity;
    for (const g of m.ghosts) {
      if (!isOut(g) || farFrom(g, p) > HELP_WITHIN) continue;
      const others = m.holding(g).length;
      const cost = farFrom(g, p) + (inSight(g, p) ? 0 : 7) + (others === 1 ? -7 : others >= 2 ? 14 : 0)
        - (g.mode === 'raid' ? 8 : 0) - (g.sleepy ? 5 : 0);
      if (cost < bestCost) [best, bestCost] = [g, cost];
    }
    return best;
  }

  private hunt(m: Match, p: Person, g: Ghost): void {
    if (this.cooling && p.heat <= COOL_ENOUGH) this.cooling = false;
    const canBeam = !p.hot && !this.cooling && !m.isSlimed(p) && m.now >= this.offUntil;
    if (!p.lock) {
      this.coolHead = this.random() < COOL_HEAD_CHANCE;
      return this.go(m, p, g, BEAM_FROM, () => {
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
    const helpers = m.holding(g).filter((o) => o !== p);
    const trap = helpers.length > 0 || g.sleepy
      ? m.traps.filter((t) => t.state === 'open' && farFrom(t, g) < 10 && inSight(t, p)).sort((a, b) => farFrom(a, g) - farFrom(b, g))[0]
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

  /** Follows its scanner to furniture that fits what it says, and shines at it. With no reading, tries another room. */
  private search(m: Match, p: Person, crew: readonly Bot[]): void {
    const reading = m.scan(p);
    for (const r of rooms) if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) this.visited.set(r.id, m.now);
    // How badly a hiding place fits the reading.
    const misfit = (i: number) => Math.abs(scanFrom(p, middle(hides[i]!)) - reading);
    if (this.checking !== null && (misfit(this.checking) > 0.2 || reading === 0)) this.giveUp(m);
    if (this.checking === null && reading > 0.04 && m.now >= this.ponderUntil) {
      const taken = new Set(crew.filter((b) => b !== this).map((b) => b.checking));
      const cost = (i: number) => farFrom(middle(hides[i]!), p) + misfit(i) * 40 + (taken.has(i) ? 6 : 0);
      this.checking = hides.map((_, i) => i)
        .filter((i) => misfit(i) < 0.12 && !((this.tried.get(i) ?? 0) > m.now))
        .sort((a, b) => cost(a) - cost(b))[0] ?? null;
      this.shoneFor = 0;
      this.ponderUntil = m.now + between(PONDER, this.random);
    }
    if (this.checking === null) return this.explore(m, p);
    const at = middle(hides[this.checking]!);
    this.go(m, p, at, BEAM_FROM, () => {
      const left = this.turn(towards(p, at));
      const beam = left < 0.15 && m.now >= this.ponderUntil && !p.hot && !m.isSlimed(p) && !m.carriedBy(p);
      if (beam && this.crossers(m, p, at, null).some((o) => m.shiningAt(o) !== this.checking || o.lock)) return this.stepAside(m, p, at);
      m.steer(this.id, 0, 0, this.aim, beam, 0);
      if (beam) this.shoneFor += 0.05;
      if (this.shoneFor > FLUSH_SECONDS + 0.4) this.giveUp(m);
    }, true);
  }

  private giveUp(m: Match): void {
    if (this.checking !== null) this.tried.set(this.checking, m.now + TRIED_FOR);
    this.checking = null;
  }

  private explore(m: Match, p: Person): void {
    const goal = rooms.find((r) => r.id === this.room);
    const heart = (r: (typeof rooms)[number]) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
    if (!goal || farFrom(heart(goal), p) < 3) {
      // Whichever room it hasn't seen for longest, or a close one.
      const cost = (r: (typeof rooms)[number]) => farFrom(heart(r), p) + (this.visited.has(r.id) ? 60 - Math.min(50, m.now - this.visited.get(r.id)!) : 0) + this.random() * 10;
      this.room = rooms.filter((r) => r.id !== 'drive' && r !== goal).map((r) => [r, cost(r)] as const).sort((a, b) => a[1] - b[1])[0]![0].id;
      return this.explore(m, p);
    }
    this.go(m, p, heart(goal), 2.5, () => m.steer(this.id, 0, 0, this.aim, false, 0));
  }

  // --- Getting about ---

  /** Walks to within `reach` of somewhere (and in sight of it, with `see`), then does `then`. */
  private go(m: Match, p: Person, to: Spot, reach: number, then: () => void, see = false): void {
    if (farFrom(to, p) <= reach && (!see || inSight(p, to))) {
      this.stuckFor = 0;
      m.steer(this.id, 0, 0, this.aim, false, 0);
      then();
      return;
    }
    const angle = this.way.toward(p, to);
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
