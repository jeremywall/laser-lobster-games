import * as THREE from 'three';
import type { ClientContext } from '@lobster/game-sdk';
import { ITEMS, THEME_NAMES } from './items.ts';
import type { ThemeId } from './items.ts';
import { createMusic } from './music.ts';
import type { Band } from './music.ts';
import { Paints } from './paint.ts';
import type { PartId } from './parts.ts';
import { createPictures } from './pictures.ts';
import type { Action } from './shared.ts';
import { createSounds } from './sounds.ts';
import { createStage, FRONT_Z } from './stage.ts';
import { FLASH_GAP_MS, ROUNDS } from './tuning.ts';

/**
 * What both modes' screens share: the stage and its camera, the words along the top, everyone's
 * names, and the card that starts a round. `mystery.ts` and `contestScreen.ts` add the rest.
 */

const LENS = 32;

export function el<K extends keyof HTMLElementTagNameMap = 'div'>(className: string, parent: HTMLElement, tag?: K): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag ?? 'div') as HTMLElementTagNameMap[K];
  node.className = className;
  parent.append(node);
  return node;
}
export function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** What the camera must fit in, round what. */
export interface Shot { needW: number; needH: number; x: number; y: number }

/** What's in the way of the cats. */
export interface Covers {
  /** Down the right on a wide screen, and otherwise along the bottom. */
  beside: HTMLElement[];
  /** Always along the bottom. */
  below: HTMLElement[];
  /** Whether the words at the top are there: on a wide screen they're only in the corner. */
  words: boolean;
  /** Leaves room for the bar at the top of a wide screen. */
  bar: boolean;
}

export type Studio = ReturnType<typeof createStudio>;

