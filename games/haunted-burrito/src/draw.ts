import { ceilingAt, floorAt, slopeOf } from './burrito.ts';
import { drawFood, drawGhost, INK } from './food.ts';
import type { Look } from './food.ts';
import type { BiteView, FillingKind, PlayerView, Side } from './shared.ts';
import { clamp, mix } from './shared.ts';
import { HALF_HEIGHT, HALF_LENGTH, HANG_SECONDS, NUDGE_WAIT, RADIUS, WARNING_SECONDS } from './tuning.ts';
import type { Camera } from './view.ts';

/** Draws one frame. Everything but the background is in the burrito's own units, and tips with it. */

type G = CanvasRenderingContext2D;

export interface Actor extends Look {
  id: string;
  name: string;
  me: boolean;
  x: number;
  y: number;
  mode: PlayerView['mode'];
  grip: number;
  stuck: boolean;
  /** Where whoever they're holding is. */
  arm: { x: number; y: number } | null;
  held: boolean;
  hang: number;
  nudgeIn: number;
  /** A ghost who could nudge someone right now. */
  aiming: boolean;
  squash: number;
}

export interface Crumb { x: number; y: number; vx: number; vy: number; age: number; lasts: number; size: number; color: string }
export interface Ring { x: number; y: number; age: number; color: string }

export interface Scene {
  time: number;
  width: number;
  height: number;
  /** Pixels to a CSS pixel. */
  sharp: number;
  camera: Camera;
  middle: [number, number];
  tilt: number;
  left: number;
  right: number;
  leftOpen: boolean;
  rightOpen: boolean;
  mouth: Side;
  turning: number | null;
  bite: BiteView | null;
  /** Seconds since the teeth last closed. */
  sinceBite: number;
  /** The burrito's all gone. */
  gone: boolean;
  actors: Actor[];
  filling: { kind: FillingKind; x: number; y: number; size: number }[];
  crumbs: Crumb[];
  rings: Ring[];
}

const SHELL = 2.3;
const MOUTH_REACH = 5.6;
/** The same every time for the same number: for spots and grains of rice. */
const scatter = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const dot = (g: G, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
};

