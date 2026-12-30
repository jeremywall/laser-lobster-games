import { randomCoat } from './coats.ts';
import type { Coat } from './coats.ts';
import { themeOrder } from './deal.ts';
import { closet } from './items.ts';
import type { ThemeId } from './items.ts';
import { kindOf, PARTS, perPart } from './parts.ts';
import type { PartId, PerPart } from './parts.ts';
import { pickOne, shuffled } from './random.ts';
import type { Random } from './random.ts';
import type { ContestPhase, ContestState, Entry } from './shared.ts';
import { newStyle, recordStyle, starTitles } from './titles.ts';
import type { StarTitle, StyleRecord } from './titles.ts';
import {
  CAT_WALK_MS, CONTEST_DRESS_MS, DRESS_GRACE_MS, FIRST_THEME_MS, OVER_MS, RESULTS_MS, ROUNDS, THEME_MS, VOTE_MS, VOTES_IN_MS,
} from './tuning.ts';

/**
 * A Style Contest: everyone dresses their own cat, then votes. Like `Match`, times are milliseconds
 * on any clock that only goes forward, and nothing here waits by itself: call `advance` at `dueAt`.
 */
export class Contest {
  phase: ContestPhase = 'theme';
  round = 0;
  finished = false;
  /** When the next thing happens by itself. */
  dueAt: number;
  readonly themes: ThemeId[];

  private players: string[];
  /** What each player has tried on so far, and their cat's fur. */
  private wardrobes = new Map<string, { items: Partial<PerPart<string>>; coat: Coat }>();
  private done = new Set<string>();
  /** The cats in the show, in the order they walk. Whose they are is secret until the votes are in. */
  private show: { by: string; entry: Entry }[] = [];
  /** Who voted for which cat, by its place in the show. */
  private votes = new Map<string, number>();
  private readonly points = new Map<string, number>();
  private champions: string[] = [];
  private dressedFrom = 0;
  /** When each player said they were done, if they did. */
  private doneAt = new Map<string, number>();
  /** What everyone has worn and done, for the titles. */
  private readonly records = new Map<string, StyleRecord>();
  private titles: StarTitle[] = [];
  private readonly random: Random;

  constructor(ids: readonly string[], now: number, random: Random = Math.random) {
    this.players = [...ids];
    this.random = random;
    this.themes = themeOrder(ROUNDS, random);
    this.dueAt = now + FIRST_THEME_MS;
    for (const id of ids) {
      this.points.set(id, 0);
      this.records.set(id, newStyle());
    }
    this.unpack();
  }

  get theme(): ThemeId { return this.themes[this.round]!; }
  /** The most points among those still here. Ties share the win. */
  get winners(): readonly string[] { return this.champions; }
  /** Whose cat is whose, for tests: players only get it through `view`, once the votes are in. */
  get owners(): string[] { return this.show.map(({ by }) => by); }

  /** A bare cat for everyone, in random fur, so a coat kept from last round can't give anyone away. */
  private unpack() {
    this.wardrobes = new Map(this.players.map((id) => [id, { items: {}, coat: randomCoat(this.random) }]));
    this.done = new Set();
    this.doneAt = new Map();
    this.show = [];
    this.votes = new Map();
  }

  /** Moves on if it's time. Returns whether anything changed. */
  advance(now: number): boolean {
    if (this.finished || now < this.dueAt) return false;
    if (this.phase === 'theme') {
      this.phase = 'dress';
      this.dressedFrom = now;
      this.dueAt = now + CONTEST_DRESS_MS + DRESS_GRACE_MS;
    } else if (this.phase === 'dress') {
      this.startShow(now);
    } else if (this.phase === 'runway') {
      this.phase = 'vote';
      this.dueAt = now + VOTE_MS + DRESS_GRACE_MS;
    } else if (this.phase === 'vote') {
      this.phase = 'results';
      this.dueAt = now + RESULTS_MS;
      this.show.forEach(({ by }, cat) => {
        const votes = this.votesFor(cat);
        this.points.set(by, this.points.get(by)! + votes);
        const record = this.records.get(by)!;
        record.showstopper = Math.max(record.showstopper, votes);
      });
    } else if (this.phase === 'results') {
      if (this.round + 1 < ROUNDS) {
        this.round++;
        this.phase = 'theme';
        this.dueAt = now + THEME_MS;
        this.unpack();
      } else {
        this.end(now);
      }
    } else {
      this.finished = true;
    }
    return true;
  }

  private votesFor(cat: number): number {
    return [...this.votes.values()].filter((v) => v === cat).length;
  }

