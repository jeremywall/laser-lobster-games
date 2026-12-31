/**
 * The contract between the lobby and every game.
 *
 * Games depend on this package only, never on the lobby or on each other.
 * The server half owns the rules and the true state. The client half draws
 * whatever state it is given and sends back what the player tried to do.
 */

export interface Player {
  id: string;
  name: string;
  /** CSS color, unique within a lobby. */
  color: string;
  /** A computer player. The game's server half decides what it does. */
  isBot?: boolean;
}

export interface GameManifest {
  /** Kebab-case and unique, e.g. "bubble-zap". */
  id: string;
  name: string;
  /**
   * The game's version, like '1.2.0'. Keep it in the game's package.json and read it from
   * there: `import pkg from '../package.json' with { type: 'json' }`, then `version: pkg.version`.
   * The game browser and the top bar while playing show it.
   */
  version: string;
  /** One short sentence saying what you do. */
  tagline: string;
  /** Shown on the game's card. */
  emoji: string;
  /** A few sentences for the game's details panel. Without it, the tagline is shown. */
  about?: string;
  /**
   * Shelves the game sits on in the game browser, such as 'Action' or 'Racing'. Reuse the
   * names other games use, so shelves fill up. The first one is the game's main kind.
   */
  tags?: string[];
  /** Two CSS colors for the game's card, from top to bottom. Without them, some are made up. */
  colors?: [string, string];
  /** The day the game was added, as 'YYYY-MM-DD'. Recent games get a New badge and a place on the New shelf. */
  added?: string;
  minPlayers: number;
  maxPlayers: number;
  /** Set this if the game can play for bots. Without it, rounds leave them out. */
  bots?: boolean;
  /** Set this if everyone wins or loses together, so the lobby says the crew won instead of that they tied. A round can differ: see `GameResult.team`. */
  coop?: boolean;
  /** Set this if the game makes noise, so players get a mute button. */
  sound?: boolean;
  /**
   * Settings for testing, such as forcing a rare event. Only the host sees them, and only on a
   * server with test tools turned on (the beta site). The game reads the picks from
   * `ctx.testOptions`.
   */
  testOptions?: TestOption[];
  /**
   * Settings for everyone, such as the team size. The host picks them in the game's details panel
   * (on every site, not just beta), and everyone else sees them read-only. The first choice of each
   * is the default, except when a choice's `players` or `minPlayers` says it doesn't suit how many
   * are in the lobby: then the first one that does. The server checks the picks against these, and the game
   * reads them from `ctx.options`.
   */
  options?: GameOption[];
  /**
   * Only offered on a server with test tools turned on (the beta site), such as a sandbox for
   * trying out controls. Elsewhere the game browser hides it and the server won't start it.
   */
  testOnly?: boolean;
  /**
   * The game's controls, shown in its details panel: one entry per thing you can do, such as
   * "Jump" or "Ghost: zap". Keep them the same as the game's section of `docs/CONTROLS.md`.
   */
  controls?: GameControl[];
}

/**
 * One thing you can do in a game, and what does it on each kind of input. Leave out an input that
 * can't do it. Name controller buttons the PlayStation way with the Xbox name after, such as
 * "✕ (A)" or "R2 (RT)".
 */
export interface GameControl {
  action: string;
  /** The keyboard (and the mouse, where it goes with the keys). */
  keys?: string;
  /** A game controller. */
  pad?: string;
  /** Touch or the mouse. */
  touch?: string;
}

/** The games a server offers: all of them with test tools on, and otherwise all but the test-only ones. */
export function offeredGames<G extends { manifest: GameManifest }>(games: readonly G[], testTools: boolean): G[] {
  return games.filter((g) => testTools || !g.manifest.testOnly);
}

/** One test setting, shown as a drop-down. */
export interface TestOption {
  /** The key in `ctx.testOptions`. */
  key: string;
  label: string;
  /** The first choice is the default, and must mean normal play. */
  choices: { value: string; label: string }[];
  /**
   * Only offer this option while the earlier option `key` is one of `values`, such as an event
   * that only happens on one map. Otherwise the panel hides it and the game never gets it.
   */
  needs?: { key: string; values: string[] };
}

/** One choice of a game option. */
export interface OptionChoice {
  value: string;
  label: string;
  /**
   * The most players this choice has room for, such as 4 for "2v2". With more people than that
   * in the lobby, Play is off until the host picks a bigger one, and the lobby's bots only fill
   * up to it. Leave it out for no limit beyond the manifest's `maxPlayers`.
   */
  players?: number;
  /**
   * The fewest players this choice works with, such as 3 for a mode where players vote. The
   * lobby's bots count, if the game takes them. With fewer than that, Play is off and says why.
   * Leave it out for no limit beyond the manifest's `minPlayers`.
   */
  minPlayers?: number;
}

