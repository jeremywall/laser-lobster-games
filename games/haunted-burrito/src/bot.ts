import { downIn, endOf, isWet, squeezeWidth, squirts, tumblesOut, turnOf } from './burrito.ts';
import type { Match } from './match.ts';
import { canHopIn, onGround } from './physics.ts';
import type { PlayerView, Side, State, Trick } from './shared.ts';
import { clamp, FOODS } from './shared.ts';
import { ARM_LENGTH, BURN_REACH, FLIP_GRIP, JUICE_REACH, MIN_GRIP, NUDGE_REACH, RADIUS, SLIME_SIZE } from './tuning.ts';

/**
 * A bot for one player. It runs from tooth marks, saves its grip for when the burrito tips, and
 * keeps clear of the mouth in between. Spilled on the floor, it runs back and hops in. As a ghost it gets behind someone and nudges them toward the
 * mouth. It only knows what a player sees (`Match.view()`), so it can't tell a decoy from the real
 * thing or what a raisin's trick is. It's meant to be beaten: it takes a moment to notice things,
 * misses some of them for a while, and stops short of safety now and then.
 */

/** Seconds between a bot's decisions. */
const THINK_EVERY = 0.15;
/** How long it takes to notice a warning, at the least and most. Now and then it's looking the other way, and takes this much longer. */
const NOTICES = [0.25, 0.8] as const;
const DOZES = 0.2;
const DOZE_SECONDS = 0.9;
/** How long it takes to press a button, and to climb when it's fallen out. */
const PRESSES = [0.05, 0.25] as const;
const CLIMBS = [0.6, 1.9] as const;
/** How fast it goes, as a share of full speed. Each bot has its own. */
const PACE = [0.82, 1] as const;
/** How far past the tooth marks it stops, and how often it gets that wrong, by how much. */
const MARGIN = [1, 4] as const;
const MISJUDGES = 0.12;
const SHORT = -0.8;
/** How often it lets go as soon as the teeth have closed, before the burrito's level again. */
const HASTY = 0.2;
/** How often it thinks to hold on when the gloves fumble, or it's about to be turned over with an open end some way off. */
const BRACES = 0.55;
/** Where it waits between bites, as a share of the way from the mouth: somewhere in here, or here once the other end's open too. */
const WAITS = [0.15, 0.85] as const;
const WAITS_OPEN = [0.2, 0.65] as const;
/** How often it takes a good chance to use its trick, each time it thinks, and to use it for no reason. */
const TRICKS = 0.3;
const FOR_FUN = 0.006;
/** The same for a ghost's nudge and chill. */
const HAUNTS = 0.35;
/** How long it heads for one place, or haunts one person. */
const WANDERS = [1, 2.6] as const;
const HAUNTS_FOR = [1.5, 4] as const;

