import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { announcementFor, spell } from './announce.ts';
import type { Announcement } from './announce.ts';
import { createControls } from './controls.ts';
import { createCrowd } from './crowd.ts';
import { cuesFor } from './cues.ts';
import { createGorilla } from './gorillaModel.ts';
import { CHECK_SIZE, createCheck, createHeart, createLabel, createPerson, JUMP_SECONDS, sizeLabel } from './models.ts';
import { createMusic, strangeness } from './music.ts';
import { newsFor } from './news.ts';
import { createPeanuts } from './peanuts.ts';
import { HAND, newsPicture, partPicture, posePicture, propPicture, SHOVE } from './pictures.ts';
import { endsByWalking } from './physics.ts';
import { createProp } from './propModels.ts';
import { angleTo, bin, clamp, distance, isAtTrough, middleOf, places, rooms, SEAT_HEIGHT } from './room.ts';
import type { RoomId, Spot } from './room.ts';
import { Self } from './self.ts';
import { createBlob, disposeAll } from './shapes.ts';
import { GORILLA, TICK_MS } from './shared.ts';
import type { Action, GorillaView, PlayerView, PropView, State } from './shared.ts';
import { partsOf, POSES, propsFor, signById } from './signs.ts';
import type { Part, Pose, PropKind, Sign } from './signs.ts';
import { createShop, SHELF } from './shop.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { DAY_LEVELS, GRAB_REACH, KEYS_SLOW, PARTNER_REACH, SHOVE_WAIT, SIGHT_FAR, SIGHT_WIDE, SIGN_SECONDS } from './tuning.ts';
import { createView } from './view.ts';
import { lineFor, REFUND_AFTER, speakerFor } from './visitors.ts';
import type { Mood } from './visitors.ts';
import { createWorld, floorAt } from './world.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** How long a "+1" floats for, in seconds. */
const POINTS_LAST = 1;
/** Your own pose shows straight away. After this long (and the lag), the server's is trusted again. */
const TRUST_POSE_MS = 300;
/** Turn the stick this much from where it was when you struck a pose, and you're off again. */
const TURN_AWAY = Math.cos(Math.PI / 4);
/** How long a prop takes to fly to someone's hand or the floor, in seconds. */
const PROP_FLIES = 0.28;
/** How high the gorilla carries people. */
const CARRY_HEIGHT = 2.5;
/** How long news stays up, in ms, and how often you munch. */
const NEWS_LASTS = 3600;
const MUNCH_EVERY = 460;
/** How long an announcement stays up during the day, in ms. */
const ANNOUNCEMENT_LASTS = 5000;

type Place = Spot & { yaw: number };

const POSE_NAMES: Record<Pose, { button: string; now: string; pad: string }> = {
  sit: { button: 'Sit', now: 'Sit down', pad: 'D-pad ←' },
  jump: { button: 'Jump', now: 'Hold jump', pad: '✕' },
  dance: { button: 'Dance', now: 'Dance', pad: 'D-pad →' },
  wave: { button: 'Wave', now: 'Wave', pad: 'D-pad ↑' },
  lie: { button: 'Lie down', now: 'Lie down', pad: 'D-pad ↓' },
};
const PROP_NAMES: Record<PropKind, string> = {
  lamp: 'a lamp', phone: 'a phone', shoe: 'a shoe', pillow: 'a pillow', toaster: 'a toaster', umbrella: 'an umbrella', banana: 'a banana', duck: 'a rubber duck',
  briefcase: 'a briefcase', stapler: 'a stapler', mug: 'a mug', keyboard: 'a keyboard', tie: 'a tie', donut: 'a donut', clipboard: 'a clipboard', plunger: 'a plunger',
};
/** What the animals say about trouble: someone pulling a face, being told off, or opening the door. */
const GASPS = ['Eww, @ spat it out!', 'Gasp! @ hates it!', 'But @ loves that stuff!'];
const TUTS = ['Naughty @!', 'Ooh, @ is in trouble!', 'Bad human, @!'];
const ESCAPES = ['@ is getting out!', 'Clever @ can do doors!'];

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}
function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
/** Only for our own pictures, never for anything a player typed. */
function setPicture(node: HTMLElement, svg: string) {
  if (node.dataset.picture === svg) return;
  node.dataset.picture = svg;
  node.innerHTML = svg;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;

/** One player's figure, with their name and check mark over their head. */
function createActor(player: Player, seat: number, isMe: boolean, scene: THREE.Scene) {
  const person = createPerson(player.color, seat);
  const label = createLabel(isMe ? 'You' : player.name, player.color);
  const check = createCheck();
  person.group.add(label, check);
  scene.add(person.group);
  let last: Spot | null = null;
  let stride = 0;
  let pace = 0;
  let floor = 0;
  let checkAge = 0;
  let checkSize = 0;
  return {
    label,
    hand: person.hand,
    group: person.group,
    shovedAt: -Infinity,
    /** What's already been shown, so each thing is only shown once. */
    seen: null as { shoves: number; score: number } | null,
    sizes(label_: number, check_: number) {
      sizeLabel(label, label_);
      sizeLabel(person.zzz, label_);
      checkSize = check_;
    },
    show(at: Place, view: PlayerView, pose: Pose | null, holding: boolean, room: RoomId, dt: number, time: number) {
      const moved = last ? distance(at, last) : 0;
      last = { x: at.x, z: at.z };
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 0.8 ? 1 : 0) - pace) * (1 - Math.exp(-14 * dt));
      const { out, eating, face } = view;
      const lift = out === 'carried' ? CARRY_HEIGHT : out === 'chair' ? SEAT_HEIGHT - 0.05 : floorAt(at, room);
      floor += (lift - floor) * (1 - Math.exp(-16 * dt));
      person.group.visible = true;
      person.group.position.set(at.x, floor, at.z);
      person.group.rotation.y = at.yaw;
      const { doing, stunned, safe } = view;
      person.show({
        stride, pace, pose, holding, stunned, safe, doing, eating, face, out, sinceShove: time - this.shovedAt, time, dt,
      }, isMe);
      const top = out === 'carried' ? 0.75 : out === 'chair' || pose === 'sit' ? 1.6 : pose === 'lie' ? 1.05 : pose === 'jump' ? 2.75 : 2.05;
      label.position.y += (top - label.position.y) * (1 - Math.exp(-14 * dt));
      // The check mark pops up over the name.
      checkAge = doing ? checkAge + dt : 0;
      check.visible = doing;
      check.position.y = label.position.y;
      sizeLabel(check, checkSize * (1 + Math.max(0, 0.2 - checkAge) * 2));
    },
    hide() {
      person.group.visible = false;
    },
  };
}

