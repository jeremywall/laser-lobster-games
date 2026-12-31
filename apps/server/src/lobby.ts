import { randomBytes } from 'node:crypto';
import { optionNeeds, optionRoom, pickOptions, shownTestOptions } from '@lobster/game-sdk';
import type { GameContext, GameInstance, GameManifest, GameResult, Player, ServerGame } from '@lobster/game-sdk';
import { COLORS, MAX_PLAYERS, MAX_VOICE } from '@lobster/protocol';
import type { ErrorCode, ServerMessage, LobbySnapshot, VoiceIceServer, VoiceSignal } from '@lobster/protocol';
import { stunOnly } from './turn.ts';
import type { IceSource } from './turn.ts';

/** Where messages for one browser go. */
export interface Conn {
  send(message: ServerMessage): void;
}

/** A refresh or a lost signal shouldn't cost you your spot straight away. */
export const HOST_GRACE_MS = 10_000;
export const LEAVE_GRACE_MS = 120_000;

/** A player's TURN logins are fetched at most this often; in between they get the same ones again. */
export const ICE_REUSE_MS = 60_000;
/** TURN logins last 12 hours, so a player still in voice gets new ones after 11. */
export const ICE_REFRESH_MS = 11 * 60 * 60_000;

const BOT_NAMES = ['Bolt', 'Gizmo', 'Rusty', 'Beep', 'Sprocket', 'Clank', 'Widget'];

interface Member extends Player {
  token: string;
  wins: number;
  conn: Conn | null;
  awaySince: number;
  timers: NodeJS.Timeout[];
}

/**
 * The test options a game gets: only the manifest's own keys and choices, leaving out defaults
 * and options whose `needs` aren't met (the panel hides those). Always empty when test tools are
 * off, whatever a browser sent.
 */
export function pickTestOptions(
  manifest: GameManifest, sent: Readonly<Record<string, string>> | undefined, testTools: boolean,
): Record<string, string> {
  const picked: Record<string, string> = {};
  if (!testTools || !sent) return picked;
  for (const option of shownTestOptions(manifest.testOptions ?? [], sent)) {
    const value = Object.hasOwn(sent, option.key) ? sent[option.key] : undefined;
    const known = option.choices.findIndex((c) => c.value === value);
    if (known > 0) picked[option.key] = value!;
  }
  return picked;
}

interface Round {
  number: number;
  def: ServerGame;
  players: Player[];
  /** Who started it. The lobby's host can change while it's played. */
  hostId: string;
  testOptions: Record<string, string>;
  options: Record<string, string>;
  instance: GameInstance | null;
  timers: Set<NodeJS.Timeout>;
}

/** One private lobby. The first player in is the host. */
export class Lobby {
  readonly code: string;
  private members = new Map<string, Member>();
  private hostId = '';
  private locked = false;
  /** How many bots the host asked for. There may be fewer, if friends need the room. */
  private wantedBots = 0;
  private round: Round | null = null;
  private roundCount = 0;
  private lastResult: LobbySnapshot['lastResult'] = null;
  private games: ServerGame[];
  private onEmpty: () => void;
  /** Test tools are on, so the host's test options reach games. Only on the beta site. */
  private testTools: boolean;
  /** Voice chat is allowed on this server (VOICE isn't 0), and the most players in one call. */
  private voiceAllowed: boolean;
  private maxVoice: number;
  /** Voice chat: the host's switch, who has voice on, and who the host muted. */
  private voiceOn = false;
  private voice = new Map<string, { session: number; mic: boolean }>();
  private voiceMuted = new Set<string>();
  private voiceSessions = 0;
  /** Where TURN logins come from, or null for STUN only (no TURN key set). */
  private iceSource: IceSource | null;
  /** Players waiting for their ICE servers before they join voice, with the mic they asked for. */
  private voiceJoining = new Map<string, { conn: Conn; mic: boolean }>();
  /** Players who turned voice on while the call was full, in order, with the mic they asked for. */
  private voiceWaiting = new Map<string, { mic: boolean }>();
  /** Each player's last fetch of ICE servers, reused for a minute so nobody can spam Cloudflare. */
  private iceFetched = new Map<string, { at: number; servers: Promise<VoiceIceServer[]> }>();
  private iceRefresh = new Map<string, NodeJS.Timeout>();