/**
 * A setting for everyone, such as the team size: the same shape as a test option, shown as a
 * drop-down to the host. A choice can say the most and the fewest players it works with.
 */
export interface GameOption extends TestOption {
  /** The key in `ctx.options`. */
  key: string;
  /** The first choice is the default, unless it doesn't suit how many are here (see `defaultChoice`). */
  choices: OptionChoice[];
}

/** How many people too many or too few there are for a choice, or 0 if it suits them. */
const misfit = ({ players = Infinity, minPlayers = 0 }: OptionChoice, people: number): number =>
  Math.max(0, people - players, minPlayers - people);

/** The choice an option starts on with `people` in the lobby: the first that suits them, else the nearest to it. */
export function defaultChoice(option: GameOption, people: number): OptionChoice | undefined {
  return [...option.choices].sort((a, b) => misfit(a, people) - misfit(b, people))[0];
}

/**
 * Every game option's pick, for `people` in the lobby: the valid ones from `sent`, and each
 * option's default (see `defaultChoice`) for the rest. Options whose `needs` aren't met are left out.
 */
export function pickOptions(
  options: readonly GameOption[], sent: Readonly<Record<string, string>> | undefined, people: number,
): Record<string, string> {
  const picks: Record<string, string> = {};
  for (const o of options) {
    const value = sent && Object.hasOwn(sent, o.key) ? sent[o.key] : undefined;
    const choice = o.choices.find((c) => c.value === value) ?? defaultChoice(o, people);
    if (choice) picks[o.key] = choice.value;
  }
  const shown = new Set(shownTestOptions(options, picks).map((o) => o.key));
  return Object.fromEntries(Object.entries(picks).filter(([key]) => shown.has(key)));
}

/** Each option's picked choice, for the options that have one. */
const pickedChoices = (options: readonly GameOption[], picks: Readonly<Record<string, string>>) =>
  options.flatMap((option) => {
    const value = Object.hasOwn(picks, option.key) ? picks[option.key] : undefined;
    const choice = option.choices.find((c) => c.value === value);
    return choice ? [{ option, choice }] : [];
  });

/** The most players these picks have room for (each picked choice's `players`), or Infinity. */
export function optionRoom(options: readonly GameOption[], picks: Readonly<Record<string, string>>): number {
  return Math.min(Infinity, ...pickedChoices(options, picks).map(({ choice }) => choice.players ?? Infinity));
}

/** The fewest players these picks work with (each picked choice's `minPlayers`), or 0. */
export function optionNeeds(options: readonly GameOption[], picks: Readonly<Record<string, string>>): number {
  return Math.max(0, ...pickedChoices(options, picks).map(({ choice }) => choice.minPlayers ?? 0));
}

/**
 * Why these picks can't start with `people` in the lobby, such as "6 people: pick 3v3 or 4v4" or
 * "Style Contest needs 3 players", or null if they can. `bots` are the lobby's bots, if the game
 * takes them: they fill whatever room is left, and count toward a choice's `minPlayers`.
 */
export function optionProblem(
  options: readonly GameOption[], picks: Readonly<Record<string, string>>, people: number, bots = 0,
): string | null {
  const everyone = Math.max(people, Math.min(people + bots, optionRoom(options, picks)));
  for (const { option, choice } of pickedChoices(options, picks)) {
    if (people > (choice.players ?? Infinity)) {
      const fit = option.choices.filter((c) => (c.players ?? Infinity) >= people).map((c) => c.label);
      if (fit.length === 0) return `Too many for ${option.label.toLowerCase()}`;
      const list = fit.length === 1 ? fit[0] : `${fit.slice(0, -1).join(', ')} or ${fit.at(-1)}`;
      return `${people} people: pick ${list}`;
    }
    if (everyone < (choice.minPlayers ?? 0)) return `${choice.label} needs ${choice.minPlayers} players`;
  }
  return null;
}

/** A choice's label for the lobby, with the fewest players it needs, such as "Style Contest (3+ players)". */
export const choiceLabel = ({ label, minPlayers }: OptionChoice): string => (minPlayers ? `${label} (${minPlayers}+ players)` : label);

/**
 * The test options to offer for these picks: those whose `needs` are met. A missing pick counts
 * as that option's default.
 */