type Me = PlayerView;
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export class Bot {
  readonly id: string;
  private readonly random: () => number;
  private readonly pace: number;
  private thinkAt = 0;
  private round = 0;
  private readyAt = Infinity;
  /** The warning it last saw begin, and when it takes it in. */
  private warning = '';
  private noticesAt = 0;
  private margin = 2;
  private hasty = false;
  private braces = false;
  /** How far along the burrito it's heading, from the mouth's end (0) to the other (1), and until when. */
  private spot = 0.6;
  private spotUntil = 0;
  private prey = '';
  private preyUntil = 0;
  private hopAt = Infinity;
  private trickAt = Infinity;
  private nudgeAt = Infinity;
  private climbing = false;
  /** The way it's turning to do its trick. */
  private aim = 0;
  /** Which way it last turned, to wriggle free. */
  private wriggle: Side = 1;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.pace = this.between(PACE);
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  think(match: Match): void {
    const { now } = match;
    this.press(match);
    if (now < this.thinkAt) return;
    this.thinkAt = now + THINK_EVERY * (0.7 + this.random() * 0.6);
    const state = match.view();
    const me = state.players.find((p) => p.id === this.id);
    if (!me) return;
    if (state.phase === 'pick') this.pick(match, state);
    else if (state.phase !== 'play') match.steer(this.id, 0, 0, false, 0);
    else if (me.mode === 'ghost') this.haunt(match, state, me);
    else if (me.mode === 'hang') this.hang(match);
    else if (me.mode === 'floor') this.runBack(match, state, me);
    else this.survive(match, state, me);
  }

  private press(match: Match): void {
    const { now } = match;
    if (now >= this.hopAt) {
      this.hopAt = Infinity;
      match.hop(this.id);
    }
    if (now >= this.trickAt) {
      this.trickAt = Infinity;
      match.trick(this.id);
    }
    if (now >= this.nudgeAt) {
      this.nudgeAt = Infinity;
      match.nudge(this.id);
    }
  }

  /** Any ingredient will do. */
  private pick(match: Match, state: State): void {
    if (this.round !== state.round) {
      this.round = state.round;
      this.readyAt = match.now + 1 + this.random() * 2;
      this.warning = '';
      this.climbing = false;
      this.hopAt = this.trickAt = this.nudgeAt = Infinity;
      match.pick(this.id, FOODS[Math.floor(this.random() * FOODS.length)]!);
    }
    if (match.now >= this.readyAt) match.setReady(this.id);
  }

  private hang(match: Match): void {
    match.steer(this.id, 0, 0, false, 0);
    if (!this.climbing) this.hopAt = match.now + this.between(CLIMBS);
    this.climbing = true;
  }

  /** Out on the floor: back to the end, and in. */
  private runBack(match: Match, state: State, me: Me): void {
    if (!this.climbing) this.noticesAt = match.now + this.between(NOTICES) + (this.random() < DOZES ? DOZE_SECONDS : 0);
    this.climbing = true;
    const going = match.now >= this.noticesAt;
    this.steer(match, going ? -me.side * this.pace : 0, false);
    if (going && canHopIn(me, state, me.side) && this.hopAt === Infinity) this.hopAt = match.now + this.between(PRESSES);
  }

  // --- Staying in ---

  /** Whether it's taken in the warning that's showing. */
  private notices(match: Match, state: State): boolean {
    const what = state.bite ? 'bite' : state.trouble ? 'trouble' : state.drop && state.drop.stage !== 'pickup' ? 'drop' : '';
    const warning = what && `${what} ${state.round} ${state.bites}`;
    if (warning !== this.warning) {
      this.warning = warning;
      if (warning === '') return false;
      this.hasty = this.random() < HASTY;
      this.braces = this.random() < BRACES;
      this.noticesAt = match.now + this.between(NOTICES) + (this.random() < DOZES ? DOZE_SECONDS : 0);
      this.margin = this.random() < MISJUDGES ? SHORT : this.between(MARGIN);
    }
    return warning !== '' && match.now >= this.noticesAt;
  }

  private survive(match: Match, state: State, me: Me): void {
    this.climbing = false;
    const seen = this.notices(match, state);
    const bite = seen ? state.bite : null;
    const trouble = seen && !bite ? state.trouble : null;
    const falling = seen && !bite && state.drop !== null && state.drop.stage !== 'floor' && state.drop.stage !== 'pickup';
    /** Where it has to be, if it isn't there, and whether to hold on. */
    let goal: number | null = null;
    let hold = false;
    let hurry = false;
    if (bite) {
      const line = bite.side === -1 ? bite.to : bite.from;
      if (!bite.last && -bite.side * (me.x - line) < this.margin) {
        // Not so far that it runs out of the other end.
        goal = line - bite.side * Math.min(this.margin + 1, (state.right - state.left) - (bite.to - bite.from) - RADIUS);
        hurry = -bite.side * (me.x - line) < 0.5;
        if (!hurry && Math.abs(me.x - goal) < 1.2) goal = null;
      }
      hold = goal === null;
    } else if (trouble?.kind === 'sauce') {
      if (isWet(trouble, me.x)) {
        if (trouble.left > 0.25 && Math.abs(me.x - trouble.x) < 9) goal = trouble.x - trouble.side * (this.margin + 1);
        else hold = true;
      }
    } else if (trouble?.kind === 'squeeze' && squirts(state, me.x) !== 0) {
      const { flat } = squeezeWidth(state);
      if (trouble.left > 0.2 && Math.abs(me.x - trouble.x) < flat + 7) goal = trouble.x;
      else hold = true;
    } else if (trouble?.kind === 'flip' && (this.braces || tumblesOut(state, me.x) !== 0)) {
      hold = me.stuck || me.grip > FLIP_GRIP + 0.1;
    } else if (falling) {
      hold = this.braces;
    } else if (!trouble && Math.abs(state.tilt) > 0.12 && me.stuck && !this.hasty) {
      hold = true;
    } else if (!trouble) {
      goal = this.wander(match, state);
      if (Math.abs(goal - me.x) < 1.5) goal = null;
    }

    // Once it's holding on it keeps going until there's nothing left, but it won't start with next to none.
    const holding = me.stuck || me.reels !== null;
    if (hold && (holding || me.grip > MIN_GRIP * 1.5)) this.steer(match, this.trickAt < Infinity ? this.aim : 0, true);
    else if (state.players.some((p) => p.holds === me.id) && (goal !== null || hold)) {
      this.wriggle = this.wriggle === 1 ? -1 : 1;
      this.steer(match, this.wriggle, false);
    } else {
      // Without a grip, it walks away from the mouth as well as it can.
      const way = goal !== null ? Math.sign(goal - me.x) : hold ? -state.mouth : 0;
      this.steer(match, way * (goal === null ? 1 : clamp(Math.abs(goal - me.x) / 1.5, 0.45, 1)) * this.pace, false);
      if (way !== 0 && onGround(me) && this.blocked(state, me, way) && this.random() < (hurry ? 0.8 : 0.35)) this.hopAt = match.now;
    }
    if (me.trickIn === 0 && this.trickAt === Infinity) this.maybeTrick(match, state, me, goal, hurry, hold);
  }

  private steer(match: Match, x: number, grab: boolean): void {
    match.steer(this.id, x, 0, grab, 0);
  }

  /** Somewhere to be between bites: away from the mouth, but not by the other end once that's open. */
  private wander(match: Match, state: State): number {
    if (match.now >= this.spotUntil) {
      this.spotUntil = match.now + this.between(WANDERS);
      const open = state.mouth === -1 ? state.rightOpen : state.leftOpen;
      this.spot = this.between(open ? WAITS_OPEN : WAITS);
    }
    return endOf(state, state.mouth) - state.mouth * (state.right - state.left) * this.spot;
  }

  /** Someone, or a piece of filling, is in the way. */
  private blocked(state: State, me: Me, way: number): boolean {
    const inTheWay = (x: number, y: number, size: number) => (x - me.x) * way > 0 && Math.abs(x - me.x) < RADIUS + size + 0.7 && Math.abs(y - me.y) < RADIUS + size;
    return this.rivals(state).some((p) => inTheWay(p.x, p.y, RADIUS)) || state.filling.some(([, , x, y, size]) => inTheWay(x, y, size));
  }

  /** Everyone else inside, as far as it can tell: decoys look just like people. */
  private rivals(state: State): { x: number; y: number }[] {
    return [
      ...state.players.filter((p) => p.id !== this.id && p.mode === 'in'),
      ...state.decoys.filter(([, owner]) => owner !== this.id).map(([, , x, y]) => ({ x, y })),
    ];
  }

  // --- Tricks ---

  private maybeTrick(match: Match, state: State, me: Me, goal: number | null, hurry: boolean, hold: boolean): void {
    const side = state.mouth;
    const close = (reach: number) => this.rivals(state).filter((r) => far(r, me) < reach);
    const { bite } = state;
    const away = goal === null ? 0 : Math.abs(goal - me.x);
    /** It's safe, and holding on, with the teeth about to close. */
    const settled = bite !== null && hold && me.stuck && bite.left < 1.3 && bite.left > 0.25;
    /** Someone's between it and the mouth, about level with it. */
    const ahead = (reach: number) => this.rivals(state).some((r) => (r.x - me.x) * side > 1 && Math.abs(r.x - me.x) < reach && Math.abs(r.y - me.y) < 3);
    const wants: Record<Trick, () => boolean> = {
      bean: () => away > 3 && (hurry || state.trouble !== null),
      cheese: () => hurry && away > 3,
      avocado: () => bite !== null && close(SLIME_SIZE * 4).length > 0,
      jalapeno: () => settled && me.grip > 0.65 && close(BURN_REACH - 1).length > 0,
      tomato: () => bite !== null && hold && ahead(JUICE_REACH - 2),
      rice: () => state.players.some((p) => p.holds === me.id) || (bite !== null && close(5).length > 1),
      lettuce: () => hold && downIn(state) === 1 && (state.trouble?.kind === 'sauce' || (bite !== null && me.grip < 0.45)),
    };
    // Not knowing what a raisin does, it tries it when it's in a fix.
    const good = me.trick ? wants[me.trick]() : hurry || (hold && me.grip < 0.4);
    if (this.random() >= (good ? TRICKS : FOR_FUN)) return;
    // The juice goes the way it's facing, and so does everything else.
    this.aim = me.trick === 'tomato' ? side : goal === null ? -side : Math.sign(goal - me.x);
    if (me.trick === 'tomato' || me.trick === 'cheese') this.steer(match, this.aim, me.stuck);
    this.trickAt = match.now + this.between(PRESSES);
  }

  // --- Haunting ---

  private haunt(match: Match, state: State, me: Me): void {
    const { now } = match;
    // Where they are on the screen, whichever way up it is inside.
    const turn = turnOf(state.trouble);
    const alive = [
      ...state.players.filter((p) => p.mode !== 'ghost').map((p) => ({ key: p.id, x: p.x, y: p.mode === 'in' ? p.y * turn : p.y, p: p as PlayerView | null })),
      ...state.decoys.map(([n, , x, y]) => ({ key: `decoy ${n}`, x, y: y * turn, p: null })),
    ];
    let prey = alive.find((a) => a.key === this.prey);
    if (!prey || now >= this.preyUntil) {
      this.preyUntil = now + this.between(HAUNTS_FOR);
      // Whoever's nearer, more or less.
      prey = alive.map((a) => ({ a, order: far(a, me) + this.random() * 20 })).sort((a, b) => a.order - b.order)[0]?.a;
      this.prey = prey?.key ?? '';
    }
    if (!prey) {
      match.steer(this.id, 0, 0, false, 0);
      return;
    }
    // Behind them, to push them toward the mouth, or away from the burrito if they've been spilled.
    const outward = prey.p?.mode === 'floor' ? prey.p.side : state.mouth;
    const [dx, dy] = [prey.x - outward * (RADIUS + ARM_LENGTH) - me.x, prey.y - 1.5 - me.y];
    const push = Math.min(1, Math.hypot(dx, dy) / 3) * this.pace;
    const long = Math.hypot(dx, dy) || 1;
    // It steers by the screen, and the burrito's tipped.
    const [sin, cos] = [Math.sin(state.tilt), Math.cos(state.tilt)];
    const [x, y] = [(dx / long) * push, (dy / long) * push];
    match.steer(this.id, x * cos - y * sin, x * sin + y * cos, false, 0);
    if (far(prey, me) > NUDGE_REACH - 0.5 || this.random() > HAUNTS) return;
    const behind = (prey.x - me.x) * outward > 0.6;
    const outside = prey.p?.mode === 'hang' || prey.p?.mode === 'floor';
    const soon = state.bite !== null || outside || this.random() < 0.15;
    const tight = prey.p?.stuck === true;
    // One nudge is wasted on someone who's holding on, unless another ghost has just been at them.
    if (me.nudgeIn === 0 && this.nudgeAt === Infinity && behind && soon && (!tight || this.random() < 0.3)) this.nudgeAt = now + this.between(PRESSES);
    if (me.trickIn === 0 && this.trickAt === Infinity && prey.p && (prey.p.mode === 'floor' || (prey.p.mode === 'in' && (tight || prey.p.grip < 0.6)))) this.trickAt = now + this.between(PRESSES);
  }
}