  /** The commit the server was built from, told to every browser so an out-of-date page can tell. */
  private build: string;

  constructor(
    code: string, games: ServerGame[], onEmpty: () => void, testTools = false, iceSource: IceSource | null = null, build = 'dev',
    { voice = true, maxVoice = MAX_VOICE }: { voice?: boolean; maxVoice?: number } = {},
  ) {
    this.voiceAllowed = voice;
    this.maxVoice = maxVoice;
    this.code = code;
    this.build = build;
    this.games = games;
    this.onEmpty = onEmpty;
    this.testTools = testTools;
    this.iceSource = iceSource;
  }

  // --- Coming and going ---

  join(conn: Conn, name: string, wantedColor: string): { id: string } | { error: ErrorCode } {
    if (this.locked) return { error: 'lobby-locked' };
    if (this.members.size >= MAX_PLAYERS) return { error: 'lobby-full' };
    const taken = new Set([...this.members.values()].map((m) => m.color));
    const free = COLORS.filter((c) => !taken.has(c));
    const member: Member = {
      id: randomBytes(6).toString('hex'),
      token: randomBytes(24).toString('hex'),
      name,
      color: free.find((c) => c === wantedColor) ?? free[0]!,
      wins: 0,
      conn,
      awaySince: 0,
      timers: [],
    };
    this.members.set(member.id, member);
    if (this.members.size === 1) this.hostId = member.id;
    this.replaceMissingHost();
    this.welcome(member);
    this.broadcastLobby();
    return { id: member.id };
  }

  /** Puts a returning player back in their spot. Returns their id, or null. */
  resume(conn: Conn, token: string): string | null {
    const member = [...this.members.values()].find((m) => m.token === token);
    if (!member) return null;
    member.conn?.send({ type: 'left', reason: 'replaced' });
    this.clearTimers(member);
    member.conn = conn;
    // A new connection starts with voice off and the mic off; the browser joins voice again.
    this.dropVoice(member.id);
    this.replaceMissingHost();
    this.welcome(member);
    this.broadcastLobby();
    this.sendView(member.id);
    return member.id;
  }

  /** The connection dropped. Hold the player's spot for a while. */
  disconnect(playerId: string, conn: Conn): void {
    const member = this.members.get(playerId);
    if (!member || member.conn !== conn) return; // They already came back on a new one.
    member.conn = null;
    member.awaySince = Date.now();
    this.dropVoice(playerId);
    member.timers.push(
      setTimeout(() => {
        this.replaceMissingHost();
        this.broadcastLobby();
      }, HOST_GRACE_MS),
      setTimeout(() => this.remove(playerId), LEAVE_GRACE_MS),
    );
    this.broadcastLobby();
  }

  leave(playerId: string): void {
    this.members.get(playerId)?.conn?.send({ type: 'left', reason: 'left' });
    this.remove(playerId);
  }

  private remove(playerId: string): void {
    const member = this.members.get(playerId);
    if (!member) return;
    this.clearTimers(member);
    this.members.delete(playerId);
    this.voiceMuted.delete(playerId);
    this.dropVoice(playerId);
    this.iceFetched.delete(playerId);
    clearTimeout(this.iceRefresh.get(playerId));
    this.iceRefresh.delete(playerId);

    const round = this.round;
    if (round?.players.some((p) => p.id === playerId)) {
      round.players = round.players.filter((p) => p.id !== playerId);
      if (round.players.every((p) => p.isBot)) this.stopRound();
      else this.runGame(round, () => round.instance?.onPlayerLeave?.(playerId));
    }
    if (this.members.size === 0) {
      this.onEmpty();
      return;
    }
    if (this.hostId === playerId) this.passHost();
    this.broadcastLobby();
  }

  private clearTimers(member: Member): void {
    member.timers.forEach((t) => clearTimeout(t));
    member.timers = [];
  }

  private replaceMissingHost(): void {
    const host = this.members.get(this.hostId);
    if (host && !host.conn && Date.now() - host.awaySince >= HOST_GRACE_MS) this.passHost();
  }

  /** Makes the longest-staying player who is online the host. */
  private passHost(): void {
    const members = [...this.members.values()];
    const next = members.find((m) => m.conn) ?? this.members.get(this.hostId) ?? members[0];
    if (next) this.hostId = next.id;
  }

  // --- Host controls ---

