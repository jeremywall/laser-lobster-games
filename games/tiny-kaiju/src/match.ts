import { dadAt, planVisits } from './dad.ts';
import type { Visit } from './dad.ts';
import { angleTo, BODY_KEYS, hop, nudge, onGround, step } from './physics.ts';
import type { Body } from './physics.ts';
import { MONSTERS, TICK_MS } from './shared.ts';
import type { MonsterKind, Phase, State, Status } from './shared.ts';
import {
  alongFall, changeFor, gapTo, groundAt, HALF_X, HALF_Z, isFlat, isTall, newTown, onTable, sharePoints, startsFor, strengthOf, toughness, underFall,
} from './town.ts';
import type { Building, Spot } from './town.ts';
import {
  BOX_COST, BOX_SECONDS, BUILDINGS, CLIMB_LIFT, CLIMB_SECONDS, CRASH_HITS, CRASH_SPEED, DOWN_SECONDS, EARLY_PRESS, FIRST_READY_SECONDS, FLAT_SECONDS,
  FLOOR_HEIGHT, GRACE_SECONDS, HEIGHT, INPUT_LASTS, KNOCK_LIFT, KNOCK_SPEED, MAX_REWIND, OFF_DROP, OVER_SECONDS, RADIUS, READY_SECONDS, ROUND_SECONDS, ROUNDS,
  SAFE_SECONDS, SCORES_SECONDS, SMASH_ARC, SMASH_REACH, SMASH_RIVAL_REACH, SMASH_WAIT, STILL, TALL, TOPPLE_HITS, TOPPLE_SECONDS, TOPPLE_WIDTH,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** How many ticks back a smash can look. */
const REWIND_TICKS = Math.round(MAX_REWIND / DT);
/** Where the toy box is, just off the back of the table on the left. They come out of it onto the nearest free spot. */
export const BOX_SPOT: Spot = { x: -6.4, z: -HALF_Z };

/** What everyone starts a round with. */
const FRESH = {
  status: 'in' as Status, backAt: 0, move: [0, 0] as [number, number], moveUntil: 0, hopPressed: -Infinity, smashPressed: -Infinity, readyAt: 0,
  downUntil: 0, safeUntil: 0, freeAt: -Infinity, knockedBy: null, crashed: true, gained: 0,
};

export interface Person extends Body {
  id: string;
  /** Which starting spot is theirs in the first round. */
  seat: number;
  kind: MonsterKind;
  status: Status;
  /** When they're back from the toy box or from falling off. */
  backAt: number;
  move: [number, number];
  moveUntil: number;
  /** When they last pressed each button and it hasn't happened yet. */
  hopPressed: number;
  smashPressed: number;
  /** How many ticks behind the server their screen was when they pressed smash. */
  behind: number;
  /** When they can smash again. */
  readyAt: number;
  downUntil: number;
  safeUntil: number;
  /** When they could last move again after something that wasn't up to them. */
  freeAt: number;
  /** Who knocked them over, and whether they've already fallen into a building since. */
  knockedBy: string | null;
  crashed: boolean;
  /** Where they were in the last few ticks, newest first, for judging a smash by what the smasher saw. */
  past: { x: number; y: number; z: number }[];
  smashes: number;
  hops: number;
  knocks: number;
  caught: number;
  falls: number;
  score: number;
  gained: number;
  seen: number;
  /** The last town change their browser has. */
  have: number;
}

/** A building as the server knows it. */
export interface Target extends Building {
  /** The last change it had (see TownView). 0 if it's new this round. */
  rev: number;
  /** How much each player has hurt it, by id, in the order they started. */
  helpers: Map<string, number>;
  /** Who felled it, while it's toppling. */
  by: string | null;
}

const round = (n: number, by = 100) => Math.round(n * by) / by;

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  round = 0;
  winners: string[] = [];
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;
  /** When "go" was. */
  startedAt = 0;
  town: Target[] = [];
  rev = 0;
  tough = 1;
  visits: Visit[] = [];
  flat = false;
  private readonly random: () => number;

  constructor(ids: string[], random: () => number = Math.random) {
    this.random = random;
    this.players = ids.map((id, i): Person => ({
      id, seat: i, kind: MONSTERS[i % MONSTERS.length]!, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0,
      ...FRESH, behind: 0, past: [], smashes: 0, hops: 0, knocks: 0, caught: 0, falls: 0, score: 0, seen: 0, have: 0,
    }));
    this.startRound();
  }

  // --- What players can do ---

  steer(id: string, x: number, z: number, n: number): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    const shrink = Math.max(1, Math.hypot(x, z));
    p.move = [x / shrink, z / shrink];
    p.moveUntil = this.now + INPUT_LASTS;
  }

  /** Asks for a hop, which starts on the next tick they're on the ground. */
  hop(id: string): void {
    const p = this.find(id);
    if (p && this.phase === 'play') p.hopPressed = this.now;
  }

  /** Asks for a smash, on the next tick they can. `shownAt` is the moment (as `at`) their screen was showing. */
  smash(id: string, shownAt = this.madeAt): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play') return;
    p.smashPressed = this.now;
    p.behind = Math.min(REWIND_TICKS, Math.max(0, Math.round((this.madeAt - shownAt) / TICK_MS)));
  }

  /** Picks a monster, before the first round only. */
  pick(id: string, kind: MonsterKind): void {
    const p = this.find(id);
    if (p && this.phase === 'ready' && this.round === 1) p.kind = kind;
  }

  /** Their browser says which town change it has. A page that's just been opened again has none of them. */
  has(id: string, rev: number): void {
    const p = this.find(id);
    if (p && Number.isSafeInteger(rev) && rev >= 0 && rev <= this.rev) p.have = rev;
  }

  leave(id: string): void {
    if (!this.find(id)) return;
    this.players = this.players.filter((p) => p.id !== id);
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string | null): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  dad(): ReturnType<typeof dadAt> {
    return this.phase === 'play' ? dadAt(this.visits, this.now - this.startedAt + TINY) : null;
  }

  isDown(p: Person): boolean {
    return p.downUntil > this.now + TINY;
  }

  isSafe(p: Person): boolean {
    return p.safeUntil > this.now + TINY;
  }

  // --- Rounds ---

  private startRound(): void {
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.flat = false;
    this.tough = toughness(this.players.length);
    this.town = newTown(this.round).map((b) => ({ ...b, rev: 0, helpers: new Map(), by: null }));
    this.visits = planVisits(this.random);
    const starts = startsFor(this.round, 8);
    for (const p of this.players) {
      const start = starts[(p.seat + this.round - 1) % starts.length]!;
      Object.assign(p, start, { y: 0, vx: 0, vy: 0, vz: 0, yaw: Math.atan2(-start.x, -start.z), ...FRESH, past: [] });
    }
  }

  private endRound(): void {
    if (this.round >= ROUNDS) {
      this.endGame();
      return;
    }
    this.phase = 'scores';
    this.phaseEnds = this.now + SCORES_SECONDS;
    this.settle();
  }

  private endGame(): void {
    this.phase = 'over';
    this.phaseEnds = this.now + OVER_SECONDS;
    this.settle();
    const best = Math.max(...this.players.map((p) => p.score));
    this.winners = this.players.filter((p) => p.score === best).map((p) => p.id);
  }

  /** Everybody stops, back on the table if they were off it. */
  private settle(): void {
    for (const b of this.town) if (b.fall) this.change(b, () => { b.fall = null; });
    for (const p of this.players) {
      if (p.status !== 'in' || !onTable(p.x, p.z)) this.putBack(p);
      Object.assign(p, { status: 'in', backAt: 0, move: [0, 0], vx: 0, vy: 0, vz: 0, y: groundAt(this.town, p.x, p.z), downUntil: 0, safeUntil: 0 });
    }
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      this.getUp();
      this.look();
      this.useSmashes();
      for (const p of this.players) this.walk(p);
      this.keepApart();
      this.topple();
      this.comeBack();
      for (const p of this.onTop()) {
        p.past.unshift({ x: p.x, y: p.y, z: p.z });
        p.past.length = Math.min(p.past.length, REWIND_TICKS + 1);
      }
      if (!this.flat && isFlat(this.town)) {
        this.flat = true;
        this.phaseEnds = Math.min(this.phaseEnds, this.now + FLAT_SECONDS);
      }
      if (this.now >= this.phaseEnds - TINY) this.endRound();
      return;
    }
    if (this.now < this.phaseEnds - TINY) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.startedAt = this.now;
      this.phaseEnds = this.now + ROUND_SECONDS;
    } else if (this.phase === 'scores') {
      this.startRound();
    } else {
      this.finished = true;
    }
  }

  /** Everyone on the table. */
  onTop(): Person[] {
    return this.players.filter((p) => p.status === 'in');
  }

  private pressed(at: number): boolean {
    return this.now - at <= EARLY_PRESS + DT + TINY;
  }

  private pushing(p: Person): boolean {
    return p.moveUntil > this.now && Math.hypot(...p.move) > STILL;
  }

  // --- Dad ---

  /**
   * While he's looking, anyone who pushes the stick, hops or smashes is caught. Only what they press counts, not where they end up, so
   * nobody's caught for sliding, falling or being knocked over. The short grace starts when he does, or when they can move again.
   */
  private look(): void {
    const dad = this.dad();
    if (dad?.stage !== 'look') return;
    for (const p of this.onTop()) {
      const from = Math.max(this.startedAt + dad.started, p.freeAt) + GRACE_SECONDS;
      if (this.isDown(p) || this.now < from - TINY) continue;
      if (this.pushing(p) || p.hopPressed >= from - TINY || p.smashPressed >= from - TINY) this.boxUp(p);
    }
  }

  private boxUp(p: Person): void {
    const cost = Math.min(BOX_COST, p.score);
    p.score -= cost;
    p.gained -= cost;
    p.caught++;
    this.takeAway(p, 'box', BOX_SECONDS);
    Object.assign(p, BOX_SPOT, { y: 0 });
  }

  private takeAway(p: Person, status: Status, seconds: number): void {
    Object.assign(p, { status, backAt: this.now + seconds, vx: 0, vy: 0, vz: 0, downUntil: 0, knockedBy: null, crashed: true, hopPressed: -Infinity, smashPressed: -Infinity, past: [] });
  }

  /** Lets people out of the toy box, and back up onto the table. */
  private comeBack(): void {
    for (const p of this.players) {
      if (p.status === 'in') {
        if (p.y < -OFF_DROP) {
          p.falls++;
          this.takeAway(p, 'off', CLIMB_SECONDS);
        }
      } else if (this.now >= p.backAt - TINY) {
        this.putBack(p);
        Object.assign(p, { status: 'in', vy: CLIMB_LIFT, safeUntil: this.now + SAFE_SECONDS, freeAt: this.now, past: [] });
      }
    }
  }

  /** The nearest free spot on the table to where they are, facing the middle. */
  private putBack(p: Person): void {
    const others = this.onTop().filter((o) => o !== p);
    const [wide, deep] = [HALF_X - RADIUS, HALF_Z - RADIUS];
    let best = { x: 0, z: deep, far: Infinity };
    for (let x = -wide; x <= wide + TINY; x += wide / 24) {
      for (let z = -deep; z <= deep + TINY; z += deep / 24) {
        const far = Math.hypot(x - p.x, z - p.z);
        if (far >= best.far || groundAt(this.town, x, z) > 0 || others.some((o) => Math.hypot(o.x - x, o.z - z) < RADIUS * 2.2)) continue;
        best = { x, z, far };
      }
    }
    Object.assign(p, { x: best.x, y: 0, z: best.z, vx: 0, vy: 0, vz: 0, yaw: Math.atan2(-best.x, -best.z) });
  }

  // --- Moving ---

  /** Anyone who's been down long enough is on their feet again, and safe for a moment. */
  private getUp(): void {
    for (const p of this.onTop()) {
      if (p.downUntil === 0 || this.isDown(p)) continue;
      Object.assign(p, { downUntil: 0, safeUntil: this.now + SAFE_SECONDS, freeAt: this.now, knockedBy: null, crashed: true });
    }
  }

  private walk(p: Person): void {
    if (p.status !== 'in') return;
    const down = this.isDown(p);
    if (!down && this.pressed(p.hopPressed) && onGround(p, this.town)) {
      p.hopPressed = -Infinity;
      p.hops++;
      hop(p);
    }
    const [dx, dz] = this.pushing(p) ? p.move : [0, 0];
    const [vx, vz] = [p.vx, p.vz];
    const bump = step(p, dx, dz, DT, down, this.town);
    if (down && !p.crashed && bump >= CRASH_SPEED) this.crash(p, vx, vz);
  }

  /** Someone who was knocked over has fallen into a building, which counts as a smash by whoever did it. */
  private crash(p: Person, vx: number, vz: number): void {
    const far = Math.hypot(vx, vz) || 1;
    // Just past the wall they hit.
    const at = { x: p.x + (vx / far) * RADIUS, z: p.z + (vz / far) * RADIUS };
    const near = this.town.filter((b) => b.floors.length > 0).sort((a, b) => gapTo(a.lot, at) - gapTo(b.lot, at))[0];
    if (!near || gapTo(near.lot, at) > RADIUS) return;
    p.crashed = true;
    this.hurt(near, CRASH_HITS, p.knockedBy, Math.atan2(vx, vz));
  }

  /** Stops monsters standing inside each other. You can hop over someone. */
  private keepApart(): void {
    const people = this.onTop();
    people.forEach((p, i) => {
      for (const other of people.slice(i + 1)) {
        const [dx, dz] = [other.x - p.x, other.z - p.z];
        const far = Math.hypot(dx, dz);
        const overlap = RADIUS * 2 - far;
        if (overlap <= 0 || Math.abs(other.y - p.y) > HEIGHT * 0.75) continue;
        const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
        nudge(p, (-nx * overlap) / 2, (-nz * overlap) / 2, this.town);
        nudge(other, (nx * overlap) / 2, (nz * overlap) / 2, this.town);
        for (const one of [p, other]) one.y = Math.max(one.y, groundAt(this.town, one.x, one.z));
      }
    });
  }

  // --- Smashing ---

  /** Works out everyone's smashes before anybody goes flying, so two people can knock each other over. */
  private useSmashes(): void {
    const looking = this.dad()?.stage === 'look';
    const hits: { by: Person; rival: Person; nx: number; nz: number }[] = [];
    for (const p of this.onTop()) {
      if (!this.pressed(p.smashPressed) || p.readyAt > this.now + TINY || this.isDown(p)) continue;
      p.smashPressed = -Infinity;
      p.readyAt = this.now + SMASH_WAIT;
      p.smashes++;
      const target = this.inFront(p);
      if (target) this.hurt(target, 1, p.id, p.yaw, Math.max(0, Math.floor((p.y + 0.3) / FLOOR_HEIGHT)));
      // Nobody can be hit while he's looking.
      if (looking) continue;
      for (const rival of this.onTop()) {
        if (rival === p || this.isDown(rival) || this.isSafe(rival)) continue;
        const saw = rival.past[Math.min(p.behind, rival.past.length - 1)] ?? rival;
        const [dx, dz] = [saw.x - p.x, saw.z - p.z];
        const far = Math.hypot(dx, dz);
        if (far > SMASH_RIVAL_REACH || Math.abs(saw.y - p.y) > HEIGHT) continue;
        // Right on top of each other, every way is ahead.
        if (far > 0.3 && Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) > SMASH_ARC) continue;
        hits.push({ by: p, rival, nx: far > 0.01 ? dx / far : Math.sin(p.yaw), nz: far > 0.01 ? dz / far : Math.cos(p.yaw) });
      }
    }
    for (const { by, rival, nx, nz } of hits) this.knock(rival, by.id, nx, nz);
  }

  /** The building right in front of someone, or the one they're standing on. */
  private inFront(p: Person): Target | null {
    const ahead = { x: p.x + Math.sin(p.yaw) * SMASH_REACH * 0.7, z: p.z + Math.cos(p.yaw) * SMASH_REACH * 0.7 };
    let best: Target | null = null;
    for (const b of this.town) {
      const { lot } = b;
      if (b.floors.length === 0 || gapTo(lot, p) > SMASH_REACH) continue;
      // The nearest bit of wall to them. Standing on it, or right up against it, every way is ahead.
      const [dx, dz] = [Math.min(lot.x + lot.w / 2, Math.max(lot.x - lot.w / 2, p.x)) - p.x, Math.min(lot.z + lot.d / 2, Math.max(lot.z - lot.d / 2, p.z)) - p.z];
      if (gapTo(lot, ahead) > 0 && Math.hypot(dx, dz) > 0.05 && Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) > SMASH_ARC) continue;
      if (!best || gapTo(lot, ahead) < gapTo(best.lot, ahead)) best = b;
    }
    return best;
  }

  /** Knocks someone over. If they fall into a building, `by` did it. */
  private knock(rival: Person, by: string | null, nx: number, nz: number): void {
    if (this.isDown(rival) || this.isSafe(rival)) return;
    Object.assign(rival, {
      vx: nx * KNOCK_SPEED, vz: nz * KNOCK_SPEED, vy: KNOCK_LIFT, downUntil: this.now + DOWN_SECONDS, knockedBy: by, crashed: false,
      hopPressed: -Infinity, smashPressed: -Infinity,
    });
    rival.knocks++;
  }

  // --- The town ---

  private change(b: Target, how: () => void): void {
    how();
    b.rev = ++this.rev;
  }

  /**
   * `hits` smashes' worth of damage to one floor (`level`, or the top one if it isn't that tall). Once a floor's had enough it pops apart,
   * and what's above drops down. If it `carries`, what's left goes on to the next floor.
   */
  hurt(b: Target, hits: number, by: string | null, yaw: number, level = 0, carries = false): void {
    if (b.floors.length === 0) return;
    const strength = strengthOf(b.lot.kind, this.tough);
    this.change(b, () => {
      for (let left = hits; left > 0 && b.floors.length > 0;) {
        const i = Math.min(level, b.floors.length - 1);
        const floor = b.floors[i]!;
        const took = Math.min(left, strength - floor.hurt);
        floor.hurt += took;
        left -= took;
        if (by !== null) b.helpers.set(by, (b.helpers.get(by) ?? 0) + took);
        if (floor.hurt >= strength) b.floors.splice(i, 1);
        if (!carries) break;
      }
      if (b.floors.length > 0) return;
      if (isTall(b.lot.kind)) {
        b.fall = { yaw, left: TOPPLE_SECONDS };
        b.by = by;
      }
      this.payFor(b, by);
    });
  }

  /** Shares out the points for a building that's just come down. Anyone who's left misses out. */
  private payFor(b: Target, by: string | null): void {
    const helpers = new Map([...b.helpers].filter(([id]) => this.find(id)));
    for (const [id, points] of sharePoints(BUILDINGS[b.lot.kind].points, by ?? '', helpers)) {
      const p = this.find(id);
      if (!p) continue;
      p.score += points;
      p.gained += points;
    }
  }

  /** Tall buildings on their way down. Whatever they land on is hurt, and whoever's there is knocked over, all to the credit of whoever felled them. */
  private topple(): void {
    for (const b of this.town) {
      if (!b.fall) continue;
      b.fall.left -= DT;
      if (b.fall.left > TINY) continue;
      const { yaw } = b.fall;
      const { by } = b;
      this.change(b, () => { b.fall = null; });
      for (const i of underFall(this.town, b, yaw)) this.hurt(this.town[i]!, TOPPLE_HITS * this.tough, by, yaw, 0, true);
      if (this.dad()?.stage === 'look') continue;
      for (const p of this.onTop()) {
        const { along, side } = alongFall(b.lot, yaw, p);
        if (along < 0 || along > TALL[b.lot.kind as keyof typeof TALL] + RADIUS || Math.abs(side) > TOPPLE_WIDTH + RADIUS || p.y > HEIGHT) continue;
        // Out to the side they were on, and a bit the way it fell.
        const out = yaw - (side >= 0 ? 1 : -1) * 1.1;
        this.knock(p, by, Math.sin(out), Math.cos(out));
      }
    }
  }

  // --- What everyone's told ---

  /** Everyone sees the same thing, except for which town changes they still need. When Dad's coming next stays secret. */
  view(id?: string): State {
    const from = this.find(id ?? null)?.have ?? 0;
    const dad = this.dad();
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      round: this.round,
      rounds: ROUNDS,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      tough: this.tough,
      town: { from, rev: this.rev, changed: this.town.flatMap((b, i) => (b.rev > from ? [changeFor(b, i)] : [])) },
      flat: this.flat,
      dad: dad && { n: dad.n, stage: dad.stage, left: round(dad.left) },
      players: this.players.map((p) => ({
        id: p.id,
        kind: p.kind,
        status: p.status,
        back: p.status === 'in' ? 0 : round(Math.max(0, p.backAt - this.now)),
        ...(Object.fromEntries(BODY_KEYS.map((key) => [key, round(key === 'yaw' ? angleTo(0, p.yaw) : p[key], 1000)])) as unknown as Body),
        down: this.isDown(p),
        safe: this.isSafe(p),
        wait: round(Math.max(0, p.readyAt - this.now)),
        smashes: p.smashes,
        hops: p.hops,
        knocks: p.knocks,
        caught: p.caught,
        falls: p.falls,
        score: p.score,
        gained: p.gained,
        seen: p.seen,
      })),
      winners: this.winners,
    };
  }
}
