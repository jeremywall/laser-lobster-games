import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { setDarkRooms, updateDark } from './dark.ts';
import { DASHING, DOWN, FALLING, houseDuring, isLeap, isMoving, momentAt, unpack } from './ghosts.ts';
import type { Run } from './ghosts.ts';
import { angleTo, clamp, isWood } from './house.ts';
import type { Mansion, Spot } from './house.ts';
import { mansions } from './mansions.ts';
import { createGhost, createKid, createLabel, createTrail, createTreasure, OWN_SOLID, sizeLabel } from './models.ts';
import { createMusic } from './music.ts';
import { speedWith } from './physics.ts';
import { Self } from './self.ts';
import { TICK_MS } from './shared.ts';
import type { Action, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import { Spooks } from './spooks.ts';
import './style.css';
import { createThings } from './thingModels.ts';
import { isGoing, isOnPlate, openingsOf, thingNear, ticksIn } from './things.ts';
import type { ThingKind } from './things.ts';
import {
  CARRY_MOST, DASH_SECONDS, DASH_SPEED, DASH_WAIT, DOWN_SECONDS, EARLY_PRESS, FALL_SECONDS, HARMLESS_SECONDS, LAST_ROUND_WORTH,
  OVER_SECONDS, REPLAY_SECONDS, REWIND_SECONDS, ROUND_SECONDS, SAFE_SECONDS, SCORES_SECONDS, TRAIL_SECONDS, VAULT_WORTH,
} from './tuning.ts';
import { createView, FAR_WALL } from './view.ts';
import { createPuffs, createWorld, disposeAll } from './world.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** How long to wait before asking again for ghosts' paths that never came. */
const ASK_EVERY_MS = 1000;
/** How long help stays up at the start of a round, in seconds. */
const HELP_SECONDS = 9;
/** How tall the controls at the bottom are, in pixels. */
const BOTTOM_ROOM = 76;
/** How long a "+4" floats for, in seconds. */
const POINTS_LAST = 1.2;
/** The bubble blinks for this long before being safe ends, in seconds. */
const BLINK = 0.6;
/** How many ticks a round has, and how many spots a trail is drawn through. */
const ROUND_TICKS = Math.round((ROUND_SECONDS * 1000) / TICK_MS);
const TRAIL_TICKS = Math.round((TRAIL_SECONDS * 1000) / TICK_MS);
const TRAIL_POINTS = 11;
/** How solid a rival's ghost looks while it can't knock anyone down yet, at the start of a round. */
const EARLY_SOLID = 0.5;
/** How many times the big clock's minute hand goes round in the rewind. */
const CLOCK_TURNS = 4;

/** What the use button does to each thing. */
const USES: Record<ThingKind, string> = {
  trapdoor: 'Open the trapdoor', chandelier: 'Drop the chandelier', passage: 'Open the bookcase', lights: 'Lights out',
};
/** The words on the button itself. */
const USES_SHORT: Record<ThingKind, string> = { trapdoor: 'Lever', chandelier: 'Rope', passage: 'Open', lights: 'Lights' };

type Pose = Spot & { yaw: number };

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

/** Works out how fast something's legs should go from where it's drawn. */
function createStride() {
  let last: Spot | null = null;
  const legs = { stride: 0, pace: 0 };
  return (at: Spot, dt: number) => {
    const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
    last = { x: at.x, z: at.z };
    if (moved < 2) legs.stride += moved;
    legs.pace += ((moved / Math.max(dt, 0.001) > 0.6 ? 1 : 0) - legs.pace) * (1 - Math.exp(-14 * dt));
    return legs;
  };
}

/** A run's path from one tick to another, for a trail. It stops where the run ends, and at a trapdoor. */
function pathOf(poseAt: (tick: number) => Pose | null, from: number, to: number): Spot[] {
  const path: Spot[] = [];
  for (let i = 0; i < TRAIL_POINTS; i++) {
    const last = path.at(-1);
    const next = poseAt(Math.max(0, from + ((to - from) * i) / (TRAIL_POINTS - 1))) ?? last;
    if (next) path.push(last && isLeap(last, next) ? last : next);
  }
  return path;
}

/** One living player, with their name over their head. */
function createActor(player: Player, isMe: boolean, look: number, scene: THREE.Scene, mansion: Mansion) {
  const kid = createKid(player.color, look, mansion);
  /** Where they've just been, as they run backward in the rewind. */
  const streak = createTrail(player.color, 0.8, TRAIL_POINTS);
  streak.mesh.visible = false;
  scene.add(streak.mesh);
  const label = createLabel(isMe ? 'You' : player.name, player.color);
  kid.group.add(label);
  scene.add(kid.group);
  const walk = createStride();
  return {
    label,
    /** What's already been shown, so each thing is only shown once. */
    seen: null as { score: number; downs: number; bumps: number; dashes: number; falls: number; fall: number } | null,
    show(at: Pose, dashing: boolean, down: boolean, fall: number, safe: number, carrying: readonly number[], dt: number, time: number) {
      kid.group.visible = true;
      kid.group.position.set(at.x, 0, at.z);
      kid.group.rotation.y = at.yaw;
      label.position.y = (down ? 1.7 : 2.45) + carrying.length * 0.42;
      const blinkedOut = safe < BLINK && Math.sin(time * 28) > 0.2;
      kid.pose({ ...walk(at, dt), dashing, down, fall, safe: safe > 0 && !blinkedOut, carrying, time }, dt);
    },
    /** A streak behind them, or null for none. */
    trail(path: readonly Spot[] | null) {
      streak.mesh.visible = path !== null && path.length === TRAIL_POINTS;
      if (path && streak.mesh.visible) streak.set(path);
    },
    hide() {
      kid.group.visible = streak.mesh.visible = false;
    },
  };
}

/** One ghost: somebody's run from an earlier round, and the trail of where it's about to be. */
function createHaunt(run: Run, color: string, mine: boolean, scene: THREE.Scene) {
  const ghost = createGhost(color);
  const trail = createTrail(color, mine ? 0.25 : 0.65, TRAIL_POINTS);
  scene.add(ghost.group, trail.mesh);
  const walk = createStride();
  /** Where the run is partway between two ticks. */
  const poseAt = (tick: number): (Pose & { state: number }) | null => {
    const a = momentAt(run, Math.floor(tick));
    if (!a) return null;
    const b = momentAt(run, Math.floor(tick) + 1) ?? a;
    // Popping out of a trapdoor is a jump, not a glide.
    if (isLeap(a, b)) return a;
    const t = tick % 1;
    return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t), state: b.state };
  };
  /** How far through a trapdoor it's fallen, from 0 to 1. */
  const fallAt = (tick: number) => {
    let start = Math.floor(tick);
    if (run.state[start] !== FALLING) return 0;
    while (run.state[start - 1] === FALLING) start--;
    return Math.min(1, (tick - start + 1) / ticksIn(FALL_SECONDS));
  };
  /** The last tick it was shown at, so what it sets off is only shown once. */
  let shownTick = Infinity;
  return {
    run,
    poseAt,
    fallAt,
    /** What it's set off since it was last shown. */
    usedBy(tick: number): number[] {
      const from = shownTick;
      shownTick = tick;
      return run.uses.filter(([at]) => at > from && at <= tick).map(([, i]) => i);
    },
    /**
     * `tick` is how far through its run it is. In play, its trail is where it's about to be. In the rewind that's where
     * it's just been, and in the `replay` at the end the trail goes behind it, and everyone's ghosts are solid.
     */
    show(tick: number, replay: boolean, dt: number, time: number) {
      const at = poseAt(tick);
      ghost.group.visible = trail.mesh.visible = at !== null;
      if (!at) return;
      ghost.group.position.set(at.x, 0, at.z);
      ghost.group.rotation.y = at.yaw;
      const seconds = (tick * TICK_MS) / 1000;
      const awake = clamp((seconds - HARMLESS_SECONDS) / 0.3 + 1, 0, 1);
      ghost.pose({
        ...walk(at, dt), dashing: at.state === DASHING, down: at.state === DOWN, fall: fallAt(tick), scary: awake === 1 && isMoving(run, Math.ceil(tick)),
        solid: replay ? 1 : mine ? OWN_SOLID : mix(EARLY_SOLID, 1, awake), time,
      }, dt);
      trail.set(pathOf(poseAt, tick, tick + (replay ? -TRAIL_TICKS : TRAIL_TICKS)));
    },
    /** Floats up from its door and fades to nothing: `gone` goes from 0 to 1. */
    fade(gone: number, dt: number, time: number) {
      const at = poseAt(0);
      if (!at) return;
      trail.mesh.visible = false;
      ghost.group.position.set(at.x, gone * 2.4, at.z);
      ghost.group.rotation.y = at.yaw;
      ghost.pose({ stride: 0, pace: 0, dashing: false, down: false, fall: 0, scary: false, solid: (1 - gone) * (mine ? 0.7 : 0.85), time }, dt);
    },
    hide() {
      ghost.group.visible = trail.mesh.visible = false;
    },
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1.25 : 2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('yg', root);
    renderer.domElement.className = 'yg-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    /** The mansion, and everything drawn to fit it. The first state says which one it is. */
    let stage!: ReturnType<typeof buildStage>;
    function buildStage(mansion: Mansion) {
      setDarkRooms(mansion);
      return {
        mansion, view: createView(mansion), world: createWorld(scene, mansion), works: createThings(scene, mansion),
        actors: new Map(players.map((p, i) => [p.id, createActor(p, p.id === me, i, scene, mansion)])),
      };
    }
    const puffs = createPuffs(scene);
    const treasure = createTreasure(scene);
    const haunts = new Map<number, ReturnType<typeof createHaunt>>();
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');
    /** "Home", over your own front door. */
    const homeLabel = createLabel('Home', infoOf.get(me)?.color ?? '#ffffff');
    homeLabel.visible = false;
    scene.add(homeLabel);
    /** "Vault", over the vault before each round. */
    const vaultLabel = createLabel('Vault', '#ffd23d');
    vaultLabel.position.set(0, 1.9, 0);
    vaultLabel.visible = false;
    scene.add(vaultLabel);
    let home: number | null = null;
    /** The "+4"s floating up from people who just scored. */
    let points: { label: THREE.Sprite; age: number }[] = [];

    // --- Words and buttons on top ---

    const rewindTint = el('yg-rewind', wrap);
    rewindTint.hidden = true;
    /** A big old clock, with its hands going backward. */
    const rewindClock = el('yg-rewind-clock', rewindTint);
    for (const hand of ['is-hour', 'is-minute']) el(`yg-hand ${hand}`, rewindClock);

    const top = el('yg-top', wrap);
    const chipList = el('yg-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`yg-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('yg-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('yg-chip-score', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('yg-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, score, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const side = el('yg-side', top);
    const clockLabel = el('yg-clock', side);
    const roundLabel = el('yg-round', side);

    /** Knocked down, or safe for a moment, over your own head. */
    const tag = el('yg-tag', wrap);
    tag.setAttribute('aria-hidden', 'true');
    const tagText = el('yg-tag-text', tag);
    const tagFill = el('yg-fill', el('yg-bar', tag));

    /** What you could use just now, over the thing itself. */
    const hint = el('yg-hint', wrap);
    hint.hidden = true;
    const hintKey = el('yg-hint-key', hint, 'span');
    const hintText = el('yg-hint-text', hint, 'span');

    const banner = el('yg-banner', wrap);
    banner.setAttribute('role', 'status');
    const bannerTitle = el('yg-banner-title', banner);
    const bannerNote = el('yg-banner-note', banner);
    const board = el('yg-board', wrap);
    const boardTitle = el('yg-board-title', board);
    const boardNote = el('yg-board-note', board);
    const boardFade = el('yg-board-fade', board);
    const boardList = el('yg-board-list', board, 'ol');

    const bottom = el('yg-bottom', wrap);
    const carryBox = el('yg-carry', bottom);
    const slots = Array.from({ length: CARRY_MOST }, () => el('yg-slot', carryBox, 'span'));
    const carryText = el('yg-carry-text', carryBox, 'span');
    const help = el('yg-help', bottom);
    const buttons = el('yg-buttons', bottom);
    function createButton(className: string, text: string, key: string, press: () => void) {
      const button = el(`yg-button ${className}`, buttons, 'button') as HTMLButtonElement;
      const label = el('yg-label', button, 'span');
      label.textContent = text;
      el('yg-key', button, 'span').textContent = key;
      // Act on touch, not on release, and leave the keyboard with the game.
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        press();
      });
      button.addEventListener('mousedown', (e) => e.preventDefault());
      button.addEventListener('click', (e) => { if (e.detail === 0) press(); });
      return { button, label };
    }
    const { button: useButton, label: useLabel } = createButton('is-use', 'Use', 'E', askUse);
    const { button: dashButton } = createButton('is-dash', 'Dash', 'Space', askDash);

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
    const spooks = new Spooks();
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let latest: State | null = null;
    /** When it came. */
    let arrived = 0;
    /** This round's states by tick, to run backward through in the rewind. */
    let tape: State[] = [];
    /** Whether everyone's back at their doors in this rewind. */
    let landed = false;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    /** When this round's play started (or will), on the server's clock. */
    let playStart = 0;
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown: Pose = { x: 0, z: 0, yaw: 0 };
    let slack: Pose = { x: 0, z: 0, yaw: 0 };

    const mine = () => latest?.players.find((p) => p.id === me);
    const canMove = () => latest?.phase === 'play' && !!self && (mine()?.down ?? 1) === 0 && mine()?.fall === 0;

    // --- Ghosts' paths ---

    /** The newest run we have, and when we last asked for some we're missing. */
    let have = 0;
    let askedForRuns = -Infinity;

    function takePaths(state: State, now: number) {
      for (const packed of state.paths ?? []) {
        have = Math.max(have, packed.id);
        if (haunts.has(packed.id)) continue;
        const haunt = createHaunt(unpack(packed), packed.color, packed.owner === me, scene);
        haunt.hide();
        haunts.set(packed.id, haunt);
      }
      // Lost on the way, or we've only just got here.
      if (state.runs > have && now - askedForRuns > ASK_EVERY_MS) {
        askedForRuns = now;
        send({ have });
      }
    }

    // --- Your own dash, shown straight away ---

    let askedAt = -Infinity;
    /** The dash we're in the middle of: when it started and which way it goes. */
    let dash: { at: number; way: [number, number] } | null = null;
    let readyAt = 0;

    function askDash() {
      askedAt = performance.now();
    }
    function updateDash(now: number) {
      if (dash && now - dash.at >= DASH_SECONDS * 1000) dash = null;
      if (!canMove()) {
        dash = null;
        return;
      }
      // A press a moment too early waits its turn.
      if (dash || now < readyAt || now - askedAt > EARLY_PRESS * 1000) return;
      askedAt = -Infinity;
      const [x, z] = wantedMove();
      const long = Math.hypot(x, z);
      const way: [number, number] = long > 0.01 ? [x / long, z / long] : [Math.sin(self!.body.yaw), Math.cos(self!.body.yaw)];
      dash = { at: now, way };
      readyAt = now + DASH_WAIT * 1000;
      sounds.play('dash');
      puffs.add(shown, 0xffffff, 1.3);
      send({ dash: way, at: playback(now) });
    }

    // --- Using things ---

    /** The thing you could set off just now, by number. */
    function usable(): number | null {
      if (!latest || !self || !canMove()) return null;
      const i = thingNear(stage.mansion, self.body);
      return i === null || isGoing(latest.house.things[i]) ? null : i;
    }
    function askUse() {
      const i = usable();
      if (i !== null) send({ use: i });
    }

    const controls = createControls(wrap, el('yg-stick', wrap), askDash, askUse);

    /** Which way the controls point across the ground. */
    const wantedMove = (): [number, number] => (latest?.phase === 'play' ? stage.view.ground(controls.stick) : [0, 0]);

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
    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView) {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // A new round is a sudden jump that a straight line would overshoot.
      const smooth = Math.hypot(b.x - a.x, b.z - a.z) < 2;
      const t = smooth ? moment.t : 1;
      return {
        at: { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t) },
        /** The last state they'd got to. */
        view: moment.t >= 1 ? b : a,
      };
    }

    /**
     * How far through their runs the ghosts are. They're drawn as far ahead as the server will be when it hears
     * about the move you're making now, so a ghost that touches you on screen touches you on the server too.
     */
    const ghostTick = (now: number) => clamp((now - offset + lag - playStart) / TICK_MS, 0, ROUND_TICKS);

    /** In the rewind: how far through the round we've run back to, easing in and out. */
    function rewindTick(state: State, now: number): number {
      const newest = history.at(-1)!;
      const gone = (REWIND_SECONDS - state.clock) * 1000 + (now - offset - newest.at);
      const t = clamp(gone / (REWIND_SECONDS * 1000 * 0.92), 0, 1);
      return ROUND_TICKS * (1 - t * t * (3 - 2 * t));
    }

    /** The state of this round nearest to a tick, if we were there for it. */
    function tapeAt(tick: number): State | undefined {
      const i = Math.floor(tick);
      for (let away = 0; away < 20; away++) {
        const state = tape[i - away] ?? tape[i + away];
        if (state) return state;
      }
      return undefined;
    }

    /** On the final screen: how far through every run at once we are, or null. It goes round again behind the scores. */
    function replayTick(state: State, now: number): number | null {
      if (state.phase !== 'over' || haunts.size === 0) return null;
      const gone = OVER_SECONDS - state.clock + (now - offset - history.at(-1)!.at) / 1000;
      return Math.max(0, gone / REPLAY_SECONDS % 1) * ROUND_TICKS;
    }
    /** The replay goes first, on its own, and then the final scores come up. */
    const isReplaying = (state: State) => state.phase === 'over' && haunts.size > 0 && OVER_SECONDS - state.clock < REPLAY_SECONDS;

    // --- Words that float ---

    function floatUp(text: string, color: string, at: Spot) {
      const label = createLabel(text, color);
      label.position.set(at.x, 2.6, at.z);
      scene.add(label);
      points.push({ label, age: 0 });
    }
    function movePoints(dt: number) {
      const size = stage.view.label(touch ? 26 : 34, wrap.clientHeight);
      points = points.filter((p) => {
        p.age += dt;
        p.label.position.y += dt * 1.6;
        sizeLabel(p.label, size * (1 + Math.max(0, 0.2 - p.age) * 3));
        p.label.material.opacity = clamp((POINTS_LAST - p.age) * 3, 0, 1);
        if (p.age < POINTS_LAST) return true;
        scene.remove(p.label);
        p.label.material.map?.dispose();
        p.label.material.dispose();
        return false;
      });
    }

    const tagSpot = new THREE.Vector3();
    function showTag(state: State, p: PlayerView) {
      tag.hidden = state.phase !== 'play' || p.fall > 0 || (p.down === 0 && p.safe === 0);
      if (tag.hidden) return;
      const down = p.down > 0;
      tag.classList.toggle('is-down', down);
      setText(tagText, down ? 'Knocked down!' : 'Safe!');
      tagFill.style.width = `${(down ? 1 - p.down / DOWN_SECONDS : p.safe / SAFE_SECONDS) * 100}%`;
      tagSpot.set(shown.x, 2.2 + p.carrying.length * 0.42, shown.z).project(stage.view.camera);
      const x = clamp(((tagSpot.x + 1) / 2) * wrap.clientWidth, 56, wrap.clientWidth - 56);
      const y = Math.max(40, ((1 - tagSpot.y) / 2) * wrap.clientHeight - (touch ? 14 : 20));
      tag.style.translate = `calc(${x}px - 50%) calc(${y}px - 100%)`;
    }

    function showHint(near: number | null) {
      hint.hidden = near === null;
      if (near === null) return;
      const thing = stage.mansion.things[near]!;
      // On a touch screen the Use button says what it does, so there's no key to name.
      hintKey.hidden = touch && !controls.pad;
      setText(hintKey, controls.pad ? '□' : 'E');
      setText(hintText, USES[thing.kind]);
      tagSpot.set(thing.x, 2.9, thing.z).project(stage.view.camera);
      const half = hint.offsetWidth / 2 + 4;
      const x = clamp(((tagSpot.x + 1) / 2) * wrap.clientWidth, half, wrap.clientWidth - half);
      const y = Math.max(40, ((1 - tagSpot.y) / 2) * wrap.clientHeight);
      hint.style.translate = `calc(${x}px - 50%) calc(${y}px - 100%)`;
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

    /** A puff or a "+4" for anything that's happened to someone since they were last drawn. */
    function showNews(actor: ReturnType<typeof createActor>, id: string, as: PlayerView, at: Spot) {
      const { seen } = actor;
      actor.seen = { score: as.score, downs: as.downs, bumps: as.bumps, dashes: as.dashes, falls: as.falls, fall: as.fall };
      if (!seen) return;
      if (as.score > seen.score) {
        puffs.add(at, 0xffe14d, 2.4);
        floatUp(`+${as.score - seen.score}`, infoOf.get(id)?.color ?? '#fff', at);
      }
      if (as.downs > seen.downs) puffs.add(at, 0xc58bff, 2.6);
      // Out they pop.
      if (seen.fall > 0 && as.fall === 0) puffs.add(at, 0xffffff, 2);
      if (as.bumps > seen.bumps) puffs.add(at, 0xffffff, 1.8);
      if (id !== me && as.dashes > seen.dashes) puffs.add(at, 0xffffff, 1.3);
    }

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
      const { phase } = state;
      const { actors, mansion, view, works, world } = stage;

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      updateDash(now);
      const move = wantedMove();
      sendMove(move, now);
      if (self && phase === 'play') {
        const way: readonly [number, number] = !canMove() ? [0, 0] : dash?.way ?? move;
        const speed = dash ? DASH_SPEED : speedWith(me_.carrying.length);
        const openings = openingsOf(mansion, state.house);
        // Catch up in small steps, so a slow device still bumps into the same walls.
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(way, Math.min(0.05, left), now, speed, openings);
      }
      const target = self ? self.body : me_;
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = { x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw };

      const rewinding = phase === 'rewind' ? rewindTick(state, now) : null;
      const replaying = replayTick(state, now);
      /** In the rewind, how everything was back then. */
      const was = rewinding === null ? undefined : tapeAt(rewinding);
      if (rewinding !== null) showRewind(state, rewinding);
      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        if (!p) {
          actor.hide();
          continue;
        }
        if (rewinding !== null) {
          // Everyone runs backward through the round they've just played.
          const haunt = [...haunts.values()].find(({ run }) => run.owner === id && run.round === state.round);
          const back = haunt?.poseAt(rewinding) ?? { ...p, state: 0 };
          const carrying = was?.players.find((player) => player.id === id)?.carrying ?? [];
          actor.show(back, false, back.state === DOWN, back.state === FALLING ? 0.5 : 0, 0, carrying, dt, time);
          actor.trail(haunt ? pathOf(haunt.poseAt, rewinding, rewinding + TRAIL_TICKS) : null);
          continue;
        }
        actor.trail(null);
        const friend = id === me ? null : friendAt(id, moment, p);
        const at = friend?.at ?? shown;
        const as = friend?.view ?? p;
        const fall = as.fall > 0 ? clamp(1 - as.fall / FALL_SECONDS, 0.01, 1) : 0;
        actor.show(at, friend ? as.dashing : dash !== null, as.down > 0, fall, as.down > 0 ? 0 : as.safe, as.carrying, dt, time);
        showNews(actor, id, as, at);
      }

      const active = new Set(state.ghosts);
      const fading = new Set(state.fading);
      for (const [id, haunt] of haunts) {
        if (phase === 'scores' && fading.has(id)) haunt.fade(1 - state.clock / SCORES_SECONDS, dt, time);
        else if (replaying === null && (!active.has(id) || phase === 'scores' || phase === 'over')) haunt.hide();
        else {
          const tick = replaying ?? rewinding ?? ghostTick(now);
          haunt.show(tick, replaying !== null, dt, time);
          for (const i of haunt.usedBy(tick)) puffs.add(mansion.things[i]!, infoOf.get(haunt.run.owner)?.color ?? '#ffffff', 1.9);
        }
      }

      const near = usable();
      const house = replaying !== null ? houseDuring(mansion, [...haunts.values()].map((h) => h.run), Math.floor(replaying)) : was?.house ?? state.house;
      works.show(house, house === state.house ? clamp((now - arrived) / TICK_MS, 0, 1) : 0, near, dt, time);
      updateDark((i) => isGoing(house.things[i]), dt);
      world.flicker(time);
      vaultLabel.visible = phase === 'ready';
      showHint(near);

      treasure.show(was?.treasure ?? state.treasure, dt, time);
      world.showHome(phase === 'play' && me_.carrying.length > 0, time);
      puffs.update(dt);
      movePoints(dt);
      showTag(state, me_);
      showClock(state, rewinding);
      updateBottom(state, me_, near, now);
      music.update(phase === 'ready' || phase === 'play', state.ghosts.length);
      if (phase === 'play') spook(state, me_, now, dt);
      renderer.render(scene, view.camera);
    });

    /** Turns the big clock back, and puffs at every door as everyone gets home. */
    function showRewind(state: State, tick: number) {
      const turn = (tick / ROUND_TICKS) * CLOCK_TURNS;
      rewindClock.style.setProperty('--minute', `${turn}turn`);
      rewindClock.style.setProperty('--hour', `${turn / 12}turn`);
      if (tick > 0) landed = false;
      else if (!landed) {
        landed = true;
        for (const p of state.players) puffs.add(stage.mansion.doors[p.door]!, infoOf.get(p.id)?.color ?? '#ffffff', 2.8);
      }
    }

    /** Creaks and giggles, from wherever you are and the rivals' ghosts nearby. */
    function spook(state: State, p: PlayerView, now: number, dt: number) {
      const { mansion } = stage;
      const tick = ghostTick(now);
      const woodAt = (at: Spot) => isWood(mansion.roomAt(at));
      const ghosts = state.ghosts.flatMap((id) => {
        const haunt = haunts.get(id);
        if (!haunt || haunt.run.owner === me || !isMoving(haunt.run, Math.ceil(tick))) return [];
        const at = haunt.poseAt(tick);
        return at ? [{ x: at.x, z: at.z, onWood: woodAt(at) }] : [];
      });
      for (const cue of spooks.update({ at: shown, onWood: p.down === 0 && p.fall === 0 && woodAt(shown), ghosts }, dt)) sounds.play(cue);
    }

    /** Fits the house between the words at the top and the controls at the bottom. */
    function resize() {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height || !latest) return;
      const { actors, view, world } = stage;
      renderer.setSize(width, height, false);
      // On a wide screen there's room beside it for the controls, so it can reach further down, and on
      // a phone held sideways the scores go beside it too.
      const squat = height <= 520 && width > height * 1.4;
      const wide = width > height * 1.5;
      view.fit(width, height, {
        top: squat ? 8 : Math.max(top.offsetHeight, 40) + 12, right: 6, left: 6,
        bottom: squat ? 26 : wide ? 44 : BOTTOM_ROOM + 18,
      });
      world.face(view.side);
      const size = view.label(clamp(Math.min(width, height) / 34, 14, 26), height);
      for (const label of [homeLabel, vaultLabel, ...[...actors.values()].map((a) => a.label)]) sizeLabel(label, size);
      placeHomeLabel();
    }
    // Only when the game's own size changes, so the camera never moves because a score got longer.
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);

    /** Just outside your front door, or over it on the far side, where the wall is tall. */
    function placeHomeLabel() {
      if (home === null) return;
      const { mansion: { doors, half }, view } = stage;
      const { wall } = doors[home]!;
      const far = view.side ? wall.x === -half.x : wall.z === -half.z;
      const across = view.side ? Math.abs(wall.z) === half.z : Math.abs(wall.x) === half.x;
      homeLabel.position.set(wall.x, far ? FAR_WALL + 0.35 : across ? 1.7 : 0.2, wall.z);
      if (!far && !across) homeLabel.position[view.side ? 'x' : 'z'] += 0.75;
      // At the sides of the screen, it leans in so it isn't cut off.
      const right = view.side ? wall.z < 0 : wall.x > 0;
      homeLabel.center.set(across ? (right ? 0.85 : 0.15) : 0.5, 0.5);
    }

    // --- Words ---

    function showClock(state: State, rewinding: number | null) {
      const seconds = Math.ceil(state.clock);
      const left = rewinding !== null ? Math.round(ROUND_SECONDS * (1 - rewinding / ROUND_TICKS)) : state.phase === 'play' ? seconds : state.phase === 'ready' ? ROUND_SECONDS : 0;
      clockLabel.classList.toggle('is-low', state.phase === 'play' && seconds <= 5);
      setText(clockLabel, `0:${String(left).padStart(2, '0')}`);
    }

    function updateBottom(state: State, p: PlayerView, near: number | null, now: number) {
      const wait = clamp((readyAt - now) / (DASH_WAIT * 1000), 0, 1);
      const over = state.phase === 'over' || state.phase === 'scores' || state.phase === 'rewind';
      buttons.hidden = carryBox.hidden = over;
      useButton.disabled = near === null;
      setText(useLabel, near === null ? 'Use' : USES_SHORT[stage.mansion.things[near]!.kind]);
      dashButton.disabled = state.phase !== 'play';
      dashButton.classList.toggle('is-waiting', wait > 0 || p.down > 0);
      dashButton.style.setProperty('--wait', String(p.down > 0 ? 1 : wait));
      slots.forEach((slot, i) => {
        const worth = p.carrying[i];
        slot.classList.toggle('is-small', worth === 1);
        slot.classList.toggle('is-big', worth !== undefined && worth > 1 && worth < VAULT_WORTH);
        slot.classList.toggle('is-crown', worth === VAULT_WORTH);
      });
      const double = state.round === state.rounds ? LAST_ROUND_WORTH : 1;
      const worth = p.carrying.reduce((a, b) => a + b, 0) * double;
      setText(carryText, worth > 0 ? `+${worth}` : '');
      const text = helpText(state, p);
      setText(help, text);
      help.hidden = text === '';
    }

    function helpText(state: State, p: PlayerView): string {
      if (state.phase !== 'play') return '';
      if (p.fall > 0) return 'Down the trapdoor you go!';
      if (p.down > 0) return p.crushed ? 'The chandelier got you! Run when it rattles.' : 'A ghost got you! Rivals’ ghosts knock you down.';
      if (p.carrying.length === CARRY_MOST) return 'Hands full! Take it back to your door.';
      if (!state.house.vault && stage.mansion.plates.some((plate) => isOnPlate(shown, plate))) {
        return state.round < state.rounds ? 'Stay here, and your ghost will hold this plate at the same time next round. Both plates open the vault!' : 'The vault opens while both plates are held down.';
      }
      if (ROUND_SECONDS - state.clock > HELP_SECONDS) return '';
      if (state.round === 1) {
        if (controls.pad) return 'Left stick moves, ✕ dashes and □ uses things. Grab treasure and take it home!';
        return touch
          ? 'Drag to move. Grab treasure and take it home!'
          : 'WASD or arrows move, Space or a click dashes, and E uses things. Grab treasure and take it home!';
      }
      if (state.round === 2) return 'Dodge rivals’ ghosts! Yours can’t hurt you.';
      if (state.round === 3) return 'Someone on each floor plate opens the vault. Ghosts count!';
      return '';
    }

    function showBanner(state: State) {
      const { phase, round, rounds } = state;
      const replaying = isReplaying(state);
      banner.hidden = phase !== 'ready' && phase !== 'rewind' && !replaying;
      if (banner.hidden) return;
      const count = Math.ceil(state.clock);
      const counting = phase === 'ready' && count <= 3;
      banner.classList.toggle('is-counting', counting);
      banner.classList.toggle('is-replay', replaying);
      setText(bannerTitle, replaying ? winnerText(state)
        : phase === 'rewind' ? '⏪ Rewind!'
          : counting ? String(count)
            : round === 1 ? `Welcome to ${stage.mansion.name}!` : `Round ${round} of ${rounds}`);
      setText(bannerNote, replaying ? 'Here’s everyone’s whole night at once!'
        : phase === 'rewind' ? ''
        : round === rounds ? 'Last round: double points!'
          : round === 1 ? 'Grab treasure and take it to your door!'
            : round === 2 ? 'Here come yesterday’s ghosts!'
              : 'More ghosts, and harder treasure!');
    }

    function winnerText({ winners }: State): string {
      const names = winners.map(nameOf);
      if (winners.includes(me)) return names.length > 1 ? 'You tied for the win!' : 'You win!';
      return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} tie!` : `${names[0] ?? 'Nobody'} wins!`;
    }

    function showBoard(state: State) {
      board.hidden = (state.phase !== 'scores' && state.phase !== 'over') || isReplaying(state);
      if (board.hidden) return;
      if (state.phase === 'over') {
        setText(boardTitle, winnerText(state));
        setText(boardNote, 'Final scores');
      } else {
        setText(boardTitle, 'The clock strikes!');
        setText(boardNote, `Scores after round ${state.round} of ${state.rounds}`);
      }
      const mineFading = state.fading.some((id) => haunts.get(id)?.run.owner === me);
      boardFade.hidden = !mineFading;
      if (mineFading) setText(boardFade, '👻 Your oldest ghost is fading away! It won’t be back.');
      const rows = [...state.players].sort((a, b) => b.score - a.score);
      const key = rows.map((r) => `${r.id}:${r.score}:${r.gained}`).join('|');
      if (boardList.dataset.rows === key) return;
      boardList.dataset.rows = key;
      boardList.replaceChildren(...rows.map((r) => {
        const li = document.createElement('li');
        li.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        if (r.id === me) li.className = 'is-me';
        el('yg-row-name', li, 'span').textContent = nameOf(r.id);
        el('yg-row-gained', li, 'span').textContent = r.gained > 0 ? `+${r.gained}` : '';
        el('yg-row-score', li, 'span').textContent = String(r.score);
        return li;
      }));
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        arrived = now;
        if (!before) {
          stage = buildStage(mansions[state.mansion]);
          resize();
        }
        if (state.phase === 'ready') tape = [];
        else if (state.phase === 'play') tape[state.tick] = state;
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
        if (state.phase === 'ready') playStart = at + state.clock * 1000;
        else if (state.phase === 'play') playStart = at - state.tick * TICK_MS;
        takePaths(state, now);
        if (before) for (const cue of cuesFor(before, state, me)) sounds.play(cue);

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          if (!self || state.phase !== 'play' || before?.phase !== 'play') {
            // Placed by the server, at the start of a round.
            if (self) self.reset(me_);
            else self = new Self(me_, stage.mansion);
            slack = { x: 0, z: 0, yaw: 0 };
            readyAt = 0;
          } else if ((before.players.find((p) => p.id === me)?.fall ?? 0) > 0 !== me_.fall > 0) {
            // Into a trapdoor, or out of it somewhere else.
            self.reset(me_);
            slack = me_.fall > 0 ? { x: shown.x - me_.x, z: shown.z - me_.z, yaw: 0 } : { x: 0, z: 0, yaw: 0 };
          } else {
            const { x, z, yaw } = self.body;
            if (self.correct(me_, now - lag)) {
              slack.x += x - self.body.x;
              slack.z += z - self.body.z;
              slack.yaw += angleTo(self.body.yaw, yaw);
            } else {
              self.reset(me_);
              slack = { x: 0, z: 0, yaw: 0 };
            }
          }
        } else {
          self = null;
        }

        // Doors never change hands, so they're painted once.
        if (home === null && me_) {
          home = me_.door;
          stage.world.paintDoors(state.players.map((p) => ({ door: p.door, color: infoOf.get(p.id)?.color ?? '#ffffff', mine: p.id === me })));
          homeLabel.visible = true;
          placeHomeLabel();
        }

        const best = Math.max(1, ...state.players.map((p) => p.score));
        for (const [id, { chip, score }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-best', p?.score === best);
          setText(score, p ? String(p.score) : '–');
        }
        const seconds = Math.ceil(state.clock);
        const counting = state.phase === 'ready' ? seconds <= 3 : state.phase === 'play' && seconds <= 5;
        if (before && counting && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) {
          sounds.play(state.phase === 'play' ? 'clock' : 'tick');
        }
        const last = state.round === state.rounds;
        roundLabel.classList.toggle('is-last', last);
        setText(roundLabel, last ? 'Last round: ×2' : `Round ${state.round} of ${state.rounds}`);
        rewindTint.hidden = state.phase !== 'rewind';
        showBanner(state);
        showBoard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        music.stop();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
