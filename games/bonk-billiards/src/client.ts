import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { assistAim, Meter } from './aim.ts';
import { createControls, slingLength } from './controls.ts';
import type { Sling } from './controls.ts';
import { createPipeline } from './finish.ts';
import type { Pipeline } from './finish.ts';
import { createHall } from './hall.ts';
import { countdownTexture, createBall, createCountdown, createLabel, createPowerToken, createRing, paintBall } from './models.ts';
import { around, ballAt, DELAY_MS, OwnBall } from './own.ts';
import type { Drawn, Stamped } from './own.ts';
import { BALL_RADIUS, rollDistance, SUDDEN_SCALE, TABLE_H, TABLE_W } from './physics.ts';
import {
  addSlowness, has, LADDER, LEAST_SHARPNESS, levelAt, mostSharpness, QUALITIES, QUALITY_NAMES, readChoice, readSettled,
  settle, SETTLE_MS, SHARPNESS_STEP, SLOW_FOR, startAt, stepDown,
} from './quality.ts';
import type { Choice, Device, Settled } from './quality.ts';
import {
  angleTo, clamp, COOLDOWN, countdownText, dirOf, MAX_SPEED, POWER_EMOJI, POWER_NAMES, READY_SECONDS,
  TICK_SECONDS, yawOf,
} from './shared.ts';
import type { Action, BallView, GameEvent, PowerKind, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import type { Cue } from './sounds.ts';
import './style.css';

/** Aim updates go to the server at most this often. */
const AIM_EVERY_MS = 120;
/** The Quality setting (Auto, Low, Medium or High), saved on the device. */
const QUALITY_KEY = 'bonk-billiards-quality';
/** Where Auto settled on this device, so the next round starts there (see quality.ts). */
const SETTLED_KEY = 'bonk-billiards-settled';
/** The guide line reaches this far at most, and its preview of what happens next this far. */
const GUIDE_REACH = 14;
const PREVIEW_REACH = 2.6;
const DOTS = 40;
const PREVIEW_DOTS = 10;
/** Chalk-dust bits. */
const BITS = 90;
/** A hit at least this hard, in units a second, puffs chalk dust. */
const DUST_SPEED = 5;
/** How long the "ready" pulse lasts, in seconds. */
const PULSE_SECONDS = 0.45;
/** A pocketed ball sinks for this long, then it's gone. */
const DROP_SECONDS = 0.35;
/** Your own countdown is drawn this much bigger than others'. */
const MINE_BIGGER = 1.35;
const FOV = 50;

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
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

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

/** One player's ball, with its label and rings. */
function createActor(player: Player, number: number, isMe: boolean, scene: THREE.Scene) {
  const ball = createBall();
  const label = createLabel(player.name, player.color);
  const color = new THREE.Color(player.color);
  // The cooldown ring, drawn in their colour (grey while waiting to stop); yours a bit bigger.
  const grow = isMe ? 1.2 : 1;
  const ring = createRing(BALL_RADIUS + 0.1 * grow, BALL_RADIUS + 0.24 * grow, color, isMe ? 0.95 : 0.7);
  const pulse = createRing(BALL_RADIUS + 0.05, BALL_RADIUS + 0.2, color, 1);
  const countdown = createCountdown();
  // Your own ball's soft glow underneath.
  const glow = isMe ? createRing(BALL_RADIUS * 0.6, BALL_RADIUS + 0.55, 0xfff2c0, 0.35) : null;
  scene.add(ball, label, ring.mesh, pulse.mesh, countdown);
  if (glow) scene.add(glow.mesh);
  return {
    ball, label, ring, pulse, countdown, glow, color, number, player,
    at: { x: 0, z: 0, y: BALL_RADIUS },
    last: null as { x: number; z: number } | null,
    rollAxis: new THREE.Vector3(),
    /** When it last became ready, for the pulse; -9 for long ago. */
    pulseAt: -9,
    wasReady: false,
    countdownText: '',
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
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = has(rung, 'shadows');
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const wrap = el('bb', root);
    renderer.domElement.className = 'bb-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    const hall = createHall(scene, renderer);
    let pipeline: Pipeline | null = null;

    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i + 1, p.id === me, scene)]));
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';

    // The guide line: dots to the first hit, then a short preview of what happens next.
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), dotMaterial, DOTS);
    const preview = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8 }), PREVIEW_DOTS * 2,
    );
    const ghostRing = createRing(BALL_RADIUS - 0.04, BALL_RADIUS + 0.02, 0xffffff, 0.8);
    // Where your ball would stop at the power held, when that's short of the first thing it meets.
    const stopRing = createRing(BALL_RADIUS - 0.1, BALL_RADIUS + 0.04, 0xffd23f, 0.9);
    dots.frustumCulled = preview.frustumCulled = false;
    scene.add(dots, preview, ghostRing.mesh, stopRing.mesh);

    // Chalk dust.
    const bitMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }), BITS,
    );
    bitMesh.frustumCulled = false;
    bitMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3);
    scene.add(bitMesh);
    const bits = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0, life: 1 }));
    let nextBit = 0;
    const spot = new THREE.Object3D();
    const tint = new THREE.Color();
    function burst(x: number, z: number, color: number, count: number, power: number, y = BALL_RADIUS) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const out = power * (0.3 + Math.random() * 0.7);
        const k = nextBit++ % BITS;
        const life = 0.5 + Math.random() * 0.4;
        bits[k] = { x, y, z, vx: Math.cos(angle) * out, vy: 0.5 + Math.random() * power * 0.6, vz: Math.sin(angle) * out, left: life, life };
        bitMesh.setColorAt(k, tint.set(color));
      }
      bitMesh.instanceColor!.needsUpdate = true;
    }

    // Power-ups on the felt, by their number.
    const tokens = new Map<number, ReturnType<typeof createPowerToken>>();

    // --- Words and buttons on top ---
    const top = el('bb-top', wrap);
    const corner = el('bb-corner', top);
    const qualityPill = el('bb-pill', corner, 'button') as HTMLButtonElement;
    const cameraPill = el('bb-pill', corner, 'button') as HTMLButtonElement;
    const middle = el('bb-middle', top);
    const clockLabel = el('bb-clock', middle);
    const suddenTag = el('bb-sudden', middle);
    setText(suddenTag, 'Sudden Pockets!');
    const chipList = el('bb-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`bb-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('bb-chip-name', chip, 'span').textContent = nameOf(p.id);
      return [p.id, { chip, points: el('bb-chip-points', chip, 'span') }] as const;
    }));
    const banner = el('bb-banner', wrap);
    banner.setAttribute('role', 'status');
    const toast = el('bb-toast', wrap);
    toast.hidden = true;
    const card = el('bb-card', wrap);
    card.hidden = true;
    const meter = el('bb-meter', wrap);
    const meterFill = el('bb-meter-fill', meter);
    meter.hidden = true;
    const heldPill = el('bb-held', wrap);
    heldPill.hidden = true;
    const help = el('bb-help', wrap);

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
    let history: Stamped[] = [];
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;

    /** Where we aim, as a yaw on the table (see `dirOf`). */
    let aim = 0;
    let aimSet = false;
    /** The aim a shot goes along: `aim`, nudged by the aim assist. */
    let shotAim = 0;
    /** The power meter, which can be held before the ball is ready, and a shot let go early, waiting. */
    const meterHold = new Meter();
    /** Cancelled while the button was still held: don't start charging again until it's let go. */
    let cancelledHold = false;
    let sentAim = { aim: NaN, charging: false, at: 0 };
    let n = 0;
    /** Your own ball, drawn ahead of the server just after a shot (see own.ts). */
    const own = new OwnBall(me);
    /** The camera: the whole table, or behind your ball. */
    let behind = false;
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();
    let drawT = 0;

    function mine(state: State | null): BallView | undefined {
      return state?.balls.find((b) => b.id === me);
    }
    function canShoot(): boolean {
      const b = mine(latest);
      return !!b && latest?.phase === 'play' && b.ready && !own.predicting;
    }
    /** The meter can be held whenever your ball's on the table in play, ready or not. */
    function canCharge(): boolean {
      const b = mine(latest);
      return !!b && latest?.phase === 'play' && b.live;
    }

    function shoot(power: number, yaw: number) {
      const b = mine(latest);
      if (!b || !latest || !canShoot() || power < 0.02) return;
      send({ shoot: yaw, power, n: ++n });
      const now = performance.now();
      sentAim = { aim: yaw, charging: false, at: now };
      // Show it leaving at once: roll it here until the server's states catch up.
      const [dx, dz] = dirOf(yaw);
      own.shoot(actors.get(me)!.at, dx * power * MAX_SPEED, dz * power * MAX_SPEED, latest, now);
      sounds.play('shot');
    }

    function onPress(press: 'camera' | 'quality' | 'cancel') {
      if (press === 'camera') {
        behind = !behind;
        cameraPill.setAttribute('aria-pressed', String(behind));
        showCamera();
      } else if (press === 'cancel') {
        if (meterHold.held || meterHold.waiting !== null) showToast('Shot cancelled', 1000);
        meterHold.cancel();
        cancelledHold = controls.swinging;
      } else {
        showToast(`Quality: ${QUALITY_NAMES[nextQuality()]}`);
      }
    }
    function showCamera() {
      setText(cameraPill, behind ? '🎥 Camera: Behind' : '🎥 Camera: Table');
    }
    showCamera();

    // --- Screen to table ---
    const raycaster = new THREE.Raycaster();
    const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_RADIUS);
    const hitPoint = new THREE.Vector3();
    function onTable(x: number, y: number): { x: number; z: number } | null {
      const w = wrap.clientWidth || 1;
      const h = wrap.clientHeight || 1;
      raycaster.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1), camera);
      return raycaster.ray.intersectPlane(tablePlane, hitPoint) ? { x: hitPoint.x, z: hitPoint.z } : null;
    }
    /** The slingshot's aim: from where the drag is now back through where it started, on the felt. */
    function slingAim(s: Sling): number | null {
      const a = onTable(s.startX, s.startY);
      const b = onTable(s.x, s.y);
      if (!a || !b || Math.hypot(a.x - b.x, a.z - b.z) < 1e-3) return null;
      return yawOf(a.x - b.x, a.z - b.z);
    }

    const controls = createControls(wrap, {
      press: onPress,
      sling(drag, power) {
        const yaw = slingAim(drag);
        if (yaw === null) return;
        aim = yaw;
        // No aim assist on the slingshot: it shoots just where it's drawn.
        shoot(power, yaw);
      },
      start() {
        cancelledHold = false;
        if (canCharge()) meterHold.press(performance.now() / 1000);
      },
      release() {
        // The power drawn on the last frame: what you saw. Let go early, it waits for the ball.
        const power = meterHold.release(performance.now() / 1000, canShoot());
        if (power !== null) shoot(power, shotAim);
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
    for (const pill of [qualityPill, cameraPill]) pill.addEventListener('mousedown', (e) => e.preventDefault());
    qualityPill.addEventListener('click', () => {
      nextQuality();
      qualityPill.blur();
    });
    cameraPill.addEventListener('click', () => {
      onPress('camera');
      cameraPill.blur();
    });

    let slowness = 0;
    let settleAt = performance.now() + SETTLE_MS;
    let saved = false;
    let ballTextureSize = 0;
    function applyRung(next: number) {
      rung = next;
      const on = (step: (typeof LADDER)[number]) => has(rung, step);
      renderer.shadowMap.enabled = on('shadows');
      hall.setShadows(on('shadows'));
      hall.setFelt(on('felt') ? (on('bigTextures') ? 1024 : 512) : 0);
      const env = hall.environment(on('reflections'));
      const size = on('bigTextures') ? 512 : 256;
      for (const actor of actors.values()) {
        const m = actor.ball.material;
        if (m.envMap !== env) {
          m.envMap = env;
          m.needsUpdate = true;
        }
        if (size !== ballTextureSize) {
          m.map?.dispose();
          m.map = paintBall(actor.player.color, actor.number, size);
          m.needsUpdate = true;
        }
      }
      ballTextureSize = size;
      if (on('smooth') && !pipeline) {
        pipeline = createPipeline(renderer, scene, camera);
        pipeline.setPixelRatio(sharpness);
        pipeline.setSize(wrap.clientWidth || 1, wrap.clientHeight || 1);
      } else if (!on('smooth') && pipeline) {
        pipeline.dispose();
        pipeline = null;
      }
      pipeline?.setBloom(on('bloom'));
      hall.setBloom(on('bloom'));
      for (const t of tokens.values()) t.glow.emissiveIntensity = on('bloom') ? 3 : 1;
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
      settleAt = performance.now() + SETTLE_MS / 3;
      saveSettled();
    }
    function saveSettled() {
      if (quality !== 'auto') return;
      settled = settle(settledBefore, rung, below, steppedDown);
      try { localStorage.setItem(SETTLED_KEY, JSON.stringify(settled)); } catch { /* Private browsing. */ }
    }
    applyRung(rung);

    // --- Working out where things are ---

    // --- Every frame ---

    let lastFrame = performance.now();
    let pocketScale = 1;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      const time = now / 1000;
      const input = controls.poll(dt, behind);
      const state = latest;
      if (!state || history.length === 0) return;
      if (quality === 'auto' && now > settleAt && elapsed < 0.5) easeOff(elapsed);
      if (state.phase === 'done' && !saved) {
        saved = true;
        saveSettled();
      }

      const moment = around(history, playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();
      const shown = moment.b;
      drawT = mix(moment.a.t, shown.t, Math.min(1, moment.t));
      const scale = shown.sudden ? SUDDEN_SCALE : 1;
      if (scale !== pocketScale) {
        pocketScale = scale;
        hall.setPocketScale(scale);
      }

      // Aiming and the power meter.
      const my = mine(latest);
      let ready = canShoot();
      const myActor = actors.get(me)!;
      if (!aimSet && my) {
        aim = my.aim;
        aimSet = true;
      }
      aim += input.turn;
      if (input.mouse && state.phase !== 'done') {
        const p = onTable(input.mouse.x, input.mouse.y);
        if (p && Math.hypot(p.x - myActor.at.x, p.z - myActor.at.z) > 0.2) aim = yawOf(p.x - myActor.at.x, p.z - myActor.at.z);
      }
      if (input.point) {
        // The stick points as seen on screen: up is away from the camera.
        const fwd = new THREE.Vector3().subVectors(look, eye).setY(0).normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        const [sx, sy] = input.point;
        aim = yawOf(right.x * sx - fwd.x * sy, right.z * sx - fwd.z * sy);
      }
      const sling = controls.sling;
      if (sling && slingLength(sling) > 4) {
        const yaw = slingAim(sling);
        if (yaw !== null) aim = yaw;
      }
      // Aim assist (not on the slingshot): nudged towards a clean hit on a ball the line nearly meets.
      shotAim = sling ? aim : assistAim(myActor.at, aim, state.balls.filter((b) => b.id !== me && b.live && !b.ghost).map((b) => actors.get(b.id)!.at));
      // The meter can be held early: during the cooldown, and while the ball is still rolling.
      if (!controls.swinging) cancelledHold = false;
      if (!meterHold.held && controls.swinging && !cancelledHold && canCharge()) meterHold.press(now / 1000);
      if ((meterHold.held || meterHold.waiting !== null) && !canCharge()) meterHold.cancel();
      // A shot let go early goes the moment the ball's ready, along the aim as it is now.
      const fired = meterHold.fire(ready);
      if (fired !== null) {
        shoot(fired, shotAim);
        ready = canShoot();
      }
      const held = meterHold.draw(now / 1000);
      const power = held ?? (sling ? controls.slingPower(sling) : null);
      meter.hidden = power === null;
      meter.classList.toggle('is-waiting', held !== null && !ready);
      meter.classList.toggle('is-queued', meterHold.waiting !== null);
      if (power !== null) meterFill.style.height = `${Math.round(power * 100)}%`;
      const charging = power !== null;
      if ((Math.abs(angleTo(sentAim.aim, shotAim)) > 0.03 || charging !== sentAim.charging || Number.isNaN(sentAim.aim)) && now - sentAim.at > AIM_EVERY_MS) {
        sentAim = { aim: shotAim, charging, at: now };
        send({ aim: shotAim, charging, n: ++n });
      }

      // Our own ball, run ahead of the server just after a shot (see own.ts).
      const ours = own.frame(now, dt, playback(now), history, scale, shown.phase === 'play');

      for (const [id, actor] of actors) drawActor(id, actor, ballAt(id, moment), shown, time, id === me ? ours : null);
      drawPowers(shown, time);
      drawGuide(ready || (!!my && my.live && state.phase === 'play'), ready, power, shown);
      drawBits(dt);
      moveCamera(shown, dt);
      updateHud(shown, now);
      if (pipeline) pipeline.render();
      else renderer.render(scene, camera);
    });

    function drawActor(id: string, actor: Actor, b: ReturnType<typeof ballAt>, state: State, time: number, ours: Drawn | null) {
      const isMe = id === me;
      const hide = () => {
        actor.ball.visible = actor.label.visible = actor.ring.mesh.visible = actor.countdown.visible = actor.pulse.mesh.visible = false;
        if (actor.glow) actor.glow.mesh.visible = false;
      };
      if (!b) return hide();
      let x = b.sx;
      let z = b.sz;
      let y = BALL_RADIUS;
      let live = b.live;
      let down = b.down;
      if (ours) {
        // Our own ball, drawn ahead of the rest just after a shot.
        ({ x, z } = ours);
        live = ours.down < 0;
        down = Math.max(down, ours.down);
      } else if (isMe) {
        x += own.slack.x;
        z += own.slack.z;
      }
      if (!live) {
        // Sinking into the pocket, then gone until it respawns.
        const sink = clamp(down / DROP_SECONDS, 0, 1);
        y = BALL_RADIUS - sink * BALL_RADIUS * 2.4;
        if (down > DROP_SECONDS) return hide();
      }
      actor.at = { x, z, y };
      const ball = actor.ball;
      ball.visible = true;
      // Roll it, by how far it moved.
      const last = actor.last;
      if (last) {
        const dx = x - last.x;
        const dz = z - last.z;
        const far = Math.hypot(dx, dz);
        if (far > 1e-4 && far < 3) {
          actor.rollAxis.set(dz, 0, -dx).normalize();
          ball.rotateOnWorldAxis(actor.rollAxis, far / BALL_RADIUS);
        }
      }
      actor.last = { x, z };
      ball.position.set(x, y, z);
      // Ghostly while just respawned.
      const ghost = b.ghost;
      const m = ball.material;
      if (m.transparent !== ghost) {
        m.transparent = ghost;
        m.needsUpdate = true;
      }
      m.opacity = ghost ? 0.35 + Math.sin(time * 14) * 0.12 : 1;
      ball.castShadow = !ghost;

      actor.label.visible = live;
      actor.label.position.set(x, y + BALL_RADIUS + 1.25, z);

      // The cooldown ring and the seconds left, or a pulse when it's ready.
      const playing = state.phase === 'play' && live;
      const left = b.readyAt - drawT;
      const ready = playing && b.ready && !(isMe && own.predicting);
      if (ready && !actor.wasReady) {
        actor.pulseAt = time;
        if (isMe) sounds.play('ready', 0.8);
      }
      actor.wasReady = ready;
      const ring = actor.ring;
      ring.mesh.visible = playing && !ready && !ghost;
      ring.mesh.position.set(x, 0.03, z);
      if (left > 0) {
        ring.setFill(left / COOLDOWN);
        ring.material.color.copy(actor.color);
      } else {
        // Waiting to stop: a whole grey ring.
        ring.setFill(1);
        ring.material.color.setRGB(0.45, 0.45, 0.45);
      }
      let text = playing && left > 0 && !(isMe && own.predicting && left > COOLDOWN - 0.05) ? countdownText(left) : '';
      // Your shot, let go early, waiting for the ball: a tick on the countdown.
      if (isMe && playing && !ready && meterHold.waiting !== null) text = text && text !== '0.0' ? `${text} ✓` : '✓';
      actor.countdown.visible = text !== '' && text !== '0.0';
      if (actor.countdown.visible && text !== actor.countdownText) {
        actor.countdownText = text;
        actor.countdown.material.map = countdownTexture(text);
        actor.countdown.material.needsUpdate = true;
      }
      const size = 0.045 * (isMe ? MINE_BIGGER : 1);
      actor.countdown.scale.set(size * 1.5, size, 1);
      actor.countdown.position.set(x, y + BALL_RADIUS + 0.1, z);
      const age = time - actor.pulseAt;
      actor.pulse.mesh.visible = age < PULSE_SECONDS && live;
      if (actor.pulse.mesh.visible) {
        const k = age / PULSE_SECONDS;
        actor.pulse.mesh.position.set(x, 0.04, z);
        actor.pulse.mesh.scale.setScalar(1 + k * (isMe ? 1.8 : 1.3));
        actor.pulse.material.opacity = (1 - k) * (isMe ? 1 : 0.8);
      }
      if (actor.glow) {
        actor.glow.mesh.visible = live;
        actor.glow.mesh.position.set(x, 0.02, z);
        actor.glow.material.opacity = 0.28 + Math.sin(time * 3) * 0.08;
      }
    }

    function drawPowers(state: State, time: number) {
      const seen = new Set<number>();
      for (const p of state.powers) {
        seen.add(p.n);
        let token = tokens.get(p.n);
        if (!token) {
          token = createPowerToken(p.kind, POWER_EMOJI[p.kind]);
          token.glow.emissiveIntensity = has(rung, 'bloom') ? 3 : 1;
          tokens.set(p.n, token);
          scene.add(token.group);
        }
        token.group.position.set(p.x, Math.sin(time * 3 + p.n) * 0.08, p.z);
        token.group.rotation.y = time * 1.5;
      }
      for (const [k, token] of tokens) {
        if (seen.has(k)) continue;
        scene.remove(token.group);
        token.group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
          if (o instanceof THREE.Sprite) o.material.map?.dispose();
        });
        tokens.delete(k);
      }
    }

    /**
     * The guide: dots from your ball along the aim to the first ball or cushion it would meet, a
     * ring where it touches, and a short preview: where a ball it hits goes and where yours glances
     * off, or the bounce off the cushion. With a power held (`power`), a yellow ring where your
     * ball would stop, if that's short of the first thing it meets (then the line ends there).
     */
    const dotSpot = new THREE.Object3D();
    function drawGuide(show: boolean, ready: boolean, power: number | null, state: State) {
      const actor = actors.get(me)!;
      dots.visible = preview.visible = ghostRing.mesh.visible = show;
      stopRing.mesh.visible = false;
      if (!show) return;
      dotMaterial.opacity = ready ? 0.9 : 0.35;
      const { x, z } = actor.at;
      const [dx, dz] = dirOf(shotAim);
      // The first ball in the way.
      let reach = GUIDE_REACH;
      let target: { x: number; z: number } | null = null;
      for (const b of state.balls) {
        if (b.id === me || !b.live || b.ghost) continue;
        const o = actors.get(b.id)!.at;
        const fx = o.x - x;
        const fz = o.z - z;
        const along = fx * dx + fz * dz;
        if (along <= 0) continue;
        const off2 = fx * fx + fz * fz - along * along;
        const r2 = (BALL_RADIUS * 2) ** 2;
        if (off2 > r2) continue;
        const t = along - Math.sqrt(r2 - off2);
        if (t < reach) {
          reach = t;
          target = o;
        }
      }
      // The first cushion.
      const edgeX = TABLE_W / 2 - BALL_RADIUS;
      const edgeZ = TABLE_H / 2 - BALL_RADIUS;
      const tx = dx > 0 ? (edgeX - x) / dx : dx < 0 ? (-edgeX - x) / dx : Infinity;
      const tz = dz > 0 ? (edgeZ - z) / dz : dz < 0 ? (-edgeZ - z) / dz : Infinity;
      const wall = Math.max(0, Math.min(tx, tz));
      let bounce: [number, number] | null = null;
      if (wall < reach) {
        reach = wall;
        target = null;
        bounce = tx < tz ? [-dx, dz] : [dx, -dz];
      }
      // The power preview: not hard enough to get there, it stops short.
      const roll = power === null ? Infinity : rollDistance(power * MAX_SPEED);
      const stops = roll < reach;
      if (stops) {
        reach = roll;
        target = null;
        bounce = null;
      }
      const cx = x + dx * reach;
      const cz = z + dz * reach;
      const shown = Math.min(DOTS, Math.max(1, Math.round(reach / 0.35)));
      for (let i = 0; i < DOTS; i++) {
        const s = ((i + 1) / shown) * reach;
        dotSpot.position.set(x + dx * s, 0.06, z + dz * s);
        dotSpot.scale.setScalar(i < shown ? 1 : 0.0001);
        dotSpot.updateMatrix();
        dots.setMatrixAt(i, dotSpot.matrix);
      }
      dots.instanceMatrix.needsUpdate = true;
      ghostRing.mesh.position.set(cx, 0.05, cz);
      ghostRing.mesh.visible = reach < GUIDE_REACH && !stops;
      stopRing.mesh.visible = stops;
      stopRing.mesh.position.set(cx, 0.05, cz);
      // The preview: two short lines of dots.
      const lines: [number, number, number, number, number][] = [];
      const longer = 0.6 + (power ?? 0.5) * 0.8;
      if (target) {
        const nx = (target.x - cx) / (BALL_RADIUS * 2);
        const nz = (target.z - cz) / (BALL_RADIUS * 2);
        lines.push([target.x, target.z, nx, nz, PREVIEW_REACH * longer]);
        // Ours glances off at right angles to that.
        const cut = dx * nx + dz * nz;
        const gx = dx - nx * cut;
        const gz = dz - nz * cut;
        const g = Math.hypot(gx, gz);
        if (g > 0.05) lines.push([cx, cz, gx / g, gz / g, PREVIEW_REACH * longer * g * 0.7]);
      } else if (bounce) {
        lines.push([cx, cz, bounce[0], bounce[1], PREVIEW_REACH * longer]);
      }
      for (let i = 0; i < PREVIEW_DOTS * 2; i++) {
        const line = lines[Math.floor(i / PREVIEW_DOTS)];
        const k = (i % PREVIEW_DOTS) + 1;
        if (line) {
          const s = (k / PREVIEW_DOTS) * line[4];
          dotSpot.position.set(line[0] + line[2] * s, 0.06, line[1] + line[3] * s);
          dotSpot.scale.setScalar(1 - k / (PREVIEW_DOTS * 1.5));
        } else {
          dotSpot.scale.setScalar(0.0001);
        }
        dotSpot.updateMatrix();
        preview.setMatrixAt(i, dotSpot.matrix);
      }
      preview.instanceMatrix.needsUpdate = true;
    }

    function drawBits(dt: number) {
      bits.forEach((b, i) => {
        b.left -= dt;
        // Chalk dust drifts out, slows and settles.
        const drag = Math.exp(-3 * dt);
        b.vx *= drag;
        b.vz *= drag;
        b.vy -= 2.5 * dt;
        b.x += b.vx * dt;
        b.y = Math.max(0.03, b.y + b.vy * dt);
        b.z += b.vz * dt;
        spot.position.set(b.x, b.y, b.z);
        spot.scale.setScalar(Math.max(0, b.left / b.life) * (1.6 - b.left / b.life));
        spot.updateMatrix();
        bitMesh.setMatrixAt(i, spot.matrix);
      });
      bitMesh.instanceMatrix.needsUpdate = true;
    }

    function moveCamera(state: State, dt: number) {
      let wantEye: THREE.Vector3;
      let wantLook: THREE.Vector3;
      const mineNow = mine(state);
      if (behind && state.phase === 'play' && mineNow?.live) {
        // Close behind your ball, looking along the aim.
        const at = actors.get(me)!.at;
        const [dx, dz] = dirOf(aim);
        wantEye = new THREE.Vector3(at.x - dx * 6, 4.2, at.z - dz * 6);
        wantLook = new THREE.Vector3(at.x + dx * 4, 0, at.z + dz * 4);
      } else {
        // The whole table from above, at an angle. On a tall screen, from the end, so it runs up the screen.
        const tall = camera.aspect < 1;
        const across = tall ? TABLE_H + 3 : TABLE_W + 3;
        const deep = tall ? TABLE_W + 3 : TABLE_H + 3;
        const vHalf = (camera.fov * Math.PI) / 360;
        const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
        const distance = Math.max(across / 2 / Math.tan(hHalf), (deep * 0.62) / Math.tan(vHalf)) + 3;
        const tilt = 0.95;
        const up = Math.sin(tilt) * distance;
        const back = Math.cos(tilt) * distance;
        wantEye = tall ? new THREE.Vector3(-back, up, 0) : new THREE.Vector3(0, up, back);
        wantLook = tall ? new THREE.Vector3(0.8, 0, 0) : new THREE.Vector3(0, 0, 0.6);
      }
      const k = 1 - Math.exp(-5 * dt);
      if (eye.lengthSq() === 0) {
        eye.copy(wantEye);
        look.copy(wantLook);
      }
      eye.lerp(wantEye, k);
      look.lerp(wantLook, k);
      camera.position.copy(eye);
      camera.lookAt(look);
      hall.update(eye.y);
    }

    // --- Words ---

    function updateHud(state: State, now: number) {
      const seconds = Math.ceil(state.clock);
      clockLabel.hidden = state.phase !== 'play';
      clockLabel.classList.toggle('is-low', seconds <= TICK_SECONDS);
      setText(clockLabel, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
      suddenTag.hidden = !(state.sudden && state.phase === 'play');
      const b = mine(state);
      heldPill.hidden = !b?.held || state.phase !== 'play';
      if (b?.held) setText(heldPill, `${POWER_EMOJI[b.held]} ${POWER_NAMES[b.held]} on your next shot!`);
      if (!toast.hidden && now > toastUntil) toast.hidden = true;

      let text = '';
      if (state.phase === 'ready' || (state.phase === 'play' && b && b.shots === 0)) {
        text = controls.input === 'pad'
          ? 'Left stick aims. Hold ✕ or R2 (longer hits harder), let go to shoot. △ switches the camera.'
          : controls.input === 'touch'
            ? 'Drag back from your ball like a slingshot, and let go to shoot.'
            : 'Point with the mouse (or A/D) to aim. Hold Space or click (longer hits harder), let go to shoot. C: camera.';
      } else if (state.phase === 'play' && b && !b.live) {
        text = 'Pocketed! Back in a moment…';
      }
      setText(help, text);
      help.hidden = text === '';

      // The banner: the countdown to the break.
      let words = '';
      if (state.phase === 'ready') {
        const left = Math.ceil(state.clock);
        words = state.clock > READY_SECONDS - 0.9 ? 'Rack ’em…' : `${left}…`;
      } else if (state.phase === 'play' && state.clock > 0 && history.length && breakAt !== null && now - breakAt < 900) {
        words = 'Break!';
      }
      setText(banner, words);
      banner.hidden = words === '';
    }
    let breakAt: number | null = null;

    /** The final scores, the winner and the awards. */
    function drawCard(state: State) {
      card.hidden = state.phase !== 'done';
      if (card.hidden) return;
      const rows = [...state.balls].sort((a, b) => b.points - a.points || a.pocketed - b.pocketed);
      const parts: string[] = [];
      const winners = state.winners;
      const head = winners.length === 0 ? 'Nobody won!' : winners.length > 1
        ? `Tie! ${winners.map((id) => esc(nameOf(id))).join(' & ')}`
        : winners[0] === me ? 'You win! 🏆' : `${esc(nameOf(winners[0]!))} wins! 🏆`;
      parts.push(`<h2>${head}</h2>`);
      parts.push('<table><tr><th></th><th>Points</th><th>Knock-ins</th><th>Pocketed</th></tr>');
      for (const r of rows) {
        parts.push(`<tr${r.id === me ? ' class="is-me"' : ''}><td style="--player:${colorOf(r.id)}"><span class="bb-dot"></span>${esc(nameOf(r.id))}</td>`);
        parts.push(`<td><b>${r.points}</b></td><td>${r.knockIns}</td><td>${r.pocketed}</td></tr>`);
      }
      parts.push('</table>');
      if (state.awards) {
        const names = (ids: string[]) => ids.map((id) => esc(nameOf(id))).join(' & ');
        const awards: [string, string[]][] = [
          ['🎯 Sharpshooter (most knock-ins)', state.awards.sharpshooter],
          ['🛡️ Survivor (pocketed least)', state.awards.survivor],
          ['🌀 Trick Shot (off two cushions)', state.awards.trickShot],
          ['🙈 Own Goal', state.awards.ownGoal],
        ];
        parts.push('<ul>');
        for (const [label, ids] of awards) if (ids.length) parts.push(`<li>${label}: <b>${names(ids)}</b></li>`);
        parts.push('</ul>');
      }
      const html = parts.join('');
      if (card.innerHTML !== html) card.innerHTML = html;
    }

    /** Sounds, chalk dust and toasts for what just happened. */
    function onEvent(e: GameEvent) {
      const self = actors.get(me)!.at;
      const near = clamp(1.15 - Math.hypot(e.x - self.x, e.z - self.z) / 25, 0.35, 1);
      const play = (cue: Cue, loud = 1) => sounds.play(cue, loud);
      const involved = e.who === me || e.other === me;
      switch (e.kind) {
        case 'shot':
          if (e.who !== me) play('shot', 0.5 * near);
          break;
        case 'clack': {
          const hard = e.hard ?? 0;
          play('clack', clamp(0.15 + hard / 12, 0.15, 1) * (involved ? 1 : near));
          if (hard >= DUST_SPEED) burst(e.x, e.z, 0xcfe6ff, Math.min(14, Math.round(hard)), 1.2 + hard / 10);
          break;
        }
        case 'cushion':
          play('cushion', clamp((e.hard ?? 0) / 12, 0.1, 1) * (e.who === me ? 1 : near));
          break;
        case 'rattle':
          play('rattle');
          break;
        case 'pocket':
          play('pocket', e.who === me ? 1 : 0.8);
          burst(e.x, e.z, 0x222222, 8, 1.5, 0.1);
          if (e.who === me) showToast('Pocketed! −1');
          break;
        case 'knock': {
          play('cheer', involved ? 1 : 0.6);
          const trick = e.trick ? ' Trick shot! 🌀' : '';
          if (e.who === me) showToast(`You knocked ${nameOf(e.other ?? '')} in! +1${trick}`, 2200);
          else if (e.other === me) showToast(`${nameOf(e.who)} knocked you in! −1`, 2200);
          else if (e.trick) showToast(`${nameOf(e.who)}: trick shot! 🌀`);
          break;
        }
        case 'own':
          play('trombone', e.who === me ? 1 : 0.6);
          if (e.who === me) setTimeout(() => showToast('Own goal! 🙈'), 700);
          break;
        case 'respawn':
          play('pop', e.who === me ? 1 : 0.6 * near);
          burst(e.x, e.z, 0xffffff, 10, 2);
          break;
        case 'power':
          play('power', e.who === me ? 1 : 0.5);
          if (e.who === me && e.power) showToast(`${POWER_EMOJI[e.power]} ${POWER_NAMES[e.power as PowerKind]}! It's on your next shot.`);
          break;
        case 'sudden':
          play('sudden');
          showToast('Sudden Pockets! The pockets are bigger! 🕳️', 2400);
          break;
        case 'break':
          play('break');
          breakAt = performance.now();
          break;
        case 'missed':
          if (e.who === me) {
            own.refused();
            showToast('Missed: your ball wasn’t ready', 1600);
          }
          break;
      }
    }

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      pipeline?.setSize(width, height);
      camera.aspect = width / height;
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
          if (before) onEvent(e);
        }
        if (before) {
          const seconds = Math.ceil(state.clock);
          if (state.phase === 'play' && seconds <= TICK_SECONDS && seconds >= 1 && Math.ceil(before.clock) !== seconds) sounds.play('tick');
          if (state.phase === 'ready' && Math.ceil(before.clock) !== seconds && seconds >= 1 && seconds < READY_SECONDS) sounds.play('tick', 0.6);
          if (state.phase === 'done' && before.phase !== 'done') sounds.play('buzzer');
        }

        const best = Math.max(...state.balls.map((b) => b.points));
        for (const [id, { chip, points }] of chips) {
          const b = state.balls.find((p) => p.id === id);
          chip.classList.toggle('is-gone', !b);
          chip.classList.toggle('is-down', !!b && !b.live);
          chip.classList.toggle('is-best', !!b && state.balls.length > 1 && b.points === best && best > 0);
          setText(points, b ? String(b.points) : '–');
        }
        drawCard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        sounds.destroy();
        pipeline?.dispose();
        hall.dispose();
        for (const actor of actors.values()) {
          actor.ball.material.map?.dispose();
          actor.ball.material.dispose();
          actor.label.material.map?.dispose();
        }
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) o.geometry?.dispose();
        });
        renderer.dispose();
        renderer.forceContextLoss();
        stats('');
        wrap.remove();
      },
    };
  },
};
