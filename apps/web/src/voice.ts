import { useSyncExternalStore } from 'react';
import { cleanIceServers, VOICE_STUN_ONLY } from '@lobster/protocol';
import type { LobbyVoice, VoiceCandidate, VoiceIceServer, VoiceSignal } from '@lobster/protocol';
import { setDucked } from './audio.ts';
import { getConnection, onVoiceIce, onVoiceSignal, send, subscribeConnection } from './connection.ts';
import { micLive, othersTalking } from './gameVoice.ts';

/**
 * Voice chat: browser-to-browser voice with WebRTC, as a full mesh. Each player with
 * voice on connects straight to every other one, or through Cloudflare's TURN relay when a firewall
 * blocks a direct path. Audio never goes through our server, which only relays the setup messages
 * (offer, answer, ICE candidates) over the lobby's WebSocket, and hands each player their STUN and
 * TURN servers (with short-lived TURN logins) when they turn voice on.
 *
 * It belongs to the lobby, not the game: it runs while you're in a lobby whose host has voice on,
 * and keeps running while a game is up. Up to MAX_VOICE players are in the call; later ones wait
 * (the server lets them in as spots open). Everyone with voice on hears the others; your mic is off
 * until you turn it on, including after a reconnect or a reload. Nothing is recorded or stored.
 *
 * Push-to-talk (a choice saved on the device): your mic is only live while you hold T or the talk
 * button. The mic is still fetched once and kept, but its track is switched off between holds.
 * Game sounds duck (audio.ts) while anyone else is talking.
 */

/** What the lobby page shows. */
export interface VoiceView {
  /** This browser can do voice (WebRTC). */
  supported: boolean;
  /** Voice is running here: the host has it on and we've joined. */
  active: boolean;
  /** You have the mic (turned on with the mic button or M). */
  micOn: boolean;
  /** Your mic is actually sending: on, and in push-to-talk mode held. The "Mic on" light. */
  live: boolean;
  /** Push-to-talk mode, saved on this device. */
  pushToTalk: boolean;
  /** The talk control (T or the talk button) is held. */
  talkHeld: boolean;
  /** Waiting for the browser to give us the mic. */
  micAsking: boolean;
  /** Why the mic can't be used, as a friendly sentence, or null. */
  micProblem: string | null;
  /** Players talking right now (including you), by id. */
  speaking: ReadonlySet<string>;
  /** Players you muted just for yourself. */
  selfMuted: ReadonlySet<string>;
  /** Players voice couldn't connect to. */
  unreachable: ReadonlySet<string>;
  /** The browser won't play sound until the page is tapped. */
  needsTap: boolean;
}

/** How long to wait for the server's ICE servers before connecting with STUN only. */
const ICE_WAIT_MS = 4_000;
const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  video: false,
};
/** A connection that isn't up by then is reported as unreachable. Relayed ones take a little longer. */
const CONNECT_TIMEOUT_MS = 20_000;
/** ICE candidates are gathered for this long and sent together. */
const CANDIDATE_BATCH_MS = 150;
/** Setup messages are spaced at least this far apart, well under the server's message limit. */
const SIGNAL_SPACING_MS = 80;
/** How often the talking lights are checked. */
const LEVEL_EVERY_MS = 100;
/** Loudness (RMS, 0 to 1) that counts as talking, and how long the light stays on after. */
export const SPEAKING_LEVEL = 0.02;
export const SPEAKING_HOLD_MS = 400;

const DENIED = 'Your browser said no to the mic. You can still listen.';
const NO_MIC = 'We couldn’t find a mic. You can still listen.';
const INSECURE = 'Your mic only works on a secure (https) page. You can still listen.';
const HOST_MUTED = 'The host muted your mic.';

const supported = typeof RTCPeerConnection === 'function';

const PUSH_TO_TALK_KEY = 'laser-lobster-push-to-talk';
function loadPushToTalk(): boolean {
  try {
    return localStorage.getItem(PUSH_TO_TALK_KEY) === 'yes';
  } catch {
    return false;
  }
}

