import type { Food, Side, Trick } from './shared.ts';
import { RADIUS } from './tuning.ts';

/** Draws the ingredients, alive and as ghosts, round (0, 0). A player is about `RADIUS` in each direction. */

type G = CanvasRenderingContext2D;
export const INK = '#2a1230';

/** What the browser needs to know to draw someone. */
export interface Look {
  food: Food;
  color: string;
  face: Side;
  /** Something's about to happen to them. */
  worried: boolean;
  /** Seconds, for blinking and waving. */
  time: number;
  /** How far through a step they are, in radians, and how far their feet move. */
  stride: number;
  walking: number;
  /** The trick they're in the middle of, and whether a ghost's chilled them. */
  doing?: Trick | null;
  chilled?: boolean;
}

/** Each ingredient's outline, as a path. */
const OUTLINES: Record<Food, (g: G) => void> = {
  // A kidney bean on its end.
  bean(g) {
    g.moveTo(-0.3, -2.45);
    g.bezierCurveTo(1.7, -2.9, 2.4, -1.2, 1.75, -0.1);
    g.bezierCurveTo(1.45, 0.5, 2.5, 0.9, 2.1, 1.75);
    g.bezierCurveTo(1.6, 2.85, -1, 2.7, -1.9, 1.2);
    g.bezierCurveTo(-2.7, -0.3, -1.9, -2.2, -0.3, -2.45);
  },
  // A wedge, with its corners rounded off.
  cheese(g) {
    g.moveTo(-2.15, -0.5);
    g.quadraticCurveTo(-2.2, -0.95, -1.75, -1.15);
    g.lineTo(1.5, -2.35);
    g.quadraticCurveTo(2.25, -2.5, 2.3, -1.6);
    g.lineTo(2.3, 1.7);
    g.quadraticCurveTo(2.3, 2.35, 1.6, 2.35);
    g.lineTo(-1.5, 2.35);
    g.quadraticCurveTo(-2.15, 2.35, -2.15, 1.7);
  },
  // Half of one, with the stone for a tummy.
  avocado(g) {
    g.moveTo(0, -2.7);
    g.bezierCurveTo(1.35, -2.7, 1.3, -1.1, 1.9, -0.1);
    g.bezierCurveTo(2.7, 1.3, 1.6, 2.5, 0, 2.5);
    g.bezierCurveTo(-1.6, 2.5, -2.7, 1.3, -1.9, -0.1);
    g.bezierCurveTo(-1.3, -1.1, -1.35, -2.7, 0, -2.7);
  },
  // A fat little pepper with a curl at the bottom.
  jalapeno(g) {
    g.moveTo(-0.2, -2.1);
    g.bezierCurveTo(1.6, -2.5, 2.1, -1.1, 1.75, 0.3);
    g.bezierCurveTo(1.45, 1.5, 0.9, 2.5, -0.9, 2.65);
    g.bezierCurveTo(-1.5, 2.65, -1.2, 2.1, -1.25, 1.7);
    g.bezierCurveTo(-1.5, 0.9, -1.75, 0.3, -1.75, -0.6);
    g.bezierCurveTo(-1.75, -1.7, -1.1, -2, -0.2, -2.1);
  },
  // Round, and a bit flat, with shoulders.
  tomato(g) {
    g.moveTo(0, -2);
    g.bezierCurveTo(1, -2.6, 2.7, -1.9, 2.5, 0.1);
    g.bezierCurveTo(2.4, 1.8, 1.2, 2.45, 0, 2.4);
    g.bezierCurveTo(-1.2, 2.45, -2.4, 1.8, -2.5, 0.1);
    g.bezierCurveTo(-2.7, -1.9, -1, -2.6, 0, -2);
  },
  // One plump grain, standing up.
  rice(g) {
    g.moveTo(0.2, -2.75);
    g.bezierCurveTo(1.6, -2.6, 1.75, -0.8, 1.6, 0.6);
    g.bezierCurveTo(1.5, 2, 0.9, 2.55, -0.1, 2.5);
    g.bezierCurveTo(-1.2, 2.45, -1.65, 1.6, -1.65, 0.3);
    g.bezierCurveTo(-1.65, -1.2, -1.2, -2.8, 0.2, -2.75);
  },
  // A frilly leaf.
  lettuce(g) {
    g.moveTo(-0.5, 2.45);
    for (const [cx, cy, x, y] of [
      [-1.7, 2.7, -1.6, 1.7], [-2.9, 1.5, -2.1, 0.6], [-3, -0.3, -2, -0.8], [-2.6, -2.1, -1.3, -1.8], [-1.1, -3, 0, -2.3], [1.1, -3, 1.3, -1.8],
      [2.6, -2.1, 2, -0.8], [3, -0.3, 2.1, 0.6], [2.9, 1.5, 1.6, 1.7], [1.7, 2.7, 0.5, 2.45],
    ] as const) g.quadraticCurveTo(cx, cy, x, y);
  },
  // Small, dark and very wrinkly.
  raisin(g) {
    g.moveTo(-0.2, -2.05);
    for (const [cx, cy, x, y] of [
      [0.5, -2.7, 1, -1.8], [2, -2, 1.75, -0.9], [2.7, -0.3, 2, 0.5], [2.5, 1.5, 1.45, 1.7], [1.1, 2.6, 0.2, 2.2], [-0.8, 2.7, -1.2, 1.8],
      [-2.4, 1.8, -1.9, 0.7], [-2.6, -0.1, -1.8, -0.9], [-1.9, -2.1, -0.2, -2.05],
    ] as const) g.quadraticCurveTo(cx, cy, x, y);
  },
};

