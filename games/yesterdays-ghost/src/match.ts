import { ghostsFor, DASHING, DOWN, isMoving, momentAt, newRun, record, UP } from './ghosts.ts';
import type { Run } from './ghosts.ts';
import { angleTo, doors, doorsFor, isHome, slide } from './house.ts';
import type { Door, Spot } from './house.ts';
import { closest, speedWith, step } from './physics.ts';
import { DT, TICK_MS } from './shared.ts';
import type { Phase, State } from './shared.ts';
import { placeTreasure } from './treasure.ts';
import type { Placed } from './treasure.ts';
import {
  CARRY_MOST, CROWD, DASH_REACH, DASH_SECONDS, DASH_SPEED, DASH_WAIT, DOWN_SECONDS, DROP_WAIT, EARLY_PRESS, FIRST_READY_SECONDS, GHOST_REACH,
  HARMLESS_SECONDS, INPUT_LASTS, LAST_ROUND_WORTH, LOOSE_FLIES, MAX_REWIND, OVER_SECONDS, PICK_REACH, READY_SECONDS,
  REWIND_SECONDS, ROUND_SECONDS, SAFE_SECONDS, SCATTER, SCORES_SECONDS,
} from './tuning.ts';

/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** How many ticks back a dash can look. */
const REWIND_TICKS = Math.round(MAX_REWIND / DT);

export interface Treasure extends Placed {
  id: number;
  /** When it can be picked up, for a piece that's just been dropped. */
  freeAt: number;
}

export interface Person {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Their front door, by number in `doors`: the same one all game. */
  door: number;
  move: [number, number];
  moveUntil: number;
  /** A dash they've asked for that hasn't started yet, and how many ticks behind the server their screen was. */
  asked: { at: number; x: number; z: number; behind: number } | null;
  /** The dash they're in the middle of, and who it's already hit. */
  dash: { x: number; z: number; until: number; behind: number; hit: Set<string> } | null;
  /** When they can dash again. */
  readyAt: number;
  downUntil: number;
  safeUntil: number;
  carrying: Treasure[];
  /** Where they were at the last few ticks, newest first, for judging a dash by what the dasher saw. */
  past: Spot[];
  /** This round's run so far. */
  run: Run | null;
  picked: number;
  scored: number;
  dashes: number;
  downs: number;
  bumps: number;
  score: number;
  gained: number;
  seen: number;
}

export interface MatchOptions {
  rounds?: number;
  random?: () => number;
}