  /** Fills any empty parts from the whole closet, and sends the cats out in a random order. */
  private startShow(now: number) {
    const entries = this.players.map((by) => {
      const { items, coat } = this.wardrobes.get(by)!;
      const doneAt = this.doneAt.get(by);
      recordStyle(this.records.get(by)!, items, this.theme, (doneAt ?? now) - this.dressedFrom, doneAt !== undefined);
      return { by, entry: { items: perPart((part) => items[part] ?? pickOne(closet(kindOf(part)), this.random).id), coat } };
    });
    this.show = shuffled(entries, this.random);
    this.phase = 'runway';
    this.dueAt = now + CAT_WALK_MS * this.show.length;
  }

  private end(now: number) {
    const most = Math.max(...this.players.map((id) => this.points.get(id)!));
    this.champions = this.players.filter((id) => this.points.get(id) === most);
    this.titles = starTitles(this.players, this.records, this.random);
    this.phase = 'over';
    this.dueAt = now + OVER_MS;
  }

  private canDress(id: string, round: number): boolean {
    return this.phase === 'dress' && round === this.round && this.players.includes(id) && !this.done.has(id);
  }

  /** Tries an item on, from the whole closet. Returns whether anything changed. */
  pick(id: string, round: number, part: PartId, item: string): boolean {
    if (!this.canDress(id, round) || !closet(kindOf(part)).some((i) => i.id === item)) return false;
    const { items } = this.wardrobes.get(id)!;
    if (items[part] === item) return false;
    // Changing your mind, not filling an empty part.
    if (items[part]) this.records.get(id)!.tried++;
    items[part] = item;
    return true;
  }

  /** Changes their cat's fur. */
  dye(id: string, round: number, { color, pattern }: Coat): boolean {
    if (!this.canDress(id, round)) return false;
    const wardrobe = this.wardrobes.get(id)!;
    if (wardrobe.coat.color === color && wardrobe.coat.pattern === pattern) return false;
    wardrobe.coat = { color, pattern };
    this.records.get(id)!.stylist++;
    return true;
  }

  /** They're happy with their cat. Only counts once all eight parts have something on. */
  finishPicking(id: string, round: number, now: number): boolean {
    if (!this.canDress(id, round) || !PARTS.every((part) => this.wardrobes.get(id)!.items[part])) return false;
    this.done.add(id);
    this.doneAt.set(id, now);
    this.hurry(now);
    return true;
  }

  /** Votes for a cat by its place in the show, but not your own. It can change until the votes are in. */
  vote(id: string, round: number, cat: number, now: number): boolean {
    if (this.phase !== 'vote' || round !== this.round || !this.players.includes(id)) return false;
    const entry = this.show[cat];
    if (!entry || entry.by === id || this.votes.get(id) === cat) return false;
    this.votes.set(id, cat);
    this.hurry(now);
    return true;
  }

  /** Doesn't wait out the clock once nobody's left to wait for. */
  private hurry(now: number) {
    if (this.phase === 'dress' && this.players.every((id) => this.done.has(id))) this.startShow(now);
    // A moment to see your last vote land, or to fix a slip.
    if (this.phase === 'vote' && this.players.every((id) => this.votes.has(id))) this.dueAt = Math.min(this.dueAt, now + VOTES_IN_MS);
  }

  /**
   * Before the show their cat goes with them. Once it has started, it stays in until the end of the
   * round, or its going would say whose it was. A vote they've cast still counts.
   */
  leave(id: string, now: number) {
    if (!this.players.includes(id)) return;
    this.players = this.players.filter((p) => p !== id);
    if (this.players.length === 0) this.finished = true;
    else if (this.phase === 'over') return;
    // One player has nobody to vote for them, so the game ends there.
    else if (this.players.length === 1) this.end(now);
    else this.hurry(now);
  }

  /** What one player may see. Other cats stay out of it until the show, and whose they are until the votes are in. */
  view(id: string, now: number): ContestState {
    const { phase } = this;
    const here = this.players.includes(id);
    const known = phase === 'results' || phase === 'over';
    const wardrobe = here && (phase === 'theme' || phase === 'dress') ? this.wardrobes.get(id)! : null;
    const grace = phase === 'dress' || phase === 'vote' ? DRESS_GRACE_MS : 0;
    const yours = this.show.findIndex(({ by }) => by === id);
    const ready = phase === 'dress' ? this.done : this.votes;
    return {
      mode: 'style',
      phase,
      round: this.round,
      theme: this.theme,
      left: Math.max(0, Math.round(this.dueAt - grace - now)),
      players: this.players.map((p) => ({ id: p, points: this.points.get(p)!, done: (phase === 'dress' || phase === 'vote') && ready.has(p) })),
      mine: wardrobe && { items: { ...wardrobe.items }, coat: wardrobe.coat },
      cats: this.show.length ? this.show.map(({ entry }) => entry) : null,
      yours: yours < 0 ? null : yours,
      vote: this.votes.get(id) ?? null,
      results: known && this.show.length
        ? this.show.map(({ by }, cat) => ({ by, votes: this.votesFor(cat) }))
        : null,
      winners: phase === 'over' ? this.champions : null,
      titles: phase === 'over' ? this.titles : null,
    };
  }
}
