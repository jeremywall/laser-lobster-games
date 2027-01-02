import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { groundAt, PADS } from './arena.ts';
import { Assorted } from './assorted.ts';
import { createSigns } from './backdrop.ts';
import { CARS } from './bodies.ts';
import { Chase } from './camera.ts';
import { Garage, Pose } from './cars.ts';
import { createControls } from './controls.ts';
import type { TouchButton } from './controls.ts';
import { Crew } from './crew.ts';
import { Effects, MOST_BITS } from './effects.ts';
import { edgeSpot, outOfView } from './finder.ts';
import { createPipeline } from './finish.ts';
import type { Pipeline } from './finish.ts';
import { crashed, cuesBetween, engineOf, isLow } from './hearing.ts';
import type { Ear, What } from './hearing.ts';
import { NEON } from './looks.ts';
import { boltShape, PICKUPS, puddleShape, ringShape } from './models.ts';
import { Mood, sinceDouble } from './mood.ts';
import { Music, nextVolume, savedVolume, saveVolume, VOLUME_NAMES } from './music.ts';
import { Names } from './names.ts';
import { speedOf } from './physics.ts';
import type { Body, Drive } from './physics.ts';
import { between, Playback } from './playback.ts';
import {
  addSlowness, has, LEAST_SHARPNESS, levelAt, mostSharpness, QUALITIES, QUALITY_NAMES, readChoice, readSettled, settle, SETTLE_MS, SHARPNESS_STEP, SLOW_FOR,
  startAt, stepDown,
} from './quality.ts';
import type { Choice, Device, Settled } from './quality.ts';
import { Arena, createPaint, createSky, disposeAll, dress, Pads } from './scene.ts';
import { Self } from './self.ts';
import { HELD } from './shared.ts';
import type { Action, Boom, BoltView, CarView, State, Wreck } from './shared.ts';
import { createSounds } from './sounds.ts';
import { placeOf, Stage } from './stage.ts';
import { Trails } from './trails.ts';
import { writeTune } from './tune.ts';
import { DONE_SECONDS, DOUBLE_SECONDS, GENTLE, HEALTH, PLAY_SECONDS, STAGE_AFTER, TURBO_MAX, TURBO_NEEDED } from './tuning.ts';
import { BLAST, boltHits, carAhead, MAGNET, MINE, MISSILE, newBolt, PAD_ITEMS, SLICK, stepBolt, WEAPONS } from './weapons.ts';
import type { Bolt, PadItem, WeaponId } from './weapons.ts';
import { bannerText, clockText, helpText, warningText } from './words.ts';
import './style.css';

/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** The server's word on a crash we already showed ourselves is ignored for this long. */
const OWN_CRASH_MS = 500;
/** Bumps into cars closing at least this fast are heard, even ones too gentle to hurt, this far apart at most. */
const BUMP = 3;
const BUMP_MS = 300;
/** Losing this much speed in one frame is running into something. */
const WALL = 7;
/** A crash this close to you is the one you're in. */
const SAME_CRASH = 8;
/** How hard other cars' engines sound like they're working. Nobody knows if they've got the gas down. */
const THEIR_GAS = 0.6;
/** Seconds your own wrecks stay in the middle of the screen, and everyone's in the list. */
const NEWS_SECONDS = 2.2;
const FEED_SECONDS = 6;
const SHAKE_SIZE = 0.4;
const STAGE_FOV = 58;
/** How far ahead of the car the aiming mark is. */
const AIM_AT = 26;
/** The arrows at the edge of the screen are biggest for cars this close, and smallest this far off. */
const ARROW_NEAR = 30;
const ARROW_FAR = 250;
/** A warning stays up this long, even if what it's about is over sooner. */
const WARN_MS = 1000;
/** How each weapon works shows for this long, the first two times you hold it. */
const TEACH_MS = 5000;
/** Seconds it takes for your own missiles to drop back from where your car is drawn to where the server has them. */
const CATCH_UP = 0.7;
/** How the cassette is turned on a pad, so its label faces you. The rest only lean a little. */
const LEAN: Partial<Record<PadItem, number>> = { missile: 1.25, magnet: 1.1 };

/** The Quality setting, and where Auto settled on this device so the next game starts there (see quality.ts). */
const QUALITY_KEY = 'neon-wreckers-quality';
const SETTLED_KEY = 'neon-wreckers-settled';
/** What's on a pad starts to shrink this far off, and is gone by here. Its column of light is still there. */
const ITEM_FADE = 130;
const ITEM_GONE = 150;
/** The pop-up headlights come up this long before the cars can go. */
const LAMPS_UP = 1.4;
/** A bumper on the ground throws sparks going faster than this. */
const SCRAPE = 8;