export function createStudio({ root, me, players, voice, audio }: ClientContext<Action>) {
  // First, because it throws if this device can't do 3D.
  // Chromebooks and 2-core laptops start with fewer pixels, no edge smoothing and a smaller crowd.
  const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
  let sharpness = Math.min(modest ? 1 : 2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(sharpness);

  const wrap = el('kc', root);
  renderer.domElement.className = 'kc-canvas';
  wrap.append(renderer.domElement);

  const paints = new Paints();
  const pictures = createPictures(paints);
  const stage = createStage(modest);
  const camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 60);

  const sounds = createSounds(audio());
  const music = createMusic(audio());
  let band: Band | null = null;
  /** How many photos the crowd takes a second. */
  let photos = 0;
  let photoAt = 0;
  /** Moments in this phase that have already had their sound. */
  const had = new Set<string>();
  let ticked = 0;

  const infoOf = new Map(players.map((p) => [p.id, p]));
  const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');
  const colorOf = (id: string) => infoOf.get(id)?.color ?? '#ffffff';

  const badgeMaps: THREE.Texture[] = [];
  /** A ring, or a disc with something written on it. The caller frees the material. */
  function badge(color: string, text: string): THREE.SpriteMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const g = canvas.getContext('2d')!;
    g.scale(2, 2);
    g.beginPath();
    g.arc(48, 48, 42, 0, Math.PI * 2);
    g.fillStyle = '#3a1458';
    if (text) g.fill();
    g.lineWidth = 8;
    g.strokeStyle = color;
    g.stroke();
    g.fillStyle = '#fff';
    g.font = '800 58px "Lilita One", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 48, 52);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    badgeMaps.push(map);
    return new THREE.SpriteMaterial({ map, depthTest: false, transparent: true });
  }

  /** Glows round the part you're dressing. */
  const here = new THREE.Sprite(badge('#ffc933', ''));
  here.renderOrder = 4;
  here.visible = false;
  stage.scene.add(here);

  // --- Words on top ---

  /** The top left: everything in a column, so a long clue pushes the rest down. */
  const info = el('kc-info', wrap);
  const top = el('kc-top', info);
  const themeChip = el('kc-theme', top);
  const roundChip = el('kc-round', top);
  const totalChip = el('kc-total', top);
  const clock = el('kc-clock', top);
  const clue = el('kc-clue', info);
  clue.setAttribute('role', 'status');

  const team = el('kc-team', info);
  const chips = new Map(players.map((p) => {
    const chip = el(`kc-chip${p.id === me ? ' is-me' : ''}`, team);
    chip.style.setProperty('--player', p.color);
    const icon = el('kc-icon', chip, 'span');
    el('kc-name', chip, 'span').textContent = nameOf(p.id);
    const done = el('kc-check', chip, 'span');
    done.textContent = '✔';
    done.setAttribute('aria-label', 'Done');
    const talk = el('kc-talk', chip, 'span');
    talk.textContent = '🗣️';
    talk.setAttribute('role', 'img');
    talk.setAttribute('aria-label', 'Talking');
    talk.hidden = true;
    return [p.id, { chip, icon, done, talk }] as const;
  }));
  const stopTalking = voice.onSpeaking((speaking) => {
    for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
  });

  const card = el('kc-card', wrap);
  const cardRound = el('kc-card-round', card);
  const cardEmoji = el('kc-card-emoji', card);
  const cardTheme = el('kc-card-theme', card);
  const cardNote = el('kc-card-clue', card);
  const cardFoot = el('kc-card-parts', card);

  // Clicks shouldn't take the keyboard away from the game.
  wrap.addEventListener('mousedown', (e) => e.preventDefault());
  wrap.addEventListener('pointerdown', () => wrap.classList.remove('is-keys'));

  /** Upright, the theme's card sits above the team's names, however many rows they take. */
  function placeCard() {
    if (!card.hidden) card.style.marginBottom = wrap.classList.contains('is-wide') ? '' : `${info.offsetHeight + 20}px`;
  }

  // --- Every frame ---

  /** Where the camera is, gliding to where it should be: how much it must fit in, round what, and where on screen. */
  const shot = { x: 0, y: 1.35, z: 0, far: 12, left: 0, up: 0 };
  let settled = false;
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

  /** The part of the screen that nothing covers, in pixels. */
  function freeSpace({ beside, below, words, bar }: Covers) {
    const all = wrap.getBoundingClientRect();
    const free = { left: 0, right: all.width, top: 0, bottom: all.height };
    const wide = wrap.classList.contains('is-wide');
    // On a wide screen the words are in the corner, clear of the cat.
    if (wide) free.top = wrap.classList.contains('is-short') || !bar ? 0 : 50;
    else if (words) free.top = info.getBoundingClientRect().bottom - all.top;
    for (const node of [...beside, ...below]) {
      if (node.hidden) continue;
      const r = node.getBoundingClientRect();
      if (wide && beside.includes(node)) free.right = Math.min(free.right, r.left - all.left);
      else free.bottom = Math.min(free.bottom, r.top - all.top);
    }
    if (free.bottom - free.top < 80) free.top = Math.max(0, free.bottom - 80);
    return free;
  }

  const spot = new THREE.Vector3();
  let warm = 0;
  let frame = 0;

  const resized: (() => void)[] = [placeCard];
  const resizer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = wrap;
    if (!width || !height) return;
    const wide = width > height * 1.05;
    wrap.classList.toggle('is-wide', wide);
    wrap.classList.toggle('is-short', height < 460);
    wrap.classList.toggle('is-low', !wide && height < 620);
    wrap.classList.toggle('is-tight', (wide ? width - Math.min(width / 2, 520) : width) < 430);
    renderer.setSize(width, height, false);
    const aimed = settled;
    settled = false;
    for (const fn of resized) fn();
    // Changing size wipes the picture, so draw it again rather than flash up an empty one.
    if (aimed) renderer.render(stage.scene, camera);
  });
  resizer.observe(wrap);

  return {
    wrap, paints, pictures, stage, calm, badge, nameOf, colorOf,
    sounds, info, totalChip, clock, clue, team, chips, card, cardFoot,

    showTop(theme: ThemeId, round: number) {
      const { emoji, name } = THEME_NAMES[theme];
      setText(themeChip, `${emoji} ${name}`);
      setText(roundChip, `Round ${round + 1}/${ROUNDS}`);
    },
    /** The start of a round. Fill in `cardFoot` first. */
    showCard(theme: ThemeId, round: number, note: string) {
      const { emoji, name } = THEME_NAMES[theme];
      setText(cardRound, `Round ${round + 1} of ${ROUNDS}`);
      setText(cardEmoji, emoji);
      setText(cardTheme, `${name}!`);
      setText(cardNote, note);
      placeCard();
    },
    showClock(left: number) {
      const seconds = Math.ceil(left / 1000);
      setText(clock, String(seconds));
      clock.classList.toggle('is-low', seconds <= 5);
      if (seconds === ticked) return;
      ticked = seconds;
      if (seconds > 0 && seconds <= 5) sounds.tick(seconds);
    },
    /** What the band and the crowd's cameras are up to. Set it every frame. */
    mood(playing: Band | null, photosPerSecond: number) {
      band = playing;
      photos = photosPerSecond;
    },
    /**
     * True once in each phase, when `at` gets to `when`. If this device wasn't here then, such as
     * someone who has just come back, the moment has passed.
     */
    once(key: string, at: number, when = 0): boolean {
      if (at < when || had.has(key)) return false;
      had.add(key);
      return at < when + 700;
    },
    newPhase() { had.clear(); },
    onResize(fn: () => void) { resized.push(fn); },

    /** Rings the part you're dressing, which is at `at`. */
    circle(part: PartId | null, at: THREE.Vector3, time: number) {
      here.visible = !!part;
      if (!part) return;
      here.position.copy(at);
      here.position.z += 0.4;
      here.scale.setScalar((part === 'head' ? 1.5 : part === 'top' || part === 'pants' ? 0.95 : 0.62) * (1 + Math.sin(time * 5) * 0.05));
    },
    /** Glides the camera to fit `shot` into the space that's free. */
    aim({ needW, needH, x, y }: Shot, covers: Covers, dt: number) {
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      const free = freeSpace(covers);
      const w = Math.max(60, free.right - free.left);
      const h = Math.max(60, free.bottom - free.top);
      const tan = Math.tan((LENS * Math.PI) / 360);
      const far = Math.max((needH * height) / h, (needW * height) / w) / (2 * tan);
      const want = { x, y, z: FRONT_Z, far, left: width / 2 - (free.left + free.right) / 2, up: height / 2 - (free.top + free.bottom) / 2 };
      const k = settled ? 1 - Math.exp(-5 * dt) : 1;
      settled = true;
      for (const key of ['x', 'y', 'z', 'far', 'left', 'up'] as const) shot[key] += (want[key] - shot[key]) * k;
      camera.aspect = width / height;
      camera.position.set(shot.x, shot.y + shot.far * 0.09, shot.z + shot.far);
      camera.lookAt(shot.x, shot.y, shot.z);
      stage.fogFrom(shot.far);
      camera.setViewOffset(width, height, shot.left, shot.up, width, height);
      return free;
    },
    /** Puts a label by the feet of whoever's standing at `x`. Call it after `aim`. */
    stick(label: HTMLElement, x: number, bottom: number) {
      spot.set(x, 0, 0.5).project(camera);
      label.style.left = `${((spot.x + 1) / 2) * wrap.clientWidth}px`;
      label.style.top = `${Math.min(((1 - spot.y) / 2) * wrap.clientHeight, bottom - 34)}px`;
    },
    /** Calls `draw` before every frame. `dt` is in seconds. */
    start(draw: (now: number, dt: number) => void) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(function next(now) {
        frame = requestAnimationFrame(next);
        const elapsed = Math.max(0, now - lastFrame) / 1000;
        lastFrame = now;
        if (!wrap.clientWidth || !wrap.clientHeight) return;
        // Take the items' photos one a frame while nothing much is happening, so the first part opens at once.
        if (warm < ITEMS.length) pictures.of(ITEMS[warm++]!.id);
        else if (elapsed < 0.5) easeOff(elapsed);
        draw(now, Math.min(0.1, elapsed));
        music.update(band);
        if (now > photoAt && Math.random() < photos * elapsed) {
          photoAt = now + FLASH_GAP_MS;
          sounds.camera();
          if (!calm) stage.flash();
        }
        renderer.render(stage.scene, camera);
      });
    },
    destroy() {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      stopTalking();
      music.stop();
      stage.dispose();
      pictures.dispose();
      paints.dispose();
      here.material.dispose();
      for (const map of badgeMaps) map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      wrap.remove();
    },
  };
}
