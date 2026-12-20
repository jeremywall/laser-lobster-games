import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { aimThrow, CHARGE_SECONDS, chargeOf, pickTarget } from './aim.ts';
import { advance, BALL_RADIUS, seg, velAt } from './ball.ts';
import { createControls } from './controls.ts';
import type { Press } from './controls.ts';
import { cuesFor } from './cues.ts';
import type { Cue } from './cues.ts';
import { createPipeline } from './finish.ts';
import type { Pipeline } from './finish.ts';
import { createBall, createLabel, createPerson, createPow, disposeAll, disposeShared } from './models.ts';
import type { Mood, PersonModel } from './models.ts';
import { OwnThrow, pathOf } from './own.ts';
import { DODGE_SECONDS, RUN_SPEED, speedFor, stepMove } from './physics.ts';
import type { Mover } from './physics.ts';
import {
  addSlowness, has, LADDER, LEAST_SHARPNESS, levelAt, mostSharpness, nextChoice, QUALITY_NAMES, readChoice, readSettled,
  settle, SETTLE_MS, SHARPNESS_STEP, SLOW_FOR, startAt, stepDown,
} from './quality.ts';
import type { Choice, Device, Settled, Step } from './quality.ts';
import {
  angleTo, BACK, heldBall, LINE_MARGIN, matchLength, READY_SECONDS, sideOf, STALL_GRACE, STALL_WARN, TEAM_COLORS, TEAM_NAMES, TICK_MS,
} from './shared.ts';
import type { Action, Act, GameEvent, PlayerView, State, Team, Vec3 } from './shared.ts';
import { createSounds } from './sounds.ts';
import { createWorld } from './world.ts';
import './style.css';

/** Others are drawn slightly in the past, so there's always a next state to glide to. */
const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
const MAX_DELAY_MS = 350;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** Your own player is pulled toward where the server has it at this rate a second, or snapped if this far off. */
const PULL = 5;
const SNAP = 2.5;
/** How far ahead of the server's last word your player is guessed to be, in seconds (about the round trip). */
const LEAD_S = 0.08;
/** The camera: this far behind your own back line, this high, and how much it follows you across. */
const CAM_BACK = 4.5;
const CAM_UP = 5.5;
const CAM_FOLLOW = 0.45;
/** Where it looks: this far across the center line (0 is right on it). */
const CAM_LOOK = 0;
/** On a tall screen it goes higher and a little further back, wider. */
const TALL_UP = 8;
const TALL_BACK = 4.5;
/** The quick glance back: from over the center line, this high, looking at your own half. */
const GLANCE_UP = 7;
const QUALITY_KEY = 'dodgeball-quality';
/** Where Auto settled on this device, so the next match starts there (see quality.ts). */
const SETTLED_KEY = 'dodgeball-settled';
/** Getting this close to the center line, it glows to warn you. */
const LINE_WARN = 1.2;

function el<K extends keyof HTMLElementTagNameMap = 'div'>(className: string, parent: HTMLElement, tag?: K): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag ?? 'div') as HTMLElementTagNameMap[K];
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

function graphicsChip(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return (info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '') ?? '';
  } catch {
    return '';
  }
}

const clockText = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Drawn {
  model: PersonModel;
  label: THREE.Sprite | null;
  disc: THREE.Mesh;
}

interface DrawnBall {
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  /** The segment it was last drawn on, to notice bounces. */
  segT0: number;
  squash: number;
  squashAxis: THREE.Vector3;
}