  setLocked(byId: string, locked: boolean): void {
    if (byId !== this.hostId) return;
    this.locked = locked;
    this.broadcastLobby();
  }

  setBots(byId: string, count: number): void {
    if (byId !== this.hostId) return;
    this.wantedBots = Math.min(MAX_PLAYERS - 1, Math.max(0, count));
    this.broadcastLobby();
  }

  /** Bots only ever take spots and colors that nobody is using. */
  private bots(): Player[] {
    const taken = new Set([...this.members.values()].map((m) => m.color));
    return COLORS.filter((c) => !taken.has(c))
      .slice(0, this.wantedBots)
      .map((color, i) => ({ id: `bot-${i + 1}`, name: BOT_NAMES[i]!, color, isBot: true }));
  }

  /** Also locks the lobby, since the removed player still knows the code. */
  kick(byId: string, playerId: string): void {
    if (byId !== this.hostId || playerId === byId) return;
    const member = this.members.get(playerId);
    if (!member) return;
    this.locked = true;
    member.conn?.send({ type: 'left', reason: 'kicked' });
    this.remove(playerId);
  }

  start(
    byId: string, gameId: string, testOptions?: Record<string, string>, options?: Record<string, string>,
  ): ErrorCode | null {
    const def = this.games.find((g) => g.manifest.id === gameId);
    if (byId !== this.hostId || this.round || !def) return 'cant-start';
    const players: Player[] = [...this.members.values()]
      .filter((m) => m.conn)
      .map(({ id, name, color }) => ({ id, name, color }));
    // The game's options are checked like test options, and a choice such as "2v2" caps the players
    // or says how many it needs.
    const gameOptions = def.manifest.options ?? [];
    const picked = pickOptions(gameOptions, options, players.length);
    const minPlayers = Math.max(def.manifest.minPlayers, optionNeeds(gameOptions, picked));
    const maxPlayers = Math.min(def.manifest.maxPlayers, optionRoom(gameOptions, picked));
    if (def.manifest.bots) {
      players.push(...this.bots().slice(0, Math.max(0, maxPlayers - players.length)));
    }
    if (players.length < minPlayers || players.length > maxPlayers) return 'cant-start';

    const round: Round = {
      number: ++this.roundCount, def, players, hostId: byId, instance: null, timers: new Set(),
      testOptions: pickTestOptions(def.manifest, testOptions, this.testTools),
      options: picked,
    };
    this.round = round;
    this.lastResult = null;
    this.runGame(round, () => { round.instance = def.create(this.makeContext(round)); });
    this.broadcastLobby();
    this.syncRound(round);
    return null;
  }

  endGame(byId: string): void {
    if (byId !== this.hostId || !this.round) return;
    this.stopRound();
    this.broadcastLobby();
  }

  // --- Voice chat ---
  // Audio goes straight between browsers (WebRTC), or through Cloudflare's TURN relay when a
  // firewall blocks that. The lobby only keeps who has voice on, hands each player their ICE
  // servers, and relays the setup messages between players in this lobby.

  setVoice(byId: string, on: boolean): void {
    if (!this.voiceAllowed || byId !== this.hostId || on === this.voiceOn) return;
    this.voiceOn = on;
    // Turning it off ends everyone's voice.
    if (!on) {
      this.voice.clear();
      this.voiceJoining.clear();
      this.voiceWaiting.clear();
    }
    this.broadcastLobby();
  }

  voiceMe(playerId: string, listening: boolean, mic: boolean): void {
    const member = this.members.get(playerId);
    if (!this.voiceAllowed || !this.voiceOn || !member?.conn) return;
    const now = this.voice.get(playerId);
    if (!listening) {
      const wasWaiting = this.voiceWaiting.delete(playerId);
      this.voiceJoining.delete(playerId);
      if (!now && !wasWaiting) return;
      this.voice.delete(playerId);
      this.fillVoice();
    } else if (!now) {
      // Turning voice on: first the player gets their ICE servers, then joins.
      const asked = this.voiceJoining.get(playerId) ?? this.voiceWaiting.get(playerId);
      if (asked) {
        asked.mic = mic;
        return;
      }
      if (this.voice.size + this.voiceJoining.size >= this.maxVoice) {
        // The call is full: wait for a spot.
        this.voiceWaiting.set(playerId, { mic });
      } else {
        return this.startVoice(playerId, member.conn, mic);
      }
    } else {
      // The host's mute keeps a mic off until the host allows it again.
      const live = mic && !this.voiceMuted.has(playerId);
      if (now.mic === live) return;
      this.voice.set(playerId, { session: now.session, mic: live });
    }
    this.broadcastLobby();
  }

