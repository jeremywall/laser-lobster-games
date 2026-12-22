import { flee, grabbed, haunt, hideIn, isLoose, isOut, nearestFragile, newGhost, sendRaider, slipAway } from './ghosts.ts';
import type { Ghost } from './ghosts.ts';
import {
  angleTo, clamp, crossing, fragiles, hides, middle, pushOut, RADIUS, roomAt, shine, starts, trapHomes, wallBetween,
} from './hotel.ts';
import { speedOf, stepWalk } from './physics.ts';
import type { BeamView, GhostMood, Pay, Phase, State, TrapState } from './shared.ts';
import {
  BANK_RELIEF, BEAM_RANGE, BLAST_DRAG, BLAST_REACH, BLAST_SPEED, BREAKOUT_SECONDS, CATCH_REACH, COOL_SECONDS, COOLER_BEAMS,
  CROSS_CALM, CROSS_SECONDS, DOUBLE_TRAPS, FLEE_SECONDS, FLUSH_SECONDS, FRAGILE, FRIGHT_RATE, GHOST_PAY, GHOSTS, GOOD_PAY,
  INPUT_LASTS, LOCK_ANGLE, LOSSES, LOST_SECONDS, OFFERS, OVER_SECONDS, OVERHEAT_SECONDS, RAID_SECONDS, RAINCOATS, READY_SECONDS,
  ROUNDS, SCAN_CLOSE, SCAN_RANGE, SCAN_WALL, SLIDE_DRAG, SLIDE_SPEED, SLIME_SAFE, SLIME_SECONDS, SMASH_CHANCE, SNAP_ANGLE, SNAP_RANGE,
  SNAP_SECONDS, TICK_MS, TRAP_COUNT, VOTE_SECONDS, VOTED_SECONDS, WRIGGLE_EXTRA,
} from './tuning.ts';
import type { Difficulty } from './tuning.ts';
import { noUpgrades, UPGRADES } from './upgrades.ts';
import type { Offer, Upgrade, Upgrades } from './upgrades.ts';
import { whatUse } from './use.ts';

const DT = TICK_MS / 1000;
/** Small enough for a trap to slide between the furniture. */
const TRAP_RADIUS = 0.35;

export interface Person {
  id: string;
  /** Played by the server (see bot.ts). */
  bot: boolean;
  x: number;
  z: number;
  yaw: number;
  move: [number, number];
  /** Where the camera looks, which points the beam. */
  aim: number;
  /** Holding the beam button. */
  wantsBeam: boolean;
  inputUntil: number;
  /** The ghost their beam is locked on. */
  lock: Ghost | null;
  /** How long they've pointed too far off, or through a wall, for the beam to hold. */
  slipping: number;
  slimedUntil: number;
  safeUntil: number;
  /** How hot their beam is, from 0 to 1, and whether it overheated and is still cooling down. */
  heat: number;
  hot: boolean;
  /** How many more splats their raincoat shrugs off. */
  coat: number;
  /** The upgrade they've voted for, by its place in `offers`. */
  vote: number | null;
  /** When they last moved, beamed or pressed something, and when they last did something with a trap. */
  activeAt: number;
  trapAt: number;
  /** Flung back by a blast, in meters a second. */
  fling: [number, number];
  slimes: number;
  cleans: number;
  blasted: number;
  overheats: number;
  shrugs: number;
  seen: number;
}

export interface Trap {
  id: number;
  x: number;
  z: number;
  state: TrapState;
  home: boolean;
  carrier: string | null;
  slide: [number, number];
  /** Who's inside. */
  ghosts: Ghost[];
  /** How many fit. */
  room: number;
  /** How long it's been left on the floor with a ghost inside. */
  left: number;
  /** The ghost on its way to open it. */
  raider: number | null;
}