interface Pose { x: number; z: number; yaw: number; vx: number; vz: number; act: Act; actT: number; ducking: boolean; dodgeDir: number; out: boolean }

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats }) {
    // --- How much to draw (see quality.ts) ---
    const handheld = window.matchMedia('(pointer: coarse)').matches;
    let choice: Choice = 'auto';
    let settled: Settled | null = null;
    try {
      choice = readChoice(localStorage.getItem(QUALITY_KEY));
      settled = readSettled(localStorage.getItem(SETTLED_KEY));
    } catch { /* Private browsing. */ }
    const device: Device = { userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency || 0, gpu: graphicsChip(), handheld };
    const start = startAt(choice, device, settled);
    let rung = start.rung;
    let below = start.sharpness;
    const settledBefore = settled;
    let steppedDown = false;

    // First, because it throws if this device can't do 3D. The screen's own edge smoothing
    // can't change later, so it's on unless the match starts at Low.
    const renderer = new THREE.WebGLRenderer({ antialias: rung > 0, powerPreference: 'high-performance' });
    const sharpnessAt = () => Math.min(mostSharpness(rung), window.devicePixelRatio || 1) * (rung === 0 ? below : 1);
    let sharpness = sharpnessAt();
    renderer.setPixelRatio(sharpness);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const play = createSounds(audio());

    // --- The page ---
    const wrap = el('db', root);
    renderer.domElement.className = 'db-canvas';
    wrap.append(renderer.domElement);
    const hud = el('db-hud', wrap);
    const board = el('db-board', hud);
    const teamBox = (team: Team) => {
      const box = el(`db-team ${team === 0 ? 'is-red' : 'is-blue'}`, board);
      const name = el('db-team-name', box, 'span');
      name.textContent = TEAM_NAMES[team];
      const pips = el('db-pips', box, 'span');
      const stars = el('db-stars', box, 'span');
      return { box, pips, stars };
    };
    const red = teamBox(0);
    const middle = el('db-middle', board);
    const blue = teamBox(1);
    board.insertBefore(red.box, middle);
    const roundLabel = el('db-round', middle);
    const clockLabel = el('db-clock', middle);
    const banner = el('db-banner', hud);
    banner.setAttribute('role', 'status');
    const toast = el('db-toast', hud);
    /** Under the scoreboard: the round's line rule during the countdown, and the opening rush on Out. */
    const rushNote = el('db-rush', hud);
    rushNote.hidden = true;
    const help = el('db-help', hud);
    const meter = el('db-meter', hud);
    const meterFill = el('db-meter-fill', meter);
    meter.hidden = true;
    const done = el('db-done', hud);
    done.hidden = true;
    const qualityButton = el('db-quality', hud, 'button');
    const stick = el('db-stick', hud);
    const knob = el('db-knob', stick);
    stick.hidden = true;
    const throwButton = el('db-btn db-throw', hud, 'button');
    throwButton.textContent = 'Throw';
    const catchButton = el('db-btn db-catch', hud, 'button');
    catchButton.textContent = 'Catch';
    const duckButton = el('db-btn db-duck', hud, 'button');
    duckButton.textContent = 'Duck';
    const behindButton = el('db-btn db-behind', hud, 'button');
    behindButton.textContent = 'Behind';

    const nameOf = (id: string | undefined, state: State | null) =>
      id === undefined ? '?' : state?.roster.find((r) => r.id === id)?.name ?? players.find((p) => p.id === id)?.name ?? '?';

    // --- The scene ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd9d1bd);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 200);
    const world = createWorld();
    scene.add(world.group);
    const pows = Array.from({ length: 4 }, () => {
      const sprite = createPow();
      scene.add(sprite);
      return { sprite, life: 0 };
    });
    let nextPow = 0;
    const ballShadowShape = new THREE.CircleGeometry(BALL_RADIUS * 1.2, 16);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
    const youRing = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.6, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    youRing.rotation.x = -Math.PI / 2;
    youRing.visible = false;
    scene.add(youRing);
    // The opponent your throw would lock onto.
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.5, 0.4), transparent: true, opacity: 0.9, depthWrite: false }),
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.visible = false;
    scene.add(targetRing);
    // Hands out for a catch: a ring at chest height.
    const catchRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 8, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2, 1), transparent: true, opacity: 0.8, depthWrite: false }),
    );
    catchRing.visible = false;
    scene.add(catchRing);

    // --- Quality ---
    let pipeline: Pipeline | null = null;
    let slowness = 0;
    let settleAt = performance.now() + SETTLE_MS;
    let saved = false;
    function applyRung(next: number) {
      rung = next;
      const on = (step: Step) => has(rung, step);
      renderer.shadowMap.enabled = on('shadows');
      world.setShadows(on('shadows'));
      world.setCrowd(on('crowd'));
      world.setReflections(on('reflections'), renderer);
      world.setBigTextures(on('bigTextures'));
      if (on('smooth') && !pipeline) {
        pipeline = createPipeline(renderer, scene, camera);
        pipeline.setPixelRatio(sharpness);
        pipeline.setSize(wrap.clientWidth || 1, wrap.clientHeight || 1);
      } else if (!on('smooth') && pipeline) {
        pipeline.dispose();
        pipeline = null;
      }
      pipeline?.setBloom(on('bloom'));
      // Materials need building again when shadows come and go.
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m && !Array.isArray(m)) m.needsUpdate = true;
      });
      setSharpness(sharpnessAt());
      showQuality();
    }
    function setSharpness(next: number) {
      if (next === sharpness) return;
      sharpness = next;
      renderer.setPixelRatio(sharpness);
      pipeline?.setPixelRatio(sharpness);
      resize();
    }
    function showQuality() {
      setText(qualityButton, `Quality: ${QUALITY_NAMES[choice]}${choice === 'auto' ? ` (${QUALITY_NAMES[levelAt(rung)]})` : ''}`);
      const level = choice === 'auto' ? `Auto (${QUALITY_NAMES[levelAt(rung)]})` : QUALITY_NAMES[choice];
      stats(`${level} · step ${rung}/${LADDER.length} · ${sharpness.toFixed(2)}× px`);
    }
    /** On Auto, if this device can't keep up, switches off the costliest thing still on, then draws fewer pixels. */
    function easeOff(frameTime: number) {
      slowness = addSlowness(slowness, frameTime);
      if (slowness < SLOW_FOR) return;
      if (rung > 0) applyRung(stepDown(rung));
      else if (below > LEAST_SHARPNESS) {
        below = Math.max(LEAST_SHARPNESS, below * SHARPNESS_STEP);
        setSharpness(sharpnessAt());
        showQuality();
      } else return;
      slowness = 0;
      steppedDown = true;
      saveSettled();
    }
    function saveSettled() {
      if (choice !== 'auto') return;
      settled = settle(settledBefore, rung, below, steppedDown);
      try { localStorage.setItem(SETTLED_KEY, JSON.stringify(settled)); } catch { /* Private browsing. */ }
    }
    function cycleQuality() {
      choice = nextChoice(choice);
      try {
        localStorage.setItem(QUALITY_KEY, choice);
        localStorage.removeItem(SETTLED_KEY);
      } catch { /* Private browsing. */ }
      settled = null;
      const next = startAt(choice, device, null);
      below = next.sharpness;
      slowness = 0;
      settleAt = performance.now() + SETTLE_MS;
      applyRung(next.rung);
    }
    qualityButton.addEventListener('mousedown', (e) => e.preventDefault());
    qualityButton.addEventListener('click', () => {
      cycleQuality();
      qualityButton.blur();
    });

    // --- People and balls ---
    const drawn = new Map<string, Drawn>();
    function drawnFor(id: string, state: State): Drawn {
      let d = drawn.get(id);
      if (d) return d;
      const r = state.roster.find((q) => q.id === id)!;
      const model = createPerson(TEAM_COLORS[r.team], r.color, state.roster.indexOf(r));
      scene.add(model.root);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.45, 24),
        new THREE.MeshBasicMaterial({ color: TEAM_COLORS[r.team], transparent: true, opacity: 0.4, depthWrite: false }),
      );
      disc.rotation.x = -Math.PI / 2;
      scene.add(disc);
      let label: THREE.Sprite | null = null;
      if (id !== me) {
        label = createLabel(r.name, r.color);
        scene.add(label);
      }
      d = { model, label, disc };
      drawn.set(id, d);
      return d;
    }
    const balls = new Map<number, DrawnBall>();
    function ballFor(id: number): DrawnBall {
      let b = balls.get(id);
      if (b) return b;
      const mesh = createBall();
      scene.add(mesh);
      const shadow = new THREE.Mesh(ballShadowShape, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      scene.add(shadow);
      b = { mesh, shadow, segT0: -1, squash: 0, squashAxis: new THREE.Vector3(0, 1, 0) };
      balls.set(id, b);
      return b;
    }

    // --- States, spaced by when they were due ---
    let latest: State | null = null;
    let history: { at: number; state: State }[] = [];
    let offset = 0;
    let delay = DELAY_MS;
    let jitter = 0;

    /** Everyone's pose and the match time, at `when` on the server's clock. */
    function sample(when: number): { poses: Map<string, Pose>; time: number; state: State } | null {
      if (history.length === 0) return null;
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const b = history[next]!;
      const a = next > 0 ? history[next - 1]! : b;
      const gap = Math.max(1, b.at - a.at);
      const t = a === b ? 1 : Math.min(1.2, Math.max(0, (when - a.at) / gap));
      const poses = new Map<string, Pose>();
      for (const pb of b.state.players) {
        const pa = a.state.players.find((p) => p.id === pb.id) ?? pb;
        // Jumps (to the bench, back in, a new round) aren't glided across.
        const k = Math.hypot(pa.x - pb.x, pa.z - pb.z) > 2.5 || pa.out !== pb.out ? 1 : t;
        const sameAct = pa.act === pb.act;
        poses.set(pb.id, {
          x: lerp(pa.x, pb.x, k), z: lerp(pa.z, pb.z, k), yaw: pa.yaw + angleTo(pa.yaw, pb.yaw) * k,
          vx: lerp(pa.vx, pb.vx, k), vz: lerp(pa.vz, pb.vz, k), act: sameAct || k > 0.5 ? pb.act : pa.act,
          actT: sameAct ? lerp(pa.actT, pb.actT, k) : k > 0.5 ? Math.max(0, pb.actT - (1 - k) * gap / 1000) : pa.actT + k * gap / 1000,
          ducking: k > 0.5 ? pb.ducking : pa.ducking, dodgeDir: pb.dodgeDir, out: k > 0.5 ? pb.out : pa.out,
        });
      }
      return { poses, time: lerp(a.state.time, b.state.time, t), state: b.state };
    }

    // --- Your own player, moved straight away ---
    let self: (Mover & { id: string }) | null = null;
    let selfDodge = { left: 0, dir: 1 };
    let lastDodgeDir = 1;
    let sentMove: [number, number] = [0, 0];
    let sentAim: number | null = null;
    let sentAt = 0;
    let sentDuck = false;
    let aim: number | null = null;
    let chargeStart: number | null = null;
    let own: OwnThrow | null = null;

    const mine = (state: State | null) => state?.players.find((p) => p.id === state.you);
    const myTeam = (state: State | null): Team =>
      state?.roster.find((r) => r.id === state.you)?.team ?? state?.roster.find((r) => r.id === me)?.team ?? 0;
    const holding = (state: State | null) => {
      const you = mine(state);
      return !!you && you.ball !== null && !you.out;
    };

    // Banners in the middle, and smaller toasts for what happens to others.
    let bannerText = '';
    let bannerUntil = 0;
    const showBanner = (text: string, seconds = 1.6) => {
      bannerText = text;
      bannerUntil = performance.now() + seconds * 1000;
    };
    let toastUntil = 0;
    const showToast = (text: string, seconds = 1.8) => {
      setText(toast, text);
      toastUntil = performance.now() + seconds * 1000;
    };

    /** The camera's way across the floor: forward (up the screen) and right. */
    const ahead = new THREE.Vector3();
    function screenToWorld(sx: number, sy: number): [number, number] {
      camera.getWorldDirection(ahead);
      const flat = Math.hypot(ahead.x, ahead.z) || 1;
      const [fx, fz] = [ahead.x / flat, ahead.z / flat];
      // Right of looking along (fx, fz) is (-fz, fx).
      return [-fz * sx + fx * sy, fx * sx + fz * sy];
    }

    function onPress(p: Press) {
      const state = latest;
      if (p.kind === 'quality') {
        cycleQuality();
        return;
      }
      if (!state || state.phase !== 'play') return;
      const you = mine(state);
      if (!you || you.out) return;
      const now = performance.now();
      if (p.kind === 'throwDown') {
        if (!holding(state) || chargeStart !== null) return;
        chargeStart = now;
        send({ press: 'throw' });
      } else if (p.kind === 'throwUp') {
        if (chargeStart === null) return;
        const hold = (now - chargeStart) / 1000;
        chargeStart = null;
        send({ release: hold, aim });
        // Off it goes, straight away (see own.ts).
        if (you.ball !== null && self) {
          const shot = aimThrow({ id: you.id, team: you.team, x: self.x, z: self.z, yaw: self.yaw }, aim, chargeOf(hold), state.players);
          own = new OwnThrow(you.ball, seg(shot.from, shot.v, 0, 'air'));
          self.yaw = shot.yaw;
        }
      } else if (p.kind === 'catch') {
        send({ press: 'catch' });
      } else if (p.kind === 'dodge') {
        // Which way on screen, as a way along the court; standing still, the other way from last time.
        let dir = p.dir !== 0 ? Math.sign(screenToWorld(p.dir, 0)[0]) || 1 : -lastDodgeDir;
        if (p.dir === 0) {
          const [mx] = screenToWorld(...controls.move);
          if (Math.abs(mx) > 0.2) dir = Math.sign(mx);
        }
        lastDodgeDir = dir;
        send({ press: 'dodge', dir });
        if (self && you.dodgeCd <= 0 && you.act !== 'dodge' && selfDodge.left <= 0) selfDodge = { left: DODGE_SECONDS, dir };
      }
    }
    const controls = createControls(wrap, { stick, knob, throwButton, catchButton, duckButton, behindButton }, onPress, (touch) => {
      if (touch) wrap.dataset.touch = '';
      else delete wrap.dataset.touch;
    });
    if (controls.touch) wrap.dataset.touch = '';

    // --- Sounds and words, as things are drawn ---
    const timers = new Set<ReturnType<typeof setTimeout>>();
    function later(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    }
    let cheer = 0;
    /** How far the center line's fence (the Wall rule, or the opening rush) has faded in, 0 to 1. */
    let fence = 0;
    function pow(at: Vec3) {
      const p = pows[nextPow++ % pows.length]!;
      p.sprite.position.set(at[0], at[1] + 0.3, at[2]);
      p.life = 0.7;
      p.sprite.visible = true;
    }
    function onEvent(e: GameEvent, state: State) {
      const you = state.you;
      const who = e.who === you ? 'You' : nameOf(e.who, state);
      const by = e.by === you ? 'you' : nameOf(e.by, state);
      const mineTeam = myTeam(state);
      switch (e.kind) {
        case 'start': showBanner('DODGEBALL!', 1.2); break;
        case 'hit':
          if (e.at) pow(e.at);
          cheer = Math.max(cheer, 0.6);
          if (e.who === you) showBanner("You're out!");
          else if (e.by === you) showBanner(`You got ${who}!`);
          else showToast(`${nameOf(e.by, state)} knocks out ${who}`);
          break;
        case 'high':
          if (e.who === you || e.by === you) showToast('Too high! Above the shoulders doesn\'t count');
          break;
        case 'catch':
          cheer = 1;
          if (e.who === you) showBanner(`Caught it! ${by === 'you' ? 'You' : by} ${by === 'you' ? 'are' : 'is'} out!`);
          else if (e.by === you) showBanner(`${who} caught it! You're out!`);
          else showToast(`${who} catches it! ${by} is out`);
          break;
        case 'back':
          if (e.who === you) showBanner("You're back in!");
          else if (e.team === mineTeam) showToast(`${who} ${who === 'You' ? 'are' : 'is'} back in!`);
          break;
        case 'deflect':
          if (e.at) pow(e.at);
          if (e.who === you) showToast('Blocked it with your ball!');
          break;
        case 'line':
          if (e.who === you) showBanner("Over the line! You're out!");
          else showToast(`${who} stepped over the line!`);
          break;
        case 'stallWarn':
          if (e.team === mineTeam) showBanner(`Throw it! ${STALL_GRACE} seconds!`, 1.4);
          break;
        case 'stall':
          if (e.team === mineTeam) showToast('Too slow: your team dropped its balls');
          break;
        case 'lineLive': showBanner("Line's live!", 1.4); break;
        case 'timeUp': showBanner('Time!', 1.2); break;
        case 'sudden': showBanner('Sudden death! Next one out loses', 2.4); break;
        case 'round':
          cheer = 1;
          showBanner(`${TEAM_NAMES[e.team ?? 0]} wins round ${state.round}!`, 2.6);
          break;
        case 'comeback':
          cheer = 1;
          showToast(`${who === 'You' ? 'You were' : `${who} was`} the last one standing!`, 2.6);
          break;
        default:
      }
    }

    // --- Drawing ---
    const handsAt = new THREE.Vector3();
    const camPos = new THREE.Vector3(0, 12, -BACK - CAM_BACK);
    const camLook = new THREE.Vector3(0, 0, 0);
    const wantPos = new THREE.Vector3();
    const wantLook = new THREE.Vector3();
    const glancePos = new THREE.Vector3();
    const glanceLook = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1);
    const hit = new THREE.Vector3();
    let glance = 0;
    let lastFrame = performance.now();

    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      const state = latest;
      if (!state || wrap.clientWidth === 0) return;
      if (choice === 'auto' && now > settleAt && elapsed < 0.5) easeOff(elapsed);
      if (state.phase === 'done' && !saved) {
        saved = true;
        saveSettled();
      }
      controls.update();
      const time = now / 1000;
      const team = myTeam(state);
      const side = sideOf(team);
      const you = mine(state);

      // Let go of a charge that lost its ball.
      if (chargeStart !== null && !holding(state) && now - chargeStart > 400) chargeStart = null;

      // Where to go, in court units: the stick's right is the screen's right, and up is away from the camera.
      const [sx, sy] = controls.move;
      const round = (v: number) => Math.round(v * 100) / 100;
      const [wx, wz] = screenToWorld(sx, sy);
      const move: [number, number] = [round(wx), round(wz)];

      // Aim: the mouse on the floor, or the right stick's way; else the server auto-aims.
      const at = self ?? you;
      aim = null;
      const mouse = controls.mouse;
      const pad = controls.stick;
      if (at && mouse) {
        raycaster.setFromCamera(new THREE.Vector2((mouse[0] / wrap.clientWidth) * 2 - 1, -(mouse[1] / wrap.clientHeight) * 2 + 1), camera);
        if (raycaster.ray.intersectPlane(aimPlane, hit)) aim = round(Math.atan2(hit.x - at.x, hit.z - at.z));
      } else if (pad) {
        const [ax, az] = screenToWorld(pad[0], pad[1]);
        aim = round(Math.atan2(ax, az));
      }
      // The aim only matters (and is only sent) while holding a ball.
      const sendAim = holding(state) ? aim : null;
      const changed = Math.hypot(move[0] - sentMove[0], move[1] - sentMove[1]) > 0.05
        || (sendAim === null) !== (sentAim === null) || (sendAim !== null && sentAim !== null && Math.abs(angleTo(sendAim, sentAim)) > 0.04);
      const moving = move[0] !== 0 || move[1] !== 0;
      if (now - sentAt >= (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) {
        sentMove = move;
        sentAim = sendAim;
        sentAt = now;
        send({ move, aim: sendAim });
      }
      const duck = controls.duck && state.phase === 'play';
      if (duck !== sentDuck) {
        sentDuck = duck;
        send({ duck });
      }

      // States and the time everyone is drawn at.
      const wantDelay = Math.min(MAX_DELAY_MS, DELAY_MS + jitter);
      delay += Math.max(-30 * dt, Math.min(150 * dt, wantDelay - delay));
      const when = now - offset - delay;
      while (history.length > 2 && history[1]!.at < when - 400) history.shift();
      const s = sample(when);
      if (!s) return;
      const T = s.time;
      const states = history.map((h) => h.state);

      // Your player runs where you steer it, and is drawn there; the server's word pulls it in.
      const free = !!you && !you.out && state.phase === 'play';
      if (you && free) {
        if (!self || self.id !== you.id) self = { id: you.id, team: you.team, x: you.x, z: you.z, vx: you.vx, vz: you.vz, yaw: you.yaw };
        selfDodge.left = Math.max(0, selfDodge.left - dt);
        stepMove(self, move, speedFor(you.act, duck), dt, state.backLimit, selfDodge.left > 0 ? selfDodge : null, state.wall);
        // Facing: where you aim while holding a ball, else where you run, else across.
        let face = team === 0 ? 0 : Math.PI;
        if (holding(state) && aim !== null) face = aim;
        else if (Math.hypot(self.vx, self.vz) > 1) face = Math.atan2(self.vx, self.vz);
        self.yaw += angleTo(self.yaw, face) * Math.min(1, dt * 12);
        const tx = you.x + you.vx * LEAD_S;
        const tz = you.z + you.vz * LEAD_S;
        if (Math.hypot(tx - self.x, tz - self.z) > SNAP) {
          self.x = tx;
          self.z = tz;
        } else {
          const k = 1 - Math.exp(-dt * PULL);
          self.x += (tx - self.x) * k;
          self.z += (tz - self.z) * k;
        }
      } else {
        self = null;
      }

      // People.
      const after = state.phase === 'roundEnd' || state.phase === 'done';
      const winners = state.phase === 'done' ? state.winner : state.roundWinner;
      const recent = state.events.filter((e) => e.time > state.time - 1.5);
      const teamCheers = (t: Team) => recent.some((e) => (e.kind === 'catch' && e.team === t) || (e.kind === 'hit' && e.team !== t) || (e.kind === 'back' && e.team === t));
      const poseOf = (id: string) => {
        const p = s.poses.get(id);
        if (!p) return undefined;
        if (self && id === self.id) return { ...p, x: self.x, z: self.z, vx: self.vx, vz: self.vz, yaw: self.yaw, ducking: duck || p.ducking };
        return p;
      };
      for (const r of s.state.roster) {
        const pose = poseOf(r.id);
        if (!pose) continue;
        const d = drawnFor(r.id, s.state);
        d.model.root.position.set(pose.x, 0, pose.z);
        d.model.root.rotation.y = pose.yaw;
        const view = s.state.players.find((p) => p.id === r.id)!;
        let mood: Mood = 'play';
        if (pose.out) mood = (after && r.team === winners) || teamCheers(r.team) ? 'cheer' : 'bench';
        else if (after && winners !== null) mood = r.team === winners ? 'win' : 'lose';
        d.model.pose({
          run: pose.out ? 0 : Math.min(1.3, Math.hypot(pose.vx, pose.vz) / RUN_SPEED), act: pose.act, actT: pose.actT,
          ducking: pose.ducking, dodgeDir: pose.dodgeDir, holding: view.ball !== null && !pose.out, mood, time, dt,
        });
        d.disc.visible = !pose.out;
        d.disc.position.set(pose.x, 0.015, pose.z);
        if (d.label) d.label.position.set(pose.x, pose.out ? 1.6 : 2.25, pose.z);
        if (r.id === state.you) {
          youRing.visible = !pose.out;
          youRing.position.set(pose.x, 0.02, pose.z);
          youRing.scale.setScalar(1 + 0.08 * Math.sin(time * 5));
          catchRing.visible = pose.act === 'catch' && !pose.out;
          if (catchRing.visible) {
            catchRing.position.set(pose.x + Math.sin(pose.yaw) * 0.35, 1.15, pose.z + Math.cos(pose.yaw) * 0.35);
            catchRing.rotation.y = pose.yaw;
          }
        }
      }
      if (!state.you) youRing.visible = catchRing.visible = false;

      // Who your throw would lock onto.
      targetRing.visible = false;
      if (self && holding(state)) {
        const others = s.state.players.map((p) => ({ ...p, ...(s.poses.get(p.id) ?? {}) }));
        const target = pickTarget({ id: self.id, team, x: self.x, z: self.z, yaw: self.yaw }, aim, others);
        if (target) {
          targetRing.visible = true;
          targetRing.position.set(target.x, 0.03, target.z);
          targetRing.rotation.z = time * 2;
        }
      }

      // Balls.
      for (const b of state.balls) {
        const d = ballFor(b.id);
        let pos: Vec3 | null = null;
        if (own && own.ball === b.id) {
          const thrown = state.balls.find((x) => x.id === b.id);
          if (thrown && thrown.thrower === state.you && thrown.holder === null && own.serverStart === null && thrown.thrownAt > 0) {
            own.confirm(thrown.thrownAt, (t) => pathOf(states, b.id, t));
          }
          pos = own.step(dt, T, (t) => pathOf(states, b.id, t));
          if (own.done) own = null;
        }
        // Held at the moment it's drawn: in the holder's hand.
        const sb = s.state.balls.find((x) => x.id === b.id) ?? b;
        if (!pos && sb.holder !== null) {
          const pose = poseOf(sb.holder);
          if (pose && !pose.out) pos = heldBall(pose);
        }
        if (!pos) pos = pathOf(states, b.id, T);
        if (!pos) {
          d.mesh.visible = d.shadow.visible = false;
          continue;
        }
        d.mesh.visible = d.shadow.visible = true;
        // A bounce: squash it, and a rubbery boing.
        if (sb.holder === null) {
          const segNow = advance(sb.seg, T);
          if (segNow.t0 !== d.segT0) {
            if (d.segT0 >= 0 && segNow.t0 > d.segT0 && T - segNow.t0 < 0.2) {
              const v = velAt(segNow, segNow.t0);
              const speed = Math.hypot(...v);
              if (speed > 1.2) {
                d.squash = Math.min(0.45, speed * 0.04);
                d.squashAxis.set(v[0], v[1], v[2]).normalize();
                play('bounce', Math.min(1, speed / 10) * (segNow.mode === 'air' ? 1 : 0.5));
              }
            }
            d.segT0 = segNow.t0;
          }
        } else {
          d.segT0 = -1;
        }
        d.squash *= Math.exp(-dt * 14);
        d.mesh.position.set(...pos);
        // Squashed along the way it bounced, a cheap wobble.
        const k = d.squash * Math.cos(time * 40);
        d.mesh.scale.set(1 + k * (1 - Math.abs(d.squashAxis.x)), 1 - k * Math.abs(d.squashAxis.y) + k * 0.5, 1 + k * (1 - Math.abs(d.squashAxis.z)));
        d.mesh.rotation.x += dt * (sb.holder === null && sb.seg.mode !== 'rest' ? 10 : 0);
        const glow = sb.live && sb.fast ? 1.5 : sb.live ? 0.3 : 0;
        (d.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
        d.shadow.position.set(pos[0], 0.012, pos[2]);
        d.shadow.scale.setScalar(Math.max(0.4, 1.3 - pos[1] * 0.25));
      }
      for (const [id, d] of balls) {
        if (!state.balls.some((b) => b.id === id)) d.mesh.visible = d.shadow.visible = false;
      }

      // POW stars pop and fade.
      for (const p of pows) {
        if (!p.sprite.visible) continue;
        p.life -= dt;
        const k = Math.max(0, p.life / 0.7);
        p.sprite.scale.setScalar(0.9 + (1 - k) * 1.1);
        (p.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, k * 2);
        if (p.life <= 0) p.sprite.visible = false;
      }

      // The center line glows as you get close, unless it's a wall: on the Wall rule all match, or
      // during the opening rush, shown as a low glowing fence (the rush's fades away when it ends).
      // The sudden-death walls close in.
      const walled = state.wall > 0 || state.line === 'wall';
      const near = self && !walled ? Math.max(0, 1 - (self.z * side - LINE_MARGIN) / LINE_WARN) : 0;
      world.lineGlow.position.z = 0;
      (world.lineGlow.material as THREE.MeshBasicMaterial).opacity = near * (0.5 + 0.4 * Math.sin(time * 12));
      const fenced = state.line === 'wall' || (state.rush && state.phase === 'play');
      fence = fenced ? Math.min(1, fence + dt * 4) : Math.max(0, fence - dt * 1.5);
      world.rushFence.visible = fence > 0;
      world.rushFenceMat.opacity = fence * (0.28 + 0.07 * Math.sin(time * 3));
      for (const [i, c] of world.closers.entries()) {
        c.visible = state.sudden && state.phase === 'play';
        c.position.z = (i === 0 ? -1 : 1) * state.backLimit;
      }
      cheer *= Math.exp(-dt * 0.8);
      world.update(time, dt, Math.min(1, cheer + (after ? 0.6 : 0)));

      // The camera: behind your own back wall, up high, looking across the center line at the other team.
      const portrait = wrap.clientWidth < wrap.clientHeight * 0.9;
      const followX = (self?.x ?? (you && !you.out ? you.x : 0)) * CAM_FOLLOW;
      const up = portrait ? TALL_UP : CAM_UP;
      const back = portrait ? TALL_BACK : CAM_BACK;
      wantPos.set(followX, up, side * (BACK + back));
      wantLook.set(followX * 0.6, 0.6, -side * CAM_LOOK);
      // Glancing back: from over the center line, looking at your own half.
      glance += ((controls.glance ? 1 : 0) - glance) * (1 - Math.exp(-dt * 10));
      if (glance > 0.001) {
        glancePos.set(followX * 0.5, GLANCE_UP, -side * 2);
        glanceLook.set(followX * 0.5, 0, side * (BACK - 3));
        wantPos.lerp(glancePos, glance);
        wantLook.lerp(glanceLook, glance);
      }
      if (state.phase === 'ready' && state.round === 1) {
        // The sweep: from high over the middle down behind your team.
        const k = Math.max(0, Math.min(1, 1 - (state.clock - 1) / (READY_SECONDS - 1)));
        const e = k * k * (3 - 2 * k);
        wantPos.lerpVectors(new THREE.Vector3(-8, 13, -side * 2), wantPos, e);
        wantLook.lerpVectors(new THREE.Vector3(0, 0, 0), wantLook, e);
        camPos.copy(wantPos);
        camLook.copy(wantLook);
      } else {
        camPos.lerp(wantPos, 1 - Math.exp(-dt * 5));
        camLook.lerp(wantLook, 1 - Math.exp(-dt * 5));
      }
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      const fov = portrait ? 74 : 58;
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      if (pipeline) pipeline.render();
      else renderer.render(scene, camera);

      // The charge meter, beside your player on screen.
      const yourDrawn = state.you ? drawn.get(state.you) : undefined;
      meter.hidden = chargeStart === null;
      if (yourDrawn && chargeStart !== null) {
        yourDrawn.model.root.getWorldPosition(handsAt);
        handsAt.y += 1.2;
        handsAt.project(camera);
        const px = (handsAt.x * 0.5 + 0.5) * wrap.clientWidth;
        const py = (-handsAt.y * 0.5 + 0.5) * wrap.clientHeight;
        meter.style.transform = `translate(${px + 40}px, ${py - 40}px)`;
        const held = (now - chargeStart) / 1000;
        meterFill.style.height = `${Math.min(100, Math.max(5, (held / CHARGE_SECONDS) * 100))}%`;
        meterFill.classList.toggle('is-full', chargeOf(held) >= 1);
      }
      banner.hidden = !(now < bannerUntil || state.phase === 'ready');
      toast.hidden = now > toastUntil;
    });

    function resize() {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      pipeline?.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);
    applyRung(rung);
    resize();

    // --- Words ---
    function helpText(state: State): string {
      if (state.round !== 1 || !(state.phase === 'ready' || (state.phase === 'play' && state.time < READY_SECONDS + 6))) return '';
      if (controls.pad) return 'Stick moves, right stick aims. R2: throw (hold for a fastball). L2: catch. ○: dodge. ✕: duck. R3: look behind.';
      if (controls.touch) return 'Drag on the left to move. Throw (hold for a fastball), Catch, Duck. Swipe sideways on the right to dodge.';
      return 'WASD moves, the mouse aims. Click or Space: throw (hold for a fastball). Right click or E: catch. Shift: dodge. C: duck. Q: look behind.';
    }

    /** Helps along the bottom: the controls, the line rule, then the match length. */
    function helpLine(state: State): string {
      const controlsHelp = helpText(state);
      if (!controlsHelp) return '';
      const line = state.line === 'wall' ? "The center line is a wall: you can't cross it." : "Don't touch the center line: you'd be out.";
      const length = state.roundsToWin <= 1 ? 'One round decides it.' : `First to ${state.roundsToWin} rounds wins.`;
      return `${controlsHelp} ${line} ${length}`;
    }

    /** The round's line rule, shown under the scoreboard during the countdown. */
    function lineNote(state: State): string {
      if (state.phase === 'ready') return state.line === 'wall' ? '🧱 The center line is a wall' : "❌ Cross the center line and you're out";
      if (state.phase === 'play' && state.rush) return '🚧 No crossing during the rush';
      return '';
    }

    function showDone(state: State) {
      done.hidden = false;
      done.replaceChildren();
      const head = el('db-done-head', done, 'h2');
      const w = state.winner ?? 0;
      head.textContent = `${TEAM_NAMES[w]} wins ${state.wins[w]}–${state.wins[w === 0 ? 1 : 0]}!`;
      head.style.color = TEAM_COLORS[w];
      const list = el('db-awards', done, 'ul');
      for (const a of state.awards) {
        const li = el('db-award', list, 'li');
        el('db-award-title', li, 'span').textContent = a.title;
        const who = el('db-award-who', li, 'span');
        who.textContent = nameOf(a.who, state);
        who.style.color = state.roster.find((r) => r.id === a.who)?.color ?? '#fff';
        el('db-award-detail', li, 'span').textContent = a.detail;
      }
      const length = state.roundsToWin <= 1 ? 'One round' : `Best of ${state.roundsToWin * 2 - 1}, ${matchLength(state.roundsToWin)}`;
      el('db-done-rule', done, 'p').textContent = state.line === 'wall'
        ? `${length} · 🧱 played with the center line as a wall`
        : `${length} · ❌ played with crossing the center line out`;
    }

    function showTeam(t: { box: HTMLElement; pips: HTMLElement; stars: HTMLElement }, team: Team, state: State, view: PlayerView[]) {
      const mine = view.filter((p) => p.team === team);
      setText(t.pips, mine.map((p) => (p.out ? '○' : '●')).join(''));
      setText(t.stars, '★'.repeat(state.wins[team]) + '☆'.repeat(Math.max(0, state.roundsToWin - state.wins[team])));
      t.box.classList.toggle('is-yours', myTeam(state) === team);
      t.box.classList.toggle('is-stalling', state.stall[team] >= STALL_WARN && state.phase === 'play');
    }

    let destroyed = false;
    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        if (before) {
          for (const cue of cuesFor(before, state, state.you)) {
            const p = (c: Cue) => { if (!destroyed) play(c); };
            later(delay, () => p(cue));
          }
          const seen = before.events.at(-1)?.n ?? 0;
          for (const e of state.events) if (e.n > seen) later(delay, () => { if (!destroyed) onEvent(e, state); });
          // A new round: anything mid-throw is forgotten.
          if (state.round !== before.round) {
            own = null;
            chargeStart = null;
          }
        }
        latest = state;

        // A state can only arrive late, never early: trust the earliest ones.
        const seen = now - state.at;
        const newest = history.at(-1);
        jitter = Math.max(Math.max(0, seen - offset) * 1.5, jitter * 0.97);
        if (newest?.at === state.at) {
          newest.state = state;
        } else {
          if (!newest || state.at < newest.at || Math.abs(seen - offset) > 1000) {
            history = [];
            offset = seen;
          } else {
            offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          }
          history.push({ at: state.at, state });
          if (history.length > 80) history.splice(0, history.length - 80);
        }

        // The scoreboard: who's still in, and rounds won.
        showTeam(red, 0, state, state.players);
        showTeam(blue, 1, state, state.players);
        setText(roundLabel, state.phase === 'done' ? 'Final' : state.roundsToWin <= 1 ? 'One round' : `Round ${state.round} · ${matchLength(state.roundsToWin)}`);
        if (state.phase === 'play') setText(clockLabel, state.sudden ? 'Sudden death' : clockText(state.clock));
        else setText(clockLabel, '');
        clockLabel.classList.toggle('is-low', state.phase === 'play' && (state.sudden || state.clock <= 10));

        // The banner.
        let text = '';
        if (state.phase === 'ready') text = state.clock > 3 ? `Round ${state.round}` : state.clock > 0.1 ? String(Math.ceil(state.clock)) : 'DODGEBALL!';
        else if (now < bannerUntil) text = bannerText;
        setText(banner, text);
        setText(help, helpLine(state));
        const note = lineNote(state);
        setText(rushNote, note);
        rushNote.hidden = note === '';

        // Touch buttons.
        const you = mine(state);
        const has = holding(state);
        throwButton.classList.toggle('is-ready', has);
        catchButton.classList.toggle('is-cooling', !!you && you.catchCd > 0 && you.act !== 'catch');
        wrap.classList.toggle('is-out', !!you && you.out);

        if (state.phase === 'done' && before?.phase !== 'done') showDone(state);
        if (state.phase !== 'done') done.hidden = true;
      },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(frame);
        for (const t of timers) clearTimeout(t);
        resizer.disconnect();
        controls.destroy();
        stats('');
        pipeline?.dispose();
        world.dispose();
        disposeAll(scene);
        disposeShared();
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
