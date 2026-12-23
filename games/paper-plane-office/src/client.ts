import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createActors } from './actors.ts';
import { strength } from './air.ts';
import { createBits } from './bits.ts';
import { createBreeze } from './breeze.ts';
import { createControls } from './controls.ts';
import { clockCues, newsCue, noteFor } from './cues.ts';
import { BALL, FOLDS, isFold } from './folds.ts';
import { createMusic } from './music.ts';
import { AREAS, AREA_LOOKS, flipsOf, isOn, officeFor } from './office.ts';
import type { Office, Order } from './office.ts';
import { paintPapers } from './paperPictures.ts';
import { isPaper, PAPERS } from './papers.ts';
import { ahead } from './place.ts';
import { angleTo, clamp, STILL, topAt } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import { createGadgets } from './gadgets.ts';
import { PICTURES } from './pictures.ts';
import { createPlane, createTrail } from './plane.ts';
import type { PlaneModel } from './plane.ts';
import { createScenery, DARK } from './scenery.ts';
import { bodyOf, Self } from './self.ts';
import { createLabel, disposeAll, picture } from './shapes.ts';
import type { Action, Happening, PlaneView, State } from './shared.ts';
import { sheetsAt } from './sheets.ts';
import { createSounds } from './sounds.ts';
import { STICKY, SUPPLIES } from './supplies.ts';
import { cleanerAt, gustsAt, stageOf, vacuumAt } from './surprise.ts';
import { DRAWER_REST, FASTEST, PRINT_SECONDS, STALL, STALL_OUT, TICK_MS } from './tuning.ts';
import { clearShare } from './view.ts';
import { alertText, awardText, bannerText, boardTitle, clockText, helpText, placeText, resultText, routeText, throwText, troubles, warningText, winners } from './words.ts';
import './style.css';

/** Other planes are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** On a slow or bumpy connection the delay grows, up to this. */
const MAX_DELAY_MS = 350;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** Your own plane is flown in steps no longer than this, however slow the frames. */
const STEP_S = 1 / 45;
/** Further than this between two states means they were put somewhere else, such as out of a printer. */
const JUMP = 9;
/** Name tags: their height is the distance times this, kept between the smallest and biggest; hidden up close. */
const TAG = { perUnit: 0.042, least: 0.6, most: 2.6, hide: 4, fade: 8 };
const NOTE_MS = 2600;
/** A crash stays in view this long before the camera's off to the printer. */
const CRASH_VIEW = 1.1;
/** How far out each fold's wing tips are, for the streaks off them. */
const TIPS = [0.8, 1.45, 1.15, 0.45];
/** Other planes this near the camera aren't drawn, or they'd fill the screen. */
const TOO_NEAR = 4.5;
/** Flying the wrong way for this long, in seconds, gets you told. */
const BACKWARD_SECONDS = 1.6;
const CAMERA = { back: 7.6, high: 2.5, ahead: 9 };
/** Your picks are kept on this device, for next time. */
const KEYS = { fold: 'paper-plane-office.fold', paper: 'paper-plane-office.paper', easy: 'paper-plane-office.easy', flip: 'paper-plane-office.flip' };

interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; speed: number; vy: number }

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}
function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
function load(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Private browsing. */ }
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;
const around = (n: number) => (Math.random() - 0.5) * n;

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const phone = window.matchMedia('(pointer: coarse)').matches;
    const small = phone || Math.min(screen.width, screen.height) < 700;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest || small ? 1.25 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sounds = createSounds(audio());
    const music = createMusic(audio());

    const byId = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => byId.get(id)?.name ?? 'Someone';
    const colorOf = (id: string) => byId.get(id)?.color ?? '#cccccc';

    // --- Settings ---

    let easy = load(KEYS.easy) === null ? phone : load(KEYS.easy) === '1';
    let flipped = load(KEYS.flip) === '1';

    // --- The page ---

    const wrap = el('pp', root);
    renderer.domElement.className = 'pp-canvas';
    wrap.append(renderer.domElement);
    const hud = el('pp-hud', wrap);
    const corner = el('pp-corner', hud);
    const placeLabel = el('pp-place', corner);
    const clock = el('pp-clock', corner);
    const raceLabel = el('pp-race', corner);
    const list = el('pp-list', hud);
    const way = el('pp-way', hud);
    el('pp-way-end', way, 'span').textContent = '🪟';
    /** A tick for each checkpoint, and a picture for each area, since they're somewhere new every race. */
    const wayMarks = el('pp-way-marks', way);
    const rows = new Map(players.map((p) => {
      const row = el(`pp-row${p.id === me ? ' is-me' : ''}`, list);
      row.style.setProperty('--player', p.color);
      const place = el('pp-row-place', row, 'span');
      const talk = el('pp-talk', row, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      el('pp-name', row, 'span').textContent = p.id === me ? 'You' : p.name;
      const doing = el('pp-doing', row, 'span');
      const points = el('pp-points', row, 'b');
      const dot = el(`pp-dot${p.id === me ? ' is-me' : ''}`, way, 'i');
      dot.style.setProperty('--player', p.color);
      return [p.id, { row, place, talk, doing, points, dot }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => { for (const [id, { talk }] of rows) talk.hidden = !speaking.has(id); });
    const banner = el('pp-banner', hud);
    banner.setAttribute('role', 'status');
    const note = el('pp-note', hud);
    note.setAttribute('role', 'status');
    note.hidden = true;
    const warning = el('pp-warning', hud);
    warning.hidden = true;
    const help = el('pp-help', hud);
    const helpTitle = el('', help, 'b');
    const helpLine = el('', help, 'span');
    const helpThrow = el('', help, 'span');
    const helpAir = el('', help, 'span');
    helpAir.innerHTML = '<i class="is-up">Orange</i> air lifts you · <i class="is-along">Blue</i> air pushes you along';
    const gauge = el('pp-gauge', hud);
    el('pp-gauge-word', gauge, 'span').textContent = 'Speed';
    const gaugeBar = el('pp-gauge-bar', gauge);
    gaugeBar.style.setProperty('--stall', `${(STALL_OUT / FASTEST) * 100}%`);
    const gaugeFill = el('pp-gauge-fill', gaugeBar);

    /** Whatever's going on, for as long as it is. */
    const alert = el('pp-alert', hud);
    alert.hidden = true;
    const chips = el('pp-chips', hud);
    /** A sticky note in your face. */
    const sticky = el('pp-sticky', hud);
    sticky.hidden = true;
    const thrower = el('pp-throw', wrap, 'button');
    thrower.tabIndex = -1;
    thrower.hidden = true;
    const throwPicture = el('pp-throw-picture', thrower, 'span');
    const throwWord = el('pp-throw-word', thrower, 'span');
    const throwKey = el('pp-key', thrower, 'span');
    thrower.addEventListener('pointerdown', (e) => {
      if (e.button === 0) throwIt();
      e.preventDefault();
    });

    const toggles = el('pp-toggles', wrap);
    const makeToggle = (label: string, onClick: () => void) => {
      const button = el('pp-toggle', toggles, 'button');
      button.tabIndex = -1;
      const word = el('', button, 'span');
      word.textContent = label;
      const value = el('pp-toggle-value', button, 'b');
      const key = el('pp-key', button, 'span');
      // On the way down, so it works while the other thumb's steering.
      button.addEventListener('pointerdown', (e) => {
        if (e.button === 0) onClick();
        e.preventDefault();
      });
      return { button, value, key };
    };
    const easyToggle = makeToggle('Easy', () => setEasy(!easy));
    const flipToggle = makeToggle('Up/down', () => setFlip(!flipped));

    const picker = el('pp-pick', wrap);
    picker.hidden = true;
    picker.style.setProperty('--player', colorOf(me));
    const pickTitle = el('pp-pick-title', picker);
    const pickRow = el('pp-pick-row', picker);
    pickRow.setAttribute('role', 'group');
    pickRow.setAttribute('aria-label', 'Your fold');
    const foldButtons = FOLDS.map(({ name, says, speed, turning, floating }, i) => {
      const button = el('pp-choice', pickRow, 'button');
      button.tabIndex = -1;
      el('pp-picture', button, 'span').innerHTML = PICTURES[i]!;
      el('pp-choice-name', button, 'b').textContent = name;
      el('pp-says', button, 'span').textContent = says;
      const ratings = el('pp-ratings', button, 'span');
      for (const [word, value] of [['Speed', speed], ['Turning', turning], ['Floating', floating]] as const) {
        el('', ratings, 'span').textContent = word;
        const pips = el('pp-pips', ratings, 'span');
        pips.setAttribute('role', 'img');
        pips.setAttribute('aria-label', `${value} out of 5`);
        for (let n = 1; n <= 5; n++) el(n <= value ? 'is-on' : '', pips, 'i');
      }
      button.addEventListener('click', () => chooseFold(i));
      return button;
    });
    const paperRow = el('pp-papers', picker);
    paperRow.setAttribute('role', 'group');
    paperRow.setAttribute('aria-label', 'Your paper');
    const pictures = paintPapers();
    const paperName = el('pp-paper-name', paperRow, 'span');
    const paperButtons = PAPERS.map(({ name }, i) => {
      const button = el('pp-paper', paperRow, 'button');
      button.tabIndex = -1;
      button.setAttribute('aria-label', name);
      button.append(pictures[i]!);
      button.addEventListener('click', () => choosePaper(i));
      return button;
    });
    const pickRoute = el('pp-pick-route', picker);
    const board = el('pp-board', wrap);
    board.hidden = true;
    const knob = el('pp-knob', wrap);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(DARK);
    scene.fog = new THREE.Fog(DARK, 90, 330);
    const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 700);
    /** Everything that's different each race: the office, and all that's in it. */
    interface World { office: Office; scenery: ReturnType<typeof createScenery>; breeze: ReturnType<typeof createBreeze>; gadgets: ReturnType<typeof createGadgets>; actors: ReturnType<typeof createActors> }
    let world: World | null = null;
    function build(order: Order): World {
      if (world && world.office.order.join() === order.join()) return world;
      if (world) takeDown(world);
      const office = officeFor(order);
      const made: World = { office, scenery: createScenery(office), breeze: createBreeze(office, modest ? 14 : small ? 20 : 32, DARK), gadgets: createGadgets(office), actors: createActors(office) };
      if (eased > 0) made.breeze.fewer();
      scene.add(made.scenery.group, made.breeze.group, made.gadgets.group, made.actors.group);
      wayMarks.replaceChildren();
      office.checkpoints.forEach((c, i) => { if (i > 0) el('pp-tick', wayMarks, 'i').style.left = `${(c.along / office.finish) * 100}%`; });
      office.sections.slice(1).forEach(({ from, to }, i) => {
        const mark = el('pp-way-area', wayMarks, 'span');
        mark.textContent = AREA_LOOKS[AREAS[order[i]!]!].emoji;
        mark.style.left = `${((from + to) / 2 / office.finish) * 100}%`;
      });
      return world = made;
    }
    function takeDown({ scenery, breeze, gadgets, actors }: World) {
      gadgets.dispose();
      for (const { group } of [scenery, breeze, gadgets, actors]) {
        scene.remove(group);
        disposeAll(group);
      }
      world = null;
    }
    const papers = pictures.map((canvas) => {
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      return map;
    });
    const bits = createBits(modest ? 80 : small ? 140 : 240);
    // Only the planes and the bits are lit as they go.
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8a7a9a, 2.3));
    const moon = new THREE.DirectionalLight(0xffe2b8, 1.7);
    moon.position.set(-0.4, 1, -0.5);
    scene.add(moon);
    const shadowMap = picture(64, 64, (g) => {
      const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      fade.addColorStop(0, '#fff');
      fade.addColorStop(0.6, '#bbb');
      fade.addColorStop(1, '#000');
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
    });
    const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x02040c, alphaMap: shadowMap, transparent: true, opacity: 0.7, depthWrite: false }), Math.max(1, players.length));
    shadows.frustumCulled = false;
    shadows.renderOrder = 2;
    /** A ring round your own shadow, which is right underneath you. */
    const target = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.4, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    target.renderOrder = 2;
    scene.add(bits.mesh, shadows, target);

    interface Drawn {
      model: PlaneModel;
      trail: ReturnType<typeof createTrail>;
      label?: THREE.Sprite;
      at: Pose;
      turn: number;
      /** Where they were last seen flying, for lying there after a crash. */
      gone: number;
      /** Whether it was water that last soaked them, or coffee. */
      water: boolean;
    }
    const drawn = new Map<string, Drawn>();
    function drawnFor(p: PlaneView): Drawn {
      let d = drawn.get(p.id);
      if (d) return d;
      const model = createPlane(colorOf(p.id), players.findIndex((o) => o.id === p.id), papers);
      // Yours is short, so it doesn't get in the camera's way.
      const trail = createTrail(colorOf(p.id), p.id === me ? 6 : 20);
      scene.add(model.root, trail.mesh);
      let label: THREE.Sprite | undefined;
      if (p.id !== me) scene.add(label = createLabel(nameOf(p.id), colorOf(p.id)));
      d = { model, trail, label, at: { ...p }, turn: 0, gone: 0, water: false };
      drawn.set(p.id, d);
      return d;
    }

    // --- State ---

    let latest: State | null = null;
    let pickedFold: number | null = null;
    let pickedPaper: number | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    let delay = DELAY_MS;
    /** How late states have lately been, beyond the usual, in milliseconds. */
    let jitter = 0;
    let self: Self | null = null;
    /** How far our drawn plane is from where it really is, shrinking as it catches up. */
    let slack = { x: 0, y: 0, z: 0, yaw: 0 };
    /** The newest thing we've heard about, and other people's that are waiting until they're drawn doing it. */
    let heard = -1;
    let waiting: Happening[] = [];
    let bumpedAt = -Infinity;
    let shake = 0;
    /** How long you've been going the wrong way. */
    let backward = 0;
    let rustledAt = 0;

    /** When we last looked in each drawer, so they look shut to us for a bit. */
    const looked = new Map<number, number>();

    const mineIn = (s: State | null) => s?.planes.find((p) => p.id === me);

    // --- Telling the server, and timing its answers ---

    let sent: Fly = STILL;
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    const controls = createControls(wrap, knob, (press) => {
      if (press.what === 'throw') throwIt();
      else if (press.what === 'easy') setEasy(!easy);
      else if (press.what === 'flip') setFlip(!flipped);
      else if (press.what === 'pick') chooseFold(press.which);
      else if (press.what === 'dress') choosePaper((paperNow() + press.way + PAPERS.length) % PAPERS.length);
      else if (latest?.phase === 'pick') chooseFold((foldNow() + press.way + FOLDS.length) % FOLDS.length);
    });

    function throwIt() {
      const mine = mineIn(latest);
      if (latest?.phase === 'race' && mine && mine.holds !== null && mine.out === null && mine.gone <= 0) send({ throw: true });
    }

    function setEasy(on: boolean) {
      easy = on;
      save(KEYS.easy, on ? '1' : '0');
      sounds.play('toggle');
      if (latest?.phase !== 'pick') say(on ? '🪁 Easy flying is on: it keeps you level' : '🪁 Easy flying is off: it’s all you!', performance.now());
      showToggles();
    }
    function setFlip(on: boolean) {
      flipped = on;
      save(KEYS.flip, on ? '1' : '0');
      sounds.play('toggle');
      if (latest?.phase !== 'pick') say(on ? '🔃 Flipped: down points your nose up' : '🔃 Up points your nose up', performance.now());
      showToggles();
    }
    function showToggles() {
      setText(easyToggle.value, easy ? 'On' : 'Off');
      easyToggle.button.classList.toggle('is-on', easy);
      easyToggle.button.setAttribute('aria-pressed', String(easy));
      easyToggle.button.setAttribute('aria-label', 'Easy flying');
      setText(flipToggle.value, flipped ? 'Flipped' : 'Normal');
      flipToggle.button.classList.toggle('is-on', flipped);
      flipToggle.button.setAttribute('aria-pressed', String(flipped));
      flipToggle.button.setAttribute('aria-label', 'Flip up and down');
    }
    showToggles();

    const foldNow = () => pickedFold ?? mineIn(latest)?.fold ?? 0;
    function chooseFold(fold: number) {
      if (latest?.phase !== 'pick' || fold === foldNow()) return;
      pickedFold = fold;
      sounds.play('pick');
      send({ fold });
      save(KEYS.fold, String(fold));
    }
    const paperNow = () => pickedPaper ?? mineIn(latest)?.paper ?? 0;
    function choosePaper(paper: number) {
      if (latest?.phase !== 'pick' || paper === paperNow()) return;
      pickedPaper = paper;
      sounds.play('dress');
      send({ paper });
      save(KEYS.paper, String(paper));
    }
    /** Starts out as whatever we were last time. */
    function foldLastTime() {
      const saved = load(KEYS.fold);
      const fold = saved === null ? null : Number(saved);
      if (latest?.phase === 'pick' && isFold(fold)) send({ fold: pickedFold = fold });
      const kept = load(KEYS.paper);
      const paper = kept === null ? null : Number(kept);
      if (latest?.phase === 'pick' && isPaper(paper)) send({ paper: pickedPaper = paper });
    }

    function sendFly(fly: Fly, now: number) {
      const changed = fly.easy !== sent.easy || Math.hypot(fly.steer - sent.steer, fly.nose - sent.nose) > 0.04 || ((fly.steer === 0 && fly.nose === 0) !== (sent.steer === 0 && sent.nose === 0));
      const busy = fly.steer !== 0 || fly.nose !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = fly;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ fly: [Math.round(fly.steer * 100) / 100, Math.round(fly.nose * 100) / 100, fly.easy ? 1 : 0], n });
    }
    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Where planes are right now ---

    /** Where someone is drawn at a moment on the server's clock, and whether they're gone. */
    function poseAt(id: string, when: number): (Pose & { gone: number }) | null {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.planes.find((p) => p.id === id);
      const b = find(next);
      if (!b) return null;
      const a = next > 0 ? find(next - 1) : undefined;
      if (!a || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > JUMP) return b;
      const from = history[next - 1]!.at;
      const t = clamp((when - from) / Math.max(1, history[next]!.at - from), 0, 1.3);
      return { x: mix(a.x, b.x, t), y: Math.max(0.3, mix(a.y, b.y, t)), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t), pitch: mix(a.pitch, b.pitch, t), speed: mix(a.speed, b.speed, t), vy: mix(a.vy, b.vy, t), gone: b.gone };
    }

    /** Everything that's been thrown, where it's drawn at a moment on the server's clock. */
    function shotsAt(when: number) {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const [a, b] = [history[next - 1], history[next]!];
      const t = a ? clamp((when - a.at) / Math.max(1, b.at - a.at), 0, 1) : 1;
      return b.state.shots.map((s) => {
        const from = a?.state.shots.find((o) => o.n === s.n) ?? s;
        return { n: s.n, kind: s.kind, x: mix(from.x, s.x, t), y: mix(from.y, s.y, t), z: mix(from.z, s.z, t) };
      });
    }

    // --- Keeping it smooth ---

    let slowness = 0;
    let eased = 0;
    const showStats = () => stats(`${sharpness.toFixed(2)}×${eased ? ' (eased off)' : ''}`);
    showStats();
    /** If this device can't keep up, it draws less dust, and then fewer pixels. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 40 ? dt : -dt), 0, 3);
      if (slowness < 2.5) return;
      slowness = 0;
      if (eased++ === 0) {
        bits.fewer();
        world?.breeze.fewer();
      }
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

    const isMe = (h: Happening) => h.who === me;
    function burst(count: number, colors: readonly THREE.ColorRepresentation[], at: { x: number; y: number; z: number }, wide: number, up: number, size: number, span: number, fall = 14) {
      for (let i = 0; i < count; i++) bits.throw(colors[i % colors.length]!, at.x + around(1), at.y + around(0.6), at.z + around(1), around(wide), up * (0.4 + Math.random() * 0.8), around(wide), size * (0.7 + Math.random() * 0.6), span, fall);
    }

    function happen(h: Happening, now: number) {
      if (!world || !latest) return;
      const { office } = world;
      const where = { office, surprises: latest.surprises };
      const cue = newsCue(h, me, where);
      if (cue) sounds.play(cue);
      const text = noteFor(h, me, nameOf, where);
      if (text) say(text, now);
      const at = drawn.get(h.who)?.at;
      const color = colorOf(h.who);
      if (!at) return;
      if (h.what === 'crash') burst(10, [0xffffff, color], at, 5, 5, 0.12, 0.8);
      if (h.what === 'shred') burst(h.who === me ? 70 : 40, [0xffffff, color, 0xffe9a8, color], at, 9, 13, 0.17, 2.2, 7);
      if (h.what === 'boost') burst(14, [0xffe066, color], at, 6, 3, 0.13, 0.7, 4);
      if (h.what === 'crumple') burst(isMe(h) ? 12 : 5, [0xffffff, color], at, 6, 4, 0.11, 0.7);
      if (h.what === 'tape') burst(isMe(h) ? 18 : 8, [0xffe9a0, 0xffffff], at, 5, 5, 0.1, 0.8, 5);
      if (h.what === 'splash') drawn.get(h.who)!.water = h.num === 1;
      if (h.what === 'splash') burst(isMe(h) ? 26 : 12, h.num ? [0x7cc4ff, 0xc8ecff, 0x4fa0e8] : [0x6b3a1a, 0x9a5a28, 0xc98a4a], at, 7, 6, 0.14, 0.9);
      if (h.what === 'dry') burst(isMe(h) ? 14 : 6, [0xe8f0ff, 0xc8d4ea], at, 3, 4, 0.13, 1.1, -3);
      if (h.what === 'bat') burst(isMe(h) ? 14 : 8, [0xffffff, color, 0xe88a3a], at, 8, 5, 0.13, 0.8);
      if (h.what === 'putt') burst(isMe(h) ? 16 : 8, [0xffffff, 0xffe066, color], at, 9, 5, 0.13, 0.8);
      if (h.what === 'vacuum') burst(isMe(h) ? 30 : 16, [0xffffff, color, 0x9aa6b8], at, 5, 8, 0.12, 1.2, 9);
      if (h.what === 'sheet') burst(8, [0xffffff], at, 6, 4, 0.12, 0.7);
      if (h.what === 'hit') burst(14, [[0xffe14d], [0xff5f8a], [0xdfe7f5]][h.num ?? 0]!, at, 7, 5, 0.12, 0.8);
      if (isMe(h) && (h.what === 'find' || h.what === 'empty')) {
        // The nearest one's the one we've just looked in.
        const far = office.drawers.map((d) => Math.hypot(d.x - at.x, d.z - at.z));
        looked.set(far.indexOf(Math.min(...far)), now);
        if (h.what === 'find') burst(12, [0xffe066, 0xffffff], at, 5, 5, 0.12, 0.7, 5);
      }
      if (isMe(h) && h.what === 'hit' && h.num === STICKY) {
        // Somewhere different each time, but never right in the corner.
        sticky.style.setProperty('--x', `${30 + Math.random() * 40}%`);
        sticky.style.setProperty('--y', `${34 + Math.random() * 14}%`);
        sticky.style.setProperty('--turn', `${around(24)}deg`);
      }
      if (isMe(h) && (h.what === 'hit' || h.what === 'sheet' || h.what === 'bat' || h.what === 'putt')) shake = Math.max(shake, 0.6);
      if (h.what === 'out') burst(h.who === me ? 50 : 20, [color, 0xffe066, 0xffffff, 0x4fd8ff], at, 12, 9, 0.2, 1.8, 6);
      if (h.who === me && (h.what === 'crash' || h.what === 'shred' || h.what === 'vacuum')) shake = 1;
    }

    // --- Every frame ---

    const tmp = new THREE.Vector3();
    const flat = new THREE.Object3D();
    let lastFrame = performance.now();
    let camPos: THREE.Vector3 | null = null;
    const camLook = new THREE.Vector3();
    let camYaw = 0;
    let camShare = 1;
    /** Whoever the camera's on: you, until you're out. */
    let watching = me;
    let outFor = 0;

    function drawPlane(office: Office, state: State, p: PlaneView, at: Pose & { gone: number }, now: number, dt: number, index: number) {
      const d = drawnFor(p);
      const isMe = p.id === me;
      const { model } = d;
      const time = now / 1000;
      const jumped = Math.hypot(at.x - d.at.x, at.y - d.at.y, at.z - d.at.z) > JUMP;
      const yawRate = !jumped && dt > 0 ? angleTo(d.at.yaw, at.yaw) / dt : 0;
      d.turn += (clamp(-yawRate / 1.7, -1, 1) - d.turn) * (1 - Math.exp(-dt * 10));
      d.at = { x: at.x, y: at.y, z: at.z, yaw: at.yaw, pitch: at.pitch, speed: at.speed, vy: at.vy };
      const fold = isMe && pickedFold !== null ? pickedFold : p.fold;
      model.fold(fold, p.crumple);
      model.paper(isMe && pickedPaper !== null ? pickedPaper : p.paper);
      const loose = state.phase === 'race' && p.out === null && at.gone <= 0;
      model.show({ soggy: p.soggy > 0, water: d.water, stuck: loose && p.stuck > 0, heavy: loose && p.heavy > 0, holds: loose ? p.holds : null }, time);
      if (loose && p.soggy > 0 && Math.random() < dt * 16) bits.throw(d.water ? 0x9fd8ff : 0x8a4a22, at.x + around(1), at.y - 0.2, at.z + around(1), 0, -2, 0, 0.09, 0.7);
      const racing = state.phase === 'race';
      const waitingToGo = state.phase === 'pick' || state.phase === 'ready';
      let [x, y, z] = [at.x, at.y, at.z];
      let shown = racing || waitingToGo;
      if (racing && at.gone > 0) {
        // Lying where it came down, and then sliding out of the printer.
        const since = PRINT_SECONDS - at.gone;
        const c = office.checkpoints[p.cp]!;
        if (at.gone < 1) {
          const slide = (1 - at.gone) * 3 - 3;
          [x, y, z] = [c.x + Math.sin(c.yaw) * slide, c.y - 0.6, c.z + Math.cos(c.yaw) * slide];
          model.root.position.set(x, y, z);
          model.pose({ dt, time, yaw: c.yaw, pitch: 0, turn: 0, speed: 0, stalled: false, still: true });
          if (Math.random() < dt * 30) bits.throw(0xffffff, x, y, z, around(3) + Math.sin(c.yaw) * 5, 2 + Math.random() * 2, around(3) + Math.cos(c.yaw) * 5, 0.09, 0.5);
        } else {
          shown = since < CRASH_VIEW + 0.5 && at.y < 1.2;
          model.root.position.set(x, 0.35, z);
          model.pose({ dt, time, yaw: at.yaw, pitch: 0.05, turn: 0.35, speed: 0, stalled: false, still: true });
        }
        d.trail.clear();
      } else {
        model.root.position.set(x, y, z);
        const speed = waitingToGo ? 0 : at.speed;
        model.pose({ dt, time, yaw: at.yaw, pitch: waitingToGo ? 0.12 : at.pitch, turn: racing ? d.turn : 0, speed, stalled: isMe && self ? self.body.stalled : p.stalled, still });
        if (racing && !jumped) d.trail.update(dt, x - Math.sin(at.yaw) * 0.7, y + 0.15, z - Math.cos(at.yaw) * 0.7, at.yaw, TIPS[fold]!);
        else d.trail.clear();
      }
      model.root.visible = shown;
      if (d.label) d.label.visible = shown && state.phase !== 'pick';

      // Its shadow, straight down on whatever's below.
      const ground = topAt(office, x, z, y) + 0.14;
      const high = clamp((y - ground) / 26, 0, 1);
      flat.position.set(x, ground, z);
      flat.scale.setScalar(shown && p.out === null ? 1.25 - high * 0.35 : 0);
      flat.updateMatrix();
      shadows.setMatrixAt(index, flat.matrix);
      if (isMe) {
        target.position.set(x, ground + 0.03, z);
        target.visible = shown && racing && p.out === null && at.gone <= 0;
      }
      if (racing && fold === BALL && y < 0.9 && at.speed > 8 && at.gone <= 0 && Math.random() < dt * 14) bits.throw(0xcfd6e6, x, 0.2, z, around(3), 1 + Math.random() * 2, around(3), 0.07, 0.4);
    }

    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      if (!latest || history.length === 0 || wrap.clientWidth === 0) return;
      const state = latest;
      if (!world) return;
      const { office, scenery, breeze, gadgets, actors } = world;
      const racing = state.phase === 'race';
      if (elapsed < 0.5 && racing) easeOff(elapsed);
      const mine = mineIn(state);
      const flips = flipsOf(state.flips);

      controls.update(dt);
      if (wrap.dataset.using !== controls.using) wrap.dataset.using = controls.using;
      // Holding nose-down through the countdown is what gives the boost, so that's sent too.
      const flying = state.phase === 'ready' || racing;
      const fly: Fly = flying ? { steer: controls.steer, nose: flipped ? -controls.up : controls.up, easy } : { ...STILL, easy };
      if (mine) sendFly(fly, now);

      // Slow connections get a longer delay, so there's still a next state to glide to. It
      // grows quickly and shrinks slowly, so the glide itself never speeds up or slows down much.
      delay += clamp(Math.min(MAX_DELAY_MS, DELAY_MS + jitter) - delay, -30 * dt, 150 * dt);
      const when = now - offset - delay;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      while (waiting[0] && waiting[0].at <= when) happen(waiting.shift()!, now);

      const poses = new Map<string, Pose & { gone: number }>();
      const others: Body[] = [];
      for (const p of state.planes) {
        if (p.id === me && racing && p.out === null && p.gone <= 0) continue;
        const pose = poseAt(p.id, when);
        if (!pose) continue;
        poses.set(p.id, p.id === me ? { ...pose, gone: p.gone } : pose);
        if (p.id !== me && racing && p.gone <= 0 && p.out === null) others.push({ ...bodyOf(p), ...pose });
      }
      if (mine && racing && mine.out === null && mine.gone <= 0) {
        if (!self) {
          self = new Self(mine);
          slack = { x: 0, y: 0, z: 0, yaw: 0 };
        }
        // Small steps, however slow the frames are, so we fly like the server does, in the air as it'll be when it hears from us.
        const gusts = gustsAt(office, state.surprises, state.time + clamp((now - offset - state.at + lag) / 1000, 0, 1));
        let hard = 0;
        for (let left = dt; left > 1e-6; left -= STEP_S) hard = Math.max(hard, self.step(office, fly, Math.min(left, STEP_S), now, others, flips, gusts));
        if (hard > 0.15 && now - bumpedAt > 220) {
          bumpedAt = now;
          sounds.play(mine.fold === BALL ? 'bounce' : 'bump');
          shake = Math.max(shake, hard * (mine.fold === BALL ? 0.15 : 0.6));
          if (mine.fold !== BALL) burst(5, [0xffffff, colorOf(me)], self.body, 5, 4, 0.1, 0.6);
        }
        // Carry on from where we were drawn, closing the gap over a moment.
        const pull = Math.exp(-dt * 8);
        slack = { x: slack.x * pull, y: slack.y * pull, z: slack.z * pull, yaw: slack.yaw * pull };
        const b = self.body;
        poses.set(me, { x: b.x + slack.x, y: Math.max(0.35, b.y + slack.y), z: b.z + slack.z, yaw: b.yaw + slack.yaw, pitch: b.pitch, speed: b.speed, vy: b.vy, gone: 0 });
      } else self = null;

      let index = 0;
      for (const p of state.planes) {
        const pose = poses.get(p.id);
        if (pose) drawPlane(office, state, p, pose, now, dt, index++);
      }
      shadows.count = index;
      shadows.instanceMatrix.needsUpdate = true;
      for (const [id, d] of drawn) {
        if (poses.has(id)) continue;
        d.model.root.visible = false;
        d.trail.clear();
        if (d.label) d.label.visible = false;
        if (id === me) target.visible = false;
      }

      // Once you're out, the camera watches you go, and then whoever's in front of those still flying.
      outFor = mine && mine.out === null ? 0 : outFor + dt;
      const stillIn = (id: string) => state.planes.some((p) => p.id === id && p.out === null);
      if (mine && mine.out === null) watching = me;
      else if (racing && outFor > 3 && !stillIn(watching)) {
        const next = [...state.planes].filter((p) => p.out === null).sort((a, b) => a.place - b.place)[0];
        if (next && watching !== next.id) {
          watching = next.id;
          camPos = null;
        }
      }
      const shown = poses.get(watching) ?? poses.values().next().value;
      const subject = state.planes.find((p) => p.id === watching);
      if (shown) moveCamera(office, state, shown, subject, now, dt);
      scenery.update(still ? 0 : now / 1000, mine?.cp ?? 0);
      breeze.update(now / 1000, dt, flips);
      // Our own plane's drawn where the server will have it once it's heard from us, so the flying paper is too.
      const swing = racing ? Math.max(0, state.time + clamp((now - offset - state.at + (self ? lag : -delay)) / 1000, -1, 1)) : now / 1000;
      gadgets.update(now / 1000, {
        swing, flips: state.flips, bits: flips, sheets: racing ? sheetsAt(office, swing) : [], shots: racing ? shotsAt(when) : [],
        looked: (i) => now - (looked.get(i) ?? -Infinity) < DRAWER_REST * 1000,
      });
      const flyers = racing ? state.planes.filter((p) => p.out === null && p.gone <= 0).flatMap((p) => poses.get(p.id) ?? []) : [];
      actors.update(state.surprises, racing ? swing : 0, now / 1000, dt, flyers, camera.position, bits);
      bits.update(dt);

      for (const [id, d] of drawn) {
        if (id !== watching && state.phase !== 'pick' && camera.position.distanceTo(d.model.root.position) < TOO_NEAR) d.model.root.visible = false;
        // Name tags keep a modest size on screen and fade out when someone's close.
        if (!d.label?.visible) continue;
        const from = camera.position.distanceTo(d.model.root.position);
        const size = clamp(from * TAG.perUnit, TAG.least, TAG.most);
        d.label.position.copy(d.model.root.position);
        d.label.position.y += 1.1 + size * 0.5;
        d.label.scale.set(size * (d.label.userData.wide as number), size, 1);
        const fade = clamp((from - TAG.hide) / (TAG.fade - TAG.hide), 0, 1);
        d.label.visible = fade > 0 && from < 190;
        d.label.material.opacity = fade;
      }

      const live = self?.body;
      const ear = live ?? shown;
      const near = (x: number, z: number, far: number) => (ear ? clamp(1 - Math.hypot(x - ear.x, z - ear.z) / far, 0, 1) : 0);
      const here = office.sectionAt(camera.position.x, camera.position.z);
      let [fan, engine, rain] = [0, 0, 0];
      if (racing) {
        for (const a of office.air) if ((a.kind === 'fan' || a.ceiling) && isOn(a, flips)) fan = Math.max(fan, near(a.x, a.z, a.ceiling ? 30 : 24));
        for (const s of state.surprises) {
          if (stageOf(s, swing).stage !== 'going') continue;
          if (s.kind === 'sprinklers' && s.section === here) rain = 1;
          else if (s.kind === 'vacuum' || s.kind === 'cleaner') {
            const at = s.kind === 'vacuum' ? vacuumAt(office, s, swing) : cleanerAt(office, s, swing);
            engine = Math.max(engine, near(at.x, at.z, 60));
          }
        }
      }
      sounds.air(live ? clamp(live.speed / FASTEST, 0, 1) : 0, live ? Math.min(1, office.airNear(live.x, live.z).reduce((most, a) => Math.max(most, isOn(a, flips) ? strength(a, live.x, live.y, live.z) : 0), 0)) : 0, fan, engine, rain);
      music.update(state.phase !== 'over' || state.clock > 2, racing ? 'race' : 'hush', racing && state.last);
      if (live && live.fold !== BALL) {
        // Paper rustles in a tight turn, and flaps about in a stall.
        const pull = live.stalled ? 1 : Math.abs(fly.steer) * clamp(live.speed / 24, 0, 1);
        if (pull > 0.55 && now - rustledAt > 200 + Math.random() * 260) {
          rustledAt = now;
          sounds.rustle(pull);
        }
      }
      const along = live ? office.routeAt(office.progressAt(live.x, live.y, live.z)) : null;
      backward = live && along && Math.abs(angleTo(live.yaw, along.yaw)) > 2.1 ? backward + dt : 0;
      renderer.render(scene, camera);
      showWords(state, now);
    });

    function moveCamera(office: Office, state: State, at: Pose & { gone: number }, subject: PlaneView | undefined, now: number, dt: number) {
      const time = now / 1000;
      const tall = wrap.clientWidth < wrap.clientHeight;
      const want = new THREE.Vector3();
      const look = new THREE.Vector3();
      let pace = 9;
      let jump = false;
      let blocked = true;
      if (state.phase === 'break' || state.phase === 'over') {
        // Looking out of the window.
        const sway = still ? 0 : Math.sin(time * 0.2);
        const [from, to] = [ahead(office.window, -14, -4 - sway * 6), ahead(office.window, 30)];
        want.set(from.x, 13, from.z);
        look.set(to.x, tall ? 6 : 10, to.z);
        pace = 3;
        blocked = false;
        jump = !!camPos && camPos.distanceTo(want) > 90;
      } else if (state.phase === 'pick') {
        // Round the front of the mail cart, at the plane you've picked.
        const turn = 0.75 + (still ? 0 : Math.sin(time * 0.45) * 0.35);
        const back = tall ? 6.4 : 5.4;
        want.set(at.x + Math.sin(turn) * back, at.y + 1.9, at.z + Math.cos(turn) * back);
        look.set(at.x, at.y - (tall ? 2 : 1.6), at.z);
        blocked = false;
      } else if (subject && subject.out !== null) {
        // Out of the window and away.
        const from = ahead(office.window, 1);
        want.set(from.x, 15, from.z);
        look.set(at.x, at.y, at.z);
        blocked = false;
        pace = 4;
      } else if (at.gone > 0 && subject) {
        const since = PRINT_SECONDS - at.gone;
        const c = office.checkpoints[subject.cp]!;
        if (since > CRASH_VIEW) {
          // Over the printer's shoulder, so you're already facing the right way.
          want.set(c.x - Math.sin(c.yaw) * CAMERA.back, c.y + CAMERA.high + 0.6, c.z - Math.cos(c.yaw) * CAMERA.back);
          look.set(c.x + Math.sin(c.yaw) * CAMERA.ahead, c.y - 0.5, c.z + Math.cos(c.yaw) * CAMERA.ahead);
          camYaw = c.yaw;
          pace = 5;
          jump = !!camPos && camPos.distanceTo(want) > 45;
        } else {
          want.set(at.x - Math.sin(camYaw) * 6, at.y + 4, at.z - Math.cos(camYaw) * 6);
          look.set(at.x, at.y, at.z);
          pace = 5;
        }
      } else {
        const ball = subject?.fold === BALL;
        // The ball bounces straight back off things, which would be sickening to follow exactly.
        if (!camPos) camYaw = at.yaw;
        camYaw = mixAngle(camYaw, at.yaw, 1 - Math.exp(-dt * (ball ? 2.6 : 4.6)));
        const back = CAMERA.back + (tall ? 0.8 : 0);
        const tip = ball ? 0 : at.pitch * 0.45;
        want.set(at.x - Math.sin(camYaw) * back * Math.cos(tip), Math.max(1.2, at.y + CAMERA.high - Math.sin(tip) * back * 0.6), at.z - Math.cos(camYaw) * back * Math.cos(tip));
        look.set(at.x + Math.sin(camYaw) * CAMERA.ahead, at.y + 0.6 + (ball ? 0 : Math.sin(at.pitch) * CAMERA.ahead * 0.65), at.z + Math.cos(camYaw) * CAMERA.ahead);
        if (state.phase === 'ready') pace = 5;
      }
      if (!camPos || jump) {
        camPos = want.clone();
        camLook.copy(look);
        camShare = 1;
      }
      camPos.lerp(want, 1 - Math.exp(-dt * pace));
      camLook.lerp(look, 1 - Math.exp(-dt * (pace + 3)));
      camera.position.copy(camPos);
      if (blocked) {
        // In front of whatever's in the way: in quickly, and out again slowly.
        const share = clearShare(office, at.gone > 0 ? { ...at, y: Math.max(at.y, 2) } : at, camPos);
        camShare = share < camShare ? share : Math.min(share, camShare + dt * 0.9);
        if (camShare < 1 && at.gone <= 0) camera.position.lerpVectors(tmp.set(at.x, at.y + 0.5, at.z), camPos, Math.max(0.28, camShare));
      }
      shake *= Math.exp(-dt * 7);
      if (shake > 0.01 && !still) {
        camera.position.x += Math.sin(now / 23) * shake * 0.25;
        camera.position.y += Math.sin(now / 31) * shake * 0.2;
      }
      camera.lookAt(camLook);
      const fast = state.phase === 'race' && !still ? clamp((at.speed - 13) / 16, 0, 1) : 0;
      camera.fov += ((tall ? 80 : 64) + fast * 13 - camera.fov) * (1 - Math.exp(-dt * 5));
      camera.updateProjectionMatrix();
    }

    // --- Words ---

    function showWords(state: State, now: number) {
      const mine = mineIn(state);
      const text = bannerText(state, mine);
      setText(banner, text);
      banner.hidden = text === '';
      wrap.classList.toggle('is-last', state.phase === 'race' && state.last);
      if (!note.hidden && now > noteUntil) note.hidden = true;
      const { using } = controls;
      const early = state.phase === 'ready' || (state.phase === 'race' && state.time < 6 && state.race === 0);
      help.hidden = !early || (using === 'touch' && state.phase === 'race' && state.time > 3);
      if (early) {
        setText(helpTitle, state.phase === 'ready' ? 'Point your nose down on 1, and hold it, for a boost!' : 'Follow the arrows to the open window!');
        setText(helpLine, helpText(using, flipped));
        setText(helpThrow, throwText(using));
      }
      const live = self?.body;
      const warn = live ? warningText(live, backward > BACKWARD_SECONDS) : watching !== me && state.phase === 'race' ? `Watching ${nameOf(watching)}` : '';
      setText(warning, warn);
      warning.hidden = warn === '';
      warning.classList.toggle('is-calm', !live);
      gauge.hidden = !live;
      if (live) {
        gaugeFill.style.width = `${clamp(live.speed / FASTEST, 0, 1) * 100}%`;
        gauge.classList.toggle('is-slow', live.fold !== BALL && live.speed < STALL + 1.5);
      }
      const alarm = world && state.phase === 'race' ? alertText(state.surprises, state.time, world.office) : '';
      setText(alert, alarm);
      alert.hidden = alarm === '';
      const flying = !!mine && !!live && mine.gone <= 0;
      const trouble = flying ? troubles(mine) : [];
      if (chips.childElementCount !== trouble.length) chips.replaceChildren(...trouble.map(() => document.createElement('span')));
      trouble.forEach((word, i) => setText(chips.children[i]!, word));
      sticky.hidden = !flying || mine.stuck <= 0;
      const holds = mine?.holds ?? null;
      thrower.hidden = state.phase !== 'race' || !mine || mine.out !== null;
      thrower.classList.toggle('is-on', holds !== null);
      setText(throwPicture, holds === null ? '' : SUPPLIES[holds]!.emoji);
      setText(throwWord, holds === null ? 'Nothing to throw' : 'Throw');
      setText(throwKey, holds === null || using === 'touch' ? '' : using === 'pad' ? '✕' : 'Space');
      thrower.setAttribute('aria-label', holds === null ? 'Nothing to throw' : `Throw your ${SUPPLIES[holds]!.name.toLowerCase()}`);
      for (const [key, pad, words] of [['E', '△', easyToggle], ['F', '□', flipToggle]] as const) setText(words.key, using === 'pad' ? pad : using === 'touch' ? '' : key);
      picker.hidden = state.phase !== 'pick';
      wrap.classList.toggle('is-picking', state.phase === 'pick');
      if (!picker.hidden) {
        setText(pickTitle, `Pick your fold! Race ${state.race + 1} of ${state.races} in ${Math.max(1, Math.ceil(state.clock))}`);
        setText(pickRoute, `Tonight: ${routeText(state.order)}`);
        const paper = paperNow();
        setText(paperName, PAPERS[paper]!.name);
        paperButtons.forEach((button, i) => {
          if (button.classList.contains('is-on') === (i === paper)) return;
          button.classList.toggle('is-on', i === paper);
          button.setAttribute('aria-pressed', String(i === paper));
        });
        const fold = foldNow();
        foldButtons.forEach((button, i) => {
          if (button.classList.contains('is-on') === (i === fold)) return;
          button.classList.toggle('is-on', i === fold);
          button.setAttribute('aria-pressed', String(i === fold));
        });
      }
    }

    function showPlaces(state: State) {
      const racing = state.phase === 'race';
      for (const [id, { row, place, doing, points, dot }] of rows) {
        const p = state.planes.find((o) => o.id === id);
        row.hidden = dot.hidden = !p;
        if (!p) continue;
        row.style.order = String(p.place);
        setText(place, racing ? String(p.place + 1) : '');
        setText(doing, !racing ? '' : p.out !== null ? '🪟' : p.gone > 0 ? '🖨️' : '');
        setText(points, String(p.total));
        dot.style.left = `${clamp(p.far / officeFor(state.order).finish, 0, 1) * 100}%`;
      }
    }

    function showBoard(state: State) {
      const title = Object.assign(document.createElement('h2'), { textContent: boardTitle(state, me, nameOf) });
      const table = document.createElement('table');
      const several = state.race > 0;
      const head = table.createTHead().insertRow();
      const races = Array.from({ length: state.race + 1 }, (_, i) => `R${i + 1}`);
      for (const word of ['', 'This race', ...(several ? races : []), 'Points']) head.append(Object.assign(document.createElement('th'), { textContent: word }));
      const body = table.createTBody();
      const best = winners(state.results ?? []);
      for (const r of state.results ?? []) {
        const row = body.insertRow();
        row.style.setProperty('--player', colorOf(r.id));
        row.classList.toggle('is-me', r.id === me);
        const name = `${r.id === me ? 'You' : nameOf(r.id)}${state.phase === 'over' && best.includes(r.id) ? ' 🏆' : ''}`;
        for (const word of [name, `${placeText(r.place)} · ${resultText(r)}`, ...(several ? r.races.map(String) : []), String(r.total)]) row.insertCell().textContent = word;
      }
      const next = Object.assign(document.createElement('p'), { textContent: `Race ${state.race + 2} of ${state.races} is next. You can pick a new fold!` });
      const awards = document.createElement('div');
      awards.className = 'pp-awards';
      for (const a of state.phase === 'over' ? state.awards ?? [] : []) {
        const { title: called, says } = awardText(a);
        const card = el('pp-award', awards);
        card.style.setProperty('--player', colorOf(a.who));
        el('', card, 'b').textContent = called;
        el('pp-award-who', card, 'span').textContent = a.who === me ? 'You' : nameOf(a.who);
        el('', card, 'small').textContent = says;
      }
      board.replaceChildren(title, table, ...(state.phase === 'break' ? [next] : [awards]));
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        build(state.order);
        if (!before) {
          foldLastTime();
          // Whatever happened before we got here is old news.
          heard = state.news.at(-1)?.n ?? 0;
        } else for (const cue of clockCues(before, state, me)) sounds.play(cue);
        if (mineIn(state)?.fold === pickedFold || state.phase === 'race') pickedFold = null;
        if (mineIn(state)?.paper === pickedPaper || state.phase === 'race') pickedPaper = null;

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
          // Nobody glides from the end of one race to the start of the next.
          if (newest && newest.state.phase !== state.phase) {
            history = [];
            if (state.phase === 'pick') camPos = null;
            looked.clear();
          }
          history.push({ at: state.at, state });
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        for (const h of state.news) {
          if (h.n <= heard) continue;
          heard = h.n;
          // Our own news is about where our plane is now, and everyone else's about where they're drawn.
          if (h.who === me) happen(h, now);
          else waiting.push(h);
        }

        const mine = mineIn(state);
        if (mine) {
          timeAnswer(mine.seen, now);
          if (self && state.phase === 'race' && mine.gone <= 0 && mine.out === null) {
            const { x, y, z, yaw } = self.body;
            self.correct(mine, now - lag);
            slack = { x: slack.x + x - self.body.x, y: slack.y + y - self.body.y, z: slack.z + z - self.body.z, yaw: slack.yaw + yaw - self.body.yaw };
            if (Math.hypot(slack.x, slack.y, slack.z) > JUMP) slack = { x: 0, y: 0, z: 0, yaw: 0 };
          }
          setText(placeLabel, placeText(mine.place));
        }
        showPlaces(state);
        const after = state.phase === 'break' || state.phase === 'over';
        if (after && (board.hidden || before?.phase !== state.phase || before.planes.length !== state.planes.length)) showBoard(state);
        board.hidden = !after;
        toggles.hidden = after;
        corner.hidden = way.hidden = after || state.phase === 'pick';
        placeLabel.hidden = state.phase !== 'race' || !mine || state.planes.length < 2;
        list.hidden = after || players.length < 2;
        setText(clock, clockText(state));
        setText(raceLabel, state.phase === 'race' && state.last ? 'Hurry!' : `Race ${state.race + 1} of ${state.races}`);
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
        if (world) takeDown(world);
        for (const map of papers) map.dispose();
        disposeAll(scene);
        shadowMap.dispose();
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
