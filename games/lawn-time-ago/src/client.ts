import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createBits } from './bits.ts';
import { createControls } from './controls.ts';
import { COURSES } from './courses.ts';
import { BOX_COLORS, createCrates } from './crates.ts';
import { cuesFor, driftCues } from './cues.ts';
import { createMower } from './dad.ts';
import { DADS, isOutfit, MOWERS } from './garage.ts';
import type { Outfit } from './garage.ts';
import { createGrass } from './grass.ts';
import type { Press } from './gamepad.ts';
import { AGES, LAST_AGE } from './history.ts';
import { ITEM_INFO } from './items.ts';
import { createKit } from './kit.ts';
import { cellsNear, CELLS, lawnMask, unpackCuts } from './lawn.ts';
import type { Cuts } from './lawn.ts';
import { createMap } from './map.ts';
import { createMusic } from './music.ts';
import { angleTo, chargeLevel, clamp, HURTS } from './physics.ts';
import type { Body, Drive } from './physics.ts';
import { LOOKS } from './scenery.ts';
import { Self } from './self.ts';
import { createLabel, disposeAll } from './shapes.ts';
import { driving } from './shared.ts';
import type { Action, MowerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import { createStorm } from './storm.ts';
import { createThings } from './things.ts';
import {
  BAG_LEAST, BOARD_SHARE, BREAK_SECONDS, BUMP_FELT, DECK, DONE_SECONDS, STORM_SECONDS, SWEEP_SECONDS, TICK_MS, TOP_SPEED,
} from './tuning.ts';
import {
  awardLines, bannerText, changeLines, gotchaText, helpText, historyBook, lastRace, ordinal, ouchText, PRIZES, winnerText,
} from './words.ts';
import { createWorld, SHADOW_SPAN } from './world.ts';
import type { World } from './world.ts';
import './style.css';

/** Other mowers are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
const MAX_DELAY_MS = 350;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** Your own mower is driven in steps no longer than this, however slow the frames. */
const STEP_S = 1 / 45;
/** Name tags: their height is the distance times this, kept between the smallest and biggest; hidden up close. */
const TAG = { perUnit: 0.052, least: 0.75, most: 2.6, hide: 7, fade: 13 };
/** A bump's jolt and the camera's shake fade at these rates per second, and the most it shakes, in units. */
const JOLT_FADE = 6;
const SHAKE_FADE = 8;
const SHAKE_SIZE = 0.35;
/** A closing speed this big gives the biggest jolt. */
const HARD_HIT = 25;
/** The server's word on a bump we already showed ourselves is ignored for this long. */
const OWN_BUMP_MS = 500;
/** The same for the pop of a boost box. */
const OWN_POP_MS = 1000;
/** The fire behind a rocket mower. */
const FIRE = [0xff5a1f, 0xffb13d, 0xfff27a];
/** How far the body swings round in a drift, and how far it leans in a corner, in radians. */
const DRIFT_SWING = 0.42;
const MAX_LEAN = 0.09;
/** Grass we cut ourselves, that the server never heard about, stands up again after this long. */
const UNCUT_MS = 1500;
const ASK_AGAIN_MS = 600;
const TOAST_MS = 2600;
/** How long clippings stay on your screen. */
const COVER_MS = 1100;
/** How high a hovering mower floats. */
const HOVER_HIGH = 1.3;
/** The sparks for a small and a big boost, and before there's any. */
const SPARKS = [0xcfd8dc, 0x5fd0ff, 0xffa02e];

/** Where the mower and dad you picked are kept, for next time. */
const OUTFIT_KEY = 'lawn-time-ago.outfit';
/** While you're picking, the camera's this far round toward your front, in radians, and this far away. */
const PICK_VIEW = { round: 2.55, back: 6.6, high: 3 };
/** At least this wide and high, the points and the history book fit side by side. */
const ROOMY = { wide: 1000, high: 540 };

interface Pose { x: number; z: number; yaw: number; speed: number }

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    // Phones and tablets get cheaper shadows and less long grass, and weak machines no shadows at all.
    const small = window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
    const shadowSize = modest ? 0 : small ? 1024 : 2048;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest || small ? 1.25 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);
    if (shadowSize > 0) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    const stillness = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);

    // --- The page ---

    const wrap = el('lt', root);
    renderer.domElement.className = 'lt-canvas';
    wrap.append(renderer.domElement);
    const cover = el('lt-cover', wrap, 'canvas') as HTMLCanvasElement;
    const hud = el('lt-hud', wrap);
    const corner = el('lt-corner', hud);
    const placeLabel = el('lt-place', corner);
    const placeText = document.createTextNode('');
    const placeOf = document.createElement('small');
    placeLabel.append(placeText, placeOf);
    const ageLabel = el('lt-age', corner);
    const grassLabel = el('lt-grass', corner);
    const mapBox = el('lt-mapbox', hud);
    const mapCanvas = el('lt-map', mapBox, 'canvas') as HTMLCanvasElement;
    const trackName = el('lt-track', mapBox);
    const banner = el('lt-banner', hud);
    banner.setAttribute('role', 'status');
    const toast = el('lt-toast', hud);
    toast.setAttribute('role', 'status');
    toast.hidden = true;
    const help = el('lt-help', hud);
    const helpTitle = el('', help, 'b');
    const helpLine = el('', help, 'span');
    const buttons = el('lt-buttons', hud);
    const makeButton = (name: string, what = name) => {
      const button = el(`lt-button is-${name.toLowerCase()}`, buttons, 'button');
      button.textContent = what;
      button.tabIndex = -1;
      return button;
    };
    // The bag and the item are always there, to show what's in them. Drift and Brake are only for touch.
    const sprayButton = makeButton('Spray', '');
    const itemButton = makeButton('Item', '');
    const brakeButton = makeButton('Brake');
    const driftButton = makeButton('Drift');
    el('lt-icon', sprayButton, 'span').textContent = '🌿';
    const sprayKey = el('lt-key', sprayButton, 'span');
    const itemIcon = el('lt-icon', itemButton, 'span');
    const itemKey = el('lt-key', itemButton, 'span');
    sprayButton.setAttribute('aria-label', 'Spray clippings');
    for (const button of [sprayButton, itemButton, brakeButton, driftButton]) {
      button.addEventListener('pointerdown', () => button.classList.add('is-down'));
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(end, () => button.classList.remove('is-down'));
    }
    const knob = el('lt-knob', wrap);
    const jump = el('lt-storm', wrap);
    el('lt-swirl', jump);
    const news = el('lt-news', jump);
    news.setAttribute('role', 'status');
    const newsTitle = el('', news, 'h2');
    const newsList = el('', news, 'ul');
    const end = el('lt-end', wrap);
    end.hidden = true;
    const board = el('lt-board', end);
    const book = el('lt-book', end);
    const flip = el('lt-flip', end, 'button');
    flip.tabIndex = -1;

    // Before the first race: which mower, and which dad.
    const picker = el('lt-pick', wrap);
    picker.hidden = true;
    const pickTitle = el('lt-pick-title', picker);
    const pickRows = ([['Your mower', MOWERS], ['Your dad', DADS]] as const).map(([title, list], row) => {
      const line = el('lt-pick-row', picker);
      line.setAttribute('role', 'group');
      line.setAttribute('aria-label', title);
      const head = el('lt-pick-head', line);
      el('', head, 'span').textContent = title;
      const key = el('lt-key', head, 'span');
      const choices = list.map(({ icon, name }, i) => {
        const button = el('lt-choice', line, 'button');
        button.tabIndex = -1;
        el('', button, 'span').textContent = icon;
        button.append(name);
        button.addEventListener('click', () => choose(row, i));
        return button;
      });
      return { key, choices };
    });

    const byId = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => byId.get(id)?.name ?? 'Someone';
    const colorOf = (id: string) => byId.get(id)?.color ?? '#cccccc';

    // --- The scene ---

    const scene = new THREE.Scene();
    const fog = new THREE.Fog(0xffffff, 150, 560);
    scene.fog = fog;
    const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 1000);
    const grass = createGrass(modest ? 1400 : small ? 3200 : 8000, small || modest ? 58 : 76);
    const bits = createBits(modest ? 60 : small ? 120 : 260);
    const storm = createStorm();
    const things = createThings();
    const crates = createCrates();
    const kit = createKit();
    scene.add(grass.field, bits.mesh, storm.group, things.group, crates.mesh);
    const map = createMap(mapCanvas, colorOf, me);
    // The shadow picture is only as big as the ground around you, so it moves with you, in steps
    // of one texel so the shadows don't shimmer.
    const texel = shadowSize > 0 ? SHADOW_SPAN / shadowSize : 1;
    let world: World | null = null;
    /** Which squares are grass right now. */
    let mask: Uint8Array = new Uint8Array(CELLS);

    interface Drawn {
      model: ReturnType<typeof createMower>;
      label?: THREE.Sprite;
      x: number;
      z: number;
      yaw: number;
      lean: number;
      turn: number;
      swing: number;
      jolt: number;
      bumps: number;
      /** A bump the server told us about, waiting until the moment it's drawn at. */
      joltAt: number;
      joltSize: number;
      /** How much they'd cut, last we looked, and how hard clippings are flying. */
      cut: number;
      spray: number;
      owed: number;
      splashed: boolean;
      /** How far off the ground they are, and their lasso, once they've used one. */
      lift: number;
      rope?: { line: THREE.Mesh; loop: THREE.Mesh };
    }
    const ropeShape = new THREE.CylinderGeometry(0.09, 0.09, 1, 5).rotateX(Math.PI / 2);
    const drawn = new Map<string, Drawn>();
    function drawnFor(m: MowerView, look: number): Drawn {
      let d = drawn.get(m.id);
      if (d) return d;
      const model = createMower(colorOf(m.id), look, kit);
      scene.add(model.root);
      let label: THREE.Sprite | undefined;
      if (m.id !== me) {
        label = createLabel(nameOf(m.id), colorOf(m.id));
        scene.add(label);
      }
      d = {
        model, label, x: NaN, z: NaN, yaw: 0, lean: 0, turn: 0, swing: 0, jolt: 0, bumps: m.bumps, joltAt: 0, joltSize: 0, cut: m.cut, spray: 0, owed: 0, splashed: false, lift: 0,
      };
      drawn.set(m.id, d);
      return d;
    }

    // --- State ---

    let latest: State | null = null;
    /** The track this race is on. */
    let course = COURSES[0]!;
    /** What we've picked to be, before the server's said so. */
    let picked: Outfit | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    let self: Self | null = null;
    /** How far our drawn mower is from where it really is, shrinking as it catches up. */
    let slack = { x: 0, z: 0, yaw: 0 };
    let shown: Pose | null = null;
    let camYaw = 0;
    let camBack = 11;
    let camPos: THREE.Vector3 | null = null;
    const camLook = new THREE.Vector3();
    /** How far in the past other mowers are drawn, grown on a bumpy connection. */
    let delay = DELAY_MS;
    /** How late states have lately been, beyond the usual, in milliseconds. */
    let jitter = 0;
    /** When we saw the storm start, and which age it's ending. */
    let stormAt = 0;
    let stormAge = -1;

    // --- The lawn ---

    /** Who the server says cut each square: 0 nobody yet, or 1 more than their number. */
    const cutBy = new Uint8Array(CELLS);
    let lawnAge = -1;
    let lawnRace = -1;
    /** How many squares we've been told about, and when we last said we'd missed some. */
    let rev = 0;
    let askedAt = -Infinity;
    /** News of other people's cutting waits until they're drawn doing it. */
    let waiting: { at: number; cuts: Cuts }[] = [];
    /** Squares we've cut on screen before the server has said so, and when. */
    const guessed = new Map<number, number>();
    const tints = new Map<string, THREE.Color>();
    const tintOf = (id: string) => {
      let tint = tints.get(id);
      if (!tint) tints.set(id, tint = new THREE.Color(colorOf(id)));
      return tint;
    };

    function hearLawn(state: State, now: number) {
      if (state.age !== lawnAge || state.race !== lawnRace) {
        lawnAge = state.age;
        lawnRace = state.race;
        rev = 0;
        waiting = [];
        guessed.clear();
        cutBy.fill(0);
      }
      const { from, rev: newest, cuts } = state.lawn;
      if (from > rev) {
        // We've missed some, such as after opening the page again.
        if (now - askedAt > ASK_AGAIN_MS) {
          askedAt = now;
          send({ lawn: rev });
        }
        return;
      }
      if (newest === rev) return;
      const lots = newest - rev > 400;
      rev = newest;
      waiting.push({ at: lots ? -Infinity : state.at, cuts });
    }

    function growLawn(state: State, when: number, now: number) {
      if (!world || world.ground.age !== lawnAge) return;
      const mine = state.crew.indexOf(me);
      while (waiting[0] && (waiting[0].at <= when || waiting.length > 60)) {
        unpackCuts(waiting.shift()!.cuts, (player, cell) => {
          cutBy[cell] = player + 1;
          // Our own is on screen already, unless someone beat us to it.
          if (player === mine && guessed.has(cell)) guessed.delete(cell);
          else grass.cut(cell, tintOf(state.crew[player] ?? ''));
        });
      }
      for (const [cell, at] of guessed) {
        if (now - at < UNCUT_MS) break;
        guessed.delete(cell);
        if (!cutBy[cell]) grass.uncut(cell);
      }
    }

    /** Cuts under our own mower straight away. Returns how many squares were fresh. */
    function cutOwn(from: Pose, to: Pose, now: number): number {
      let fresh = 0;
      for (const cell of cellsNear(from.x, from.z, to.x, to.z, DECK)) {
        if (!mask[cell] || cutBy[cell] || guessed.has(cell)) continue;
        guessed.set(cell, now);
        grass.cut(cell, tintOf(me));
        fresh++;
      }
      return fresh;
    }

    /** Makes the world for the age we should be looking at, if it isn't this one. */
    function build(state: State, age: number) {
      if (world && world.ground.age === age && world.ground.course === course) return;
      if (world) {
        scene.remove(world.root, world.sky);
        world.dispose();
      }
      world = createWorld(course, age, state.spots, grass, kit, shadowSize, modest || small || eased > 0);
      things.puffColor(LOOKS[age]!.grass.short);
      world.sun.castShadow = shadowSize > 0 && eased === 0;
      mask = lawnMask(world.ground);
      fog.color.set(LOOKS[age]!.haze);
      scene.background = fog.color;
      scene.add(world.root, world.sky);
      world.mowed(state.spots);
      // What's been cut already, if we came in partway through.
      if (age === lawnAge) cutBy.forEach((by, cell) => { if (by) grass.cut(cell, tintOf(state.crew[by - 1] ?? '')); });
      // Get it all ready now, or the first look round makes the game stutter.
      renderer.compile(scene, camera);
    }

    // --- Telling the server, and timing its answers ---

    let sent: Drive = { steer: 0, gas: 0, drift: false };
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;
    /** When our own mower last bumped someone in the browser, so the server's echo isn't played twice. */
    let ownBumpAt = -Infinity;
    /** The same for driving into a boost box. */
    let ownPopAt = -Infinity;
    let shake = 0;
    let cutting = 0;

    /** Spray or use the item, if there's anything to spray or use. */
    function press(what: Press, anywhere = false) {
      if (latest?.phase === 'pick') {
        if (anywhere) return;
        const row = what === 'spray' ? 0 : 1;
        const now = outfitNow();
        if (now) choose(row, (now[row] + 1) % pickRows[row]!.choices.length);
        return;
      }
      const mine = latest?.mowers.find((m) => m.id === me);
      if (!latest || !mine || !driving(latest, mine)) return;
      if (what === 'spray' ? mine.bag >= BAG_LEAST && !mine.spray : mine.held) send({ press: what });
    }
    const controls = createControls(wrap, knob, { drift: driftButton, brake: brakeButton }, { spray: sprayButton, item: itemButton }, press);

    const outfitNow = (): Outfit | undefined => picked ?? latest?.mowers.find((m) => m.id === me)?.outfit;
    function choose(row: number, which: number) {
      const now = outfitNow();
      if (!now || latest?.phase !== 'pick' || now[row] === which) return;
      picked = row === 0 ? [which, now[1]] : [now[0], which];
      sounds.play('pick');
      send({ outfit: picked });
      try { localStorage.setItem(OUTFIT_KEY, JSON.stringify(picked)); } catch { /* Private browsing. */ }
    }
    /** Starts out as whatever we were last time. */
    function wearLastTime(state: State) {
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(OUTFIT_KEY) ?? 'null');
        if (state.phase === 'pick' && isOutfit(saved)) send({ outfit: picked = saved });
      } catch { /* Private browsing. */ }
    }

    function sendDrive(drive: Drive, now: number) {
      const pressed = drive.drift !== sent.drift || Math.sign(drive.gas) !== Math.sign(sent.gas);
      const changed = pressed || Math.hypot(drive.steer - sent.steer, drive.gas - sent.gas) > 0.04;
      const busy = drive.steer !== 0 || drive.gas !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = drive;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ drive: [Math.round(drive.steer * 100) / 100, Math.round(drive.gas * 100) / 100, drive.drift ? 1 : 0], n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Working out where mowers are right now ---

    /** Where someone is drawn at a moment on the server's clock, or null if they aren't on the track. */
    function poseAt(id: string, when: number): Pose | null {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.mowers.find((m) => m.id === id);
      const b = find(next);
      if (!b) return null;
      const a = next > 0 ? find(next - 1) : undefined;
      // A big jump means they were put somewhere else, so don't glide across the track.
      if (!a || Math.hypot(a.x - b.x, a.z - b.z) > 12) return b;
      const from = history[next - 1]!.at;
      const t = clamp((when - from) / Math.max(1, history[next]!.at - from), 0, 1.3);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: mixAngle(a.yaw, b.yaw, t), speed: a.speed + (b.speed - a.speed) * t };
    }

    // --- Keeping it smooth ---

    let slowness = 0;
    /** How many things have been given up so far. */
    let eased = 0;
    const showStats = () => stats(`${shadowSize > 0 && eased === 0 ? 'shadows' : 'no shadows'} · ${sharpness.toFixed(2)}×`);
    showStats();
    /** If this device can't keep up: first less grass and no shadows, and then fewer pixels. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 40 ? dt : -dt), 0, 3);
      if (slowness < 2.5) return;
      slowness = 0;
      if (eased === 0) {
        if (world) world.sun.castShadow = false;
        grass.fewer();
        bits.fewer();
      } else if (sharpness > 0.6) {
        sharpness = Math.max(0.6, sharpness * 0.78);
        renderer.setPixelRatio(sharpness);
        resize();
      }
      eased++;
      showStats();
    }

    function resize() {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      end.classList.toggle('is-roomy', w >= ROOMY.wide && h >= ROOMY.high);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    // --- The mowers ---

    const around = (n: number) => (Math.random() - 0.5) * n;

    function drawMower(state: State, m: MowerView, at: Pose, now: number, dt: number) {
      const d = drawnFor(m, state.crew.indexOf(m.id));
      const { model } = d;
      const isMe = m.id === me;
      const slide = isMe && self ? self.body : m;
      if (world) model.dress((isMe && picked) || m.outfit, world.ground.age);
      // A new race counts from nothing again.
      d.bumps = Math.min(d.bumps, m.bumps);
      // A bump from the server: jolt when the mower is drawn at that moment (now for our own).
      if (m.bumps > d.bumps) {
        d.bumps = m.bumps;
        const size = Math.min(1, m.hit / HARD_HIT);
        if (!isMe) {
          d.joltAt = now + delay;
          d.joltSize = size;
        } else if (now - ownBumpAt > OWN_BUMP_MS) {
          d.jolt = Math.max(d.jolt, size);
          shake = Math.max(shake, size);
        }
      }
      if (d.joltAt > 0 && now >= d.joltAt) {
        d.jolt = Math.max(d.jolt, d.joltSize);
        d.joltAt = 0;
      }
      d.jolt *= Math.exp(-dt * JOLT_FADE);
      const jumped = Number.isNaN(d.x) || Math.hypot(at.x - d.x, at.z - d.z) > 12;
      const yawRate = jumped || dt <= 0 ? 0 : angleTo(d.yaw, at.yaw) / dt;
      Object.assign(d, { x: at.x, z: at.z, yaw: at.yaw });

      // In the pond: down they go, with a splash.
      const dunked = m.dunk > 0;
      if (dunked && !d.splashed) for (let i = 0; i < 26; i++) bits.throw(i % 3 ? 0x7cc8f2 : 0xffffff, at.x + around(3), 0.4, at.z + around(3), around(9), 5 + Math.random() * 7, around(9), 0.28, 1);
      d.splashed = dunked;
      d.lift += ((slide.hover > 0 ? HOVER_HIGH + Math.sin(now / 130) * 0.15 : 0) - d.lift) * (1 - Math.exp(-dt * 9));
      model.root.position.set(at.x, dunked ? -1.1 + Math.sin(now / 160) * 0.12 : d.lift, at.z);
      model.root.rotation.y = at.yaw;

      const ease = 1 - Math.exp(-dt * 8);
      d.swing += (-slide.drift * DRIFT_SWING - d.swing) * ease;
      d.lean += (clamp(-yawRate * Math.abs(at.speed) * 0.002, -MAX_LEAN, MAX_LEAN) - d.lean) * ease;
      d.turn += (clamp(yawRate / 2, -1, 1) * 0.5 * (slide.drift !== 0 ? -0.6 : 1) - d.turn) * ease;
      const bounce = Math.abs(at.speed) > 2 ? Math.sin(now / 38 + d.x) * 0.025 : Math.sin(now / 30) * 0.012;
      model.body.position.y = bounce + d.jolt * 0.35 * Math.abs(Math.sin(now / 45));
      model.root.rotation.y += d.swing;
      if (slide.hurt > 0) {
        // Once right round, or sliding about.
        if (slide.how === HURTS.spin && !stillness) model.root.rotation.y += (1 - slide.hurt) ** 0.7 * Math.PI * 2;
        else if (slide.how === HURTS.slide) model.root.rotation.y += Math.sin(slide.hurt * 9) * 0.45;
      }
      // Nothing can hit them while they flicker.
      if (m.safe > 0 && slide.hurt <= 0 && driving(state, m) && !stillness && Math.floor(now / 110) % 2 === 1) model.root.visible = false;
      model.body.rotation.z = d.lean + d.jolt * 0.18 * Math.sin(now / 28);
      model.body.rotation.x = (dunked ? 0.35 : 0) + d.jolt * 0.1 * Math.sin(now / 37);
      model.move(at.speed * dt, d.turn, -d.lean * 2.6);
      const rocket = slide.boost > 0 && slide.rocket > 0;
      model.flame.visible = slide.boost > 0 && !rocket;
      model.flame.scale.setScalar(0.85 + Math.sin(now / 40) * 0.2);
      model.blaze.visible = rocket;
      model.blaze.scale.set(1 + Math.sin(now / 27) * 0.1, 1 + Math.sin(now / 33) * 0.1, 1 + Math.sin(now / 40) * 0.25);
      model.hold(m.held || null, m.joust > 0, now / 1000);
      drawRope(d, m, at);

      // Clippings out of the side, sparks from a drift, and smoke behind a boost.
      const facing = at.yaw + d.swing;
      const [fx, fz] = [Math.sin(facing), Math.cos(facing)];
      if (isMe) d.spray = cutting;
      else {
        d.spray = m.cut > d.cut ? 1 : d.spray * Math.exp(-dt * 7);
        d.cut = m.cut;
      }
      if (m.hose > 0) {
        for (let i = 0; i < 2; i++) {
          bits.throw(i ? 0xffffff : 0x7cc8f2, at.x + fx * 2.2, 1.4, at.z + fz * 2.2, fx * (24 + at.speed) + around(3.5), 3.5 + Math.random() * 1.5, fz * (24 + at.speed) + around(3.5), 0.24, 0.6);
        }
      }
      const colors = world ? LOOKS[world.ground.age]!.grass : LOOKS[0]!.grass;
      d.owed = Math.min(4, d.owed + dt * (d.spray * 34 + (slide.drift !== 0 ? 46 : 0) + (rocket ? 90 : slide.boost > 0 ? 24 : 0)));
      for (; d.owed >= 1; d.owed--) {
        const pick = Math.random();
        // The mower's right is -x when it faces +z.
        if (slide.drift !== 0 && pick < 0.6) {
          const side = Math.random() < 0.5 ? -1 : 1;
          bits.throw(SPARKS[chargeLevel(slide.charge)]!, at.x - fx * 1.4 + fz * side * 1.2, 0.3, at.z - fz * 1.4 - fx * side * 1.2, -fx * 5 + around(7), 2 + Math.random() * 4, -fz * 5 + around(7), 0.16, 0.4);
        } else if (rocket && pick < 0.85) {
          bits.throw(FIRE[Math.floor(pick * 30) % 3]!, at.x - fx * 3.4, 0.9, at.z - fz * 3.4, -fx * 9 + around(6), 1 + around(4), -fz * 9 + around(6), 0.42, 0.5, -3);
        } else if (slide.boost > 0 && pick < 0.7) {
          bits.throw(0xf4f0ff, at.x - fx * 2.8, 0.8, at.z - fz * 2.8, -fx * 6 + around(3), around(2), -fz * 6 + around(3), 0.4, 0.5, -2);
        } else if (d.spray > 0.1) {
          bits.throw(pick < 0.5 ? colors.short : colors.tall, at.x - fz * 1.9, 0.6, at.z + fx * 1.9, -fz * (6 + Math.random() * 4) + fx * at.speed * 0.4 + around(3), 3 + Math.random() * 3, fx * (6 + Math.random() * 4) + fz * at.speed * 0.4 + around(3), 0.17, 0.65);
        }
      }
    }

    /** The rope from someone's hand to whoever, or whatever, they've caught. */
    function drawRope(d: Drawn, m: MowerView, from: Pose) {
      if (!m.rope) {
        if (d.rope) d.rope.line.visible = d.rope.loop.visible = false;
        return;
      }
      if (!d.rope) {
        d.rope = { line: new THREE.Mesh(ropeShape, new THREE.MeshLambertMaterial({ color: 0xd9a441 })), loop: new THREE.Mesh(kit.shape('lasso'), kit.material) };
        scene.add(d.rope.line, d.rope.loop);
      }
      const { line, loop } = d.rope;
      const [id, x, z] = m.rope;
      const caught = drawn.get(id);
      const to = caught && !Number.isNaN(caught.x) ? caught : { x, z };
      line.visible = loop.visible = true;
      loop.position.set(to.x, 1.7, to.z);
      loop.scale.setScalar(id ? 1.7 : 1);
      line.position.set((from.x + to.x) / 2, 1.9, (from.z + to.z) / 2);
      line.scale.z = Math.hypot(to.x - from.x, to.z - from.z);
      line.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    }

    // --- Every frame ---

    let lastFrame = performance.now();
    let camAge = -1;
    let camCourse = course;
    let wasStorming = false;
    /** Whether our own mower was waiting in line, last frame. */
    let queued = false;
    /** Seconds into the age for whatever moves by itself, at the moment our own mower is drawn at. */
    let wild = 0;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      if (!latest || history.length === 0 || wrap.clientWidth === 0) return;
      if (elapsed < 0.5 && latest.phase === 'play') easeOff(elapsed);
      const state = latest;
      const time = now / 1000;
      const mine = state.mowers.find((m) => m.id === me);

      controls.update(dt);
      if (wrap.dataset.using !== controls.using) wrap.dataset.using = controls.using;
      const drive = controls.drive;
      if (driving(state, mine)) sendDrive(drive, now);
      else if (state.phase === 'storm' || state.phase === 'done') sendDrive({ steer: 0, gas: 0, drift: false }, now);
      // Holding go through a countdown, the pond or the wait to set off counts from the first moment.
      else if (mine) sendDrive(drive, now);

      // The storm: it sweeps up the track to us, and then it's all over the screen while the next age is built.
      const storming = state.phase === 'storm' ? (now - stormAt) / 1000 : -1;
      const over = storming > SWEEP_SECONDS * 0.6;
      jump.classList.toggle('is-on', over);
      build(state, storming > SWEEP_SECONDS + 0.25 ? Math.min(LAST_AGE, state.age + 1) : state.age);

      // Slow connections get a longer delay, so there's still a next state to glide to. It
      // grows quickly and shrinks slowly, so the glide itself never speeds up or slows down much.
      const wantDelay = Math.min(MAX_DELAY_MS, DELAY_MS + jitter);
      delay += clamp(wantDelay - delay, -30 * dt, 150 * dt);
      const when = now - offset - delay;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      growLawn(state, when, now);

      // Where the others are drawn, so our own mower bumps off them, not off where they were.
      const poses = new Map<string, Pose>();
      const others: Body[] = [];
      for (const m of state.mowers) {
        if (m.id === me) continue;
        const pose = poseAt(m.id, when);
        if (!pose) continue;
        poses.set(m.id, pose);
        // Lances and lassos go straight past people, as they do on the server.
        const past = !!mine && ((mine.joust > 0) !== (m.joust > 0) || mine.rope?.[0] === m.id || m.rope?.[0] === me);
        if (driving(state, m) && !past) others.push({ ...m, ...pose });
      }

      let fresh = 0;
      if (mine) {
        let at: Pose | null;
        if (driving(state, mine) && world) {
          if (!self) {
            self = new Self(mine, course.track);
            // Rolling up to the line we were drawn a bit in the past, and now we're not.
            if (queued && shown) slack = { x: shown.x - self.body.x, z: shown.z - self.body.z, yaw: angleTo(self.body.yaw, shown.yaw) };
          }
          const from = { ...self.body };
          // Small steps, however slow the frames are, so we drive like the server does.
          let hit = -1;
          for (let left = dt; left > 1e-6; left -= STEP_S) {
            const before = { ...self.body };
            hit = Math.max(hit, self.step(drive, world.ground, Math.min(left, STEP_S), now, others));
            for (const cue of driftCues(before, self.body)) sounds.play(cue);
            if (self.open(crates.places(state), state.boxes, now)) {
              sounds.play('pop');
              ownPopAt = now;
            }
          }
          if (hit >= BUMP_FELT && now - ownBumpAt > OWN_BUMP_MS / 2) {
            sounds.play('bump');
            const size = Math.min(1, hit / HARD_HIT);
            const d = drawn.get(me);
            if (d) d.jolt = Math.max(d.jolt, size);
            shake = Math.max(shake, size);
            ownBumpAt = now;
          }
          at = self.body;
          if (world.ground.age === lawnAge) fresh = cutOwn(from, at, now);
        } else {
          self = null;
          // Finished, or waiting in line after a storm, it rolls by itself, so it glides like everyone else's.
          at = mine.finished >= 0 || mine.hold > 0 ? poseAt(me, when) ?? mine : mine;
        }
        queued = mine.hold > 0;
        // Carry on from where we were drawn, closing the gap over a moment.
        const pull = Math.exp(-dt * 7);
        slack = { x: slack.x * pull, z: slack.z * pull, yaw: slack.yaw * pull };
        shown = { x: at.x + slack.x, z: at.z + slack.z, yaw: at.yaw + slack.yaw, speed: driving(state, mine) || mine.finished >= 0 || queued ? at.speed : 0 };
        if (storming > 0.25 && !stillness) {
          // Picked up and spun round.
          shown.yaw += (storming - 0.25) ** 2 * 14;
        }
        poses.set(me, shown);
      }
      cutting += (Math.min(1, fresh) - cutting) * (1 - Math.exp(-dt * (fresh > 0 ? 20 : 5)));

      for (const [id, d] of drawn) {
        const pose = poses.get(id);
        d.model.root.visible = !!pose;
        if (d.label) d.label.visible = !!pose;
        if (d.rope && !pose) d.rope.line.visible = d.rope.loop.visible = false;
      }
      for (const m of state.mowers) {
        const pose = poses.get(m.id);
        if (pose) drawMower(state, m, pose, now, dt);
      }
      crates.places(state);
      const popped = crates.draw(world?.ground.age === state.age, (i) => state.boxes[i] === '1' && !self?.took(i, now), time, stillness);
      for (const { x, z } of popped) for (let i = 0; i < 14; i++) bits.throw(BOX_COLORS[i % 3]!, x + around(1.6), 2 + around(1.6), z + around(1.6), around(14), 4 + Math.random() * 6, around(14), 0.32, 0.7);
      things.draw(state.phase === 'play' ? state.things : [], time);
      if (storming > 0.25) for (const d of drawn.values()) d.model.root.position.y = Math.min(9, (storming - 0.25) ** 2 * 40);
      bits.update(dt);

      if (shown && world) {
        const { track } = course;
        const { s } = track.locate(shown.x, shown.z, self?.s);
        storm.show(storming >= 0 && storming < SWEEP_SECONDS + 0.4 ? track.center(s + 80 * Math.max(0, 1 - storming / SWEEP_SECONDS)) : null, time);

        // The camera follows from behind.
        // The next age starts with the camera already behind you, wherever the storm caught you.
        const landed = wasStorming && storming < 0;
        wasStorming = storming >= 0;
        const jumped = !camPos || landed || camAge !== world.ground.age || camCourse !== course || camPos.distanceTo(tmp.set(shown.x, 5.6, shown.z)) > 45;
        camAge = world.ground.age;
        camCourse = course;
        const picking = state.phase === 'pick';
        const heading = storming > 0 || (mine?.dunk ?? 0) > 0 ? camYaw : shown.yaw + (picking ? PICK_VIEW.round + (stillness ? 0 : Math.sin(time * 0.5) * 0.25) : 0);
        if (jumped || (stillness && state.phase === 'ready')) camYaw = heading;
        camYaw = mixAngle(camYaw, heading, 1 - Math.exp(-dt * 3.8));
        // Before the start it's free to swing round from in front of you.
        if (!picking && state.phase !== 'ready') camYaw = heading - clamp(angleTo(camYaw, heading), -0.75, 0.75);
        const fast = Math.min(1.3, Math.abs(shown.speed) / TOP_SPEED);
        camBack += ((picking ? PICK_VIEW.back : 10.5 + fast * 2.6) - camBack) * (1 - Math.exp(-dt * 3));
        const tall = wrap.clientWidth < wrap.clientHeight;
        const want = tmp.set(shown.x - Math.sin(camYaw) * camBack, picking ? PICK_VIEW.high : tall ? 7 : 5.9, shown.z - Math.cos(camYaw) * camBack);
        if (!camPos || jumped) camPos = want.clone();
        camPos.lerp(want, 1 - Math.exp(-dt * 10));
        camera.position.copy(camPos);
        // A gentle shake when we're bumped.
        shake *= Math.exp(-dt * SHAKE_FADE);
        if (shake > 0.01 && !stillness) {
          camera.position.x += Math.sin(now / 23) * shake * SHAKE_SIZE;
          camera.position.y += Math.sin(now / 31) * shake * SHAKE_SIZE * 0.6;
        }
        // Past you at the track ahead, or while you're picking at your feet, which puts you above the choices.
        const past = picking ? 0 : 9;
        const look = tmp.set(shown.x + Math.sin(camYaw) * past, picking ? (tall ? -0.6 : 0.1) : 1.7, shown.z + Math.cos(camYaw) * past);
        if (jumped) camLook.copy(look);
        camLook.lerp(look, 1 - Math.exp(-dt * 11));
        camera.lookAt(camLook);
        const boosting = (self?.body.boost ?? 0) > 0 && !stillness;
        const fov = (tall ? 80 : 64) + (boosting ? ((self?.body.rocket ?? 0) > 0 ? 16 : 9) : 0);
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 6));
        camera.updateProjectionMatrix();

        // The sky, the sun's shadows and the long grass all follow along.
        world.sky.position.copy(camera.position);
        world.sun.target.position.set(Math.round(shown.x / texel) * texel, 0, Math.round(shown.z / texel) * texel);
        world.sun.position.copy(world.sun.target.position).add(SUN_OFFSET);
        grass.around(camera.position.x + Math.sin(camYaw) * (small ? 20 : 28), camera.position.z + Math.cos(camYaw) * (small ? 20 : 28), stillness ? 0 : time);
        if (state.phase === 'play' && world.ground.age === state.age) wild = Math.max(0, state.clock + (now - offset - state.at + lag) / 1000);
        else if (state.phase !== 'storm' || world.ground.age !== state.age) wild = 0;
        world.update(time, camera, wild, state.pickups, shown);
      }

      // Name tags keep a modest size on screen and fade out when someone's close.
      for (const [id, d] of drawn) {
        if (!d.label || !d.label.visible || !poses.has(id)) continue;
        const p = d.model.root.position;
        const away = camera.position.distanceTo(p);
        const size = clamp(away * TAG.perUnit, TAG.least, TAG.most);
        d.label.position.set(p.x, Math.max(0, p.y) + 4 + size * 0.5, p.z);
        d.label.scale.set(size * (d.label.userData.wide as number), size, 1);
        const fade = clamp((away - TAG.hide) / (TAG.fade - TAG.hide), 0, 1);
        d.label.visible = fade > 0 && storming < 0;
        (d.label.material as THREE.SpriteMaterial).opacity = fade;
      }

      sounds.engine({
        speed: shown?.speed ?? 0, running: !!mine && state.phase !== 'done' && storming < 0.3 && mine.dunk === 0, cutting, drifting: (self?.body.drift ?? 0) !== 0,
      });
      music.update(state.phase !== 'done', world?.ground.age ?? 0);
      renderer.render(scene, camera);
      if (world) map.draw(world.ground, state.spots, state.mowers.map((m) => (m.id === me && shown ? { ...m, x: shown.x, z: shown.z } : m)), world.ground.age === state.age ? crates.places(state).filter((_, i) => i % 3 === 1 && state.boxes.slice(i - 1, i + 2) !== '000') : []);
      showWords(state, mine);
    });

    const tmp = new THREE.Vector3();
    const SUN_OFFSET = new THREE.Vector3(60, 120, 40);
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);

    // --- Clippings on the screen ---

    let coverUntil = 0;
    /** A few big splats of grass, somewhere different every time, with gaps to see through. */
    function coverScreen(now: number) {
      coverUntil = now + COVER_MS;
      const colors = LOOKS[world?.ground.age ?? 0]!.grass;
      cover.width = 480;
      cover.height = Math.round((480 * wrap.clientHeight) / Math.max(1, wrap.clientWidth));
      const g = cover.getContext('2d')!;
      const size = Math.min(cover.width, cover.height);
      for (let i = 0; i < 9; i++) {
        const x = ((i % 3) + 0.15 + Math.random() * 0.7) * (cover.width / 3);
        const y = (Math.floor(i / 3) + 0.15 + Math.random() * 0.7) * (cover.height / 3);
        for (let n = 0; n < 70; n++) {
          const a = Math.random() * Math.PI * 2;
          const away = Math.random() ** 0.7 * size * 0.15;
          g.save();
          g.translate(x + Math.cos(a) * away, y + Math.sin(a) * away);
          g.rotate(Math.random() * Math.PI);
          g.fillStyle = `#${new THREE.Color(n % 3 ? colors.tall : colors.short).getHexString()}`;
          g.beginPath();
          g.ellipse(0, 0, size * (0.03 + Math.random() * 0.03), size * 0.011, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
      cover.classList.add('is-on');
    }

    // --- Words ---

    let toastUntil = 0;
    function say(text: string) {
      toast.hidden = true;
      // Starts its little animation again.
      void toast.offsetWidth;
      toast.textContent = text;
      toast.hidden = false;
      toastUntil = performance.now() + TOAST_MS;
    }

    function showWords(state: State, mine: MowerView | undefined) {
      const pose = self?.body;
      const wrongWay = !!pose && pose.speed > 3 && Math.abs(angleTo(pose.yaw, course.track.center(self!.s).yaw)) > 2.2;
      const text = bannerText(state, mine, wrongWay);
      if (coverUntil > 0 && performance.now() > coverUntil) {
        coverUntil = 0;
        cover.classList.remove('is-on');
      }
      const { using } = controls;
      setText(sprayKey, using === 'pad' ? '□' : using === 'touch' ? '' : 'F');
      setText(itemKey, using === 'pad' ? '○' : using === 'touch' ? '' : 'E');
      setText(banner, text);
      banner.hidden = text === '';
      banner.classList.toggle('is-wrong', text === 'Wrong way!');
      if (!toast.hidden && performance.now() > toastUntil) toast.hidden = true;
      showPicker(state);
      const early = state.race === 0 && (state.phase === 'ready' || (state.phase === 'play' && state.age === 0 && state.clock < 3));
      help.hidden = !early || (controls.using === 'touch' && state.phase === 'play');
      if (early) {
        setText(helpTitle, 'What you mow changes the next age. Look for the signs!');
        setText(helpLine, helpText(controls.using));
      }
    }

    const youOr = (id: string) => (id === me ? 'You' : nameOf(id));

    function showPicker(state: State) {
      picker.hidden = state.phase !== 'pick';
      if (picker.hidden) return;
      const { using } = controls;
      setText(pickTitle, `Pick your mower and your dad! Starting in ${Math.max(1, Math.ceil(state.clock))}`);
      const now = outfitNow();
      pickRows.forEach(({ key, choices }, row) => {
        setText(key, using === 'pad' ? ['□', '○'][row]! : using === 'touch' ? '' : ['F', 'E'][row]!);
        choices.forEach((button, i) => {
          const on = now?.[row] === i;
          button.classList.toggle('is-on', on);
          button.setAttribute('aria-pressed', String(on));
        });
      });
    }

    function showNews(state: State) {
      const next = AGES[Math.min(LAST_AGE, state.age + 1)]!;
      newsTitle.textContent = `${next.icon} ${next.name}!`;
      newsList.replaceChildren(...changeLines(course, state.age, state.spots, youOr).map(({ icon, who, text, trouble }) => {
        const line = document.createElement('li');
        line.classList.toggle('is-trouble', trouble);
        const words = document.createElement('span');
        const lead = document.createElement('b');
        lead.textContent = who;
        words.append(lead, text);
        line.append(Object.assign(document.createElement('span'), { textContent: icon }), words);
        return line;
      }));
    }

    function showBoard(state: State) {
      const title = document.createElement('h2');
      title.textContent = winnerText(state, me, nameOf);
      const table = document.createElement('table');
      const head = table.createTHead().insertRow();
      const several = state.races > 1;
      for (const word of ['', 'Place', 'Grass', several ? 'Race' : 'Points', ...(several ? ['Total'] : [])]) head.append(Object.assign(document.createElement('th'), { textContent: word }));
      const body = table.createTBody();
      for (const r of state.results ?? []) {
        const row = body.insertRow();
        row.style.setProperty('--player', colorOf(r.id));
        row.classList.toggle('is-me', r.id === me);
        for (const word of [
          r.id === me ? 'You' : nameOf(r.id), `${ordinal(r.place)} +${r.forPlace}`, `${r.cut.toLocaleString('en-US')}${r.forGrass ? ` +${r.forGrass}` : ''}`, String(r.total), ...(several ? [String(r.sum)] : []),
        ]) row.insertCell().textContent = word;
      }
      const next = document.createElement('p');
      next.textContent = `Race ${state.race + 2} of ${state.races} is next, with a brand new history. Whoever came last starts at the front.`;
      const prizes = document.createElement('ul');
      prizes.append(...awardLines(state.awards ?? [], youOr).map(({ icon, name, who, why }) => {
        const line = document.createElement('li');
        const words = document.createElement('span');
        words.append(Object.assign(document.createElement('b'), { textContent: name }), ` ${who} `, Object.assign(document.createElement('small'), { textContent: why }));
        line.append(Object.assign(document.createElement('span'), { textContent: icon }), words);
        return line;
      }));
      board.replaceChildren(title, table, prizes, ...(state.race + 1 < state.races ? [next] : []));
    }

    /** The history book: a page for the first age, which has the most spots, and one for the rest. */
    function showBook(state: State) {
      const title = document.createElement('h2');
      title.textContent = '📖 What you did to history';
      const pages = document.createElement('div');
      for (const { icon, title: age, lines } of historyBook(course, state.spots, youOr, state.age)) {
        const chapter = document.createElement('section');
        const list = document.createElement('ul');
        list.append(...lines.map((l) => {
          const line = document.createElement('li');
          const words = document.createElement('span');
          words.append(Object.assign(document.createElement('i'), { textContent: l.who }), ' mowed ', Object.assign(document.createElement('b'), { textContent: l.spot }), l.tale);
          line.append(Object.assign(document.createElement('span'), { textContent: l.icon }), words);
          return line;
        }));
        chapter.append(Object.assign(document.createElement('h3'), { textContent: `${icon} ${age}` }), list);
        pages.append(chapter);
      }
      book.replaceChildren(title, pages);
    }

    /** Where there isn't room for both, the page turns from the points to the book by itself, or when someone taps the button. */
    let onBook = false;
    let turned = false;
    function turnTo(it: boolean) {
      if (it !== onBook && !end.classList.contains('is-roomy')) sounds.play('page');
      onBook = it;
      end.classList.toggle('is-book', it);
      flip.textContent = it ? '🏁 Points and awards' : '📖 History book';
    }
    flip.addEventListener('click', () => {
      turned = true;
      turnTo(!onBook);
    });

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        if (before) {
          for (const cue of cuesFor(before, state, me)) {
            // We already made the noise when our own mower bumped, or took a box, in the browser.
            if (cue === 'bump' ? now - ownBumpAt > OWN_BUMP_MS : cue === 'pop' ? now - ownPopAt > OWN_POP_MS : true) sounds.play(cue);
          }
          if (state.age === before.age && state.race === before.race) {
            const i = state.spots.findIndex((by, k) => by && !before.spots[k]);
            const mine = state.mowers.find((m) => m.id === me);
            const hit = (m: MowerView) => m.hits > (before.mowers.find((o) => o.id === m.id)?.hits ?? m.hits);
            const got = state.mowers.find((m) => m.by === me && hit(m));
            if (mine && mine.what && hit(mine)) {
              say(ouchText(mine.what, nameOf(mine.by)));
              shake = Math.max(shake, 0.8);
              if (mine.what === 'clippings') coverScreen(now);
            } else if (mine && mine.prize && mine.boxes > (before.mowers.find((m) => m.id === me)?.boxes ?? mine.boxes)) say(PRIZES[mine.prize]);
            else if (got?.what) say(gotchaText(got.what, nameOf(got.id)));
            else if (i >= 0) say(`✂️ ${state.spots[i] === me ? 'You' : nameOf(state.spots[i]!)} mowed ${course.spots[i]!.name}!`);
          }
        }
        latest = state;
        course = COURSES[state.track]!;
        if (!before) wearLastTime(state);
        if (state.phase === 'play') picked = null;
        if (state.phase === 'storm' && stormAge !== state.age) {
          stormAge = state.age;
          stormAt = now - (STORM_SECONDS - state.clock) * 1000;
          showNews(state);
        }
        if (state.phase === 'done') {
          if (end.hidden) {
            showBoard(state);
            showBook(state);
            turned = onBook = false;
            turnTo(false);
          }
          const all = lastRace(state) ? DONE_SECONDS : BREAK_SECONDS;
          if (!turned && !onBook && state.clock < all * (1 - BOARD_SHARE)) turnTo(true);
        }
        end.hidden = state.phase !== 'done';

        // A state can only arrive late, never early, so trust the earliest ones and
        // drift slowly toward later ones in case the two clocks run at different speeds.
        const seen = now - state.at;
        const newest = history.at(-1);
        // How much later than usual this one is. A bumpy connection pushes this up, then it fades.
        jitter = Math.max(Math.max(0, seen - offset) * 1.5, jitter * 0.97);
        if (newest?.at === state.at) {
          newest.state = state;
        } else {
          if (!newest || state.at < newest.at || Math.abs(seen - offset) > 1000) {
            history = [];
            offset = seen;
            jitter = 0;
          } else {
            offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          }
          // Nobody glides from one age to the next.
          if (newest && (newest.state.age !== state.age || newest.state.race !== state.race)) history = [];
          history.push({ at: state.at, state });
          if (history.length > 60) history.splice(0, history.length - 60);
        }
        hearLawn(state, now);
        world?.mowed(state.spots);

        const mine = state.mowers.find((m) => m.id === me);
        if (mine) {
          timeAnswer(mine.seen, now);
          if (self && driving(state, mine)) {
            const { x, z, yaw } = self.body;
            self.correct(mine, now - lag);
            slack.x += x - self.body.x;
            slack.z += z - self.body.z;
            slack.yaw += yaw - self.body.yaw;
            // Bumps we didn't see coming are blended in; only a jump across the track is shown as it is.
            if (Math.hypot(slack.x, slack.z) > 16) slack = { x: 0, z: 0, yaw: 0 };
          } else if (self) {
            // Into the pond, over the line or caught by the storm: glide to where the server has us.
            const to = mine.finished >= 0 ? poseAt(me, now - offset - delay) ?? mine : mine;
            const off = { x: self.body.x - to.x, z: self.body.z - to.z };
            if (Math.hypot(off.x, off.z) < 12) slack = { x: slack.x + off.x, z: slack.z + off.z, yaw: slack.yaw + angleTo(to.yaw, self.body.yaw) };
            self = null;
          }
          setText(placeText, ordinal(mine.place));
          setText(placeOf, ` / ${state.mowers.length}`);
          setText(grassLabel, `🌿 ${mine.cut.toLocaleString('en-US')}`);
          sprayButton.style.setProperty('--full', String(mine.bag));
          sprayButton.classList.toggle('is-ready', mine.bag >= BAG_LEAST);
          const item = mine.held ? ITEM_INFO[mine.held] : null;
          setText(itemIcon, item?.icon ?? '');
          itemButton.classList.toggle('is-ready', !!item);
          itemButton.classList.toggle('is-gold', mine.gold === 1);
          itemButton.setAttribute('aria-label', item ? `Use your ${item.name.toLowerCase()}: ${item.does}` : 'No item');
          if (item && !before?.mowers.find((m) => m.id === me)?.held) say(`${item.icon} ${mine.gold ? 'Golden ' : ''}${mine.gold ? item.name.toLowerCase() : item.name}: ${item.does}`);
        }
        const away = state.phase === 'storm' || state.phase === 'done';
        mapBox.hidden = away;
        corner.hidden = buttons.hidden = away || state.phase === 'pick';
        setText(trackName, course.name);
        const age = AGES[state.age]!;
        setText(ageLabel, `${age.icon} ${age.name} · Lap ${state.age + 1} of ${AGES.length}${state.races > 1 ? ` · Race ${state.race + 1} of ${state.races}` : ''}`);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        sounds.destroy();
        music.stop();
        stats('');
        if (world) {
          scene.remove(world.root, world.sky);
          world.dispose();
        }
        grass.dispose();
        for (const d of drawn.values()) {
          d.model.release();
          d.rope?.loop.removeFromParent();
        }
        disposeAll(scene);
        kit.dispose();
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
