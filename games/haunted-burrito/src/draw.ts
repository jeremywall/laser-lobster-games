import { ceilingAt, ceilingIn, floorIn, groundOf, hasCeiling, isWet, slopeOf, squeezeWidth, squirts, tumblesOut, turnOf } from './burrito.ts';
import { drawFood, drawGhost, INK } from './food.ts';
import type { Look } from './food.ts';
import type { BiteView, Drop, FillingKind, Meal, PlayerView, Side, Trouble } from './shared.ts';
import { clamp, mix } from './shared.ts';
import {
  FALL_SECONDS, FLOOR_ROOM, FLOOR_SECONDS, HANG_SECONDS, NUDGE_WAIT, PICKUP_SECONDS, RADIUS, SAUCE_DEPTH, SHAPES, SLIME_SECONDS, SLIME_SIZE, TROUBLE_WARNING, WARNING_SECONDS,
} from './tuning.ts';
import type { Camera } from './view.ts';

/**
 * Draws one frame. Everything but the background is in the burrito's own units, and tips with it.
 * People's spots here are always by the screen, so they stay the right way up while it's turned over.
 */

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
  /** Where a cheese's stretched arm has got to. */
  reel: { x: number; y: number } | null;
  /** Which end they're on the floor by. */
  outside: Side;
  /** One of your own decoys, which you can see through. */
  mine: boolean;
  held: boolean;
  hang: number;
  nudgeIn: number;
  /** A ghost who could nudge someone right now. */
  aiming: boolean;
  squash: number;
}

export interface Crumb { x: number; y: number; vx: number; vy: number; age: number; lasts: number; size: number; color: string }
/** A cartoon pop, this many times its usual size. */
export interface Ring { x: number; y: number; age: number; color: string; size: number }
/** A word that jumps out of someone doing a trick. */
export interface Shout { x: number; y: number; age: number; text: string; color: string }

export interface Scene {
  time: number;
  width: number;
  height: number;
  /** Pixels to a CSS pixel. */
  sharp: number;
  camera: Camera;
  middle: [number, number];
  meal: Meal;
  tilt: number;
  left: number;
  right: number;
  leftOpen: boolean;
  rightOpen: boolean;
  mouth: Side;
  turning: number | null;
  bite: BiteView | null;
  trouble: Trouble | null;
  drop: Drop | null;
  slime: { x: number; left: number }[];
  /** Seconds since the teeth last closed. */
  sinceBite: number;
  /** The burrito's all gone. */
  gone: boolean;
  actors: Actor[];
  filling: { kind: FillingKind; x: number; y: number; size: number }[];
  crumbs: Crumb[];
  rings: Ring[];
  shouts: Shout[];
}

const SHELL = 2.3;
const MOUTH_REACH = 5.6;
/** The same every time for the same number: for spots and grains of rice. */
const scatter = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** What each food's made of: its outside, a lighter stripe along it, the lining, the toasted spots, and the back wall from top to bottom. */
const LOOKS: Record<Meal, { shell: string; light: string; lining: string; spots: [string, string]; wall: [string, string, string] }> = {
  burrito: { shell: '#f2c784', light: '#fbe0ad', lining: '#ffeec9', spots: ['#c98a4488', '#a5632c80'], wall: ['#5e3462', '#794669', '#a8664f'] },
  taco: { shell: '#f2ae2e', light: '#ffd061', lining: '#ffe595', spots: ['#c8791f99', '#a85c1890'], wall: ['#8a4f3c', '#96583a', '#b3712f'] },
  sub: { shell: '#d08d43', light: '#ecbd78', lining: '#fff3d6', spots: ['#fff0c8cc', '#f6dca0cc'], wall: ['#4c3a63', '#6d4460', '#94614e'] },
};