const COLORS: Record<Food, { main: string; light: string; dark: string }> = {
  bean: { main: '#b8502f', light: '#e58a62', dark: '#7f3019' },
  cheese: { main: '#ffcb35', light: '#ffe88c', dark: '#d9951a' },
  avocado: { main: '#bfe06a', light: '#e6f5a5', dark: '#3f7d33' },
  jalapeno: { main: '#35a84f', light: '#84dd7e', dark: '#1d6b34' },
  tomato: { main: '#ea4630', light: '#ff9a7a', dark: '#a82318' },
  rice: { main: '#fbf4e2', light: '#ffffff', dark: '#d8c9a6' },
  lettuce: { main: '#8fd64a', light: '#d3f598', dark: '#4f9a2c' },
  raisin: { main: '#6d3f7d', light: '#b98bc9', dark: '#3f2050' },
};
/** For chips, crumbs and pops. */
export const foodColor = (food: Food) => COLORS[food].main;

const dot = (g: G, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
};

function drawBody(g: G, food: Food) {
  const c = COLORS[food];
  g.save();
  g.beginPath();
  OUTLINES[food](g);
  g.closePath();
  g.fillStyle = c.main;
  g.fill();
  g.clip();
  if (food === 'bean') {
    g.fillStyle = c.dark;
    for (const [x, y, r] of [[-1.3, 1.1, 0.28], [0.2, 2, 0.24], [1.3, 1.3, 0.3], [1.2, -1.9, 0.22], [-1.5, -0.7, 0.2]] as const) {
      dot(g, x, y, r);
      g.fill();
    }
  } else if (food === 'cheese') {
    g.fillStyle = c.light;
    g.beginPath();
    g.moveTo(-2.4, -0.55);
    g.lineTo(2.4, -0.95);
    g.lineTo(2.4, -3);
    g.lineTo(-2.4, -3);
    g.fill();
    g.fillStyle = c.dark;
    for (const [x, y, r] of [[-1.4, 1.6, 0.42], [1.6, 1.4, 0.5], [0.1, 2.2, 0.35]] as const) {
      dot(g, x, y, r, r * 0.85);
      g.fill();
    }
  } else if (food === 'avocado') {
    g.beginPath();
    OUTLINES.avocado(g);
    g.closePath();
    g.strokeStyle = c.dark;
    g.lineWidth = 1.1;
    g.stroke();
    dot(g, 0, 1.25, 1.05, 0.95);
    g.fillStyle = '#8a5230';
    g.fill();
    dot(g, -0.3, 0.95, 0.3, 0.22);
    g.fillStyle = '#c48a5c';
    g.fill();
  } else if (food === 'rice') {
    dot(g, 1.35, 0.6, 0.6, 2.2, -0.08);
    g.fillStyle = c.dark;
    g.globalAlpha = 0.6;
    g.fill();
    g.globalAlpha = 1;
  } else if (food === 'lettuce') {
    g.strokeStyle = c.light;
    g.lineWidth = 0.34;
    g.beginPath();
    for (const [x, y, tx, ty] of [[0, 2.6, 0, -1.9], [0, 1.7, -1.6, 0.8], [0, 1.7, 1.6, 0.8], [0, -0.9, -1.4, -1.5], [0, -0.9, 1.4, -1.5]] as const) {
      g.moveTo(x, y);
      g.lineTo(tx, ty);
    }
    g.stroke();
  } else if (food === 'raisin') {
    g.strokeStyle = c.dark;
    g.lineWidth = 0.24;
    g.beginPath();
    for (const [x, y, cx, cy, tx, ty] of [[-1.7, -0.9, -1, -1.2, -0.5, -1.9], [1.8, -0.7, 1.2, -1.1, 1, -1.8], [-1.8, 0.8, -1.1, 1, -1, 1.9], [1.9, 0.6, 1.2, 1, 1.2, 1.8], [-0.4, 2.1, 0, 1.6, 0.5, 2.1]] as const) {
      g.moveTo(x, y);
      g.quadraticCurveTo(cx, cy, tx, ty);
    }
    g.stroke();
  } else {
    dot(g, food === 'tomato' ? 2.1 : 1.7, 0.6, 0.8, 2.4, 0.2);
    g.fillStyle = c.dark;
    g.globalAlpha = 0.45;
    g.fill();
    g.globalAlpha = 1;
  }
  // A shine.
  if (food !== 'avocado') {
    dot(g, -0.95, -1.35, 0.55, 0.3, -0.6);
    g.fillStyle = '#ffffff90';
    g.fill();
  }
  g.restore();
}