  /** Takes a player out of voice, whether they're in the call, joining it or waiting, and lets the next one in. */
  private dropVoice(playerId: string): void {
    this.voice.delete(playerId);
    this.voiceJoining.delete(playerId);
    this.voiceWaiting.delete(playerId);
    this.fillVoice();
  }

  /** Lets players waiting for a spot into the call, first come first, while there's room. */
  private fillVoice(): void {
    if (!this.voiceOn) return;
    for (const [playerId, { mic }] of this.voiceWaiting) {
      if (this.voice.size + this.voiceJoining.size >= this.maxVoice) return;
      this.voiceWaiting.delete(playerId);
      const conn = this.members.get(playerId)?.conn;
      if (conn) this.startVoice(playerId, conn, mic);
    }
  }

  /** Starts a player joining voice: first they get their ICE servers, then they're in. */
  private startVoice(playerId: string, conn: Conn, mic: boolean): void {
    const ticket = { conn, mic };
    this.voiceJoining.set(playerId, ticket);
    if (!this.iceSource) return this.joinVoice(playerId, ticket, stunOnly());
    void this.iceFor(playerId).then((servers) => this.joinVoice(playerId, ticket, servers));
  }

  voiceMute(byId: string, playerId: string, muted: boolean): void {
    if (!this.voiceAllowed || byId !== this.hostId || playerId === byId || !this.members.has(playerId)) return;
    if (muted === this.voiceMuted.has(playerId)) return;
    if (muted) {
      this.voiceMuted.add(playerId);
      const now = this.voice.get(playerId);
      if (now) now.mic = false;
    } else {
      this.voiceMuted.delete(playerId);
    }
    this.broadcastLobby();
  }

  /**
   * Sends a player their ICE servers and puts them in voice, if they still want to join on the
   * same connection. The servers go first, so they have them before anyone's setup messages.
   */
  private joinVoice(playerId: string, ticket: { conn: Conn; mic: boolean }, servers: VoiceIceServer[]): void {
    if (this.voiceJoining.get(playerId) !== ticket) return;
    this.voiceJoining.delete(playerId);
    const member = this.members.get(playerId);
    if (!this.voiceOn || !member || member.conn !== ticket.conn) {
      this.fillVoice();
      return;
    }
    member.conn.send({ type: 'voiceIce', iceServers: servers });
    const session = ++this.voiceSessions;
    this.voice.set(playerId, { session, mic: ticket.mic && !this.voiceMuted.has(playerId) });
    if (this.iceSource) this.refreshIceLater(playerId, session);
    this.broadcastLobby();
  }

  /** The player's ICE servers: fetched fresh, unless they were fetched in the last minute. */
  private iceFor(playerId: string): Promise<VoiceIceServer[]> {
    const last = this.iceFetched.get(playerId);
    if (last && Date.now() - last.at < ICE_REUSE_MS) return last.servers;
    const servers = this.iceSource ? this.iceSource() : Promise.resolve(stunOnly());
    this.iceFetched.set(playerId, { at: Date.now(), servers });
    return servers;
  }

  /** New TURN logins before the old ones run out, for as long as the player stays in voice. */
  private refreshIceLater(playerId: string, session: number): void {
    clearTimeout(this.iceRefresh.get(playerId));
    this.iceRefresh.set(playerId, setTimeout(() => {
      this.iceRefresh.delete(playerId);
      if (this.voice.get(playerId)?.session !== session) return;
      void this.iceFor(playerId).then((servers) => {
        const member = this.members.get(playerId);
        if (!this.voiceOn || this.voice.get(playerId)?.session !== session || !member?.conn) return;
        member.conn.send({ type: 'voiceIce', iceServers: servers });
        this.refreshIceLater(playerId, session);
      });
    }, ICE_REFRESH_MS));
  }

