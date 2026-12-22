import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { weirdness } from './deal.ts';
import { createEffects } from './effects.ts';
import type { Mood } from './faces.ts';
import { createGrandma } from './grandma.ts';
import { createHand, createShadow } from './hand.ts';
import { iconFor } from './icons.ts';
import { fits, ITEMS, KINDS, TRAITS } from './items.ts';
import type { ItemKind, Trait } from './items.ts';
import { createJunkBox } from './junkModels.ts';
import type { JunkModel } from './junkModels.ts';
import { createItem, createLabel, createRing, disposeAll, drawPictures, sizeLabel } from './models.ts';
import type { ItemModel } from './models.ts';
import { createMusic } from './music.ts';
import { angleTo, clamp, groundAt, slopeAt } from './purse.ts';
import { Self } from './self.ts';
import { handsOf, TICK_MS } from './shared.ts';
import type { Action, EventKind, HandView, JunkView, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { isIn, needsGround } from './tricks.ts';
import {
  BLAST_REACH, CLUE_TIMES, DROP_SECONDS, EARLY_PRESS, EVENTS, GULP_REACH, HAND_REACH, ITEM_STATS, JINGLE_REACH, JOLT_EVERY, LIFT_SECONDS, RING_REACH,
  SHADOW_SECONDS, SHOO_REACH, SHOVE_WAIT, SPLASH_REACH, STINK_SIZE, TOSS_LEFT, TRICK_STATS,
} from './tuning.ts';
import { createView } from './view.ts';
import { createPuffs, createWorld } from './world.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** How long the controls are explained for in the first round, in seconds. */
const HELP_SECONDS = 6;
/** How long a "+3" floats for, in seconds. */
const POINTS_LAST = 1.3;
/** How long the words stay up once an odd event has started, in seconds. */
const NEWS_SECONDS = 1.8;

/** Where something is drawn, and how far it's gone. */
interface Pose { x: number; y: number; z: number; yaw: number; gone: number }

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** The rings that spread out from some tricks, and how big they get. */
const BURSTS: Partial<Record<ItemKind, { size: number; color: string }>> = {
  mint: { size: BLAST_REACH, color: '#c4fff0' }, keys: { size: JINGLE_REACH, color: '#ffe14d' }, button: { size: 1.4, color: '#ff9ccf' },
  hairpin: { size: 1.4, color: '#d5deee' }, coupon: { size: 1.2, color: '#ffb3d6' }, tissues: { size: 1.2, color: '#ffffff' },
  goldfish: { size: SPLASH_REACH, color: '#8fdcff' }, grandpa: { size: SHOO_REACH, color: '#ffffff' }, purse: { size: GULP_REACH, color: '#ff8cc6' },
  sandwich: { size: STINK_SIZE, color: '#b6e04a' }, dentures: { size: 1.2, color: '#ffffff' }, phone: { size: RING_REACH, color: '#ffe14d' },
};
/** And the ones that spread out again and again while a trick is on: how big, their color, and how often. */
const TRAILS: Partial<Record<ItemKind, { size: number; color: string; every: number }>> = {
  coin: { size: 0.6, color: '#ffd84a', every: 0.12 }, lipstick: { size: 0.6, color: '#ff8cc6', every: 0.12 }, gum: { size: 1.1, color: '#ff8cc6', every: 0.12 },
  dentures: { size: 0.8, color: '#ffffff', every: 0.15 }, phone: { size: RING_REACH, color: '#ffe14d', every: 0.4 }, grandpa: { size: SHOO_REACH, color: '#ffffff', every: 0.45 },
};

/** What Grandma says before each odd event, and what to do about it. */
const EVENT_WORDS: Record<EventKind, { warn: string; on: string; help: string }> = {
  shake: { warn: '“I’ll give it a good shake!”', on: 'Shake, shake, shake!', help: 'Hold on tight! Everyone gets thrown about.' },
  hands: { warn: '“I’ll use both hands!”', on: 'Two hands!', help: 'Two hands this time! Watch for both shadows.' },
  dark: { warn: '“I’ll just shut it a moment…”', on: 'Lights out!', help: 'It’s about to go dark! Remember where everything is.' },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);

/** One player: whichever item they are, with their ring and name. */
function createActor(player: Player, isMe: boolean, scene: THREE.Scene) {
  const group = new THREE.Group();
  const label = createLabel(isMe ? 'You' : player.name, player.color);
  const ring = createRing(player.color, isMe);
  group.add(label);
  scene.add(group, ring);
  /** Over someone who's frozen, and someone who can't think for the ringing. */
  const [frozenBadge, deafBadge] = [createLabel('!', '#ffe14d'), createLabel('♪', '#ffa34d')];
  for (const badge of [frozenBadge, deafBadge]) {
    badge.visible = false;
    badge.position.y = 2.6;
    group.add(badge);
  }
  const items: Partial<Record<ItemKind, ItemModel>> = {};
  let kind: ItemKind | null = null;
  let last: Pose | null = null;
  let pace = 0;
  let lunge = 0;
  const slope = new THREE.Vector3();
  return {
    label,
    badges: [frozenBadge, deafBadge],
    /** What's been shown already, so each thing is only shown once. */
    seen: null as { shoves: number; shoved: number; tricks: number; score: number } | null,
    /** When it last left a puff behind, while its trick is on. */
    puffedAt: 0,
    /** Where they were let go of, while they're flying out. */
    tossedFrom: null as THREE.Vector3 | null,
    /** Where they stood when the hand closed. */
    caughtAt: null as THREE.Vector3 | null,
    lunge() { lunge = 1; },
    show(at: Pose, now: ItemKind, dt: number, time: number, loose: { spin: number } | null, p: { dizzy: boolean; frozen: boolean; deaf: boolean; trick: number; holds: string | null }, mood: Mood, hidden: { item: boolean; name: boolean }, turn: number) {
      if (now !== kind) {
        if (kind) items[kind]!.group.visible = false;
        kind = now;
        if (!items[now]) {
          items[now] = createItem(now);
          group.add(items[now].group);
        }
        items[now].group.visible = true;
      }
      const item = items[now]!;
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = { ...at };
      const speed = clamp(moved / Math.max(dt, 0.001) / ITEM_STATS[now].speed, 0, 1);
      pace += (speed - pace) * (1 - Math.exp(-10 * dt));
      lunge = Math.max(0, lunge - dt * 4.5);
      const thrust = Math.sin(lunge * Math.PI) * 0.45;
      group.visible = true;
      group.position.set(at.x, at.y, at.z);
      item.group.position.set(Math.sin(at.yaw) * thrust, 0, Math.cos(at.yaw) * thrust);
      item.group.rotation.set(loose ? loose.spin : 0, 0, loose ? loose.spin * 0.6 : p.dizzy ? Math.sin(time * 28) * 0.22 : p.frozen ? Math.sin(time * 60) * 0.05 : 0);
      item.group.visible = !hidden.item;
      item.pose(at.yaw, { gone: at.gone, pace: loose ? 0 : pace, time, turn, trick: p.trick > 0 && !loose, full: p.holds !== null }, mood);
      // Swallowed, your name goes over the purse's.
      label.position.y = hidden.item && !hidden.name ? 2.6 : 1.95;
      label.visible = !hidden.name;
      frozenBadge.visible = p.frozen && !hidden.name;
      deafBadge.visible = p.deaf && !p.frozen && !hidden.name;
      // The ring stays on the floor under a hop, and leans with the slope.
      ring.visible = !loose && !hidden.item;
      const ground = groundAt(at.x, at.z);
      ring.position.set(at.x, ground, at.z);
      const [sx, sz] = slopeAt(at.x, at.z);
      ring.quaternion.setFromUnitVectors(UP, slope.set(-sx, 1, -sz).normalize());
      ring.scale.setScalar(1 - clamp((at.y - ground) * 0.18, 0, 0.35));
    },
    hide() {
      group.visible = ring.visible = false;
      last = null;
    },
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, alpha: true, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1.25 : 2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);
    renderer.setClearColor(0x000000, 0);
    const pictures = drawPictures(renderer, KINDS);

    const wrap = el('gp', root);
    renderer.domElement.className = 'gp-canvas';
    wrap.append(renderer.domElement);
    // Pitch black but for a little round you, while she's shut the purse.
    const night = el('gp-dark', wrap);

    // --- Words and buttons on top ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const top = el('gp-top', wrap);
    const chipList = el('gp-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`gp-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('gp-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('gp-chip-score', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('gp-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, score, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const side = el('gp-side', top);
    const clockLabel = el('gp-clock', side);
    const roundLabel = el('gp-round', side);

    // Grandma's speech bubble: her three clues, which stay up, and what she just said about her catch.
    const speech = el('gp-speech', wrap);
    const face = el('gp-face', speech, 'span');
    face.textContent = '👵';
    face.setAttribute('role', 'img');
    face.setAttribute('aria-label', 'Grandma');
    const bubble = el('gp-bubble', speech);
    const clueSlots = CLUE_TIMES.map(() => el('gp-clue', bubble));
    const says = el('gp-says', speech);
    const odd = el('gp-odd', speech);
    speech.setAttribute('role', 'status');

    const banner = el('gp-banner', wrap);
    banner.setAttribute('role', 'status');
    /** What you are, big, before each round. */
    const intro = el('gp-intro', wrap);
    const introRound = el('gp-intro-round', intro);
    const introPicture = el('gp-intro-picture', intro, 'img') as HTMLImageElement;
    introPicture.alt = '';
    const introName = el('gp-intro-name', intro);
    const introMoves = el('gp-intro-moves', intro);
    const introTrick = el('gp-intro-trick', intro);
    const introTraits = el('gp-intro-traits', intro);
    const introHow = el('gp-intro-how', intro);

    const board = el('gp-board', wrap);
    const boardTitle = el('gp-board-title', board);
    const boardNote = el('gp-board-note', board);
    const boardList = el('gp-board-list', board, 'ol');

    // Your card, always on screen.
    const card = el('gp-card', wrap);
    const cardPicture = el('gp-card-picture', card, 'img') as HTMLImageElement;
    cardPicture.alt = '';
    const cardWords = el('gp-card-words', card);
    const cardName = el('gp-card-name', cardWords);
    const cardTraits = el('gp-card-traits', cardWords);
    const cardVerdict = el('gp-card-verdict', cardWords);
    // Your trick, with its wait draining away.
    const cardTrick = el('gp-card-trick', card);
    const cardTrickIcon = el('gp-card-trick-icon', cardTrick, 'span');
    const cardTrickName = el('gp-card-trick-name', cardTrick, 'span');
    const cardTrickWait = el('gp-card-trick-wait', cardTrick, 'span');

    const help = el('gp-help', wrap);
    const buttons = el('gp-buttons', wrap);
    function createButton(name: string, key: string, press: () => void): HTMLButtonElement {
      const button = el(`gp-button is-${name.toLowerCase()}`, buttons, 'button') as HTMLButtonElement;
      el('gp-label', button, 'span').textContent = name;
      el('gp-key', button, 'span').textContent = key;
      // Act on touch, not on release, and leave the keyboard with the game.
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        press();
      });
      button.addEventListener('mousedown', (e) => e.preventDefault());
      button.addEventListener('click', (e) => { if (e.detail === 0) press(); });
      return button;
    }
    const trickButton = createButton('Trick', 'E', () => askTrick());
    const trickIcon = el('gp-trick-icon', trickButton, 'span');
    trickIcon.setAttribute('aria-hidden', 'true');
    trickButton.prepend(trickIcon);
    const hopButton = createButton('Hop', 'Space', () => askHop());
    const shoveButton = createButton('Shove', 'F', () => askShove());

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
    const stillness = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let slack: Pose = { x: 0, y: 0, z: 0, yaw: 0, gone: 0 };
    let lastShown: Pose | null = null;
    /** Stuck to someone's gum, or in someone's purse. We're drawn where the server says, like everyone else, since we're not the one steering. */
    let carried = false;
    let swallowed = false;

    const mine = () => latest?.players.find((p) => p.id === me);

    // --- The scene. It's built once we know which way to look in. ---

    const scene = new THREE.Scene();
    let stage: { view: ReturnType<typeof createView>; world: ReturnType<typeof createWorld>; hands: ReturnType<typeof createHand>[]; grandma: ReturnType<typeof createGrandma>; puffs: ReturnType<typeof createPuffs>; effects: ReturnType<typeof createEffects>; junkBox: ReturnType<typeof createJunkBox> } | null = null;
    const actors = new Map(players.map((p) => [p.id, createActor(p, p.id === me, scene)]));
    const junk = new Map<number, JunkModel>();
    /** The points floating up from people who just scored. */
    let points: { label: THREE.Sprite; age: number }[] = [];

    function setStage(state: State) {
      const shadow = createShadow();
      stage = { view: createView(state.view), world: createWorld(scene, state.view, shadow), hands: [createHand(scene, shadow, 0), createHand(scene, shadow, 1)], grandma: createGrandma(scene), puffs: createPuffs(scene), effects: createEffects(scene, shadow, me), junkBox: createJunkBox(scene, shadow) };
      resize();
    }

    // --- Your own hop, shove and trick, shown straight away ---

    let hopAsked = -Infinity;
    let shoveAsked = -Infinity;
    let shoveReadyAt = 0;
    let trickAsked = -Infinity;
    let trickReadyAt = 0;
    let trickSent = -Infinity;
    const askHop = () => { hopAsked = performance.now(); };
    const askShove = () => { shoveAsked = performance.now(); };
    const askTrick = () => { trickAsked = performance.now(); };

    function canAct(): boolean {
      const p = mine();
      return latest?.phase === 'play' && !!self && p?.status === 'in' && !p.dizzy && !p.frozen && !swallowed;
    }
    /** Nothing's left to peek at once the last reach has begun. */
    const isUseless = (state: State, p: PlayerView) => p.kind === 'glasses' && state.reaches <= (state.hand ? 1 : 0);

    /** A press a moment too early waits its turn. */
    function useButtons(p: PlayerView, move: [number, number], now: number) {
      if (!canAct() || !self || !stage || !latest) return;
      if (now - hopAsked <= EARLY_PRESS * 1000 && self.canHop) {
        hopAsked = -Infinity;
        send({ hop: true });
        self.hop(p.kind);
        sounds.play('hop');
        stage.puffs.add(self.body, 1);
      }
      if (now - shoveAsked <= EARLY_PRESS * 1000 && now >= shoveReadyAt && !p.deaf) {
        shoveAsked = -Infinity;
        shoveReadyAt = now + SHOVE_WAIT * 1000;
        send({ shove: playback(now) });
        actors.get(me)?.lunge();
      }
      if (now - trickAsked <= EARLY_PRESS * 1000 && now >= trickReadyAt && !p.deaf && (!needsGround(p.kind) || self.canHop) && !isUseless(latest, p)) {
        trickAsked = -Infinity;
        trickReadyAt = now + TRICK_STATS[p.kind].wait * 1000;
        trickSent = now;
        send({ trick: playback(now) });
        self.trick(p.kind, move, now);
        sounds.play(`trick-${p.kind}`);
        showTrick(p.kind, self.body);
      }
    }

    function showTrick(kind: ItemKind, at: { x: number; y: number; z: number }) {
      const burst = BURSTS[kind];
      if (burst) stage?.puffs.add(at, burst.size, burst.color);
    }

    const controls = createControls(wrap, el('gp-stick', wrap), askHop, askShove, askTrick);

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (latest?.phase !== 'play') return;
      const changed = Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const moving = move[0] !== 0 || move[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
      sent = move;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Working out where things are right now ---

    /** The two states either side of `when`. Past the newest, carry on in a straight line for up to a tick. */
    function around(when: number) {
      let i = history.findIndex((h) => h.at >= when);
      if (i === -1) i = history.length - 1;
      const b = history[i]!;
      const a = history[i - 1] ?? b;
      const gap = b.at - a.at;
      return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + TICK_MS / gap) : 1 };
    }

    /** Someone else, as they were at that moment. */
    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView): Pose {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // A new round is a sudden jump that a straight line would overshoot.
      const t = Math.hypot(b.x - a.x, b.z - a.z) < 2 ? moment.t : 1;
      const [x, z] = [mix(a.x, b.x, t), mix(a.z, b.z, t)];
      return { x, z, y: Math.max(groundAt(x, z), mix(a.y, b.y, t)), yaw: a.yaw + angleTo(a.yaw, b.yaw) * t, gone: mix(a.gone, b.gone, t) };
    }

    /** A loose piece of junk, as it was at that moment. */
    function junkAt(n: number, moment: ReturnType<typeof around>, now: JunkView): { x: number; y: number; z: number; yaw: number } {
      const b = moment.b.junk.find((j) => j.n === n) ?? now;
      const a = moment.a.junk.find((j) => j.n === n) ?? b;
      const t = Math.hypot(b.x - a.x, b.z - a.z) < 2 ? moment.t : 1;
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), yaw: a.yaw + angleTo(a.yaw, b.yaw) * t };
    }

    /**
     * The hand, right now rather than slightly in the past, since dodging it is what counts. Once its shadow
     * shows, where and when it comes down never changes.
     */
    function handNow(state: State, hand: HandView | null, now: number): HandView | null {
      if (!hand) return null;
      const { stage: step, left } = hand;
      const since = clamp((now - offset - state.at) / 1000, 0, 0.5);
      if (step === 'shadow' && left < since) return { ...hand, stage: 'drop', left: Math.max(0, DROP_SECONDS - (since - left)) };
      return { ...hand, left: Math.max(0, left - since) };
    }

    /** Whether you fit the clues so far, for sure either way, or null while it could go either way. */
    function verdict(state: State, p: PlayerView): boolean | null {
      if (!fits(p.kind, state.clues)) return false;
      return state.clues.length === CLUE_TIMES.length ? true : null;
    }

    /** How close the hand is to closing, from 0 to 1, for the music. */
    const closeness = (reach: HandView | null) => (!reach || reach.stage === 'lift' ? 0
      : reach.stage === 'drop' ? 1 : clamp(0.3 + 0.7 * (1 - reach.left / SHADOW_SECONDS), 0, 1));

    /** Everything rattles as she shakes the purse, and trembles a bit just before. */
    function shaking(state: State, now: number): number {
      if (stillness || state.event?.kind !== 'shake') return 0;
      const { stage: step, left } = state.event;
      const time = now / 1000;
      if (step === 'warn') return Math.sin(time * 45) * 0.03;
      const since = Math.max(0, EVENTS.shake.lasts - left + clamp((now - offset - state.at) / 1000, 0, 0.5)) % JOLT_EVERY;
      return Math.sin(since * 34) * Math.exp(-since * 5) * 0.4;
    }

    /** How an item feels. It says nothing about whether it fits. */
    function moodOf(p: PlayerView, at: Pose, reaches: readonly (HandView | null)[], state: State): Mood {
      if (p.status === 'held') return reaches.find((r) => r?.caught === p.id)?.right ? 'happy' : 'sad';
      if (state.phase !== 'play') return 'calm';
      if (p.dizzy) return 'dizzy';
      const under = reaches.some((r) => r && r.stage !== 'lift' && Math.hypot(r.x - at.x, r.z - at.z) < HAND_REACH);
      if (p.frozen || p.deaf || under || state.event?.stage === 'on') return 'scared';
      return p.trick > 0 ? 'happy' : 'calm';
    }

    function floatUp(text: string, color: string, at: Pose) {
      const label = createLabel(text, color);
      label.position.set(at.x, at.y + 2.4, at.z);
      scene.add(label);
      points.push({ label, age: 0 });
    }
    function movePoints(dt: number) {
      if (!stage) return;
      const size = stage.view.label(touch ? 28 : 38, wrap.clientHeight);
      points = points.filter((p) => {
        p.age += dt;
        p.label.position.y += dt * 1.4;
        sizeLabel(p.label, size * (1 + Math.max(0, 0.2 - p.age) * 3));
        p.label.material.opacity = clamp((POINTS_LAST - p.age) * 3, 0, 1);
        if (p.age < POINTS_LAST) return true;
        scene.remove(p.label);
        p.label.material.map?.dispose();
        p.label.material.dispose();
        return false;
      });
    }

    // --- Every frame ---

    let lastFrame = performance.now();
    let wasCarried = false;
    const eye = new THREE.Vector3();
    let slowness = 0;
    /** Draws fewer pixels if this device can't keep up. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 38 ? dt : -dt), 0, 3);
      if (slowness < 3 || sharpness <= 0.6) return;
      slowness = 0;
      sharpness = Math.max(0.6, sharpness * 0.75);
      renderer.setPixelRatio(sharpness);
    }

    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      controls.poll();
      const me_ = mine();
      if (!latest || !me_ || !stage) return;
      if (elapsed < 0.5) easeOff(elapsed);
      const state = latest;
      const { view, hands, grandma, puffs, effects, junkBox } = stage;
      const time = now / 1000;

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      const move: [number, number] = state.phase === 'play' && me_.status === 'in' ? view.ground(controls.stick) : [0, 0];
      sendMove(move, now);
      useButtons(me_, move, now);
      if (self && !carried && state.phase === 'play' && me_.status === 'in') {
        // Catch up in small steps, so a slow device still hits the same ledges.
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(move, Math.min(0.05, left), now, me_, state.zones);
      }
      const target: Pose = carried ? friendAt(me, moment, me_) : self?.body ?? me_;
      if (carried !== wasCarried && lastShown) {
        slack = {
          x: lastShown.x - target.x, y: lastShown.y - target.y, z: lastShown.z - target.z, yaw: angleTo(target.yaw, lastShown.yaw), gone: lastShown.gone - target.gone,
        };
      }
      wasCarried = carried;
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, y: slack.y * fade, z: slack.z * fade, yaw: slack.yaw * fade, gone: slack.gone * fade };
      const shown: Pose = {
        x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw, gone: target.gone + slack.gone,
        y: Math.max(target.y + slack.y, groundAt(target.x + slack.x, target.z + slack.z)),
      };
      lastShown = shown;

      const reaches = [handNow(state, state.hand, now), handNow(state, state.other, now)];
      const sure = me_.status === 'in' ? verdict(state, me_) : null;
      const holds = reaches.map((r, i) => hands[i]!.show(r, r?.left ?? 0, view.turn, sure === null ? '#ffffff' : sure ? '#86ff5e' : '#ff5340', time));
      const shut = state.event?.kind === 'dark' && state.event.stage === 'on';
      music.update(state.phase !== 'over', state.phase === 'play' ? closeness(reaches[0]!) : 0, weirdness(state.round, state.rounds), shut, dt);
      const rattle = shaking(state, now);
      scene.position.set(Math.cos(view.turn) * rattle, Math.abs(rattle) * 0.4, -Math.sin(view.turn) * rattle);
      // She has a good look between rounds, and is gone before the next one starts.
      grandma.show(state.phase === 'scores' || state.phase === 'over', view.camera, view.turn, eyesAt, time, dt);

      /** Where everyone's drawn, for whatever is on them or stuck to them. */
      const spots = new Map<string, Pose>();
      const covered = new Set(state.junk.map((j) => j.on));
      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        if (!p || p.status === 'picked' || p.status === 'tossed') {
          actor.hide();
          actor.tossedFrom = actor.caughtAt = null;
          if (p) actor.seen = { shoves: p.shoves, shoved: p.shoved, tricks: p.tricks, score: p.score };
          continue;
        }
        const at = id === me ? shown : friendAt(id, moment, p);
        let loose: { spin: number } | null = null;
        const which = p.status === 'held' ? reaches.findIndex((r) => r?.caught === id) : -1;
        const [reach, hold] = [reaches[which], holds[which]];
        if (reach?.stage === 'lift' && hold) {
          actor.caughtAt ??= new THREE.Vector3(at.x, at.y, at.z);
          const spot = actor.caughtAt.clone().lerp(hold, clamp((LIFT_SECONDS - reach.left) / 0.2, 0, 1));
          loose = { spin: reach.right ? Math.sin(time * 12) * 0.2 : 0 };
          if (!reach.right && reach.left <= TOSS_LEFT) {
            // Flung out over the nearer side.
            actor.tossedFrom ??= spot.clone();
            const t = TOSS_LEFT - reach.left;
            const out = new THREE.Vector3((view.turn ? -actor.tossedFrom.z : actor.tossedFrom.x) < 0 ? -12 : 12, 0, 1).applyAxisAngle(UP, view.turn);
            spot.copy(actor.tossedFrom).addScaledVector(out, t);
            spot.y += 8 * t - 12 * t * t;
            loose = { spin: t * 13 };
          }
          at.x = spot.x;
          at.y = spot.y;
          at.z = spot.z;
        } else {
          actor.tossedFrom = actor.caughtAt = null;
        }
        spots.set(id, at);
        const under = id !== me && covered.has(id);
        const inside = state.players.some((o) => o.holds === id);
        actor.show(at, p.kind, dt, time, loose, p, moodOf(p, at, reaches, state), {
          item: under || inside, name: under || (id !== me && (inside || isIn(state.zones, 'cloud', me, at))),
        }, view.turn);
        if (actor.seen) {
          if (p.shoves > actor.seen.shoves && id !== me) actor.lunge();
          if (p.shoved > actor.seen.shoved) puffs.add({ x: at.x, y: at.y + 0.4, z: at.z }, 2, '#ffe14d');
          if (p.tricks > actor.seen.tricks && id !== me) showTrick(p.kind, at);
          const trail = p.trick > 0 && !p.pulls ? TRAILS[p.kind] : undefined;
          if (trail && time - actor.puffedAt > trail.every) {
            actor.puffedAt = time;
            puffs.add(at, trail.size, trail.color);
          }
          const scored = p.score - actor.seen.score;
          if (scored > 0) floatUp(`+${scored}`, infoOf.get(id)?.color ?? '#fff', at);
        }
        actor.seen = { shoves: p.shoves, shoved: p.shoved, tricks: p.tricks, score: p.score };
      }

      for (const [n, model] of junk) {
        if (state.junk.some((j) => j.n === n)) continue;
        model.remove();
        junk.delete(n);
      }
      for (const j of state.junk) {
        let model = junk.get(j.n);
        if (!model) junk.set(j.n, model = junkBox.create(j.kind));
        const on = j.on ? spots.get(j.on) : undefined;
        const rider = on && state.players.find((p) => p.id === j.on);
        model.show(on ?? junkAt(j.n, moment, j), on !== undefined, j.on === me, rider ? clamp(Math.hypot(rider.vx, rider.vz) / 5, 0, 1) : 0, time, dt);
      }
      effects.stretch(state.players.flatMap((p) => {
        const [a, b] = [spots.get(p.id), p.pulls ? spots.get(p.pulls) : undefined];
        return a && b ? [[new THREE.Vector3(a.x, a.y + 0.45, a.z), new THREE.Vector3(b.x, b.y + 0.45, b.z)] as const] : [];
      }));
      effects.show(state, time, view.label(touch ? 24 : 30, wrap.clientHeight));

      puffs.update(dt);
      movePoints(dt);
      updateBottom(state, me_, now);
      night.classList.toggle('is-on', shut);
      night.classList.toggle('is-coming', state.event?.kind === 'dark' && state.event.stage === 'warn');
      if (state.event?.kind === 'dark') {
        const { x, y } = eye.set(shown.x, shown.y + 0.5, shown.z).project(view.camera);
        night.style.setProperty('--x', `${(((x + 1) / 2) * 100).toFixed(1)}%`);
        night.style.setProperty('--y', `${(((1 - y) / 2) * 100).toFixed(1)}%`);
        // Nobody's holding a light for you once you're out.
        night.classList.toggle('is-out', me_.status !== 'in');
      }
      renderer.render(scene, view.camera);
    });

    /** How far down the screen Grandma's eyes go between rounds: in the gap over the scores. */
    let eyesAt = 0.2;
    function placeGrandma() {
      if (board.hidden) return;
      const [game, scores, words] = [wrap, board, speech].map((node) => node.getBoundingClientRect());
      const above = getComputedStyle(speech).visibility === 'hidden' ? game!.top : words!.bottom;
      eyesAt = clamp(((above + scores!.top) / 2 - game!.top) / Math.max(1, game!.height), 0.02, 0.5);
    }

    /** Fits the purse between the words at the top and the controls at the bottom, or between those at the sides. */
    function resize() {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height || !stage) return;
      renderer.setSize(width, height, false);
      const squat = height < 480 && width > height * 1.25;
      const wide = width > height * 1.25;
      const under = speech.offsetTop + speech.offsetHeight;
      stage.view.fit(width, height, {
        top: under + (squat ? 2 : 10),
        right: squat ? 92 : wide ? 160 : 16,
        left: squat ? 112 : wide ? 160 : 16,
        bottom: squat ? 6 : wide ? 46 : height - Math.min(card.offsetTop, buttons.offsetTop) + 40,
      });
      stage.world.face(stage.view.turn);
      placeGrandma();
      const size = stage.view.label(clamp(Math.min(width, height) / 25, 17, 30), height);
      for (const actor of actors.values()) {
        sizeLabel(actor.label, size);
        for (const badge of actor.badges) sizeLabel(badge, size * 1.5);
      }
    }
    // Only when the game's own size changes, so the camera never moves because a score got longer.
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);

    // --- Words ---

    function updateBottom(state: State, p: PlayerView, now: number) {
      const playing = state.phase === 'play' && p.status === 'in';
      buttons.hidden = state.phase === 'over' || state.phase === 'scores';
      hopButton.disabled = !playing || swallowed;
      shoveButton.disabled = !playing || swallowed || p.deaf;
      trickButton.disabled = !playing || swallowed || p.deaf || isUseless(state, p);
      const seconds = playing ? Math.max(0, trickReadyAt - now) / 1000 : 0;
      for (const [node, wait] of [
        [shoveButton, playing ? clamp((shoveReadyAt - now) / (SHOVE_WAIT * 1000), 0, 1) : 0],
        [trickButton, clamp(seconds / TRICK_STATS[p.kind].wait, 0, 1)], [cardTrick, clamp(seconds / TRICK_STATS[p.kind].wait, 0, 1)],
      ] as const) {
        node.classList.toggle('is-waiting', wait > 0);
        node.style.setProperty('--wait', String(wait));
      }
      setText(cardTrickWait, seconds > 0 ? String(Math.ceil(seconds)) : state.phase === 'play' && p.status === 'in' ? '✓' : '');
      const text = helpText(state, p);
      setText(help, text);
      help.hidden = text === '';
    }

    function helpText(state: State, p: PlayerView): string {
      if (state.phase !== 'play') return '';
      if (p.status === 'picked' || (p.status === 'held' && handsOf(state).some((h) => h.caught === me && h.right))) return 'Grandma picked you!';
      if (p.status !== 'in') return 'Tossed out! You’re back in next round.';
      if (swallowed) return 'You’ve been swallowed! It’ll spit you out in a moment.';
      if (p.deaf) return 'That phone! You can’t shove or do your trick until it stops.';
      if (state.event?.stage === 'warn') return EVENT_WORDS[state.event.kind].help;
      if (state.round === 1 && clockAtStart - state.clock < HELP_SECONDS) {
        if (controls.pad) return 'Left stick moves, ✕ hops, R2 shoves and □ does your trick.';
        return touch ? 'Drag on the left to move. Tap Hop, Shove and Trick!' : 'WASD or arrows move, Space hops, F or a click shoves, and E does your trick.';
      }
      const sure = verdict(state, p);
      if (sure === null) return state.clues.length ? 'It could be you…' : 'Listen for the clues!';
      return sure ? 'It’s you! Get right under her hand!' : 'It’s not you. Keep away, or shove a rival under her hand!';
    }
    /** What the clock said when we first saw this round being played. */
    let clockAtStart = 0;

    const traitChip = (trait: Trait, matched: boolean) =>
      `<span class="gp-trait${matched ? ' is-match' : ''}">${iconFor(trait)}<span class="gp-trait-name">${TRAITS[trait].name}</span></span>`;
    /** Rewrites part of the page only when it would change. */
    function setHtml(node: HTMLElement, key: string, html: () => string) {
      if (node.dataset.key === key) return;
      node.dataset.key = key;
      node.innerHTML = html();
    }

    function showCard(state: State, p: PlayerView) {
      const item = ITEMS[p.kind];
      const clues = state.clues.join();
      if (card.dataset.kind !== p.kind) {
        card.dataset.kind = p.kind;
        cardPicture.src = introPicture.src = pictures[p.kind];
        setText(cardName, item.name);
        setText(cardTrickIcon, item.trick.icon);
        setText(trickIcon, item.trick.icon);
        setText(cardTrickName, item.trick.name);
        trickButton.title = `${item.trick.name}: ${item.trick.does}`;
      }
      setHtml(cardTraits, `${p.kind} ${clues}`, () => item.traits.map((t) => traitChip(t, state.clues.includes(t))).join(''));
      const sure = state.clues.length > 0 ? verdict(state, p) : null;
      const matched = state.clues.filter((c) => item.traits.includes(c)).length;
      setText(cardVerdict, state.clues.length === 0 ? '' : sure === false ? '✗ Not you' : sure ? '★ It’s you!' : `✓ ${matched} of ${CLUE_TIMES.length}`);
      card.classList.toggle('is-right', sure === true);
      card.classList.toggle('is-wrong', sure === false);

      intro.hidden = state.phase !== 'ready';
      if (intro.hidden) return;
      setText(introRound, `Round ${state.round} of ${state.rounds}`);
      setText(introName, `You’re ${item.youre}!`);
      setText(introMoves, item.moves);
      setHtml(introTrick, p.kind, () => `<b>${item.trick.icon} ${item.trick.name}:</b> ${item.trick.does[0]!.toLowerCase()}${item.trick.does.slice(1)}`);
      setHtml(introTraits, p.kind, () => item.traits.map((t) => traitChip(t, false)).join(''));
      const weird = weirdness(state.round, state.rounds);
      setText(introHow, state.round === 1 ? 'If Grandma’s clues fit you, get grabbed! If they don’t, stay away from her hand.'
        : weird === 1 ? 'Last round! There’s nothing normal left in here.'
          : weird > 0 && weirdness(state.round - 1, state.rounds) === 0 ? 'Things are getting weird in here…' : '');
    }

    function showSpeech(state: State, p: PlayerView) {
      clueSlots.forEach((slot, i) => {
        const clue = state.clues[i];
        const yours = clue && ITEMS[p.kind].traits.includes(clue);
        slot.classList.toggle('is-match', yours === true);
        slot.classList.toggle('is-miss', yours === false);
        setHtml(slot, clue ?? '?', () => (clue ? `${iconFor(clue)}<span>${TRAITS[clue].clue}</span>` : '<b>?</b>'));
      });
      // What she thinks of what she's caught. If each hand has something, the right one matters more.
      const caught = handsOf(state).filter((h) => h.caught !== null).sort((a, b) => Number(b.right) - Number(a.right))[0];
      const kind = caught && state.players.find((player) => player.id === caught.caught)?.kind;
      const verdictNow = state.hand?.stage !== 'lift' ? '' : !caught ? 'Hmm, nothing there.' : !kind ? 'Where did it go?'
        : caught.right ? ITEMS[kind].hooray : `${ITEMS[kind].youre[0]!.toUpperCase()}${ITEMS[kind].youre.slice(1)}? That’s not it!`;
      setText(says, verdictNow);
      says.hidden = verdictNow === '';
      says.classList.toggle('is-right', caught?.right === true);
      const { event } = state;
      // Out of the way again once it's under way.
      const news = event && (event.stage === 'warn' || EVENTS[event.kind].lasts - event.left < NEWS_SECONDS) ? event : null;
      if (news) setText(odd, EVENT_WORDS[news.kind][news.stage]);
      odd.hidden = !news;
      odd.classList.toggle('is-on', news?.stage === 'on');
      speech.classList.toggle('is-quiet', state.phase === 'ready');
      speech.classList.toggle('is-over', state.phase === 'scores' || state.phase === 'over');
    }

    function showBoard(state: State) {
      board.hidden = state.phase !== 'scores' && state.phase !== 'over';
      if (board.hidden) return;
      if (state.phase === 'over') {
        const names = state.winners.map(nameOf);
        setText(boardTitle, state.winners.includes(me)
          ? (names.length > 1 ? 'You tied for the win!' : 'You win!')
          : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} tie!` : `${names[0] ?? 'Nobody'} wins!`);
        setText(boardNote, 'Final scores');
      } else {
        setText(boardTitle, state.wanted ? `She wanted ${ITEMS[state.wanted].wanted}!` : 'Round over!');
        setText(boardNote, `Scores after round ${state.round} of ${state.rounds}`);
      }
      const rows = [...state.players].sort((a, b) => b.score - a.score);
      const key = rows.map((r) => `${r.id}:${r.score}:${r.gained}:${r.kind}`).join('|');
      if (boardList.dataset.rows === key) return;
      boardList.dataset.rows = key;
      boardList.replaceChildren(...rows.map((r) => {
        const li = document.createElement('li');
        li.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        if (r.id === me) li.className = 'is-me';
        const picture = el('gp-row-picture', li, 'img') as HTMLImageElement;
        picture.src = pictures[r.kind];
        picture.alt = ITEMS[r.kind].name;
        el('gp-row-name', li, 'span').textContent = nameOf(r.id);
        el('gp-row-gained', li, 'span').textContent = r.gained > 0 ? `+${r.gained}` : '';
        el('gp-row-score', li, 'span').textContent = String(r.score);
        return li;
      }));
      placeGrandma();
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        // A state can only arrive late, never early, so trust the earliest ones and
        // drift slowly toward later ones in case the two clocks run at different speeds.
        const { at } = state;
        const seen = now - at;
        const newest = history[history.length - 1];
        if (newest?.at === at) {
          newest.state = state;
        } else {
          if (!newest || at < newest.at || Math.abs(seen - offset) > 1000) {
            history = [];
            offset = seen;
          } else {
            offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          }
          history.push({ at, state });
          if (history.length > 60) history.splice(0, history.length - 60);
        }
        if (!stage) setStage(state);
        if (state.phase === 'play' && before?.phase !== 'play') clockAtStart = state.clock;

        const me_ = state.players.find((p) => p.id === me);
        if (!before && me_ && state.phase === 'ready') sounds.play(`item-${me_.kind}`);
        if (before && me_) for (const cue of cuesFor(before, state, me, (clue) => fits(me_.kind, [clue as Trait]))) sounds.play(cue);
        if (me_) {
          timeAnswer(me_.seen, now);
          swallowed = me_.status === 'in' && state.players.some((p) => p.holds === me);
          carried = swallowed || (me_.status === 'in' && state.players.some((p) => p.pulls === me));
          // The server has the last word on when we can do our trick again, once it's had time to hear about the last one.
          if (now - trickSent > 600 + lag) trickReadyAt = now + me_.trickWait * 1000;
          if (!self || state.phase !== 'play' || before?.phase !== 'play') {
            // Placed by the server, at the start of a round.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, y: 0, z: 0, yaw: 0, gone: 0 };
            shoveReadyAt = 0;
          } else if (carried) {
            self.reset(me_);
          } else if (me_.status === 'in') {
            const { x, y, z, yaw, gone } = self.body;
            if (self.correct(me_, now - lag)) {
              slack.x += x - self.body.x;
              slack.y += y - self.body.y;
              slack.z += z - self.body.z;
              slack.yaw += angleTo(self.body.yaw, yaw);
              slack.gone += gone - self.body.gone;
            } else {
              self.reset(me_);
              slack = { x: 0, y: 0, z: 0, yaw: 0, gone: 0 };
            }
          }
          showCard(state, me_);
          showSpeech(state, me_);
        } else {
          self = null;
        }

        const best = Math.max(1, ...state.players.map((p) => p.score));
        for (const [id, { chip, score }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-out', p?.status === 'tossed');
          chip.classList.toggle('is-picked', p?.status === 'picked');
          chip.classList.toggle('is-best', p?.score === best);
          setText(score, p ? String(p.score) : '–');
        }
        const seconds = Math.ceil(state.clock);
        if (before && state.phase === 'ready' && seconds <= 3 && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) {
          sounds.play('tick');
        }
        setText(clockLabel, state.phase === 'play' ? `✋ ${state.reaches}` : state.phase === 'ready' ? 'Ready…' : '');
        clockLabel.hidden = clockLabel.textContent === '';
        clockLabel.title = 'Reaches left';
        setText(roundLabel, `Round ${state.round} of ${state.rounds}`);
        // Big and quick, so nobody misses what just happened to them.
        const mineNow = handsOf(state).find((h) => h.stage === 'lift' && h.caught === me);
        const text = mineNow ? (mineNow.right ? 'Picked!' : 'That’s not it!') : '';
        setText(banner, text);
        banner.hidden = text === '';
        banner.classList.toggle('is-right', mineNow?.right === true);
        showBoard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        music.stop();
        stopTalking();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
