import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import type { Press } from './controls.ts';
import { cuesFor } from './cues.ts';
import type { Cue } from './cues.ts';
import { createBall, createLabel, createPerson, disposeAll, disposeShared } from './models.ts';
import type { PersonModel } from './models.ts';
import { DUNK_RANGE } from './match.ts';
import { RUN_SPEED, speedFor, stepMove } from './physics.ts';
import type { Mover } from './physics.ts';
import {
  CHOICE_NAMES, FrameWatch, nextChoice, readChoice, SETTINGS, startingLevel, stepDown,
} from './quality.ts';
import type { Choice, Level } from './quality.ts';
import {
  angleTo, BALL_RADIUS, distToHoop, DUNK_PERFECT_WINDOW, DUNK_METER_SPAN, flightAt, MAX_HOLD, METER_PEAK, METER_SPAN, meterFill,
  PERFECT_WINDOW, READY_SECONDS, TEAM_COLORS, TEAM_NAMES, TICK_MS,
} from './shared.ts';
import type { Action, GameEvent, HooperView, State, Team } from './shared.ts';
import { createSounds } from './sounds.ts';
import { createWorld, SKY } from './world.ts';
import './style.css';

/** Others are drawn slightly in the past, so there's always a next state to glide to. */
const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
const MAX_DELAY_MS = 350;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** Your own player is pulled toward where the server has it at this rate a second, or snapped if this far off. */
const PULL = 4;
const SNAP = 2.5;
/** How far ahead of the server's last word your player is guessed to be, in seconds (about the round trip). */
const LEAD_S = 0.08;
/** The broadcast camera: back from the near sideline, up, and how much it follows the ball along the court. */
const CAM_BACK = 12;
const CAM_UP = 7;
const CAM_FOLLOW = 0.4;
/** On a tall screen: up, how far out along the court, and where along it the camera looks. */
const TALL_UP = 10.5;
const TALL_BACK = 24;
const TALL_LOOK = 5;
/** The middle of the court the camera centers on, along its length. */
const CAM_MIDDLE = 7;
/** How far the mouse or right stick nudges the camera. */
const NUDGE_ALONG = 2;
const NUDGE_UP = 1.2;
const QUALITY_KEY = 'basketball-quality';

function el<K extends keyof HTMLElementTagNameMap = 'div'>(className: string, parent: HTMLElement, tag?: K): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag ?? 'div') as HTMLElementTagNameMap[K];
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const clockText = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Drawn {
  model: PersonModel;
  label: THREE.Sprite | null;
  disc: THREE.Mesh;
}