export function drawScene(g: G, s: Scene): void {
  g.setTransform(s.sharp, 0, 0, s.sharp, 0, 0);
  drawBackground(g, s);
  const { scale, x, y, pivot } = s.camera;
  g.translate(s.middle[0], s.middle[1]);
  g.scale(scale, scale);
  g.translate(-x, -y);
  // Turning it around gives it a wobble.
  const wobble = s.turning === null ? 0 : Math.sin(s.turning * Math.PI * 4) * 0.07 * Math.sin(s.turning * Math.PI);
  g.rotate(s.tilt + wobble);
  g.translate(-pivot, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const jaw = jawFor(s);
  const hands = handSpots(s);
  for (const hand of hands) drawArm(g, hand);
  if (!s.gone) {
    drawInside(g, s);
    if (s.bite) drawDoomed(g, s, s.bite, 'inside');
  }
  drawMouth(g, s, jaw, 'back');
  if (!s.gone) {
    for (const f of s.filling) drawFilling(g, f);
    for (const a of s.actors) if (a.mode === 'in') drawActor(g, a);
    drawShell(g, s);
    if (s.bite) {
      drawDoomed(g, s, s.bite, 'tortilla');
      drawToothMarks(g, s, s.bite);
    }
  }
  for (const hand of hands) drawFingers(g, hand);
  drawMouth(g, s, jaw, 'front');
  // In front of the hands and the mouth, so you can see who needs pulling in.
  for (const a of s.actors) if (a.mode === 'hang') drawActor(g, a);
  for (const a of s.actors) if (a.mode === 'ghost') drawActor(g, a);
  for (const c of s.crumbs) drawCrumb(g, c);
  for (const r of s.rings) drawRing(g, r);
  drawSigns(g, s);
}

function drawBackground(g: G, s: Scene) {
  const { width: w, height: h, time } = s;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2b1650');
  sky.addColorStop(0.6, '#5b2a7a');
  sky.addColorStop(1, '#8a3f7c');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(s.middle[0], s.middle[1], 10, s.middle[0], s.middle[1], Math.max(w, h) * 0.55);
  glow.addColorStop(0, '#ffb86b55');
  glow.addColorStop(1, '#ffb86b00');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  // Little wisps, drifting up.
  for (let i = 0; i < 14; i++) {
    const size = 5 + scatter(i) * 12;
    const x = scatter(i + 40) * w + Math.sin(time * 0.5 + i) * 14;
    const y = h + 40 - ((time * (9 + scatter(i + 9) * 14) + scatter(i + 70) * (h + 80)) % (h + 80));
    dot(g, x, y, size);
    g.fillStyle = '#ffffff12';
    g.fill();
  }
}

// --- The burrito ---

const STEP = 0.8;
/** The lining from one end to the other. */
function* along(from: number, to: number) {
  for (let x = from; x < to; x += STEP) yield x;
  yield to;
}

/** A bitten edge: three toothy scoops, from one side to the other. */
function scoops(g: G, x: number, y0: number, y1: number, into: number) {
  const size = (y1 - y0) / 3;
  for (let i = 0; i < 3; i++) g.quadraticCurveTo(x + into, y0 + size * (i + 0.5), x, y0 + size * (i + 1));
}

/** The inside, up to the lining. */
function insidePath(g: G, s: Scene) {
  g.beginPath();
  g.moveTo(s.left, ceilingAt(s.left));
  for (const x of along(s.left, s.right)) g.lineTo(x, ceilingAt(x));
  if (s.rightOpen) scoops(g, s.right, ceilingAt(s.right), floorAt(s.right), -1.7);
  else g.quadraticCurveTo(s.right + 1.4, 0, s.right, floorAt(s.right));
  for (const x of [...along(s.left, s.right)].reverse()) g.lineTo(x, floorAt(x));
  if (s.leftOpen) scoops(g, s.left, floorAt(s.left), ceilingAt(s.left), 1.7);
  else g.quadraticCurveTo(s.left - 1.4, 0, s.left, ceilingAt(s.left));
  g.closePath();
}

function drawInside(g: G, s: Scene) {
  g.save();
  insidePath(g, s);
  const wall = g.createLinearGradient(0, -HALF_HEIGHT, 0, HALF_HEIGHT);
  wall.addColorStop(0, '#5e3462');
  wall.addColorStop(0.55, '#794669');
  wall.addColorStop(1, '#a8664f');
  g.fillStyle = wall;
  g.fill();
  g.clip();
  // Rice and salad pressed against the back, dim enough to see everyone in front of it.
  for (let i = 0; i < 110; i++) {
    const x = (scatter(i) - 0.5) * HALF_LENGTH * 2;
    if (x < s.left - 1 || x > s.right + 1) continue;
    const y = (scatter(i + 200) - 0.5) * HALF_HEIGHT * 2;
    const kind = scatter(i + 400);
    if (kind < 0.7) {
      dot(g, x, y, 0.62, 0.24, scatter(i + 600) * 3);
      g.fillStyle = '#ffeccc26';
    } else {
      dot(g, x, y, 1.5 + kind, 0.7 + kind * 0.4, scatter(i + 600) * 3);
      g.fillStyle = kind < 0.85 ? '#8fcf5a20' : '#ff8f5a20';
    }
    g.fill();
  }
  g.restore();
}

/** The tortilla's top and bottom, joined round any end that's still closed. `out` is how far outside the lining to draw. */
function shellPath(g: G, s: Scene, out: number) {
  const there = [...along(s.left, s.right)];
  const back = [...there].reverse();
  /** A point this far out from the lining, straight out of it even where the ends curve in. */
  const edge = (at: (x: number) => number, up: Side, x: number): [number, number] => {
    const slope = slopeOf(at, x);
    const flat = 1 / Math.hypot(1, slope);
    // A bitten end is cut straight across.
    const lean = (x === s.left && s.leftOpen) || (x === s.right && s.rightOpen) ? 0 : up * slope * flat * out;
    return [x + lean, at(x) - up * flat * out];
  };
  const top = (x: number) => edge(ceilingAt, 1, x);
  const bottom = (x: number) => edge(floorAt, -1, x);
  const round = (side: Side, from: [number, number], to: [number, number]) => {
    const past = (side === 1 ? s.right : s.left) + side * (1.1 + out * 1.25);
    g.bezierCurveTo(past, from[1] * 0.55, past, to[1] * 0.55, ...to);
  };
  const alongTop = () => there.forEach((x) => g.lineTo(...top(x)));
  const alongBottom = () => back.forEach((x) => g.lineTo(...bottom(x)));
  g.beginPath();
  if (s.rightOpen) {
    // From one side of the open end, round the other end if that's closed, and back.
    g.moveTo(...bottom(s.right));
    alongBottom();
    if (s.leftOpen) g.moveTo(...top(s.left));
    else round(-1, bottom(s.left), top(s.left));
    alongTop();
    return;
  }
  g.moveTo(...top(s.left));
  alongTop();
  round(1, top(s.right), bottom(s.right));
  alongBottom();
  if (s.leftOpen) return;
  round(-1, bottom(s.left), top(s.left));
  g.closePath();
}

function drawShell(g: G, s: Scene) {
  g.save();
  g.lineCap = 'butt';
  for (const [color, width] of [[INK, SHELL + 0.9], ['#f2c784', SHELL], ['#fbe0ad', SHELL * 0.45]] as const) {
    shellPath(g, s, SHELL / 2);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  // The soft lining.
  shellPath(g, s, 0.1);
  g.strokeStyle = '#ffeec9';
  g.lineWidth = 0.42;
  g.stroke();
  // Toasted spots.
  for (let i = 0; i < 34; i++) {
    const x = (scatter(i + 900) - 0.5) * (HALF_LENGTH * 2 - 6);
    const size = 0.5 + scatter(i + 950) * 0.8;
    if (x - size < s.left || x + size > s.right) continue;
    const up = i % 2 === 0;
    dot(g, x, up ? ceilingAt(x) - 0.75 - scatter(i) * 0.9 : floorAt(x) + 0.75 + scatter(i) * 0.9, size, size * 0.42);
    g.fillStyle = i % 3 ? '#c98a4488' : '#a5632c80';
    g.fill();
  }
  // Fresh tooth marks on the open ends.
  for (const [open, x, side] of [[s.leftOpen, s.left, -1], [s.rightOpen, s.right, 1]] as const) {
    if (!open) continue;
    for (const y of [ceilingAt(x) - SHELL / 2, floorAt(x) + SHELL / 2]) {
      g.beginPath();
      g.moveTo(x, y - SHELL / 2 - 0.3);
      g.quadraticCurveTo(x - side * 1, y - SHELL / 4, x, y);
      g.quadraticCurveTo(x - side * 1, y + SHELL / 4, x, y + SHELL / 2 + 0.3);
      g.closePath();
      g.fillStyle = INK;
      g.fill();
    }
  }
  g.restore();
}

/** The doomed part of the burrito glows red: the inside from behind everyone, so their faces show, and then the tortilla. */
function drawDoomed(g: G, s: Scene, bite: BiteView, part: 'inside' | 'tortilla') {
  const near = 1 - bite.left / WARNING_SECONDS;
  const deep = HALF_HEIGHT + SHELL + 4;
  g.save();
  g.beginPath();
  g.rect(bite.from - (bite.side === -1 ? 6 : 0), -deep, bite.to - bite.from + 6, deep * 2);
  g.clip();
  g.lineCap = 'butt';
  g.fillStyle = `rgba(255, 60, 60, ${0.26 + 0.2 * flashFor(s, near) + 0.12 * near})`;
  g.strokeStyle = g.fillStyle;
  if (part === 'inside') {
    insidePath(g, s);
    g.fill();
  } else {
    shellPath(g, s, SHELL / 2);
    g.lineWidth = SHELL;
    g.stroke();
  }
  g.restore();
}
const flashFor = (s: Scene, near: number) => 0.55 + 0.45 * Math.sin(s.time * mix(9, 26, near));

/** Glowing marks round what the next bite takes, flashing faster as it gets closer. */
function drawToothMarks(g: G, s: Scene, bite: BiteView) {
  const line = bite.side === -1 ? bite.to : bite.from;
  const near = 1 - bite.left / WARNING_SECONDS;
  const flash = flashFor(s, near);
  const [top, bottom] = [-HALF_HEIGHT - SHELL, HALF_HEIGHT + SHELL];
  g.save();
  if (!bite.last) {
    const teeth = 7;
    const size = (bottom - top) / teeth;
    for (const [color, width, blur] of [['#ff5a3c', 1.3, 14], ['#fff3b0', 0.55, 0]] as const) {
      g.beginPath();
      g.moveTo(line, top);
      // Little curved bites. The line itself is where it cuts.
      for (let i = 0; i < teeth; i++) g.quadraticCurveTo(line - bite.side * 1.5, top + size * (i + 0.5), line, top + size * (i + 1));
      g.strokeStyle = color;
      g.lineWidth = width;
      g.shadowColor = '#ffcf5a';
      g.shadowBlur = blur * (0.6 + flash) * s.sharp;
      g.globalAlpha = 0.55 + 0.45 * flash;
      g.stroke();
    }
  }
  g.restore();
}

const FILLING_COLORS: Record<FillingKind, [main: string, light: string]> = { corn: ['#ffd23f', '#fff0a0'], onion: ['#d9a4e8', '#f7e4ff'], olive: ['#5d7a3a', '#a9c06a'] };

function drawFilling(g: G, f: Scene['filling'][number]) {
  const [main, light] = FILLING_COLORS[f.kind];
  g.save();
  g.translate(f.x, f.y);
  // It rolls as it goes.
  g.rotate(f.x / f.size);
  g.scale(f.size, f.size);
  g.strokeStyle = INK;
  g.lineWidth = 0.17;
  g.fillStyle = main;
  if (f.kind === 'corn') {
    g.beginPath();
    g.moveTo(-0.35, 0.92);
    g.bezierCurveTo(-1.3, 0.2, -0.9, -1.05, 0, -0.98);
    g.bezierCurveTo(0.9, -1.05, 1.3, 0.2, 0.35, 0.92);
    g.closePath();
    g.fill();
    g.stroke();
    dot(g, -0.3, -0.35, 0.3, 0.2, -0.6);
    g.fillStyle = light;
    g.fill();
  } else if (f.kind === 'onion') {
    for (const [size, color] of [[0.95, main], [0.66, light], [0.36, main]] as const) {
      dot(g, 0, 0, size, size * 0.94);
      g.fillStyle = color;
      g.fill();
      g.stroke();
      g.lineWidth = 0.08;
    }
  } else {
    dot(g, 0, 0, 0.93);
    g.fill();
    g.stroke();
    dot(g, 0.1, 0, 0.36);
    g.fillStyle = '#e8503a';
    g.fill();
    dot(g, -0.4, -0.45, 0.22, 0.13, -0.7);
    g.fillStyle = light;
    g.fill();
  }
  g.restore();
}

// --- The eater ---

interface Jaw { x: number; open: number; side: Side; squish: number }

/** Where the mouth is and how wide it's open. */
function jawFor(s: Scene): Jaw {
  const { mouth: side } = s;
  const end = side === -1 ? s.left : s.right;
  let out = 6.8;
  let open = 0.16 + Math.sin(s.time * 2) * 0.02;
  if (s.turning !== null) {
    // Away on one side, and back on the other.
    out += 26 * Math.sin(Math.PI * clamp(s.turning * 1.3 - 0.15, 0, 1));
  } else if (s.bite) {
    const t = 1 - s.bite.left / WARNING_SECONDS;
    open = mix(0.16, 1, clamp(t * 1.6, 0, 1));
    out = mix(6.8, 5.4, t);
    // The last instant: it lunges.
    const lunge = clamp((0.13 - s.bite.left) / 0.13, 0, 1);
    out -= lunge * (MOUTH_REACH + 4);
  } else if (s.sinceBite < 1.6) {
    // Snap shut, then back off, chewing.
    const back = clamp((s.sinceBite - 0.12) / 0.4, 0, 1);
    out = mix(-1.5, 6.8, back * back * (3 - 2 * back));
    open = s.sinceBite < 0.08 ? mix(1, 0.1, s.sinceBite / 0.08) : 0.12 + Math.abs(Math.sin(s.sinceBite * 13)) * 0.12;
  }
  if (s.gone) open = 0.12 + Math.abs(Math.sin(s.time * 6)) * 0.05;
  return { x: end + side * out, open, side, squish: s.sinceBite < 1.6 ? Math.sin(s.sinceBite * 26) * 0.03 : 0 };
}

/**
 * Only a mouth, with a napkin under it. The back half is behind the burrito and the front half in
 * front, so the end goes inside.
 */
function drawMouth(g: G, s: Scene, jaw: Jaw, part: 'back' | 'front') {
  const wide = 5.4 * (1 + jaw.squish) * mix(1.12, 1, jaw.open);
  const tall = mix(1.1, 11.2, jaw.open);
  const smile = (1 - jaw.open) * 1.5;
  g.save();
  g.translate(jaw.x, 0);
  // The near side, in front, is the one away from the burrito.
  g.scale(jaw.side, 1);
  const lips = () => {
    g.beginPath();
    g.moveTo(-wide, -smile);
    g.bezierCurveTo(-wide * 0.75, -tall * 1.3 - smile * 0.3, wide * 0.75, -tall * 1.3 - smile * 0.3, wide, -smile);
    g.bezierCurveTo(wide * 0.75, tall * 1.3 + smile * 1.5, -wide * 0.75, tall * 1.3 + smile * 1.5, -wide, -smile);
    g.closePath();
  };
  if (part === 'back') {
    // The napkin, tucked in under the chin.
    const chin = tall + 2.2 + smile * 0.6;
    g.save();
    g.rotate(Math.sin(s.time * 1.7) * 0.02);
    const napkin = new Path2D(`M-4.6 ${chin - 1.4}Q0 ${chin + 0.8} 4.6 ${chin - 1.4}L3.4 ${chin + 2.6}L0.2 ${chin + 3.9}L-3.4 ${chin + 2.6}Z`);
    g.fillStyle = '#fffaf0';
    g.fill(napkin);
    g.save();
    g.clip(napkin);
    g.strokeStyle = '#ff6f6faa';
    g.lineWidth = 0.6;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(i * 1.7, chin - 3);
      g.lineTo(i * 1.7, chin + 6);
      g.moveTo(-6, chin + i * 1.7);
      g.lineTo(6, chin + i * 1.7);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 0.42;
    g.stroke(napkin);
    g.restore();

    lips();
    g.fillStyle = '#5e1636';
    g.fill();
    g.save();
    g.clip();
    dot(g, 1, tall + smile * 0.5, wide * 0.8, tall * 0.55 + 0.4);
    g.fillStyle = '#ff7d8e';
    g.fill();
    g.restore();
    drawTeeth(g, jaw, wide, tall, smile, lips);
  } else {
    g.save();
    // Only the half away from the burrito, unless it's shut.
    if (jaw.open > 0.45) {
      g.beginPath();
      g.rect(-wide * 0.2, -40, 60, 80);
      g.clip();
    }
    drawTeeth(g, jaw, wide, tall, smile, lips);
    g.restore();
  }
  g.restore();
}

function drawTeeth(g: G, jaw: Jaw, wide: number, tall: number, smile: number, lips: () => void) {
  g.save();
  lips();
  g.clip();
  if (jaw.open <= 0.45) {
    lips();
    g.fillStyle = '#5e1636';
    g.fill();
  }
  g.fillStyle = '#fffdf4';
  g.strokeStyle = '#c9b9a8';
  g.lineWidth = 0.16;
  const long = mix(1, 2.7, jaw.open);
  for (const up of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const x = (i * wide) / 2.7;
      const edge = up * tall * (1 - (Math.abs(i) / 3.1) ** 2 * 0.75) * 0.98 + (up === 1 ? smile * 0.7 : -smile * 0.3);
      g.beginPath();
      g.roundRect(x - wide / 5.6, up === -1 ? edge - 1 : edge - long + 0.2, wide / 2.8, long + 0.8, 0.55);
      g.fill();
      g.stroke();
    }
  }
  g.restore();
  lips();
  g.strokeStyle = INK;
  g.lineWidth = 2.2;
  g.stroke();
  g.strokeStyle = '#f0476a';
  g.lineWidth = 1.5;
  g.stroke();
  g.strokeStyle = '#ff9fb0';
  g.lineWidth = 0.35;
  g.stroke();
}

interface Hand { x: number; down: number; lean: number }

/** Two gloves, holding what's left from underneath. They let go while it's turned around. */
function handSpots(s: Scene): Hand[] {
  const long = s.right - s.left;
  const middle = (s.left + s.right) / 2;
  const away = s.turning === null ? 0 : Math.sin(Math.PI * s.turning);
  const drop = s.gone ? 7 : away * 7;
  // A squeeze as it tips.
  const spread = Math.max(3.1, long * 0.27);
  return ([-1, 1] as const).map((side) => ({ x: middle + side * spread + side * away * 3, down: drop, lean: side * 0.28 }));
}

const GLOVE = '#fff8ec';
function drawArm(g: G, { x, down, lean }: Hand) {
  g.save();
  g.translate(x, HALF_HEIGHT + SHELL + 1.7 + down);
  g.rotate(-lean);
  for (const [color, width] of [[INK, 5.2], ['#ff8a3c', 4.4]] as const) {
    g.beginPath();
    g.moveTo(0, 3.6);
    g.lineTo(0, 90);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  g.beginPath();
  g.roundRect(-2.9, 1.7, 5.8, 1.8, 0.8);
  g.fillStyle = GLOVE;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.4;
  g.stroke();
  // The palm, behind.
  dot(g, 0, 0, 3.3, 2.7);
  g.fill();
  g.stroke();
  g.restore();
}

function drawFingers(g: G, { x, down, lean }: Hand) {
  g.save();
  g.translate(x, HALF_HEIGHT + SHELL + 0.7 + down);
  g.rotate(-lean * 0.4);
  g.fillStyle = GLOVE;
  g.strokeStyle = INK;
  g.lineWidth = 0.4;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.roundRect(-3 + i * 1.55, -2.1 + Math.abs(i - 1.5) * 0.3, 1.45, 3.5, 0.72);
    g.fill();
    g.stroke();
  }
  g.restore();
}

// --- Everyone ---

function drawActor(g: G, a: Actor) {
  g.save();
  g.translate(a.x, a.y);
  if (a.mode === 'ghost') {
    g.translate(0, Math.sin(a.time * 2.6 + a.color.charCodeAt(2)) * 0.35);
    drawGhost(g, a, a.me);
    g.restore();
    return;
  }
  const reach = (x: number, y: number) => {
    for (const [color, width] of [[INK, 0.95], [a.color, 0.55]] as const) {
      g.beginPath();
      g.moveTo(Math.sign(x) * 0.9, 0.2);
      g.lineTo(x, y);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    dot(g, x, y, 0.62);
    g.fillStyle = a.color;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.22;
    g.stroke();
  };
  if (a.mode === 'hang') {
    // Fingertips on the edge above, legs swinging.
    g.rotate(Math.sin(a.time * 7) * 0.12);
    reach(a.face * 0.9, -RADIUS * 1.45);
    reach(a.face * 2, -RADIUS * 1.35);
  } else if (a.stuck) {
    // Hands on whichever is closer: the floor, the ceiling, or a closed end.
    const [below, above] = [floorAt(a.x) - a.y, a.y - ceilingAt(a.x)];
    const y = Math.min(below, above) < RADIUS * 2.2 ? (below <= above ? below : -above) : 0;
    const wide = y === 0 ? RADIUS * 1.4 : RADIUS * 1.02;
    // Worn-out arms shake.
    const shake = a.grip < 0.3 ? Math.sin(a.time * 60) * 0.12 : 0;
    g.translate(shake, 0);
    reach(-wide, y * 0.96);
    if (!a.arm) reach(wide, y * 0.96);
  }
  if (a.arm) {
    const [dx, dy] = [a.arm.x - a.x, a.arm.y - a.y];
    const far = Math.hypot(dx, dy) || 1;
    const long = Math.max(RADIUS, far - RADIUS * 0.8);
    reach((dx / far) * long, (dy / far) * long);
  }
  g.save();
  g.translate(0, RADIUS);
  g.scale(1 + a.squash * 0.5, 1 - a.squash);
  g.translate(0, -RADIUS);
  drawFood(g, a);
  g.restore();
  g.restore();
}

/** Names, meters and hints, level with the screen and on top of everything. */
function drawSigns(g: G, s: Scene) {
  // Never smaller than this on the screen, even on a phone.
  const size = Math.max(1.5, 10.5 / s.camera.scale);
  const upright = -s.tilt;
  // Ghosts' names go underneath, and yours on top.
  const rank = (a: Actor) => (a.me ? 2 : a.mode === 'ghost' ? 0 : 1);
  const order = [...s.actors].sort((a, b) => rank(a) - rank(b));
  for (const a of order) {
    g.save();
    g.translate(a.x, a.y);
    g.rotate(upright);
    if (a.me && a.mode === 'in' && (a.grip < 0.995 || a.stuck || a.arm)) meter(g, a.grip, a.grip > 0.5 ? '#8dff6a' : a.grip > 0.22 ? '#ffd23f' : '#ff5a4a');
    if (a.mode === 'hang' && a.hang > 0) meter(g, a.hang / HANG_SECONDS, '#ff5a4a');
    if (a.me && a.mode === 'ghost' && a.nudgeIn > 0) meter(g, 1 - a.nudgeIn / NUDGE_WAIT, '#d9c4ff');
    if (a.aiming) {
      g.beginPath();
      g.arc(0, 0, RADIUS + 1.1, 0, Math.PI * 2);
      g.setLineDash([0.9, 0.9]);
      g.lineDashOffset = -s.time * 4;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 0.4;
      g.stroke();
      g.setLineDash([]);
    }
    g.font = `800 ${a.me ? size * 1.15 : size}px 'Nunito Variable', sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const y = -RADIUS - 0.9 - size * 0.65;
    if (a.held && a.me) sign(g, '◀ Wiggle! ▶', y - size * 1.5, size * 1.15, '#ffe14d');
    const width = g.measureText(a.name).width + size * 0.8;
    g.globalAlpha = a.mode === 'ghost' && !a.me ? 0.6 : 1;
    g.beginPath();
    g.roundRect(-width / 2, y - size * 0.66, width, size * 1.32, size * 0.66);
    g.fillStyle = a.me ? a.color : '#2a1230d9';
    g.fill();
    g.strokeStyle = a.me ? INK : a.color;
    g.lineWidth = size * 0.13;
    g.stroke();
    g.fillStyle = a.me ? INK : '#fff';
    g.fillText(a.name, 0, y + size * 0.06);
    g.restore();
  }
}

function sign(g: G, text: string, y: number, size: number, color: string) {
  g.save();
  g.font = `400 ${size * 1.1}px 'Lilita One', sans-serif`;
  g.strokeStyle = INK;
  g.lineWidth = size * 0.3;
  g.strokeText(text, 0, y);
  g.fillStyle = color;
  g.fillText(text, 0, y);
  g.restore();
}

/** A ring round someone that empties. */
function meter(g: G, share: number, color: string) {
  g.save();
  g.lineCap = 'butt';
  const r = RADIUS + 1.15;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.strokeStyle = '#2a1230b0';
  g.lineWidth = 0.95;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(share, 0, 1));
  g.strokeStyle = color;
  g.lineWidth = 0.6;
  g.stroke();
  g.restore();
}

function drawCrumb(g: G, c: Crumb) {
  g.save();
  g.globalAlpha = clamp(2 * (1 - c.age / c.lasts), 0, 1);
  dot(g, c.x, c.y, c.size, c.size * 0.75, c.age * 7);
  g.fillStyle = c.color;
  g.fill();
  g.restore();
}

export const RING_SECONDS = 0.5;
/** A cartoon pop. */
function drawRing(g: G, r: Ring) {
  const t = r.age / RING_SECONDS;
  g.save();
  g.globalAlpha = 1 - t;
  g.strokeStyle = r.color;
  g.lineWidth = 0.9 * (1 - t) + 0.15;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.beginPath();
    g.moveTo(r.x + Math.cos(a) * (1.6 + t * 3), r.y + Math.sin(a) * (1.6 + t * 3));
    g.lineTo(r.x + Math.cos(a) * (2.4 + t * 5.5), r.y + Math.sin(a) * (2.4 + t * 5.5));
    g.stroke();
  }
  g.restore();
}