export function shownTestOptions(options: readonly TestOption[], picks: Readonly<Record<string, string>>): TestOption[] {
  const valueOf = (key: string) => {
    const o = options.find((n) => n.key === key);
    return (Object.hasOwn(picks, key) ? picks[key] : undefined) ?? o?.choices[0]?.value;
  };
  return options.filter((o) => !o.needs || o.needs.values.includes(valueOf(o.needs.key) ?? ''));
}

export interface GameResult {
  /** Everyone who won. More than one is a tie; empty means nobody won. */
  winnerIds: string[];
  /**
   * Whether this round was played as a team, for a game with modes of both kinds. Left out, it's
   * the manifest's `coop`.
   */
  team?: boolean;
  /**
   * How well the round went, for a game with a star rating. The lobby then says how many stars
   * `playerIds` got, whether or not they're in `winnerIds` too.
   */
  stars?: { got: number; outOf: number; playerIds: string[] };
}

export interface GameContext {
  /** Players still in this round. Shrinks if someone leaves. */
  readonly players: readonly Player[];
  /**
   * The id of the host who started this round. They aren't always first in `players`, and it stays
   * the same all round, even if they leave or someone else becomes the lobby's host.
   */
  readonly hostId: string;
  /**
   * The host's picks for the manifest's `testOptions`, by key. Only valid choices that aren't the
   * default are here, and it's always empty unless the server has test tools turned on.
   */
  readonly testOptions: Readonly<Record<string, string>>;
  /**
   * The host's picks for the manifest's `options`, by key: every option (whose `needs` are met)
   * is here, defaults included, and always one of its choices.
   */
  readonly options: Readonly<Record<string, string>>;
  /** Send every player their current view(). Call it after changing state. */
  sync(): void;
  /** Like setTimeout, but cleaned up when the round ends. Returns a cancel function. */
  after(ms: number, fn: () => void): () => void;
  /**
   * Like setInterval, but cleaned up when the round ends. Returns a cancel function.
   * Like setInterval it runs late and never catches up, so for a game loop use `Pace`
   * from '@lobster/game-sdk/pace'.
   */
  every(ms: number, fn: () => void): () => void;
  /** End the round and take everyone back to the lobby. */
  finish(result: GameResult): void;
}

export interface GameInstance {
  /**
   * The state this player is allowed to see, as plain JSON. Leave out secrets
   * such as other players' cards: anything returned here can be read.
   */
  view(playerId: string): unknown;
  /** `action` comes from a browser, so check its shape before trusting it. */
  onAction(playerId: string, action: unknown): void;
  onPlayerLeave?(playerId: string): void;
}

export interface ServerGame {
  manifest: GameManifest;
  create(ctx: GameContext): GameInstance;
}

export interface GameAudio {
  context: AudioContext;
  /** Connect sounds here, not to `context.destination`, or the mute button won't work. */
  output: AudioNode;
}

export interface ClientContext<Action> {
  /** An empty element that belongs to the game until destroy(). */
  root: HTMLElement;
  /** This player's id. */
  me: string;
  /** Everyone who was in the round when it was opened. */
  players: readonly Player[];
  /** Gets the shared sound output. Only call it if the game makes noise. */
  audio(): GameAudio;
  send(action: Action): void;
  /**
   * Sets a line of text under the frames-per-second counter that the beta site shows while
   * playing, such as the graphics quality. Pass '' to clear it. Cheap to call: it only stores the
   * text, and the counter shows it twice a second. Elsewhere it does nothing.
   */
  stats(text: string): void;
  /**
   * Voice chat: who's talking. Optional to use. A game that shows players' names,
   * such as on name tags or a scoreboard, can call `voice.onSpeaking` to put a speaking icon by
   * them. Once it does, the top bar's list of who's talking is hidden for that game. Games that
   * never call it get that list. With voice off, or on the live site, nobody is ever talking.
   */
  voice: GameVoice;
}

/** Who's talking in voice chat, for a game that shows it by players' names (see `ClientContext.voice`). */
export interface GameVoice {
  /** The ids of the players talking right now, you included. Empty with voice off. */
  speaking(): ReadonlySet<string>;
  /**
   * Calls `fn` now and whenever who's talking changes, until the stop function it returns is
   * called (or the game is destroyed). Calling it tells the top bar to hide its talking list.
   */
  onSpeaking(fn: (speaking: ReadonlySet<string>) => void): () => void;
}

export interface MountedGame<State> {
  update(state: State): void;
  destroy(): void;
}

export interface ClientGame<State = any, Action = any> {
  mount(ctx: ClientContext<Action>): MountedGame<State>;
}