interface Pose { x: number; z: number; y: number; yaw: number; vx: number; vz: number; act: HooperView['act']; actT: number }

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats }) {
    // --- Quality ---
    const loadSaved = (key: string) => {
      try { return localStorage.getItem(key); } catch { return null; }
    };
    let choice: Choice = readChoice(loadSaved(QUALITY_KEY));
    const handheld = window.matchMedia('(pointer: coarse)').matches;
    const autoStart = startingLevel({ userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency || 0, handheld });
    let level: Level = choice === 'auto' ? autoStart : choice;
    const startSettings = SETTINGS[level];

    // First, because it throws if this device can't do 3D.
    const renderer = new THREE.WebGLRenderer({ antialias: level !== 'low', powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const play = createSounds(audio());

    const wrap = el('bb', root);
    renderer.domElement.className = 'bb-canvas';
    wrap.append(renderer.domElement);
    const hud = el('bb-hud', wrap);
    const board = el('bb-board', hud);
    const redBox = el('bb-team is-red', board);
    const redName = el('bb-team-name', redBox, 'span');
    const redScore = el('bb-team-score', redBox, 'span');
    const middle = el('bb-middle', board);
    const clockLabel = el('bb-clock', middle);
    const shotLabel = el('bb-shot', middle);
    const blueBox = el('bb-team is-blue', board);
    const blueScore = el('bb-team-score', blueBox, 'span');
    const blueName = el('bb-team-name', blueBox, 'span');
    redName.textContent = TEAM_NAMES[0];
    blueName.textContent = TEAM_NAMES[1];
    const banner = el('bb-banner', hud);
    banner.setAttribute('role', 'status');
    const help = el('bb-help', hud);
    const meter = el('bb-meter', hud);
    const meterSweet = el('bb-meter-sweet', meter);
    const meterFillEl = el('bb-meter-fill', meter);
    const meterWord = el('bb-meter-word', hud);
    const sprintBar = el('bb-sprint', hud);
    const sprintFill = el('bb-sprint-fill', sprintBar);
    meter.hidden = true;
    sprintBar.hidden = true;
    const done = el('bb-done', hud);
    done.hidden = true;
    const qualityButton = el('bb-quality', hud, 'button');
    const stick = el('bb-stick', hud);
    const knob = el('bb-knob', stick);
    stick.hidden = true;
    const primaryButton = el('bb-btn bb-primary', hud, 'button');
    const secondaryButton = el('bb-btn bb-secondary', hud, 'button');

    const nameOf = (id: string | undefined, state: State | null) =>
      state?.roster.find((r) => r.id === id)?.name ?? players.find((p) => p.id === id)?.name ?? '?';

    // --- The scene ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 70, 260);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 600);
    const world = createWorld(startSettings.netDetail);
    scene.add(world.group);
    const ballMesh = createBall();
    scene.add(ballMesh);
    const ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    ballShadow.rotation.x = -Math.PI / 2;
    scene.add(ballShadow);
    // Sparks trailing a ball on fire.
    const sparkMat = new THREE.SpriteMaterial({ color: 0xffa030, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const sparks = Array.from({ length: SETTINGS.high.sparks }, () => {
      const s = new THREE.Sprite(sparkMat.clone());
      s.visible = false;
      scene.add(s);
      return { sprite: s, life: 0 };
    });
    let sparkNext = 0;
    const youRing = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.62, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    youRing.rotation.x = -Math.PI / 2;
    youRing.visible = false;
    scene.add(youRing);

    function applyQuality() {
      const s = SETTINGS[level];
      renderer.setPixelRatio(Math.min(s.sharpness, window.devicePixelRatio || 1));
      const shadows = s.shadows;
      if (shadows > 0 && (!world.sun.castShadow || world.sun.shadow.mapSize.x !== shadows)) {
        world.sun.shadow.mapSize.set(shadows, shadows);
        world.sun.shadow.map?.dispose();
        world.sun.shadow.map = null;
      }
      world.sun.castShadow = shadows > 0;
      world.palms.forEach((p, i) => { p.visible = i < s.palms; });
      setText(qualityButton, `Quality: ${CHOICE_NAMES[choice]}${choice === 'auto' ? ` (${CHOICE_NAMES[level]})` : ''}`);
      stats(`Quality: ${CHOICE_NAMES[level]}${choice === 'auto' ? ' (auto)' : ''}`);
      resize();
    }
    const frames = new FrameWatch();
    qualityButton.addEventListener('click', () => {
      choice = nextChoice(choice);
      level = choice === 'auto' ? autoStart : choice;
      frames.reset();
      try { localStorage.setItem(QUALITY_KEY, choice); } catch { /* Not saved; fine. */ }
      applyQuality();
    });

    const drawn = new Map<string, Drawn>();
    function drawnFor(id: string, state: State): Drawn {
      let d = drawn.get(id);
      if (d) return d;
      const r = state.roster.find((q) => q.id === id)!;
      const model = createPerson(TEAM_COLORS[r.team], r.color, state.roster.indexOf(r));
      scene.add(model.root);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.5, 24),
        new THREE.MeshBasicMaterial({ color: TEAM_COLORS[r.team], transparent: true, opacity: 0.45, depthWrite: false }),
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
      for (const lb of b.state.hoopers) {
        const la = a.state.hoopers.find((l) => l.id === lb.id) ?? lb;
        const jump = Math.hypot(la.x - lb.x, la.z - lb.z) > 3;
        const k = jump ? 1 : t;
        const sameAct = la.act === lb.act;
        poses.set(lb.id, {
          x: lerp(la.x, lb.x, k), z: lerp(la.z, lb.z, k), y: lerp(la.y, lb.y, k),
          yaw: la.yaw + angleTo(la.yaw, lb.yaw) * k, vx: lerp(la.vx, lb.vx, k), vz: lerp(la.vz, lb.vz, k),
          act: sameAct || k > 0.5 ? lb.act : la.act,
          actT: sameAct ? lerp(la.actT, lb.actT, k) : k > 0.5 ? Math.max(0, lb.actT - (1 - k) * gap / 1000) : la.actT + k * gap / 1000,
        });
      }
      return { poses, time: lerp(a.state.time, b.state.time, t), state: b.state };
    }

    // --- Your own player, moved straight away ---
    let self: (Mover & { id: string }) | null = null;
    let sentMove: [number, number] = [0, 0];
    let sentSprint = false;
    let sentAt = 0;
    let lastSqueak = 0;

    // --- The shot meter, timed here so lag doesn't spoil it ---
    let meterStart: number | null = null;
    let meterDunk = false;
    let meterWordUntil = 0;
    let bannerText = '';
    let bannerUntil = 0;
    const showBanner = (text: string, seconds = 1.6) => {
      bannerText = text;
      bannerUntil = performance.now() + seconds * 1000;
    };

    const mine = (state: State | null) => state?.hoopers.find((l) => l.id === state.you);
    const myTeam = (state: State | null): Team | undefined => state?.roster.find((r) => r.id === state.you)?.team;
    const holding = (state: State | null) => !!state && state.you !== null && state.ball.holder === state.you;

    function release(now: number) {
      if (meterStart === null) return;
      const hold = Math.min(MAX_HOLD, (now - meterStart) / 1000);
      meterStart = null;
      send({ release: hold });
      const off = hold - METER_PEAK;
      const perfect = Math.abs(off) <= (meterDunk ? DUNK_PERFECT_WINDOW : PERFECT_WINDOW);
      setText(meterWord, perfect ? 'Perfect!' : off < 0 ? 'Early' : 'Late');
      meterWord.classList.toggle('is-perfect', perfect);
      meterWordUntil = now + 900;
    }

    function onPress(p: Press) {
      const state = latest;
      if (!state) return;
      const now = performance.now();
      if (p === 'primaryDown') {
        if (holding(state)) {
          if (!state.cleared) {
            showBanner('Clear it past the arc!');
          } else if (meterStart === null) {
            meterStart = now;
            const l = mine(state);
            // The server decides if it's a dunk (and says so in the next state); guess for now.
            meterDunk = !!l && distToHoop(l.x, l.z) < DUNK_RANGE;
          }
        }
        send({ press: 'primary' });
      } else if (p === 'primaryUp') {
        release(now);
      } else if (p === 'secondary') {
        send({ press: 'secondary' });
      } else if (p === 'spin') {
        send({ press: 'spin' });
      } else if (p === 'switch') {
        send({ press: 'switch' });
      }
    }
    const controls = createControls(wrap, { stick, knob, primary: primaryButton, secondary: secondaryButton }, onPress, (touch) => {
      if (touch) wrap.dataset.touch = '';
      else delete wrap.dataset.touch;
    });
    if (controls.touch) wrap.dataset.touch = '';

    // --- Sounds, played as the ball is drawn there ---
    const timers = new Set<ReturnType<typeof setTimeout>>();
    function later(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    }
    let netSwing = 0;
    let rimRattle = 0;
    function onEvent(e: GameEvent, state: State) {
      const who = nameOf(e.who, state);
      const isYou = e.who !== undefined && e.who === state.you;
      const team = e.team !== undefined ? TEAM_NAMES[e.team] : '';
      switch (e.kind) {
        case 'swish': case 'make':
          netSwing = 1;
          showBanner(`${isYou ? 'You score' : `${who} scores`} ${e.points}!`);
          break;
        case 'dunk':
          netSwing = 1;
          rimRattle = 1;
          showBanner(isYou ? 'Slam dunk!' : `${who} slams it!`);
          break;
        case 'clank': case 'dunkMiss':
          rimRattle = 0.5;
          break;
        case 'block': showBanner(isYou ? 'You blocked it!' : `Blocked by ${who}!`); break;
        case 'steal': showBanner(isYou ? 'You stole it!' : `${who} steals it!`, 1.2); break;
        case 'fire': showBanner(`🔥 ${isYou ? 'You are' : `${who} is`} on fire!`, 2.2); break;
        case 'shotClock': showBanner('Shot clock!'); break;
        case 'out': showBanner(`Out of bounds: ${team} ball`); break;
        case 'overtime': showBanner('Overtime!', 2); break;
        case 'buzzer': showBanner('Time!', 1.2); break;
        case 'tipoff': showBanner('Tip-off!', 1); break;
        case 'clear': if (isYou) showBanner('Clear it past the arc!'); break;
        default:
      }
    }

    // --- Drawing ---
    const hands = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const headPos = new THREE.Vector3();
    const camPos = new THREE.Vector3(-3, 15, 26);
    const camLook = new THREE.Vector3(0, 0, 8);
    let camZ = CAM_MIDDLE;
    let camX = 0;
    let lastFrame = performance.now();
    let lastHolder: string | null = null;
    let lastDribble = 0;

    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      if (choice === 'auto' && frames.add(now - lastFrame) && level !== 'low') {
        level = stepDown(level);
        applyQuality();
      }
      lastFrame = now;
      const state = latest;
      if (!state || wrap.clientWidth === 0) return;
      controls.update(dt, holding(state));
      const time = now / 1000;

      // Let go by itself, if held too long.
      if (meterStart !== null && (now - meterStart) / 1000 >= MAX_HOLD) release(now);
      if (meterStart !== null && !holding(state) && now - meterStart > 400) meterStart = null;

      // Sending where we're going, in court units: the stick's right is the screen's right, and
      // up is away from the camera, along the floor.
      const [sx, sy] = controls.move;
      camera.getWorldDirection(ahead);
      const flat = Math.hypot(ahead.x, ahead.z) || 1;
      const [fx, fz] = [ahead.x / flat, ahead.z / flat];
      // Right of looking along (fx, fz) is (-fz, fx).
      const round = (v: number) => Math.round(v * 100) / 100;
      const move: [number, number] = [round(-fz * sx + fx * sy), round(fx * sx + fz * sy)];
      const sprint = controls.sprint;
      const changed = Math.hypot(move[0] - sentMove[0], move[1] - sentMove[1]) > 0.05 || sprint !== sentSprint;
      const moving = move[0] !== 0 || move[1] !== 0;
      if (now - sentAt >= (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) {
        sentMove = move;
        sentSprint = sprint;
        sentAt = now;
        send({ move, sprint });
      }

      const wantDelay = Math.min(MAX_DELAY_MS, DELAY_MS + jitter);
      delay += Math.max(-30 * dt, Math.min(150 * dt, wantDelay - delay));
      const when = now - offset - delay;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      const s = sample(when);
      if (!s) return;
      const T = s.time;
      const ball = s.state.ball;

      // Your player runs where you steer it, and is drawn there; the server's word pulls it in.
      const you = mine(state);
      const free = !!you && (state.phase === 'play' || state.phase === 'overtime') && !state.lineup && you.act !== 'dunk';
      if (you && free) {
        if (!self || self.id !== you.id) self = { id: you.id, x: you.x, z: you.z, vx: you.vx, vz: you.vz, yaw: you.yaw, sprint: you.sprint, sprintRest: 0 };
        const before = Math.atan2(self.vx, self.vz);
        const fast = Math.hypot(self.vx, self.vz) > 3;
        stepMove(self, move, sprint, speedFor(holding(state), you.act), dt);
        if (fast && Math.hypot(self.vx, self.vz) > 3 && Math.abs(angleTo(before, Math.atan2(self.vx, self.vz))) > 1.6 && now - lastSqueak > 300) {
          lastSqueak = now;
          play('squeak');
        }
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
        self.sprint = you.sprint;
      } else {
        self = null;
      }

      for (const r of s.state.roster) {
        const pose = s.poses.get(r.id);
        if (!pose) continue;
        const d = drawnFor(r.id, s.state);
        const view = s.state.hoopers.find((l) => l.id === r.id)!;
        let { x, z, yaw } = pose;
        let { vx, vz } = pose;
        if (self && r.id === self.id) {
          x = self.x;
          z = self.z;
          vx = self.vx;
          vz = self.vz;
          if (pose.act !== 'windup' && pose.act !== 'shoot') yaw = self.yaw;
        }
        d.model.root.position.set(x, pose.y, z);
        d.model.root.rotation.y = yaw;
        d.model.pose({
          run: Math.min(1.3, Math.hypot(vx, vz) / RUN_SPEED), act: pose.act, actT: pose.actT, time,
          holding: ball.holder === r.id, fire: view.fire > 0, dt,
          mood: s.state.phase === 'done' && s.state.winner !== null ? (r.team === s.state.winner ? 1 : -1) : 0,
        });
        d.disc.position.set(x, 0.015, z);
        if (d.label) {
          d.label.position.set(x, pose.y + 2.2, z);
        }
        if (r.id === state.you) {
          youRing.visible = true;
          youRing.position.set(x, 0.02, z);
          youRing.scale.setScalar(1 + 0.08 * Math.sin(time * 5));
        }
      }
      if (!state.you) youRing.visible = false;

      // The ball.
      let bx: number;
      let by: number;
      let bz: number;
      const holderDrawn = ball.holder ? drawn.get(ball.holder) : undefined;
      if (ball.holder) lastHolder = ball.holder;
      const f = ball.flight;
      const shooterDrawn = lastHolder ? drawn.get(lastHolder) : undefined;
      if (holderDrawn) {
        holderDrawn.model.hands.getWorldPosition(hands);
        const pose = s.poses.get(ball.holder!)!;
        if (pose.act === 'windup' || pose.act === 'shoot') {
          holderDrawn.model.root.getWorldPosition(headPos);
          [bx, by, bz] = [headPos.x, headPos.y + 2.0, headPos.z];
        } else if (pose.act === 'spin' || pose.act === 'pass' || pose.act === 'jump') {
          [bx, by, bz] = [hands.x, hands.y, hands.z];
        } else {
          // Dribbling.
          const bounce = Math.abs(Math.sin(time * 7));
          [bx, by, bz] = [hands.x, BALL_RADIUS + (hands.y - BALL_RADIUS) * bounce, hands.z];
          if (bounce < 0.15 && time - lastDribble > 0.3) {
            lastDribble = time;
            play('bounce', ball.holder === state.you ? 0.35 : 0.15);
          }
        }
      } else if (f) {
        let end = f.to;
        if (f.kind === 'pass' && f.target) {
          const tp = drawn.get(f.target);
          if (tp) {
            tp.model.hands.getWorldPosition(hands);
            end = [hands.x, hands.y, hands.z];
          }
        }
        if (f.dunk && T < f.start && shooterDrawn) {
          shooterDrawn.model.root.getWorldPosition(headPos);
          [bx, by, bz] = [headPos.x, headPos.y + 2.0, headPos.z];
        } else {
          [bx, by, bz] = flightAt(f, T, end);
        }
      } else {
        const since = Math.max(0, T - ball.restAt);
        [bx, by, bz] = [ball.x, BALL_RADIUS + 0.6 * Math.exp(-3 * since) * Math.abs(Math.sin(9 * since)), ball.z];
      }
      ballMesh.position.set(bx, by, bz);
      ballMesh.rotation.x += dt * (f ? 9 : 3);
      ballShadow.position.set(bx, 0.012, bz);
      ballShadow.scale.setScalar(Math.max(0.4, 1.4 - by * 0.25));

      // Sparks behind a ball on fire.
      const fireHooper = s.state.hoopers.find((l) => l.id === lastHolder);
      const onFire = !!fireHooper && fireHooper.fire > 0 && (ball.holder === lastHolder || f?.kind === 'shot' || f?.kind === 'drop');
      const sparkCount = SETTINGS[level].sparks;
      if (onFire) {
        const sp = sparks[sparkNext % sparkCount]!;
        sparkNext++;
        sp.life = 0.5;
        sp.sprite.position.set(bx + (Math.random() - 0.5) * 0.1, by + (Math.random() - 0.5) * 0.1, bz + (Math.random() - 0.5) * 0.1);
        sp.sprite.visible = true;
      }
      for (const [i, sp] of sparks.entries()) {
        if (i >= sparkCount) sp.sprite.visible = false;
        if (!sp.sprite.visible) continue;
        sp.life -= dt;
        sp.sprite.position.y += dt * 0.8;
        sp.sprite.scale.setScalar(Math.max(0.01, sp.life * 0.7));
        (sp.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, sp.life * 2);
        if (sp.life <= 0) sp.sprite.visible = false;
      }

      netSwing *= Math.exp(-dt * 2.2);
      rimRattle *= Math.exp(-dt * 4);
      world.hoop.update(time, netSwing, rimRattle);
      world.update(time);
      world.clearRing.visible = !state.cleared && state.ball.holder !== null && (state.phase === 'play' || state.phase === 'overtime');
      (world.clearRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(time * 6);

      // The camera: a broadcast view from the near sideline, sliding along with the ball.
      // On a tall screen the side doesn't fit, so it looks down the court from behind half court.
      const portrait = wrap.clientWidth < wrap.clientHeight * 0.9;
      camZ += (CAM_MIDDLE + (Math.max(1, Math.min(13, bz)) - CAM_MIDDLE) * CAM_FOLLOW - camZ) * (1 - Math.exp(-dt * 2));
      camX += (Math.max(-5, Math.min(5, bx)) * 0.3 - camX) * (1 - Math.exp(-dt * 2));
      const [lx, ly] = controls.look;
      const wantPos = portrait
        ? new THREE.Vector3(camX + lx * NUDGE_ALONG, TALL_UP + ly * NUDGE_UP, TALL_BACK)
        : new THREE.Vector3(-CAM_BACK, CAM_UP + ly * NUDGE_UP, camZ + lx * NUDGE_ALONG);
      const wantLook = portrait
        ? new THREE.Vector3(camX * 0.6 + lx * NUDGE_ALONG, 0.5 + ly * NUDGE_UP * 0.5, TALL_LOOK)
        : new THREE.Vector3(0.5, 0.8 + ly * NUDGE_UP * 0.5, camZ + lx * NUDGE_ALONG);
      if (state.phase === 'ready') {
        // The sweep: from high over half court down to the sideline.
        const k = Math.max(0, Math.min(1, 1 - state.clock / READY_SECONDS));
        const e = k * k * (3 - 2 * k);
        wantPos.lerpVectors(new THREE.Vector3(-3, 15, 27), wantPos, e);
        wantLook.lerpVectors(new THREE.Vector3(0, 0, 9), wantLook, e);
        camPos.copy(wantPos);
        camLook.copy(wantLook);
      } else {
        camPos.lerp(wantPos, 1 - Math.exp(-dt * 4));
        camLook.lerp(wantLook, 1 - Math.exp(-dt * 4));
      }
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      const fov = portrait ? 55 : 42;
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);

      // The meter and sprint bar, beside your player on screen.
      const yourDrawn = state.you ? drawn.get(state.you) : undefined;
      if (yourDrawn) {
        yourDrawn.model.root.getWorldPosition(headPos);
        headPos.y += 1.2;
        headPos.project(camera);
        const px = (headPos.x * 0.5 + 0.5) * wrap.clientWidth;
        const py = (-headPos.y * 0.5 + 0.5) * wrap.clientHeight;
        meter.style.transform = `translate(${px + 34}px, ${py - 40}px)`;
        meterWord.style.transform = `translate(${px - 40}px, ${py - 90}px)`;
        sprintBar.style.transform = `translate(${px - 25}px, ${py + 70}px)`;
      }
      meter.hidden = meterStart === null;
      if (meterStart !== null) {
        const held = (now - meterStart) / 1000;
        const span = meterDunk ? DUNK_METER_SPAN : METER_SPAN;
        const perfect = meterDunk ? DUNK_PERFECT_WINDOW : PERFECT_WINDOW;
        meterFillEl.style.height = `${meterFill(held) * 100}%`;
        meterFillEl.classList.toggle('is-hot', Math.abs(held - METER_PEAK) <= perfect);
        // The sweet spot: the top of the meter, wider for a dunk.
        meterSweet.style.height = `${Math.min(60, (perfect / METER_PEAK) * 100 + (span > METER_SPAN ? 8 : 0))}%`;
      }
      meterWord.hidden = now > meterWordUntil;
      const sprintLeft = self?.sprint ?? you?.sprint ?? 1;
      sprintBar.hidden = !you || sprintLeft >= 0.999;
      sprintFill.style.width = `${sprintLeft * 100}%`;
      banner.hidden = !(now < bannerUntil || state.phase === 'ready' || state.phase === 'done');
    });

    function resize() {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);
    applyQuality();

    // --- Words ---
    function helpText(state: State): string {
      if (state.phase !== 'ready' && !(state.phase === 'play' && state.time < READY_SECONDS + 4)) return '';
      if (controls.pad) return 'Stick moves, L2 sprints. ✕ (A): hold to shoot, let go at the top; jump on defense. ○ (B): pass or steal. □ (X): spin. L1: switch.';
      if (controls.touch) return 'Drag on the left to move (tap twice and hold to sprint, flick to spin). Hold Shoot and let go at the top.';
      return 'WASD moves, Shift sprints. Space: hold to shoot, let go at the top; jump on defense. K: pass or steal. L: spin. Q: switch.';
    }

    function showDone(state: State) {
      done.hidden = false;
      done.replaceChildren();
      const head = el('bb-done-head', done, 'h2');
      const w = state.winner ?? 0;
      head.textContent = `${TEAM_NAMES[w]} wins ${state.score[w]}–${state.score[w === 0 ? 1 : 0]}!`;
      head.style.color = TEAM_COLORS[w];
      const list = el('bb-awards', done, 'ul');
      for (const a of state.awards) {
        const li = el('bb-award', list, 'li');
        el('bb-award-title', li, 'span').textContent = a.title;
        const who = el('bb-award-who', li, 'span');
        who.textContent = nameOf(a.who, state);
        who.style.color = state.roster.find((r) => r.id === a.who)?.color ?? '#fff';
        el('bb-award-detail', li, 'span').textContent = a.detail;
      }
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
        }
        latest = state;
        const you = mine(state);
        if (meterStart !== null && you?.act === 'windup') meterDunk = you.dunk;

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
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        // The scoreboard.
        setText(redScore, String(state.score[0]));
        setText(blueScore, String(state.score[1]));
        const team = myTeam(state);
        redBox.classList.toggle('is-yours', team === 0);
        blueBox.classList.toggle('is-yours', team === 1);
        redBox.classList.toggle('has-ball', state.offense === 0 && state.phase !== 'ready');
        blueBox.classList.toggle('has-ball', state.offense === 1 && state.phase !== 'ready');
        if (state.phase === 'ready') setText(clockLabel, '');
        else if (state.clock < 0) setText(clockLabel, 'Next basket wins');
        else setText(clockLabel, `${state.phase === 'overtime' ? 'OT ' : ''}${clockText(state.phase === 'done' ? 0 : state.clock)}`);
        const showShot = (state.phase === 'play' || state.phase === 'overtime') && !state.lineup;
        setText(shotLabel, showShot ? String(Math.ceil(state.shotClock)) : '');
        shotLabel.classList.toggle('is-low', showShot && state.shotClock <= 4);

        // The banner.
        let text = '';
        if (state.phase === 'ready') text = state.clock > 0.15 ? String(Math.ceil(state.clock)) : 'Tip-off!';
        else if (state.phase === 'done') text = '';
        else if (state.lineup) text = 'Overtime!';
        else if (now < bannerUntil) text = bannerText;
        setText(banner, text);
        setText(help, helpText(state));

        // Buttons for touch: what they do depends on having the ball.
        const has = holding(state);
        setText(primaryButton, has ? 'Shoot' : 'Jump');
        setText(secondaryButton, has ? 'Pass' : 'Steal');
        primaryButton.classList.toggle('is-ball', has);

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
        disposeAll(scene);
        disposeShared();
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
