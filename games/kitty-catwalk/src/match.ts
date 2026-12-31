import { assignParts, dealRound, pointsFor, themeOrder } from './deal.ts';
import type { Assignment, Dealt } from './deal.ts';
import type { ThemeId } from './items.ts';
import { PARTS, perPart } from './parts.ts';
import type { PartId, PerPart } from './parts.ts';
import { pickOne } from './random.ts';
import type { Random } from './random.ts';
import { starsFor } from './shared.ts';
import type { MysteryState, Phase, Worn } from './shared.ts';
import { newRecord, recordPick, teamTitles } from './titles.ts';
import type { PickRecord } from './titles.ts';
import {
  DRESS_EXTRA_MS, DRESS_GRACE_MS, DRESS_MS, EXACT_POINTS, FIRST_THEME_MS, FIT_POINTS, OVER_MS, REVEAL_MS, ROUNDS, THEME_MS, WALK_MS,
} from './tuning.ts';

/**
 * A game of Mystery Makeover. Times are milliseconds on any clock that only goes forward. Nothing
 * here waits by itself: call `advance` at `dueAt`.
 */
export class Match {
  phase: Phase = 'theme';
  round = 0;
  finished = false;
  /** When the next thing happens by itself. */
  dueAt: number;
  readonly themes: ThemeId[];

  private players: string[];
  private readonly past: Assignment[] = [];
  private parts!: Assignment;
  private dealt!: Dealt;
  /** What's been tried on so far. Secret from the rest of the team. */
  private picks = new Map<PartId, string>();
  private done = new Set<string>();
  private dressedFrom = 0;
  /** When each player said they were done, if they did. */
  private doneAt = new Map<string, number>();
  /** How everyone's picks have gone, for the titles. */
  private readonly records = new Map<string, PickRecord>();
  /** When each player's own time is up. */
  private deadlines = new Map<string, number>();
  private outfit: PerPart<Worn> | null = null;
  private points: PerPart<number> | null = null;
  private readonly scores: number[] = [];
  private readonly random: Random;

  constructor(ids: readonly string[], now: number, random: Random = Math.random) {
    this.players = [...ids];
    this.random = random;
    this.themes = themeOrder(ROUNDS, random);
    this.dueAt = now + FIRST_THEME_MS;
    this.deal();
  }

  get theme(): ThemeId { return this.themes[this.round]!; }
  /** The answer. For scoring and tests: players only get it through `view`, at the reveal. */
  get secret(): PerPart<string> { return this.dealt.secret; }
  get total(): number { return this.scores.reduce((a, b) => a + b, 0); }
  get stars(): number { return starsFor(this.total); }

  private deal() {
    this.parts = assignParts(this.players, this.past, this.random);
    this.past.push(this.parts);
    this.dealt = dealRound(this.theme, this.random);
    this.picks = new Map();
    this.done = new Set();
    this.doneAt = new Map();
    this.deadlines = new Map();
    this.outfit = this.points = null;
  }

  /** Moves on if it's time. Returns whether anything changed. */
  advance(now: number): boolean {
    if (this.finished || now < this.dueAt) return false;
    if (this.phase === 'theme') {
      this.phase = 'dress';
      this.dressedFrom = now;
      for (const id of this.players) {
        this.deadlines.set(id, now + DRESS_MS + DRESS_EXTRA_MS * (this.parts.get(id)!.length - 1));
      }
      this.nextDeadline();
    } else if (this.phase === 'dress') {
      for (const id of this.players) if (now >= this.deadlines.get(id)! + DRESS_GRACE_MS) this.done.add(id);
      if (!this.walkIfReady(now)) this.nextDeadline();
    } else if (this.phase === 'walk') {
      this.phase = 'reveal';
      this.dueAt = now + REVEAL_MS;
      this.scores.push(PARTS.reduce((sum, part) => sum + this.points![part], 0));
    } else if (this.phase === 'reveal') {
      if (this.round + 1 < ROUNDS) {
        this.round++;
        this.phase = 'theme';
        this.dueAt = now + THEME_MS;
        this.deal();
      } else {
        this.phase = 'over';
        this.dueAt = now + OVER_MS;
      }
    } else {
      this.finished = true;
    }
    return true;
  }