const LIME = new THREE.Color(NEON.lime);
const CYAN = new THREE.Color(NEON.cyan);

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** The graphics chip's name, or '' if the browser won't say. Asks on a canvas of its own, as the answer decides how the real one's made. */
function graphicsChip(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return '';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** One car as it's drawn here. */
interface Drawn {
  color: THREE.Color;
  pose: Pose;
  /** The arrow pointing at it while it's out of view. */
  arrow: HTMLElement | null;
  wrecked: boolean;
  crashes: number;
  shot: number;
  health: number;
  turbo: number;
  /** Smoke and sparks owed. */
  puff: number;
  spark: number;
  scrape: number;
  /** Where it was last drawn, or null while it's wrecked. */
  body: CarView | null;
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats, voice }) {
    // --- How much to draw (see quality.ts) ---
    let quality: Choice = 'auto';
    let settled: Settled | null = null;
    try {
      quality = readChoice(localStorage.getItem(QUALITY_KEY));
      settled = readSettled(localStorage.getItem(SETTLED_KEY));
    } catch { /* Private browsing. */ }
    const settledBefore = settled;
    const device: Device = {
      userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency || 0, gpu: graphicsChip(), handheld: window.matchMedia('(pointer: coarse)').matches,
    };
    const first = startAt(quality, device, settled);
    let rung = first.rung;
    /** The share of the pixels drawn, when Low isn't low enough. */
    let below = first.sharpness;
    const sharpnessAt = () => Math.min(mostSharpness(rung), window.devicePixelRatio || 1) * (rung === 0 ? below : 1);
    let sharpness = sharpnessAt();

    // This throws if the device can't do 3D. Its own edge smoothing can't change later, so it's on unless the game starts at Low.
    const renderer = new THREE.WebGLRenderer({ antialias: rung > 0, powerPreference: 'high-performance' });
    renderer.setPixelRatio(sharpness);
    // The glow effect draws several times a frame, and the beta site's counter wants them all.
    renderer.info.autoReset = false;

    // --- The page ---

    const wrap = el('nw', root);
    renderer.domElement.className = 'nw-canvas';
    wrap.append(renderer.domElement);
    const hud = el('nw-hud', wrap);
    // First, so everything else is on top of them.
    const arrows = el('nw-arrows', hud);
    arrows.setAttribute('aria-hidden', 'true');
    const corner = el('nw-corner', hud);
    const clock = el('nw-clock', corner);
    const musicButton = el('nw-music', corner, 'button') as HTMLButtonElement;
    musicButton.type = 'button';
    // Enter and Space drive the car, so N is its key.
    musicButton.tabIndex = -1;
    const qualityButton = el('nw-music', corner, 'button') as HTMLButtonElement;
    qualityButton.type = 'button';
    qualityButton.tabIndex = -1;
    const double = el('nw-double', corner);
    double.textContent = 'Wrecks ×2';
    double.hidden = true;
    const feed = el('nw-feed', corner);
    feed.setAttribute('role', 'log');
    const board = el('nw-board', hud);
    const banner = el('nw-banner', hud);
    banner.setAttribute('role', 'status');
    const warn = el('nw-warn', hud);
    warn.setAttribute('role', 'status');
    warn.hidden = true;
    const help = el('nw-help', hud);
    /** Everyone's titles at the end. */
    const titles = el('nw-titles', hud, 'ol');
    titles.hidden = true;
    const aimHit = el('nw-hit', hud);
    aimHit.textContent = '✕';
    aimHit.setAttribute('aria-hidden', 'true');
    const bars = el('nw-bars', hud);
    const bar = (kind: string, label: string) => {
      const row = el(`nw-bar is-${kind}`, bars);
      row.setAttribute('role', 'meter');
      row.setAttribute('aria-label', label);
      const fill = el('nw-fill', row);
      el('nw-label', row, 'span').textContent = label;
      const value = el('nw-value', row, 'b');
      return { row, fill, value };
    };
    const health = bar('health', 'Health');
    const turbo = bar('turbo', 'Turbo');
    const button = (name: TouchButton, text: string, label: string) => {
      const b = el(`nw-btn is-${name}`, hud, 'button') as HTMLButtonElement;
      b.type = 'button';
      b.tabIndex = -1;
      b.textContent = text;
      b.setAttribute('aria-label', label);
      return b;
    };
    const buttons: Record<TouchButton, HTMLElement> = {
      left: button('left', '◀', 'Steer left'), right: button('right', '▶', 'Steer right'), brake: button('brake', 'Brake', 'Brake, then reverse'),
      turbo: button('turbo', 'Turbo', 'Turbo'), drift: button('drift', 'Drift', 'Drift'), fire: button('fire', '', 'Weapon'),
    };
    const slotIcon = el('nw-icon', buttons.fire, 'span');
    const slotUses = el('nw-uses', buttons.fire, 'b');

    const byId = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => byId.get(id)?.name ?? 'Somebody';
    const colorOf = (id: string) => byId.get(id)?.color ?? '#ffffff';
    const rows = new Map(players.map((p) => {
      const row = el(`nw-row${p.id === me ? ' is-me' : ''}`, board);
      row.style.setProperty('--player', p.color);
      const talk = el('nw-talk', row, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      el('nw-name', row, 'span').textContent = p.id === me ? 'You' : p.name;
      return [p.id, { row, talk, score: el('nw-score', row, 'b') }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => { for (const [id, { talk }] of rows) talk.hidden = !speaking.has(id); });
    const controls = createControls(wrap, buttons, (using) => { wrap.dataset.using = using; }, changeMusic, changeQuality);

    // --- Sound ---

    const sound = audio();
    const sounds = createSounds(sound);
    let volume = savedVolume();
    /** Starts with the first state, which has the seed for the tune. */
    let music: Music | null = null;
    const mood = new Mood();
    const ear: Ear = { x: 0, y: 0, z: 0, rightX: 1, rightZ: 0 };
    let bumpAt = -Infinity;
    /** Something your own car just did, heard straight away. */
    const playOwn = (what: What, hard = 1) => sounds.play({ what, who: me, at: null, hard }, ear);
    function showMusic() {
      musicButton.textContent = `🎵 Music: ${VOLUME_NAMES[volume]}`;
    }
    function changeMusic() {
      volume = nextVolume(volume);
      saveVolume(volume);
      music?.setVolume(volume);
      showMusic();
    }
    showMusic();
    musicButton.addEventListener('click', changeMusic);
    /** Frames stop in the background, so nothing would keep the sounds up to date. */
    function onHide() {
      sounds.setHidden(document.hidden);
      music?.setHidden(document.hidden);
    }
    document.addEventListener('visibilitychange', onHide);
    onHide();

    /** What's happened since the last state. Other cars are drawn a moment late, so they're heard late too. */
    function hearNews(before: State, state: State, now: number) {
      const cues = cuesBetween(before, state, me);
      const you = state.cars.find((c) => c.id === me);
      const shown = now - ownCrashAt <= OWN_CRASH_MS || cues.some((c) => c.what === 'crash' && c.who === me);
      for (const cue of cues) {
        // Your own landings are heard as they're drawn, and so was this crash if you saw it coming.
        if (cue.who === me && (cue.what === 'thud' || (cue.what === 'crash' && now - ownCrashAt <= OWN_CRASH_MS))) continue;
        // The other car's side of your crash.
        if (cue.what === 'crash' && cue.at && you && shown && Math.hypot(cue.at[0] - you.x, cue.at[1] - you.y, cue.at[2] - you.z) < SAME_CRASH) continue;
        const late = cue.who !== '' && cue.who !== me && !cue.what.endsWith('Pop') && cue.what !== 'blast';
        sounds.play(cue, ear, late ? playback.delay / 1000 : 0);
      }
    }

    // --- The scene ---

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 900);
    const paint = createPaint();
    const sky = createSky();
    const arena = new Arena(paint);
    const pads = new Pads(paint);
    const garage = new Garage(paint);
    const trails = new Trails();
    const names = new Names(players.map((p) => ({ id: p.id, name: p.id === me ? 'You' : p.name, color: p.color })));
    const effects = new Effects(paint);
    const bolts = new Crew(new THREE.InstancedMesh(boltShape(), paint, 64));
    /** On the pads, and the same shapes at work elsewhere: cassettes flying, mirror balls on the floor, and boomboxes and magnets on roofs. */
    const items = new Assorted(PAD_ITEMS.map((id) => PICKUPS[id]()), paint, PADS.length + 64);
    const addItem = (item: PadItem, at: THREE.Matrix4, color?: THREE.Color) => items.put(at, { shape: PAD_ITEMS.indexOf(item) }, color);
    const rings = new Crew(new THREE.InstancedMesh(ringShape(), paint, 96));
    const puddles = new Crew(new THREE.InstancedMesh(puddleShape(), paint, 8 * SLICK.most));
    const aim = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 4, 1),
      new THREE.MeshBasicMaterial({ color: '#b6ff3c', transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }),
    );
    aim.renderOrder = 4;
    aim.visible = false;
    scene.add(arena.core, arena.rest, createSigns(), sky, ...pads.meshes, ...garage.meshes, ...effects.meshes, bolts.mesh, rings.mesh, puddles.mesh, items.mesh, trails.mesh, names.mesh, aim);
    /** The ending, once it's time for it. */
    let stage: Stage | null = null;
    /** Points at a missile that's after you while you can't see it. */
    const missileArrow = el('nw-arrow is-missile', arrows);
    missileArrow.hidden = true;

    const cars = new Map<string, Drawn>();
    function drawnFor(id: string): Drawn {
      const known = cars.get(id);
      if (known) return known;
      const arrow = id === me ? null : el('nw-arrow', arrows);
      if (arrow) {
        arrow.style.setProperty('--player', colorOf(id));
        arrow.hidden = true;
      }
      const d: Drawn = { color: new THREE.Color(colorOf(id)), pose: new Pose(), arrow, wrecked: false, crashes: -1, shot: -1, health: HEALTH, turbo: TURBO_MAX, puff: 0, spark: 0, scrape: 0, body: null };
      cars.set(id, d);
      return d;
    }

    // --- Quality ---

    let pipeline: Pipeline | null = null;
    let slowness = 0;
    let lastTime = 0;
    let settleAt = Infinity;
    let steppedDown = false;
    let saved = false;
    const levelName = () => (quality === 'auto' ? `Auto (${QUALITY_NAMES[levelAt(rung)]})` : QUALITY_NAMES[quality]);
    function applyRung(next: number) {
      rung = next;
      if (has(rung, 'smooth') && !pipeline) {
        pipeline = createPipeline(renderer, scene, camera);
        pipeline.setPixelRatio(sharpness);
        pipeline.setSize(wrap.clientWidth || 1, wrap.clientHeight || 1);
      } else if (!has(rung, 'smooth') && pipeline) {
        pipeline.dispose();
        pipeline = null;
      }
      pipeline?.setGlow(has(rung, 'bloom'));
      dress([paint, garage.paint, items.mesh.material as THREE.ShaderMaterial], sky, has(rung, 'shine'), has(rung, 'bloom'));
      effects.most = has(rung, 'bits') ? MOST_BITS : MOST_BITS / 2;
      setSharpness(sharpnessAt());
      qualityButton.textContent = `Quality: ${levelName()}`;
    }
    function setSharpness(next: number) {
      if (next === sharpness) return;
      sharpness = next;
      renderer.setPixelRatio(sharpness);
      pipeline?.setPixelRatio(sharpness);
    }
    function changeQuality() {
      quality = QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]!;
      // Picking by hand starts Auto afresh.
      settled = null;
      try {
        localStorage.setItem(QUALITY_KEY, quality);
        localStorage.removeItem(SETTLED_KEY);
      } catch { /* Private browsing. */ }
      const next = startAt(quality, device, null);
      below = next.sharpness;
      applyRung(next.rung);
      slowness = 0;
      settleAt = performance.now() + SETTLE_MS;
    }
    qualityButton.addEventListener('click', changeQuality);
    /** On Auto, if this device can't keep up, switches off the costliest thing still on, then draws fewer pixels. */
    function easeOff(frameTime: number) {
      slowness = addSlowness(slowness, frameTime, lastTime);
      lastTime = frameTime;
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

    // --- State ---

    let latest: State | null = null;
    const playback = new Playback();
    const chase = new Chase();
    let self: Self | null = null;
    /** How far our drawn car is from where it really is, shrinking as it catches up. */
    const slack = new THREE.Vector3();
    let slackYaw = 0;
    let shake = 0;
    let ownCrashAt = -Infinity;
    /** Our own shots, drawn from our own car straight away. The server works out what they really hit. */
    let ownBolts: Bolt[] = [];
    let boltId = 0;
    let fireWait = 0;
    /** Uses we think we have left: the server's count, less shots it hasn't heard about yet. */
    let usesLeft = 0;
    let usesAt = -Infinity;
    let news: { wreck: Wreck; until: number } | null = null;
    let wrecksSeen = -1;
    const feedLines: { node: HTMLElement; until: number }[] = [];
    let landed = 0;
    let hitUntil = 0;
    let boomsSeen = -1;
    /** Blasts spreading out. */
    let waves: { x: number; y: number; z: number; age: number; size: number; color: THREE.Color }[] = [];
    /** When each missile, mine and puddle was first drawn. */
    const firstSeen = new Map<number, number>();
    let trail = 0;
    let warnUntil = 0;
    /** How many times you've held each weapon, and until when to say how this one works. */
    const taught = new Map<WeaponId, number>();
    let holding: WeaponId | null = null;
    let teachUntil = 0;

    // --- Telling the server, and timing its answers ---

    let sent: [number, number, number] = [0, 0, 0];
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendDrive(steer: number, gas: number, held: number, now: number): boolean {
      const changed = held !== sent[2] || Math.hypot(steer - sent[0], gas - sent[1]) > 0.04;
      const resting = steer === 0 && gas === 0 && held === 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : resting ? Infinity : REPEAT_MS)) return false;
      sent = [steer, gas, held];
      sentAt = now;
      sentTimes.set(++n, now);
      send({ drive: [Math.round(steer * 100) / 100, Math.round(gas * 100) / 100, held], n });
      return true;
    }
    /** Buttons tapped since the last message. */
    let waiting = 0;

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Drawing ---

    const m = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const way = new THREE.Euler();
    const facing = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const driving = (s: State, c: CarView | undefined) => s.phase === 'play' && !!c && c.wrecked === 0;

    const size = new THREE.Vector3();
    const up = new THREE.Vector3();
    const SKY = new THREE.Vector3(0, 1, 0);
    /** Something lying flat on whatever's under it there. */
    function onFloor(x: number, y: number, z: number, wide: number, high = 1): THREE.Matrix4 {
      const g = groundAt(x, z, y + 0.5);
      return m.compose(spot.set(x, y + 0.03, z), turn.setFromUnitVectors(SKY, up.set(-g.gx, 1, -g.gz).normalize()), size.set(wide, high, wide));
    }
    const part = new THREE.Matrix4();
    /** How long ago this was first drawn, in seconds. */
    function ageOf(id: number, now: number): number {
      if (!firstSeen.has(id)) firstSeen.set(id, now);
      return (now - firstSeen.get(id)!) / 1000;
    }
    /** A shot part way between two states. One that wasn't there a moment ago starts where it is. */
    function glide(a: BoltView | undefined, b: BoltView, t: number): [number, number, number] {
      const mix = (k: 2 | 3 | 4) => b[k] + ((a?.[k] ?? b[k]) - b[k]) * (1 - t);
      return [mix(2), mix(3), mix(4)];
    }

    function showBoom(b: Boom) {
      const color = drawnFor(b.by).color;
      const you = self?.body;
      const far = you ? Math.hypot(you.x - b.x, you.y - b.y, you.z - b.z) : Infinity;
      if (b.what === 'missile') {
        effects.sparks(b.x, b.y, b.z, 12);
        return;
      }
      waves.push({ x: b.x, y: b.y, z: b.z, age: 0, size: b.what === 'mine' ? MINE.radius : BLAST.radius, color });
      if (b.what === 'mine') effects.disco(b.x, b.y + 0.8, b.z);
      if (far < BLAST.radius) shake = Math.max(shake, 0.4);
    }

    function addBolt(x: number, y: number, z: number, yaw: number, climb: number, color: THREE.Color) {
      bolts.add(m.compose(spot.set(x, y, z), turn.setFromEuler(way.set(-climb, yaw, 0, 'YXZ')), one), color);
    }

    /** How big the game is on the page. Asking the page every frame is slow. */
    const page = { w: wrap.clientWidth, h: wrap.clientHeight };
    let lastFrame = performance.now();
    /** The game's own work each frame, smoothed, for the beta site's counter. */
    let work = 0;
    let statsAt = 0;
    /** What was on the screen last frame, to leave out what can't be seen. */
    const view = new THREE.Frustum();
    const ball = new THREE.Sphere();
    const inView = (x: number, y: number, z: number, r: number) => {
      ball.center.set(x, y, z);
      ball.radius = r;
      return view.intersectsSphere(ball);
    };
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const began = performance.now();
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      if (!latest || wrap.clientWidth === 0) return;
      const state = latest;
      const shown = playback.at(now, dt);
      if (!shown) return;
      if (settleAt === Infinity) settleAt = now + SETTLE_MS;
      if (quality === 'auto' && now > settleAt && !saved) easeOff(elapsed);
      if (state.phase === 'done' && !saved) {
        saveSettled();
        saved = true;
      }
      if (!stage && state.phase === 'done' && state.clock <= DONE_SECONDS - STAGE_AFTER) showStage(state);
      const mine = state.cars.find((c) => c.id === me);
      const going = driving(state, mine);

      // --- Your hands ---
      controls.update(dt);
      const { steer, gas } = controls;
      const held = controls.held;
      waiting |= controls.take();
      if (state.phase === 'play') {
        if (sendDrive(steer, gas, waiting, now)) waiting = 0;
      } else {
        waiting = 0;
        sendDrive(0, 0, 0, now);
      }
      const drive: Drive = { steer, gas, turbo: (held & HELD.turbo) !== 0, drift: (held & HELD.drift) !== 0 };

      // --- Where everyone is ---
      const places = new Map<string, CarView>();
      for (const c of shown.b.cars) places.set(c.id, between(shown.a.cars.find((o) => o.id === c.id), c, shown.t));
      const others = [...places.values()].filter((c) => c.id !== me && c.wrecked === 0);
      if (mine) {
        if (going) {
          if (!self) {
            self = new Self(mine);
            slack.set(0, 0, 0);
            slackYaw = 0;
          }
          const was = { speed: speedOf(self.body), air: self.body.air, vy: self.body.vy };
          const hit = self.step(drive, dt, now, others);
          const { body } = self;
          if (hit > GENTLE ? now - ownCrashAt > OWN_CRASH_MS / 2 : hit > BUMP && now - bumpAt > BUMP_MS) playOwn(hit > GENTLE ? 'crash' : 'bump', crashed(hit));
          else if (hit === 0 && was.speed - speedOf(body) > WALL && was.air === 0 && now - bumpAt > BUMP_MS) playOwn('crash', 0.3);
          else if (was.air > 0.25 && body.air === 0 && was.vy < -7) playOwn('thud', Math.min(1, -was.vy / 30));
          if (hit > BUMP || was.speed - speedOf(body) > WALL) bumpAt = now;
          if (hit > GENTLE && now - ownCrashAt > OWN_CRASH_MS / 2) {
            ownCrashAt = now;
            shake = Math.max(shake, Math.min(1, hit / 40));
            drawnFor(me).pose.jolt = 1;
            effects.sparks(self.body.x + Math.sin(self.body.yaw) * 2, self.body.y + 0.8, self.body.z + Math.cos(self.body.yaw) * 2, 8);
          }
          slack.multiplyScalar(Math.exp(-dt * 8));
          slackYaw *= Math.exp(-dt * 8);
          const b = self.body;
          places.set(me, { ...mine, ...b, x: b.x + slack.x, y: b.y + slack.y, z: b.z + slack.z, yaw: b.yaw + slackYaw });
        } else {
          self = null;
          places.set(me, mine);
        }
      }

      // --- Cars ---
      garage.start();
      names.start();
      garage.lamps += ((state.phase === 'ready' && state.clock > LAMPS_UP ? 0 : 1) - garage.lamps) * (1 - Math.exp(-dt * 7));
      stage?.update(dt, garage, names, effects);
      for (const [id, c] of places) {
        const d = drawnFor(id);
        const out = c.wrecked > 0;
        if (out !== d.wrecked) {
          if (out && d.body) {
            effects.burst(d.body.x, d.body.y, d.body.z, d.color, d.body.vx, d.body.vz);
            if (id === me) shake = 1;
          }
          d.wrecked = out;
          d.health = HEALTH;
          d.turbo = TURBO_MAX;
          d.pose.reset();
          if (id === me && !out) chase.reset();
        }
        if (out) {
          d.body = null;
          continue;
        }
        d.body = c;
        if (d.crashes >= 0 && c.crashes > d.crashes && (id !== me || now - ownCrashAt > OWN_CRASH_MS)) {
          d.pose.jolt = 1;
          effects.sparks(c.x, c.y + 0.8, c.z, Math.min(14, c.hit / 3));
          if (id === me) shake = Math.max(shake, Math.min(1, c.hit / 40));
        }
        d.crashes = c.crashes;
        if (d.shot >= 0 && c.shot > d.shot) {
          effects.sparks(c.x, c.y + 0.9, c.z, 5);
          if (id === me) shake = Math.max(shake, 0.2);
        }
        d.shot = c.shot;
        // A repair kit or a turbo refill.
        const { health: was, turbo: had } = d;
        if (c.health > was + 4) effects.sparks(c.x, c.y + 1, c.z, 10, LIME);
        if (c.turbo > had + 8) effects.sparks(c.x, c.y + 1, c.z, 10, CYAN);
        d.health = c.health;
        d.turbo = c.turbo;
        // Smoke from under the hood below 60 health, thicker and with sparks below 30.
        d.puff += c.health < 30 ? dt * 12 : c.health < 60 ? dt * 5 : 0;
        for (; d.puff >= 1; d.puff--) effects.smoke(c.x + Math.sin(c.yaw) * 1.5, c.y + 1, c.z + Math.cos(c.yaw) * 1.5, c.health < 30);
        d.spark += c.health < 30 ? dt * 1.5 : 0;
        for (; d.spark >= 1; d.spark--) effects.sparks(c.x, c.y + 0.9, c.z, 3);
        if (c.drifting) {
          d.puff += dt * 22;
          if (d.puff >= 1) {
            effects.smoke(c.x - Math.sin(c.yaw) * 1.8, c.y + 0.3, c.z - Math.cos(c.yaw) * 1.8, false);
            d.puff = 0;
          }
        }
        d.pose.update(c, dt, now);
        d.pose.wear(c.health, dt, now);
        if (d.pose.hang > 0.1 && c.air === 0 && Math.abs(speedOf(c)) > SCRAPE) {
          d.scrape += dt * 9;
          for (; d.scrape >= 1; d.scrape--) {
            spot.set(1, 0.12, CARS[c.kind]!.back - 0.5).applyMatrix4(d.pose.at);
            effects.sparks(spot.x, spot.y, spot.z, 1);
          }
        }
        trails.follow(id, d.pose.at, CARS[c.kind]!.back, d.color, c.boosting, dt);
        if (inView(c.x, c.y, c.z, 6)) garage.add(c, d.pose, d.color, now);
      }
      trails.update(dt);
      effects.update(dt, garage.wheels);
      garage.finish();
      for (const [id, d] of cars) {
        if (places.has(id)) continue;
        d.arrow?.remove();
        cars.delete(id);
      }

      // --- Shots ---
      bolts.start();
      const old = new Map([...shown.a.bolts, ...shown.a.missiles].map((b) => [b[0], b as unknown as BoltView]));
      for (const b of shown.b.bolts) if (b[1] !== me) addBolt(...glide(old.get(b[0]), b, shown.t), b[5], b[6], drawnFor(b[1]).color);
      fireWait -= dt;
      if (mine && now - usesAt > 300 + lag) usesLeft = mine.uses;
      if (self && mine?.weapon === 'laser' && (held & HELD.fire) !== 0 && fireWait <= 0 && usesLeft > 0 && self.body.roof === 0) {
        fireWait = WEAPONS.laser.every;
        usesLeft--;
        usesAt = now;
        const bolt = newBolt(++boltId, me, self.body);
        ownBolts.push(bolt);
        playOwn('laser');
      }
      ownBolts = ownBolts.filter((b) => {
        const { x, y, z } = b;
        if (!stepBolt(b, dt)) {
          if (b.life > 0) effects.sparks(b.x, b.y, b.z, 3, drawnFor(me).color);
          return false;
        }
        if (others.some((c) => boltHits(b, x, y, z, c))) return false;
        addBolt(b.x, b.y, b.z, Math.atan2(b.vx, b.vz), Math.atan2(b.vy, Math.hypot(b.vx, b.vz)), drawnFor(me).color);
        return true;
      });
      bolts.finish();

      // --- Pads ---
      const padSeen = PADS.map((p) => inView(p.x, p.y + 3, p.z, 7));
      pads.show(state.pads, (i) => padSeen[i]!);
      items.start();
      state.pads.forEach((item, i) => {
        if (item === null || !padSeen[i]) return;
        const at = PADS[i]!;
        const far = spot.set(at.x, at.y, at.z).distanceTo(camera.position);
        if (far > ITEM_GONE) return;
        addItem(item, m.compose(spot.set(at.x, at.y + 2 + Math.sin(now / 700 + i) * 0.25, at.z), turn.setFromEuler(way.set(LEAN[item] ?? 0.25, now / 900 + i, 0, 'YXZ')), size.setScalar(1.15 * Math.min(1, (ITEM_GONE - far) / (ITEM_GONE - ITEM_FADE)))), LIME);
      });

      // --- Missiles, mines, puddles and blasts ---
      rings.start();
      puddles.start();
      if (firstSeen.size > 200) firstSeen.clear();
      trail += dt * 30;
      const puffs = trail >= 1;
      if (puffs) trail = 0;
      let after: THREE.Vector3 | null = null;
      for (const b of shown.b.missiles) {
        const [id, by, , , , yaw, climb, target] = b;
        let [x, y, z] = glide(old.get(id), b as unknown as BoltView, shown.t);
        const age = ageOf(id, now);
        if (by === me) {
          // Yours starts from your car's nose, which is drawn ahead of where the server has it.
          const ahead = Math.max(0, 1 - age / CATCH_UP) * Math.min(0.3, (playback.delay + lag) / 1000) * MISSILE.speed * 1.5;
          x += Math.sin(yaw) * Math.cos(climb) * ahead;
          y += Math.sin(climb) * ahead;
          z += Math.cos(yaw) * Math.cos(climb) * ahead;
        }
        if (puffs) effects.smoke(x - Math.sin(yaw) * 1.2, y, z - Math.cos(yaw) * 1.2, false);
        addItem('missile', m.compose(spot.set(x, y, z), turn.setFromEuler(way.set(-climb, yaw, Math.sin(age * 5) * 0.35, 'YXZ')), one), drawnFor(by).color);
        if (target === me) after = new THREE.Vector3(x, y, z);
      }
      for (const [id, by, x, y, z, ready] of state.mines) {
        const grown = Math.min(1, ageOf(id, now) * 4);
        addItem('mine', m.compose(spot.set(x, y + 0.95, z), turn.setFromEuler(way.set(0.2, now / 1100, 0, 'YXZ')), size.setScalar(grown)));
        if (ready) rings.add(onFloor(x, y, z, MINE.trigger), drawnFor(by).color);
      }
      for (const [id, , x, y, z] of state.puddles) puddles.add(onFloor(x, y, z, SLICK.radius * Math.min(1, 0.3 + ageOf(id, now) * 2)));
      waves = waves.filter((w) => {
        w.age += dt;
        const r = w.age * BLAST.speed;
        // Three rings, one behind the other, each lower than the last.
        for (let k = 0; k < 3; k++) if (r - k * 2.2 > 0.5) rings.add(onFloor(w.x, w.y, w.z, Math.min(w.size, r - k * 2.2), (5 - k * 1.5) * Math.max(0.1, 1 - r / (w.size + 5))), w.color);
        return r < w.size + 4;
      });
      for (const [id, c] of places) {
        if (c.wrecked > 0) continue;
        const d = drawnFor(id);
        if (c.charge > 0) {
          addItem('blast', m.copy(d.pose.at).multiply(part.makeTranslation(0, CARS[c.kind]!.roof + 0.8, 0)).multiply(part.makeScale(1.1, 1.1, 1.1)));
          // How far it'll reach.
          rings.add(onFloor(c.x, groundAt(c.x, c.z, c.y).y, c.z, BLAST.radius), d.color);
        }
        const o = c.pulls === null ? undefined : places.get(c.pulls);
        if (!o || o.wrecked > 0) continue;
        addItem('magnet', m.copy(d.pose.at).multiply(part.makeTranslation(0, CARS[c.kind]!.roof + 0.8, 0.4)).multiply(part.makeRotationX(-0.7)));
        // Hoops sliding along the line from the car it's pulling.
        facing.set(c.x - o.x, c.y - o.y, c.z - o.z);
        const long = Math.max(1, facing.length());
        turn.setFromUnitVectors(SKY, facing.divideScalar(long));
        for (let at = (now / 45) % 5; at < long - 1; at += 5) {
          rings.add(m.compose(spot.set(o.x + facing.x * at, o.y + 1 + facing.y * at, o.z + facing.z * at), turn, size.set(1.5, 1.5, 1.5)), d.color);
        }
      }
      items.finish();
      rings.finish();
      puddles.finish();

      // --- The camera, and the aiming mark ---
      const you = places.get(me) ?? others[0];
      if (you && (you.id !== me || you.wrecked === 0)) chase.follow(you as Body, dt);
      camera.position.set(chase.x, chase.y, chase.z);
      shake *= Math.exp(-dt * 7);
      if (shake > 0.01) {
        camera.position.x += Math.sin(now / 23) * shake * SHAKE_SIZE;
        camera.position.y += Math.sin(now / 31) * shake * SHAKE_SIZE * 0.6;
      }
      camera.lookAt(chase.lookX, chase.lookY, chase.lookZ);
      const wide = stage ? STAGE_FOV : (page.w < page.h ? 82 : 68) + (self?.body.boosting ? 9 : 0);
      if (stage) {
        camera.fov = wide;
        camera.updateProjectionMatrix();
        stage.aim(camera, page.h > 0 ? Math.min(0.55, titles.offsetHeight / page.h) : 0);
      }
      if (Math.abs(camera.fov - wide) > 0.05) {
        camera.fov += (wide - camera.fov) * (1 - Math.exp(-dt * 5));
        camera.updateProjectionMatrix();
      }
      // On the car a missile or the magnet would go for, or else straight ahead.
      const aims = mine?.weapon === 'missile' ? MISSILE : mine?.weapon === 'magnet' ? MAGNET : null;
      const locked = self && aims ? carAhead({ ...self.body, id: me }, others, aims) : null;
      aim.visible = !!self && !stage && (locked !== null || mine?.weapon === 'laser' || mine?.weapon === 'missile');
      aim.scale.setScalar(locked ? 2.6 : 1);
      if (locked) {
        aim.position.set(locked.x, locked.y + 0.9, locked.z);
        aim.quaternion.copy(camera.quaternion);
      } else if (aim.visible && self) {
        const line = newBolt(0, me, { ...self.body, ...places.get(me)! });
        const far = AIM_AT / Math.hypot(line.vx, line.vy, line.vz);
        aim.position.set(line.x + line.vx * far, line.y + line.vy * far, line.z + line.vz * far);
        aim.quaternion.copy(camera.quaternion);
      }
      // Everyone's name while they're in view, big enough to read from the far side, and an arrow while they aren't.
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      arena.show(view);
      const tall = Math.tan((camera.fov * Math.PI) / 360);
      for (const [id, { arrow, body }] of cars) {
        if (!arrow) continue;
        if (!body || stage) {
          arrow.hidden = true;
          continue;
        }
        const d = spot.set(body.x, body.y + 3.2, body.z).distanceTo(camera.position);
        if (inView(spot.x, spot.y, spot.z, 9)) names.add(id, spot.x, spot.y, spot.z, Math.max(0.8, d < 70 ? d * 0.05 : 3.5 + (d - 70) * 0.036));
        spot.set(body.x, body.y + 1, body.z).applyMatrix4(camera.matrixWorldInverse);
        const angle = outOfView(spot.x, spot.y, spot.z, tall * camera.aspect, tall);
        arrow.hidden = angle === null;
        if (angle === null) continue;
        const at = edgeSpot(angle, page.w, page.h);
        const far = Math.max(0, Math.min(1, (d - ARROW_NEAR) / (ARROW_FAR - ARROW_NEAR)));
        arrow.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) rotate(${angle.toFixed(3)}rad) scale(${(1.25 - far * 0.5).toFixed(2)})`;
      }
      names.finish();
      spot.copy(after ?? camera.position).applyMatrix4(camera.matrixWorldInverse);
      const from = after && self ? outOfView(spot.x, spot.y, spot.z, tall * camera.aspect, tall) : null;
      missileArrow.hidden = from === null;
      if (from !== null) {
        const at = edgeSpot(from, page.w, page.h);
        missileArrow.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) rotate(${from.toFixed(3)}rad) scale(1.5)`;
      }

      // --- Engines, warnings and music ---
      const across = camera.matrixWorld.elements;
      Object.assign(ear, { x: camera.position.x, y: camera.position.y, z: camera.position.z, rightX: across[0]!, rightZ: across[2]! });
      const running = (c: CarView, gas: number) => ({ id: c.id, x: c.x, y: c.y, z: c.z, engine: engineOf(c, speedOf(c), gas) });
      const here = places.get(me);
      sounds.update({
        ear, mine: here && here.wrecked === 0 ? running(here, going ? Math.abs(gas) : 0) : null, others: others.map((c) => running(c, THEIR_GAS)),
        missile: after && self ? { x: after.x, y: after.y, z: after.z, far: Math.hypot(after.x - self.body.x, after.y - self.body.y, after.z - self.body.z) } : null,
        low: going && isLow(mine),
      });
      music?.update({ at: sinceDouble(state) + (now - playback.arrival(state)) / 1000, won: state.phase === 'done' ? state.leaders.includes(me) : null });

      paint.uniforms.time!.value = now / 1000;
      renderer.info.reset();
      if (pipeline) pipeline.render();
      else renderer.render(scene, camera);

      // --- Words that change between states ---
      const b = self?.body;
      const meter = b?.turbo ?? mine?.turbo ?? 0;
      setBar(turbo, meter / TURBO_MAX, '');
      turbo.row.classList.toggle('is-low', meter < TURBO_NEEDED && !b?.boosting);
      turbo.row.classList.toggle('is-on', b?.boosting ?? false);
      aimHit.classList.toggle('is-on', now < hitUntil);
      while (feedLines.length > 0 && feedLines[0]!.until < now) feedLines.shift()!.node.remove();
      if (news && now > news.until) news = null;
      showWords(state);

      work += (performance.now() - began - work) * 0.05;
      if (now > statsAt) {
        statsAt = now + 500;
        const { calls, triangles } = renderer.info.render;
        stats(`${levelName()} · ${sharpness.toFixed(2)}× px · ${calls} draws · ${(triangles / 1000).toFixed(1)}k triangles · ${music?.playing ?? 0} notes · ${work.toFixed(1)} ms`);
      }
    });

    const resizer = new ResizeObserver(() => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      page.w = w;
      page.h = h;
      renderer.setSize(w, h, false);
      pipeline?.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- The ending ---

    function showStage(state: State) {
      const order = [...state.cars].sort((a, b) => b.score - a.score);
      stage = new Stage(paint, order.map((c) => ({ id: c.id, kind: c.kind, score: c.score, color: drawnFor(c.id).color })));
      scene.add(stage.group);
      wrap.classList.add('is-stage');
      titles.hidden = false;
      titles.style.setProperty('--rows', String(Math.ceil(order.length / 2)));
      const scores = order.map((c) => c.score);
      for (const c of order) {
        const row = el(`nw-title${c.id === me ? ' is-me' : ''}`, titles, 'li');
        row.style.setProperty('--player', colorOf(c.id));
        el('nw-place', row, 'b').textContent = String(placeOf(scores, c.score));
        const words = el('nw-words', row);
        const top = el('nw-top', words);
        el('nw-name', top, 'span').textContent = c.id === me ? 'You' : nameOf(c.id);
        const told = state.titles.find((t) => t.id === c.id);
        el('nw-called', top, 'b').textContent = told?.title ?? '';
        el('nw-why', words).textContent = told?.why ?? '';
        const score = el('nw-score', row, 'b');
        score.textContent = String(c.score);
        score.setAttribute('aria-label', `${c.score} ${c.score === 1 ? 'point' : 'points'}`);
      }
    }

    // --- Words ---

    function setBar({ row, fill, value }: typeof health, share: number, text: string) {
      fill.style.transform = `scaleX(${Math.max(0, Math.min(1, share)).toFixed(3)})`;
      row.setAttribute('aria-valuenow', String(Math.round(share * 100)));
      setText(value, text);
    }

    function showWords(state: State) {
      const text = bannerText(state, me, nameOf, news?.wreck ?? null);
      setText(banner, text);
      banner.hidden = text === '';
      const now = performance.now();
      // Your own car is where you have it, so mines are ahead of you and not of where you were.
      const sees = self ? { ...state, cars: state.cars.map((c) => (c.id === me ? { ...c, ...self!.body } : c)) } : state;
      const danger = warningText(sees, me, nameOf);
      if (danger !== '') {
        setText(warn, danger);
        warnUntil = now + WARN_MS;
      }
      warn.hidden = now > warnUntil || !self;
      const hint = helpText(state, me, controls.using, now < teachUntil);
      setText(help, hint);
      help.hidden = hint === '';
    }

    /** "Ann 💥 Bob" in their colors, or "Bob 💥" for somebody who wrecked themselves. */
    function addToFeed(w: Wreck, now: number) {
      const node = el('nw-line', feed);
      const who = (id: string) => {
        const name = el('nw-who', node, 'b');
        name.textContent = id === me ? 'You' : nameOf(id);
        name.style.color = colorOf(id);
      };
      if (w.by) {
        who(w.by);
        node.append(' wrecked ');
        who(w.who);
        if (w.who === me) node.lastChild!.textContent = 'you';
      } else {
        who(w.who);
        node.append(w.who === me ? ' wrecked yourself' : ' wrecked themselves');
      }
      node.append(` ${w.how === 'ram' ? '💥' : WEAPONS[w.how].icon}`);
      if (w.by && w.worth > 1) node.append(' ×2');
      feedLines.push({ node, until: now + FEED_SECONDS * 1000 });
      if (feedLines.length > 4) feedLines.shift()!.node.remove();
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        playback.push(state, now);
        mood.see(state, me);
        if (!music) {
          music = new Music(sound, writeTune(state.tune), volume, () => mood.bar());
          music.setHidden(document.hidden);
        }
        if (before) hearNews(before, state, now);

        for (const w of state.wrecks) {
          if (w.n <= wrecksSeen) continue;
          // Ones from before we got here are old news.
          if (wrecksSeen >= 0) {
            addToFeed(w, now);
            if (w.who === me || w.by === me) news = { wreck: w, until: now + NEWS_SECONDS * 1000 };
          }
          wrecksSeen = w.n;
        }
        wrecksSeen = Math.max(0, wrecksSeen);
        for (const b of state.booms) {
          if (boomsSeen >= 0 && b.n > boomsSeen) showBoom(b);
        }
        boomsSeen = Math.max(0, boomsSeen, ...state.booms.map((b) => b.n));

        const mine = state.cars.find((c) => c.id === me);
        if (mine) {
          timeAnswer(mine.seen, now);
          if (before && mine.landed > landed) hitUntil = now + 350;
          landed = mine.landed;
          if (self && driving(state, mine)) {
            const { x, y, z, yaw } = self.body;
            self.correct(mine, playback.arrival(state) - lag);
            slack.x += x - self.body.x;
            slack.y += y - self.body.y;
            slack.z += z - self.body.z;
            slackYaw += Math.atan2(Math.sin(yaw - self.body.yaw), Math.cos(yaw - self.body.yaw));
            // Anything we didn't see coming is blended in; only a jump across the arena is shown as it is.
            if (slack.length() > 16) slack.set(0, 0, 0);
          }
          if (self && mine.wrecked > 0) self = null;
          setBar(health, mine.health / HEALTH, String(mine.health));
          health.row.classList.toggle('is-low', mine.health < 30);
          if (mine.weapon !== holding) {
            holding = mine.weapon;
            const times = holding ? taught.get(holding) ?? 0 : 2;
            teachUntil = times < 2 ? now + TEACH_MS : 0;
            if (holding) taught.set(holding, times + 1);
          }
          setText(slotIcon, mine.weapon ? WEAPONS[mine.weapon].icon : '');
          setText(slotUses, mine.weapon ? String(mine.uses) : '');
          buttons.fire.classList.toggle('is-full', mine.weapon !== null);
          buttons.fire.setAttribute('aria-label', mine.weapon ? `${WEAPONS[mine.weapon].name}, ${mine.uses} left` : 'No weapon');
        }

        setText(clock, clockText(state.phase === 'play' ? state.clock : state.phase === 'ready' ? PLAY_SECONDS : 0));
        const rush = state.phase === 'play' && state.clock <= DOUBLE_SECONDS;
        wrap.classList.toggle('is-rush', rush);
        double.hidden = !rush;
        const order = [...state.cars].sort((a, b) => b.score - a.score);
        for (const [id, { row, score }] of rows) {
          const i = order.findIndex((c) => c.id === id);
          row.hidden = i < 0;
          if (i < 0) continue;
          row.style.order = String(i);
          row.classList.toggle('is-out', order[i]!.wrecked > 0);
          setText(score, String(order[i]!.score));
        }
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        document.removeEventListener('visibilitychange', onHide);
        sounds.stop();
        music?.stop();
        stats('');
        pipeline?.dispose();
        names.dispose();
        disposeAll(scene);
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