function outline(g: G, food: Food, color: string) {
  g.beginPath();
  OUTLINES[food](g);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 1.05;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = 0.6;
  g.stroke();
}

/** Where each one's eyes go. */
const EYES: Record<Food, number> = { bean: -0.75, cheese: 0.15, avocado: -0.75, jalapeno: -0.6, tomato: -0.35, rice: -0.8, lettuce: -0.4, raisin: -0.4 };

function drawFace(g: G, look: Look) {
  const y = EYES[look.food];
  const lean = look.face * 0.35;
  // A blink every few seconds, each at their own time.
  const blink = (look.time + look.color.length + look.color.charCodeAt(2) * 0.37) % 3.7 < 0.12;
  const big = look.worried ? 1.18 : 1;
  for (const side of [-1, 1]) {
    const x = lean + side * 0.68;
    dot(g, x, y, 0.62 * big, blink ? 0.1 : 0.72 * big);
    g.fillStyle = '#fff';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.16;
    g.stroke();
    if (blink) continue;
    dot(g, x + look.face * 0.2, y + 0.08, look.worried ? 0.22 : 0.32);
    g.fillStyle = INK;
    g.fill();
  }
  const mouth = y + 1.2;
  if (look.worried) {
    dot(g, lean, mouth + 0.15, 0.34, 0.42 + Math.sin(look.time * 22) * 0.06);
    g.fillStyle = '#6b1f3c';
    g.fill();
  } else {
    g.beginPath();
    g.arc(lean, mouth - 0.3, 0.48, 0.25, Math.PI - 0.25);
    g.strokeStyle = INK;
    g.lineWidth = 0.24;
    g.lineCap = 'round';
    g.stroke();
  }
}