/** The top of the inside: the ceiling, or a taco's rim, though there's nothing there. */
const roofOf = (s: Scene, x: number) => (hasCeiling(s) ? ceilingIn(s, x) : ceilingAt(x, s.meal));
/** How tall the food's drawn while it's being turned over: 1 is as usual, and -1 upside down. It never goes quite flat. */
const flipOf = (s: Scene) => { const turn = turnOf(s.trouble); return (turn >= 0 ? 1 : -1) * Math.max(0.14, Math.abs(turn)); };
/** The bottom and the top of the inside, as they are on the screen. */
const lowOf = (s: Scene, x: number) => { const flip = flipOf(s); return flip > 0 ? floorIn(s, x) * flip : roofOf(s, x) * flip; };
const highOf = (s: Scene, x: number) => { const flip = flipOf(s); return flip > 0 ? roofOf(s, x) * flip : floorIn(s, x) * flip; };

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
  // Turning it around gives it a wobble, and so does losing hold of it.
  const wobble = s.turning !== null ? Math.sin(s.turning * Math.PI * 4) * 0.07 * Math.sin(s.turning * Math.PI)
    : s.drop?.stage === 'fumble' ? Math.sin(s.time * 13) * 0.035
      : s.trouble?.kind === 'flip' ? Math.sin(s.time * 24) * (s.trouble.left > 0 ? 0.018 : 0.03) : 0;
  g.rotate(s.tilt + wobble);
  g.translate(-pivot, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const jaw = jawFor(s);
  const hands = handSpots(s);
  /** Turned over, or squashed by landing. People aren't. */
  const inFood = (draw: () => void) => {
    g.save();
    g.scale(1, flipOf(s));
    if (s.drop?.stage === 'floor') {
      const since = FLOOR_SECONDS - s.drop.left;
      const ground = groundOf(s.meal);
      g.translate(0, ground);
      g.scale(1, 1 - 0.2 * Math.exp(-6 * since) * Math.cos(since * 18));
      g.translate(0, -ground);
    }
    draw();
    g.restore();
  };
  if (s.drop) drawGround(g, s, s.drop);
  if (s.trouble?.kind === 'sauce') drawBottle(g, s, s.trouble);
  for (const hand of hands) drawArm(g, s, hand);
  if (!s.gone) {
    inFood(() => {
      if (s.meal === 'taco') drawToppings(g, s);
      drawInside(g, s);
      if (s.trouble) drawFlow(g, s, s.trouble);
      for (const p of s.slime) drawSlime(g, s, p);
      if (s.bite) drawDoomed(g, s, s.bite, 'inside');
    });
  }
  drawMouth(g, s, jaw, 'back');
  if (!s.gone) {
    // Behind everyone, so their faces show.
    if (s.trouble?.kind === 'flip' && s.trouble.left > 0) drawTurnArrows(g, s);
    for (const f of s.filling) drawFilling(g, f);
    for (const a of s.actors) if (a.mode === 'in') drawActor(g, s, a);
    inFood(() => {
      if (s.trouble?.kind === 'sauce') drawSauce(g, s, s.trouble);
      drawShell(g, s);
      if (s.trouble?.kind === 'flip' && s.meal === 'taco') drawNapkin(g, s, s.trouble);
      if (s.drop) drawSplits(g, s, s.drop);
      if (s.bite) {
        drawDoomed(g, s, s.bite, 'tortilla');
        drawToothMarks(g, s, s.bite);
      }
    });
  }
  for (const hand of hands) drawFingers(g, s, hand);
  drawMouth(g, s, jaw, 'front');
  // In front of the hands and the mouth, so you can see who needs pulling in.
  for (const a of s.actors) if (a.mode === 'hang' || a.mode === 'floor') drawActor(g, s, a);
  for (const a of s.actors) if (a.mode === 'ghost') drawActor(g, s, a);
  for (const c of s.crumbs) drawCrumb(g, c);
  for (const r of s.rings) drawRing(g, r);
  drawSigns(g, s);
  for (const w of s.shouts) drawShout(g, s, w);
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
  g.moveTo(s.left, roofOf(s, s.left));
  for (const x of along(s.left, s.right)) g.lineTo(x, roofOf(s, x));
  if (s.rightOpen) scoops(g, s.right, roofOf(s, s.right), floorIn(s, s.right), -1.7);
  else g.quadraticCurveTo(s.right + 1.4, 0, s.right, floorIn(s, s.right));
  for (const x of [...along(s.left, s.right)].reverse()) g.lineTo(x, floorIn(s, x));
  if (s.leftOpen) scoops(g, s.left, floorIn(s, s.left), roofOf(s, s.left), 1.7);
  else g.quadraticCurveTo(s.left - 1.4, 0, s.left, roofOf(s, s.left));
  g.closePath();
}

