import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { createControls, SLING_FULL } from './controls.ts';
import type { Sling } from './controls.ts';
import { createCourse } from './course.ts';
import type { Course } from './course.ts';
import { createPipeline } from './finish.ts';
import type { Pipeline } from './finish.ts';
import { HOLES } from './holes.ts';
import type { Hole } from './holes.ts';
import { createBall, createLabel, createPerson } from './models.ts';
import type { Reaction } from './models.ts';
import { floorAt, newBall, STEP, stepBall } from './physics.ts';
import type { Ball } from './physics.ts';
import {
  addSlowness, has, LADDER, LEAST_SHARPNESS, levelAt, mostSharpness, QUALITIES, QUALITY_NAMES, readChoice, readSettled,
  settle, SETTLE_MS, SHARPNESS_STEP, SLOW_FOR, startAt, stepDown,
} from './quality.ts';
import type { Choice, Device, Settled } from './quality.ts';
import {
  angleTo, BALL_RADIUS, clamp, FLYOVER_SECONDS, MAX_SPEED, meterAt, POWER_NAMES, TICK_MS,
} from './shared.ts';
import type { Action, BallView, GameEvent, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import type { Cue } from './sounds.ts';
import './style.css';
import { createWorld } from './world.ts';

/** Others' balls are drawn slightly in the past, so there's always a next state to glide to. */
const DELAY_MS = TICK_MS * 2;
/** Aim updates go to the server at most this often. */
const AIM_EVERY_MS = 120;
/** The Quality setting (Auto, Low, Medium or High), saved on the device. */
const QUALITY_KEY = 'bonk-golf-quality';
/** Where Auto settled on this device, so the next round starts there (see quality.ts). */
const SETTLED_KEY = 'bonk-golf-settled';
/** People jog to their ball at this speed; further than JOG_REACH, or up or down a level, they pop there in a puff. */
const JOG_SPEED = 6;
const JOG_REACH = 14;
/** People stand this far to the side of their ball. */
const STANCE = 0.75;
/** The putter swings through this fast after a putt (swings a second). */
const SWING_SPEED = 5;
const REACT_SECONDS = 2.4;
/** The aim line's dots. */
const DOTS = 18;
const BITS = 80;
/** Your own ball runs ahead of the server for at most this long after a putt. */
const PREDICT_MS = 1200;
const FOV = 60;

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

/** The graphics chip's name, for picking where Auto starts. */
function graphicsChip(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return (info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '') ?? '';
  } catch {
    return '';
  }
}

interface Spot { x: number; y: number; z: number }

