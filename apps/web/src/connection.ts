import { useSyncExternalStore } from 'react';
import { RUDE_NAME } from '@lobster/protocol';
import type { ClientMessage, ErrorCode, ServerMessage, LobbySnapshot, VoiceIceServer, VoiceSignal } from '@lobster/protocol';
import { noticeServerBuild } from './update.ts';

/** Keeps one live link to the lobby server and holds the latest state. */

export interface ConnectionState {
  link: 'off' | 'connecting' | 'on' | 'reconnecting';
  you: string | null;
  lobby: LobbySnapshot | null;
  game: { round: number; state: unknown } | null;
  notice: string | null;
}

const ERRORS: Record<ErrorCode, string> = {
  'bad-name': 'Pick a nickname first.',
  'rude-name': RUDE_NAME,
  'bad-code': 'That code doesn’t look right. It should be like TACO-4827.',
  'no-lobby': 'No lobby has that code. Check it with your friend.',
  'lobby-full': 'That lobby is full.',
  'lobby-locked': 'That lobby is locked. Ask the host to unlock it.',
  'slow-down': 'Too many tries. Wait a minute, then try again.',
  'server-full': 'Every lobby is in use right now. Try again soon.',
  'cant-start': 'That game can’t start with this many players.',
};
const UNREACHABLE = 'Can’t reach the game server. Try again in a moment.';

const SEAT_KEY = 'laser-lobster-seat';
interface Seat { code: string; token: string }

// sessionStorage is per tab, so two tabs can be two different players.
let seat: Seat | null = null;
try {
  seat = JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null');
} catch { /* Storage is blocked; refreshing just won't keep your spot. */ }

function saveSeat(next: Seat | null) {
  seat = next;
  try {
    if (next) sessionStorage.setItem(SEAT_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SEAT_KEY);
  } catch { /* As above. */ }
}

const OUT: ConnectionState = { link: 'off', you: null, lobby: null, game: null, notice: null };
let state = OUT;
const listeners = new Set<() => void>();
function set(patch: Partial<ConnectionState>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

let socket: WebSocket | null = null;
let retries = 0;
let retryTimer = 0;

function connect(first: ClientMessage) {
  clearTimeout(retryTimer);
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${scheme}://${location.host}/ws`);
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify(first));
  ws.onmessage = (event) => {
    if (socket === ws) receive(JSON.parse(event.data) as ServerMessage);
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    socket = null;
    if (seat) scheduleRetry();
    else set({ ...OUT, notice: UNREACHABLE });
  };
}

function resume() {
  if (seat) connect({ type: 'resume', ...seat });
}

function scheduleRetry() {
  set({ link: 'reconnecting' });
  retryTimer = window.setTimeout(resume, Math.min(8_000, 500 * 2 ** retries++));
}

function goHome(notice: string | null) {
  clearTimeout(retryTimer);
  retries = 0;
  saveSeat(null);
  const ws = socket;
  socket = null;
  ws?.close();
  set({ ...OUT, notice });
}

function receive(message: ServerMessage) {
  switch (message.type) {
    case 'welcome':
      retries = 0;
      saveSeat({ code: message.code, token: message.token });
      noticeServerBuild(message.build); // A deploy since this page loaded? App.tsx shows the banner.
      return set({ link: 'on', you: message.you, notice: null });
    case 'lobby': {
      const { lobby } = message;
      const game = state.game?.round === lobby.game?.round ? state.game : null;
      return set({ lobby, game });
    }
    case 'gameState':
      return set({ game: { round: message.round, state: message.state } });
    case 'voiceSignal':
      return voiceSignalHandler?.(message.from, message.signal);
    case 'voiceIce':
      return voiceIceHandler?.(message.iceServers);
    case 'left':
      return goHome({
        left: null,
        kicked: 'The host removed you from the lobby.',
        replaced: 'You opened this lobby in another window.',
      }[message.reason]);
    case 'error':
      if (state.link === 'on') return set({ notice: ERRORS[message.code] });
      if (seat && message.code === 'slow-down') return socket?.close(); // Closing makes us retry.
      return goHome(seat ? 'That lobby has closed.' : ERRORS[message.code]);
  }
}

export function enterLobby(message: Extract<ClientMessage, { type: 'create' | 'join' }>) {
  if (state.link !== 'off') return;
  set({ link: 'connecting', notice: null });
  connect(message);
}

export function send(message: ClientMessage) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

export function leaveLobby() {
  send({ type: 'leave' });
  goHome(null);
}

export const clearNotice = () => set({ notice: null });

/** Calls `fn` after every change. Returns a function that stops it. */
export function subscribeConnection(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const getConnection = (): ConnectionState => state;

let voiceSignalHandler: ((from: string, signal: VoiceSignal) => void) | null = null;
/** Where voice chat's setup messages from other players go (voice.ts). */
export function onVoiceSignal(fn: (from: string, signal: VoiceSignal) => void): void {
  voiceSignalHandler = fn;
}

let voiceIceHandler: ((servers: VoiceIceServer[]) => void) | null = null;
/** Where the server's STUN and TURN servers for voice chat go (voice.ts). */
export function onVoiceIce(fn: (servers: VoiceIceServer[]) => void): void {
  voiceIceHandler = fn;
}

export function useConnection(): ConnectionState {
  return useSyncExternalStore(subscribeConnection, getConnection);
}

if (seat) {
  state = { ...OUT, link: 'reconnecting' };
  resume();
}