interface Peer {
  id: string;
  session: number;
  pc: RTCPeerConnection;
  transceiver: RTCRtpTransceiver | null;
  /** Remote candidates that came before the remote description. */
  waiting: RTCIceCandidateInit[];
  /** Our candidates waiting to be sent together. */
  outgoing: VoiceCandidate[];
  flushTimer: number;
  failTimer: number;
  audio: HTMLAudioElement | null;
  meter: Meter | null;
  /** It was connected once, so a failure now is a dropped connection. */
  connected: boolean;
  closed: boolean;
}

interface Meter {
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Float32Array<ArrayBuffer>;
  lastLoud: number;
}

let view: VoiceView = {
  supported, active: false, micOn: false, live: false, pushToTalk: loadPushToTalk(), talkHeld: false,
  micAsking: false, micProblem: null,
  speaking: new Set(), selfMuted: new Set(), unreachable: new Set(), needsTap: false,
};
const listeners = new Set<() => void>();
function update(patch: Partial<VoiceView>) {
  view = { ...view, ...patch };
  listeners.forEach((fn) => fn());
}

const peers = new Map<string, Peer>();
/** We told the server we have voice on, and haven't been reset since. */
let announced = false;
/** Our voice session, from the lobby, once the server has us. */
let mySession = 0;
let micStream: MediaStream | null = null;
let micMeter: Meter | null = null;
/** Set when the browser refused the mic: we don't ask again until the page reloads. */
let micDenied = false;
let audioContext: AudioContext | null = null;
let levelTimer = 0;
/** The lobby code voice was last used in, so leaving it forgets who you muted. */
let lobbyCode: string | null = null;

// --- STUN and TURN servers ---

/** The server's ICE servers for this time in voice, or null until they come. */
let iceServers: VoiceIceServer[] | null = null;
/** We gave up waiting for them, so connect with STUN only. */
let iceWaited = false;
const iceWaiters: (() => void)[] = [];

/**
 * Relay only, to check TURN works: type `localStorage.voiceRelay = '1'` in the console, then turn
 * voice off and on (or reload). Remove it with `localStorage.removeItem('voiceRelay')`.
 */
function relayOnly(): boolean {
  try {
    return localStorage.getItem('voiceRelay') === '1';
  } catch {
    return false;
  }
}

function rtcConfig(): RTCConfiguration {
  return {
    iceServers: (iceServers ?? VOICE_STUN_ONLY).map((s) => ({ ...s, urls: [...s.urls] })),
    iceTransportPolicy: relayOnly() ? 'relay' : 'all',
  };
}

/** Waits (a few seconds at most) for the server's ICE servers. */
function iceReady(): Promise<void> {
  if (iceServers || iceWaited) return Promise.resolve();
  return new Promise((resolve) => {
    iceWaiters.push(resolve);
    window.setTimeout(() => {
      iceWaited = true;
      resolve();
    }, ICE_WAIT_MS);
  });
}

/** New servers from the server: used by every connection, without dropping any. */
function receiveIce(servers: VoiceIceServer[]) {
  const clean = cleanIceServers(servers);
  iceServers = clean.length ? clean : null;
  for (const peer of peers.values()) {
    try {
      peer.pc.setConfiguration(rtcConfig());
    } catch { /* Keeps the servers it has. */ }
  }
  iceWaiters.splice(0).forEach((resolve) => resolve());
}

// --- Sending setup messages, spaced out ---

const outbox: { to: string; signal: VoiceSignal }[] = [];
let outboxTimer = 0;
function sendSignal(to: string, signal: VoiceSignal) {
  outbox.push({ to, signal });
  if (!outboxTimer) drainOutbox();
}
function drainOutbox() {
  const next = outbox.shift();
  if (!next) {
    outboxTimer = 0;
    return;
  }
  send({ type: 'voiceSignal', to: next.to, signal: next.signal });
  outboxTimer = window.setTimeout(drainOutbox, SIGNAL_SPACING_MS);
}

// --- Keeping in step with the lobby ---