const round = (n: number) => Math.round(n * 100) / 100;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How strongly a ghost hiding there shows up on the scanner of someone standing here, from 0 to 1. */
export function scanFrom(here: { x: number; z: number }, there: { x: number; z: number }): number {
  const far = Math.hypot(there.x - here.x, there.z - here.z);
  const near = clamp(1 - (far - SCAN_CLOSE) / (SCAN_RANGE - SCAN_CLOSE), 0, 1);
  return near * (wallBetween(here.x, here.z, there.x, there.z) ? SCAN_WALL : 1);
}

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  ghosts: Ghost[] = [];
  traps: Trap[] = [];
  fright = 0;
  /** From 1. */
  round = 1;
  /** Rounds lost so far, and whether this is a second go at one. */
  losses = 0;
  retry = false;
  /** What's broken this round, by its number in `fragiles`. */
  broken = new Set<number>();
  /** Pay from the rounds already won. */
  earned = 0;
  upgrades: Upgrades = noUpgrades();
  offers: Offer[] = [];
  picked: (Offer & { tie: boolean }) | null = null;
  /** Seconds spent on this try at the round. */
  seconds = 0;
  won = false;
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;
  /** How long each pair of beams has been crossed, by the two people's ids. */
  private crossed = new Map<string, { heat: number; x: number; z: number }>();
  // Counters, so browsers can tell when something has happened.
  blast = { n: 0, x: 0, z: 0 };
  locks = 0;
  wriggles = 0;
  flushes = 0;
  catches = 0;
  breakouts = 0;
  slides = 0;
  opens = 0;

  readonly difficulty: Difficulty;
  readonly random: () => number;

  /** `bots` are the ids the server plays for. */
  constructor(ids: string[], difficulty: Difficulty = 'normal', random: () => number = Math.random, bots: readonly string[] = []) {
    this.difficulty = difficulty;
    this.random = random;
    this.players = ids.map((id): Person => ({
      id, bot: bots.includes(id), x: 0, z: 0, yaw: 0, move: [0, 0], aim: 0, wantsBeam: false, inputUntil: 0, lock: null, slipping: 0,
      slimedUntil: 0, safeUntil: 0, heat: 0, hot: false, coat: 0, vote: null, activeAt: 0, trapAt: 0, fling: [0, 0], slimes: 0, cleans: 0, blasted: 0,
      overheats: 0, shrugs: 0, seen: 0,
    }));
    this.startRound();
  }

  // --- What players can do ---

  steer(id: string, x: number, z: number, aim: number, beam: boolean, n: number): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    const shrink = Math.max(1, Math.hypot(x, z));
    p.move = [x / shrink, z / shrink];
    if (Number.isFinite(aim)) p.aim = wrap(aim);
    p.wantsBeam = beam;
    p.inputUntil = this.now + INPUT_LASTS;
    if (beam || x || z) p.activeAt = this.now;
  }

  /** The Use button: whatever `whatUse` says it does here. */
  use(id: string, aim: number): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play') return;
    if (Number.isFinite(aim)) p.aim = wrap(aim);
    p.activeAt = this.now;
    const use = whatUse(
      { ...p, slimed: this.isSlimed(p), locked: p.lock !== null },
      this.players.map((o) => ({ id: o.id, x: o.x, z: o.z, slimed: this.isSlimed(o) })),
      this.traps.map((t) => ({ ...t, ghosts: t.ghosts.length })),
    );
    if (!use) return;
    const carried = this.carriedBy(p);
    if (use.does !== 'clean') p.trapAt = this.now;
    if (use.does === 'clean') {
      const friend = this.find(use.who)!;
      friend.slimedUntil = this.now;
      friend.safeUntil = this.now + SLIME_SAFE;
      friend.cleans++;
    } else if (use.does === 'open') {
      this.traps[use.trap]!.state = 'open';
      this.opens++;
    } else if (use.does === 'pickUp') {
      this.pickUp(p, this.traps[use.trap]!);
    } else if (use.does === 'slide' && carried) {
      this.slideTrap(p, carried);
    } else if (use.does === 'bank' && carried) {
      this.bank(carried);
    }
  }

  /** A vote for one of the upgrades on offer. Until time's up, it can be changed. */
  vote(id: string, offer: number): void {
    const p = this.find(id);
    if (!p || p.bot || this.phase !== 'vote' || !this.offers[offer]) return;
    p.vote = offer;
    this.hurryVote();
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    const carried = this.carriedBy(p);
    if (carried) this.putDown(carried);
    this.letGo(p);
    this.players = this.players.filter((o) => o !== p);
    for (const key of this.crossed.keys()) if (JSON.parse(key).includes(id)) this.crossed.delete(key);
    this.hurryVote();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  get winners(): string[] {
    return this.won ? this.players.map((p) => p.id) : [];
  }

  // --- Rounds ---

  private startRound(): void {
    this.phase = 'ready';
    this.phaseEnds = this.now + READY_SECONDS;
    this.fright = 0;
    this.seconds = 0;
    this.crossed.clear();
    this.broken.clear();
    this.players.forEach((p, i) => {
      Object.assign(p, starts[i % starts.length]!, {
        yaw: 0, aim: 0, move: [0, 0], wantsBeam: false, lock: null, slipping: 0, slimedUntil: 0, safeUntil: 0, heat: 0,
        hot: false, coat: RAINCOATS[this.upgrades.coats], vote: null, fling: [0, 0],
      });
    });
    this.traps = Array.from({ length: TRAP_COUNT }, (_, id): Trap => ({
      id, ...trapHomes[id]!, state: 'closed', home: true, carrier: null, slide: [0, 0], ghosts: [],
      room: id < DOUBLE_TRAPS[this.upgrades.trap] ? 2 : 1, left: 0, raider: null,
    }));
    const crew = Math.min(4, Math.max(1, this.players.length));
    this.ghosts = Array.from({ length: GHOSTS[this.difficulty][this.round - 1]![crew - 1]! }, (_, id) => newGhost(id));
    this.scatter();
  }

  /** Hides every ghost somewhere new, spread over the rooms. */
  private scatter(): void {
    const spots = hides.map((_, i) => i);
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [spots[i], spots[j]] = [spots[j]!, spots[i]!];
    }
    // Every room gets one before any gets a second.
    const seen = new Map<string, number>();
    const turn = new Map(spots.map((i) => {
      const { x, z } = middle(hides[i]!);
      const room = roomAt(x, z).id;
      seen.set(room, (seen.get(room) ?? 0) + 1);
      return [i, seen.get(room)!] as const;
    }));
    spots.sort((a, b) => turn.get(a)! - turn.get(b)!);
    this.ghosts.forEach((g, i) => hideIn(this, g, spots[i]!));
  }

  private endRound(won: boolean): void {
    for (const p of this.players) {
      p.lock = null;
      p.move = [0, 0];
      p.wantsBeam = false;
      p.fling = [0, 0];
    }
    this.crossed.clear();
    if (won) {
      const pay = this.pay();
      this.earned += pay.total;
      if (this.round < ROUNDS) {
        this.phase = 'vote';
        this.phaseEnds = this.now + VOTE_SECONDS;
        this.offers = this.makeOffers(pay.total >= GOOD_PAY * GHOST_PAY * this.ghosts.length ? 2 : 1);
        return;
      }
    } else {
      this.losses++;
    }
    this.won = won;
    const again = !won && this.losses < LOSSES;
    this.phase = again ? 'lost' : 'over';
    this.phaseEnds = this.now + (again ? LOST_SECONDS : OVER_SECONDS);
  }

  // --- Pay and upgrades ---

  /** What the crew has earned on this try at the round. */
  pay(): Pay {
    const ghosts = this.ghosts.filter((g) => g.mode === 'banked').length * GHOST_PAY;
    const damage = [...this.broken].reduce((sum, i) => sum + FRAGILE[fragiles[i]!.kind].cost, 0);
    return { ghosts, damage, total: Math.max(0, ghosts - damage) };
  }

  /** Picks upgrades to vote on. Never one the crew has already, unless this one is better. */
  private makeOffers(level: 1 | 2): Offer[] {
    const ids = (Object.keys(UPGRADES) as Upgrade[]).filter((id) => this.upgrades[id] < level);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    return ids.slice(0, OFFERS).map((id) => ({ id, level }));
  }

  /** Once every person has voted, there's no need to wait. Bots leave it to people. */
  private hurryVote(): void {
    if (this.phase !== 'vote' || this.players.some((p) => !p.bot && p.vote === null)) return;
    this.phaseEnds = Math.min(this.phaseEnds, this.now + VOTED_SECONDS);
  }

  /** The most votes wins. A tie, including nobody voting at all, is settled at random. */
  private countVotes(): void {
    const votes = this.offers.map((_, i) => this.players.filter((p) => p.vote === i).length);
    const most = Math.max(...votes);
    const top = this.offers.filter((_, i) => votes[i] === most);
    const chosen = top[Math.floor(this.random() * top.length)];
    this.offers = [];
    if (!chosen) return;
    this.upgrades[chosen.id] = chosen.level;
    this.picked = { ...chosen, tie: most > 0 && top.length > 1 };
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      this.seconds += DT;
      for (const p of this.players) this.walk(p);
      this.keepApart();
      for (const p of this.players) {
        this.beam(p);
        this.warm(p);
      }
      for (const g of this.ghosts) {
        haunt(this, g, this.holding(g));
        this.knockOver(g);
      }
      this.crossBeams();
      this.moveTraps();
      this.scare();
      return;
    }
    if (this.now < this.phaseEnds - 1e-6) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      for (const p of this.players) p.trapAt = this.now;
    } else if (this.phase === 'over') {
      this.finished = true;
    } else {
      this.retry = this.phase === 'lost';
      if (this.phase === 'vote') {
        this.countVotes();
        this.round++;
      }
      this.startRound();
    }
  }

  private walk(p: Person): void {
    const quiet = p.inputUntil <= this.now;
    if (quiet) p.wantsBeam = false;
    const [dx, dz] = quiet ? [0, 0] : p.move;
    const beaming = this.isBeaming(p);
    stepWalk(p, dx, dz, DT, speedOf(this.carriedBy(p) !== undefined, beaming, this.upgrades.shoes), beaming ? p.aim : null);
    const [vx, vz] = p.fling;
    if (vx || vz) {
      p.x += vx * DT;
      p.z += vz * DT;
      pushOut(p);
      const slow = Math.exp(-BLAST_DRAG * DT);
      p.fling = Math.hypot(vx, vz) * slow < 0.4 ? [0, 0] : [vx * slow, vz * slow];
    }
  }

  /** Stops people standing inside each other. */
  private keepApart(): void {
    for (const p of this.players) {
      for (const other of this.players) {
        if (p === other) continue;
        const dx = other.x - p.x;
        const dz = other.z - p.z;
        const far = Math.hypot(dx, dz);
        if (far >= RADIUS * 2) continue;
        const push = (RADIUS * 2 - far) / 2;
        const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
        other.x += nx * push;
        other.z += nz * push;
        pushOut(other);
      }
    }
  }

  // --- Beams ---

  /** Whether their beam is on: the button held, and nothing stopping it. */
  isBeaming(p: Person): boolean {
    return this.phase === 'play' && p.wantsBeam && !this.isSlimed(p) && !p.hot && !this.carriedBy(p);
  }

  isSlimed(p: Person): boolean {
    return p.slimedUntil > this.now;
  }

  holding(g: Ghost): Person[] {
    return this.players.filter((p) => p.lock === g);
  }

  /** Which piece of furniture their beam is shining at, if any. */
  shiningAt(p: Person): number | null {
    return this.isBeaming(p) && !p.lock ? shine(p.x, p.z, p.aim).hide : null;
  }

  private beam(p: Person): void {
    if (!this.isBeaming(p)) {
      this.letGo(p);
      return;
    }
    const held = p.lock;
    if (held) {
      const far = Math.hypot(held.x - p.x, held.z - p.z);
      const off = Math.abs(angleTo(p.aim, Math.atan2(held.x - p.x, held.z - p.z)));
      const bad = (off > SNAP_ANGLE && far > 1) || wallBetween(p.x, p.z, held.x, held.z);
      p.slipping = bad ? p.slipping + DT : 0;
      if (far > SNAP_RANGE || p.slipping >= SNAP_SECONDS) this.letGo(p);
      return;
    }
    const target = this.inSights(p);
    if (!target) return;
    const first = this.holding(target).length === 0;
    p.lock = target;
    p.slipping = 0;
    this.locks++;
    if (first) grabbed(this, target);
    else target.wriggleAt += WRIGGLE_EXTRA;
  }

  /** Beams heat up while they're on, and cool while they're off. One that overheats has to cool right down. */
  private warm(p: Person): void {
    if (this.isBeaming(p)) {
      p.heat += DT / (OVERHEAT_SECONDS * COOLER_BEAMS[this.upgrades.beams]);
      if (p.heat >= 1 - 1e-6) this.overheat(p);
      return;
    }
    p.heat = Math.max(0, p.heat - DT / COOL_SECONDS);
    if (p.heat < 1e-6) p.hot = false;
  }

  private overheat(p: Person): void {
    p.heat = 1;
    p.hot = true;
    p.overheats++;
    this.letGo(p);
  }

  /** The ghost nearest to where they point, if any is close enough to lock on to. */
  private inSights(p: Person): Ghost | null {
    let best: Ghost | null = null;
    let bestOff = LOCK_ANGLE;
    for (const g of this.ghosts) {
      if (!isOut(g) || g.slipperyUntil > this.now) continue;
      const far = Math.hypot(g.x - p.x, g.z - p.z);
      if (far > BEAM_RANGE || wallBetween(p.x, p.z, g.x, g.z)) continue;
      // Up close, a ghost fills more of the view.
      const off = Math.abs(angleTo(p.aim, Math.atan2(g.x - p.x, g.z - p.z))) - Math.min(0.6, 0.5 / Math.max(0.1, far));
      if (off < bestOff) [best, bestOff] = [g, off];
    }
    return best;
  }

  /** One beam lets go. If it was the last, the ghost is off. */
  private letGo(p: Person): void {
    const g = p.lock;
    p.lock = null;
    p.slipping = 0;
    if (g && isLoose(g) && this.holding(g).length === 0) slipAway(this, g);
  }

  /** Every beam lets go of a ghost at once. */
  release(g: Ghost): void {
    for (const p of this.holding(g)) p.lock = null;
    if (isLoose(g)) slipAway(this, g);
  }

  /** Where someone's beam ends, and the ghost it's locked on. Null while it's off. */
  beamOf(p: Person): (BeamView & { hide: number | null }) | null {
    if (!this.isBeaming(p)) return null;
    if (p.lock) return { x: p.lock.x, z: p.lock.z, ghost: p.lock.id, hide: null };
    return { ...shine(p.x, p.z, p.aim), ghost: null };
  }

  /** Beams that cross spark, and after a second, blast everyone holding them apart. */
  private crossBeams(): void {
    const beams = this.players.flatMap((p) => {
      const beam = this.beamOf(p);
      return beam ? [{ p, beam }] : [];
    });
    const touching = new Set<string>();
    for (const [i, a] of beams.entries()) {
      for (const b of beams.slice(i + 1)) {
        // Beams on the same ghost, or shining at the same furniture, meet there. That's teamwork.
        if (a.beam.ghost !== null && a.beam.ghost === b.beam.ghost) continue;
        if (a.beam.hide !== null && a.beam.hide === b.beam.hide) continue;
        const at = crossing(a.p, a.beam, b.p, b.beam);
        if (!at) continue;
        const key = JSON.stringify([a.p.id, b.p.id]);
        touching.add(key);
        this.crossed.set(key, { heat: (this.crossed.get(key)?.heat ?? 0) + DT / CROSS_SECONDS, ...at });
      }
    }
    const blown = new Set<Person>();
    for (const [key, spark] of this.crossed) {
      if (!touching.has(key)) {
        spark.heat -= (DT / CROSS_SECONDS) * CROSS_CALM;
        if (spark.heat <= 0) this.crossed.delete(key);
      } else if (spark.heat >= 1 - 1e-6) {
        this.crossed.delete(key);
        this.blast = { n: this.blast.n + 1, x: round(spark.x), z: round(spark.z) };
        for (const id of JSON.parse(key) as string[]) {
          const p = this.find(id);
          if (!p || blown.has(p)) continue;
          blown.add(p);
          this.blowBack(p, spark);
        }
        fragiles.forEach((f, i) => {
          if (Math.hypot(f.x - spark.x, f.z - spark.z) <= BLAST_REACH && !wallBetween(spark.x, spark.z, f.x, f.z)) this.smash(i);
        });
      }
    }
    if (blown.size === 0) return;
    // Their other sparks go out too.
    for (const key of this.crossed.keys()) {
      if ((JSON.parse(key) as string[]).some((id) => [...blown].some((p) => p.id === id))) this.crossed.delete(key);
    }
  }

  private blowBack(p: Person, from: { x: number; z: number }): void {
    const dx = p.x - from.x;
    const dz = p.z - from.z;
    const far = Math.hypot(dx, dz);
    const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [-Math.sin(p.yaw), -Math.cos(p.yaw)];
    p.fling = [nx * BLAST_SPEED, nz * BLAST_SPEED];
    p.blasted++;
    if (p.lock) this.release(p.lock);
    this.overheat(p);
  }

  // --- Slime ---

  canSlime(p: Person): boolean {
    return !this.isSlimed(p) && p.safeUntil <= this.now;
  }

  slime(p: Person): void {
    if (p.coat > 0) {
      p.coat--;
      p.shrugs++;
      p.safeUntil = this.now + SLIME_SAFE;
      return;
    }
    p.slimedUntil = this.now + SLIME_SECONDS;
    p.safeUntil = p.slimedUntil + SLIME_SAFE;
    p.slimes++;
    this.letGo(p);
  }

  // --- Things that break ---

  /** A ghost held by a beam knocks over whatever it bumps into. A loose one rushing about might. */
  private knockOver(g: Ghost): void {
    if (!isOut(g)) return;
    const by = nearestFragile(g);
    // Only as it gets there, so one coming out of a desk doesn't always break the lamp on top.
    if (by !== g.brushing && by !== -1) {
      const held = this.holding(g).length > 0;
      if (held || ((g.mode === 'flee' || g.mode === 'swoop') && this.random() < SMASH_CHANCE)) this.smash(by);
    }
    g.brushing = by;
  }

  smash(which: number): void {
    if (this.broken.has(which)) return;
    this.broken.add(which);
    this.fright = Math.min(100, this.fright + FRAGILE[fragiles[which]!.kind].scare);
  }

  // --- Traps ---

  carriedBy(p: Person): Trap | undefined {
    return this.traps.find((t) => t.carrier === p.id);
  }

  private pickUp(p: Person, trap: Trap): void {
    trap.carrier = p.id;
    trap.home = false;
    trap.slide = [0, 0];
    trap.left = 0;
    // Picking up an open trap shuts it.
    if (trap.state === 'open') trap.state = 'closed';
    this.callOff(trap);
    this.letGo(p);
  }

  private putDown(trap: Trap): void {
    trap.carrier = null;
    trap.left = 0;
    pushOut(trap, TRAP_RADIUS);
  }

  private slideTrap(p: Person, trap: Trap): void {
    const [nx, nz] = [Math.sin(p.aim), Math.cos(p.aim)];
    p.yaw = p.aim;
    // Close by at first, so it never starts on the other side of a wall.
    trap.x = p.x + nx * 0.4;
    trap.z = p.z + nz * 0.4;
    trap.slide = [nx * SLIDE_SPEED, nz * SLIDE_SPEED];
    this.putDown(trap);
    this.slides++;
  }

  /** Into the van it goes. The empty trap goes back to its place. */
  private bank(trap: Trap): void {
    for (const g of trap.ghosts) g.mode = 'banked';
    this.fright = Math.max(0, this.fright - (BANK_RELIEF * trap.ghosts.length) / this.ghosts.length);
    Object.assign(trap, trapHomes[trap.id]!, { state: 'closed', home: true, carrier: null, ghosts: [], left: 0 });
    if (this.ghosts.every((g) => g.mode === 'banked')) this.endRound(true);
  }

  private moveTraps(): void {
    for (const trap of this.traps) {
      const carrier = trap.carrier === null ? undefined : this.find(trap.carrier);
      if (carrier) {
        trap.x = carrier.x;
        trap.z = carrier.z;
        continue;
      }
      const [vx, vz] = trap.slide;
      if (vx || vz) {
        trap.x += vx * DT;
        trap.z += vz * DT;
        pushOut(trap, TRAP_RADIUS);
        const slow = Math.exp(-SLIDE_DRAG * DT);
        trap.slide = Math.hypot(vx, vz) * slow < 0.5 ? [0, 0] : [vx * slow, vz * slow];
      }
      if (trap.state === 'open') this.tryCatch(trap);
      if (trap.ghosts.length > 0) this.tempt(trap);
    }
  }

  /** Only a ghost held by a beam is caught. The lid stays open while there's room for another. */
  private tryCatch(trap: Trap): void {
    const ghost = this.ghosts.find((g) => isOut(g) && Math.hypot(g.x - trap.x, g.z - trap.z) <= CATCH_REACH && this.holding(g).length > 0);
    if (!ghost) return;
    ghost.mode = 'trapped';
    for (const p of this.holding(ghost)) p.lock = null;
    trap.ghosts.push(ghost);
    if (trap.ghosts.length >= trap.room) trap.state = 'full';
    trap.left = 0;
    trap.slide = [0, 0];
    this.catches++;
  }

  /** A trap left lying about with a ghost inside brings another to open it. */
  private tempt(trap: Trap): void {
    trap.left += DT;
    const raider = this.raiderOf(trap);
    // Beamed, or already caught: it's forgotten about the trap.
    if (trap.raider !== null && raider?.mode !== 'raid') trap.raider = null;
    if (trap.raider === null && trap.left >= BREAKOUT_SECONDS) sendRaider(this, trap);
  }

  private raiderOf(trap: Trap): Ghost | undefined {
    return trap.raider === null ? undefined : this.ghosts[trap.raider];
  }

  private callOff(trap: Trap): void {
    const raider = this.raiderOf(trap);
    trap.raider = null;
    if (raider?.mode === 'raid') flee(this, raider, FLEE_SECONDS);
  }

  /** The raider has got the catch undone. */
  breakOut(trap: Trap, raider: Ghost): void {
    const freed = trap.ghosts;
    trap.ghosts = [];
    trap.state = 'closed';
    trap.raider = null;
    trap.left = 0;
    this.breakouts++;
    flee(this, raider, FLEE_SECONDS);
    for (const g of freed) {
      Object.assign(g, { x: trap.x, z: trap.z, tired: 0, sleepy: false });
      slipAway(this, g);
    }
  }

  // --- The fright meter ---

  private scare(): void {
    if (this.phase !== 'play') return;
    if (this.ghosts.some(isLoose)) this.fright = Math.min(100, this.fright + FRIGHT_RATE[this.difficulty] * DT);
    if (this.fright >= 100) this.endRound(false);
  }

  // --- What everyone sees ---

  /** How near someone is to a hidden ghost, from 0 to 1. */
  scan(p: Person): number {
    return this.ghosts.reduce((best, g) => (g.mode === 'hidden' ? Math.max(best, scanFrom(p, g)) : best), 0);
  }

  /** Hidden ghosts are left out: only the scanner gives them away, and each person gets their own. */
  view(id: string): State {
    const me = this.find(id);
    const left = (until: number) => round(Math.max(0, until - this.now));
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      clock: this.phase === 'play' ? 0 : left(this.phaseEnds),
      difficulty: this.difficulty,
      round: this.round,
      rounds: ROUNDS,
      retry: this.retry,
      ghostsTotal: this.ghosts.length,
      banked: this.ghosts.filter((g) => g.mode === 'banked').length,
      fright: round(this.fright),
      seconds: round(this.seconds),
      players: this.players.map((p) => {
        const beam = this.beamOf(p);
        return {
          id: p.id,
          x: round(p.x),
          z: round(p.z),
          yaw: round(wrap(p.yaw)),
          beam: beam && { x: round(beam.x), z: round(beam.z), ghost: beam.ghost },
          carrying: this.carriedBy(p)?.id ?? null,
          slimed: left(p.slimedUntil),
          heat: round(p.heat),
          hot: p.hot,
          coat: p.coat,
          vote: p.vote,
          slimes: p.slimes,
          cleans: p.cleans,
          blasted: p.blasted,
          overheats: p.overheats,
          shrugs: p.shrugs,
          seen: p.seen,
        };
      }),
      ghosts: this.ghosts.filter(isOut).map((g) => ({
        id: g.id,
        x: round(g.x),
        z: round(g.z),
        yaw: round(wrap(g.yaw)),
        mood: (g.mode === 'hiding' ? 'float' : g.mode) as GhostMood,
        beams: this.holding(g).length,
        tired: round(g.tired),
        sleepy: g.sleepy,
      })),
      traps: this.traps.map((t) => {
        const raider = this.raiderOf(t);
        return {
          id: t.id, x: round(t.x), z: round(t.z), state: t.state, ghosts: t.ghosts.length, room: t.room, home: t.home, carrier: t.carrier,
          raid: raider ? round(Math.min(1, raider.fiddled / RAID_SECONDS)) : null,
        };
      }),
      shaking: this.ghosts.filter((g) => g.mode === 'hidden' && g.flush > 0 && g.flush < FLUSH_SECONDS).map((g) => g.hide),
      sparks: [...this.crossed.values()].map((s) => ({ x: round(s.x), z: round(s.z), heat: round(Math.max(0, s.heat)) })),
      broken: [...this.broken],
      pay: this.pay(),
      earned: this.earned,
      upgrades: { ...this.upgrades },
      offers: this.offers,
      picked: this.picked,
      scan: me && this.phase === 'play' ? round(this.scan(me)) : 0,
      blast: this.blast,
      locks: this.locks,
      wriggles: this.wriggles,
      flushes: this.flushes,
      catches: this.catches,
      breakouts: this.breakouts,
      slides: this.slides,
      opens: this.opens,
      won: this.won,
    };
  }
}
