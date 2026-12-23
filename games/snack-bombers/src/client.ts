import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { CANOPY, GRANNY, isHere, KID, nestAt, PEOPLE, perchAt, SHORE_Z, spotAt, SPOTS } from './beach.ts';
import { createBits } from './bits.ts';
import { createControls } from './controls.ts';
import { clockCues, newsCues } from './cues.ts';
import { createFighters } from './fighters.ts';
import { FLOCKS, GUEST } from './flocks.ts';
import { createFolk } from './folk.ts';
import { createGull, shadowShape } from './gull.ts';
import type { GullModel } from './gull.ts';
import { HATS, isHat } from './hats.ts';
import { createKites } from './kites.ts';
import { createMusic } from './music.ts';
import { angleTo, clamp, newBody, STILL, topAt } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import { createMesses, SPLAT_COLORS } from './messes.ts';
import { createNest, createScenery, createShadows, pileSpot, seaNear } from './scenery.ts';
import { loadOf, Self } from './self.ts';
import { createLabel, disposeAll } from './shapes.ts';
import type { Action, GullView, Happening, Result, State } from './shared.ts';
import { createSnacks } from './snackModels.ts';
import { SNACKS } from './snacks.ts';
import { createSounds } from './sounds.ts';
import { CRUISE, DIVE_BOOST, ROB_SECONDS, SKIM, SOAK_SECONDS, STICKY_SECONDS, TANGLE_SECONDS, TICK_MS } from './tuning.ts';
import { surfaceAt, WAVE_SECONDS } from './wave.ts';
import { awardText, bannerText, boardTitle, clockText, dayName, flockTotals, helpText, isRush, noteFor, pricesText, shoutFor, splatShout, winners } from './words.ts';
import './style.css';

/** Other gulls are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
const MAX_DELAY_MS = 350;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** Your own gull is flown in steps no longer than this, however slow the frames. */
const STEP_S = 1 / 45;
/** Further than this between two states means they were put somewhere else, such as back on their nest. */
const JUMP = 12;
/** Name tags: their height is the distance times this, kept between the smallest and biggest; hidden up close. */
const TAG = { perUnit: 0.045, least: 0.7, most: 2.4, hide: 5, fade: 9 };
const SHAKE_FADE = 7;
const NOTE_MS = 2600;
/** You can hear the dog, the water and granny's umbrella from this near. */
const EARSHOT = 28;
/** Snacks far away are drawn bigger, so you can see what they are: from this far off, growing this slowly, up to this much. */
const GROW = { from: 16, per: 42, most: 2.3 };
/** While you're picking a hat, the camera's this far round toward your front, in radians, and this far away. */
const PICK_VIEW = { round: 2.5, back: 6.2, high: 1.7 };
/** The hat you picked is kept, for next time. */
const HAT_KEY = 'snack-bombers.hat';