  /** Waits for whoever's time is up next. */
  private nextDeadline() {
    const waiting = this.players.filter((id) => !this.done.has(id)).map((id) => this.deadlines.get(id)!);
    this.dueAt = Math.min(...waiting) + DRESS_GRACE_MS;
  }

  /** Once everyone's done, dresses the cat and sends it out. */
  private walkIfReady(now: number): boolean {
    if (this.players.some((id) => !this.done.has(id))) return false;
    const byPart = new Map([...this.parts].flatMap(([id, parts]) => parts.map((part) => [part, id] as const)));
    this.outfit = perPart((part) => {
      const picked = this.picks.get(part);
      return { item: picked ?? pickOne(this.dealt.choices[part], this.random), by: byPart.get(part)!, random: picked === undefined };
    });
    this.points = perPart((part) => pointsFor(this.outfit![part].item, this.dealt.secret[part], this.theme, EXACT_POINTS, FIT_POINTS));
    this.keepRecords();
    this.phase = 'walk';
    this.dueAt = now + WALK_MS;
    return true;
  }

  private keepRecords() {
    for (const id of this.players) {
      const record = this.records.get(id) ?? newRecord();
      this.records.set(id, record);
      for (const part of this.parts.get(id)!) recordPick(record, part, this.picks.get(part), this.dealt.secret[part], this.theme);
      // Someone who never said they were done took all the time they had.
      record.ms += (this.doneAt.get(id) ?? this.deadlines.get(id)!) - this.dressedFrom;
    }
  }

  private canPick(id: string, round: number): boolean {
    return this.phase === 'dress' && round === this.round && this.players.includes(id) && !this.done.has(id);
  }

  /** Tries an item on. Returns whether anything changed. */
  pick(id: string, round: number, part: PartId, item: string): boolean {
    if (!this.canPick(id, round) || !this.parts.get(id)!.includes(part) || !this.dealt.choices[part].includes(item)) return false;
    if (this.picks.get(part) === item) return false;
    this.picks.set(part, item);
    return true;
  }

  /** They're happy with their picks. Only counts once all their parts have something on. */
  finishPicking(id: string, round: number, now: number): boolean {
    if (!this.canPick(id, round) || !this.parts.get(id)!.every((part) => this.picks.has(part))) return false;
    this.done.add(id);
    this.doneAt.set(id, now);
    if (!this.walkIfReady(now)) this.nextDeadline();
    return true;
  }

  /** What they'd tried on stays on. The game picks anything they hadn't got to. */
  leave(id: string, now: number) {
    if (!this.players.includes(id)) return;
    this.players = this.players.filter((p) => p !== id);
    if (this.players.length === 0) {
      this.finished = true;
      return;
    }
    if (this.phase === 'dress' && !this.walkIfReady(now)) this.nextDeadline();
    // Nobody could dress their parts, so share them out again.
    if (this.phase === 'theme') {
      this.past.pop();
      this.parts = assignParts(this.players, this.past, this.random);
      this.past.push(this.parts);
    }
  }

  /** What one player may see. Teammates' picks and the secret outfit stay out of it until the reveal. */
  view(id: string, now: number): MysteryState {
    const { phase } = this;
    const dressing = phase === 'dress';
    const shown = phase === 'reveal' || phase === 'over';
    const ends = !dressing ? this.dueAt : this.done.has(id) ? now : this.deadlines.get(id) ?? now;
    return {
      mode: 'mystery',
      phase,
      round: this.round,
      theme: this.theme,
      clue: this.dealt.clue,
      left: Math.max(0, Math.round(ends - now)),
      team: this.players.map((p) => ({ id: p, parts: this.parts.get(p)!, done: this.done.has(p) })),
      mine: dressing && this.players.includes(id)
        ? this.parts.get(id)!.map((part) => ({ part, choices: this.dealt.choices[part], pick: this.picks.get(part) ?? null }))
        : null,
      outfit: phase === 'walk' || shown ? this.outfit : null,
      secret: shown ? this.dealt.secret : null,
      points: shown ? this.points : null,
      scores: [...this.scores],
      stars: phase === 'over' ? this.stars : null,
      titles: phase === 'over' ? teamTitles(this.players, this.records) : null,
    };
  }
}