function currentVoice(): { voice: LobbyVoice; you: string } | null {
  const { link, lobby, you } = getConnection();
  if (!supported || link !== 'on' || !lobby || !you || !lobby.voice?.on) return null;
  if (!lobby.players.some((p) => p.id === you)) return null;
  return { voice: lobby.voice, you };
}

function sync() {
  const { lobby } = getConnection();
  if ((lobby?.code ?? null) !== lobbyCode) {
    // A different lobby (or none): start clean, forgetting who you muted.
    lobbyCode = lobby?.code ?? null;
    stopAll();
    update({ selfMuted: new Set(), unreachable: new Set() });
  }
  const now = currentVoice();
  if (!now) return stopAll();
  const { voice, you } = now;
  const me = voice.players[you];
  if (!me) {
    // We've just turned up, or the server reset us (a reconnect): join, with the mic off.
    if (!announced) {
      stopAll();
      announced = true;
      send({ type: 'voiceMe', listening: true, mic: false });
    }
    return;
  }
  announced = true;
  if (me.session !== mySession) {
    closePeers();
    mySession = me.session;
  }
  if (!view.active) update({ active: true });
  ensureLevelTimer();

  if (voice.muted.includes(you) && micStream) {
    micOff();
    update({ micProblem: HOST_MUTED });
  } else if (!voice.muted.includes(you) && view.micProblem === HOST_MUTED) {
    update({ micProblem: null });
  }
  // Tell the server again if it doesn't have our mic right (such as after the host's mute ends).
  if (me.mic !== Boolean(micStream) && !voice.muted.includes(you)) {
    send({ type: 'voiceMe', listening: true, mic: Boolean(micStream) });
  }

  for (const [id, peer] of peers) {
    if (voice.players[id]?.session !== peer.session) closePeer(id);
  }
  for (const [id, them] of Object.entries(voice.players)) {
    // The player with the smaller id makes the offer, so two never cross.
    if (id === you || peers.has(id) || you > id) continue;
    makeOffer(id, them.session);
  }
  const unreachable = [...view.unreachable].filter((id) => peers.has(id));
  if (unreachable.length !== view.unreachable.size) update({ unreachable: new Set(unreachable) });
  applyMutes();
}

/** Silences anyone you muted for yourself, and anyone the host muted for everyone. */
function applyMutes() {
  const hostMuted = getConnection().lobby?.voice?.muted ?? [];
  for (const peer of peers.values()) {
    if (peer.audio) peer.audio.muted = view.selfMuted.has(peer.id) || hostMuted.includes(peer.id);
  }
}

/** Ends voice here: every connection closed and the mic released. */
function stopAll() {
  closePeers();
  micOff();
  announced = false;
  mySession = 0;
  // Turning voice on again gets new TURN logins.
  iceServers = null;
  iceWaited = false;
  outbox.length = 0;
  clearTimeout(outboxTimer);
  outboxTimer = 0;
  clearInterval(levelTimer);
  levelTimer = 0;
  setDucked(false);
  if (view.talkHeld) update({ talkHeld: false });
  if (view.active || view.speaking.size || view.needsTap || view.micProblem === HOST_MUTED) {
    update({ active: false, speaking: new Set(), needsTap: false, micProblem: view.micProblem === HOST_MUTED ? null : view.micProblem });
  }
}

// --- Connections ---

function newPeer(id: string, session: number): Peer {
  const pc = new RTCPeerConnection(rtcConfig());
  const peer: Peer = {
    id, session, pc, transceiver: null, waiting: [], outgoing: [], flushTimer: 0, failTimer: 0,
    audio: null, meter: null, connected: false, closed: false,
  };
  peers.set(id, peer);
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate || !candidate.candidate) return;
    const { sdpMid = null, sdpMLineIndex = null } = candidate;
    peer.outgoing.push({ candidate: candidate.candidate, sdpMid, sdpMLineIndex });
    if (!peer.flushTimer) peer.flushTimer = window.setTimeout(() => flushCandidates(peer), CANDIDATE_BATCH_MS);
  };
  pc.ontrack = ({ track, streams }) => {
    if (peer.closed || track.kind !== 'audio') return;
    hear(peer, streams[0] ?? new MediaStream([track]));
  };
  pc.onconnectionstatechange = () => {
    if (peer.closed) return;
    if (pc.connectionState === 'connected') {
      clearTimeout(peer.failTimer);
      peer.connected = true;
      if (view.unreachable.has(id)) update({ unreachable: without(view.unreachable, id) });
    } else if (pc.connectionState === 'failed') {
      if (peer.connected) dropped(peer);
      else unreachable(peer);
    }
  };
  peer.failTimer = window.setTimeout(() => {
    if (pc.connectionState !== 'connected') unreachable(peer);
  }, CONNECT_TIMEOUT_MS);
  return peer;
}

