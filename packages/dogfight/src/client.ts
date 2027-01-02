import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { Chase } from './camera.ts';
import { createControls } from './controls.ts';
import type { TouchButton } from './controls.ts';
import { blip, edgeSpot, outOfView } from './finder.ts';
import { angleTo, HANDS_OFF, isRoll, loopAngle, noseOf, rollAngle } from './flight.ts';
import { along, aimFrom, Gun, muzzleOf, shotLasts, spotOf } from './guns.ts';
import type { Aim } from './guns.ts';
import type { DrawnMissile, DrawnPlane, DrawnShot, Look } from './look.ts';
import { arrives } from './missiles.ts';
import { between, Playback } from './playback.ts';
import { Self } from './self.ts';
import { HELD, stickFrom } from './shared.ts';
import type { Action, MissileView, News, PlaneView, SentShot, State } from './shared.ts';
import { Tracers, tracerSpot } from './tracers.ts';
import { Tracks } from './tracks.ts';
import { AIM_HELP, BOOST, BOOST_MAX, HEALTH, HEAT, HIT_SIZE, MISSILES, PLAY_SECONDS, SPARE } from './tuning.ts';
import { bannerText, clockText, dangerText, helpText, places, resultText, sideText } from './words.ts';
import type { Spot, World } from './world.ts';
import './style.css';

export type { DrawnMissile, DrawnPlane, DrawnShot, Drawing, FlightEvent, Frame, Look } from './look.ts';
export type { Action, PlaneView, State } from './shared.ts';

/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** Names show over planes this close, and fade to nothing by the second. */
const TAG_NEAR = 260;
const TAG_FAR = 420;
/** The arrows are biggest for planes this close, and smallest this far off. */
const ARROW_NEAR = 40;
const ARROW_FAR = 400;
const FOV = { wide: 62, tall: 78, boost: 9 } as const;
const RADAR_PX = 120;
/** The sight is drawn on something this far ahead of you. */
const SIGHT_FAR = 110;
/** The sight shows that you're hitting somebody, and the screen that you're being hit, for this long after each hit. */
const HIT_MS = 500;
/** "You got Ann!" shows for this long, and who took down whom beside it, for the last few. */
const GOT_MS = 1800;
const FEED = { ms: 5000, most: 3 } as const;
/** "You got away!", and why a missile didn't leave, show for this long. */
const AWAY_MS = 1500;
const REFUSED_MS = 1400;
/** What happened longer ago than this isn't worth showing, such as when the page was in the background. */
const STALE_MS = 1000;
/** Pages narrower or shorter than this are phones. */
const SMALL_PAGE = 480;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** One plane as it's drawn here. */
interface Drawn extends DrawnPlane {
  /** Its name, over it or beside an arrow at the edge of the screen. You have neither. */
  tag: HTMLElement | null;
  arrow: HTMLElement | null;
  /** Its health, under its name. */
  hp: HTMLElement | null;
  bumps: number;
  out: boolean;
  /** Where it was in the last frame. */
  was: Spot;
}

