import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { describe } from './awards.ts';
import { createBasement } from './basement.ts';
import { createBits, createRings } from './bits.ts';
import { createTownKit } from './buildings.ts';
import type { BuildingModel } from './buildings.ts';
import { createControls } from './controls.ts';
import { cuesFor, powerCue } from './cues.ts';
import { createPowerEffect } from './effects.ts';
import type { PowerEffect } from './effects.ts';
import { createFolk } from './folk.ts';
import { createKitty } from './kitty.ts';
import { createMonster, createRing, drawPictures } from './models.ts';
import type { MonsterModel } from './models.ts';
import { createMusic } from './music.ts';
import { angleTo, clamp } from './physics.ts';
import { Self } from './self.ts';
import { createLabel, disposeAll, sizeLabel } from './shapes.ts';
import { GOING_WITH, lastsFor, MONSTERS, TICK_MS, waitFor } from './shared.ts';
import type { Action, Going, MonsterKind, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { applyChange, groundAt, isTall, newTown } from './town.ts';
import type { Building, TownEvent } from './town.ts';
import { createToys } from './toys.ts';
import { nearestTrack, trackAhead } from './track.ts';
import { ARMY_ROUND, BATTED_SECONDS, BUILDINGS, EARLY_PRESS, FLOOR_HEIGHT, LOOK_SECONDS, PAUSE_SECONDS, SMASH_WAIT, STEPS_SECONDS, TALL, TRAIN_REACH, TRAIN_SPEED, WALK_SPEED } from './tuning.ts';
import { createView } from './view.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const HAVE_EVERY_MS = 100;
const REPEAT_MS = 500;
/** How long the controls are explained for in the first round, in seconds. */
const HELP_SECONDS = 8;
/** How long a "+3" floats for, in seconds. */
const POINTS_LAST = 1.4;
/** How long "All clear!" stays up, in seconds. */
const CLEAR_SECONDS = 1.6;
/** Standing on the track, you hear the train this long before it gets to you, in seconds. */
const WHISTLE_SECONDS = 1.7;

const NAMES: Record<MonsterKind, { name: string; icon: string; power: string }> = {
  lizard: { name: 'Lizard', icon: '🦎', power: 'Fizzy soda! It hits everything in a line.' },
  crab: { name: 'Crab', icon: '🦀', power: 'Throws a car, a tree or a tank.' },
  hamster: { name: 'Hamster', icon: '🐹', power: 'Rolls in its ball, right through houses.' },
  moth: { name: 'Moth', icon: '🦋', power: 'A gust that tips tall things and pushes rivals.' },
  frog: { name: 'Frog', icon: '🐸', power: 'A sticky tongue. It yanks a rival, or a floor out of a building.' },
  dino: { name: 'Tiny Dino', icon: '🦖', power: 'Mostly tail. A big spin hits all around.' },
};

interface Pose { x: number; y: number; z: number; yaw: number }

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

/** One player: their monster, with their ring and name. */
function createActor(player: Player, isMe: boolean, scene: THREE.Scene) {
  const group = new THREE.Group();
  const label = createLabel(isMe ? 'You' : player.name, player.color);
  const ring = createRing(player.color, isMe);
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false }));
  bubble.position.y = 0.85;
  const stars = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  for (let i = 0; i < 3; i++) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), gold);
    star.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.6, 0, Math.sin((i * Math.PI * 2) / 3) * 0.6);
    stars.add(star);
  }
  stars.position.y = 1.35;
  group.add(label, bubble, stars);
  scene.add(group, ring);
  const models: Partial<Record<MonsterKind, { model: MonsterModel; effect: PowerEffect }>> = {};
  let kind: MonsterKind | null = null;
  let last: Pose | null = null;
  let [pace, stride, smash, tipped, sunk] = [0, 0, 0, 0, 0];
  /** How long their power's been going, in seconds, or -1. */
  let using = -1;
  /** Batted off the table by the cat: where from, and how long ago. */
  let flight: { from: Pose; age: number } | null = null;
  return {
    label,
    /** What's been shown already, so each thing is only shown once. */
    seen: null as { smashes: number; powers: number; knocks: number; batted: number; score: number; air: boolean } | null,
    at: { x: 0, y: 0, z: 0 },
    moving: false,
    smash() { smash = 1; },
    power() { using = 0; },
    bat() { if (last) flight = { from: { ...last }, age: 0 }; },
    show(at: Pose, p: PlayerView, ground: number, dt: number, time: number, stiff: boolean) {
      if (p.kind !== kind) {
        if (kind) models[kind]!.model.group.visible = models[kind]!.effect.group.visible = false;
        kind = p.kind;
        if (!models[kind]) {
          models[kind] = { model: createMonster(kind, player.color), effect: createPowerEffect(kind, player.color) };
          group.add(models[kind]!.model.group, models[kind]!.effect.group);
        }
        models[kind]!.model.group.visible = true;
      }
      let spin = 0;
      if (flight) {
        flight.age += dt;
        const t = flight.age / BATTED_SECONDS;
        if (p.status !== 'off' || t >= 1) {
          flight = null;
        } else {
          // Head over heels, up over the town and down past the edge.
          at = { x: mix(flight.from.x, p.x, t), y: mix(flight.from.y, 0, t) + Math.sin(t * Math.PI) * 4.2, z: mix(flight.from.z, p.z, t), yaw: at.yaw };
          spin = t * Math.PI * 4;
        }
      }
      const moved = last && p.status !== 'box' ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      if (!flight) last = { ...at };
      const speed = p.down || flight || moved > 1 ? 0 : clamp(moved / Math.max(dt, 0.001) / WALK_SPEED, 0, 1);
      pace += (speed - pace) * (1 - Math.exp(-14 * dt));
      stride += Math.min(moved, 1);
      smash = Math.max(0, smash - dt * 3.4);
      tipped += ((p.down ? 1 : 0) - tipped) * (1 - Math.exp(-13 * dt));
      // Down past the edge of the table and out of sight.
      sunk = p.status === 'off' && !flight ? sunk + dt : 0;
      const y = at.y - sunk * 7 - sunk * sunk * 9;
      group.visible = sunk < 0.75;
      group.position.set(at.x, y, at.z);
      const { model, effect } = models[kind]!;
      // Dad, a rival or the edge of the table can stop it early.
      if (using >= 0) using += dt;
      if (using > lastsFor(kind) || p.down || stiff || p.status !== 'in') using = -1;
      model.group.rotation.set(-spin, p.status === 'box' ? 0 : at.yaw, 0, 'YXZ');
      effect.group.rotation.y = at.yaw;
      effect.show(using, p.far, p.holding, stride, dt, time);
      model.pose({ stride, pace, smash, power: using < 0 ? -1 : using / lastsFor(kind), tipped: p.status === 'off' ? 0.5 : tipped, air: at.y > ground + 0.12 || p.status === 'off', stiff: stiff && !p.down, time });
      label.position.y = p.down ? 1.75 : p.holding ? 3 : 2.15;
      bubble.visible = p.safe && !p.down && Math.sin(time * 16) > -0.35;
      stars.visible = p.down;
      stars.rotation.y = time * 5;
      ring.visible = p.status === 'in' && ground > -1;
      ring.position.set(at.x, ground + 0.06, at.z);
      ring.scale.setScalar(1 - clamp((at.y - ground) * 0.18, 0, 0.35));
      this.at = { x: at.x, y: p.status === 'in' ? at.y : -99, z: at.z };
      this.moving = pace > 0.15 || p.down;
    },
    hide() {
      group.visible = ring.visible = false;
      this.at.y = -99;
      last = null;
    },
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice, stats }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, alpha: true, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1.25 : 2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);
    renderer.setClearColor(0x000000, 0);
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const pictures = drawPictures(renderer, MONSTERS.map((kind) => ({ kind, color: infoOf.get(me)?.color ?? '#7ad67a' })));

    const wrap = el('tk', root);
    renderer.domElement.className = 'tk-canvas';
    wrap.append(renderer.domElement);
    // A colored edge all round: amber for footsteps, red while he looks, green when he's gone.
    const alarm = el('tk-alarm', wrap);

    // --- Words and buttons on top ---

    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const top = el('tk-top', wrap);
    const chipList = el('tk-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`tk-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('tk-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('tk-chip-score', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('tk-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, score, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const side = el('tk-side', top);
    const clockLabel = el('tk-clock', side);
    const roundLabel = el('tk-round', side);

    const dadBar = el('tk-dad', wrap);
    dadBar.setAttribute('role', 'status');
    const banner = el('tk-banner', wrap);
    banner.setAttribute('role', 'status');

    // Before the first round: pick a monster, and how to play.
    const intro = el('tk-intro', wrap);
    const introTitle = el('tk-intro-title', intro);
    const picks = el('tk-picks', intro);
    const pickButtons = MONSTERS.map((kind, i) => {
      const button = el('tk-pick', picks, 'button') as HTMLButtonElement;
      const image = el('tk-pick-picture', button, 'img') as HTMLImageElement;
      image.src = pictures[i]!;
      image.alt = '';
      el('tk-pick-name', button, 'span').textContent = NAMES[kind].name;
      button.addEventListener('mousedown', (e) => e.preventDefault());
      button.addEventListener('click', () => choose(kind));
      return { kind, button };
    });
    const introPower = el('tk-intro-power', intro);
    const introHow = el('tk-intro-how', intro);

    const board = el('tk-board', wrap);
    const boardTitle = el('tk-board-title', board);
    const boardNote = el('tk-board-note', board);
    const boardList = el('tk-board-list', board, 'ol');
    const shelf = el('tk-shelf', board, 'ol');

    const help = el('tk-help', wrap);
    const buttons = el('tk-buttons', wrap);
    function createButton(name: string, key: string, press: () => void): HTMLButtonElement {
      const button = el(`tk-button is-${name.toLowerCase()}`, buttons, 'button') as HTMLButtonElement;
      el('tk-label', button, 'span').textContent = name;
      el('tk-key', button, 'span').textContent = key;
      // Act on touch, not on release, and leave the keyboard with the game.
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        press();
      });
      button.addEventListener('mousedown', (e) => e.preventDefault());
      button.addEventListener('click', (e) => { if (e.detail === 0) press(); });
      return button;
    }
    const hopButton = createButton('Hop', 'Space', () => askHop());
    const smashButton = createButton('Smash', 'F', () => askSmash());
    const powerButton = createButton('Power', 'E', () => askPower());

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
    const stillness = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    let self: Self | null = null;
    /** How far we're drawn from where we should be, which fades away. */
    let slack: Pose = { x: 0, y: 0, z: 0, yaw: 0 };
    const mine = () => latest?.players.find((p) => p.id === me);

    // --- The scene ---

    const scene = new THREE.Scene();
    const view = createView();
    const basement = createBasement(scene);
    const kit = createTownKit();
    const bits = createBits(scene, modest);
    const rings = createRings(scene);
    const folk = createFolk(scene, modest);
    const kitty = createKitty(scene);
    const toys = createToys(scene, bits.puff, (at, color) => {
      bits.burst(at, 0.8, 0.8, color, 9);
      bits.puff(at.x, at.y, at.z, 4, 0.3, 1.8);
    });
    const actors = new Map(players.map((p) => [p.id, createActor(p, p.id === me, scene)]));
    renderer.shadowMap.enabled = !modest;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    basement.lamp.castShadow = !modest;
    /** The points floating up from people who just scored. */
    let points: { label: THREE.Sprite; age: number }[] = [];
    let jolt = 0;

    // --- Our own copy of the town ---

    let town: Building[] = [];
    let models: BuildingModel[] = [];
    let townRound = 0;
    /** The last town change we have, and when we last told the server so. */
    let rev = 0;
    let toldAt = -Infinity;
    /** We've missed some, such as after opening the page again, so we've asked for them all. */
    let missing = false;

    function layOut(round: number) {
      townRound = round;
      for (const model of models) model.remove();
      town = newTown(round);
      models = town.map((b, i) => kit.create(b.lot, i));
      scene.add(...models.map((m) => m.group));
      basement.paint(round);
      bits.clear();
      folk.start(round);
      // Get everything ready to draw now, hidden things too, or the first crack makes the game stutter.
      renderer.compile(scene, view.camera);
    }

    /** Brings our town up to date, and says what happened to it. */
    function hearTown(state: State, now: number): TownEvent[] {
      const quiet = missing || !latest;
      if (state.round !== townRound) layOut(state.round);
      const { from, rev: newest, changed } = state.town;
      if (from > rev) {
        if (!missing || now - toldAt > 1000) {
          missing = true;
          toldAt = now;
          send({ have: 0 });
        }
        return [];
      }
      const events = changed.flatMap((change) => applyChange(town, change));
      rev = newest;
      missing = false;
      if (rev > from && now - toldAt >= HAVE_EVERY_MS) {
        toldAt = now;
        send({ have: rev });
      }
      if (!quiet) return events;
      // Whatever came down before we got here is just a heap.
      for (const e of events) if (e.type === 'flat') bits.heap(town[e.i]!.lot, models[e.i]!.color);
      return [];
    }

    function showTown(events: readonly TownEvent[]) {
      for (const e of events) {
        const { lot } = town[e.i]!;
        const model = models[e.i]!;
        const tall = isTall(lot.kind);
        if (e.type === 'crack') {
          model.hit();
          bits.burst({ x: lot.x, y: (e.level + 0.3) * FLOOR_HEIGHT, z: lot.z }, lot.w * 1.1, lot.d * 1.1, model.color, 5);
        } else if (e.type === 'pop') {
          bits.burst({ x: lot.x, y: e.level * FLOOR_HEIGHT, z: lot.z }, lot.w, lot.d, model.color, lot.w > 2 ? 22 : 14);
          bits.puff(lot.x, e.level * FLOOR_HEIGHT + 0.2, lot.z, 7, 0.42, 2.4);
          folk.scare(lot.x, lot.z, 2.6);
        } else if (e.type === 'flat' && !tall) {
          bits.burst({ x: lot.x, y: 0.6, z: lot.z }, lot.w, lot.d, 0x8a5a3c, 8);
          bits.heap(lot, model.color);
        } else if (e.type === 'topple') {
          bits.puff(lot.x, 0.2, lot.z, 8, 0.4, 2);
          folk.scare(lot.x + Math.sin(e.yaw) * 2, lot.z + Math.cos(e.yaw) * 2, 3.5);
        } else if (e.type === 'land') {
          const { high, wide } = TALL[lot.kind as keyof typeof TALL];
          const huge = lot.kind === 'skyscraper';
          jolt = huge ? 1.7 : 1;
          for (let far = 0.6; far < high; far += 0.7) {
            const at = { x: lot.x + Math.sin(e.yaw) * far, y: 0.2, z: lot.z + Math.cos(e.yaw) * far };
            bits.burst(at, wide * 1.8, wide * 1.8, far > high * 0.6 ? (lot.kind === 'steeple' ? 0x5a6f8f : lot.kind === 'tower' ? 0xe5484d : 0x31567c) : model.color, huge ? 14 : 8, e.yaw);
            bits.puff(at.x, 0.2, at.z, huge ? 9 : 6, huge ? 0.75 : 0.5, huge ? 3.8 : 2.8);
          }
          // The heaps lie along the way it fell.
          const across = Math.abs(Math.sin(e.yaw));
          for (const share of huge ? [0.2, 0.5, 0.8] : [0.5]) {
            const long = huge ? high * 0.34 : high;
            bits.heap({ ...lot, x: lot.x + Math.sin(e.yaw) * high * share, z: lot.z + Math.cos(e.yaw) * high * share, w: mix(wide * 1.7, long, across), d: mix(long, wide * 1.7, across) }, model.color);
          }
          folk.scare(lot.x, lot.z, huge ? 9 : 6);
        }
      }
    }

    // --- Your own hop, smash and power, shown straight away ---

    let hopAsked = -Infinity;
    let smashAsked = -Infinity;
    let smashReadyAt = 0;
    let powerAsked = -Infinity;
    let powerSentAt = -Infinity;
    let powerReadyAt = 0;
    /** We're doing it until then. */
    let powerUntil = 0;
    const askHop = () => { hopAsked = performance.now(); };
    const askSmash = () => { smashAsked = performance.now(); };
    const askPower = () => { powerAsked = performance.now(); };

    const canAct = () => {
      const p = mine();
      return latest?.phase === 'play' && self !== null && p?.status === 'in' && !p.down;
    };

    /** A press a moment too early waits its turn. However slow the last frame was, a press during it always counts. */
    function useButtons(now: number, frameTook: number) {
      if (!canAct() || !self) return;
      const waits = EARLY_PRESS * 1000 + frameTook;
      if (now - hopAsked <= waits && self.canHop(town)) {
        hopAsked = -Infinity;
        send({ hop: true });
        self.hop();
        sounds.play('hop');
        rings.add(self.body, 0.9);
      }
      if (now < powerUntil) return;
      const kind = mine()!.kind;
      // While Dad's looking there's nothing to see, only a toy box to go in.
      if (now - powerAsked <= waits && now >= powerReadyAt) {
        powerAsked = -Infinity;
        send({ power: playback(now) });
        powerSentAt = now;
        if (latest?.dad?.stage === 'look') return;
        powerReadyAt = now + waitFor(kind) * 1000;
        powerUntil = now + lastsFor(kind) * 1000;
        actors.get(me)?.power();
        sounds.play(powerCue(kind));
        return;
      }
      if (now - smashAsked <= waits && now >= smashReadyAt) {
        smashAsked = -Infinity;
        smashReadyAt = now + SMASH_WAIT * 1000;
        send({ smash: playback(now) });
        actors.get(me)?.smash();
        sounds.play('smash');
        rings.add({ x: self.body.x + Math.sin(self.body.yaw) * 0.9, y: self.body.y, z: self.body.z + Math.cos(self.body.yaw) * 0.9 }, 0.9, '#fff2b0');
      }
    }

    /** How we're moving, which is what the server will say too, once it's heard. */
    function goingNow(p: PlayerView, now: number): Going {
      if (p.down) return 'down';
      // After opening the page again, it's news to us that we're in the middle of something.
      if ((now < powerUntil || (p.busy > 0 && now - powerSentAt > 3000)) && GOING_WITH[p.kind] !== 'walk') return GOING_WITH[p.kind];
      return p.slip ? 'slip' : 'walk';
    }

    const canPick = () => latest?.phase === 'ready' && latest.round === 1;
    let picked: MonsterKind | null = null;
    function choose(kind: MonsterKind) {
      if (!canPick() || picked === kind) return;
      picked = kind;
      send({ pick: kind });
      sounds.play('hop');
      showPicks(kind);
    }
    function showPicks(kind: MonsterKind) {
      for (const p of pickButtons) {
        p.button.classList.toggle('is-picked', p.kind === kind);
        p.button.setAttribute('aria-pressed', String(p.kind === kind));
      }
      setText(introPower, `${NAMES[kind].icon} ${NAMES[kind].power}`);
    }
    /** Pushing left or right moves along by one, and has to be let go before the next. */
    let pushed = false;
    function pickWithStick(x: number) {
      if (!canPick()) return;
      const now = Math.abs(x) > 0.5;
      const kind = picked ?? mine()?.kind;
      if (now && !pushed && kind) choose(MONSTERS[(MONSTERS.indexOf(kind) + (x > 0 ? 1 : -1) + MONSTERS.length) % MONSTERS.length]!);
      pushed = now;
    }

    const controls = createControls(wrap, el('tk-stick', wrap), askHop, askSmash, askPower);

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (latest?.phase !== 'play') {
        sent = [0, 0];
        return;
      }
      const changed = Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const moving = move[0] !== 0 || move[1] !== 0;
      // Letting go never waits: it could be because of Dad.
      const stopped = !moving && (sent[0] !== 0 || sent[1] !== 0);
      if (!stopped && now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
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
    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView): Pose {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // A new round, or coming back onto the table, is a sudden jump that a straight line would overshoot.
      const t = Math.hypot(b.x - a.x, b.z - a.z) < 2 && a.status === b.status ? moment.t : 1;
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), yaw: a.yaw + angleTo(a.yaw, b.yaw) * t };
    }

    function floatUp(text: string, color: string, at: Pose) {
      const label = createLabel(text, color);
      label.position.set(at.x, Math.max(at.y, 0) + 2.7, at.z);
      scene.add(label);
      points.push({ label, age: 0 });
    }
    function movePoints(dt: number) {
      const size = view.label(touch ? 28 : 38, wrap.clientHeight);
      points = points.filter((p) => {
        p.age += dt;
        p.label.position.y += dt * 1.5;
        sizeLabel(p.label, size * (1 + Math.max(0, 0.2 - p.age) * 3));
        p.label.material.opacity = clamp((POINTS_LAST - p.age) * 3, 0, 1);
        if (p.age < POINTS_LAST) return true;
        scene.remove(p.label);
        p.label.material.map?.dispose();
        p.label.material.dispose();
        return false;
      });
    }

    // --- The train ---

    /** How far round the track the engine is by now. It's shown where it is, not where it was, because you've got to get out of its way. */
    const engineAt = (state: State, now: number) => state.train.at + (state.train.running ? TRAIN_SPEED * clamp((now - offset - state.at) / 1000, 0, 0.3) : 0);
    let whistled = false;
    let trainComing = false;
    /** It whistles as it comes round to where you're standing. */
    function mindTrain(state: State, engine: number, at: Pose, isIn: boolean) {
      const { far, gap } = nearestTrack(at);
      const ahead = trackAhead(engine, far) / TRAIN_SPEED;
      trainComing = isIn && state.train.running && gap < TRAIN_REACH + 0.15 && at.y < 1 && ahead < WHISTLE_SECONDS;
      if (trainComing && !whistled) sounds.play('whistle');
      // Once for each time round, even if you step off and back on.
      whistled = trainComing || (whistled && ahead < WHISTLE_SECONDS);
    }

    // --- Every frame ---

    let lastFrame = performance.now();
    let wasIn = true;
    let slowness = 0;
    let eased = modest ? 1 : 0;
    const showStats = () => stats(`${basement.lamp.castShadow ? 'shadows' : 'no shadows'} · ${sharpness.toFixed(2)}×`);
    showStats();
    /** If this device can't keep up: first no shadows and fewer flying bits, and then fewer pixels. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 38 ? dt : -dt), 0, 3);
      if (slowness < 2.5) return;
      slowness = 0;
      if (eased === 0) {
        basement.lamp.castShadow = false;
        bits.fewer();
        // Everything's drawn differently without shadows, so get it all ready at once.
        renderer.compile(scene, view.camera);
      } else if (sharpness > 0.6) {
        sharpness = Math.max(0.6, sharpness * 0.75);
        renderer.setPixelRatio(sharpness);
        resize();
      }
      eased++;
      showStats();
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

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      pickWithStick(controls.stick[0]);
      const steering = state.phase === 'play';
      const move: [number, number] = steering ? view.ground(controls.stick) : [0, 0];
      sendMove(move, now);
      useButtons(now, elapsed * 1000);
      const isIn = me_.status === 'in';
      if (self && steering && isIn) {
        // Catch up in small steps, so a slow device still hits the same walls.
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(move, Math.min(0.05, left), now, goingNow(me_, now), town);
      }
      const target: Pose = self?.body ?? me_;
      if (isIn !== wasIn) slack = { x: 0, y: 0, z: 0, yaw: 0 };
      wasIn = isIn;
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, y: slack.y * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      const shown: Pose = { x: target.x + slack.x, y: target.y + slack.y, z: target.z + slack.z, yaw: target.yaw + slack.yaw };
      if (shown.y > -0.3) shown.y = Math.max(shown.y, groundAt(town, shown.x, shown.z));

      const { dad } = state;
      if (dad?.stage === 'look' || me_.down || !isIn || !steering) powerUntil = 0;
      const engine = engineAt(state, now);
      mindTrain(state, engine, shown, isIn && steering);
      toys.show(state, moment, engine, dt, time);
      const boxed = state.players.filter((p) => p.status === 'box').map((p) => p.id);
      const since = dad ? sinceDad(state, now) : 0;
      basement.show(dad?.stage ?? null, since, state.cat?.shooed ?? false, boxed.length, dt, time);
      kitty.show(state, clamp((now - offset - state.at) / 1000, 0, 0.3), dt, time);
      music.update(state);

      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        if (!p) {
          actor.hide();
          continue;
        }
        const at = p.status === 'box' ? { ...basement.seat(boxed.indexOf(id), boxed.length), yaw: 0 } : id === me ? shown : friendAt(id, moment, p);
        const ground = p.status === 'box' ? at.y : groundAt(town, at.x, at.z);
        actor.show(at, p, ground, dt, time, dad?.stage === 'look');
        const air = p.status === 'in' && at.y > ground + 0.25;
        if (actor.seen) {
          if (p.smashes > actor.seen.smashes && id !== me) {
            actor.smash();
            rings.add({ x: at.x + Math.sin(at.yaw) * 0.9, y: at.y, z: at.z + Math.cos(at.yaw) * 0.9 }, 0.8, '#fff2b0');
          }
          if (p.powers > actor.seen.powers) {
            if (id !== me) actor.power();
            if (p.holding === 'car' || p.holding === 'tree') folk.take(p.holding, at.x, at.z);
          }
          if (p.batted > actor.seen.batted) actor.bat();
          if (p.knocks > actor.seen.knocks) rings.add({ x: at.x, y: at.y + 0.5, z: at.z }, 1.8, '#ffe14d');
          if (actor.seen.air && !air && ground > -1) bits.puff(at.x, ground + 0.05, at.z, 3, 0.2, 1.4);
          const scored = p.score - actor.seen.score;
          if (scored > 0) floatUp(`+${scored}`, infoOf.get(id)?.color ?? '#fff', at);
          if (scored < 0) floatUp(`−${-scored}`, '#ff8f7a', at);
        }
        actor.seen = { smashes: p.smashes, powers: p.powers, knocks: p.knocks, batted: p.batted, score: p.score, air };
      }

      town.forEach((b, i) => {
        const model = models[i]!;
        model.show(b, state.tough, dt, time);
        const { lot } = b;
        if (lot.kind === 'skyscraper') model.fade(b.floors.length > 0 && isIn && shown.y < 1 && shown.z < lot.z && lot.z - shown.z < 7.5 && Math.abs(shown.x - lot.x) < lot.w / 2 + 0.7, dt);
      });
      folk.update(town, [...actors.values()].map((a) => ({ ...a.at, moving: a.moving })), dt, time);
      bits.update(dt);
      rings.update(dt);
      movePoints(dt);
      jolt = Math.max(0, jolt - dt * 2.6);
      scene.position.y = stillness ? 0 : Math.sin(time * 60) * jolt * jolt * 0.09;
      updateWords(state, me_, now, since);
      renderer.render(scene, view.camera);
    });

    /** How long Dad's been at this stage, in seconds. He's shown as he is right now, not in the past, since freezing in time is what counts. */
    let dadSince = 0;
    const sinceDad = (state: State, now: number) => {
      if (state.dad?.stage === 'steps') return STEPS_SECONDS - state.dad.left + clamp((now - offset - state.at) / 1000, 0, 0.3);
      return (now - dadSince) / 1000;
    };

    /** Fits the table between the words at the top and the controls at the bottom, or between those at the sides. */
    function resize() {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      const squat = height < 480 && width > height * 1.25;
      const wide = width > height * 1.25;
      view.fit(width, height, squat ? { top: 34, right: 96, bottom: 6, left: 96 } : wide ? { top: 62, right: 16, bottom: 14, left: 16 } : { top: 112, right: 4, bottom: 96, left: 4 });
      const size = view.label(clamp(Math.min(width, height) / 27, 15, 28), height);
      for (const actor of actors.values()) sizeLabel(actor.label, size);
      for (const label of [...basement.words, kitty.label]) sizeLabel(label, size * 1.5);
    }
    // Only when the game's own size changes, so the camera never moves because a score got longer.
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);

    // --- Words ---

    let clearUntil = 0;
    function dadWords(state: State, now: number): [string, string] {
      if (state.phase !== 'play') return ['', ''];
      const stage = state.dad?.stage;
      if (stage === 'steps') return ['steps', '👣 Dad’s coming! Get ready to freeze'];
      if (stage === 'look') return ['look', '👀 FREEZE! He’s looking'];
      if (stage === 'pause') return ['pause', '🚪 He’s stopped at the door…'];
      return now < clearUntil ? ['clear', '😅 All clear!'] : ['', ''];
    }

    function updateWords(state: State, p: PlayerView, now: number, since: number) {
      const [mood, words] = dadWords(state, now);
      if (alarm.dataset.mood !== mood) alarm.dataset.mood = dadBar.dataset.mood = mood;
      setText(dadBar, words);
      dadBar.hidden = words === '';
      // How much of this stage is over: a bar that fills up.
      const lasts = mood === 'steps' ? STEPS_SECONDS : mood === 'pause' ? PAUSE_SECONDS : LOOK_SECONDS[1];
      dadBar.style.setProperty('--gone', mood === 'steps' ? String(clamp(since / lasts, 0, 1)) : '1');

      const playing = state.phase === 'play' && p.status === 'in' && !p.down;
      buttons.hidden = state.phase === 'over' || state.phase === 'scores' || state.phase === 'ready';
      hopButton.disabled = smashButton.disabled = powerButton.disabled = !playing;
      const powerLeft = clamp((powerReadyAt - now) / (waitFor(p.kind) * 1000), 0, 1);
      powerButton.classList.toggle('is-ready', powerLeft === 0);
      powerButton.style.setProperty('--wait', powerLeft.toFixed(2));
      const wait = playing ? clamp((smashReadyAt - now) / (SMASH_WAIT * 1000), 0, 1) : 0;
      smashButton.classList.toggle('is-waiting', wait > 0);
      smashButton.style.setProperty('--wait', wait.toFixed(2));

      const back = Math.max(1, Math.ceil(p.back));
      const big = state.phase !== 'play' ? '' : p.status === 'box' ? `In the toy box! ${back}` : p.status === 'off' ? `Off the table! ${back}` : state.flat ? 'The whole town’s flat!' : '';
      setText(banner, big);
      banner.hidden = big === '';
      banner.classList.toggle('is-good', state.flat && p.status === 'in');
      const text = helpText(state, p);
      setText(help, text);
      help.hidden = text === '';
    }

    /** It was the cat that sent us off the table. */
    let batted = false;
    /** What the clock said when we first saw this round being played. */
    let clockAtStart = 0;
    function helpText(state: State, p: PlayerView): string {
      if (state.phase !== 'play') return '';
      if (p.status === 'box') return 'Dad saw you move! He’ll let you out in a moment.';
      if (p.status === 'off') return `${batted ? 'The cat got you! ' : ''}You’ll climb back up in a moment.`;
      if (state.dad?.stage === 'look') return 'Don’t touch anything!';
      if (trainComing) return '🚂 Here comes the train! Smash it or step aside';
      if (state.cat?.paw && !state.cat.paw.down) return '🐾 Get out from under that shadow!';
      if (state.cat?.stage === 'comes') return '🐈 It’s the cat! Watch for the shadow of its paw';
      if (state.round === ARMY_ROUND && state.army.some((u) => u.landing)) return '🪖 The toy army! Smash them for a point each';
      if (state.round !== 1 || clockAtStart - state.clock > HELP_SECONDS) return '';
      if (controls.pad) return 'Left stick moves, ✕ hops, R2 smashes and □ is your power.';
      return touch ? 'Drag on the left to move. Tap Hop, Smash and Power!' : 'WASD or arrows move, Space hops, F or a click smashes, and E is your power.';
    }

    function showIntro(state: State, p: PlayerView) {
      intro.hidden = state.phase !== 'ready';
      if (intro.hidden) return;
      const first = state.round === 1;
      picks.hidden = introPower.hidden = !first;
      setText(introTitle, first ? 'Pick your monster!' : state.round === state.rounds ? 'Last round! A city with a skyscraper' : `Round ${state.round}: the city`);
      setText(introHow, first
        ? `Houses are worth ${BUILDINGS.house.points}, shops ${BUILDINGS.shop.points}, big buildings ${BUILDINGS.barn.points}, and the steeple and water tower ${BUILDINGS.tower.points}. When Dad comes, let go of everything and freeze like a toy!`
        : state.round === ARMY_ROUND ? `Offices are worth ${BUILDINGS.office.points}, and the bridge, the stadium and the water tower ${BUILDINGS.bridge.points}. The toy army’s coming, with foam darts, and so is the cat. When you see its paw’s shadow, get out of the way!`
        : `The skyscraper’s worth ${BUILDINGS.skyscraper.points}, and everyone who helps gets a share. It falls away from whoever lands the last blow, and flattens what it lands on!`);
      if (!picked) showPicks(p.kind);
    }

    /** Everyone's monster, in their own color, for its box at the end. */
    const portraits = new Map<string, string>();
    /** Drawn while everyone's standing still before the last round, since it can take a moment on a slow device. */
    function takePortraits(state: State) {
      if (state.phase !== 'over' && (state.phase !== 'ready' || state.round < state.rounds)) return;
      const missing = state.players.filter((p) => !portraits.has(p.id));
      if (missing.length === 0) return;
      const drawn = drawPictures(renderer, missing.map((p) => ({ kind: p.kind, color: infoOf.get(p.id)?.color ?? '#ffffff' })));
      missing.forEach((p, i) => portraits.set(p.id, drawn[i]!));
      resize();
    }

    /** The end: every monster back in its box, with an award on the front. */
    function fillShelf(state: State) {
      const rows = [...state.players].sort((a, b) => b.score - a.score);
      shelf.style.setProperty('--across', String(Math.min(4, rows.length)));
      shelf.replaceChildren(...rows.map((r) => {
        const pack = document.createElement('li');
        const won = state.winners.includes(r.id);
        pack.className = `tk-pack${r.id === me ? ' is-me' : ''}${won ? ' is-winner' : ''}`;
        pack.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        const front = el('tk-pack-window', pack);
        const image = el('tk-pack-picture', front, 'img') as HTMLImageElement;
        image.src = portraits.get(r.id) ?? '';
        image.alt = NAMES[r.kind].name;
        if (won) el('tk-pack-star', front, 'span').textContent = '🏆';
        const words = el('tk-pack-words', pack);
        const line = el('tk-pack-line', words);
        el('tk-pack-name', line, 'span').textContent = nameOf(r.id);
        el('tk-pack-score', line, 'span').textContent = String(r.score);
        const award = state.awards.find((a) => a.who === r.id);
        if (award) {
          const { emoji, name, why } = describe(award);
          el('tk-pack-award', words).textContent = `${emoji} ${name}`;
          el('tk-pack-why', words).textContent = why;
        }
        return pack;
      }));
    }

    function showBoard(state: State) {
      board.hidden = state.phase !== 'scores' && state.phase !== 'over';
      if (board.hidden) return;
      const over = state.phase === 'over';
      board.classList.toggle('is-over', over);
      boardList.hidden = over;
      shelf.hidden = !over;
      if (over) {
        const names = state.winners.map(nameOf);
        setText(boardTitle, state.winners.includes(me)
          ? (names.length > 1 ? 'You tied for the win!' : 'You win!')
          : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} tie!` : `${names[0] ?? 'Nobody'} wins!`);
        setText(boardNote, 'Everybody back in their boxes!');
        const key = state.players.map((r) => r.id).join('|');
        if (shelf.dataset.rows !== key) {
          shelf.dataset.rows = key;
          fillShelf(state);
        }
        return;
      }
      setText(boardTitle, state.flat ? 'The whole town’s flat!' : 'Time’s up!');
      setText(boardNote, `Scores after round ${state.round} of ${state.rounds}`);
      const rows = [...state.players].sort((a, b) => b.score - a.score);
      const key = rows.map((r) => `${r.id}:${r.score}:${r.gained}`).join('|');
      if (boardList.dataset.rows === key) return;
      boardList.dataset.rows = key;
      boardList.replaceChildren(...rows.map((r) => {
        const li = document.createElement('li');
        li.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        if (r.id === me) li.className = 'is-me';
        el('tk-row-icon', li, 'span').textContent = NAMES[r.kind].icon;
        el('tk-row-name', li, 'span').textContent = nameOf(r.id);
        const gained = el(`tk-row-gained${r.gained < 0 ? ' is-lost' : ''}`, li, 'span');
        gained.textContent = r.gained > 0 ? `+${r.gained}` : r.gained < 0 ? `−${-r.gained}` : '';
        el('tk-row-score', li, 'span').textContent = String(r.score);
        return li;
      }));
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        const events = hearTown(state, now);
        latest = state;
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
        if (state.phase === 'play' && before?.phase !== 'play') clockAtStart = state.clock;
        if (state.dad && (state.dad.stage !== before?.dad?.stage || state.dad.n !== before.dad.n)) dadSince = now;
        if (!state.dad && before?.dad?.stage === 'look') clearUntil = now + CLEAR_SECONDS * 1000;

        showTown(events);
        // Your own smash and power made their noise when you pressed the button.
        const ownPower = powerCue(state.players.find((p) => p.id === me)?.kind ?? 'lizard');
        if (before) for (const cue of cuesFor(before, state, events, me)) if (cue !== 'smash' && (cue !== ownPower || now - powerSentAt > 3000)) sounds.play(cue);

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          // By now the server's heard about our last press, if it's going to, so it knows best.
          if (now - powerSentAt > 900) powerReadyAt = now + me_.powerWait * 1000;
          const old = before?.players.find((p) => p.id === me);
          if (me_.status !== 'off') batted = false;
          else if (old && me_.batted > old.batted) batted = true;
          if (!self || state.phase !== 'play' || before?.phase !== 'play' || me_.status !== 'in' || old?.status !== 'in') {
            // Placed by the server, at the start of a round or back on the table.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, y: 0, z: 0, yaw: 0 };
            if (state.phase !== 'play') smashReadyAt = powerReadyAt = powerUntil = 0;
          } else {
            const { x, y, z, yaw } = self.body;
            if (self.correct(me_, now - lag, town)) {
              slack.x += x - self.body.x;
              slack.y += y - self.body.y;
              slack.z += z - self.body.z;
              slack.yaw += angleTo(self.body.yaw, yaw);
            } else {
              self.reset(me_);
              slack = { x: 0, y: 0, z: 0, yaw: 0 };
            }
          }
          showIntro(state, me_);
        } else {
          self = null;
        }

        const best = Math.max(1, ...state.players.map((p) => p.score));
        for (const [id, { chip, score }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-boxed', p?.status === 'box');
          chip.classList.toggle('is-best', p?.score === best);
          setText(score, p ? String(p.score) : '–');
        }
        const seconds = Math.ceil(state.clock);
        const ticks = state.phase === 'ready' ? 3 : state.phase === 'play' && !state.flat ? 5 : 0;
        if (before && seconds <= ticks && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) sounds.play('tick');
        setText(clockLabel, state.phase === 'play' ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : state.phase === 'ready' ? `Ready… ${seconds}` : '');
        clockLabel.hidden = clockLabel.textContent === '';
        clockLabel.classList.toggle('is-low', state.phase === 'play' && seconds <= 10);
        setText(roundLabel, `Round ${state.round} of ${state.rounds}`);
        takePortraits(state);
        showBoard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        music.stop();
        stopTalking();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