  /** Passes a setup message on, only between two players in this lobby who both have voice on. */
  voiceSignal(fromId: string, toId: string, signal: VoiceSignal): void {
    if (!this.voiceAllowed || !this.voiceOn || fromId === toId) return;
    if (!this.voice.has(fromId) || !this.voice.has(toId)) return;
    if (!this.members.get(fromId)?.conn) return;
    this.members.get(toId)?.conn?.send({ type: 'voiceSignal', from: fromId, signal });
  }

  // --- Running a game ---

  action(playerId: string, roundNumber: number, action: unknown): void {
    const round = this.round;
    if (!round || round.number !== roundNumber) return;
    if (!round.players.some((p) => p.id === playerId)) return;
    this.runGame(round, () => round.instance?.onAction(playerId, action));
  }

  private makeContext(round: Round): GameContext {
    // Node's clearTimeout also stops intervals, so one set covers both.
    const track = (timer: NodeJS.Timeout) => {
      round.timers.add(timer);
      return () => {
        clearTimeout(timer);
        round.timers.delete(timer);
      };
    };
    return {
      get players() { return round.players; },
      hostId: round.hostId,
      testOptions: round.testOptions,
      options: round.options,
      sync: () => this.syncRound(round),
      after: (ms, fn) => {
        if (this.round !== round) return () => {};
        const cancel = track(setTimeout(() => {
          cancel();
          this.runGame(round, fn);
        }, ms));
        return cancel;
      },
      every: (ms, fn) => {
        if (this.round !== round) return () => {};
        return track(setInterval(() => this.runGame(round, fn), ms));
      },
      finish: (result) => this.finishRound(round, result),
    };
  }

  /** Runs game code so that a bug ends that round, not the whole server. */
  private runGame(round: Round, fn: () => void): void {
    if (this.round !== round) return;
    try {
      fn();
    } catch (error) {
      console.error(`Game "${round.def.manifest.id}" crashed:`, error);
      if (this.round !== round) return;
      this.stopRound();
      this.broadcastLobby();
    }
  }

  private finishRound(round: Round, result: GameResult): void {
    if (this.round !== round) return;
    const named = (ids: string[]) => round.players.filter((p) => ids.includes(p.id));
    const winners = named(result.winnerIds);
    for (const { id } of winners) {
      const member = this.members.get(id);
      if (member) member.wins++;
    }
    const { team, stars } = result;
    this.lastResult = {
      gameId: round.def.manifest.id,
      winnerNames: winners.map((w) => w.name),
      ...(team !== undefined && { team }),
      ...(stars && { stars: { got: stars.got, outOf: stars.outOf, names: named(stars.playerIds).map((p) => p.name) } }),
    };
    this.stopRound();
    this.broadcastLobby();
  }

  private stopRound(): void {
    this.round?.timers.forEach((t) => clearTimeout(t));
    this.round = null;
  }

  private syncRound(round: Round): void {
    if (this.round !== round || !round.instance) return;
    for (const { id } of round.players) this.sendView(id);
  }

  private sendView(playerId: string): void {
    const round = this.round;
    const instance = round?.instance;
    const conn = this.members.get(playerId)?.conn;
    if (!conn || !round || !instance || !round.players.some((p) => p.id === playerId)) return;
    this.runGame(round, () => {
      conn.send({ type: 'gameState', round: round.number, state: instance.view(playerId) });
    });
  }

  // --- Telling everyone ---

  private snapshot(): LobbySnapshot {
    return {
      code: this.code,
      hostId: this.hostId,
      locked: this.locked,
      players: [...this.members.values()].map(({ id, name, color, wins, conn }) => ({
        id, name, color, wins, connected: conn !== null,
      })),
      bots: this.bots(),
      game: this.round && {
        id: this.round.def.manifest.id,
        round: this.round.number,
        players: this.round.players,
      },
      lastResult: this.lastResult,
      testTools: this.testTools,
      voice: this.voiceAllowed
        ? {
          on: this.voiceOn,
          players: Object.fromEntries([...this.voice].map(([id, v]) => [id, { ...v }])),
          muted: [...this.voiceMuted],
          waiting: [...this.voiceWaiting.keys()],
        }
        : null,
    };
  }

  private welcome(member: Member): void {
    member.conn?.send({ type: 'welcome', you: member.id, token: member.token, code: this.code, build: this.build });
  }

  private broadcastLobby(): void {
    const lobby = this.snapshot();
    for (const member of this.members.values()) member.conn?.send({ type: 'lobby', lobby });
  }
}