const round = (n: number) => Math.round(n * 100) / 100;

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  round = 0;
  readonly rounds: number;
  winners: string[] = [];
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;
  /** How many ticks of this round have been played. */
  played = 0;
  treasure: Treasure[] = [];
  /** Every run so far, including the ones being made now. */
  runs: Run[] = [];
  /** The ones replaying this round. */
  ghosts: Run[] = [];

  /** More players than CROWD, so only their last few ghosts stay. It goes by how many started the game. */
  private readonly crowded: boolean;
  /** How many started, for the doors and how much treasure there is. */
  private readonly started: number;
  private readonly random: () => number;
  private lastTreasure = 0;

  constructor(ids: string[], { rounds = 5, random = Math.random }: MatchOptions = {}) {
    this.rounds = rounds;
    this.random = random;
    this.started = ids.length;
    this.crowded = ids.length > CROWD;
    const seats = doorsFor(ids.length);
    this.players = ids.map((id, i): Person => ({
      id, x: 0, z: 0, yaw: 0, door: seats[i % seats.length]!, move: [0, 0], moveUntil: 0, asked: null, dash: null, readyAt: 0,
      downUntil: 0, safeUntil: 0, carrying: [], past: [], run: null, picked: 0, scored: 0, dashes: 0, downs: 0, bumps: 0,
      score: 0, gained: 0, seen: 0,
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

  /** Asks for a dash, which starts on the next tick. `shownAt` is the moment (as `at`) their screen was showing. */
  dash(id: string, x: number, z: number, shownAt = this.madeAt): void {
    const p = this.find(id);
    if (!p || this.phase !== 'play') return;
    const long = Math.hypot(x, z);
    const [dx, dz] = long > 0.01 ? [x / long, z / long] : [Math.sin(p.yaw), Math.cos(p.yaw)];
    const behind = Math.min(REWIND_TICKS, Math.max(0, Math.round((this.madeAt - shownAt) / TICK_MS)));
    p.asked = { at: this.now, x: dx, z: dz, behind };
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    // Their ghosts stay, and so does the run they were in the middle of.
    if (this.phase === 'play') this.drop(p, p.carrying.length, SCATTER);
    this.players = this.players.filter((other) => other !== p);
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  doorOf(p: Person): Door {
    return doors[p.door]!;
  }

  isDown(p: Person): boolean {
    return p.downUntil > this.now + TINY;
  }

  /** Lying down, or just got up: ghosts and dashes can't touch them. */
  isSafe(p: Person): boolean {
    return p.safeUntil > this.now + TINY;
  }

  /** What a point is multiplied by this round. */
  get worth(): number {
    return this.round === this.rounds ? LAST_ROUND_WORTH : 1;
  }

  // --- Rounds ---

  private startRound(): void {
    this.round++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.played = 0;
    this.treasure = placeTreasure(this.started, this.round, this.rounds, this.random)
      .map((piece) => ({ ...piece, id: ++this.lastTreasure, freeAt: 0 }));
    this.ghosts = ghostsFor(this.runs, this.round, this.crowded);
    for (const p of this.players) p.gained = 0;
    this.sendHome();
  }

  /** Everyone back at their own door, with nothing in their hands. */
  private sendHome(): void {
    for (const p of this.players) {
      const { x, z, yaw } = this.doorOf(p);
      Object.assign(p, {
        x, z, yaw, move: [0, 0], moveUntil: 0, asked: null, dash: null, readyAt: 0, downUntil: 0, safeUntil: 0,
        carrying: [], past: [{ x, z }], run: null,
      });
    }
  }

  private startPlay(): void {
    this.phase = 'play';
    this.phaseEnds = this.now + ROUND_SECONDS;
    for (const p of this.players) {
      p.run = newRun(this.runs.length + 1, p.id, this.round);
      record(p.run, p, UP);
      this.runs.push(p.run);
    }
  }

  /** The clock strikes: anything still being carried is lost. */
  private endRound(): void {
    if (this.round >= this.rounds) {
      this.endGame();
      return;
    }
    this.phase = 'rewind';
    this.phaseEnds = this.now + REWIND_SECONDS;
    this.treasure = [];
    this.sendHome();
  }

  private endGame(): void {
    this.phase = 'over';
    this.phaseEnds = this.now + OVER_SECONDS;
    this.treasure = [];
    this.sendHome();
    const best = Math.max(...this.players.map((p) => p.score));
    this.winners = this.players.filter((p) => p.score === best).map((p) => p.id);
  }

  /** The runs browsers need: the finished ones. The last round's never replay, so they're left out. */
  get finishedRuns(): Run[] {
    return this.phase === 'play' || this.phase === 'over' ? this.runs.filter((r) => r.round < this.round) : this.runs;
  }

  /** Between rounds, the ghosts that won't be back next round. */
  get fading(): Run[] {
    if (this.phase !== 'rewind' && this.phase !== 'scores') return [];
    const next = ghostsFor(this.runs, this.round + 1, this.crowded);
    return this.ghosts.filter((g) => !next.includes(g));
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') this.play();
    if (this.now < this.phaseEnds - TINY) return;
    if (this.phase === 'ready') {
      this.startPlay();
    } else if (this.phase === 'play') {
      this.endRound();
    } else if (this.phase === 'rewind') {
      this.phase = 'scores';
      this.phaseEnds = this.now + SCORES_SECONDS;
    } else if (this.phase === 'scores') {
      this.startRound();
    } else {
      this.finished = true;
    }
  }

  private play(): void {
    this.played++;
    for (const p of this.players) this.walk(p);
    this.pickUp();
    // Home first: treasure that reaches the door on the same tick as a ghost is safe.
    for (const p of this.players) this.deliver(p);
    this.dashInto();
    this.meetGhosts();
    for (const p of this.players) {
      if (p.run) record(p.run, p, this.isDown(p) ? DOWN : p.dash ? DASHING : UP);
    }
  }

  private walk(p: Person): void {
    if (p.dash && p.dash.until <= this.now - DT + TINY) p.dash = null;
    if (this.isDown(p)) {
      this.remember(p);
      return;
    }
    const start = Math.max(p.readyAt, p.downUntil);
    if (p.asked && !p.dash && start <= this.now + TINY && this.now - p.asked.at <= EARLY_PRESS + DT + TINY) {
      const { x, z, behind } = p.asked;
      p.asked = null;
      p.dash = { x, z, behind, until: this.now - DT + DASH_SECONDS, hit: new Set() };
      p.readyAt = this.now - DT + DASH_WAIT;
      p.yaw = Math.atan2(x, z);
      p.dashes++;
    }
    if (p.dash) {
      step(p, p.dash.x, p.dash.z, DT, DASH_SPEED);
    } else {
      const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
      step(p, dx, dz, DT, speedWith(p.carrying.length));
    }
    this.remember(p);
  }

  private remember(p: Person): void {
    p.past.unshift({ x: p.x, z: p.z });
    p.past.length = Math.min(p.past.length, REWIND_TICKS + 2);
  }

  /** Each free piece goes to the nearest person who's touching it and has room. */
  private pickUp(): void {
    this.treasure = this.treasure.filter((piece) => {
      if (piece.freeAt > this.now + TINY) return true;
      let taker: Person | null = null;
      let nearest = PICK_REACH;
      for (const p of this.players) {
        const far = Math.hypot(p.x - piece.x, p.z - piece.z);
        if (far > nearest || p.carrying.length >= CARRY_MOST || this.isDown(p)) continue;
        taker = p;
        nearest = far;
      }
      if (!taker) return true;
      taker.carrying.push(piece);
      taker.picked++;
      return false;
    });
  }

  private deliver(p: Person): void {
    if (p.carrying.length === 0 || this.isDown(p) || !isHome(p, this.doorOf(p))) return;
    const points = p.carrying.reduce((sum, piece) => sum + piece.worth, 0) * this.worth;
    p.carrying = [];
    p.score += points;
    p.gained += points;
    p.scored++;
  }

  /** Puts the last `count` pieces someone picked up on the floor round them. */
  private drop(p: Person, count: number, far: number): void {
    const pieces = p.carrying.splice(p.carrying.length - count, count);
    const turn = this.random() * Math.PI * 2;
    pieces.forEach((piece, i) => {
      const angle = turn + (i * Math.PI * 2) / pieces.length;
      const at = { x: p.x, z: p.z };
      slide(at, Math.sin(angle) * far, Math.cos(angle) * far);
      this.treasure.push({ ...piece, x: at.x, z: at.z, freeAt: this.now + DROP_WAIT });
    });
  }

  /** Each dash knocks one piece loose from each rival it goes through, once. */
  private dashInto(): void {
    for (const p of this.players) {
      const { dash } = p;
      if (!dash) continue;
      const [to, from] = [p.past[0]!, p.past[1] ?? p.past[0]!];
      for (const rival of this.players) {
        if (rival === p || dash.hit.has(rival.id) || rival.carrying.length === 0 || this.isDown(rival) || this.isSafe(rival)) continue;
        const sawTo = rival.past[Math.min(dash.behind, rival.past.length - 1)]!;
        const sawFrom = rival.past[Math.min(dash.behind + 1, rival.past.length - 1)]!;
        if (closest(from, to, sawFrom, sawTo) > DASH_REACH) continue;
        dash.hit.add(rival.id);
        rival.bumps++;
        this.drop(rival, 1, LOOSE_FLIES);
      }
    }
  }

  /** Rivals' ghosts knock people down, unless the ghost is still or down itself. */
  private meetGhosts(): void {
    if (this.played * DT < HARMLESS_SECONDS - TINY) return;
    for (const ghost of this.ghosts) {
      if (!isMoving(ghost, this.played)) continue;
      const from = momentAt(ghost, this.played - 1)!;
      const to = momentAt(ghost, this.played)!;
      for (const p of this.players) {
        if (ghost.owner === p.id || this.isDown(p) || this.isSafe(p)) continue;
        if (closest(p.past[1] ?? p.past[0]!, p.past[0]!, from, to) <= GHOST_REACH) this.knockDown(p);
      }
    }
  }

  private knockDown(p: Person): void {
    p.downs++;
    p.dash = null;
    p.asked = null;
    p.downUntil = this.now + DOWN_SECONDS;
    p.safeUntil = p.downUntil + SAFE_SECONDS;
    this.drop(p, p.carrying.length, SCATTER);
  }

  /** Everyone sees the same thing. The server adds the runs each browser needs. */
  view(): State {
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      round: this.round,
      rounds: this.rounds,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      tick: this.played,
      players: this.players.map((p) => ({
        id: p.id,
        x: round(p.x),
        z: round(p.z),
        yaw: round(angleTo(0, p.yaw)),
        door: p.door,
        dashing: p.dash !== null,
        wait: round(Math.max(0, p.readyAt - this.now)),
        down: round(Math.max(0, p.downUntil - this.now)),
        safe: round(Math.max(0, p.safeUntil - Math.max(this.now, p.downUntil))),
        carrying: p.carrying.map((piece) => piece.worth),
        picked: p.picked,
        scored: p.scored,
        dashes: p.dashes,
        downs: p.downs,
        bumps: p.bumps,
        score: p.score,
        gained: p.gained,
        seen: p.seen,
      })),
      treasure: this.treasure.map((t) => [t.id, round(t.x), round(t.z), t.worth]),
      ghosts: this.ghosts.map((g) => g.id),
      fading: this.fading.map((g) => g.id),
      runs: this.finishedRuns.at(-1)?.id ?? 0,
      winners: this.winners,
    };
  }
}