/** No way through, not even by the TURN relay. Say so, and leave the rest working. */
function unreachable(peer: Peer) {
  if (peer.closed || view.unreachable.has(peer.id)) return;
  update({ unreachable: new Set([...view.unreachable, peer.id]) });
}

/**
 * A connection that worked has dropped: it's set up again once by itself. The player who made the
 * first offer makes a new one, and the other waits for it. If the new one doesn't connect either,
 * it's reported as unreachable, with a "Try again" button.
 */
function dropped(peer: Peer) {
  const now = currentVoice();
  if (!now || peer.closed) return;
  if (now.you < peer.id) {
    closePeer(peer.id);
    void makeOffer(peer.id, peer.session);
  } else {
    clearTimeout(peer.failTimer);
    peer.failTimer = window.setTimeout(() => unreachable(peer), CONNECT_TIMEOUT_MS);
  }
}

/** The "Try again" button for a player voice couldn't reach: starts the connection over. */
export function retryVoice(id: string): void {
  const now = currentVoice();
  const them = now?.voice.players[id];
  if (!now || !them || !mySession) return;
  if (view.unreachable.has(id)) update({ unreachable: without(view.unreachable, id) });
  closePeer(id);
  void makeOffer(id, them.session);
}

function flushCandidates(peer: Peer) {
  peer.flushTimer = 0;
  if (peer.closed) return;
  while (peer.outgoing.length) {
    const candidates = peer.outgoing.splice(0, 10);
    sendSignal(peer.id, { session: mySession, toSession: peer.session, candidates });
  }
}

async function makeOffer(id: string, session: number) {
  const peer = newPeer(id, session);
  try {
    await iceReady();
    if (peer.closed) return;
    peer.transceiver = peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
    await peer.transceiver.sender.replaceTrack(micTrack());
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    if (peer.closed) return;
    sendSignal(id, { session: mySession, toSession: session, description: { type: 'offer', sdp: offer.sdp ?? '' } });
  } catch {
    unreachable(peer);
  }
}

async function receiveSignal(from: string, signal: VoiceSignal) {
  const now = currentVoice();
  if (!now || !mySession || signal.toSession !== mySession) return;
  const session = now.voice.players[from]?.session;
  if (session === undefined || session !== signal.session) return;
  let peer = peers.get(from);
  if (peer && peer.session !== session) {
    closePeer(from);
    peer = undefined;
  }
  try {
    if (signal.description?.type === 'offer') {
      // Both of us started over at once (a "Try again"): the player with the smaller id keeps
      // their own offer and ignores this one, and the other answers it.
      if (peer && now.you < from && peer.pc.signalingState === 'have-local-offer') return;
      if (peer) closePeer(from); // They started over.
      peer = newPeer(from, session);
      await iceReady();
      if (peer.closed) return;
      await peer.pc.setRemoteDescription(signal.description);
      peer.transceiver = peer.pc.getTransceivers().find((t) => t.receiver.track.kind === 'audio') ?? null;
      if (peer.transceiver) {
        peer.transceiver.direction = 'sendrecv';
        await peer.transceiver.sender.replaceTrack(micTrack());
      }
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      if (peer.closed) return;
      sendSignal(from, { session: mySession, toSession: session, description: { type: 'answer', sdp: answer.sdp ?? '' } });
      await addWaiting(peer);
    } else if (signal.description?.type === 'answer') {
      if (!peer || peer.pc.signalingState !== 'have-local-offer') return;
      await peer.pc.setRemoteDescription(signal.description);
      await addWaiting(peer);
    }
    if (signal.candidates && peer && !peer.closed) {
      if (peer.pc.remoteDescription) {
        for (const c of signal.candidates) await peer.pc.addIceCandidate(c).catch(() => {});
      } else {
        peer.waiting.push(...signal.candidates);
      }
    }
  } catch {
    if (peer) unreachable(peer);
  }
}