function drawInside(g: G, s: Scene) {
  g.save();
  insidePath(g, s);
  const { half, high } = SHAPES[s.meal];
  const wall = g.createLinearGradient(0, -high, 0, high);
  LOOKS[s.meal].wall.forEach((color, i) => wall.addColorStop([0, 0.55, 1][i]!, color));
  g.fillStyle = wall;
  g.fill();
  g.clip();
  // Rice and salad pressed against the back, dim enough to see everyone in front of it.
  for (let i = 0; i < 110; i++) {
    const x = (scatter(i) - 0.5) * half * 2;
    if (x < s.left - 1 || x > s.right + 1) continue;
    const y = (scatter(i + 200) - 0.5) * high * 2;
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
  const top = (x: number) => edge((at) => ceilingIn(s, at), 1, x);
  const bottom = (x: number) => edge((at) => floorIn(s, at), -1, x);
  const round = (side: Side, from: [number, number], to: [number, number]) => {
    const past = (side === 1 ? s.right : s.left) + side * (1.1 + out * 1.25);
    g.bezierCurveTo(past, from[1] * 0.55, past, to[1] * 0.55, ...to);
  };
  const alongTop = () => there.forEach((x) => g.lineTo(...top(x)));
  const alongBottom = () => back.forEach((x) => g.lineTo(...bottom(x)));
  g.beginPath();
  if (!hasCeiling(s)) {
    // A taco's one curve, up to the rim at any end that's still there.
    const corner = (x: number, side: Side): [number, number] => [x + side * (0.6 + out * 0.8), ceilingAt(x, s.meal)];
    const [first, last] = [bottom(s.left), bottom(s.right)];
    if (s.leftOpen) g.moveTo(...first);
    else {
      const [x, y] = corner(s.left, -1);
      g.moveTo(x, y);
      g.quadraticCurveTo(x - 0.4, mix(y, first[1], 0.75), ...first);
    }
    for (const x of there) g.lineTo(...bottom(x));
    if (s.rightOpen) return;
    const [x, y] = corner(s.right, 1);
    g.quadraticCurveTo(x + 0.4, mix(y, last[1], 0.75), x, y);
    return;
  }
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
  const look = LOOKS[s.meal];
  g.save();
  g.lineCap = 'butt';
  for (const [color, width] of [[INK, SHELL + 0.9], [look.shell, SHELL], [look.light, SHELL * 0.45]] as const) {
    shellPath(g, s, SHELL / 2);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  // The soft lining.
  shellPath(g, s, 0.1);
  g.strokeStyle = look.lining;
  g.lineWidth = s.meal === 'sub' ? 0.8 : 0.42;
  g.stroke();
  // Toasted spots, or seeds on a sub.
  for (let i = 0; i < 34; i++) {
    const x = (scatter(i + 900) - 0.5) * (SHAPES[s.meal].half * 2 - 6);
    const size = s.meal === 'sub' ? 0.42 : 0.5 + scatter(i + 950) * 0.8;
    if (x - size < s.left || x + size > s.right) continue;
    const up = i % 2 === 0 || s.meal === 'sub';
    if (up && !hasCeiling(s)) continue;
    dot(g, x, up ? ceilingIn(s, x) - 0.75 - scatter(i) * 0.9 : floorIn(s, x) + 0.75 + scatter(i) * 0.9, size, size * 0.42);
    g.fillStyle = look.spots[i % 3 ? 0 : 1];
    g.fill();
  }
  // Fresh tooth marks on the open ends.
  for (const [open, x, side] of [[s.leftOpen, s.left, -1], [s.rightOpen, s.right, 1]] as const) {
    if (!open) continue;
    for (const y of [...(hasCeiling(s) ? [ceilingIn(s, x) - SHELL / 2] : []), floorIn(s, x) + SHELL / 2]) {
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
  const deep = SHAPES[s.meal].high + SHELL + 4;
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
  const [top, bottom] = [-SHAPES[s.meal].high - SHELL, SHAPES[s.meal].high + SHELL];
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

// --- Trouble ---

/** Arrows everywhere the sauce will wash you, a squeeze will squirt you, or a flip will tip you out. */
function drawFlow(g: G, s: Scene, t: Trouble) {
  const way = (x: number): Side | 0 => (t.kind === 'sauce' ? (isWet(t, x) ? t.side : 0) : t.kind === 'flip' ? tumblesOut(s, x) : squirts(s, x));
  const deep = SHAPES[s.meal].high + 2;
  const pulse = 0.55 + 0.45 * Math.sin(s.time * 11);
  g.save();
  insidePath(g, s);
  g.clip();
  const color = t.kind === 'sauce' ? '255, 96, 40' : t.kind === 'flip' ? '196, 130, 255' : '255, 214, 74';
  // The danger, from end to end.
  let from: number | null = null;
  for (let x = s.left; x <= s.right + 0.5; x += 0.5) {
    const inside = x <= s.right && way(x) !== 0;
    if (inside) from ??= x;
    else if (from !== null) {
      g.fillStyle = `rgba(${color}, ${0.16 + 0.14 * pulse})`;
      g.fillRect(from - 0.5, -deep, x - from + 0.5, deep * 2);
      from = null;
    }
  }
  g.strokeStyle = `rgba(255, 244, 205, ${0.45 + 0.3 * pulse})`;
  g.lineWidth = 0.6;
  const gap = t.kind === 'flip' ? 2.4 : 4.4;
  for (let i = Math.floor(s.left / gap) - 1; i * gap < s.right + gap; i++) {
    const side = way(i * gap);
    if (side === 0) continue;
    const x = i * gap + side * ((s.time * 6) % gap);
    if (way(x) !== side || x < s.left || x > s.right) continue;
    g.beginPath();
    g.moveTo(x - side * 0.8, -1.5);
    g.lineTo(x + side * 0.6, 0);
    g.lineTo(x - side * 0.8, 1.5);
    g.stroke();
  }
  if (t.kind === 'squeeze') {
    // Safe and snug.
    const { flat } = squeezeWidth(s);
    g.fillStyle = `rgba(150, 255, 150, ${0.14 + 0.08 * pulse})`;
    g.fillRect(t.x - flat, -deep, flat * 2, deep * 2);
  }
  g.restore();
}

/** How far the bottle's in, 0 to 1. */
const bottleIn = (t: Trouble) => (t.left > 0 ? clamp((TROUBLE_WARNING - t.left) * 2.4, 0, 1) : clamp(t.force * 4, 0, 1));

/** A bottle of hot sauce, tipped up over the top. */
function drawBottle(g: G, s: Scene, t: Trouble) {
  g.save();
  g.translate(t.x, roofOf(s, t.x) - (hasCeiling(s) ? SHELL : 0) - 0.2 - (1 - bottleIn(t)) * 16);
  g.rotate(Math.sin(s.time * 20) * 0.05);
  g.strokeStyle = INK;
  g.lineWidth = 0.4;
  g.fillStyle = '#e23a22';
  g.beginPath();
  g.roundRect(-2.5, -10.5, 5, 7.4, 1.2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.roundRect(-0.9, -3.5, 1.8, 3.6, 0.4);
  g.fillStyle = '#3fa04a';
  g.fill();
  g.stroke();
  g.fillStyle = '#ffe9b8';
  g.fillRect(-2.3, -8.7, 4.6, 3.4);
  // A flame on the label.
  g.fillStyle = '#ff8a2c';
  g.beginPath();
  g.moveTo(0, -5.6);
  g.bezierCurveTo(-1.5, -6, -1.1, -7.2, 0.1, -8.4);
  g.bezierCurveTo(0.2, -7.5, 1.4, -6.6, 0, -5.6);
  g.fill();
  g.restore();
}

/** The sauce itself, over everyone's feet. */
function drawSauce(g: G, s: Scene, t: Trouble) {
  const top = roofOf(s, t.x);
  g.save();
  g.fillStyle = '#e8421fdd';
  g.strokeStyle = '#ff9a4a';
  g.lineWidth = 0.35;
  if (t.left > 0) {
    // A drip at a time, to warn you.
    if (bottleIn(t) >= 1) {
      const fall = (s.time * 1.6) % 1;
      dot(g, t.x, mix(top, floorIn(s, t.x) - 0.6, fall * fall), 0.55, 0.8);
      g.fill();
    }
    g.restore();
    return;
  }
  // The stream, wobbling.
  const wide = 1.5 * t.force;
  g.beginPath();
  g.moveTo(t.x - wide * 0.6, top - 0.5);
  g.quadraticCurveTo(t.x - wide + Math.sin(s.time * 17) * 0.3, 0, t.x - wide, floorIn(s, t.x));
  g.lineTo(t.x + wide, floorIn(s, t.x));
  g.quadraticCurveTo(t.x + wide + Math.sin(s.time * 15) * 0.3, 0, t.x + wide * 0.6, top - 0.5);
  g.closePath();
  g.fill();
  // And the river, running to the mouth.
  const end = t.side === -1 ? s.left : s.right;
  const surface = (x: number) => floorIn(s, x) - SAUCE_DEPTH * t.force * (1 + 0.2 * Math.sin(x * 1.1 - t.side * s.time * 12));
  const [from, to] = t.side === -1 ? [end, t.x] : [t.x, end];
  g.beginPath();
  g.moveTo(from, floorIn(s, from) + 0.3);
  for (const x of along(from, to)) g.lineTo(x, surface(x));
  for (const x of [...along(from, to)].reverse()) g.lineTo(x, floorIn(s, x) + 0.3);
  g.closePath();
  g.fill();
  g.beginPath();
  for (const x of along(from, to)) g.lineTo(x, surface(x));
  g.stroke();
  g.restore();
}

/** A patch of avocado, on the floor. */
function drawSlime(g: G, s: Scene, { x, left }: Scene['slime'][number]) {
  const [from, to] = [Math.max(s.left, x - SLIME_SIZE - 0.3), Math.min(s.right, x + SLIME_SIZE + 0.3)];
  if (to <= from) return;
  g.save();
  g.globalAlpha = clamp(left * 1.5, 0, 1);
  const spread = clamp((SLIME_SECONDS - left) * 5, 0.2, 1);
  const thick = (at: number) => 0.85 * spread * Math.sqrt(Math.max(0, 1 - ((at - x) / (SLIME_SIZE + 0.35)) ** 2));
  g.beginPath();
  g.moveTo(from, floorIn(s, from) + 0.2);
  for (let i = 0; i <= 8; i++) {
    const at = mix(from, to, i / 8);
    g.lineTo(at, floorIn(s, at) - thick(at));
  }
  g.lineTo(to, floorIn(s, to) + 0.2);
  g.closePath();
  g.fillStyle = '#b5e04a';
  g.fill();
  g.strokeStyle = '#5f9a2c';
  g.lineWidth = 0.25;
  g.stroke();
  dot(g, x - 0.6, floorIn(s, x) - 0.45 * spread, 0.6, 0.14);
  g.fillStyle = '#f4ffcc';
  g.fill();
  g.restore();
}

/** Two arrows chasing each other round, the way it's about to go over. */
function drawTurnArrows(g: G, s: Scene) {
  const middle = (s.left + s.right) / 2;
  g.save();
  g.translate(middle, 0);
  g.globalAlpha = 0.65 + 0.35 * Math.sin(s.time * 11);
  for (const [color, width] of [[INK, 1.7], ['#e9d2ff', 0.95]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (const side of [-1, 1] as const) {
      const [rx, ry] = [3.4, SHAPES[s.meal].high + SHELL + 1.4];
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, side === 1 ? -1.25 : Math.PI - 1.25, side === 1 ? 1.25 : Math.PI + 1.25);
      const [x, y] = [side * rx * Math.cos(1.25), side * ry * Math.sin(1.25)];
      g.moveTo(x + side * 2.2, y - side * 0.4);
      g.lineTo(x, y);
      g.lineTo(x + side * 0.4, y - side * 2.6);
      g.stroke();
    }
  }
  g.restore();
}

/** Red and white checks, for the napkins. */
function checks(g: G, x0: number, y0: number, x1: number, y1: number, size: number) {
  g.fillStyle = '#fffaf0';
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.fillStyle = '#ff6f6f88';
  for (let x = Math.floor(x0 / size) * size; x < x1; x += size * 2) g.fillRect(x, y0, size, y1 - y0);
  for (let y = Math.floor(y0 / size) * size; y < y1; y += size * 2) g.fillRect(x0, y, x1 - x0, size);
}

/** Held over the top of a taco while it's upside down, so nobody falls out. */
function drawNapkin(g: G, s: Scene, t: Trouble) {
  const over = t.left > 0 ? clamp((TROUBLE_WARNING - t.left) * 1.3, 0, 1) : clamp(t.force * 5, 0, 1);
  if (over === 0) return;
  g.save();
  g.translate(0, -(1 - over) * 18);
  const [from, to] = [s.left - 1.6, s.right + 1.6];
  const points = [...along(from, to)];
  g.beginPath();
  points.forEach((x) => g.lineTo(x, ceilingAt(x, s.meal) - 0.1));
  points.reverse().forEach((x) => g.lineTo(x, ceilingAt(x, s.meal) - 2.1 - 0.35 * Math.sin(x * 1.3 + s.time * 3)));
  g.closePath();
  g.strokeStyle = INK;
  g.lineWidth = 0.9;
  g.stroke();
  g.clip();
  checks(g, from - 1, -SHAPES[s.meal].high - 4, to + 1, 0, 1.1);
  g.restore();
}

// --- Dropped ---

/** The kitchen floor, which comes up to meet it. */
function drawGround(g: G, s: Scene, drop: Drop) {
  if (drop.stage === 'fumble') return;
  const away = drop.stage === 'fall' ? (drop.left / FALL_SECONDS) ** 0.7 : drop.stage === 'pickup' ? (1 - drop.left / PICKUP_SECONDS) ** 2 : 0;
  const middle = (s.left + s.right) / 2;
  const wide = 190;
  g.save();
  g.translate(middle, groundOf(s.meal) + 0.3 + away * 50);
  const tiles = g.createLinearGradient(0, 0, 0, 26);
  tiles.addColorStop(0, '#8fd0c4');
  tiles.addColorStop(1, '#4a8f96');
  g.fillStyle = tiles;
  g.fillRect(-wide, 0, wide * 2, 120);
  g.strokeStyle = '#ffffff50';
  g.lineWidth = 0.35;
  g.beginPath();
  for (let i = -16; i <= 16; i++) {
    g.moveTo(i * 9, 0);
    g.lineTo(i * 26, 60);
  }
  for (const y of [2.6, 7.5, 16, 30]) {
    g.moveTo(-wide, y);
    g.lineTo(wide, y);
  }
  g.stroke();
  g.fillStyle = INK;
  g.fillRect(-wide, -0.25, wide * 2, 0.5);
  // Where it's fallen, and a few bits of filling that fell out.
  dot(g, 0, 1.1, (s.right - s.left) / 2 + 3, 1.1);
  g.fillStyle = '#2a123055';
  g.fill();
  const half = (s.right - s.left) / 2;
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    dot(g, side * (half + 1 + scatter(i + 20) * (FLOOR_ROOM - 2)), 0.5 + scatter(i + 60) * 2.4, 0.45 + scatter(i) * 0.4, 0.25, scatter(i + 5) * 3);
    g.fillStyle = ['#fff6dc', '#9ad65a', '#ff8f5a', '#ffd23f'][i % 4]!;
    g.fill();
  }
  g.restore();
}

/** It bursts at any end that hadn't been bitten off yet. The gloves pinch it shut again. */
function drawSplits(g: G, s: Scene, drop: Drop) {
  if (drop.stage !== 'floor' && drop.stage !== 'pickup') return;
  const open = drop.stage === 'floor' ? clamp((FLOOR_SECONDS - drop.left) * 7, 0, 1) : drop.left / PICKUP_SECONDS;
  for (const [closed, x, side] of [[!s.leftOpen, s.left, -1], [!s.rightOpen, s.right, 1]] as const) {
    if (!closed) continue;
    const [top, bottom] = [roofOf(s, x) - 1.2, floorIn(s, x) + 0.6];
    const middle = (top + bottom) / 2;
    const tall = ((bottom - top) / 2 + 0.5) * open;
    g.save();
    g.translate(x + side * 0.9, middle);
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(-3.2, 0);
    for (const [px, py] of [[-1.4, -0.45], [-1.7, -0.85], [0.4, -0.7], [2.4, -1.25], [2.6, 1.25], [0.4, 0.7], [-1.7, 0.85], [-1.4, 0.45]] as const) g.lineTo(px, py * tall);
    g.closePath();
    g.fillStyle = LOOKS[s.meal].wall[0];
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.5;
    g.stroke();
    // The torn flaps, folded back.
    for (const up of [-1, 1]) {
      g.beginPath();
      g.moveTo(-0.6, up * tall * 0.85);
      g.lineTo(3.4, up * tall * 1.15);
      g.lineTo(1.6, up * (tall * 1.15 + 1.9 * open));
      g.closePath();
      g.fillStyle = LOOKS[s.meal].shell;
      g.fill();
      g.stroke();
    }
    g.restore();
  }
}

/** Lettuce and cheese, poking up behind a taco's rim. */
function drawToppings(g: G, s: Scene) {
  for (let i = 0; i < 46; i++) {
    const x = (i / 45 - 0.5) * SHAPES.taco.half * 2 * 0.97;
    if (x < s.left + 0.6 || x > s.right - 0.6) continue;
    const y = ceilingAt(x, 'taco');
    const size = 0.9 + scatter(i + 30) * 0.8;
    if (i % 3 === 2) {
      g.save();
      g.translate(x, y - 0.4);
      g.rotate((scatter(i) - 0.5) * 1.6);
      g.beginPath();
      g.roundRect(-0.35, -1.8, 0.7, 3, 0.3);
      g.fillStyle = '#ffcb35';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.2;
      g.stroke();
      g.restore();
      continue;
    }
    dot(g, x, y - 0.1, size * 1.2, size, scatter(i + 8) * 2);
    g.fillStyle = i % 2 ? '#8fd64a' : '#74bd3a';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.22;
    g.stroke();
  }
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
  } else if (s.drop) {
    // A gasp, and then it's left behind.
    open = 0.42;
    out += s.drop.stage === 'fumble' ? Math.sin(s.time * 13) * 0.4 : s.drop.stage === 'fall' ? 40 * (1 - s.drop.left / FALL_SECONDS) : s.drop.stage === 'pickup' ? 40 * (s.drop.left / PICKUP_SECONDS) : 60;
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

/** `top` is a hand pushing down from above. */
interface Hand { x: number; down: number; lean: number; top?: boolean }

/** Two gloves, holding what's left from underneath. They let go while it's turned around. */
function handSpots(s: Scene): Hand[] {
  const long = s.right - s.left;
  const middle = (s.left + s.right) / 2;
  const away = s.turning === null ? 0 : Math.sin(Math.PI * s.turning);
  const drop = s.gone ? 7 : away * 7;
  // A squeeze as it tips.
  const spread = Math.max(3.1, long * 0.27);
  const both = (down: number, out = 0, top = false): Hand[] => ([-1, 1] as const).map((side) => ({ x: middle + side * (spread + out), down, lean: side * 0.28, top }));
  if (s.drop && !s.gone) {
    const { stage, left } = s.drop;
    if (stage === 'fumble') return ([-1, 1] as const).map((side) => ({ x: middle + side * spread + Math.sin(s.time * 13 + side) * 2, down: Math.abs(Math.sin(s.time * 9 + side)) * 2, lean: side * 0.28 + Math.sin(s.time * 17 + side) * 0.3 }));
    if (stage === 'fall') return both(9 * (1 - left / FALL_SECONDS) + 2, 14 * (1 - left / FALL_SECONDS));
    // Then they reach down from above for it.
    if (stage === 'floor') return left > 1.6 ? [] : both(34 * clamp((left - 0.15) / 1.45, 0, 1), 0, true);
    return [...both(30 * (left / PICKUP_SECONDS)), ...both(34 * (1 - left / PICKUP_SECONDS), 0, true)];
  }
  if (s.trouble?.kind === 'squeeze' && !s.gone) {
    // One hand slides to the middle, and the other goes round to the top. Then they push.
    const { x, left, force } = s.trouble;
    const ready = left > 0 ? clamp((1 - left / TROUBLE_WARNING) * 1.6, 0, 1) : clamp(force * 3, 0, 1);
    const eager = left > 0 ? Math.sin(s.time * 22) * 0.18 * ready : 0;
    if (!hasCeiling(s)) return ([-1, 1] as const).map((side) => ({ x: mix(middle + side * spread, x + side * 3.3, clamp(ready * 1.4, 0, 1)), down: eager, lean: side * 0.28 * (1 - ready) }));
    const low: Hand = { x: mix(middle - spread, x, clamp(ready * 1.4, 0, 1)), down: eager, lean: -0.28 * (1 - ready) };
    return [low, ready < 0.45 ? { x: middle + spread, down: 26 * ready, lean: 0.28 } : { x, down: 34 * (1 - ready) + eager, lean: 0.1, top: true }];
  }
  if (s.trouble?.kind === 'flip' && !s.gone) {
    // Shaking it, and then letting go for a moment as it goes over.
    const loose = 1 - Math.abs(turnOf(s.trouble));
    return both(Math.sin(s.time * 24) * 0.35 + loose * 4, Math.sin(s.time * 24) * 0.4);
  }
  return both(drop, away * 3);
}

const GLOVE = '#fff8ec';
/** From the middle of the food to its outside, below or above, where a hand holds it. */
const edgeFor = (s: Scene, { x, top }: Hand) => { const at = clamp(x, s.left, s.right); return (top ? -highOf(s, at) : lowOf(s, at)) + SHELL; };

function drawArm(g: G, s: Scene, hand: Hand) {
  const { x, down, lean, top } = hand;
  g.save();
  if (top) g.scale(1, -1);
  g.translate(x, edgeFor(s, hand) + 1.7 + down);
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

function drawFingers(g: G, s: Scene, hand: Hand) {
  const { x, down, lean, top } = hand;
  g.save();
  if (top) g.scale(1, -1);
  g.translate(x, edgeFor(s, hand) + 0.7 + down);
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

function drawActor(g: G, s: Scene, a: Actor) {
  g.save();
  if (a.mine) g.globalAlpha = 0.45;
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
    let [below, above] = [lowOf(s, a.x) - a.y, a.y - highOf(s, a.x)];
    // There's nothing but air along the top of a taco.
    if (!hasCeiling(s)) [below, above] = flipOf(s) > 0 ? [below, Infinity] : [Infinity, above];
    const y = Math.min(below, above) < RADIUS * 2.2 ? (below <= above ? below : -above) : 0;
    const wide = y === 0 ? RADIUS * 1.4 : RADIUS * 1.02;
    // Worn-out arms shake.
    const shake = a.grip < 0.3 ? Math.sin(a.time * 60) * 0.12 : 0;
    g.translate(shake, 0);
    reach(-wide, y * 0.96);
    if (!a.arm) reach(wide, y * 0.96);
  }
  if (a.reel) {
    // A long string of melted cheese.
    const [x, y] = [a.reel.x - a.x, a.reel.y - a.y];
    for (const [color, width] of [[INK, 1.5], ['#ffcb35', 1]] as const) {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(x / 2, y / 2 + 1.2 + Math.sin(a.time * 30) * 0.4, x, y);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    dot(g, x, y, 1);
    g.fillStyle = '#ffcb35';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.25;
    g.stroke();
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
  const order = s.actors.filter((a) => !a.mine).sort((a, b) => rank(a) - rank(b));
  for (const a of order) {
    g.save();
    g.translate(a.x, a.y);
    g.rotate(upright);
    if (a.me && a.mode === 'in' && (a.grip < 0.995 || a.stuck || a.arm)) meter(g, a.grip, a.chilled ? '#8fdcff' : a.grip > 0.5 ? '#8dff6a' : a.grip > 0.22 ? '#ffd23f' : '#ff5a4a');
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
    if (a.mode === 'floor' && a.me) {
      // Nudged toward the burrito, so it isn't cut off by the edge of the picture.
      g.save();
      g.translate(-a.outside * size * 1.4, 0);
      sign(g, a.outside === -1 ? 'Back in! ▶' : '◀ Back in!', y - size * 1.5, size * 1.15, '#ffe14d');
      g.restore();
    }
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
export const SHOUT_SECONDS = 1;
function drawShout(g: G, s: Scene, w: Shout) {
  const t = w.age / SHOUT_SECONDS;
  const size = Math.max(2, 15 / s.camera.scale) * Math.min(1, 0.5 + t * 5);
  g.save();
  g.translate(w.x, w.y);
  g.rotate(-s.tilt);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.globalAlpha = clamp(3 * (1 - t), 0, 1);
  sign(g, w.text, RADIUS + size * 0.75 + t * 1.2, size, w.color);
  g.restore();
}

function drawRing(g: G, r: Ring) {
  const t = r.age / RING_SECONDS;
  const [near, far] = [1.6 + t * 3, 2.4 + t * 5.5].map((at) => at * r.size) as [number, number];
  g.save();
  g.globalAlpha = 1 - t;
  g.strokeStyle = r.color;
  g.lineWidth = 0.9 * (1 - t) + 0.15;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.beginPath();
    g.moveTo(r.x + Math.cos(a) * near, r.y + Math.sin(a) * near);
    g.lineTo(r.x + Math.cos(a) * far, r.y + Math.sin(a) * far);
    g.stroke();
  }
  g.restore();
}