/** The browser half of a game: its world, and how it draws it. */
export function createClient(world: World, look: Look): ClientGame<State, Action> {
  return {
    mount({ root, me, players, send, stats, voice }) {
      // First, because it throws if this device can't do 3D.
      const slow = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
      const small = window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
      const renderer = new THREE.WebGLRenderer({ antialias: !slow, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(slow ? 1 : small ? 1.25 : 1.75, window.devicePixelRatio || 1));

      // --- The page ---

      const wrap = el(look.skin ? `df ${look.skin}` : 'df', root);
      for (const [name, color] of Object.entries(look.colors)) wrap.style.setProperty(`--${name}`, color);
      renderer.domElement.className = 'df-canvas';
      wrap.append(renderer.domElement);
      const hud = el('df-hud', wrap);
      // Under all the rest.
      const hurt = el('df-hurt', hud);
      const clock = el('df-clock df-box', hud);
      const left = el('df-left', hud);
      const radar = el('df-radar', left, 'canvas') as HTMLCanvasElement;
      radar.setAttribute('role', 'img');
      radar.setAttribute('aria-label', 'Radar: who’s near you, with ahead at the top');
      const flipButton = el('df-flip', left, 'button') as HTMLButtonElement;
      flipButton.type = 'button';
      flipButton.tabIndex = -1;
      flipButton.title = 'Turn up and down round (I)';
      const list = el('df-list df-box', hud);
      // On top of the boxes, as one of them would hide an arrow.
      const marks = el('df-marks', hud);
      const mark = el('df-mark', hud);
      const sight = el('df-sight', hud);
      // Round who you're locking on to, and where missiles after you are.
      const lockBox = el('df-lock', hud);
      el('df-lock-box', lockBox);
      const lockText = el('df-lock-text', lockBox);
      const dangers = el('df-dangers', hud);
      const warn = el('df-warn df-box', hud);
      const warnBig = el('df-warn-big', warn);
      warnBig.setAttribute('role', 'status');
      const warnSmall = el('df-warn-small', warn);
      const feed = el('df-feed', hud);
      const banner = el('df-banner', hud);
      const big = el('df-big', banner);
      big.setAttribute('role', 'status');
      const sub = el('df-sub', banner);
      const results = el('df-results df-box', banner, 'ol');
      results.hidden = mark.hidden = sight.hidden = lockBox.hidden = warn.hidden = true;
      const help = el('df-help df-box', hud);
      const meters = el('df-meters df-box', hud);
      const meter = (name: string, text: string) => {
        const row = el(`df-meter is-${name}`, meters);
        const label = el('df-label', row, 'span');
        label.textContent = text;
        const track = el('df-track', row);
        track.setAttribute('role', 'meter');
        track.setAttribute('aria-label', text);
        return { row, track, label, fill: el('df-fill', track) };
      };
      const healthMeter = meter('health', 'Health');
      const heatMeter = meter('heat', 'Guns');
      const boostMeter = meter('boost', 'Boost');
      /** One for each missile you can carry. The next one back fills up. */
      const pips = (parent: HTMLElement) => {
        const node = el('df-pips', parent, 'span');
        node.setAttribute('role', 'img');
        return { node, each: Array.from({ length: MISSILES.most }, () => el('df-pip', node, 'span')) };
      };
      const missileRow = el('df-meter is-missiles', meters);
      el('df-label', missileRow, 'span').textContent = look.words.missiles;
      const knob = el('df-knob', hud);
      const button = (name: TouchButton, text: string) => {
        const b = el(`df-btn is-${name}`, hud, 'button') as HTMLButtonElement;
        b.type = 'button';
        b.tabIndex = -1;
        b.textContent = text;
        return b;
      };
      const buttons: Record<TouchButton, HTMLElement> = { shoot: button('shoot', 'Shoot'), launch: button('launch', look.words.missile), boost: button('boost', 'Boost'), brake: button('brake', 'Brake'), roll: button('roll', 'Roll'), loop: button('loop', 'Loop') };
      const allPips = [pips(missileRow), pips(buttons.launch)];

      const byId = new Map(players.map((p) => [p.id, p]));
      const talkIn = (parent: HTMLElement) => {
        const talk = el('df-talk', parent, 'span');
        talk.textContent = '🗣️';
        talk.setAttribute('role', 'img');
        talk.setAttribute('aria-label', 'Talking');
        talk.hidden = true;
      };
      const rows = new Map(players.map((p) => {
        const row = el(`df-row${p.id === me ? ' is-me' : ''}`, list);
        row.style.setProperty('--player', p.color);
        row.dataset.id = p.id;
        talkIn(row);
        el('df-name', row, 'span').textContent = p.id === me ? 'You' : p.name;
        el('df-score', row, 'span');
        return [p.id, row] as const;
      }));
      let speaking: ReadonlySet<string> = new Set();
      const showTalking = () => {
        for (const talk of hud.querySelectorAll<HTMLElement>('.df-talk')) talk.hidden = !speaking.has(talk.parentElement!.dataset.id!);
      };
      const stopTalking = voice.onSpeaking((now) => {
        speaking = now;
        showTalking();
      });
      const nameOf = (id: string) => byId.get(id)?.name ?? 'Somebody';
      const controls = createControls(wrap, knob, buttons, flipButton, (using) => { wrap.dataset.using = using; });

      // --- The scene ---

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV.wide, 1, 0.5, 2400);
      const drawing = look.create(scene, slow || small);
      // Everything, even what isn't there yet, so nothing stutters the first time it shows.
      renderer.compile(scene, camera);
      const planes = new Map<string, Drawn>();

      function drawnFor(view: PlaneView): Drawn {
        const known = planes.get(view.id);
        if (known) return known;
        const color = byId.get(view.id)?.color ?? '#ffffff';
        const marker = (kind: string) => {
          if (view.id === me) return null;
          const node = el(kind, marks);
          node.style.setProperty('--player', color);
          node.dataset.id = view.id;
          node.hidden = true;
          return node;
        };
        const d: Drawn = { id: view.id, color: new THREE.Color(color), at: new THREE.Matrix4(), plane: view, tag: marker('df-tag'), arrow: marker('df-arrow'), hp: null, bumps: view.bumps, out: view.out > 0, was: spotOf(view) };
        if (d.tag) {
          talkIn(d.tag);
          d.tag.append(nameOf(view.id));
          d.hp = el('df-hp', d.tag);
        }
        planes.set(view.id, d);
        showTalking();
        return d;
      }

      // --- State, and telling the server ---

      let latest: State | null = null;
      const playback = new Playback();
      const chase = new Chase(world);
      let self: Self | null = null;
      /** How far our drawn plane is from where it really is, shrinking as it catches up. */
      const slack = new THREE.Vector3();
      const slackTurn = { yaw: 0, nose: 0, roll: 0 };
      let sent: [number, number, number] = [0, 0, 0];
      let sentAt = 0;
      let n = 0;
      const sentTimes = new Map<number, number>();
      /** How old the server's answers are, in milliseconds. */
      let lag = 80;

      const gun = new Gun();
      const tracers = new Tracers();
      const tracks = new Tracks(world);
      /** Missiles that were still after you in the last state. */
      let chasing = new Set<number>();
      let awayAt = -Infinity;
      let refused = { missiles: 0, until: 0 };
      let launching = false;
      /** Shots the server hasn't been told about yet. */
      let unsent: SentShot[] = [];
      /** What's happened that isn't drawn yet, as everyone else is drawn a little in the past. */
      let waiting: { at: number; news: News }[] = [];
      let lastNews = 0;
      /** When you last hit somebody, and were hit. */
      let hitAt = -Infinity;
      let hurtAt = -Infinity;
      let got = { name: '', until: 0 };
      let downBy: string | null = null;
      let lines: { node: HTMLElement; until: number }[] = [];

      function sendFlight(steer: number, climb: number, held: number, now: number) {
        const changed = unsent.length > 0 || held !== sent[2] || Math.hypot(steer - sent[0], climb - sent[1]) > 0.02 || (steer === 0 && sent[0] !== 0) || (climb === 0 && sent[1] !== 0);
        if (now - sentAt < (changed ? SEND_EVERY_MS : REPEAT_MS)) return;
        sent = [steer, climb, held];
        sentAt = now;
        sentTimes.set(++n, now);
        send({ fly: [Math.round(steer * 100) / 100, Math.round(climb * 100) / 100, held], n, ...(unsent.length > 0 && { shots: unsent.splice(0, SPARE.shots) }) });
      }

      /** What the server says happened. What can wait until it's drawn goes in `waiting`. */
      function hear(news: News, at: number, now: number) {
        if (news.n <= lastNews) return;
        lastNews = news.n;
        waiting.push({ at, news });
        if (news.what === 'launch' && news.by === me) refused.until = 0;
        // It gave up, or flew into something.
        if (news.what === 'pop' && !news.hit && news.on === me && chasing.has(news.missile)) awayAt = now;
        if (news.what === 'shot' || news.what === 'launch' || (news.what === 'pop' && !news.hit)) return;
        if (news.on === me) hurtAt = now;
        if (news.by === me) hitAt = now;
        if (news.what !== 'down') return;
        if (news.on === me) downBy = news.by && nameOf(news.by);
        else if (news.by === me) got = { name: nameOf(news.on), until: now + GOT_MS };
        const node = el(`df-line df-box${news.on === me || news.by === me ? ' is-me' : ''}`, feed);
        for (const id of [news.by, news.on]) {
          if (id === null) continue;
          const who = el('df-who', node, 'span');
          who.style.setProperty('--player', byId.get(id)?.color ?? '#ffffff');
          who.textContent = id !== me ? nameOf(id) : id === news.by ? 'You' : 'you';
          if (id === news.by) el('df-got', node, 'span').textContent = 'got';
        }
        if (news.by === null) node.append('went down');
        lines.push({ node, until: now + FEED.ms });
      }

      /** Draws what's happened by the server's time `when`. What happens to you can't wait. */
      function showNews(when: number) {
        waiting = waiting.filter(({ at, news }) => {
          const on = news.what === 'shot' ? null : news.on;
          if (at > when && on !== me && !(news.what === 'launch' && news.by === me)) return true;
          if (when - at > STALE_MS) return false;
          if (news.what === 'shot') {
            const d = planes.get(news.by);
            if (news.by === me || !d) return false;
            tracers.hear(news, at, shotLasts(world, news.from, news.way));
            drawing.show({ what: 'shot', plane: d });
          } else if (news.what === 'launch') {
            const d = planes.get(news.by);
            if (d) drawing.show({ what: 'launch', plane: d });
          } else if (news.what === 'pop') {
            drawing.show({ what: 'pop', spot: news.spot, hit: news.hit, color: planes.get(news.by)?.color ?? white });
          } else if (news.what === 'hit' && news.by !== me) {
            tracers.drop(news.shot);
            const d = planes.get(news.on);
            const by = planes.get(news.by);
            if (d) showHit(d, by ? spotOf(by.plane) : spotOf(d.plane));
          }
          return false;
        });
      }

      /** A hit shows on the side of the plane it came from. */
      function showHit(d: Drawn, from: Spot) {
        const at = spotOf(d.plane);
        const far = Math.max(1, Math.hypot(from[0] - at[0], from[1] - at[1], from[2] - at[2]));
        drawing.show({ what: 'hit', plane: d, spot: [0, 1, 2].map((k) => at[k]! + ((from[k]! - at[k]!) / far) * HIT_SIZE * 0.7) as unknown as Spot });
      }

      function timeAnswer(seen: number, now: number) {
        const at = sentTimes.get(seen);
        if (at === undefined) return;
        lag += (Math.min(600, now - at) - lag) * 0.15;
        for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
      }

      // --- Drawing ---

      const turn = new THREE.Quaternion();
      const way = new THREE.Euler();
      const spot = new THREE.Vector3();
      const one = new THREE.Vector3(1, 1, 1);
      const white = new THREE.Color('#ffffff');
      /** How big the game is on the page. Asking the page every frame is slow. */
      const page = { w: wrap.clientWidth, h: wrap.clientHeight };

      function place(d: Drawn, p: PlaneView, turned = { yaw: 0, nose: 0, roll: 0 }) {
        d.plane = p;
        way.set(-(p.pitch + loopAngle(p) + turned.nose), p.yaw + turned.yaw, p.bank + rollAngle(p) + turned.roll, 'YXZ');
        d.at.compose(spot.set(p.x, p.y, p.z), turn.setFromEuler(way), one);
      }

      const ink = radar.getContext('2d')!;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      radar.width = radar.height = RADAR_PX * sharp;
      function drawRadar(mine: PlaneView, coming: readonly MissileView[]) {
        const r = RADAR_PX / 2;
        ink.setTransform(sharp, 0, 0, sharp, r * sharp, r * sharp);
        ink.clearRect(-r, -r, r * 2, r * 2);
        ink.strokeStyle = look.colors.ink;
        ink.globalAlpha = 0.25;
        ink.lineWidth = 1.5;
        ink.beginPath();
        ink.arc(0, 0, (r - 12) / 2, 0, Math.PI * 2);
        ink.moveTo(0, 12 - r);
        ink.lineTo(0, r - 12);
        ink.moveTo(12 - r, 0);
        ink.lineTo(r - 12, 0);
        ink.stroke();
        ink.globalAlpha = 1;
        ink.lineWidth = 1.5;
        ink.lineJoin = 'round';
        const arrowhead = (x: number, y: number, size: number, heading: number, color: string) => {
          ink.save();
          ink.translate(x, y);
          ink.rotate(heading);
          ink.beginPath();
          ink.moveTo(0, -size);
          ink.lineTo(size * 0.8, size * 0.8);
          ink.lineTo(0, size * 0.4);
          ink.lineTo(-size * 0.8, size * 0.8);
          ink.closePath();
          ink.fillStyle = color;
          ink.fill();
          ink.stroke();
          ink.restore();
        };
        for (const d of planes.values()) {
          if (d.id === me || d.plane.out > 0) continue;
          const b = blip(mine, mine.yaw, d.plane);
          const [x, y] = [b.x * (r - 12), -b.y * (r - 12)];
          const color = byId.get(d.id)?.color ?? '#ffffff';
          // Smaller on the rim, where it only says which way.
          arrowhead(x, y, b.far ? 6 : 8.5, mine.yaw - d.plane.yaw, color);
          if (b.level === 0) continue;
          ink.beginPath();
          const tip = y - b.level * 13;
          ink.moveTo(x - 4, tip + b.level * 3.5);
          ink.lineTo(x, tip);
          ink.lineTo(x + 4, tip + b.level * 3.5);
          ink.stroke();
        }
        // Missiles after you are diamonds.
        for (const { spot: [x, y, z] } of coming) {
          const b = blip(mine, mine.yaw, { x, y, z });
          ink.save();
          ink.translate(b.x * (r - 12), -b.y * (r - 12));
          ink.rotate(Math.PI / 4);
          ink.fillStyle = look.colors.heat;
          ink.fillRect(-4.5, -4.5, 9, 9);
          ink.strokeRect(-4.5, -4.5, 9, 9);
          ink.restore();
        }
        arrowhead(0, 0, 9, 0, '#ffffff');
      }

      /** An arrow round the middle of the screen for each missile after you, or a diamond on it if it's in view. They grow as it gets close. */
      function drawDangers(coming: readonly { m: MissileView; near: number }[]) {
        while (dangers.childElementCount < coming.length) el('df-danger', dangers);
        const tall = Math.tan((camera.fov * Math.PI) / 360);
        [...dangers.children].forEach((child, i) => {
          const node = child as HTMLElement;
          const c = coming[i];
          node.hidden = !c;
          if (!c) return;
          spot.set(...c.m.spot).applyMatrix4(camera.matrixWorldInverse);
          const angle = outOfView(spot.x, spot.y, spot.z, tall * camera.aspect, tall);
          const size = 1.5 - 0.8 * Math.min(1, c.near / 3);
          node.classList.toggle('is-seen', angle === null);
          if (angle === null) {
            const x = (spot.x / (-spot.z * tall * camera.aspect) + 1) * 0.5 * page.w;
            const y = (1 - spot.y / (-spot.z * tall)) * 0.5 * page.h;
            node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(2)})`;
            return;
          }
          const [wide, high] = [Math.min(page.w * 0.36, page.h * 0.34), page.h * 0.27];
          node.style.transform = `translate(${(page.w / 2 + Math.sin(angle) * wide).toFixed(1)}px, ${(page.h / 2 - Math.cos(angle) * high).toFixed(1)}px) rotate(${angle.toFixed(3)}rad) scale(${size.toFixed(2)})`;
        });
      }

      function drawPips(missiles: number, reload: number) {
        const text = `${missiles} of ${MISSILES.most} ${look.words.missiles.toLowerCase()}`;
        for (const { node, each } of allPips) {
          if (node.getAttribute('aria-label') !== text) node.setAttribute('aria-label', text);
          each.forEach((pip, i) => {
            pip.style.setProperty('--full', `${i < missiles ? 100 : i === missiles ? Math.round(reload * 100) : 0}%`);
            pip.classList.toggle('is-full', i < missiles);
          });
        }
      }

      /** Names over the planes in view, and arrows for the rest. */
      function drawMarks() {
        const tall = Math.tan((camera.fov * Math.PI) / 360);
        const wide = tall * camera.aspect;
        for (const { plane: p, tag, arrow, hp } of planes.values()) {
          if (!tag || !arrow || !hp) continue;
          if (p.out > 0) {
            tag.hidden = arrow.hidden = true;
            continue;
          }
          tag.classList.toggle('is-locking', p.lock?.on === me);
          arrow.classList.toggle('is-locking', p.lock?.on === me);
          hp.hidden = p.health >= HEALTH;
          hp.style.setProperty('--full', `${p.health}%`);
          const far = spot.set(p.x, p.y, p.z).distanceTo(camera.position);
          spot.applyMatrix4(camera.matrixWorldInverse);
          const angle = outOfView(spot.x, spot.y, spot.z, wide, tall);
          arrow.hidden = angle === null;
          // On a phone the names by the arrows would pile up.
          tag.hidden = angle === null ? far > TAG_FAR : Math.min(page.w, page.h) < SMALL_PAGE;
          if (angle !== null) {
            const at = edgeSpot(angle, page.w, page.h);
            const size = 1.2 - 0.5 * Math.min(1, Math.max(0, (far - ARROW_NEAR) / (ARROW_FAR - ARROW_NEAR)));
            arrow.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) rotate(${angle.toFixed(3)}rad) scale(${size.toFixed(2)})`;
            tag.style.transform = `translate(${(at.x - Math.sin(angle) * 30).toFixed(1)}px, ${(at.y + Math.cos(angle) * 26).toFixed(1)}px) translate(${(-50 - Math.sin(angle) * 50).toFixed(0)}%, -50%)`;
            tag.style.opacity = '1';
            continue;
          }
          // Above it on the screen, however it's turned.
          const x = (spot.x / (-spot.z * wide) + 1) * 0.5 * page.w;
          const y = (1 - (spot.y + 3.4) / (-spot.z * tall)) * 0.5 * page.h;
          tag.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(16, y).toFixed(1)}px) translate(-50%, -100%)`;
          tag.style.opacity = Math.min(1, Math.max(0, (TAG_FAR - far) / (TAG_FAR - TAG_NEAR))).toFixed(2);
        }
      }

      /** Puts something on the screen over a place in the world, or hides it if that's out of view. */
      function pin(node: HTMLElement, at: Spot | null) {
        if (at) spot.set(...at).project(camera);
        node.hidden = !at || spot.z > 1 || Math.abs(spot.x) > 1 || Math.abs(spot.y) > 1;
        if (!node.hidden) node.style.transform = `translate(${((spot.x + 1) * 0.5 * page.w).toFixed(1)}px, ${((1 - spot.y) * 0.5 * page.h).toFixed(1)}px)`;
      }

      function fillMeter({ row, track, fill }: typeof boostMeter, full: number, low: boolean) {
        fill.style.transform = `scaleX(${full.toFixed(3)})`;
        row.classList.toggle('is-low', low);
        const percent = String(Math.round(full * 100));
        if (track.getAttribute('aria-valuenow') !== percent) track.setAttribute('aria-valuenow', percent);
      }

      function showResults(state: State) {
        results.hidden = false;
        results.replaceChildren();
        for (const { plane, place } of places(state.planes)) {
          const row = el(`df-row${plane.id === me ? ' is-me' : ''}`, results, 'li');
          row.style.setProperty('--player', byId.get(plane.id)?.color ?? '#ffffff');
          el('df-place', row, 'span').textContent = place === 1 ? '🏆' : String(place);
          el('df-name', row, 'span').textContent = plane.id === me ? 'You' : nameOf(plane.id);
          el('df-score', row, 'span').textContent = String(plane.score);
        }
      }

      const began = performance.now();
      let lastFrame = began;
      /** The game's own work each frame, smoothed, for the beta site's counter. */
      let work = 0;
      let statsAt = 0;
      let frame = requestAnimationFrame(function draw(now) {
        frame = requestAnimationFrame(draw);
        const from = performance.now();
        const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
        lastFrame = now;
        if (!latest || page.w === 0) return;
        const state = latest;
        const shown = playback.at(now, dt);
        if (!shown) return;

        // --- Your hands ---
        controls.update(now, dt);
        const flying = state.phase === 'play';
        const stick = flying ? stickFrom(controls.steer, controls.climb, controls.held) : HANDS_OFF;

        // --- Where everyone is ---
        for (const d of planes.values()) d.was = spotOf(d.plane);
        for (const b of shown.b.planes) {
          if (b.id !== me) place(drawnFor(b), between(shown.a.planes.find((o) => o.id === b.id), b, shown.t));
        }
        const mine = state.planes.find((p) => p.id === me);
        if (mine) {
          self ??= new Self(mine, world);
          self.step(stick, dt, now);
          const fade = Math.exp(-dt * 8);
          slack.multiplyScalar(fade);
          for (const k of ['yaw', 'nose', 'roll'] as const) slackTurn[k] *= fade;
          const b = self.body;
          place(drawnFor(mine), { ...mine, ...b, x: b.x + slack.x, y: b.y + slack.y, z: b.z + slack.z }, slackTurn);
        }
        for (const [id, d] of planes) {
          if (state.planes.some((p) => p.id === id)) continue;
          d.tag?.remove();
          d.arrow?.remove();
          planes.delete(id);
        }
        showNews(shown.when);
        for (const d of planes.values()) {
          const out = d.plane.out > 0;
          if (out !== d.out) drawing.show({ what: out ? 'down' : 'back', plane: d });
          d.out = out;
          if (d.plane.bumps > d.bumps) drawing.show({ what: 'skim', plane: d, hard: d.plane.hit });
          d.bumps = Math.max(d.bumps, d.plane.bumps);
        }

        // --- Shooting ---
        const you = planes.get(me) ?? [...planes.values()][0];
        gun.pass(dt);
        const others = [...planes.values()].filter((d) => d.id !== me && !d.out && d.plane.safe === 0);
        let aim: Aim | null = null;
        if (flying && self && you?.id === me && !self.out) {
          aim = aimFrom(you.plane, others.map((d) => d.plane), AIM_HELP[controls.using === 'touch' ? 'touch' : 'other']);
          while (controls.shoot && gun.fire()) {
            const { from, way } = aim;
            tracers.add(me, from, way, shotLasts(world, from, way));
            unsent.push([...from.map((v) => Math.round(v * 100) / 100), ...way.map((v) => Math.round(v * 1e4) / 1e4), Math.round(shown.when)] as unknown as SentShot);
            drawing.show({ what: 'shot', plane: you });
          }
        } else {
          unsent = [];
        }
        for (const id of tracers.step(dt, others.map((d) => ({ id: d.id, was: d.was, now: spotOf(d.plane) })))) {
          if (you) showHit(planes.get(id)!, spotOf(you.plane));
        }
        // --- Missiles ---
        const asking = (controls.held & HELD.launch) !== 0;
        if (asking && !launching && flying && mine && mine.out === 0 && mine.lock?.full !== 1) refused = { missiles: mine.missiles, until: now + REFUSED_MS };
        launching = asking;
        const body = self && !self.out ? self.body : null;
        const flown = tracks.all(me, body, playback.clock(now) + lag, shown.when);
        const missiles = flown.map((m): DrawnMissile => ({ key: m.n, color: planes.get(m.by)?.color ?? white, spot: m.spot, way: m.way, age: m.age, lost: m.lost }));
        const coming = body && you ? flown.filter((m) => m.on === me && !m.lost).map((m) => ({ m, near: arrives(m, body) })).sort((a, b) => a.near - b.near) : [];

        // Before the start too, to find out how far off the server is.
        sendFlight(controls.steer, controls.climb, controls.held, now);
        const shots = tracers.all(shown.when).map((t): DrawnShot => ({ key: t.key, color: planes.get(t.by)?.color ?? white, spot: tracerSpot(t), way: t.way, age: t.age }));

        // --- The camera ---
        if (you) chase.follow(you.plane, dt, you.out);
        camera.position.set(chase.x, chase.y, chase.z);
        camera.up.set(0, 1, 0);
        camera.lookAt(chase.lookX, chase.lookY, chase.lookZ);
        camera.rotateZ(-chase.lean);
        const wide = (page.w < page.h ? FOV.tall : FOV.wide) + (self?.body.boosting ? FOV.boost : 0);
        if (Math.abs(camera.fov - wide) > 0.05) {
          camera.fov += (wide - camera.fov) * (1 - Math.exp(-dt * 4));
          camera.updateProjectionMatrix();
        }
        camera.updateMatrixWorld();

        drawing.draw({ planes: [...planes.values()], shots, missiles, camera, dt, time: (now - began) / 1000 });
        renderer.render(scene, camera);

        // --- The screen ---
        drawMarks();
        if (you) drawRadar(you.plane, coming.map((c) => c.m));
        drawDangers(coming);
        pin(sight, aim && you ? along(muzzleOf(you.plane), noseOf(you.plane), SIGHT_FAR) : null);
        sight.classList.toggle('is-hitting', now - hitAt < HIT_MS);
        pin(mark, aim?.mark?.spot ?? null);
        mark.classList.toggle('is-on', aim?.mark?.on ?? false);
        hurt.classList.toggle('is-on', now - hurtAt < HIT_MS);
        const lock = flying && mine?.out === 0 ? mine.lock : null;
        const held = lock && planes.get(lock.on);
        pin(lockBox, held && !held.out ? spotOf(held.plane) : null);
        lockBox.classList.toggle('is-on', lock?.full === 1);
        lockBox.style.setProperty('--open', (1 - (lock?.full ?? 0)).toFixed(2));
        setText(lockText, lock?.full === 1 ? 'Locked!' : 'Locking on');
        const lockers = body && flying ? state.planes.filter((p) => p.lock?.on === me).sort((a, b) => b.lock!.full - a.lock!.full) : [];
        const text = dangerText({
          coming: coming[0] && you ? { side: sideText(you.plane, you.plane.yaw, coming[0].m.spot), near: coming[0].near } : null,
          rolling: isRoll(body?.trick ?? 0),
          away: body !== null && now - awayAt < AWAY_MS,
          locking: lockers[0] ? { name: nameOf(lockers[0].id), locked: lockers[0].lock!.full === 1 } : null,
          refused: body && now < refused.until ? refused : null,
        }, controls.using, look.words);
        warn.hidden = text.kind === '';
        if (warn.dataset.kind !== text.kind) warn.dataset.kind = text.kind;
        setText(warnBig, text.big);
        setText(warnSmall, text.small);
        drawPips(mine?.missiles ?? 0, mine?.reload ?? 0);
        buttons.launch.classList.toggle('is-ready', lock?.full === 1);
        buttons.launch.classList.toggle('is-empty', mine?.missiles === 0);
        const b = self?.body;
        const boost = (b?.boost ?? 0) / BOOST_MAX;
        const heat = Math.min(1, gun.heat / HEAT.most);
        fillMeter(boostMeter, boost, !b?.boosting && boost * BOOST_MAX < BOOST.needed);
        fillMeter(heatMeter, heat, gun.hot);
        fillMeter(healthMeter, (mine?.health ?? 0) / HEALTH, (mine?.health ?? 0) < HEALTH * 0.35);
        setText(heatMeter.label, gun.hot ? 'Too hot!' : 'Guns');
        buttons.boost.style.setProperty('--full', `${(boost * 100).toFixed(0)}%`);
        buttons.shoot.style.setProperty('--full', `${(heat * 100).toFixed(0)}%`);
        buttons.shoot.classList.toggle('is-hot', gun.hot);
        setText(buttons.shoot, gun.hot ? 'Hot!' : 'Shoot');
        lines = lines.filter(({ node, until }, i) => {
          const keep = now < until && i >= lines.length - FEED.most;
          if (!keep) node.remove();
          return keep;
        });

        work += (performance.now() - from - work) * 0.05;
        if (now > statsAt) {
          statsAt = now + 500;
          const { calls, triangles } = renderer.info.render;
          stats(`${calls} draws · ${(triangles / 1000).toFixed(1)}k triangles · ${work.toFixed(1)} ms`);
        }
      });

      const resizer = new ResizeObserver(() => {
        page.w = wrap.clientWidth;
        page.h = wrap.clientHeight;
        if (page.w === 0 || page.h === 0) return;
        renderer.setSize(page.w, page.h, false);
        camera.aspect = page.w / page.h;
        camera.updateProjectionMatrix();
      });
      resizer.observe(wrap);

      return {
        update(state) {
          const now = performance.now();
          const over = state.phase === 'done' && latest?.phase !== 'done';
          latest = state;
          playback.push(state, now);
          for (const news of state.news) hear(news, state.at, now);
          tracks.hear(state);
          const mine = state.planes.find((p) => p.id === me);
          if (mine?.out === 0 && state.missiles.some((m) => m.lost && chasing.has(m.n))) awayAt = now;
          chasing = new Set(state.missiles.filter((m) => m.on === me && !m.lost).map((m) => m.n));
          if (mine) {
            timeAnswer(mine.seen, now);
            if (self) {
              // Whatever changes is drawn a little at a time.
              const b = self.body;
              const was = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, nose: b.pitch + loopAngle(b), roll: b.bank + rollAngle(b) };
              const back = self.out && mine.out === 0;
              self.correct(mine, playback.arrival(state) - lag);
              const c = self.body;
              slack.x += was.x - c.x;
              slack.y += was.y - c.y;
              slack.z += was.z - c.z;
              if (back || slack.length() > 40) slack.set(0, 0, 0);
              slackTurn.yaw = angleTo(0, slackTurn.yaw + was.yaw - c.yaw);
              slackTurn.nose = angleTo(0, slackTurn.nose + was.nose - c.pitch - loopAngle(c));
              slackTurn.roll = angleTo(0, slackTurn.roll + was.roll - c.bank - rollAngle(c));
              if (back) {
                // A new plane, somewhere else.
                slackTurn.yaw = slackTurn.nose = slackTurn.roll = 0;
                chase.reset();
                gun.heat = 0;
                gun.hot = false;
              }
            }
          }
          setText(clock, clockText(state.phase === 'play' ? state.clock : state.phase === 'ready' ? PLAY_SECONDS : 0));
          const text = bannerText(state, { out: mine?.out ?? 0, by: downBy, got: now < got.until ? got.name : null });
          setText(big, state.phase === 'done' ? resultText(state.winners, me, nameOf) : text.big);
          setText(sub, text.small);
          banner.hidden = big.textContent === '' && sub.textContent === '';
          if (over) showResults(state);
          wrap.classList.toggle('is-over', state.phase === 'done');
          const hint = helpText(state, controls.using, look.words.missile);
          setText(help, hint);
          help.hidden = hint === '';
          for (const row of rows.values()) row.hidden = true;
          places(state.planes).forEach(({ plane }, i) => {
            const row = rows.get(plane.id);
            if (!row) return;
            row.hidden = false;
            row.style.order = String(i);
            setText(row.querySelector('.df-score')!, String(plane.score));
          });
        },
        destroy() {
          cancelAnimationFrame(frame);
          resizer.disconnect();
          controls.destroy();
          stopTalking();
          stats('');
          disposeAll(scene);
          renderer.dispose();
          wrap.remove();
        },
      };
    },
  };
}

function disposeAll(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
  });
}
