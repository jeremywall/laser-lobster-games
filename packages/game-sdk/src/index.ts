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
  /** CSS colour, unique within a lobby. */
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
  /** Two CSS colours for the game's card, from top to bottom. Without them, some are made up. */
  colors?: [string, string];
  /** The day the game was added, as 'YYYY-MM-DD'. Recent games get a New badge and a place on the New shelf. */
  added?: string;
  minPlayers: number;
  maxPlayers: number;
  /** Set this if the game can play for bots. Without it, rounds leave them out. */
  bots?: boolean;
  /** Set this if the game makes noise, so players get a mute button. */
  sound?: boolean;
  /**
   * Settings for testing, such as forcing a rare event. Only the host sees them, and only on a
   * server with test tools turned on (the beta site). The game reads the picks from
   * `ctx.testOptions`.
   */
  testOptions?: TestOption[];
  /**
   * Only offered on a server with test tools turned on (the beta site), such as a sandbox for
   * trying out controls. Elsewhere the game browser hides it and the server won't start it.
   */
  testOnly?: boolean;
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
}

export interface GameContext {
  /** Players still in this round. Shrinks if someone leaves. */
  readonly players: readonly Player[];
  /**
   * The host's picks for the manifest's `testOptions`, by key. Only valid choices that aren't the
   * default are here, and it's always empty unless the server has test tools turned on.
   */
  readonly testOptions: Readonly<Record<string, string>>;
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
}

export interface MountedGame<State> {
  update(state: State): void;
  destroy(): void;
}

export interface ClientGame<State = any, Action = any> {
  mount(ctx: ClientContext<Action>): MountedGame<State>;
}
