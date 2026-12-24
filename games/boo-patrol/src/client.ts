import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { describe } from './awards.ts';
import { BOSS_NAME } from './boss.ts';
import { createBoss, createDrop } from './boss-model.ts';
import { createControls } from './controls.ts';
import type { Press } from './controls.ts';
import { cuesFor } from './cues.ts';
import type { Cue } from './cues.ts';
import { floorOf } from './floors.ts';
import { lookTurn } from './gamepad.ts';
import { angleTo, clamp, middle, nearness, van } from './hotel.ts';
import { createBeam, createBlast, createFood, createFragile, createGhost, createKid, createLabel, createSparks, createTrap } from './models.ts';
import type { GhostModel } from './models.ts';
import { createMusic } from './music.ts';
import type { Tune } from './music.ts';
import { Self } from './self.ts';
import type { Action, GhostView, PlayerView, State, TrapView } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { BOSS_PAY, BOSS_REACH, CATCH_REACH, COOL_SECONDS, DROP_HIT, FRAGILE, GHOST_PAY, HEAT_WARNING, OFFERS, PLATE, TICK_MS } from './tuning.ts';
import type { Fragile, GhostKind } from './tuning.ts';
import { nameOfUpgrade, UPGRADES, whatItDoes } from './upgrades.ts';
import { whatUse } from './use.ts';
import type { Use } from './use.ts';
import { createVoices, linesFor } from './voices.ts';
import { createWorld, disposeAll, NIGHT } from './world.ts';