/** One player: their ball, their flag and their person, and how they're moving. */
function createActor(player: Player, look: number, scene: THREE.Scene) {
  const ball = createBall(player.color);
  const label = createLabel(player.name, player.color);
  const person = createPerson(player.color, look);
  const puff = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  puff.visible = false;
  scene.add(ball, label, person.group, puff);
  const at = { x: 0, y: 0, z: 0, yaw: 0 };
  return {
    ball, label, person, puff, at,
    placed: false,
    stride: 0,
    swing: 0,
    /** The putt's swing through, from 0, or -1 when not swinging through. */
    through: -1,
    react: 'none' as Reaction,
    reactAt: 0,
    puffAt: -9,
    rollAxis: new THREE.Vector3(),
    last: null as Spot | null,
  };
}
type Actor = ReturnType<typeof createActor>;

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats }) {
    // --- How much to draw (see quality.ts) ---
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let quality: Choice = 'auto';
    let settled: Settled | null = null;
    try {
      quality = readChoice(localStorage.getItem(QUALITY_KEY));
      settled = readSettled(localStorage.getItem(SETTLED_KEY));
    } catch { /* Private browsing. */ }
    const device: Device = {
      userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency || 0, gpu: graphicsChip(), handheld: touch,
    };
    const start = startAt(quality, device, settled);
    let rung = start.rung;
    let below = start.sharpness;
    const settledBefore = settled;
    let steppedDown = false;

    // First, because it throws if this device can't do 3D. The screen's own edge smoothing
    // can't change later, so it's on unless the round starts at Low.
    const renderer = new THREE.WebGLRenderer({ antialias: rung > 0, powerPreference: 'high-performance' });
    const sharpnessAt = () => Math.min(mostSharpness(rung), window.devicePixelRatio || 1) * (rung === 0 ? below : 1);
    let sharpness = sharpnessAt();
    renderer.setPixelRatio(sharpness);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = has(rung, 'shadows');
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const wrap = el('bg', root);
    renderer.domElement.className = 'bg-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1400);
    const world = createWorld(scene);
    world.setShadows(has(rung, 'shadows'));
    world.setClouds(has(rung, 'clouds'));
    let course: Course | null = null;
    let courseHole = -1;
    let courseKey = '';
    let hole: Hole = HOLES[0]!;
    let pipeline: Pipeline | null = null;

    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i, scene)]));
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';

    // The dotted aim line.
    const dots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }), DOTS,
    );
    dots.frustumCulled = false;
    scene.add(dots);
    // Bits for splashes, holes-in-one and puffs.
    const bitMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), BITS);
    bitMesh.frustumCulled = false;
    bitMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3);
    scene.add(bitMesh);
    const bits = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0 }));
    let nextBit = 0;
    const spot = new THREE.Object3D();
    const tint = new THREE.Color();
    function burst(x: number, y: number, z: number, color: number, count = 14, power = 5) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const out = power * (0.4 + Math.random() * 0.6);
        const i2 = nextBit++ % BITS;
        bits[i2] = { x, y: y + 0.3, z, vx: Math.sin(angle) * out, vy: 2 + Math.random() * power, vz: Math.cos(angle) * out, left: 0.9 };
        bitMesh.setColorAt(i2, tint.set(color));
      }
      bitMesh.instanceColor!.needsUpdate = true;
    }

    // --- Words and buttons on top ---
    const top = el('bg-top', wrap);
    const corner = el('bg-corner', top);
    const qualityPill = el('bg-pill', corner, 'button') as HTMLButtonElement;
    const mapPill = el('bg-pill bg-map', corner, 'button') as HTMLButtonElement;
    setText(mapPill, '🗺️ Map');
    const middle = el('bg-middle', top);
    const title = el('bg-title', middle);
    const clockLabel = el('bg-clock', middle);
    const chipList = el('bg-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`bg-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('bg-chip-name', chip, 'span').textContent = nameOf(p.id);
      return [p.id, { chip, strokes: el('bg-chip-strokes', chip, 'span'), total: el('bg-chip-total', chip, 'span') }] as const;
    }));
    const banner = el('bg-banner', wrap);
    banner.setAttribute('role', 'status');
    const toast = el('bg-toast', wrap);
    toast.hidden = true;
    const card = el('bg-card', wrap);
    card.hidden = true;
    const meter = el('bg-meter', wrap);
    const meterFill = el('bg-meter-fill', meter);
    meter.hidden = true;
    const heldPill = el('bg-held', wrap);
    heldPill.hidden = true;
    const help = el('bg-help', wrap);

    let toastUntil = 0;
    function showToast(text: string, ms = 1800) {
      setText(toast, text);
      toast.hidden = false;
      toastUntil = performance.now() + ms;
    }

    // --- Sounds ---
    const sounds = createSounds(audio());

    // --- What we know ---
    let latest: State | null = null;
    let history: { at: number; state: State }[] = [];
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;

    /** Where we aim, as a yaw. */
    let aim = 0;
    let aimHole = -1;
    /** When the putt button went down, for the swinging meter; null when it isn't held. */
    let chargeFrom: number | null = null;
    let slingYaw = 0;
    let sentAim = { aim: NaN, charging: false, at: 0 };
    let n = 0;
    /** Your own ball, rolled here ahead of the server just after a putt. */
    let predict: { ball: Ball; t: number; strokes: number; from: number } | null = null;
    /** How far our ball is drawn from where the server says, fading away. */
    let slack = { x: 0, y: 0, z: 0 };
    let overview = false;
    const view = { yaw: 0, pitch: 0.42, orbit: 0, lift: 0, touchedAt: -9999, distance: 7 };
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();

    function mine(state: State | null): BallView | undefined {
      return state?.balls.find((b) => b.id === me);
    }
    function canPutt(): boolean {
      const b = mine(latest);
      return !!b && latest?.phase === 'play' && b.still && !b.done && !predict;
    }

    function shoot(power: number) {
      const state = latest;
      const b = mine(state);
      if (!state || !b || !canPutt() || power < 0.02) return;
      send({ shoot: aim, power, n: ++n });
      sentAim = { aim, charging: false, at: performance.now() };
      // Show it leaving at once: roll it here until the server's states catch up.
      const shown = actors.get(me)!.at;
      const ball = newBall(shown.x, shown.y, shown.z);
      ball.vx = Math.sin(aim) * power * MAX_SPEED;
      ball.vz = Math.cos(aim) * power * MAX_SPEED;
      ball.still = false;
      ball.power = b.held;
      if (b.held === 'big') ball.r = BALL_RADIUS * 2;
      predict = { ball, t: drawT, strokes: b.strokes + 1, from: performance.now() };
      const actor = actors.get(me)!;
      actor.through = 0;
      sounds.play('putt');
    }

    function onPress(press: 'view' | 'quality') {
      if (press === 'view') {
        overview = !overview;
        mapPill.setAttribute('aria-pressed', String(overview));
      } else {
        showToast(`Quality: ${QUALITY_NAMES[nextQuality()]}`);
      }
    }

    const controls = createControls(wrap, {
      press: onPress,
      sling(drag: Sling, power: number) {
        aim = slingYaw + Math.atan2(drag.dx, drag.dy);
        shoot(power);
      },
      release() {
        if (chargeFrom === null) return;
        const power = meterAt((performance.now() - chargeFrom) / 1000);
        chargeFrom = null;
        shoot(power);
      },
    });

    // --- Quality ---
    function showQuality() {
      setText(qualityPill, `Quality: ${QUALITY_NAMES[quality]}${quality === 'auto' ? ` (${QUALITY_NAMES[levelAt(rung)]})` : ''}`);
      showStats();
    }
    function showStats() {
      const level = quality === 'auto' ? `Auto (${QUALITY_NAMES[levelAt(rung)]})` : QUALITY_NAMES[quality];
      stats(`${level} · step ${rung}/${LADDER.length} · ${sharpness.toFixed(2)}× px`);
    }
    function nextQuality(): Choice {
      quality = QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]!;
      try { localStorage.setItem(QUALITY_KEY, quality); } catch { /* Private browsing. */ }
      // Picking by hand starts Auto afresh.
      settled = null;
      try { localStorage.removeItem(SETTLED_KEY); } catch { /* Private browsing. */ }
      const next = startAt(quality, device, null);
      below = next.sharpness;
      applyRung(next.rung);
      slowness = 0;
      settleAt = performance.now() + SETTLE_MS;
      return quality;
    }
    qualityPill.addEventListener('mousedown', (e) => e.preventDefault());
    qualityPill.addEventListener('click', () => {
      nextQuality();
      qualityPill.blur();
    });
    mapPill.addEventListener('mousedown', (e) => e.preventDefault());
    mapPill.addEventListener('click', () => {
      onPress('view');
      mapPill.blur();
    });

    let slowness = 0;
    let settleAt = Infinity;
    let saved = false;
    function applyRung(next: number) {
      rung = next;
      const on = (step: (typeof LADDER)[number]) => has(rung, step);
      renderer.shadowMap.enabled = on('shadows');
      world.setShadows(on('shadows'));
      world.setClouds(on('clouds'));
      course?.setWater(on('water'));
      if (on('smooth') && !pipeline) {
        pipeline = createPipeline(renderer, scene, camera);
        pipeline.setPixelRatio(sharpness);
        pipeline.setSize(wrap.clientWidth || 1, wrap.clientHeight || 1);
      } else if (!on('smooth') && pipeline) {
        pipeline.dispose();
        pipeline = null;
      }
      pipeline?.setBloom(on('bloom'));
      setSharpness(sharpnessAt());
      showQuality();
    }
    function setSharpness(next: number) {
      if (next === sharpness) return;
      sharpness = next;
      renderer.setPixelRatio(sharpness);
      pipeline?.setPixelRatio(sharpness);
      showStats();
    }
    /** On Auto, if this device can't keep up, switches off the costliest thing still on, then draws fewer pixels. */
    function easeOff(frameTime: number) {
      slowness = addSlowness(slowness, frameTime);
      if (slowness < SLOW_FOR) return;
      if (rung > 0) applyRung(stepDown(rung));
      else if (below > LEAST_SHARPNESS) {
        below = Math.max(LEAST_SHARPNESS, below * SHARPNESS_STEP);
        setSharpness(sharpnessAt());
      } else return;
      slowness = 0;
      steppedDown = true;
      saveSettled();
    }
    function saveSettled() {
      if (quality !== 'auto') return;
      settled = settle(settledBefore, rung, below, steppedDown);
      try { localStorage.setItem(SETTLED_KEY, JSON.stringify(settled)); } catch { /* Private browsing. */ }
    }
    applyRung(rung);

    /** Builds the hole, or builds it again when quality changes what it's built with. */
    function buildCourse(index: number) {
      const key = `${index}/${has(rung, 'grass')}/${has(rung, 'bigTextures')}/${has(rung, 'bloom')}`;
      if (key === courseKey) return;
      const newHole = index !== courseHole;
      course?.dispose();
      hole = HOLES[index]!;
      course = createCourse(hole, index, rung);
      course.setWater(has(rung, 'water'));
      scene.add(course.group);
      world.setScene(hole.scene);
      courseKey = key;
      courseHole = index;
      if (newHole) {
        settleAt = performance.now() + SETTLE_MS;
        for (const actor of actors.values()) actor.placed = false;
      }
    }

    // --- Working out where things are ---

    function around(when: number) {
      let i = history.findIndex((h) => h.at >= when);
      if (i === -1) i = history.length - 1;
      const b = history[i]!;
      const a = history[i - 1] ?? b;
      const gap = b.at - a.at;
      return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + TICK_MS / gap) : 1 };
    }

    function ballAt(id: string, moment: ReturnType<typeof around>): (BallView & { sx: number; sy: number; sz: number }) | null {
      const b = moment.b.balls.find((p) => p.id === id);
      if (!b) return null;
      const a = moment.a.hole === moment.b.hole ? moment.a.balls.find((p) => p.id === id) ?? b : b;
      // Jumps, like a reset after a splash, aren't glided across.
      const jump = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 4 || a.mode !== b.mode;
      const t = jump ? 1 : Math.min(moment.t, b.still ? 1 : 1.5);
      return { ...b, sx: mix(a.x, b.x, t), sy: mix(a.y, b.y, t), sz: mix(a.z, b.z, t) };
    }

    // --- Every frame ---

    let lastFrame = performance.now();
    let drawT = 0;
    let wasCharging = false;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      const time = now / 1000;
      const input = controls.poll(dt);
      const state = latest;
      if (!state || history.length === 0) return;
      if (quality === 'auto' && now > settleAt && elapsed < 0.5) easeOff(elapsed);
      if (state.phase === 'done' && !saved) {
        saved = true;
        saveSettled();
      }

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();
      const shown = moment.b;
      buildCourse(shown.hole);
      drawT = moment.a.hole === shown.hole ? mix(moment.a.t, shown.t, moment.t) : shown.t;
      if (aimHole !== shown.hole) {
        aimHole = shown.hole;
        aim = hole.tee.yaw;
        view.yaw = aim;
        overview = false;
        predict = null;
      }

      // Aiming and the power meter.
      const my = mine(shown);
      const ready = canPutt();
      if (ready) aim += input.turn;
      if (controls.swinging && ready && chargeFrom === null && !wasCharging) chargeFrom = now;
      if (!ready) chargeFrom = null;
      wasCharging = controls.swinging;
      const sling = controls.sling;
      if (sling && ready) {
        if (Math.hypot(sling.dx, sling.dy) > 4) aim = slingYaw + Math.atan2(sling.dx, sling.dy);
      } else {
        slingYaw = view.yaw + view.orbit;
      }
      const power = chargeFrom !== null ? meterAt((now - chargeFrom) / 1000) : sling && ready ? Math.min(1, Math.hypot(sling.dx, sling.dy) / SLING_FULL) : null;
      meter.hidden = power === null;
      if (power !== null) meterFill.style.height = `${Math.round(power * 100)}%`;
      const charging = power !== null;
      if (ready && (Math.abs(angleTo(sentAim.aim, aim)) > 0.03 || charging !== sentAim.charging || Number.isNaN(sentAim.aim)) && now - sentAim.at > AIM_EVERY_MS) {
        sentAim = { aim, charging, at: now };
        send({ aim, charging, n: ++n });
      }

      // Our own ball, run ahead of the server just after a putt.
      if (predict) {
        const server = my;
        if ((server && server.strokes >= predict.strokes && !server.still) || now - predict.from > PREDICT_MS || shown.phase !== 'play') {
          const theirs = ballAt(me, moment);
          if (theirs && predict.ball.mode === 'roll') {
            slack = { x: predict.ball.x - theirs.sx, y: predict.ball.y - theirs.sy, z: predict.ball.z - theirs.sz };
            if (Math.hypot(slack.x, slack.z) > 4) slack = { x: 0, y: 0, z: 0 };
          }
          predict = null;
        } else {
          for (let left = dt; left > 1e-6; left -= STEP) {
            stepBall(predict.ball, hole, predict.t, Math.min(STEP, left), () => {});
            predict.t += Math.min(STEP, left);
          }
        }
      }
      const fade = Math.exp(-6 * dt);
      slack = { x: slack.x * fade, y: slack.y * fade, z: slack.z * fade };

      course!.update(drawT, shown.boxes, time, dt);

      // Balls, flags and people.
      let myRoll = 0;
      for (const [id, actor] of actors) {
        const b = ballAt(id, moment);
        drawActor(id, actor, b, dt, time, now);
        if (id === me && b && !b.still && b.mode === 'roll') myRoll = Math.hypot(b.vx, b.vz);
      }
      sounds.roll(shown.phase === 'play' ? (predict ? Math.hypot(predict.ball.vx, predict.ball.vz) : myRoll) : 0);

      drawAim(ready, power ?? 0.45);
      drawBits(dt);
      moveCamera(shown, input.look, dt, now);
      const target = actors.get(me)!.at;
      world.update(target.x, target.z, dt);
      updateHud(shown, ready, now);
      if (pipeline) pipeline.render();
      else renderer.render(scene, camera);
    });

    function drawActor(id: string, actor: Actor, b: ReturnType<typeof ballAt>, dt: number, time: number, now: number) {
      const isMe = id === me;
      if (!b) {
        actor.ball.visible = actor.label.visible = actor.person.group.visible = false;
        return;
      }
      // Where the ball is drawn.
      let x = b.sx;
      let y = b.sy;
      let z = b.sz;
      const r = b.r;
      if (isMe && predict) {
        ({ x, y, z } = predict.ball);
      } else if (isMe) {
        x += slack.x;
        y += slack.y;
        z += slack.z;
      }
      let visible = b.mode !== 'cannon' && b.done !== 'picked';
      const loopRun = b.mode === 'loop';
      if (loopRun) {
        const m = hole.movers.findIndex((mv) => mv.kind === 'loop');
        const p = course!.loopSpot(m, b.loop, r, new THREE.Vector3());
        ({ x, y, z } = p);
      }
      if (b.mode === 'splash') y -= 0.4;
      if (b.mode === 'in') {
        y -= r * 1.6;
        visible = b.done === 'in';
      }
      actor.ball.visible = visible;
      actor.ball.scale.setScalar(r);
      // Roll it, by how far it moved.
      const last = actor.last;
      if (last && visible) {
        const dx = x - last.x;
        const dz = z - last.z;
        const far = Math.hypot(dx, dz);
        if (far > 1e-4 && far < 3) {
          actor.rollAxis.set(dz, 0, -dx).normalize();
          actor.ball.rotateOnWorldAxis(actor.rollAxis, far / r);
        }
      }
      actor.last = { x, y, z };
      actor.ball.position.set(x, y + r, z);
      actor.label.visible = visible && b.mode !== 'in';
      actor.label.position.set(x, y + r * 2 + 0.25, z);

      // The person: beside the ball, facing the aim line, or jogging there.
      const yaw = isMe ? aim : b.aim;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const resting = b.still || b.done !== null || b.mode !== 'roll';
      const goal = b.mode === 'roll' || b.mode === 'splash'
        ? { x: b.sx + rightX * (STANCE + r), z: b.sz + rightZ * (STANCE + r) }
        : { x: actor.at.x, z: actor.at.z };
      const goalY = course!.groundAt(goal.x, goal.z, drawT);
      const person = actor.person;
      person.group.visible = true;
      const far = Math.hypot(goal.x - actor.at.x, goal.z - actor.at.z);
      let moving = 0;
      if (!actor.placed || (resting && (far > JOG_REACH || Math.abs(goalY - actor.at.y) > 1.2) && far > 0.5)) {
        if (actor.placed) {
          actor.puffAt = time;
          actor.puff.position.set(actor.at.x, actor.at.y + 1, actor.at.z);
          burst(goal.x, goalY, goal.z, 0xffffff, 8, 3);
        }
        actor.at.x = goal.x;
        actor.at.z = goal.z;
        actor.at.y = goalY;
        actor.placed = true;
      } else if (far > 0.05 && b.mode !== 'in') {
        // Jog over, keeping a little way back while the ball is still rolling.
        const step = Math.min(far, JOG_SPEED * dt);
        if (resting || far > 2.5) {
          actor.at.x += ((goal.x - actor.at.x) / far) * step;
          actor.at.z += ((goal.z - actor.at.z) / far) * step;
          moving = 1;
        }
        const floor = floorAt(hole, actor.at.x, actor.at.z, drawT);
        actor.at.y = floor ?? actor.at.y;
        actor.stride += step;
      }
      // Facing the ball when standing by it, or where they're going when jogging.
      const face = moving ? Math.atan2(goal.x - actor.at.x, goal.z - actor.at.z) : Math.atan2(-rightX, -rightZ);
      actor.at.yaw += angleTo(actor.at.yaw, face) * (1 - Math.exp(-10 * dt));
      person.group.position.set(actor.at.x, actor.at.y, actor.at.z);
      person.group.rotation.y = actor.at.yaw;
      const puffAge = time - actor.puffAt;
      actor.puff.visible = puffAge < 0.4;
      if (actor.puff.visible) actor.puff.scale.setScalar(0.4 + puffAge * 3);

      // The putter: drawn back while the meter fills, then swung through.
      let swing = 0;
      if (actor.through >= 0) {
        actor.through += dt * SWING_SPEED;
        swing = Math.min(1, -0.6 + actor.through * 1.6);
        if (actor.through > 1.3) actor.through = -1;
      } else if (isMe && chargeFrom !== null) {
        swing = -meterAt((now - chargeFrom) / 1000);
      } else if (isMe && controls.sling && canPutt()) {
        swing = -Math.min(1, Math.hypot(controls.sling.dx, controls.sling.dy) / SLING_FULL);
      } else if (!isMe && b.charging) {
        swing = -0.35 - Math.sin(time * 4) * 0.3;
      }
      actor.swing += (swing - actor.swing) * (1 - Math.exp(-18 * dt));
      const reactFor = time - actor.reactAt;
      const react = reactFor < REACT_SECONDS ? actor.react : 'none';
      person.pose({ stride: actor.stride, moving, swing: actor.swing, react, reactFor, dt });
    }

    const dotSpot = new THREE.Object3D();
    function drawAim(ready: boolean, power: number) {
      const actor = actors.get(me)!;
      dots.visible = ready && !overview;
      if (!dots.visible) return;
      const { x, z } = actor.last ?? actor.at;
      const length = 1.5 + power * 9;
      for (let i = 0; i < DOTS; i++) {
        const s = ((i + 1) / DOTS) * length;
        const px = x + Math.sin(aim) * s;
        const pz = z + Math.cos(aim) * s;
        const floor = floorAt(hole, px, pz, drawT);
        dotSpot.position.set(px, (floor ?? actor.at.y) + 0.12, pz);
        dotSpot.scale.setScalar(floor === null ? 0.001 : 1 - i / (DOTS * 1.6));
        dotSpot.updateMatrix();
        dots.setMatrixAt(i, dotSpot.matrix);
      }
      dots.instanceMatrix.needsUpdate = true;
    }

    function drawBits(dt: number) {
      bits.forEach((b, i) => {
        b.left -= dt;
        b.vy -= 18 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        spot.position.set(b.x, b.y, b.z);
        spot.rotation.set(b.left * 9, b.left * 7, 0);
        spot.scale.setScalar(Math.max(0, b.left) * 1.3);
        spot.updateMatrix();
        bitMesh.setMatrixAt(i, spot.matrix);
      });
      bitMesh.instanceMatrix.needsUpdate = true;
    }

    /** A point `along` units down the hole's path, from the tee. */
    function alongPath(along: number): { x: number; z: number; yaw: number } {
      const path = hole.path;
      let left = along;
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i]!;
        const b = path[i + 1]!;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        if (left <= length || i + 2 === path.length) {
          const t = length > 0 ? clamp(left / length, 0, 1) : 1;
          return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: Math.atan2(b.x - a.x, b.z - a.z) };
        }
        left -= length;
      }
      return { x: path[0]!.x, z: path[0]!.z, yaw: 0 };
    }
    const pathLength = () => hole.path.reduce((sum, p, i, all) => (i ? sum + Math.hypot(p.x - all[i - 1]!.x, p.z - all[i - 1]!.z) : 0), 0);

    function moveCamera(state: State, lookBy: [number, number], dt: number, now: number) {
      const ease = 1 - Math.exp(-5 * dt);
      if (lookBy[0] || lookBy[1]) {
        view.orbit -= lookBy[0] * 0.006;
        view.lift = clamp(view.lift + lookBy[1] * 0.004, -0.3, 0.8);
        view.touchedAt = now;
      } else if (now - view.touchedAt > 1500) {
        view.orbit *= 1 - ease * 0.5;
        view.lift *= 1 - ease * 0.5;
      }
      let wantEye: THREE.Vector3;
      let wantLook: THREE.Vector3;
      if (state.phase === 'flyover') {
        // Sweep from the tee to the cup, a little above.
        const p = clamp(1 - state.clock / FLYOVER_SECONDS, 0, 1);
        const total = pathLength();
        const at = alongPath(total * Math.min(1, p * 1.05));
        const ahead = alongPath(total * Math.min(1, p * 1.05) + 8);
        const y = course!.groundAt(at.x, at.z, drawT);
        wantEye = new THREE.Vector3(at.x - Math.sin(at.yaw) * 6, y + 7, at.z - Math.cos(at.yaw) * 6);
        wantLook = new THREE.Vector3(ahead.x, course!.groundAt(ahead.x, ahead.z, drawT), ahead.z);
        view.yaw = hole.tee.yaw;
      } else if (overview || state.phase === 'scores' || state.phase === 'done') {
        // The whole hole from above.
        const xs = hole.pads.flatMap((p) => [p.x0, p.x1]);
        const zs = hole.pads.flatMap((p) => [p.z0, p.z1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
        const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...zs) - Math.min(...zs)) * Math.min(1, camera.aspect));
        const height = span / (2 * Math.tan((camera.fov * Math.PI) / 360)) + 8;
        const spin = state.phase === 'play' ? 0 : now / 9000;
        wantEye = new THREE.Vector3(cx - Math.sin(spin) * height * 0.35, height, cz - Math.cos(spin) * height * 0.35 - 2);
        wantLook = new THREE.Vector3(cx, 0, cz);
      } else {
        // Behind our ball, along the aim, or watching someone still out there once we're done.
        const actor = actors.get(me)!;
        const my = mine(state);
        let follow = actor.last ?? actor.at;
        if (my?.done) {
          const others = state.balls.filter((b) => !b.done);
          const near = others.sort((a, b) => Math.hypot(a.x - follow.x, a.z - follow.z) - Math.hypot(b.x - follow.x, b.z - follow.z))[0];
          if (near) follow = actors.get(near.id)?.last ?? follow;
        } else {
          view.yaw += angleTo(view.yaw, aim) * (1 - Math.exp(-8 * dt));
        }
        const yaw = view.yaw + view.orbit;
        const pitch = clamp(view.pitch + view.lift, 0.1, 1.3);
        const out = Math.cos(pitch) * view.distance;
        wantEye = new THREE.Vector3(follow.x - Math.sin(yaw) * out, follow.y + 0.6 + Math.sin(pitch) * view.distance, follow.z - Math.cos(yaw) * out);
        wantLook = new THREE.Vector3(follow.x + Math.sin(yaw) * 3, follow.y + 0.3, follow.z + Math.cos(yaw) * 3);
      }
      const k = state.phase === 'flyover' ? 1 - Math.exp(-6 * dt) : 1 - Math.exp(-7 * dt);
      if (eye.lengthSq() === 0) {
        eye.copy(wantEye);
        look.copy(wantLook);
      }
      eye.lerp(wantEye, k);
      look.lerp(wantLook, k);
      camera.position.copy(eye);
      camera.lookAt(look);
    }

    // --- Words ---

    function updateHud(state: State, ready: boolean, now: number) {
      const h = HOLES[state.hole]!;
      setText(title, `Hole ${state.number}/${state.count} · ${h.name} · Par ${h.par}`);
      const seconds = Math.ceil(state.clock);
      clockLabel.hidden = state.phase !== 'play';
      clockLabel.classList.toggle('is-low', seconds <= 10);
      setText(clockLabel, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
      mapPill.hidden = !touch && controls.input !== 'touch';
      const b = mine(state);
      heldPill.hidden = !b?.held || state.phase !== 'play';
      if (b?.held) setText(heldPill, `🎁 ${POWER_NAMES[b.held]} on your next shot!`);
      if (!toast.hidden && now > toastUntil) toast.hidden = true;

      let text = '';
      if (state.phase === 'flyover' || (ready && b && b.strokes === 0 && state.number === 1)) {
        text = controls.input === 'pad'
          ? 'Left stick aims. Hold ✕ or R2 and let go to putt. Right stick looks around, △ shows the map.'
          : controls.input === 'touch'
            ? 'Drag back from your ball like a slingshot, and let go to putt. Two fingers look around.'
            : 'Move the mouse or A/D to aim. Hold Space or click, and let go to putt. Right-drag looks, C shows the map.';
      } else if (state.phase === 'play' && b?.done === 'in') {
        text = state.balls.some((o) => !o.done) ? 'You’re in! Watching the others…' : '';
      } else if (state.phase === 'play' && b?.done === 'picked') {
        text = 'Picked up after 8 strokes. Watching the others…';
      }
      setText(help, text);
      help.hidden = text === '';
    }

    function bannerText(state: State): string {
      const h = HOLES[state.hole]!;
      if (state.phase === 'flyover') return `Hole ${state.number}: ${h.name}, par ${h.par}`;
      return '';
    }

    /** The scores after each hole, and the final card at the end. */
    function drawCard(state: State) {
      card.hidden = state.phase !== 'scores' && state.phase !== 'done';
      if (card.hidden) return;
      const final = state.phase === 'done';
      const rows = [...state.balls].sort((a, b) => a.total - b.total);
      const parts: string[] = [];
      const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      if (final) {
        const winners = state.winners;
        const head = winners.length === 0 ? 'Nobody won!' : winners.length > 1
          ? `Tie! ${winners.map((id) => esc(nameOf(id))).join(' & ')}`
          : winners[0] === me ? 'You win! 🏆' : `${esc(nameOf(winners[0]!))} wins! 🏆`;
        parts.push(`<h2>${head}</h2>`);
      } else {
        const first = state.firstIn ? `${esc(nameOf(state.firstIn))} was first in (−1)` : 'Nobody got in first';
        parts.push(`<h2>Hole ${state.number}: ${esc(HOLES[state.hole]!.name)}</h2><p>${first}</p>`);
      }
      parts.push('<table><tr><th></th>');
      if (final) state.order.forEach((_, i) => parts.push(`<th>${i + 1}</th>`));
      else parts.push('<th>This hole</th>');
      parts.push('<th>Total</th></tr>');
      for (const r of rows) {
        parts.push(`<tr${r.id === me ? ' class="is-me"' : ''}><td style="--player:${colorOf(r.id)}"><span class="bg-dot"></span>${esc(nameOf(r.id))}</td>`);
        if (final) r.cards.forEach((c) => parts.push(`<td>${c}</td>`));
        else parts.push(`<td>${r.cards.at(-1) ?? '–'}</td>`);
        parts.push(`<td><b>${r.total}</b></td></tr>`);
      }
      parts.push('</table>');
      if (final && state.awards) {
        const names = (ids: string[]) => ids.map((id) => esc(nameOf(id))).join(' & ');
        const awards: [string, string[]][] = [
          ['🏆 Fewest strokes', state.awards.fewest], ['⛳ Most hole-in-ones', state.awards.aces],
          ['💥 Most bonks', state.awards.bonks], ['💦 Wettest', state.awards.wettest],
        ];
        parts.push('<ul>');
        for (const [label, ids] of awards) if (ids.length) parts.push(`<li>${label}: <b>${names(ids)}</b></li>`);
        parts.push('</ul>');
      }
      const html = parts.join('');
      if (card.innerHTML !== html) card.innerHTML = html;
    }

    /** Sounds, bursts and reactions for what just happened. */
    function onEvent(e: GameEvent, state: State) {
      const actor = actors.get(e.who);
      const mineToo = e.who === me;
      const self = actors.get(me)!.at;
      const near = clamp(1.2 - Math.hypot(e.x - self.x, e.z - self.z) / 30, 0.15, 1);
      const play = (cue: Cue, loud = mineToo ? 1 : near) => sounds.play(cue, loud);
      const y = course?.groundAt(e.x, e.z, drawT) ?? 0;
      const react = (who: Actor | undefined, how: Reaction) => {
        if (!who) return;
        who.react = how;
        who.reactAt = performance.now() / 1000;
      };
      switch (e.kind) {
        case 'putt':
          if (!mineToo) {
            play('putt');
            if (actor) actor.through = 0;
          }
          break;
        case 'bonk':
          play('clack', Math.max(near, e.other === me || mineToo ? 1 : 0));
          react(actors.get(e.other ?? ''), 'stumble');
          burst(e.x, y, e.z, 0xffffff, 6, 3);
          break;
        case 'wall':
          play('wall', mineToo ? 0.8 : near * 0.5);
          break;
        case 'cup': {
          const b = state.balls.find((p) => p.id === e.who);
          play('plop');
          if (b?.strokes !== 1) play('fanfare');
          react(actor, b?.strokes === 1 ? 'dance' : 'cheer');
          burst(e.x, y, e.z, 0xffd23f, 16, 4);
          if (mineToo) showToast(b?.strokes === 1 ? 'HOLE IN ONE! ⛳' : `In! ${b?.strokes} stroke${b?.strokes === 1 ? '' : 's'}`);
          break;
        }
        case 'ace':
          play('ace', 1);
          burst(e.x, y, e.z, 0xff5af0, 40, 8);
          if (!mineToo) showToast(`${nameOf(e.who)} got a hole in one!`);
          break;
        case 'first':
          if (mineToo) setTimeout(() => showToast('First in! −1 stroke 🥇'), 900);
          break;
        case 'splash':
        case 'lava':
        case 'void':
          play(e.kind === 'splash' ? 'splash' : e.kind === 'lava' ? 'sizzle' : 'fall');
          burst(e.x, y, e.z, e.kind === 'lava' ? 0xff6a1a : 0x8fe3ff, 18, 4);
          react(actor, 'facepalm');
          if (mineToo) showToast(e.kind === 'void' ? 'Off the edge! +1' : e.kind === 'lava' ? 'Sizzle! +1' : 'Splash! +1');
          break;
        case 'boing':
          play('boing');
          course?.bump(e.x, e.z);
          break;
        case 'cannon':
          play('boom');
          burst(e.x, y + 0.8, e.z, 0x777777, 14, 3);
          break;
        case 'swat':
          play('whoosh');
          break;
        case 'slam':
          play('slam');
          break;
        case 'jump':
          play('jump');
          break;
        case 'loop':
          play('whee');
          break;
        case 'erupt':
          play('rumble');
          break;
        case 'box':
          play('box');
          if (mineToo && e.power) showToast(`🎁 ${POWER_NAMES[e.power]}! It's on your next shot.`);
          break;
        case 'ooh':
          sounds.play('ooh', 0.9);
          break;
        case 'picked':
          if (mineToo) showToast('Picked up: that’s 10 for this hole.');
          react(actor, 'facepalm');
          break;
      }
    }

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      pipeline?.setSize(width, height);
      camera.aspect = width / height;
      camera.fov = width < height ? 72 : FOV;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    let heard = 0;
    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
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
        // Each event once.
        for (const e of state.events) {
          if (e.n <= heard) continue;
          heard = e.n;
          if (before) onEvent(e, state);
        }
        if (before) {
          const seconds = Math.ceil(state.clock);
          if (state.phase === 'play' && before.phase === 'flyover') sounds.play('go');
          if (state.phase === 'play' && seconds <= 5 && seconds >= 1 && Math.ceil(before.clock) !== seconds) sounds.play('tick');
          if (state.phase === 'done' && before.phase !== 'done') sounds.play(state.winners.includes(me) ? 'win' : 'done');
        }

        const best = Math.min(...state.balls.map((b) => b.total));
        for (const [id, { chip, strokes, total }] of chips) {
          const b = state.balls.find((p) => p.id === id);
          chip.classList.toggle('is-gone', !b);
          chip.classList.toggle('is-best', !!b && state.balls.length > 1 && b.total === best && b.cards.length > 0);
          chip.classList.toggle('is-in', b?.done === 'in');
          setText(strokes, b ? (b.done === 'in' ? `✓${b.strokes}` : b.done === 'picked' ? '✗' : String(b.strokes)) : '–');
          setText(total, b ? `Σ${b.total}` : '');
        }
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        drawCard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        sounds.destroy();
        course?.dispose();
        pipeline?.dispose();
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
            o.geometry?.dispose();
          }
        });
        renderer.dispose();
        renderer.forceContextLoss();
        stats('');
        wrap.remove();
      },
    };
  },
};