async function addWaiting(peer: Peer) {
  const waiting = peer.waiting.splice(0);
  for (const c of waiting) await peer.pc.addIceCandidate(c).catch(() => {});
}

function closePeer(id: string) {
  const peer = peers.get(id);
  if (!peer) return;
  peer.closed = true;
  peers.delete(id);
  clearTimeout(peer.flushTimer);
  clearTimeout(peer.failTimer);
  peer.pc.onicecandidate = null;
  peer.pc.ontrack = null;
  peer.pc.onconnectionstatechange = null;
  peer.pc.close();
  if (peer.audio) {
    peer.audio.pause();
    peer.audio.srcObject = null;
  }
  peer.meter?.source.disconnect();
}

function closePeers() {
  for (const id of [...peers.keys()]) closePeer(id);
}

// --- Hearing others ---

function context(): AudioContext | null {
  if (!audioContext) {
    try {
      audioContext = new AudioContext();
    } catch {
      return null;
    }
  }
  return audioContext;
}

function meterFor(stream: MediaStream): Meter | null {
  const ctx = context();
  if (!ctx) return null;
  try {
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser); // Only measured, never played through here.
    return { source, analyser, data: new Float32Array(analyser.fftSize), lastLoud: 0 };
  } catch {
    return null;
  }
}

function hear(peer: Peer, stream: MediaStream) {
  if (!peer.audio) {
    peer.audio = new Audio();
    peer.audio.autoplay = true;
  }
  peer.audio.srcObject = stream;
  peer.meter?.source.disconnect();
  peer.meter = meterFor(stream);
  applyMutes();
  playAll();
}

/** Starts the sound. Browsers may want a tap on the page first; then we ask for one. */
function playAll() {
  void audioContext?.resume().catch(() => {});
  for (const peer of peers.values()) {
    peer.audio?.play().then(
      () => view.needsTap && [...peers.values()].every((p) => !p.audio?.paused) && update({ needsTap: false }),
      () => !view.needsTap && update({ needsTap: true }),
    );
  }
}

function isLoud(meter: Meter, now: number): boolean {
  meter.analyser.getFloatTimeDomainData(meter.data);
  let sum = 0;
  for (const v of meter.data) sum += v * v;
  if (Math.sqrt(sum / meter.data.length) >= SPEAKING_LEVEL) meter.lastLoud = now;
  return now - meter.lastLoud < SPEAKING_HOLD_MS;
}

function ensureLevelTimer() {
  if (levelTimer) return;
  levelTimer = window.setInterval(() => {
    const now = performance.now();
    const speaking = new Set<string>();
    for (const peer of peers.values()) if (peer.meter && isLoud(peer.meter, now)) speaking.add(peer.id);
    const you = getConnection().you;
    if (micMeter && you && isLoud(micMeter, now)) speaking.add(you);
    if (speaking.size !== view.speaking.size || [...speaking].some((id) => !view.speaking.has(id))) {
      update({ speaking });
    }
    setDucked(othersTalking(speaking, you, view.selfMuted, getConnection().lobby?.voice?.muted ?? []));
  }, LEVEL_EVERY_MS);
}

// --- Your mic ---

const micTrack = () => micStream?.getAudioTracks()[0] ?? null;

function setMicTrack() {
  const track = micTrack();
  for (const peer of peers.values()) void peer.transceiver?.sender.replaceTrack(track).catch(() => {});
}

/** Switches the mic's track on or off for push-to-talk, and sets the "Mic on" light. */
function applyLive() {
  const live = micLive(Boolean(micStream), view.pushToTalk, view.talkHeld);
  micStream?.getAudioTracks().forEach((t) => { t.enabled = live; });
  if (live !== view.live) update({ live });
}