export function drawFood(g: G, look: Look): void {
  g.lineCap = 'round';
  // Feet, shuffling along.
  for (const side of [-1, 1]) {
    const swing = Math.sin(look.stride + (side === 1 ? Math.PI : 0)) * look.walking;
    dot(g, side * 0.85 + swing * 0.75, RADIUS - 0.1 - Math.max(0, swing) * 0.45, 0.72, 0.4);
    g.fillStyle = look.color;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.2;
    g.stroke();
  }
  g.save();
  // A rolling bean tumbles, face and all.
  if (look.doing === 'bean') g.rotate(look.stride * 0.45);
  g.save();
  // The wedge points the way it's going.
  if (look.food === 'cheese' || look.food === 'jalapeno') g.scale(-look.face, 1);
  outline(g, look.food, look.color);
  if (look.food === 'jalapeno') {
    g.strokeStyle = '#1d6b34';
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, -2.2);
    g.quadraticCurveTo(0.1, -2.9, 0.7, -3);
    g.stroke();
  }
  drawBody(g, look.food);
  if (look.food === 'tomato') {
    // A leafy star on top.
    g.fillStyle = '#3f9a3c';
    g.strokeStyle = INK;
    g.lineWidth = 0.16;
    g.beginPath();
    g.moveTo(-1.5, -1.75);
    for (const [cx, cy, x, y] of [[-0.6, -2.3, -0.35, -2.2], [-0.4, -2.9, 0.1, -3.1], [0.3, -2.6, 0.35, -2.2], [0.9, -2.3, 1.5, -1.75], [0.8, -1.75, 0.5, -1.85], [0.2, -1.5, 0, -1.3], [-0.2, -1.5, -0.5, -1.85], [-0.8, -1.75, -1.5, -1.75]] as const) g.quadraticCurveTo(cx, cy, x, y);
    g.fill();
    g.stroke();
  }
  g.restore();
  drawFace(g, look);
  g.restore();
  if (look.chilled) drawFrost(g, look.time);
}

/** A ghost's chill: an icy blue shine, with snowflakes going round. */
function drawFrost(g: G, time: number) {
  g.save();
  dot(g, 0, 0, RADIUS + 0.35);
  g.fillStyle = '#8fdcff5c';
  g.fill();
  g.strokeStyle = '#e6f8ff';
  g.lineWidth = 0.2;
  for (let i = 0; i < 3; i++) {
    const turn = time * 1.8 + (i * Math.PI * 2) / 3;
    const [x, y] = [Math.cos(turn) * 2.9, Math.sin(turn) * 2.7];
    g.beginPath();
    for (let arm = 0; arm < 3; arm++) {
      const [dx, dy] = [Math.cos(turn + (arm * Math.PI) / 3) * 0.55, Math.sin(turn + (arm * Math.PI) / 3) * 0.55];
      g.moveTo(x - dx, y - dy);
      g.lineTo(x + dx, y + dy);
    }
    g.stroke();
  }
  g.restore();
}

/** A little sheet ghost in the ingredient's color. */
export function drawGhost(g: G, look: Look, mine: boolean): void {
  const wave = look.time * 5 + look.color.charCodeAt(1);
  g.save();
  g.globalAlpha *= mine ? 0.9 : 0.68;
  g.beginPath();
  g.moveTo(-2, 1.7);
  g.lineTo(-2, -0.5);
  g.bezierCurveTo(-2, -3.3, 2, -3.3, 2, -0.5);
  g.lineTo(2, 1.7);
  for (let i = 0; i < 4; i++) {
    const x = 2 - i;
    const dip = Math.sin(wave + i * 1.6) * 0.3;
    g.quadraticCurveTo(x - 0.25, 2.9 + dip, x - 0.5, 2 + dip * 0.5);
    g.quadraticCurveTo(x - 0.75, 1.5, x - 1, 1.8);
  }
  g.closePath();
  const sheet = g.createLinearGradient(0, -2.6, 0, 2.6);
  sheet.addColorStop(0, '#ffffff');
  sheet.addColorStop(1, COLORS[look.food].light);
  g.fillStyle = sheet;
  g.fill();
  g.lineJoin = 'round';
  g.strokeStyle = look.color;
  g.lineWidth = 0.42;
  g.stroke();
  g.fillStyle = INK;
  for (const side of [-1, 1]) {
    dot(g, look.face * 0.35 + side * 0.65, -0.75, 0.3, 0.45);
    g.fill();
  }
  dot(g, look.face * 0.35, 0.35, 0.42, 0.3);
  g.fill();
  for (const side of [-1, 1]) {
    dot(g, look.face * 0.35 + side * 1.2, -0.1, 0.32, 0.2);
    g.fillStyle = '#ff9db8';
    g.fill();
  }
  g.restore();
}