/** Everything but you is drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** A footstep every this many meters walked. */
const STEP_EVERY = 1.6;
/** The arrows to the traps and the van hide once you're this close. */
const POINTER_NEAR = 3.5;
/** While your beam holds a ghost and you're not looking around, the camera turns to keep it in front, this fast. */
const FOLLOW_TURN = 2.2;
const SCAN_BARS = 8;
/** The scanner says "right here" from this strength. */
const SCAN_HOT = 0.72;
const TOAST_MS = 2200;
/** How long what a breakage cost stays up beside the pay. */
const COST_MS = 1600;
/** Keys and buttons can't vote until the board has been up this long: someone may still be pressing Use at the van. */
const VOTE_WAIT_MS = 900;
/** Hides the chandelier when the camera is this close to it. */
const LAMP_CLEAR = 4;
/** The crew is told about each new kind of ghost the first time one comes this close. */
const MEET_WITHIN = 13;
const MEET: Partial<Record<GhostKind, string>> = {
  thrower: 'A food thrower! Dodge its pies and plates',
  possessor: 'A possessor! Don’t let it jump into you',
  splitter: 'A splitter! It takes two beams',
};
/** Ghosts can be heard from this far off, and each has something to say after somewhere between these, in seconds. */
const HEARD = 15;
const CHATTER: [number, number] = [2.2, 5.5];
/** A badge points to the boss from further off than this. */
const BOSS_FAR = 13;
/** When the first award appears on the board, and how long between them. */
const AWARDS_AT = 2200;
const AWARD_EVERY = 800;
/** How far the camera shakes when the boss bangs on the roof, in meters, and how quickly it settles. */
const SHAKE = 0.22;
const SETTLE = 5;
/** For the boss, the camera moves this much further back, and looks this much higher, in meters. */
const BOSS_BACK = 2.4;
const BOSS_UP = 1.5;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
/** What each breakable thing is called, one and several. */
const THINGS: Record<Fragile, [string, string]> = {
  plates: ['stack of plates', 'stacks of plates'], vase: ['vase', 'vases'], lamp: ['lamp', 'lamps'], chandelier: ['chandelier', 'chandeliers'],
};
/** Such as "2 vases and 1 lamp". */
function listBroken({ broken, plates, round }: State): string {
  const { fragiles } = floorOf(round);
  const parts = (Object.keys(THINGS) as Fragile[]).flatMap((kind) => {
    const n = broken.filter((i) => fragiles[i]?.kind === kind).length;
    if (n === 0) return [];
    return [kind === 'chandelier' ? 'the chandelier' : `${n} ${THINGS[kind][n === 1 ? 0 : 1]}`];
  });
  if (plates > 0) parts.push(`${plates} thrown plate${plates === 1 ? '' : 's'}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '';
}
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

interface Spot { x: number; z: number; yaw: number }

/** One of the crew, with a name over their head and a beam. */
function createActor(player: Player, seat: number, isMe: boolean, scene: THREE.Scene) {
  const kid = createKid(player.color, seat);
  const label = createLabel(player.name, player.color);
  label.position.y = 2.45;
  label.visible = !isMe;
  kid.group.add(label);
  const beam = createBeam(player.color);
  scene.add(kid.group, beam.mesh);
  let last: Spot | null = null;
  let stride = 0;
  let pace = 0;
  return {
    beam,
    /** Returns how far they moved since the last frame. */
    show(at: Spot, view: PlayerView, beaming: boolean, dt: number, time: number): number {
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = at;
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 0.8 ? 1 : 0) - pace) * (1 - Math.exp(-12 * dt));
      kid.group.visible = true;
      kid.group.position.set(at.x, 0, at.z);
      kid.group.rotation.y = at.yaw;
      kid.pose({ stride, pace, beaming, carrying: view.carrying !== null, slimed: view.slimed > 0, possessed: view.possessed > 0, heat: view.heat, hot: view.hot, coat: view.coat > 0, time });
      return moved;
    },
    hide() {
      kid.group.visible = beam.mesh.visible = false;
    },
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('bp', root);
    renderer.domElement.className = 'bp-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(NIGHT);
    scene.fog = new THREE.Fog(NIGHT, 26, 75);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 260);
    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i, p.id === me, scene)]));
    const ghosts = new Map<number, { kind: GhostKind; model: GhostModel }>();
    /** The furniture falling out of the sky, and when each piece landed, on our clock. */
    const drops = new Map<number, { model: ReturnType<typeof createDrop>; landed: number | null }>();
    /** When the boss went into the traps, on our clock. */
    let gulpedAt = -Infinity;
    /** Pies and plates, and when each landed, on our clock. */
    const food = new Map<number, { model: ReturnType<typeof createFood>; landed: number | null }>();
    const traps = [0, 1].map((id) => {
      const trap = createTrap(id);
      scene.add(trap.group);
      return trap;
    });
    /** When each thing broke, on our clock. */
    const brokenAt = new Map<number, number>();
    /** Everything that belongs to the floor being played. */
    function setUp(round: number) {
      const world = createWorld(floorOf(round));
      const breakables = world.floor.fragiles.map((f, i) => {
        const model = createFragile(f.kind, i, f.y);
        model.group.position.set(f.x, 0, f.z);
        world.group.add(model.group);
        return model;
      });
      scene.add(world.group);
      return { world, breakables };
    }
    function discard(group: THREE.Object3D) {
      group.removeFromParent();
      disposeAll(group);
    }
    let { world, breakables } = setUp(1);
    /** Up to another floor: out with the old one, and its ghosts. */
    function moveTo(round: number) {
      discard(world.group);
      for (const { model } of [...ghosts.values(), ...food.values(), ...drops.values()]) discard(model.group);
      ghosts.clear();
      drops.clear();
      food.clear();
      brokenAt.clear();
      ({ world, breakables } = setUp(round));
    }
    const sparks: ReturnType<typeof createSparks>[] = [];
    const blast = createBlast();
    blast.group.visible = false;
    scene.add(blast.group);
    let blastAt = -Infinity;

    // --- Words and buttons on top ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const goo = el('bp-goo', wrap);
    const dread = el('bp-dread', wrap);
    const spook = el('bp-spook', wrap);
    const spookText = el('bp-spook-text', wrap);
    spookText.setAttribute('role', 'status');
    spookText.hidden = true;
    const top = el('bp-top', wrap);
    const chipList = el('bp-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`bp-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('bp-chip-name', chip, 'span').textContent = nameOf(p.id);
      const doing = el('bp-chip-doing', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('bp-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, doing, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const fright = el('bp-fright', top);
    const frightFace = el('bp-fright-face', fright, 'span');
    const frightBar = el('bp-fright-bar', fright);
    frightBar.setAttribute('role', 'meter');
    frightBar.setAttribute('aria-label', 'Fright meter');
    const frightFill = el('bp-fright-fill', frightBar);
    el('bp-fright-name', frightBar, 'span').textContent = 'Fright';
    const tally = el('bp-tally', top);
    const count = el('bp-count', tally);
    const money = el('bp-count bp-money', tally);
    const cost = el('bp-cost', tally);
    cost.hidden = true;
    // The boss: how much fight he has left, or how long he'll be in a daze.
    const bossBar = el('bp-boss', wrap);
    bossBar.setAttribute('role', 'meter');
    bossBar.setAttribute('aria-label', BOSS_NAME);
    bossBar.hidden = true;
    const bossFill = el('bp-boss-fill', bossBar);
    const bossName = el('bp-boss-name', bossBar, 'span');
    const heatBar = el('bp-heat', wrap);
    heatBar.setAttribute('role', 'meter');
    heatBar.setAttribute('aria-label', 'Beam heat');
    heatBar.hidden = true;
    const heatFill = el('bp-heat-fill', heatBar);
    const heatName = el('bp-heat-name', heatBar, 'span');

    // The two traps, the van, a teammate who's possessed, and the boss.
    const pointers = [0, 1, 2, 3, 4].map(() => {
      const node = el('bp-pointer', wrap);
      node.setAttribute('aria-hidden', 'true');
      node.hidden = true;
      return node;
    });
    const toast = el('bp-toast', wrap);
    toast.setAttribute('role', 'status');
    toast.hidden = true;
    const banner = el('bp-banner', wrap);
    banner.setAttribute('role', 'status');
    const board = el('bp-board', wrap);
    board.setAttribute('role', 'status');
    const boardTitle = el('bp-board-title', board);
    const boardNote = el('bp-board-note', board);
    const boardPay = el('bp-board-pay', board);
    const boardVote = el('bp-vote', board);
    const voteTitle = el('bp-vote-title', boardVote);
    const voteCards = el('bp-cards', boardVote);
    const cards = Array.from({ length: OFFERS }, (_, i) => {
      const node = el('bp-card', voteCards, 'button') as HTMLButtonElement;
      const emoji = el('bp-card-emoji', node, 'span');
      const name = el('bp-card-name', node, 'span');
      const what = el('bp-card-what', node, 'span');
      const voters = el('bp-card-voters', node, 'span');
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('click', () => vote(i));
      return { node, emoji, name, what, voters };
    });
    const voteHelp = el('bp-vote-help', boardVote);
    const boardAwards = el('bp-awards', board);
    const boardCrew = el('bp-board-crew', board);

    const bottom = el('bp-bottom', wrap);
    const scanner = el('bp-scan', bottom);
    scanner.setAttribute('aria-hidden', 'true');
    const scanName = el('bp-scan-name', scanner);
    const scanBars = el('bp-scan-bars', scanner);
    const bars = Array.from({ length: SCAN_BARS }, () => el('bp-scan-bar', scanBars, 'span'));
    const help = el('bp-help', bottom);
    const buttons = el('bp-buttons', bottom);
    const makeButton = (key: string, text: string) => {
      const node = el('bp-button', buttons, 'button') as HTMLButtonElement;
      const label = el('bp-label', node, 'span');
      label.textContent = text;
      const keys = el('bp-key', node, 'span');
      keys.textContent = key;
      // Leave the keyboard with the game.
      node.addEventListener('mousedown', (e) => e.preventDefault());
      return { node, label, keys };
    };
    const useButton = makeButton('E', 'Use');
    useButton.node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onPress('use');
    });
    useButton.node.addEventListener('click', (e) => { if (e.detail === 0) onPress('use'); });
    const beamButton = makeButton('F or click', 'Beam');
    beamButton.node.classList.add('bp-beam');

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
    const voices = createVoices(sound);
    let chatterAt = 0;
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown: Spot = { x: 0, z: 0, yaw: 0 };
    let slack: Spot = { x: 0, z: 0, yaw: 0 };
    let hasShown = false;
    let walked = 0;
    /** What Use would do right now. */
    let use: Use | null = null;

    /** `pitch` tips the camera behind you. */
    const view = { yaw: 0, pitch: 0.36, touchedAt: -9999 };
    const eye = new THREE.Vector3();
    const touch = window.matchMedia('(pointer: coarse)').matches;

    const mine = () => latest?.players.find((p) => p.id === me);
    const canMove = () => latest?.phase === 'play' && !!self;

    function onPress(press: Press) {
      if (latest?.phase === 'vote' && performance.now() < voteOpens) return;
      if (latest?.phase === 'vote') return vote(typeof press === 'number' ? press : chosen);
      if (press === 'use' && canMove() && use) send({ press, aim: aimNow() });
    }

    /** The upgrade picked out with the keys or a controller, and whether the stick has come back since it moved. */
    let chosen = 0;
    let stickBack = false;
    let voteOpens = 0;
    function vote(which: number) {
      if (latest?.phase !== 'vote' || !latest.offers[which]) return;
      chosen = which;
      send({ vote: which });
      showVote(latest);
    }
    /** Left and right pick out an upgrade. */
    function browseVote(state: State) {
      const [x] = controls.stick;
      if (Math.abs(x) < 0.3) stickBack = true;
      if (Math.abs(x) < 0.6 || !stickBack) return;
      stickBack = false;
      chosen = clamp(chosen + Math.sign(x), 0, state.offers.length - 1);
      showVote(state);
    }
    const aimNow = () => Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
    const lookBy = (yaw: number, pitch: number) => {
      view.yaw += yaw;
      view.pitch = clamp(view.pitch + pitch, 0.02, 1.15);
      view.touchedAt = performance.now();
    };
    /** -1 while a ghost is inside you: walking, and looking left and right, are back to front. */
    const flip = () => ((mine()?.possessed ?? 0) > 0 ? -1 : 1);
    const controls = createControls(wrap, el('bp-stick', wrap), beamButton.node, onPress, (dx, dy) => lookBy(-dx * 0.005 * flip(), dy * 0.0035));

    /** Whether our own beam is on, worked out here so it answers at once. */
    function amBeaming(): boolean {
      const m = mine();
      return !!m && canMove() && controls.beam && m.slimed === 0 && !m.hot && m.carrying === null;
    }

    /** Which way the controls point, across the floor, relative to the camera. */
    function wantedMove(): [number, number] {
      if (!canMove()) return [0, 0];
      const [x, y] = controls.stick;
      const sin = Math.sin(view.yaw);
      const cos = Math.cos(view.yaw);
      return [y * sin - x * cos, y * cos + x * sin];
    }

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentAim = 0;
    let sentBeam = false;
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (!canMove()) return;
      const aim = aimNow();
      const { beam } = controls;
      const turned = beam && Math.abs(angleTo(sentAim, aim)) > 0.02;
      const changed = turned || beam !== sentBeam || Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const busy = beam || move[0] !== 0 || move[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = move;
      sentAim = aim;
      sentBeam = beam;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, aim, beam, n });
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
    type Moment = ReturnType<typeof around>;

    /** Glides something between two states. A sudden jump, such as a trap going home, isn't smoothed. */
    function glide<T extends { x: number; z: number }>(a: T, b: T, t: number): { x: number; z: number } {
      return Math.hypot(b.x - a.x, b.z - a.z) < 2 ? { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) } : b;
    }
    function friendAt(id: string, moment: Moment, now: PlayerView): Spot {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      return { ...glide(a, b, moment.t), yaw: mixAngle(a.yaw, b.yaw, moment.t) };
    }

    function moveCamera(dt: number, now: number, moving: boolean, beaming: boolean, held: { x: number; z: number } | null) {
      if (now - view.touchedAt > 250 && held) {
        const off = angleTo(view.yaw, Math.atan2(held.x - shown.x, held.z - shown.z));
        view.yaw += clamp(off * 3, -FOLLOW_TURN, FOLLOW_TURN) * dt;
      } else if (now - view.touchedAt > 1200 && self && moving && !beaming) {
        // Swing round gently behind someone walking, but not when they walk toward the camera.
        view.yaw += Math.sin(angleTo(view.yaw, self.body.yaw)) * 1.5 * dt;
      }
      // Back and up a bit for the boss, so there's room for all of him.
      grand += ((latest?.boss && !latest.boss.caught ? 1 : 0) - grand) * (1 - Math.exp(-2 * dt));
      const distance = 6.4 + BOSS_BACK * grand;
      const headY = 1.75;
      const out = Math.cos(view.pitch) * distance;
      const x = shown.x - Math.sin(view.yaw) * out;
      const z = shown.z - Math.cos(view.yaw) * out;
      const y = headY + Math.sin(view.pitch) * distance;
      // Come closer instead of going through a wall.
      const t = Math.max(0.14, world.floor.clearRun(shown.x, headY, shown.z, x, y, z) - 0.03);
      eye.set(mix(shown.x, x, t), mix(headY, y, t), mix(shown.z, z, t));
      camera.position.copy(eye);
      // Not when a wall has it right up close, or it would look at the sky.
      camera.lookAt(shown.x, headY + BOSS_UP * grand * t * t, shown.z);
      jolt *= Math.exp(-SETTLE * dt);
      if (jolt > 0.01) {
        camera.position.x += Math.sin(now * 0.071) * SHAKE * jolt;
        camera.position.y += Math.sin(now * 0.093) * SHAKE * jolt;
      }
      camera.updateMatrixWorld();
      world.clearView(eye, shown);
    }

    /** How much of the way the camera has moved for the boss, from 0 to 1. */
    let grand = 0;
    /** How hard the camera is shaking, from 0 to 1. */
    let jolt = 0;
    const steady = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shakeCamera = (much: number) => { if (!steady) jolt = Math.max(jolt, much); };

    /** How loud something over there sounds from here, from 0 to 1. */
    const loudness = (at: { x: number; z: number }) => clamp(1 - Math.hypot(at.x - shown.x, at.z - shown.z) / HEARD, 0, 1);
    /** Every few seconds, the closest ghost has something to say. */
    function chatter(state: State, now: number) {
      if (state.phase !== 'play' || now < chatterAt) return;
      chatterAt = now + (CHATTER[0] + Math.random() * (CHATTER[1] - CHATTER[0])) * 1000;
      const [g] = [...state.ghosts].sort((a, b) => loudness(b) - loudness(a));
      if (!g || g.mood === 'wake') return;
      const line = g.sleepy ? 'snore' : g.beams > 0 ? 'strain' : Math.random() < 0.35 ? 'laugh' : 'idle';
      voices.say(g.kind, line, 0.2 * loudness(g));
    }

    const onScreen = new THREE.Vector3();
    /** Puts a badge over a spot, or at the edge of the screen on the side it's on. */
    function point(node: HTMLElement, to: { x: number; z: number } | null, text: string, urgent = false) {
      node.hidden = !to || Math.hypot(to.x - shown.x, to.z - shown.z) < POINTER_NEAR;
      if (node.hidden || !to) return;
      setText(node, text);
      node.classList.toggle('is-urgent', urgent);
      const { clientWidth: width, clientHeight: height } = wrap;
      onScreen.set(to.x, 1.6, to.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = onScreen.z > -0.1;
      onScreen.applyMatrix4(camera.projectionMatrix);
      // Behind the camera everything comes out back to front, so flip it and send it to the edge.
      const x = behind ? -Math.sign(onScreen.x || 1) * 9 : onScreen.x;
      const y = behind ? -0.2 : onScreen.y;
      node.style.translate = `${clamp((x + 1) / 2 * width, 30, width - 30)}px ${clamp((1 - y) / 2 * height, 96, Math.max(96, height - 140))}px`;
    }

    // --- Every frame ---

    let lastFrame = performance.now();
    let slowness = 0;
    /** Draws fewer pixels if this device can't keep up. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 38 ? dt : -dt), 0, 3);
      if (slowness < 3 || sharpness <= 0.6) return;
      slowness = 0;
      sharpness = Math.max(0.6, sharpness * 0.75);
      renderer.setPixelRatio(sharpness);
    }

    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      controls.poll();
      const me_ = mine();
      if (!latest || !me_) return;
      if (elapsed < 0.5) easeOff(elapsed);
      const state = latest;
      const time = now / 1000;

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      const [padX, padY] = controls.look;
      if (padX !== 0 || padY !== 0) {
        const [yaw, pitch] = lookTurn(controls.look, dt);
        lookBy(yaw * flip(), pitch);
      }
      const move = wantedMove();
      sendMove(move, now);
      // The server does its own flipping.
      const walk: [number, number] = [move[0] * flip(), move[1] * flip()];
      const ground = { floor: world.floor, props: state.props };
      if (state.phase === 'vote') browseVote(state);
      const beaming = amBeaming();
      const aim = beaming ? view.yaw : null;
      // Catch up in small steps, so a slow device still hits the same walls.
      if (self && canMove()) {
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) {
          self.step(ground, walk, Math.min(0.05, left), now, me_.carrying !== null, aim, state.upgrades.shoes);
        }
      }
      const target = self ? self.body : friendAt(me, moment, me_);
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = { x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw };
      if (!hasShown) view.yaw = shown.yaw;
      hasShown = true;

      const spots = new Map<string, Spot>();
      for (const p of state.players) spots.set(p.id, p.id === me ? shown : friendAt(p.id, moment, p));

      // The ghosts that are out. Drawn a moment in the past, like friends.
      const ghostSpots = new Map<number, { x: number; z: number }>();
      for (const g of moment.b.ghosts) {
        const old = moment.a.ghosts.find((o) => o.id === g.id) ?? g;
        ghostSpots.set(g.id, glide(old, g, moment.t));
        let shape = ghosts.get(g.id);
        if (shape?.kind !== g.kind) {
          if (shape) discard(shape.model.group);
          shape = { kind: g.kind, model: g.kind === 'boss' ? createBoss() : createGhost(g.id, g.kind) };
          ghosts.set(g.id, shape);
          scene.add(shape.model.group);
        }
        const { model } = shape;
        const at = ghostSpots.get(g.id)!;
        model.group.position.set(at.x, 0, at.z);
        model.group.rotation.y = mixAngle(old.yaw, g.yaw, moment.t);
      }
      const heldId = me_.beam?.ghost ?? null;
      const heldGhost = heldId === null ? undefined : state.ghosts.find((g) => g.id === heldId);
      const dragging = !!heldGhost && (heldGhost.sleepy || (heldGhost.beams >= 2 && heldGhost.kind !== 'boss'));
      moveCamera(dt, now, move[0] !== 0 || move[1] !== 0, beaming, dragging || heldId === null ? null : ghostSpots.get(heldId) ?? null);
      for (const [id, { kind, model }] of ghosts) {
        const g = moment.b.ghosts.find((o) => o.id === id);
        model.group.visible = !!g;
        model.group.scale.setScalar(1);
        // Into the lunchboxes he goes, spinning like water down a drain.
        const gulp = (now - gulpedAt) / 900;
        if (kind === 'boss' && !g && gulp < 1) {
          model.group.visible = true;
          model.group.rotation.y += dt * (8 + gulp * 26);
          model.group.scale.set(1 - gulp, 1 - gulp * gulp, 1 - gulp);
        }
        if (g) model.pose({ mood: g.mood, beams: g.beams, tired: g.tired, sleepy: g.sleepy, food: g.food, time }, camera);
      }

      for (const f of moment.b.food) {
        let item = food.get(f.id);
        if (!item) {
          item = { model: createFood(f.kind), landed: null };
          food.set(f.id, item);
          scene.add(item.model.group);
        }
        if (f.down && item.landed === null) item.landed = now;
        const at = glide(moment.a.food.find((o) => o.id === f.id) ?? f, f, moment.t);
        item.model.group.position.set(at.x, 0, at.z);
        // Slime trails its drips behind it.
        const before = moment.a.food.find((o) => o.id === f.id);
        if (f.kind === 'goo' && before && !f.down) item.model.group.rotation.y = Math.atan2(f.x - before.x, f.z - before.z);
      }
      for (const [id, item] of food) {
        const flying = moment.b.food.some((f) => f.id === id);
        const there = item.model.show(item.landed === null ? null : (now - item.landed) / 1000, time);
        if (there && (flying || item.landed !== null)) continue;
        discard(item.model.group);
        food.delete(id);
      }

      for (const d of moment.b.drops) {
        let item = drops.get(d.id);
        if (!item) {
          item = { model: createDrop(d.kind), landed: null };
          item.model.group.position.set(d.x, 0, d.z);
          drops.set(d.id, item);
          scene.add(item.model.group);
        }
        if (d.falls === 0 && item.landed === null) item.landed = now;
        const old = moment.a.drops.find((o) => o.id === d.id) ?? d;
        item.model.show(Math.max(0, mix(old.falls, d.falls, moment.t)), item.landed === null ? null : (now - item.landed) / 1000, time);
      }
      for (const [id, item] of drops) {
        if (moment.b.drops.some((d) => d.id === id)) continue;
        // Its bits lie about for a moment after the server's forgotten it.
        if (item.landed !== null && item.model.show(0, (now - item.landed) / 1000, time)) continue;
        discard(item.model.group);
        drops.delete(id);
      }

      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        const at = spots.get(id);
        if (!p || !at) {
          actor.hide();
          continue;
        }
        const beam = id === me ? (beaming ? p.beam ?? { ghost: null, x: 0, z: 0 } : null) : p.beam;
        const moved = actor.show(at, p, !!beam, dt, time);
        if (id === me && state.phase === 'play' && (walked += moved) > STEP_EVERY) {
          walked = 0;
          sounds.play('step');
        }
        // With your back to a wall, the camera comes right up close. Don't fill the view with your own head.
        if (id === me && camera.position.distanceTo(from.set(at.x, 1.5, at.z)) < 1.5) actor.hide();
        actor.beam.mesh.visible = !!beam;
        if (!beam) continue;
        const ghost = beam.ghost === null ? undefined : ghostSpots.get(beam.ghost);
        const sin = Math.sin(at.yaw);
        const cos = Math.cos(at.yaw);
        from.set(at.x + sin * 0.8 - cos * 0.27, 1.14, at.z + cos * 0.8 + sin * 0.27);
        // Our own beam goes where we point right now; a friend's where the server says.
        const end = ghost ?? (id === me ? world.floor.shine(at.x, at.z, view.yaw, state.props) : beam);
        to.set(end.x, ghost ? (beam.ghost !== null && ghosts.get(beam.ghost)?.kind === 'boss' ? 2.1 : 1.2) : 0.8, end.z);
        actor.beam.show(from, to, camera, time, !!ghost, p.heat, steady ? 0 : clamp((p.heat - HEAT_WARNING) / (1 - HEAT_WARNING), 0, 1));
      }

      for (const [i, model] of traps.entries()) {
        const b = moment.b.traps[i]!;
        const a = moment.a.traps[i] ?? b;
        // Your own trap answers at once, in your hands.
        const t = state.traps[i]!;
        const carrier = t.carrier === null ? undefined : spots.get(t.carrier);
        if (carrier) {
          model.group.position.set(carrier.x + Math.sin(carrier.yaw) * 0.62, 0.72, carrier.z + Math.cos(carrier.yaw) * 0.62);
          model.group.rotation.y = carrier.yaw;
        } else {
          const at = glide(a, b, moment.t);
          model.group.position.set(at.x, 0, at.z);
        }
        model.pose({ state: t.state, ghosts: t.ghosts, room: t.room, raided: t.raid !== null, carried: !!carrier, reach: state.boss && !state.boss.caught ? BOSS_REACH / CATCH_REACH : 1, time });
      }

      world.setOut(state.props, time, camera.position);
      world.shake(state.shaking, time);
      world.flicker(Math.max(state.fright / 100, state.boss && !state.boss.caught ? 0.55 : 0), time);
      const { fragiles } = world.floor;
      breakables.forEach((model, i) => {
        const at = brokenAt.get(i);
        model.show(at === undefined ? null : (now - at) / 1000, time);
        // Out of the way when it would fill the view.
        if (fragiles[i]!.kind === 'chandelier') {
          model.group.visible = at !== undefined || Math.hypot(camera.position.x - fragiles[i]!.x, camera.position.z - fragiles[i]!.z) > LAMP_CLEAR;
        }
      });
      state.sparks.forEach((s, i) => {
        if (!sparks[i]) {
          sparks[i] = createSparks();
          scene.add(sparks[i]!.group);
        }
        sparks[i]!.show(s.x, 1.15, s.z, s.heat);
      });
      sparks.forEach((s, i) => { s.group.visible = i < state.sparks.length; });
      blast.show((now - blastAt) / 1000);

      const heat = Math.max(0, ...state.sparks.map((s) => s.heat));
      const others = state.players.filter((p) => p.id !== me && p.beam).length;
      // How close our beam is to crossing someone's. Two on one ghost are meant to meet.
      const my = me_.beam;
      const near = my && beaming ? Math.max(0, ...state.players.map((p) => (
        p.id === me || !p.beam || (my.ghost !== null && p.beam.ghost === my.ghost) ? 0 : nearness(shown, my, p, p.beam)))) : 0;
      music.update(tuneFor(state), state.boss ? state.ghosts.find((g) => g.kind === 'boss')?.tired ?? 0 : state.fright / 100);
      chatter(state, now);
      sounds.update(state.phase === 'play', {
        hum: (beaming ? 0.75 : 0) + others * 0.2, strain: beaming && heldGhost ? 0.35 + heldGhost.tired * 0.65 : 0, sparks: heat, near, scan: state.scan, heat: beaming ? me_.heat : 0,
      });

      // What the Use button does here.
      use = state.phase !== 'play' ? null : whatUse(
        { id: me, x: shown.x, z: shown.z, slimed: me_.slimed > 0, possessed: me_.possessed > 0, locked: heldId !== null },
        state.players.map((p) => ({ id: p.id, ...spots.get(p.id)!, slimed: p.slimed > 0, possessed: p.possessed > 0 })),
        state.traps,
      );
      showHeat(state, me_);
      showBoss(state);
      if (now > costEnds) cost.hidden = true;
      showPointers(state, me_, spots);
      showButtons(state, me_, heldGhost, heat);
      if (now > toastEnds) toast.hidden = true;
      renderer.render(scene, camera);
    });

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < height ? 76 : 62;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    /** Sneaky music while there are ghosts about, and the boss's own. Quiet once he's caught, for the jingles and the walk to the van. */
    function tuneFor({ phase, boss }: State): Tune | null {
      if (phase !== 'play' && phase !== 'ready') return null;
      if (!boss) return 'sneak';
      return boss.caught ? null : boss.daze > 0 ? 'daze' : 'boss';
    }

    // --- Words ---

    let toastEnds = 0;
    function showToast(text: string, bad = false, lasts = TOAST_MS) {
      setText(toast, text);
      toast.classList.toggle('is-bad', bad);
      toast.hidden = false;
      toastEnds = performance.now() + lasts;
    }

    let costEnds = 0;
    /** What something just broken takes out of the pay. */
    function showCost(fresh: readonly number[], plates: number) {
      const total = fresh.reduce((sum, i) => sum + FRAGILE[world.floor.fragiles[i]!.kind].cost, plates * PLATE.cost);
      setText(cost, `💥 −${dollars(total)}`);
      cost.hidden = false;
      costEnds = performance.now() + COST_MS;
    }

    /** Your beam's heat, right under your feet, where you're already looking. */
    function showHeat(state: State, me_: PlayerView) {
      heatBar.hidden = state.phase !== 'play' || me_.heat < 0.02;
      if (heatBar.hidden) return;
      heatFill.style.width = `${me_.heat * 100}%`;
      heatBar.setAttribute('aria-valuenow', String(Math.round(me_.heat * 100)));
      heatBar.classList.toggle('is-hot', me_.hot);
      const warm = me_.beam !== null && me_.heat >= HEAT_WARNING;
      heatBar.classList.toggle('is-warm', warm);
      setText(heatName, me_.hot ? `Too hot! ${coolIn(me_)}` : warm ? 'Getting hot!' : me_.beam ? 'Heat' : 'Cooling');
    }
    /** The boss's bar empties as he's worn out, and then counts down his daze. */
    function showBoss(state: State) {
      const boss = state.ghosts.find((g) => g.kind === 'boss');
      bossBar.hidden = state.phase !== 'play' || !boss || !state.boss;
      if (bossBar.hidden || !boss || !state.boss) return;
      const { daze } = state.boss;
      if (daze > dazeFrom) dazeFrom = daze;
      if (daze === 0) dazeFrom = 0;
      const left = daze > 0 ? daze / dazeFrom : 1 - boss.tired;
      bossFill.style.width = `${left * 100}%`;
      bossBar.setAttribute('aria-valuenow', String(Math.round(left * 100)));
      bossBar.classList.toggle('is-dazed', daze > 0);
      setText(bossName, daze > 0 ? `Worn out! He gets up in ${Math.ceil(daze)}` : BOSS_NAME);
    }
    let dazeFrom = 0;

    /** Whole seconds until an overheated beam works again. */
    const coolIn = (p: PlayerView) => Math.max(1, Math.ceil(p.heat * COOL_SECONDS));

    function showPointers(state: State, me_: PlayerView, spots: ReadonlyMap<string, Spot>) {
      const playing = state.phase === 'play';
      state.traps.forEach((t, i) => {
        const wanted = playing && t.carrier === null && me_.carrying === null;
        point(pointers[i]!, wanted ? t : null, t.raid !== null ? '⚠️' : t.ghosts > 0 ? '👻' : '🧰', t.raid !== null);
      });
      const full = me_.carrying !== null && (state.traps[me_.carrying]?.ghosts ?? 0) > 0;
      point(pointers[2]!, playing && full ? middle(van) : null, '🚐');
      const victim = state.players.find((p) => p.id !== me && p.possessed > 0);
      point(pointers[3]!, playing && victim ? spots.get(victim.id) ?? null : null, '😈', true);
      const boss = playing ? state.ghosts.find((g) => g.kind === 'boss') : undefined;
      point(pointers[4]!, boss && Math.hypot(boss.x - shown.x, boss.z - shown.z) > BOSS_FAR ? boss : null, boss?.sleepy ? '💤' : '😡', !boss?.sleepy);
    }

    function showButtons(state: State, me_: PlayerView, held: GhostView | undefined, heat: number) {
      const playing = state.phase === 'play';
      buttons.hidden = !playing;
      scanner.hidden = !playing;
      const pad = controls.pad;
      setText(useButton.keys, pad ? '□' : 'E');
      setText(beamButton.keys, pad ? 'R2' : 'F or click');
      useButton.node.disabled = !use;
      useButton.node.classList.toggle('is-ready', !!use);
      setText(useButton.label, use ? useName(use) : 'Use');
      const wait = me_.slimed > 0 ? Math.ceil(me_.slimed) : me_.hot ? coolIn(me_) : 0;
      beamButton.node.classList.toggle('is-off', wait > 0 || me_.carrying !== null);
      beamButton.node.classList.toggle('is-on', !!held);
      setText(beamButton.label, wait > 0 ? `${me_.slimed > 0 ? 'Slimed' : 'Too hot'} ${wait}` : 'Beam');

      const lit = Math.ceil(state.scan * SCAN_BARS);
      bars.forEach((bar, i) => bar.classList.toggle('is-lit', i < lit));
      scanner.classList.toggle('is-hot', state.scan >= SCAN_HOT);
      setText(scanName, state.scan >= SCAN_HOT ? 'So close!' : lit > 0 ? 'Getting warmer' : 'Scanner');

      const text = playing ? helpText(state, me_, held, heat) : '';
      setText(help, text);
      help.hidden = text === '';
    }

    const isPossessed = (id: string) => (latest?.players.find((p) => p.id === id)?.possessed ?? 0) > 0;
    function useName(u: Use): string {
      switch (u.does) {
        case 'clean': return `${isPossessed(u.who) ? 'Free' : 'Clean'} ${nameOf(u.who)}`;
        case 'pickUp': return 'Pick up';
        case 'open': return 'Open';
        case 'slide': return u.opens ? 'Slide open' : 'Slide';
        case 'bank': return 'Bank it!';
      }
    }

    /** One line saying what to do next, for whatever's in front of you. */
    function helpText(state: State, me_: PlayerView, held: GhostView | undefined, heat: number): string {
      const pad = controls.pad;
      const useKey = pad ? 'Press □' : touch ? `Tap ${use ? useName(use).replace('!', '') : 'Use'}` : 'Press E';
      const beamKey = pad ? 'Hold R2' : touch ? 'Hold Beam' : 'Hold click or F';
      const slideOpen = touch && !pad ? 'tap Slide open' : `${useKey[0]!.toLowerCase()}${useKey.slice(1)} to slide it open`;
      const alone = state.players.length === 1;
      const carried = me_.carrying === null ? undefined : state.traps[me_.carrying];
      if (heat > 0) return 'Your crew’s beams are crossing! Point them apart!';
      if (use?.does === 'clean') return `${useKey} to blow the ${isPossessed(use.who) ? 'ghost out of' : 'slime off'} ${nameOf(use.who)}!`;
      if (me_.possessed > 0) return 'A ghost is inside you, so left is right and forward is back! Get to a teammate’s hair dryer.';
      const victim = state.players.find((p) => p.possessed > 0);
      if (victim && !carried) return `${nameOf(victim.id)} is possessed! Get close and blow the ghost out with your hair dryer.`;
      if (me_.slimed > 0 && !carried) return alone ? 'Slimed! No beam until it drips off.' : 'Slimed! No beam until a teammate blows it off, or it drips off.';
      const falling = state.drops.some((d) => d.falls > 0 && Math.hypot(d.x - shown.x, d.z - shown.z) < DROP_HIT + 0.4);
      if (falling) return 'Look out above! Get off that shadow!';
      if (state.boss?.caught) {
        if (use?.does === 'bank') return `${useKey} to put half of ${BOSS_NAME} in the van!`;
        if (carried) return carried.ghosts > 0 ? 'Half of him’s in here! Carry it out to the 🚐 van.' : '';
        const waiting = state.traps.find((t) => t.ghosts > 0 && t.carrier === null);
        return waiting ? `Half of him’s in each trap! ${use?.does === 'pickUp' ? `${useKey} to pick it up.` : 'Bring them both to the van.'}` : 'Your crew has both halves of him. To the van!';
      }
      if (carried && state.boss) return `Take the trap up on the roof, and ${slideOpen} by the other one. You’ll need both!`;
      if (carried && carried.ghosts > 0) {
        if (use?.does === 'bank') return `${useKey} to put ${carried.ghosts > 1 ? 'both ghosts' : 'the ghost'} in the van!`;
        return carried.ghosts < carried.room ? 'Got one! Slide it open again for another, or carry it out to the 🚐 van.' : `Got ${carried.ghosts > 1 ? 'two' : 'one'}! Carry ${carried.ghosts > 1 ? 'them' : 'it'} out to the 🚐 van.`;
      }
      if (carried) return `Take the trap near a ghost, then ${slideOpen}. No beam while you carry it!`;
      if (me_.hot) {
        const worn = state.ghosts.some((g) => g.sleepy && g.beams === 0);
        return worn ? 'Your beam’s too hot! That ghost is worn out, so catch it again once yours cools.' : 'Your beam’s too hot! Give it a moment to cool.';
      }
      if (held) {
        const open = state.traps.some((t) => t.state === 'open');
        if (held.kind === 'boss') {
          if (use?.does === 'open') return `${useKey} to open the trap!`;
          if (!held.sleepy) return alone ? 'Wear him out! Let go to cool down, and keep moving.' : 'Wear him out together! Take turns to cool down, and keep moving.';
          return state.traps.every((t) => t.state === 'open') ? 'Now drag him in between the two open traps!' : 'He’s worn out! Quick, get both traps open, close together.';
        }
        if (held.kind === 'splitter') {
          return held.beams >= 2 ? 'Keep it up! It’s going to burst into three little ones.' : 'This big one needs two beams! Call a teammate over.';
        }
        if (held.beams >= 2 || held.sleepy) {
          if (use?.does === 'open') return `${useKey} to open the trap!`;
          return open ? 'You can drag it! Point it over the open trap.' : 'You can drag it! Slide a trap underneath.';
        }
        return alone ? 'Hold on! It gets tired, and then you can drag it.' : 'Hold on until it’s tired, or get a teammate to beam it too!';
      }
      if (state.traps.some((t) => t.raid !== null)) return 'A ghost is after your full trap! Pick the trap up!';
      if (use?.does === 'open') return `${useKey} to open the trap.`;
      if (use?.does === 'pickUp') {
        const t = state.traps[use.trap]!;
        if (state.boss) return t.state === 'open' ? '' : `${useKey} to pick up the trap. It takes both of them, open on the roof, to catch him!`;
        if (t.ghosts > 0) return `${useKey} to pick up the full trap before another ghost opens it!`;
        // An open one is just where it should be, so don't suggest it.
        if (t.home) return `${useKey} to pick up the trap.`;
      }
      if (state.boss) {
        const ready = state.traps.filter((t) => t.state === 'open').length;
        const { daze } = state.boss;
        if (daze > 0) return ready === 2 ? `He’s worn out! ${beamKey} and drag him in between the two traps.` : `He’s worn out! Get both traps open, close together on the roof. ${2 - ready} to go!`;
        if (state.ghosts.some((g) => g.kind === 'boss' && g.tired === 0)) return `${BOSS_NAME} is up on the rooftop! ${beamKey} to wear him out. Mind the slime and the shadows!`;
        return ready < 2 ? 'Wear him out, and get both traps open on the roof, close together.' : 'Both traps are ready! Keep wearing him out.';
      }
      if (state.scan >= SCAN_HOT) return state.props.length > 0 ? `One’s right here! ${beamKey} and shine at the furniture. Does anything look odd?` : `One’s hiding right here! ${beamKey} and shine at the furniture.`;
      if (state.ghosts.length > 0 && state.banked === 0 && state.catches === 0) return `There’s one! ${beamKey} and point at the ghost.`;
      if (state.seconds > 45) return '';
      if (state.traps.every((t) => t.home)) return pad ? 'Grab a 🧰 trap by the van. Left stick moves, right stick looks.' : touch ? 'Grab a 🧰 trap by the van. Left thumb moves, drag to look.' : 'Grab a 🧰 trap by the van. WASD or the arrows move, the mouse looks (click first).';
      return 'Follow your scanner’s beeps to a hiding ghost.';
    }

    function bannerText(state: State): string {
      if (state.phase !== 'ready') return '';
      const many = `${state.ghostsTotal === 1 ? 'One ghost is' : `${state.ghostsTotal} ghosts are`} hiding ${state.round === 1 ? 'in the hotel' : 'up here'}.`;
      if (state.retry) return `One more try!\n${many}`;
      if (state.round === 1) return `Boo Patrol!\n${many}\nCatch them all!`;
      const got = state.picked ? `${state.picked.tie ? 'A tie! Picked at random: ' : 'You got '}${UPGRADES[state.picked.id].emoji} ${nameOfUpgrade(state.picked)}\n` : '';
      return `${floorOf(state.round).name}!\n${got}${many}\n${state.round === state.rounds ? 'And something BIG is snoring on the roof…' : 'Some have new tricks!'}`;
    }

    /** The pay for a round, line by line. */
    function showPay(state: State) {
      const { pay } = state;
      const broken = listBroken(state);
      const line = (what: string, much: string, kind = '') => {
        const node = document.createElement('div');
        node.className = `bp-pay-line ${kind}`;
        el('', node, 'span').textContent = what;
        el('', node, 'span').textContent = much;
        return node;
      };
      const bossPaid = state.won ? BOSS_PAY : 0;
      const small = state.banked - (state.won ? 1 : 0);
      const lines = [line(`👻 ${small} × ${dollars(GHOST_PAY)}`, dollars(pay.ghosts - bossPaid))];
      if (bossPaid) lines.push(line(`🥱 ${BOSS_NAME}`, dollars(bossPaid)));
      lines.push(broken ? line(`💥 Broken: ${broken}`, `−${dollars(pay.damage)}`, 'is-bad') : line('✨ Nothing broken!', '−$0'));
      const lost = state.phase !== 'vote' && !state.won;
      lines.push(line(lost ? 'No pay for a lost floor' : state.won ? `${floorOf(state.round).name} pay` : 'Pay', dollars(lost ? 0 : pay.total), 'is-total'));
      if (state.won) lines.push(line('💵 Whole game', dollars(state.earned), 'is-total'));
      boardPay.replaceChildren(...lines);
    }

    function showVote(state: State) {
      const voting = state.phase === 'vote';
      boardVote.hidden = !voting;
      if (!voting) return;
      const great = state.offers[0]?.level === 2;
      setText(voteTitle, `${great ? 'Great pay! Vote for a super upgrade' : 'Vote for an upgrade'}: ${Math.ceil(state.clock)}`);
      const pad = controls.pad;
      setText(voteHelp, pad ? '◀ ▶ to look, □ or ✕ to vote' : touch ? 'Tap one' : 'Press 1, 2 or 3, or click one');
      cards.forEach(({ node, emoji, name, what, voters }, i) => {
        const offer = state.offers[i];
        node.hidden = !offer;
        if (!offer) return;
        setText(emoji, UPGRADES[offer.id].emoji);
        setText(name, nameOfUpgrade(offer));
        setText(what, whatItDoes(offer));
        node.classList.toggle('is-super', offer.level === 2);
        node.classList.toggle('is-chosen', !touch && i === chosen);
        const mineToo = mine()?.vote === i;
        node.classList.toggle('is-mine', mineToo);
        node.setAttribute('aria-pressed', String(mineToo));
        const who = state.players.filter((p) => p.vote === i).map((p) => p.id);
        if (voters.dataset.who === who.join()) return;
        voters.dataset.who = who.join();
        voters.replaceChildren(...who.map(crewChip));
      });
    }

    /** Everyone's award, one at a time, with a ding for each. */
    let dings: ReturnType<typeof setTimeout>[] = [];
    function showAwards(state: State) {
      for (const ding of dings) clearTimeout(ding);
      dings = [];
      boardAwards.replaceChildren(...state.awards.map((award, i) => {
        const { emoji, name, why } = describe(award);
        const wait = AWARDS_AT + i * AWARD_EVERY;
        const node = document.createElement('div');
        node.className = 'bp-award';
        node.style.animationDelay = `${wait}ms`;
        el('bp-award-emoji', node, 'span').textContent = emoji;
        const words = el('bp-award-words', node);
        words.append(crewChip(award.who));
        el('bp-award-name', words, 'span').textContent = name;
        el('bp-award-why', words, 'span').textContent = why;
        dings.push(setTimeout(() => sounds.play('award'), wait));
        return node;
      }));
    }

    function crewChip(id: string): HTMLElement {
      const chip = document.createElement('span');
      chip.className = 'bp-chip';
      chip.style.setProperty('--player', infoOf.get(id)?.color ?? '#fff');
      chip.textContent = nameOf(id);
      return chip;
    }

    /** Whether the board is up already, with this in it. */
    let boardShows = '';
    function showBoard(state: State) {
      board.hidden = state.phase !== 'lost' && state.phase !== 'over' && state.phase !== 'vote';
      if (board.hidden) {
        boardShows = '';
        return;
      }
      board.classList.toggle('is-win', state.won || state.phase === 'vote');
      board.classList.toggle('is-vote', state.phase === 'vote');
      board.classList.toggle('is-over', state.phase === 'over');
      const got = `You put ${state.banked} of ${state.ghostsTotal} ghosts in the van.`;
      if (state.phase === 'vote') {
        setText(boardTitle, `${floorOf(state.round).name} cleared! 🎉`);
        setText(boardNote, `All ${state.ghostsTotal} ghosts in the van, in ${minutes(state.seconds)}.`);
      } else if (state.phase === 'lost') {
        setText(boardTitle, 'Too scary! 🙀');
        setText(boardNote, `${got} Your crew gets one more try, in ${Math.ceil(state.clock)}…`);
      } else if (state.won) {
        setText(boardTitle, 'You saved the hotel! 🎉');
        setText(boardNote, `${BOSS_NAME} is in the van, fast asleep at last.`);
      } else {
        setText(boardTitle, 'The ghosts keep the hotel! 👻');
        setText(boardNote, `${got} Better luck next time!`);
      }
      const shows = `${state.phase} ${state.round}`;
      if (boardShows !== shows) {
        boardShows = shows;
        chosen = 0;
        stickBack = false;
        voteOpens = performance.now() + VOTE_WAIT_MS;
        showPay(state);
        showAwards(state);
      }
      showVote(state);
      // The awards have everyone's names on already.
      boardCrew.hidden = state.phase === 'over';
      const crew = state.players.map((p) => p.id).join();
      if (boardCrew.dataset.crew === crew) return;
      boardCrew.dataset.crew = crew;
      boardCrew.replaceChildren(...state.players.map((p) => crewChip(p.id)));
    }

    /** What someone's chip shows they're up to. */
    function doing(p: PlayerView | undefined, list: readonly TrapView[]): string {
      if (!p) return '👋';
      if (p.possessed > 0) return '😈';
      if (p.slimed > 0) return '🤢';
      if (p.carrying !== null) return (list[p.carrying]?.ghosts ?? 0) > 0 ? '👻' : '🧰';
      if (p.hot) return '🥵';
      return p.beam ? '🔦' : '';
    }

    /** The kinds of ghost the crew has come across. */
    const met = new Set<GhostKind>();
    function announce(cues: Cue[], before: State, state: State) {
      const victim = state.players.find((p) => p.possessed > 0 && before.players.find((o) => o.id === p.id)?.possessed === 0);
      const fake = before.props.find((p) => p.odd && !state.props.some((o) => o.odd && o.nook === p.nook));
      const hit = state.players.find((p) => p.id === me && p.bonks > (before.players.find((o) => o.id === me)?.bonks ?? 0));
      if (cues.includes('rumble')) showToast(`Uh-oh! You woke ${BOSS_NAME}! He’s up on the roof…`, true, TOAST_MS * 2);
      else if (cues.includes('gulped')) showToast('GOT HIM! Half in each trap!', false, TOAST_MS * 1.5);
      else if (cues.includes('daze')) showToast('He’s worn out! Get both traps to him, quick!', false, TOAST_MS * 1.5);
      else if (cues.includes('recover')) showToast('He’s up again!', true);
      else if (cues.includes('blast')) showToast('Crossed beams!', true);
      else if (hit) showToast('Bonk!', true);
      else if (victim) showToast(victim.id === me ? 'A ghost jumped into you!' : `${nameOf(victim.id)} is possessed!`, true);
      else if (cues.includes('burst')) showToast('It burst into three!');
      else if (cues.includes('boo') && fake) showToast(`That ${fake.kind} was a ghost!`);
      else if (cues.includes('breakout')) showToast('A ghost got out of the trap!', true);
      else if (cues.includes('raid')) showToast('A ghost is after your full trap!', true);
      else if (cues.includes('crash')) showToast('There goes the chandelier!', true);
      else if (cues.includes('bank') && state.phase === 'play') showToast(`In the van! ${state.ghostsTotal - state.banked} to go`);
      else if (state.boss?.caught && before.traps.some((t, i) => t.ghosts > 0 && state.traps[i]!.ghosts === 0) && state.phase === 'play') showToast('Half of him’s in the van! Now the other half');
      else if (cues.includes('snap')) showToast(state.traps.some((t) => t.state === 'open' && t.ghosts > 0) ? 'Got it! There’s room for one more' : 'Got it! Take it to the van');
      if (state.phase !== 'play' || !toast.hidden) return;
      const fresh = state.ghosts.find((g) => MEET[g.kind] && !met.has(g.kind) && Math.hypot(g.x - shown.x, g.z - shown.z) < MEET_WITHIN);
      if (!fresh) return;
      met.add(fresh.kind);
      showToast(MEET[fresh.kind]!, true, TOAST_MS * 1.6);
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        if (world.floor !== floorOf(state.round)) moveTo(state.round);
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
        if (before) {
          const cues = cuesFor(before, state, me);
          for (const cue of cues) sounds.play(cue);
          for (const { kind, line, x, z } of linesFor(before, state)) voices.say(kind, line, (kind === 'boss' ? 0.5 : 0.3) * Math.max(kind === 'boss' ? 0.35 : 0, loudness({ x, z })));
          if (cues.includes('gulped')) gulpedAt = now;
          if (cues.includes('rumble') || cues.includes('stomp')) shakeCamera(1);
          else if (cues.includes('thud')) shakeCamera(0.4);
          announce(cues, before, state);
          if (cues.includes('blast')) {
            blastAt = now;
            blast.group.position.set(state.blast.x, 0, state.blast.z);
          }
          if (state.phase !== before.phase) {
            // Say what's held again at the start of a floor.
            sentAt = -Infinity;
            // The mouse is needed for the vote.
            if (state.phase === 'over' || state.phase === 'vote') controls.unlock();
          }
        }
        const fresh = state.broken.filter((i) => !brokenAt.has(i));
        // Already broken when we got here: don't replay it.
        for (const i of fresh) brokenAt.set(i, before ? now : -1e6);
        const plates = before && before.round === state.round ? Math.max(0, state.plates - before.plates) : 0;
        if (before && (fresh.length > 0 || plates > 0)) showCost(fresh, plates);
        for (const i of brokenAt.keys()) if (!state.broken.includes(i)) brokenAt.delete(i);

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          if (!self || state.phase !== 'play' || before?.phase !== 'play') {
            // Placed by the server, at the start of a floor.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, z: 0, yaw: 0 };
            if (state.phase === 'ready' && before?.phase !== 'ready') view.yaw = me_.yaw;
          } else {
            const { x, z, yaw } = self.body;
            if (!self.correct(me_, now - lag)) self.reset(me_);
            slack.x += x - self.body.x;
            slack.z += z - self.body.z;
            slack.yaw += angleTo(self.body.yaw, yaw);
          }
        } else {
          self = null;
        }

        for (const [id, { chip, doing: node }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          const text = doing(p, state.traps);
          setText(node, text);
          node.hidden = text === '';
        }
        const scared = state.fright;
        frightFill.style.width = `${scared}%`;
        frightBar.setAttribute('aria-valuenow', String(Math.round(scared)));
        fright.classList.toggle('is-high', scared >= 70);
        setText(frightFace, scared >= 85 ? '😱' : scared >= 60 ? '😨' : scared >= 30 ? '😟' : '🙂');
        dread.style.opacity = String(state.phase === 'play' ? clamp((scared - 55) / 45, 0, 1) : 0);
        setText(count, `👻 ${state.banked}/${state.ghostsTotal}`);
        count.setAttribute('aria-label', `${state.banked} of ${state.ghostsTotal} ghosts in the van`);
        // Once a round is over, its pay is in `earned`, or lost.
        setText(money, `💵 ${dollars(state.earned + (state.phase === 'play' ? state.pay.total : 0))}`);
        money.setAttribute('aria-label', `Pay so far: ${money.textContent}`);
        goo.classList.toggle('is-on', (me_?.slimed ?? 0) > 0);
        const haunted = me_?.possessed ?? 0;
        spook.classList.toggle('is-on', haunted > 0);
        spookText.hidden = haunted === 0;
        setText(spookText, `😈 Possessed! Everything’s backward: ${Math.ceil(haunted)}`);

        const seconds = Math.ceil(state.clock);
        if (before && state.phase === 'ready' && seconds >= 1 && seconds <= 3 && Math.ceil(before.clock) !== seconds) sounds.play('tick');
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        if (state.phase !== 'play') toast.hidden = true;
        showBoard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        for (const ding of dings) clearTimeout(ding);
        music.stop();
        sounds.stop();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
