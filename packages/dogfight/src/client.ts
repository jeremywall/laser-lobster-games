import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { Chase } from './camera.ts';
import { createControls } from './controls.ts';
import type { TouchButton } from './controls.ts';
import { blip, edgeSpot, outOfView } from './finder.ts';
import { angleTo, HANDS_OFF, loopAngle, rollAngle } from './flight.ts';
import type { DrawnPlane, Look } from './look.ts';
import { between, Playback } from './playback.ts';
import { Self } from './self.ts';
import { stickFrom } from './shared.ts';
import type { Action, PlaneView, State } from './shared.ts';
import { BOOST, BOOST_MAX, PLAY_SECONDS } from './tuning.ts';
import { bannerText, clockText, helpText } from './words.ts';
import type { World } from './world.ts';
import './style.css';

export type { DrawnPlane, Drawing, FlightEvent, Frame, Look } from './look.ts';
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
  bumps: number;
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

      const wrap = el('df', root);
      for (const [name, color] of Object.entries(look.colors)) wrap.style.setProperty(`--${name}`, color);
      renderer.domElement.className = 'df-canvas';
      wrap.append(renderer.domElement);
      const hud = el('df-hud', wrap);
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
      const banner = el('df-banner', hud);
      banner.setAttribute('role', 'status');
      const help = el('df-help df-box', hud);
      const meter = el('df-meter df-box', hud);
      el('df-label', meter, 'span').textContent = 'Boost';
      const track = el('df-track', meter);
      track.setAttribute('role', 'meter');
      track.setAttribute('aria-label', 'Boost');
      const fill = el('df-fill', track);
      const knob = el('df-knob', hud);
      const button = (name: TouchButton, text: string) => {
        const b = el(`df-btn is-${name}`, hud, 'button') as HTMLButtonElement;
        b.type = 'button';
        b.tabIndex = -1;
        b.textContent = text;
        return b;
      };
      const buttons: Record<TouchButton, HTMLElement> = { boost: button('boost', 'Boost'), brake: button('brake', 'Brake'), roll: button('roll', 'Roll'), loop: button('loop', 'Loop') };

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
      const controls = createControls(wrap, knob, buttons, flipButton, (using) => { wrap.dataset.using = using; });

      // --- The scene ---

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV.wide, 1, 0.5, 2400);
      const drawing = look.create(scene, slow || small);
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
        const d: Drawn = { id: view.id, color: new THREE.Color(color), at: new THREE.Matrix4(), plane: view, tag: marker('df-tag'), arrow: marker('df-arrow'), bumps: view.bumps };
        if (d.tag) {
          talkIn(d.tag);
          d.tag.append(byId.get(view.id)?.name ?? 'Somebody');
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

      function sendFlight(steer: number, climb: number, held: number, now: number) {
        const changed = held !== sent[2] || Math.hypot(steer - sent[0], climb - sent[1]) > 0.02 || (steer === 0 && sent[0] !== 0) || (climb === 0 && sent[1] !== 0);
        if (now - sentAt < (changed ? SEND_EVERY_MS : REPEAT_MS)) return;
        sent = [steer, climb, held];
        sentAt = now;
        sentTimes.set(++n, now);
        send({ fly: [Math.round(steer * 100) / 100, Math.round(climb * 100) / 100, held], n });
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
      function drawRadar(mine: PlaneView) {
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
          if (d.id === me) continue;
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
        arrowhead(0, 0, 9, 0, '#ffffff');
      }

      /** Names over the planes in view, and arrows for the rest. */
      function drawMarks() {
        const tall = Math.tan((camera.fov * Math.PI) / 360);
        const wide = tall * camera.aspect;
        for (const { plane: p, tag, arrow } of planes.values()) {
          if (!tag || !arrow) continue;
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
        // Before the start too, to find out how far off the server is.
        sendFlight(controls.steer, controls.climb, controls.held, now);
        const stick = flying ? stickFrom(controls.steer, controls.climb, controls.held) : HANDS_OFF;

        // --- Where everyone is ---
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
        for (const d of planes.values()) {
          if (d.plane.bumps > d.bumps) drawing.show({ what: 'skim', plane: d, hard: d.plane.hit });
          d.bumps = Math.max(d.bumps, d.plane.bumps);
        }

        // --- The camera ---
        const you = planes.get(me) ?? [...planes.values()][0];
        if (you) chase.follow(you.plane, dt);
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

        drawing.draw({ planes: [...planes.values()], camera, dt, time: (now - began) / 1000 });
        renderer.render(scene, camera);

        // --- The screen ---
        drawMarks();
        if (you) drawRadar(you.plane);
        const b = self?.body;
        const share = (b?.boost ?? 0) / BOOST_MAX;
        fill.style.transform = `scaleX(${share.toFixed(3)})`;
        meter.classList.toggle('is-low', !b?.boosting && share * BOOST_MAX < BOOST.needed);
        buttons.boost.style.setProperty('--full', `${(share * 100).toFixed(0)}%`);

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
          latest = state;
          playback.push(state, now);
          const mine = state.planes.find((p) => p.id === me);
          if (mine) {
            timeAnswer(mine.seen, now);
            if (self) {
              // Whatever changes is drawn a little at a time.
              const b = self.body;
              const was = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, nose: b.pitch + loopAngle(b), roll: b.bank + rollAngle(b) };
              self.correct(mine, playback.arrival(state) - lag);
              const c = self.body;
              slack.x += was.x - c.x;
              slack.y += was.y - c.y;
              slack.z += was.z - c.z;
              if (slack.length() > 40) slack.set(0, 0, 0);
              slackTurn.yaw = angleTo(0, slackTurn.yaw + was.yaw - c.yaw);
              slackTurn.nose = angleTo(0, slackTurn.nose + was.nose - c.pitch - loopAngle(c));
              slackTurn.roll = angleTo(0, slackTurn.roll + was.roll - c.bank - rollAngle(c));
            }
          }
          setText(clock, clockText(state.phase === 'play' ? state.clock : state.phase === 'ready' ? PLAY_SECONDS : 0));
          const text = bannerText(state);
          setText(banner, text);
          banner.hidden = text === '';
          const hint = helpText(state, controls.using);
          setText(help, hint);
          help.hidden = hint === '';
          for (const [id, row] of rows) row.hidden = !state.planes.some((p) => p.id === id);
          track.setAttribute('aria-valuenow', String(Math.round(self?.body.boost ?? 0)));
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
