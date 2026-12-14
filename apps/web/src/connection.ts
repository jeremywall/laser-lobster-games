import { useSyncExternalStore } from 'react';
import type { ClientMessage, ErrorCode, ServerMessage, TankSnapshot } from '@lobster/protocol';

/** Keeps one live link to the lobby server and holds the latest state. */

export interface LobbyState {
  link: 'off' | 'connecting' | 'on' | 'reconnecting';
  you: string | null;
  tank: TankSnapshot | null;
  game: { round: number; state: unknown } | null;
  notice: string | null;
}

const ERRORS: Record<ErrorCode, string> = {
  'bad-name': 'Pick a nickname first.',
  'bad-code': 'That code doesn’t look right. It should be like TACO-4827.',
  'no-tank': 'No tank has that code. Check it with your friend.',
  'tank-full': 'That tank is full.',
  'tank-locked': 'That tank is locked. Ask the host to unlock it.',
  'slow-down': 'Too many tries. Wait a minute, then try again.',
  'server-full': 'Every tank is in use right now. Try again soon.',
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

const OUT: LobbyState = { link: 'off', you: null, tank: null, game: null, notice: null };
let state = OUT;
const listeners = new Set<() => void>();
function set(patch: Partial<LobbyState>) {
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
      return set({ link: 'on', you: message.you, notice: null });
    case 'tank': {
      const { tank } = message;
      const game = state.game?.round === tank.game?.round ? state.game : null;
      return set({ tank, game });
    }
    case 'gameState':
      return set({ game: { round: message.round, state: message.state } });
    case 'left':
      return goHome({
        left: null,
        kicked: 'The host removed you from the tank.',
        replaced: 'You opened this tank in another window.',
      }[message.reason]);
    case 'error':
      if (state.link === 'on') return set({ notice: ERRORS[message.code] });
      if (seat && message.code === 'slow-down') return socket?.close(); // Closing makes us retry.
      return goHome(seat ? 'That tank has closed.' : ERRORS[message.code]);
  }
}

export function enterTank(message: Extract<ClientMessage, { type: 'create' | 'join' }>) {
  if (state.link !== 'off') return;
  set({ link: 'connecting', notice: null });
  connect(message);
}

export function send(message: ClientMessage) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

export function leaveTank() {
  send({ type: 'leave' });
  goHome(null);
}

export const clearNotice = () => set({ notice: null });

export function useLobby(): LobbyState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}

if (seat) {
  state = { ...OUT, link: 'reconnecting' };
  resume();
}