interface Pose { x: number; y: number; z: number; yaw: number; speed: number; vy: number }

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}
function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;
const around = (n: number) => (Math.random() - 0.5) * n;

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const small = window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest || small ? 1.25 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sounds = createSounds(audio());
    const music = createMusic(audio());

    // The game's own bot is only there to even up two flocks.
    const everyone = [...players, GUEST];
    const byId = new Map(everyone.map((p) => [p.id, p]));
    const nameOf = (id: string) => byId.get(id)?.name ?? 'Someone';
    const colorOf = (id: string) => byId.get(id)?.color ?? '#cccccc';

    // --- The page ---

    const wrap = el('sb', root);
    renderer.domElement.className = 'sb-canvas';
    wrap.append(renderer.domElement);
    const hud = el('sb-hud', wrap);
    const corner = el('sb-corner', hud);
    const clock = el('sb-clock', corner);
    const roundLabel = el('sb-round', corner);
    const list = el('sb-list', hud);
    /** Each flock's score, above everyone in it. */
    const flockRows = FLOCKS.map(({ icon, name, color }) => {
      const row = el('sb-flock', list);
      row.hidden = true;
      row.style.setProperty('--player', color);
      el('sb-name', row, 'span').textContent = `${icon} ${name}`;
      return { row, points: el('sb-points', row, 'b') };
    });
    const rows = new Map(everyone.map((p) => {
      const row = el(`sb-row${p.id === me ? ' is-me' : ''}`, list);
      row.style.setProperty('--player', p.color);
      const talk = el('sb-talk', row, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      el('sb-name', row, 'span').textContent = p.id === me ? 'You' : p.name;
      const has = el('sb-has', row, 'span');
      const points = el('sb-points', row, 'b');
      return [p.id, { row, talk, has, points }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => { for (const [id, { talk }] of rows) talk.hidden = !speaking.has(id); });
    const banner = el('sb-banner', hud);
    banner.setAttribute('role', 'status');
    const note = el('sb-note', hud);
    note.setAttribute('role', 'status');
    note.hidden = true;
    const homeward = el('sb-home', hud);
    homeward.hidden = true;
    const homeArrow = el('sb-arrow', homeward, 'span');
    homeArrow.textContent = '➤';
    const homeWord = el('sb-home-word', homeward, 'span');
    /** Which way the kid with the water gun is, while aiming at you. */
    const kidward = el('sb-home is-kid', hud);
    kidward.hidden = true;
    const kidArrow = el('sb-arrow', kidward, 'span');
    kidArrow.textContent = '➤';
    el('sb-home-word', kidward, 'span').textContent = '💦';
    /** A bar for robbing a nest, or for how long you're soaked or sticky. */
    const bar = el('sb-bar', hud);
    bar.hidden = true;
    const barWord = el('', bar, 'span');
    const help = el('sb-help', hud);
    const helpTitle = el('', help, 'b');
    const helpLine = el('', help, 'span');
    const helpPrices = el('sb-prices', help, 'span');
    helpPrices.textContent = pricesText();
    const buttons = el('sb-buttons', hud);
    const makeButton = (kind: string, label: string) => {
      const button = el(`sb-button is-${kind}`, buttons, 'button');
      button.tabIndex = -1;
      button.setAttribute('aria-label', label);
      button.addEventListener('pointerdown', () => button.classList.add('is-down'));
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) button.addEventListener(end, () => button.classList.remove('is-down'));
      return button;
    };
    const dropButton = makeButton('drop', 'Drop your snack');
    const diveButton = makeButton('dive', 'Dive');
    const flapButton = makeButton('flap', 'Flap');
    diveButton.textContent = 'Dive';
    flapButton.textContent = 'Flap';
    const dropIcon = el('sb-icon', dropButton, 'span');
    const dropWord = el('sb-word', dropButton, 'span');
    const dropKey = el('sb-key', dropButton, 'span');
    const knob = el('sb-knob', wrap);

    const picker = el('sb-pick', wrap);
    picker.hidden = true;
    const pickTitle = el('sb-pick-title', picker);
    const pickWords = document.createTextNode('');
    pickTitle.append(pickWords);
    const pickKey = el('sb-key', pickTitle, 'span');
    const pickRow = el('sb-pick-row', picker);
    pickRow.setAttribute('role', 'group');
    pickRow.setAttribute('aria-label', 'Your hat');
    const hatButtons = HATS.map(({ icon, name }, i) => {
      const button = el('sb-choice', pickRow, 'button');
      button.tabIndex = -1;
      el('', button, 'span').textContent = icon;
      button.append(name);
      button.addEventListener('click', () => chooseHat(i));
      return button;
    });

    const board = el('sb-board', wrap);
    board.hidden = true;

    // --- The scene ---

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 900);
    const scenery = createScenery();
    scene.background = scenery.haze;
    const fog = scene.fog = new THREE.Fog(0xffffff, 130, 430);
    let day = -1;
    /** The sky and the light only change between rounds. */
    function setDay(now: number) {
      if (day === now) return;
      scenery.setDay(day = now);
      fog.color.copy(scenery.haze);
    }
    const kites = createKites();
    const folk = createFolk(scene);
    const fighters = createFighters(scene, folk.matrixOf);
    const messes = createMesses();
    const snacks = createSnacks(220);
    const bits = createBits(modest ? 70 : small ? 130 : 260);
    const shadows = createShadows(PEOPLE.length + 40);
    // Gulls' own shadows show which way they're facing, and which one's yours.
    const gullShadows = new THREE.InstancedMesh(shadowShape(), new THREE.MeshBasicMaterial({ color: 0x2a1d08, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }), players.length + 1);
    gullShadows.frustumCulled = false;
    gullShadows.renderOrder = 2;
    /** A ring round your own shadow, which is right underneath you. */
    const target = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.7, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
    target.renderOrder = 2;
    /** Light standing over your own nest, so you can always find it. */
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 34, 16, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.renderOrder = 4;
    scene.add(scenery.group, scenery.sky, snacks.group, messes.group, kites.group, bits.mesh, shadows.mesh, gullShadows, target, beam);

    interface Drawn {
      model: GullModel;
      nest: ReturnType<typeof createNest>;
      label?: THREE.Sprite;
      at: Pose;
      turn: number;
      /** How many snacks were in the nest last we looked, and when the newest got there. */
      haul: number;
      popped: number;
      owed: number;
      drips: number;
    }
    const drawn = new Map<string, Drawn>();
    /** Flockmates share one. */
    const nests = new Map<string, ReturnType<typeof createNest>>();
    /** A gull's own color, or its flock's. */
    const sideColor = (g: GullView) => (g.flock < 0 ? colorOf(g.id) : FLOCKS[g.flock]!.color);
    function nestFor(g: GullView) {
      const key = g.flock < 0 ? g.id : `flock ${g.flock}`;
      let nest = nests.get(key);
      if (nest) return nest;
      const ours = g.id === me || (g.flock >= 0 && g.flock === mineIn(latest)?.flock);
      nest = createNest(sideColor(g), g.flock < 0 ? (ours ? 'Your nest' : nameOf(g.id)) : ours ? 'Your flock’s nest' : FLOCKS[g.flock]!.name, g.flock < 0 ? 1 : 1.6);
      nests.set(key, nest);
      scene.add(nest.root);
      return nest;
    }
    /** Where someone sits before and after a round: on their own nest, or round the edge of their flock's. */
    function perchOf(state: State, g: GullView): { x: number; y: number; z: number } {
      const flock = g.flock < 0 ? [g] : state.gulls.filter((o) => o.flock === g.flock);
      const spot = perchAt(g.nest, flock.indexOf(g), flock.length);
      // On top of the pile, if there's only one.
      return { x: spot.x, y: spot.y + (flock.length > 1 ? 0.62 : 0.45 + Math.min(1.4, g.haul.length * 0.07)), z: spot.z };
    }
    function drawnFor(g: GullView): Drawn {
      let d = drawn.get(g.id);
      if (d) return d;
      const mine = g.id === me;
      const model = createGull(sideColor(g), everyone.findIndex((p) => p.id === g.id), colorOf(g.id));
      const nest = nestFor(g);
      scene.add(model.root);
      let label: THREE.Sprite | undefined;
      if (!mine) scene.add(label = createLabel(nameOf(g.id), sideColor(g)));
      d = { model, nest, label, at: { ...g }, turn: 0, haul: g.haul.length, popped: -Infinity, owed: 0, drips: 0 };
      drawn.set(g.id, d);
      return d;
    }

    // --- State ---

    let latest: State | null = null;
    let pickedHat: number | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    let delay = DELAY_MS;
    /** How late states have lately been, beyond the usual, in milliseconds. */
    let jitter = 0;
    let self: Self | null = null;
    /** How far our drawn gull is from where it really is, shrinking as it catches up. */
    let slack = { x: 0, y: 0, z: 0, yaw: 0 };
    /** The newest thing we've heard about, and other people's that are waiting until they're drawn doing it. */
    let heard = -1;
    let waiting: Happening[] = [];
    /** Where each dropped snack is drawn, gliding between states, and when each snack was first seen. */
    const loose = new Map<number, THREE.Vector3>();
    const born = new Map<number, number>();

    const mineIn = (s: State | null) => s?.gulls.find((g) => g.id === me);

    // --- Telling the server, and timing its answers ---

    let sent: Fly = STILL;
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;
    let shake = 0;

    const controls = createControls(wrap, knob, { flap: flapButton, dive: diveButton, drop: dropButton }, () => {
      if (latest?.phase === 'pick') chooseHat((hatNow() + 1) % HATS.length);
      else if (latest?.phase === 'play' && (mineIn(latest)?.held ?? -1) >= 0) send({ press: 'drop' });
    });

    const hatNow = () => pickedHat ?? mineIn(latest)?.hat ?? 0;
    function chooseHat(hat: number) {
      if (latest?.phase !== 'pick' || hat === hatNow()) return;
      pickedHat = hat;
      sounds.play('hat');
      send({ hat });
      try { localStorage.setItem(HAT_KEY, String(hat)); } catch { /* Private browsing. */ }
    }
    /** Starts out in whatever we wore last time. */
    function wearLastTime() {
      try {
        const saved = localStorage.getItem(HAT_KEY);
        const hat = saved === null ? null : Number(saved);
        if (latest?.phase === 'pick' && isHat(hat)) send({ hat: pickedHat = hat });
      } catch { /* Private browsing. */ }
    }

    function sendFly(fly: Fly, now: number) {
      const pressed = fly.flap !== sent.flap || fly.dive !== sent.dive;
      const changed = pressed || Math.hypot(fly.steer - sent.steer, fly.push - sent.push) > 0.04;
      const busy = fly.steer !== 0 || fly.push !== 0 || fly.flap || fly.dive;
      if (now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = fly;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ fly: [Math.round(fly.steer * 100) / 100, Math.round(fly.push * 100) / 100, fly.flap ? 1 : 0, fly.dive ? 1 : 0], n });
    }
    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Where gulls are right now ---

    /** Where someone is drawn at a moment on the server's clock. */
    function poseAt(id: string, when: number): Pose | null {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.gulls.find((g) => g.id === id);
      const b = find(next);
      if (!b) return null;
      const a = next > 0 ? find(next - 1) : undefined;
      if (!a || Math.hypot(a.x - b.x, a.z - b.z) > JUMP) return b;
      const from = history[next - 1]!.at;
      const t = clamp((when - from) / Math.max(1, history[next]!.at - from), 0, 1.3);
      return { x: mix(a.x, b.x, t), y: Math.max(SKIM * 0.6, mix(a.y, b.y, t)), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t), speed: mix(a.speed, b.speed, t), vy: mix(a.vy, b.vy, t) };
    }

    // --- Keeping it smooth ---

    let slowness = 0;
    let eased = 0;
    const showStats = () => stats(`${sharpness.toFixed(2)}×${eased ? ' (eased off)' : ''}`);
    showStats();
    /** If this device can't keep up, it draws fewer flying bits, and then fewer pixels. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 40 ? dt : -dt), 0, 3);
      if (slowness < 2.5) return;
      slowness = 0;
      if (eased++ === 0) bits.fewer();
      if (sharpness > 0.6) {
        sharpness = Math.max(0.6, sharpness * 0.78);
        renderer.setPixelRatio(sharpness);
        resize();
      }
      showStats();
    }
    function resize() {
      const [w, h] = [wrap.clientWidth, wrap.clientHeight];
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);

    // --- Things that happen ---

    let noteUntil = 0;
    function say(text: string, now: number) {
      note.hidden = true;
      // Starts its little animation again.
      void note.offsetWidth;
      note.textContent = text;
      note.hidden = false;
      noteUntil = now + NOTE_MS;
    }

    function burst(count: number, colors: readonly THREE.ColorRepresentation[], at: { x: number; y: number; z: number }, wide: number, up: number, size: number, span: number, fall = 14) {
      for (let i = 0; i < count; i++) bits.throw(colors[i % colors.length]!, at.x + around(1), at.y + around(0.6), at.z + around(1), around(wide), up * (0.4 + Math.random() * 0.8), around(wide), size * (0.7 + Math.random() * 0.6), span, fall);
    }

    function happen(h: Happening, now: number, time: number) {
      // Everybody hears the wave coming.
      if (h.what === 'wave') {
        PEOPLE.map((p, i) => ({ p, i, far: shown ? Math.hypot(p.x - shown.x, p.z - shown.z) : 0 })).filter(({ p }) => p.sea && isHere(p, latest!.crowd)).sort((a, b) => a.far - b.far).slice(0, 5)
          .forEach(({ i }, n) => folk.shout(i, ['Wheee!', 'Surf’s up!', 'Again! Again!', 'My sandcastle!', 'I can’t swi… oh, a ring!'][n]!));
        shake = Math.max(shake, 0.6);
      }
      const from = h.at3 ? { x: h.at3[0], z: h.at3[2] } : h.what === 'woof' ? fighters.dog : PEOPLE[h.what === 'swing' ? GRANNY : KID]!;
      for (const cue of newsCues(h, me, !!shown && Math.hypot(from.x - shown.x, from.z - shown.z) < EARSHOT)) sounds.play(cue);
      const text = noteFor(h, me, nameOf);
      if (text) say(text, now);
      const who = drawn.get(h.who)?.at;
      if (h.what === 'steal' && who) {
        folk.robbed(h.num ?? 0, shoutFor(h), who.x, who.z, time, latest!.wave);
        burst(8, [0xffe9a8, 0xffffff], who, 7, 6, 0.13, 0.6);
      }
      if (h.what === 'home' && who) burst(h.who === me ? 26 : 12, [colorOf(h.who), 0xffe066, 0xffffff], who, 10, 9, 0.2, 1);
      const hit = h.whom ? drawn.get(h.whom)?.at : undefined;
      if (h.what === 'bump' || h.what === 'bonk' || h.what === 'swat' || h.what === 'bite') {
        // Feathers, which float down.
        if (hit) burst(20, [0xffffff, 0xf4f7fa, colorOf(h.whom!)], hit, 9, 5, 0.15, 1.5, 4);
        if (h.whom === me) shake = 1;
        else if (h.who === me) shake = Math.max(shake, 0.5);
      }
      if (h.what === 'soak' && hit) burst(26, [0x4fc3ff, 0x9fe8f5, 0xffffff], hit, 9, 7, 0.17, 0.9);
      if (h.what === 'tangle' && hit) burst(12, [0xe5484d, 0xffd23c, 0xffffff], hit, 6, 4, 0.16, 1, 5);
      if (h.what === 'swing') fighters.swing();
      if (h.what === 'robbed' && hit) burst(8, [0xc09a5c, 0x9a7040], nestAt(gullNow(h.whom!)?.nest ?? 0), 6, 7, 0.16, 0.9);
      if (h.what === 'splat' && h.at3) splat(h, h.at3, time);
    }

    const gullIn = (state: State | null, id: string) => state?.gulls.find((g) => g.id === id);
    const gullNow = (id: string) => gullIn(latest, id);

    function splat(h: Happening, [x, y, z]: [number, number, number], time: number) {
      const at = { x, y, z };
      const colors = SPLAT_COLORS[h.kind]!;
      const wet = z > SHORE_Z && topAt(x, z, y + 0.5) === 0;
      const big = SNACKS[h.kind]!.id === 'watermelon';
      burst(big ? 30 : 18, colors, at, big ? 15 : 10, big ? 10 : 7, 0.18, 0.8);
      // Soda goes everywhere.
      if (SNACKS[h.kind]!.id === 'soda') burst(26, colors, at, 17, 11, 0.13, 0.9);
      if (wet) burst(14, [0xffffff, 0x9fe8f5], at, 6, 9, 0.18, 0.7);
      else if (h.umbrella !== undefined && h.umbrella >= 0) messes.add(h.kind, x, Math.max(y - 0.2, CANOPY.low + 0.3), z, 0.6);
      else if (!h.people?.length || y < 0.6) messes.add(h.kind, x, topAt(x, z, y + 0.5) + 0.02, z);
      for (const who of h.people ?? []) folk.robbed(who, splatShout(h, who), x, z, time, latest!.wave, h.kind);
      if (h.who === me && h.num) shake = Math.max(shake, 0.25);
    }

    // --- Every frame ---

    const tmp = new THREE.Vector3();
    const flat = new THREE.Object3D();
    let lastFrame = performance.now();
    let camPos: THREE.Vector3 | null = null;
    const camLook = new THREE.Vector3();
    let camYaw = Math.PI;
    let camBack = 9;
    let shown: Pose | null = null;

    function drawGull(state: State, g: GullView, at: Pose, now: number, dt: number, index: number, sea: number) {
      const d = drawnFor(g);
      const isMe = g.id === me;
      const { model } = d;
      const time = now / 1000;
      const moved = Math.hypot(at.x - d.at.x, at.z - d.at.z) < JUMP;
      const yawRate = moved && dt > 0 ? angleTo(d.at.yaw, at.yaw) / dt : 0;
      d.turn += (clamp(-yawRate / 2, -1, 1) - d.turn) * (1 - Math.exp(-dt * 10));
      d.at = { x: at.x, y: at.y, z: at.z, yaw: at.yaw, speed: at.speed, vy: at.vy };
      model.wear(isMe && pickedHat !== null ? pickedHat : g.hat);
      model.root.position.set(at.x, at.y, at.z);
      model.root.rotation.y = at.yaw;
      const playing = state.phase === 'play';
      const sitting = (isMe && self ? self.body.sit : g.sit) >= 0;
      const wings = !playing || sitting ? 0 : isMe ? (controls.fly.flap ? 1 : controls.fly.dive ? -1 : 0) : g.wings;
      const tumble = isMe && self ? self.body.tumble : g.tumble;
      const tangled = playing && (isMe && self ? self.body.tangle : g.tangle) > 0;
      const load = loadOf(g);
      const sway = isMe && self ? self.body.sway : g.sway + (now - offset - state.at) / 1000 * 5;
      const beat = model.pose({ time, dt, wings: tumble > 0 || tangled ? 0 : wings, vy: playing ? at.vy : 0, turn: playing ? d.turn : 0, tumble, load, sway, tangled, perched: !playing || sitting, still });
      if (beat && isMe) sounds.flap();
      // Nobody can bump them while they flicker.
      model.root.visible = !(playing && g.safe > 0 && tumble <= 0 && !tangled && !still && Math.floor(now / 80) % 4 === 3);
      if (g.held >= 0) {
        const lean = Math.sin(sway) * load * load * (still ? 0 : 0.3);
        snacks.add(g.held, at.x - Math.sin(at.yaw) * 0.1, at.y - 0.72, at.z - Math.cos(at.yaw) * 0.1, g.held >= 4 ? 0.95 : 0.85, at.yaw, 0.1, lean);
      }

      // Water dripping off, or ice cream.
      const [soak, sticky] = isMe && self ? [self.body.soak, self.body.sticky] : [g.soak, g.sticky];
      if (playing && (soak > 0 || sticky > 0)) {
        d.drips += dt * 22;
        for (; d.drips >= 1; d.drips--) bits.throw(soak > 0 ? 0x4fc3ff : 0xffb3cf, at.x + around(1.6), at.y - 0.2, at.z + around(1.6), 0, 0, 0, soak > 0 ? 0.13 : 0.17, 0.6);
      }

      // Its shadow, straight down on whatever's below.
      const water = surfaceAt(at.z, sea);
      const ground = Math.max(water, topAt(at.x, at.z, at.y)) + (at.z > SHORE_Z && topAt(at.x, at.z, at.y) === 0 ? 0.13 : 0.12);
      flat.position.set(at.x, ground + 0.02, at.z);
      flat.rotation.set(0, at.yaw, 0);
      const spread = 1.95 * (wings < 0 ? 0.72 : 1);
      flat.scale.set(spread, 1, 1.75);
      flat.updateMatrix();
      gullShadows.setMatrixAt(index, flat.matrix);
      if (isMe) target.position.set(at.x, ground + 0.04, at.z);

      // Skimming throws up sand or spray.
      if (playing && !sitting && at.y - (ground - 0.12) < SKIM + 0.45 && at.speed > 8) {
        d.owed = Math.min(3, d.owed + dt * 26);
        const wet = water > 0 || (at.z > SHORE_Z && ground < 1);
        for (; d.owed >= 1; d.owed--) bits.throw(wet ? (Math.random() < 0.5 ? 0xffffff : 0x9fe8f5) : 0xf3dca0, at.x + around(1.2), ground, at.z + around(1.2), around(3) - Math.sin(at.yaw) * 2, 1.5 + Math.random() * 2.5, around(3) - Math.cos(at.yaw) * 2, 0.13, 0.5, 9);
      }

      // One of a flock draws the pile for all of them.
      if (state.gulls.find((o) => o.nest === g.nest) !== g) return;
      if (g.haul.length > d.haul) d.popped = now;
      d.haul = g.haul.length;
      d.nest.move(g.nest);
      const nest = nestAt(g.nest);
      [...g.haul].forEach((kind, i) => {
        const p = pileSpot(i, g.flock >= 0);
        const newest = i === g.haul.length - 1 ? clamp((now - d.popped) / 260, 0, 1) : 1;
        snacks.add(Number(kind), nest.x + p.x, nest.y - 0.35 + p.y + (1 - newest) * 1.5, nest.z + p.z, 0.72 * (0.4 + newest * 0.6), p.yaw);
      });
    }

    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      if (!latest || history.length === 0 || wrap.clientWidth === 0) return;
      const state = latest;
      const playing = state.phase === 'play';
      if (elapsed < 0.5 && playing) easeOff(elapsed);
      const mine = mineIn(state);

      controls.update(dt);
      if (wrap.dataset.using !== controls.using) wrap.dataset.using = controls.using;
      // Holding something through the countdown counts from the first moment.
      const fly = state.phase === 'break' || state.phase === 'over' ? STILL : controls.fly;
      if (mine) sendFly(fly, now);

      // Slow connections get a longer delay, so there's still a next state to glide to. It
      // grows quickly and shrinks slowly, so the glide itself never speeds up or slows down much.
      delay += clamp(Math.min(MAX_DELAY_MS, DELAY_MS + jitter) - delay, -30 * dt, 150 * dt);
      const when = now - offset - delay;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      /** Seconds the beach has been going, right now. */
      const time = Math.max(0, state.time + clamp((now - offset - state.at) / 1000, -0.2, 0.5));
      /** Seconds since the big wave's horn, or -1. */
      const sea = state.wave < 0 || !(playing || state.phase === 'break' || state.phase === 'over') ? -1 : time - state.wave;
      setDay(state.day);
      while (waiting[0] && waiting[0].at <= when) happen(waiting.shift()!, now, time);

      const poses = new Map<string, Pose>();
      const others: Body[] = [];
      for (const g of state.gulls) {
        if (!playing) {
          // On their nests, before a round and after it.
          poses.set(g.id, { ...perchOf(state, g), yaw: Math.PI, speed: 0, vy: 0 });
          continue;
        }
        if (g.id === me) continue;
        const pose = poseAt(g.id, when);
        if (!pose) continue;
        poses.set(g.id, pose);
        others.push(Object.assign(newBody(pose, pose.speed), { vy: pose.vy, sit: g.sit }));
      }
      if (mine && playing) {
        if (!self) self = new Self(mine);
        // Small steps, however slow the frames are, so we fly like the server does.
        for (let left = dt; left > 1e-6; left -= STEP_S) self.step(fly, Math.min(left, STEP_S), now, others, sea);
        // Carry on from where we were drawn, closing the gap over a moment.
        const pull = Math.exp(-dt * 8);
        slack = { x: slack.x * pull, y: slack.y * pull, z: slack.z * pull, yaw: slack.yaw * pull };
        const b = self.body;
        poses.set(me, { x: b.x + slack.x, y: Math.max(SKIM * 0.6, b.y + slack.y), z: b.z + slack.z, yaw: b.yaw + slack.yaw, speed: b.speed, vy: b.vy });
      } else {
        self = null;
        slack = { x: 0, y: 0, z: 0, yaw: 0 };
      }
      shown = poses.get(me) ?? poses.values().next().value ?? shown;

      snacks.begin(camera);
      shadows.begin();
      let index = 0;
      for (const g of state.gulls) {
        const pose = poses.get(g.id);
        if (pose) drawGull(state, g, pose, now, dt, index++, sea);
      }
      gullShadows.count = index;
      gullShadows.instanceMatrix.needsUpdate = true;
      for (const [id, d] of drawn) {
        const here = poses.has(id);
        if (!here) d.model.root.visible = false;
        if (d.label) d.label.visible = here;
      }
      for (const [key, nest] of nests) nest.root.visible = state.gulls.some((g) => g.id === key || `flock ${g.flock}` === key);

      // Snacks: bobbing where they're offered, and falling where they're dropped.
      const holding = new Set<number>();
      const there = new Set<number>();
      for (const s of state.snacks) {
        const [id, kind, spot] = s;
        there.add(id);
        if (!born.has(id)) born.set(id, now);
        const pop = clamp((now - born.get(id)!) / 300, 0.05, 1);
        const far = (x: number, z: number) => clamp(1 + (Math.hypot(camera.position.x - x, camera.position.z - z) - GROW.from) / GROW.per, 1, GROW.most) * pop;
        if (spot >= 0) {
          const place = SPOTS[spot]!;
          const at = spotAt(place, time, state.wave);
          if (place.held) holding.add(place.owner);
          const size = far(at.x, at.z);
          const bob = still ? 0 : (Math.sin(now / 320 + id) + 1) * 0.06;
          snacks.add(kind, at.x, at.y + (size - 1) * 0.35 + bob, at.z, size, place.held ? 0 : now / 1900 + id);
          snacks.ring(kind, at.x, place.held ? at.y - 0.3 : at.y - 0.27, at.z, size * (1 + (still ? 0 : Math.sin(now / 200 + id) * 0.07)));
        } else {
          const [, , , x, y, z, left] = s as [number, number, -1, number, number, number, number];
          let p = loose.get(id);
          if (!p) loose.set(id, p = new THREE.Vector3(x, y, z));
          p.lerp(tmp.set(x, y, z), 1 - Math.exp(-dt * 20));
          // It blinks when it's nearly gone.
          if (left < 3 && !still && Math.floor(now / 140) % 2) continue;
          const size = far(p.x, p.z);
          snacks.add(kind, p.x, p.y + (size - 1) * 0.35, p.z, size, id, y > 0.6 ? now / 160 : 0);
          snacks.ring(kind, p.x, topAt(p.x, p.z, p.y + 0.5) + 0.14, p.z, size * 1.1);
          shadows.add(p.x, topAt(p.x, p.z, p.y + 0.5) + 0.12, p.z, 0.9);
        }
      }
      // Bombs, tumbling down. A pizza stays flat, and spins.
      for (const [id, kind, x, y, z] of state.bombs) {
        there.add(id);
        let p = loose.get(id);
        if (!p) {
          loose.set(id, p = new THREE.Vector3(x, y, z));
          born.set(id, now);
        }
        p.lerp(tmp.set(x, y, z), 1 - Math.exp(-dt * 26));
        const isPizza = SNACKS[kind]!.id === 'pizza';
        snacks.add(kind, p.x, p.y, p.z, 1.15, still ? id : now / (isPizza ? 45 : 200), still || isPizza ? 0 : now / 110);
        shadows.add(p.x, topAt(p.x, p.z, p.y + 0.5) + 0.13, p.z, 1.1);
      }
      for (const id of born.keys()) if (!there.has(id)) {
        born.delete(id);
        loose.delete(id);
      }
      folk.update(dt, time, holding, playing ? [...poses.values()] : [], state.trouble, fighters.swinging, camera, now, still, state.wave, state.crowd);
      folk.wearing((kind, at, size, yaw) => snacks.add(kind, at.x, at.y, at.z, size, yaw, 0.12, 0.1));
      snacks.end();
      fighters.update(state.trouble, poses.get(state.trouble.kid.aim) ?? null, dt, now, camera, bits, still);
      shadows.add(fighters.dog.x, 0.115, fighters.dog.z, 1.1);
      // Where your snack would land, instead of the ring that's right under you.
      const aiming = playing && self && mine && mine.held >= 0 && self.body.tumble <= 0;
      messes.update(dt, state.patches, aiming ? { body: { ...self!.body, ...poses.get(me)! }, kind: mine!.held, time, wave: state.wave, crowd: state.crowd, crossed: folk.crossed } : null, now, still, sea);
      kites.update(time, state.wave, state.crowd, camera.position, playing ? shown : null, still);
      for (const { x, z, size } of folk.spots) if (size > 0) shadows.add(x, 0.11, z, size);
      shadows.end();
      bits.update(dt);

      const nest = mine ? nestAt(mine.nest) : null;
      const laden = playing && !!mine && mine.held >= 0;
      target.visible = playing && !!mine && !laden;
      beam.visible = !!nest && playing;
      if (nest) beam.position.set(nest.x, nest.y + 17.5, nest.z);
      (beam.material as THREE.MeshBasicMaterial).opacity = laden ? 0.2 + (still ? 0 : Math.sin(now / 220) * 0.06) : 0.07;

      if (shown) moveCamera(state, shown, now, dt);
      scenery.update(now / 1000, camera.position, sea, still);

      // Name tags keep a modest size on screen and fade out when someone's close.
      const ours = drawn.get(me)?.nest;
      for (const { root, label } of nests.values()) {
        const away = camera.position.distanceTo(tmp.set(root.position.x, 9, root.position.z));
        const high = clamp(away * 0.03, 0.6, 1.5);
        label.scale.set(high * (label.userData.wide as number), high, 1);
        // Yours has the arrow over it while you're on your way.
        label.visible = playing ? away < 60 && !(laden && root === ours?.root) : root !== ours?.root || state.phase === 'break' || state.phase === 'over';
      }
      for (const d of drawn.values()) {
        if (!d.label?.visible) continue;
        const from = camera.position.distanceTo(d.model.root.position);
        const size = clamp(from * TAG.perUnit, TAG.least, TAG.most);
        d.label.position.set(d.at.x, d.at.y + 1.8 + size * 0.5, d.at.z);
        d.label.scale.set(size * (d.label.userData.wide as number), size, 1);
        const fade = clamp((from - TAG.hide) / (TAG.fade - TAG.hide), 0, 1);
        d.label.visible = fade > 0 && playing;
        d.label.material.opacity = fade;
      }

      const rolling = sea >= 0 && sea < WAVE_SECONDS;
      // The waves go quiet while the sea's out, and then they really don't.
      sounds.air(playing && shown ? shown.speed : 0, rolling ? (sea < 4 ? 0.1 : 4) : shown ? seaNear(shown.z) : 0.5);
      music.update(true, state.day, isRush(state), rolling && sea < 9 ? 1 : 0);
      renderer.render(scene, camera);
      const thief = playing && !!mine && state.gulls.some((g) => g.sit === mine.nest);
      setText(homeWord, thief ? 'Thief!' : 'Nest');
      homeward.classList.toggle('is-thief', thief);
      point(homeward, homeArrow, (laden || thief) && nest ? { ...nest, y: nest.y + 2.6 } : null);
      point(kidward, kidArrow, playing && state.trouble.kid.aim === me ? { x: PEOPLE[KID]!.x, y: 2.6, z: PEOPLE[KID]!.z } : null);
      showBar(state, mine);
      showWords(state, now);
    });

    function moveCamera(state: State, at: Pose, now: number, dt: number) {
      const time = now / 1000;
      const tall = wrap.clientWidth < wrap.clientHeight;
      const picking = state.phase === 'pick';
      const after = state.phase === 'break' || state.phase === 'over';
      let jumped = !camPos || camPos.distanceTo(tmp.set(at.x, at.y + 3, at.z)) > 60;
      const want = new THREE.Vector3();
      const look = new THREE.Vector3();
      let pace = 9;
      if (after) {
        // Past everybody's nests, to see who got what.
        const sway = still ? 0 : Math.sin(time * 0.25);
        want.set(at.x * 0.5 + sway * 9, 10.5, at.z - (tall ? 27 : 19));
        look.set(at.x * 0.5 + sway * 3, tall ? 1 : 4, at.z);
        pace = 2.2;
      } else {
        const tumbling = (self?.body.tumble ?? 0) > 0;
        const heading = tumbling ? camYaw : at.yaw + (picking ? PICK_VIEW.round + (still ? 0 : Math.sin(time * 0.5) * 0.3) : 0);
        if (jumped) camYaw = heading;
        camYaw = mixAngle(camYaw, heading, 1 - Math.exp(-dt * 4.2));
        const fast = clamp((at.speed - CRUISE) / DIVE_BOOST, 0, 1);
        camBack += ((picking ? PICK_VIEW.back : 8.2 + fast * 1.8) - camBack) * (1 - Math.exp(-dt * 3));
        const high = picking ? PICK_VIEW.high : 3.5 + clamp(-at.vy * 0.06, -0.4, 1);
        want.set(at.x - Math.sin(camYaw) * camBack, Math.max(1.5, at.y + high), at.z - Math.cos(camYaw) * camBack);
        const ahead = picking ? 0 : 7;
        look.set(at.x + Math.sin(camYaw) * ahead, picking ? at.y - (tall ? 0.6 : 0.9) : at.y - 0.3 - Math.min(2.6, (at.y - SKIM) * 0.2) + clamp(at.vy * 0.1, -1.3, 0.8), at.z + Math.cos(camYaw) * ahead);
        if (state.phase === 'ready') pace = 4;
      }
      if (still && after && camPos && camPos.distanceTo(want) > 1) jumped = true;
      if (!camPos || jumped) {
        camPos = want.clone();
        camLook.copy(look);
      }
      camPos.lerp(want, 1 - Math.exp(-dt * pace));
      camLook.lerp(look, 1 - Math.exp(-dt * (pace + 3)));
      camera.position.copy(camPos);
      shake *= Math.exp(-dt * SHAKE_FADE);
      if (shake > 0.01 && !still) {
        camera.position.x += Math.sin(now / 23) * shake * 0.3;
        camera.position.y += Math.sin(now / 31) * shake * 0.25;
      }
      camera.lookAt(camLook);
      const fast = state.phase === 'play' && !still ? clamp((at.speed - CRUISE) / DIVE_BOOST, 0, 1) : 0;
      camera.fov += ((tall ? 78 : 62) + fast * 10 - camera.fov) * (1 - Math.exp(-dt * 5));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }

    /** An arrow over somewhere, such as your nest, if you can see it, or at the edge of the screen. */
    function point(mark: HTMLElement, arrow: HTMLElement, to: { x: number; y: number; z: number } | null) {
      mark.hidden = !to;
      if (!to) return;
      const [w, h] = [wrap.clientWidth, wrap.clientHeight];
      tmp.set(to.x, to.y, to.z).applyMatrix4(camera.matrixWorldInverse);
      const round = Math.atan2(tmp.x, -tmp.z);
      const ahead = tmp.z < -1;
      tmp.applyMatrix4(camera.projectionMatrix);
      let [x, y, turn] = [(tmp.x * 0.5 + 0.5) * w, (0.5 - tmp.y * 0.5) * h - 34, 90];
      if (!ahead || Math.abs(tmp.x) > 0.86 || Math.abs(tmp.y) > 0.8) {
        x = w / 2 + Math.sin(round) * (w / 2 - 56);
        y = h * 0.47 - Math.cos(round) * h * 0.27;
        turn = (round * 180) / Math.PI - 90;
      }
      mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      arrow.style.transform = `rotate(${turn.toFixed(0)}deg)`;
    }

    function showBar(state: State, mine: GullView | undefined) {
      const body = state.phase === 'play' ? self?.body : undefined;
      const robbing = !!body && body.sit >= 0 && !!mine;
      const soaked = !!body && body.soak > 0;
      const sticky = !!body && body.sticky > 0;
      const tangled = !!body && body.tangle > 0;
      bar.hidden = !(robbing || soaked || sticky || tangled);
      flapButton.classList.toggle('is-wet', soaked);
      if (!body || bar.hidden) return;
      setText(barWord, tangled ? '🪁 Tangled up!' : robbing ? '🪺 Robbing the nest…' : soaked ? '💦 Soaked: no flapping!' : '🍦 Sticky: slowed down!');
      const share = tangled ? body.tangle / TANGLE_SECONDS : robbing ? mine.rob / ROB_SECONDS : soaked ? body.soak / SOAK_SECONDS : body.sticky / STICKY_SECONDS;
      bar.style.setProperty('--share', clamp(share, 0, 1).toFixed(3));
    }

    // --- Words ---

    function showWords(state: State, now: number) {
      const text = bannerText(state, state.lasts - state.clock);
      setText(banner, text);
      banner.hidden = text === '';
      const rush = isRush(state);
      if (wrap.classList.contains('is-rush') !== rush) wrap.classList.toggle('is-rush', rush);
      if (!note.hidden && now > noteUntil) note.hidden = true;
      const { using } = controls;
      setText(dropKey, using === 'pad' ? '□' : using === 'touch' ? '' : 'F');
      const early = state.round === 0 && (state.phase === 'ready' || (state.phase === 'play' && state.lasts - state.clock < 7));
      help.hidden = !early || (using === 'touch' && state.phase === 'play');
      if (early) {
        setText(helpTitle, `Fly low through a snack to steal it. Take it home to your ${state.gulls.some((g) => g.flock >= 0) ? 'flock’s nest' : 'nest'}, or drop it on somebody!`);
        setText(helpLine, helpText(using));
      }
      picker.hidden = state.phase !== 'pick';
      if (!picker.hidden) {
        setText(pickWords, `Pick a silly hat! Starting in ${Math.max(1, Math.ceil(state.clock))} `);
        setText(pickKey, using === 'pad' ? '□' : using === 'touch' ? '' : 'F');
        const hat = hatNow();
        hatButtons.forEach((button, i) => {
          if (button.classList.contains('is-on') === (i === hat)) return;
          button.classList.toggle('is-on', i === hat);
          button.setAttribute('aria-pressed', String(i === hat));
        });
      }
    }

    function showScores(state: State) {
      const order = [...state.gulls].sort((a, b) => b.total - a.total);
      const flocked = state.gulls.some((g) => g.flock >= 0);
      const totals = flockTotals(state.gulls);
      const flockOrder = totals.map((n, f) => totals.filter((o, other) => o > n || (o === n && other < f)).length);
      list.classList.toggle('is-flocks', flocked);
      flockRows.forEach(({ row, points }, f) => {
        row.hidden = !flocked;
        row.style.order = String(flockOrder[f]! * 20);
        setText(points, String(totals[f]));
      });
      for (const [id, { row, has, points }] of rows) {
        const place = order.findIndex((g) => g.id === id);
        row.hidden = place < 0;
        if (place < 0) continue;
        const g = order[place]!;
        // A flock's all together, under its own score.
        row.style.order = String(g.flock < 0 ? place : flockOrder[g.flock]! * 20 + place + 1);
        setText(has, g.held >= 0 ? SNACKS[g.held]!.icon : '');
        setText(points, String(g.total));
      }
    }

    function showBoard(state: State) {
      const title = Object.assign(document.createElement('h2'), { textContent: boardTitle(state, me, nameOf) });
      const table = document.createElement('table');
      const several = state.round > 0;
      const head = table.createTHead().insertRow();
      const upTo = Array.from({ length: state.round + 1 }, (_, i) => `R${i + 1}`);
      for (const word of ['', ...(several ? upTo : []), 'Points']) head.append(Object.assign(document.createElement('th'), { textContent: word }));
      const body = table.createTBody();
      const best = winners(state.gulls);
      const over = state.phase === 'over';
      const addRow = (color: string, name: string, points: readonly number[], total: number) => {
        const row = body.insertRow();
        row.style.setProperty('--player', color);
        for (const word of [name, ...(several ? points.map(String) : []), String(total)]) row.insertCell().textContent = word;
        return row;
      };
      const addGulls = (results: readonly Result[], cups: boolean) => {
        for (const r of results) {
          const hat = HATS[state.gulls.find((g) => g.id === r.id)?.hat ?? 0]!.icon;
          addRow(colorOf(r.id), `${hat} ${r.id === me ? 'You' : nameOf(r.id)}${cups && over && best.includes(r.id) ? ' 🏆' : ''}`, r.rounds, r.total).classList.toggle('is-me', r.id === me);
        }
      };
      const results = state.results ?? [];
      const totals = flockTotals(state.gulls);
      if (state.gulls.some((g) => g.flock >= 0)) {
        for (const f of totals[0]! >= totals[1]! ? [0, 1] : [1, 0]) {
          const members = results.filter((r) => gullIn(state, r.id)?.flock === f);
          const won = over && members.some((r) => best.includes(r.id));
          addRow(FLOCKS[f]!.color, `${FLOCKS[f]!.icon} ${FLOCKS[f]!.name}${won ? ' 🏆' : ''}`, upTo.map((_, i) => members.reduce((sum, r) => sum + r.rounds[i]!, 0)), totals[f]!).classList.add('is-flock');
          addGulls(members, false);
        }
      } else addGulls(results, true);
      const next = Object.assign(document.createElement('p'), { textContent: `Round ${state.round + 2} of ${state.rounds} is next, and the beach is getting busier. ${totals.some((n) => n > 0) ? 'The flocks swap nests.' : 'Everyone moves along a nest.'}` });
      const awards = document.createElement('ul');
      awards.className = 'sb-awards';
      for (const a of state.awards ?? []) {
        if (!gullIn(state, a.who)) continue;
        const { icon, title: called, why } = awardText(a);
        const item = document.createElement('li');
        item.classList.toggle('is-me', a.who === me);
        item.style.setProperty('--player', colorOf(a.who));
        item.append(Object.assign(document.createElement('span'), { textContent: icon }), Object.assign(document.createElement('b'), { textContent: called }), Object.assign(document.createElement('i'), { textContent: a.who === me ? 'You' : nameOf(a.who) }), Object.assign(document.createElement('small'), { textContent: why }));
        awards.append(item);
      }
      board.classList.toggle('has-awards', over && awards.childElementCount > 0);
      const main = document.createElement('div');
      main.append(table, ...(state.phase === 'break' ? [next] : []));
      board.replaceChildren(title, main, ...(over ? [awards] : []));
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        if (!before) {
          wearLastTime();
          // Whatever happened before we got here is old news.
          heard = state.news.at(-1)?.n ?? 0;
        } else for (const cue of clockCues(before, state, me)) sounds.play(cue);
        if (state.phase !== 'pick' && mineIn(state)?.hat === pickedHat) pickedHat = null;
        if (before && before.round !== state.round) messes.clear();
        // The time of day, as each round's about to start.
        if (state.phase === 'ready' && before?.phase !== 'ready') say(`${dayName(state.day)}${state.round === 0 ? '' : state.round === state.rounds - 1 ? ': the last round, and the beach is packed!' : ': the beach is getting busier!'}`, now);

        // A state can only arrive late, never early, so trust the earliest ones and
        // drift slowly toward later ones in case the two clocks run at different speeds.
        const seen = now - state.at;
        const newest = history.at(-1);
        // How much later than usual this one is. A bumpy connection pushes this up, then it fades.
        jitter = Math.max(Math.max(0, seen - offset) * 1.5, jitter * 0.97);
        if (newest?.at === state.at) newest.state = state;
        else {
          if (!newest || state.at < newest.at || Math.abs(seen - offset) > 1000) {
            history = [];
            offset = seen;
            jitter = 0;
          } else offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          // Nobody glides from the end of one round to the start of the next.
          if (newest && newest.state.phase !== state.phase) history = [];
          history.push({ at: state.at, state });
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        for (const h of state.news) {
          if (h.n <= heard) continue;
          heard = h.n;
          // Our own news is about where our gull is now, and everyone else's about where they're drawn.
          if (h.who === me || h.whom === me || h.mates?.includes(me)) happen(h, now, state.time);
          else waiting.push(h);
        }

        const mine = mineIn(state);
        if (mine) {
          timeAnswer(mine.seen, now);
          (beam.material as THREE.MeshBasicMaterial).color.set(sideColor(mine));
          if (self && state.phase === 'play') {
            const { x, y, z, yaw } = self.body;
            self.correct(mine, now - lag);
            slack = { x: slack.x + x - self.body.x, y: slack.y + y - self.body.y, z: slack.z + z - self.body.z, yaw: slack.yaw + yaw - self.body.yaw };
            if (Math.hypot(slack.x, slack.y, slack.z) > JUMP) slack = { x: 0, y: 0, z: 0, yaw: 0 };
          }
          const snack = mine.held >= 0 ? SNACKS[mine.held]! : null;
          setText(dropIcon, snack?.icon ?? '');
          setText(dropWord, snack ? 'Drop' : '');
          dropButton.classList.toggle('is-ready', !!snack);
        }
        showScores(state);
        const after = state.phase === 'break' || state.phase === 'over';
        if (after && (board.hidden || before?.gulls.length !== state.gulls.length)) showBoard(state);
        board.hidden = !after;
        corner.hidden = list.hidden = buttons.hidden = after || state.phase === 'pick';
        setText(clock, clockText(state.phase === 'ready' ? { ...state, phase: 'play', clock: state.lasts } : state));
        setText(roundLabel, isRush(state) ? 'Double points!' : `Round ${state.round + 1} of ${state.rounds}`);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        stopTalking();
        controls.destroy();
        sounds.destroy();
        music.stop();
        stats('');
        for (const d of drawn.values()) d.model.dispose();
        disposeAll(scene);
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