/** Hearts between people doing a sign for two together. */
function createHearts(scene: THREE.Scene, most: number) {
  const hearts = Array.from({ length: most }, () => {
    const heart = createHeart();
    heart.visible = false;
    scene.add(heart);
    return heart;
  });
  return {
    show(couples: readonly (readonly [THREE.Object3D, THREE.Object3D])[], size: number, time: number) {
      hearts.forEach((heart, i) => {
        const couple = couples[i];
        heart.visible = couple !== undefined;
        if (!couple) return;
        heart.position.addVectors(couple[0].position, couple[1].position).multiplyScalar(0.5).y += 1.25;
        sizeLabel(heart, size * (1 + Math.sin(time * 7 + i) * 0.14));
      });
    },
  };
}

/** The props, gliding between the floor and people's hands. */
function createProps(scene: THREE.Scene) {
  interface Drawn { group: THREE.Group; blob: THREE.Mesh; ring: THREE.Mesh; at: THREE.Vector3; from: THREE.Vector3; to: string; age: number }
  const all = new Map<number, Drawn>();
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff04a, transparent: true, depthWrite: false, toneMapped: false });
  const ringShape = new THREE.RingGeometry(0.42, 0.56, 28).rotateX(-Math.PI / 2);
  const goal = new THREE.Vector3();
  const inBin = middleOf(bin);
  return {
    show(props: readonly PropView[], room: RoomId, wanted: readonly PropKind[], handOf: (id: string) => THREE.Object3D | undefined, dt: number, time: number) {
      glow.opacity = 0.65 + Math.sin(time * 6) * 0.3;
      for (const [id, d] of all) {
        if (props.some((p) => p.id === id)) continue;
        scene.remove(d.group, d.blob, d.ring);
        disposeAll(d.group);
        disposeAll(d.blob);
        all.delete(id);
      }
      let piled = 0;
      for (const p of props) {
        const hand = p.by === null ? undefined : handOf(p.by);
        const wantedNow = wanted.includes(p.kind);
        if (hand) hand.getWorldPosition(goal).y -= 0.32;
        else if (p.binned) {
          // Sticking out of the top of the bin, in a heap.
          const turn = piled * 2.4;
          const out = piled === 0 ? 0 : 0.2;
          goal.set(inBin.x + Math.sin(turn) * out, 0.42 + Math.floor(piled / 3) * 0.3, inBin.z + Math.cos(turn) * out);
          piled++;
        } else goal.set(p.x, floorAt(p, room), p.z);
        let d = all.get(p.id);
        if (!d) {
          // New ones drop in from above.
          const from = goal.clone().setY(goal.y + 4);
          d = { group: createProp(p.kind), blob: createBlob(0.36), ring: new THREE.Mesh(ringShape, glow), at: from.clone(), from, to: '', age: 0 };
          d.ring.renderOrder = 3;
          scene.add(d.group, d.blob, d.ring);
          all.set(p.id, d);
        }
        const to = p.by ?? (p.binned ? 'bin' : `${p.x} ${p.z}`);
        if (to !== d.to) {
          d.to = to;
          d.from.copy(d.at);
          d.age = 0;
        }
        d.age += dt;
        const t = Math.min(1, d.age / PROP_FLIES);
        d.at.lerpVectors(d.from, goal, t);
        if (t < 1 && !hand) d.at.y += Math.sin(Math.PI * t) * 0.6;
        const bob = wantedNow && !hand && t >= 1 ? Math.abs(Math.sin(time * 4 + p.id)) * 0.16 : 0;
        d.group.position.set(d.at.x, d.at.y + bob, d.at.z);
        d.group.rotation.y = hand ? 0 : Math.sin(p.id * 2.3) * 0.5;
        d.group.scale.setScalar(hand ? 0.85 : p.binned ? 0.8 : 1);
        d.blob.visible = !hand && !p.binned;
        d.blob.position.set(d.at.x, floorAt(d.at, room) + 0.028, d.at.z);
        d.ring.visible = wantedNow && !hand;
        // Round the whole bin, if that's where it is.
        d.ring.position.set(d.at.x, (p.binned ? 0 : floorAt(d.at, room)) + 0.05, d.at.z);
        d.ring.scale.setScalar(p.binned ? 1.3 : 1);
        if (p.binned) d.ring.position.set(inBin.x, 0.05, inBin.z);
      }
    },
    dispose() {
      ringShape.dispose();
      glow.dispose();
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

    const wrap = el('rz', root);
    renderer.domElement.className = 'rz-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    const view = createView();
    const { camera } = view;
    const world = createWorld(scene);
    const crowd = createCrowd(scene);
    const props = createProps(scene);
    const peanuts = createPeanuts(scene);
    const gorilla = createGorilla(scene);
    const hearts = createHearts(scene, Math.floor(players.length / 2));
    const shop = createShop();
    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i, p.id === me, scene)]));
    /** How big names are, as three.js measures it. */
    let nameSize = 0;
    /** The "+1"s and "-3"s floating up from people. */
    let points: { label: THREE.Sprite; age: number }[] = [];

    // --- Words and buttons on top. style.css lays them out, and says which part of the screen the room and the crowd get. ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const layout = el('rz-layout', wrap);
    const chipList = el('rz-chips', layout);
    const chips = new Map(players.map((p) => {
      const chip = el(`rz-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('rz-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('rz-chip-score', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('rz-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      const keys = el('rz-chip-keys', chip, 'span');
      setPicture(keys, newsPicture('keys'));
      keys.hidden = true;
      return [p.id, { chip, score, talk, keys }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });

    const board = el('rz-sign', layout);
    const signCard = el('rz-sign-card', board);
    const signPictures = el('rz-sign-pictures', signCard);
    const signWords = el('rz-sign-words', signCard);
    const signText = el('rz-sign-text', signWords);
    signText.setAttribute('role', 'status');
    const signHint = el('rz-sign-hint', signWords);
    const signTime = el('rz-sign-time', signCard);
    // It swaps signs, now and then.
    const monkey = el('rz-monkey', board);
    monkey.setAttribute('aria-hidden', 'true');
    setPicture(monkey, newsPicture('monkey'));

    const side = el('rz-side', layout);
    const clockLabel = el('rz-clock', side);
    const dayLabel = el('rz-day', side);

    const roomArea = el('rz-room', layout);
    const crowdArea = el('rz-crowd', layout);
    const news = el('rz-news', layout);
    news.setAttribute('role', 'status');
    const newsPic = el('rz-news-picture', news, 'span');
    const newsText = el('rz-news-text', news, 'span');
    news.hidden = true;
    /** The loudspeaker's speech bubble: the animals' own words, and what they mean. */
    function createBubble(parent: HTMLElement) {
      const bubble = el('rz-speaker', parent);
      setPicture(el('rz-speaker-picture', bubble, 'span'), newsPicture('speaker'));
      const words = el('rz-speaker-words', bubble, 'span');
      const noises = el('rz-speaker-noises', words, 'span');
      noises.setAttribute('aria-hidden', 'true');
      const means = el('rz-speaker-means', words, 'span');
      bubble.hidden = true;
      return (said: Announcement | null) => {
        bubble.hidden = said === null;
        if (!said) return;
        setText(noises, spell(said.noises));
        setText(means, said.means);
      };
    }
    const speakerArea = el('rz-speaker-area', layout);
    speakerArea.setAttribute('role', 'status');
    const announceOver = createBubble(speakerArea);
    const says = el('rz-says', wrap);
    says.setAttribute('aria-hidden', 'true');
    says.hidden = true;

    /** Acts on touch, not on release, and leaves the keyboard with the game. */
    function button(className: string, parent: HTMLElement, name: string, key: string, onPress: () => void) {
      const node = el(`rz-button ${className}`, parent, 'button') as HTMLButtonElement;
      const picture = el('rz-picture', node, 'span');
      const label = el('rz-label', node, 'span');
      label.textContent = name;
      el('rz-key', node, 'span').textContent = key;
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (e.button === 0) onPress();
      });
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('contextmenu', (e) => e.preventDefault());
      node.addEventListener('click', (e) => { if (e.detail === 0) onPress(); });
      return { node, picture, label };
    }
    const poseList = el('rz-poses', layout);
    const poseButtons = POSES.map((pose, i) => {
      const b = button('rz-pose', poseList, POSE_NAMES[pose].button, String(i + 1), () => strike(pose));
      setPicture(b.picture, posePicture(pose));
      if (pose === 'jump') {
        // Jumping lasts as long as it's held.
        b.node.addEventListener('pointerdown', (e) => {
          controls.touchJump(true);
          b.node.setPointerCapture(e.pointerId);
        });
        for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.node.addEventListener(end, () => controls.touchJump(false));
      }
      return { pose, ...b };
    });
    const actList = el('rz-acts', layout);
    const grabButton = button('rz-grab', actList, 'Grab', 'E', askGrab);
    // Holding it down is for eating.
    grabButton.node.addEventListener('pointerdown', (e) => {
      controls.touchGrab(true);
      grabButton.node.setPointerCapture(e.pointerId);
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) grabButton.node.addEventListener(end, () => controls.touchGrab(false));
    const shoveButton = button('rz-shove', actList, 'Shove', 'F', askShove);
    setPicture(shoveButton.picture, SHOVE);

    const banner = el('rz-banner', wrap);
    const announceDay = createBubble(banner);
    const bannerTitle = el('rz-banner-title', banner);
    const bannerNote = el('rz-banner-note', banner);
    const scores = el('rz-board', wrap);
    const announceEnd = createBubble(scores);
    const boardTitle = el('rz-board-title', scores);
    const boardMain = el('rz-board-main', scores);
    const shopFront = el('rz-shop', boardMain);
    el('rz-shop-sign', shopFront).textContent = 'Gift shop';
    const shelf = el('rz-shop-shelf', shopFront);
    const shopNote = el('rz-shop-note', shopFront);
    shopFront.hidden = true;
    const boardScores = el('rz-board-scores', boardMain);
    const boardNote = el('rz-board-note', boardScores);
    const boardList = el('rz-board-list', boardScores, 'ol');

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown: Place = { x: 0, z: 0, yaw: 0 };
    let slack: Place = { x: 0, z: 0, yaw: 0 };

    const mine = () => latest?.players.find((p) => p.id === me);
    const canAct = () => latest?.phase === 'play' && !!self && !mine()?.stunned && !mine()?.out;
    /** Whether you're eating, shown as soon as you hold Grab. */
    const isEating = () => canAct() && !!latest?.feeding?.ready && controls.grab && !mine()?.face && !!self && isAtTrough(self.body);

    // --- Your own poses and shoves, shown straight away ---

    let pose: Pose | null = null;
    let poseAt = -Infinity;
    /** Where the stick pointed when you struck a pose. You stay put until you let go of it or turn it. */
    let ignoring: [number, number] | null = null;
    let shoveReadyAt = 0;

    function strike(next: Pose | null) {
      if (!canAct() || isEating()) return;
      const now = performance.now();
      if (next === 'jump' && pose === 'jump') return;
      pose = next;
      poseAt = now;
      if (endsByWalking(next)) {
        const { stick } = controls;
        ignoring = stick[0] || stick[1] ? stick : null;
        sent = [0, 0];
      }
      send({ pose: next });
    }
    function askGrab() {
      if (canAct()) send({ grab: true });
    }
    function askShove() {
      const now = performance.now();
      if (!canAct()) return;
      send({ shove: true });
      if (now < shoveReadyAt) return;
      shoveReadyAt = now + SHOVE_WAIT * 1000;
      sounds.play('shove');
      const actor = actors.get(me);
      if (actor) actor.shovedAt = now / 1000;
      if (endsByWalking(pose)) {
        pose = null;
        poseAt = now;
      }
    }

    const controls = createControls(wrap, el('rz-stick', wrap), { onGrab: askGrab, onShove: askShove, onPose: strike });

    /** Which way to walk: where the controls point, unless they've been held since before a pose. */
    function wantedMove(): [number, number] {
      if (!canAct() || isEating()) return [0, 0];
      const { stick } = controls;
      const push = Math.hypot(...stick);
      if (ignoring) {
        const same = push > 0 && (stick[0] * ignoring[0] + stick[1] * ignoring[1]) / (push * Math.hypot(...ignoring)) > TURN_AWAY;
        if (same) return [0, 0];
        ignoring = null;
      }
      return view.ground(stick);
    }

    /** Keeps your own pose up to date: walking ends most, and jumping lasts while it's held. */
    function updatePose(move: [number, number], p: PlayerView, now: number) {
      if (p.stunned || p.out || p.eating || latest?.phase !== 'play') {
        pose = null;
        poseAt = -Infinity;
        ignoring = null;
        return;
      }
      if ((move[0] || move[1]) && endsByWalking(pose)) {
        pose = null;
        poseAt = now;
      }
      // Even a tap finishes the hop it started.
      if (pose === 'jump' && !controls.jump && now - poseAt >= JUMP_SECONDS * 1000) strike(null);
      if (now - poseAt > TRUST_POSE_MS + lag) {
        pose = p.pose;
        // Still holding it after a shove, or once you've stopped walking about in another pose.
        if (pose === null && controls.jump) strike('jump');
      }
    }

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

    /** Whether the server thinks Grab's held down. It only needs to know at feeding time. */
    let sentHold = false;
    function sendHold() {
      const isHeld = controls.grab && latest?.phase === 'play' && latest.feeding !== null;
      if (isHeld === sentHold) return;
      sentHold = isHeld;
      send({ hold: isHeld });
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
      // A new day is a sudden jump that a straight line would overshoot.
      const t = distance(a, b) < 2 ? moment.t : 1;
      return {
        at: { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t) },
        /** The last state they'd got to. */
        view: moment.t >= 1 ? b : a,
      };
    }

    /** The gorilla, at that moment. */
    function gorillaAt(moment: ReturnType<typeof around>): GorillaView | null {
      const b = moment.b.gorilla;
      const a = moment.a.gorilla ?? b;
      if (!a || !b) return null;
      const { t } = moment;
      return { does: moment.t >= 1 ? b.does : a.does, x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t), look: mixAngle(a.look, b.look, t) };
    }

    // --- Things floating up ---

    function floatUp(text: string, color: string, at: Spot, room: RoomId) {
      const label = createLabel(text, color);
      label.position.set(at.x, 2.5 + floorAt(at, room), at.z);
      scene.add(label);
      points.push({ label, age: 0 });
    }
    function movePoints(dt: number) {
      points = points.filter((p) => {
        p.age += dt;
        p.label.position.y += dt * 1.3;
        sizeLabel(p.label, nameSize * 1.3 * (1 + Math.max(0, 0.2 - p.age) * 3));
        p.label.material.opacity = clamp((POINTS_LAST - p.age) * 3, 0, 1);
        if (p.age < POINTS_LAST) return true;
        scene.remove(p.label);
        p.label.material.map?.dispose();
        p.label.material.dispose();
        return false;
      });
    }

    // --- The animals ---

    /** When they next say something, and when they stop, in ms. */
    let speakAt = 0;
    let hushAt = 0;
    const head = new THREE.Vector3();
    /** Who they're watching: someone doing it, the best of them first. */
    let star: string | null = null;
    /** Since when nobody's been doing the sign, in ms, or null. */
    let idleSince: number | null = null;
    let wantsRefund = false;

    function updateCrowd(state: State, dt: number, now: number) {
      const doing = state.phase === 'play' ? state.players.filter((p) => p.doing) : [];
      if (!doing.some((p) => p.id === star)) star = [...doing].sort((a, b) => b.firsts - a.firsts || b.score - a.score)[0]?.id ?? null;
      if (state.phase === 'over') star = state.winners[0] ?? null;
      const actor = star === null ? undefined : actors.get(star);
      let lookAt: number | null = null;
      if (actor) lookAt = ((head.copy(actor.group.position).project(camera).x + 1) / 2) * wrap.clientWidth;
      idleSince = state.phase === 'play' && state.sign && doing.length === 0 ? idleSince ?? now : null;
      const refund = idleSince !== null && now - idleSince >= REFUND_AFTER * 1000;
      crowd.show(lookAt, star === null ? 0.05 : Math.min(1, 0.55 + doing.length * 0.15), refund, dt, now / 1000);
      // The penguins speak up the moment they've had enough.
      const isFedUp = refund && !wantsRefund;
      wantsRefund = refund;
      if (isFedUp) sounds.play('refund');

      if (now > hushAt) says.hidden = true;
      if ((now < speakAt && !shock && !isFedUp) || state.phase === 'scores') return;
      if (speakAt > 0) {
        const cheering = star !== null || shock !== null;
        const who = infoOf.get(shock?.who ?? star ?? '')?.name ?? '';
        const mood: Mood = refund ? 'refund' : star === null ? 'bored' : 'happy';
        const { here } = crowd;
        const speaker = here[speakerFor(here.map((h) => h.animal), shock ? 'happy' : mood)]!;
        const line = shock ? shock.lines[Math.floor(Math.random() * shock.lines.length)]!.replace('@', () => who) : lineFor(speaker.animal, mood, who);
        setText(says, line);
        says.hidden = false;
        const box = crowdArea.getBoundingClientRect();
        const frame = wrap.getBoundingClientRect();
        const half = says.offsetWidth / 2 + 4;
        const x = clamp(speaker.x, box.left - frame.left + half, box.right - frame.left - half);
        // Over the animals themselves, never over the players.
        says.style.left = `${x}px`;
        says.style.top = `${box.bottom - frame.top}px`;
        hushAt = now + 2600;
        if (!cheering && !refund && state.phase === 'play') sounds.play('mutter');
      }
      shock = null;
      speakAt = now + 4500 + Math.random() * 3500;
    }

    /** Something that sets the animals talking straight away. */
    let shock: { lines: string[]; who: string } | null = null;
    /** When the door was last opened, in seconds. */
    let escapedAt = -Infinity;
    function noticeTrouble(before: State, after: State, now: number) {
      for (const p of after.players) {
        const old = before.players.find((q) => q.id === p.id);
        if (!old) continue;
        if (p.faces > old.faces) shock = { lines: GASPS, who: p.id };
        if (p.timeouts > old.timeouts) shock = { lines: TUTS, who: p.id };
        if (p.escapes > old.escapes) {
          shock = { lines: ESCAPES, who: p.id };
          escapedAt = now / 1000;
        }
      }
      const item = newsFor(before, after, me, nameOf);
      if (!item) return;
      setPicture(newsPic, newsPicture(item.picture));
      setText(newsText, item.text);
      news.classList.toggle('is-yours', item.isYours);
      news.hidden = false;
      // Starts its little jump again.
      news.style.animation = 'none';
      void news.offsetWidth;
      news.style.animation = '';
      newsUntil = now + NEWS_LASTS;
    }
    let newsUntil = 0;

    // --- The loudspeaker ---

    let announcedUntil = 0;
    function announce(before: State | null, after: State, now: number) {
      const said = announcementFor(before, after);
      if (after.phase !== before?.phase) for (const show of [announceDay, announceOver, announceEnd]) show(null);
      if (!said) return;
      const show = after.phase === 'ready' ? announceDay : after.phase === 'play' ? announceOver : announceEnd;
      show(said);
      announcedUntil = now + ANNOUNCEMENT_LASTS;
      // At the end, the tune comes first.
      sounds.announce(said.noises, after.phase === 'over' ? 2.2 : after.phase === 'scores' ? 0.9 : 0);
    }

    // --- Every frame ---

    let munchAt = 0;
    const overHead = new THREE.Vector3();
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

      const eating = isEating();
      sendHold();
      if (eating) {
        pose = null;
        if (now >= munchAt) {
          munchAt = now + MUNCH_EVERY;
          sounds.play('munch');
        }
      }
      if (now > newsUntil || state.phase !== 'play') news.hidden = true;
      // Trouble matters more than announcements.
      speakerArea.hidden = !news.hidden || now > announcedUntil;
      music.update(state.phase === 'ready' || state.phase === 'play', strangeness(state.day, state.days), state.room);
      const move = wantedMove();
      updatePose(move, me_, now);
      sendMove(move, now);
      if (self && state.phase === 'play') {
        // Catch up in small steps, so a slow device still bumps into the same furniture.
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(move, Math.min(0.05, left), now, pose, rooms[state.room], state.keys?.by === me ? KEYS_SLOW : 1);
      }
      const target = self ? self.body : me_;
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = { x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw };

      const holders = new Set(state.props.map((p) => p.by));
      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        if (!p) {
          actor.hide();
          continue;
        }
        const isMe = id === me;
        // While the gorilla has you, you're drawn where he takes you, like anyone else.
        const friend = isMe && !p.out ? null : friendAt(id, moment, p);
        const at = friend?.at ?? shown;
        if (isMe) shown = at;
        const as = friend?.view ?? p;
        if (actor.seen) {
          if (!isMe && as.shoves > actor.seen.shoves) actor.shovedAt = time;
          const gained = as.score - actor.seen.score;
          if (gained < 0) floatUp(`${gained}`, '#ff8d7a', at, state.room);
          else if (gained > 0 && isMe) floatUp(`+${gained}`, '#ffe14d', at, state.room);
        }
        actor.seen = { shoves: as.shoves, score: as.score };
        actor.show(at, isMe && !p.out ? { ...as, eating } : as, isMe ? pose : as.pose, holders.has(id), state.room, dt, time);
        actor.group.updateMatrixWorld(true);
      }

      hearts.show(state.players.flatMap((p) => {
        const [one, two] = [actors.get(p.id), p.partner === null ? undefined : actors.get(p.partner)];
        return one && two && p.id < p.partner! ? [[one.group, two.group] as const] : [];
      }), nameSize * 1.5, time);

      const sign = state.sign ? signById(state.sign.id) : undefined;
      const keeper = gorillaAt(moment);
      if (keeper) {
        const inSight = state.players.filter((p) => !p.out && distance(p, keeper) <= SIGHT_FAR
          && Math.abs(angleTo(keeper.look, Math.atan2(p.x - keeper.x, p.z - keeper.z))) <= SIGHT_WIDE);
        const target = inSight.length > 0 ? inSight.reduce((a, b) => (distance(b, keeper) < distance(a, keeper) ? b : a)) : null;
        gorilla.show({ at: keeper, does: keeper.does, target, seesMe: me_.watched, hasKeys: state.keys === null, dt, time });
        gorilla.group.updateMatrixWorld(true);
      } else gorilla.hide();
      props.show(state.props, state.room, sign ? propsFor(sign) : [], (id) => {
        if (id === GORILLA) return gorilla.group.visible ? gorilla.hand : undefined;
        const actor = actors.get(id);
        return actor?.group.visible ? actor.hand : undefined;
      }, dt, time);
      // Several often land together, and one tap is enough.
      if (peanuts.show(state.peanuts, state.room, playback(now)) > 0) sounds.play('land');
      world.show(state, sign, time - escapedAt, dt, time);
      const keeperOfKeys = state.keys?.by ? actors.get(state.keys.by) : undefined;
      if (keeperOfKeys) overHead.copy(keeperOfKeys.group.position).y += keeperOfKeys.label.position.y + 0.55;
      world.showKeys(state.keys, keeperOfKeys ? overHead : null, state.keys ? floorAt(state.keys, state.room) : 0, dt, time);
      updateCrowd(state, dt, now);
      movePoints(dt);
      updateSign(state, sign, me_);
      updateButtons(state, sign, me_, now);
      if (state.phase === 'over') shop.draw(renderer, time);
      renderer.render(scene, camera);
    });

    // --- Fitting the screen ---

    function resize() {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      const frameBox = wrap.getBoundingClientRect();
      const rect = (node: HTMLElement) => {
        const b = node.getBoundingClientRect();
        return { x: b.left - frameBox.left, y: b.top - frameBox.top, width: b.width, height: b.height };
      };
      const room = rect(roomArea);
      view.fit(width, height, room);
      crowd.fit(view, width, height, rect(crowdArea));
      const small = clamp(Math.min(room.width, room.height * 1.5) / 28, 15, 24);
      nameSize = view.label(small, height);
      for (const actor of actors.values()) actor.sizes(nameSize, view.label(small * CHECK_SIZE, height));
    }
    // The room and crowd only change size with the screen, so the camera never moves because a score got longer.
    const resizer = new ResizeObserver(resize);
    for (const node of [wrap, roomArea, crowdArea]) resizer.observe(node);

    // --- Words ---

    let signShown: string | null = null;
    function updateSign(state: State, sign: Sign | undefined, p: PlayerView) {
      const key = sign?.id ?? (state.feeding ? 'food' : '');
      const parts = sign ? partsOf(sign, { ...p, pose }, state.props, rooms[state.room]) : [];
      if (key !== signShown) {
        signShown = key;
        signPictures.replaceChildren(...parts.map((part) => {
          const tile = document.createElement('span');
          tile.className = 'rz-tile';
          tile.innerHTML = partPicture(part);
          return tile;
        }));
        if (state.feeding) {
          const tile = el('rz-tile', signPictures, 'span');
          setPicture(tile, newsPicture('trough'));
        }
        setText(signText, sign?.text ?? '');
        signCard.classList.toggle('is-blank', !sign && !state.feeding);
        // Starts the flip again.
        signCard.classList.remove('is-flipping');
        void signCard.offsetWidth;
        signCard.classList.add('is-flipping');
      }
      monkey.classList.toggle('is-peeking', state.peek);
      if (state.feeding) {
        setText(signText, 'Feeding time! Humans love this stuff.');
        setText(signHint, dinnerHint(state.feeding.ready, p));
        signPictures.firstElementChild?.classList.toggle('is-ok', p.eating);
        signCard.classList.toggle('is-doing', p.eating);
        signTime.style.scale = `${clamp(state.feeding.left / SIGN_SECONDS, 0, 1)} 1`;
        return;
      }
      if (!sign || !state.sign) {
        setText(signText, state.phase === 'play' ? 'The animals are writing a new sign…' : 'What do humans do?');
        setText(signHint, state.phase === 'play' ? 'Get ready!' : '');
        signCard.classList.remove('is-doing');
        signTime.style.scale = '0 1';
        return;
      }
      parts.forEach((part, i) => signPictures.children[i]?.classList.toggle('is-ok', part.ok));
      signCard.classList.toggle('is-doing', p.doing);
      signTime.style.scale = `${clamp(state.sign.left / SIGN_SECONDS, 0, 1)} 1`;
      setText(signHint, hintFor(sign, parts, p, state));
    }

    /** What to say to someone who can't do anything just now. */
    function stuckHint(p: PlayerView): string | null {
      if (p.out === 'chair') return `Time out! ${Math.ceil(p.outLeft)}…`;
      if (p.out) return 'Uh-oh! He saw that shove!';
      return p.stunned ? 'Oof!' : null;
    }

    function dinnerHint(isReady: boolean, p: PlayerView): string {
      const stuck = stuckHint(p);
      if (stuck) return stuck;
      if (p.face) return 'Bleugh! Pretend you love it!';
      if (!isAtTrough(shown)) return 'Get to the trough!';
      if (!isReady) return 'Here it comes…';
      return p.eating ? 'Yum yum! Don’t stop!' : `Hold Grab to eat! ${controls.pad ? '(□)' : touch ? '' : '(E)'}`;
    }

    /** The next thing to do, in a few words. */
    function hintFor(sign: Sign, parts: Part[], p: PlayerView, state: State): string {
      const stuck = stuckHint(p);
      if (stuck) return stuck;
      let next = parts.find((part) => !part.ok);
      if (sign.partner && !next) {
        if (!p.doing) return 'Hold it…';
        return p.partner === null ? 'That’ll do! A partner earns more.' : `You and ${nameOf(p.partner)}! Keep it up!`;
      }
      if (next?.need === 'partner') {
        const close = state.players.some((o) => o.id !== me && !o.out && o.partner === null && distance(o, shown) <= PARTNER_REACH);
        const posing = parts.every((part) => part.ok || part.need === 'partner');
        if (!close) return `Find a partner! Or ${places[rooms[state.room].standIn].name} will do.`;
        if (posing) return 'Now get them to join in!';
        // Someone's right there, so all that's missing is the pose.
        next = parts.find((part) => part.need === 'pose');
      }
      if (!next) return p.doing ? 'That’s it! Keep it up!' : 'Hold it…';
      if (next.need === 'hold') {
        const free = state.props.filter((prop) => prop.kind === next.what && prop.by === null);
        if (free.length > 0) return `Grab ${PROP_NAMES[next.what]}${free.every((prop) => prop.binned) ? ' from the bin' : ''}!`;
        return state.props.some((prop) => prop.kind === next.what && prop.by === GORILLA) ? 'The gorilla has it!' : 'All taken! Shove someone!';
      }
      if (next.need === 'near') return `Go and find ${PROP_NAMES[next.what]}!`;
      if (next.need === 'place') return `Go to ${places[next.what].name}!`;
      if (next.need !== 'pose') return '';
      const { now, pad } = POSE_NAMES[next.what];
      return `${now}! ${controls.pad ? `(${pad})` : touch ? '' : `(${POSES.indexOf(next.what) + 1})`}`;
    }

    function updateButtons(state: State, sign: Sign | undefined, p: PlayerView, now: number) {
      const off = state.phase !== 'play';
      for (const { pose: which, node } of poseButtons) {
        node.disabled = off;
        node.classList.toggle('is-on', pose === which);
        node.classList.toggle('is-wanted', sign?.pose === which && pose !== which);
      }
      const held = state.props.find((prop) => prop.by === me);
      const near = held ? undefined : state.props.filter((prop) => prop.by === null && distance(prop, shown) <= GRAB_REACH)[0];
      const dinner = state.feeding !== null && isAtTrough(shown);
      setPicture(grabButton.picture, dinner ? newsPicture('trough') : held ? propPicture(held.kind) : HAND);
      setText(grabButton.label, dinner ? 'Eat (hold)' : held ? 'Put down' : 'Grab');
      grabButton.node.disabled = off;
      grabButton.node.classList.toggle('is-wanted', dinner ? !p.eating : near !== undefined);
      grabButton.node.classList.toggle('is-on', dinner && p.eating);
      // He's looking right at you.
      setText(shoveButton.label, p.watched ? 'He sees!' : 'Shove');
      shoveButton.node.classList.toggle('is-watched', p.watched);
      shoveButton.node.disabled = off;
      shoveButton.node.style.setProperty('--wait', String(p.stunned ? 1 : clamp((shoveReadyAt - now) / (SHOVE_WAIT * 1000), 0, 1)));
    }

    function showBanner(state: State) {
      banner.hidden = state.phase !== 'ready';
      if (banner.hidden) return;
      setText(bannerTitle, `Day ${state.day} of ${state.days}`);
      const how = controls.pad
        ? 'Left stick moves, □ grabs, R2 shoves. The D-pad and ✕ do poses.'
        : touch ? 'Drag on the left to move. Tap the pictures to pose.' : 'WASD or arrows move, E grabs, F shoves, and 1 to 5 do poses.';
      setText(bannerNote, state.day === 1
        ? `The zoo is open! Do what the sign says, first, and the animals throw you peanuts.\n${how}`
        : state.day === state.days ? 'It’s the last day! Some signs need a partner, and the gorilla’s careless with his keys…'
        : DAY_LEVELS[state.days]?.[state.day - 1] === 3 ? 'The signs are very strange now, and some need a partner! There’s feeding time later, too.'
        : 'The signs are getting stranger, and there’s feeding time later: hold Grab at the trough to eat!');
    }

    function showBoard(state: State) {
      scores.hidden = state.phase !== 'scores' && state.phase !== 'over';
      if (scores.hidden) return;
      if (state.phase === 'over') {
        const names = state.winners.map(nameOf);
        setText(boardTitle, state.winners.includes(me)
          ? (names.length > 1 ? 'You tied for the win!' : 'You win!')
          : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} tie!` : `${names[0] ?? 'Nobody'} wins!`);
        setText(boardNote, 'Peanuts in the end');
      } else {
        setText(boardTitle, 'The zoo is closed for the night!');
        setText(boardNote, `Peanuts after day ${state.day} of ${state.days}`);
      }
      if (state.phase === 'over') openShop(state);
      const rows = [...state.players].sort((a, b) => b.score - a.score);
      const key = rows.map((r) => `${r.id}:${r.score}:${r.today}`).join('|');
      if (boardList.dataset.rows === key) return;
      boardList.dataset.rows = key;
      boardList.replaceChildren(...rows.map((r) => {
        const li = document.createElement('li');
        li.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        if (r.id === me) li.className = 'is-me';
        el('rz-row-name', li, 'span').textContent = nameOf(r.id);
        el('rz-row-today', li, 'span').textContent = r.today > 0 ? `+${r.today}` : '';
        el('rz-row-score', li, 'span').textContent = String(r.score);
        return li;
      }));
    }

    /** Toys of the winners, fresh in. Yours comes first, if you're one of them. */
    let stocked: string | null = null;
    function openShop(state: State) {
      const key = state.winners.join();
      if (stocked === key) return;
      stocked = key;
      const winners = [...state.winners].sort((a, b) => Number(b === me) - Number(a === me)).flatMap((id) => {
        const player = infoOf.get(id);
        return player ? [{ player, seat: players.indexOf(player) }] : [];
      });
      shopFront.hidden = winners.length === 0;
      const pictures = shop.stock(winners);
      shelf.replaceChildren(...pictures.map((picture, i) => {
        const { player } = winners[i]!;
        const toy = document.createElement('div');
        toy.className = 'rz-toy';
        toy.style.setProperty('--player', player.color);
        toy.append(picture);
        el('rz-toy-name', toy).textContent = player.name;
        el('rz-toy-price', toy).textContent = `${state.players.find((p) => p.id === player.id)?.score ?? 0} 🥜`;
        return toy;
      }));
      const more = winners.length - SHELF;
      setText(shopNote, more > 0 ? `And ${more} more out back!` : winners.length > 1 ? 'New! Collect the set!' : 'New! Wind it up and it waves!');
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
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
        if (before) {
          for (const cue of cuesFor(before, state, me)) sounds.play(cue);
          noticeTrouble(before, state, now);
        }
        announce(before, state, now);

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          if (!self || state.phase !== 'play' || before?.phase !== 'play') {
            // Placed by the server, at the start of a day.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, z: 0, yaw: 0 };
            shoveReadyAt = 0;
            sent = [0, 0];
          } else if (me_.out || before.players.find((p) => p.id === me)?.out) {
            // The gorilla decides where you go. Hop from there to where he lets you out.
            self.reset(me_);
            slack = { x: shown.x - me_.x, z: shown.z - me_.z, yaw: angleTo(me_.yaw, shown.yaw) };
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

        const best = Math.max(1, ...state.players.map((p) => p.score));
        for (const [id, { chip, score, keys }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-best', p?.score === best);
          chip.classList.toggle('is-doing', p?.doing === true);
          keys.hidden = state.keys?.by !== id;
          setText(score, p ? String(p.score) : '–');
        }
        const seconds = Math.ceil(state.clock);
        const counting = state.phase === 'ready' ? seconds <= 3 : state.phase === 'play' && seconds <= 5;
        if (before && counting && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) sounds.play('tick');
        const left = state.phase === 'play' ? seconds : 0;
        clockLabel.classList.toggle('is-low', state.phase === 'play' && seconds <= 10);
        setText(clockLabel, state.phase === 'ready' ? 'Ready…' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
        setText(dayLabel, `Day ${state.day} of ${state.days}`);
        showBanner(state);
        showBoard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        music.stop();
        shop.empty();
        world.dispose();
        props.dispose();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