function micOff() {
  if (!micStream) {
    if (view.micOn || view.live) update({ micOn: false, live: false });
    return;
  }
  // Stopping every track releases the mic, so the browser's mic light goes off.
  micStream.getTracks().forEach((t) => t.stop());
  micStream = null;
  micMeter?.source.disconnect();
  micMeter = null;
  setMicTrack();
  update({ micOn: false, live: false });
}

/** The mic button and M: turns your mic on (asking the browser the first time) or off. */
export async function toggleMic(): Promise<void> {
  const now = currentVoice();
  if (!now || !now.voice.players[now.you] || view.micAsking) return;
  if (micStream) {
    micOff();
    send({ type: 'voiceMe', listening: true, mic: false });
    return;
  }
  await micOn();
}

/** Gets the mic from the browser (asking the first time) and starts sending it. */
async function micOn(): Promise<void> {
  const now = currentVoice();
  if (!now || !now.voice.players[now.you] || view.micAsking || micStream) return;
  if (now.voice.muted.includes(now.you)) return update({ micProblem: HOST_MUTED });
  // After a refusal we don't keep asking; the message just shows again.
  if (micDenied) return update({ micProblem: DENIED });
  if (!navigator.mediaDevices?.getUserMedia) return update({ micProblem: INSECURE });
  update({ micAsking: true, micProblem: null });
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') micDenied = true;
    return update({ micAsking: false, micProblem: micDenied ? DENIED : NO_MIC });
  }
  update({ micAsking: false });
  const still = currentVoice();
  // Things may have changed while the browser asked: voice off, or the host muted us.
  if (!still || !still.voice.players[still.you] || still.voice.muted.includes(still.you)) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  micStream = stream;
  micMeter = meterFor(stream);
  applyLive(); // In push-to-talk mode it stays silent until the talk control is held.
  setMicTrack();
  playAll(); // The tap that turned the mic on also lets sound play.
  update({ micOn: true });
  send({ type: 'voiceMe', listening: true, mic: true });
}

/** The 🔇 button by a player's name: mutes them just for you, or unmutes. */
export function toggleSelfMute(id: string): void {
  const selfMuted = new Set(view.selfMuted);
  if (selfMuted.has(id)) selfMuted.delete(id);
  else selfMuted.add(id);
  update({ selfMuted });
  applyMutes();
}

/** The push-to-talk switch in the lobby's voice settings, remembered on this device. */
export function setPushToTalk(on: boolean): void {
  try {
    localStorage.setItem(PUSH_TO_TALK_KEY, on ? 'yes' : 'no');
  } catch { /* Storage is blocked; the choice just won't be remembered. */ }
  update({ pushToTalk: on, talkHeld: false });
  applyLive();
}

/**
 * Holding T or the talk button (push-to-talk mode only). Holding it with the mic off turns the
 * mic on first, asking the browser if it hasn't yet.
 */
export function holdTalk(held: boolean): void {
  if (held && !view.pushToTalk) return;
  if (held === view.talkHeld) return;
  update({ talkHeld: held });
  applyLive();
  if (held && !micStream && view.active) void micOn();
}

export const clearMicProblem = () => update({ micProblem: null });

function without(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  next.delete(id);
  return next;
}

/** Calls `fn` whenever anything in the voice view changes. Returns a stop function. */
export function subscribeVoice(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const getVoice = (): VoiceView => view;

export function useVoice(): VoiceView {
  return useSyncExternalStore(subscribeVoice, getVoice);
}

// Any tap or key lets the browser play sound, if it was waiting for one.
for (const type of ['pointerdown', 'keydown'] as const) {
  addEventListener(type, () => {
    if (view.needsTap || audioContext?.state === 'suspended') playAll();
  }, { capture: true });
}
addEventListener('pagehide', () => stopAll());
// Switching to another window mid-hold would miss the key coming up: let go of the talk control.
addEventListener('blur', () => holdTalk(false));

if (supported) {
  subscribeConnection(sync);
  onVoiceSignal((from, signal) => void receiveSignal(from, signal));
  onVoiceIce(receiveIce);
  sync();
}
