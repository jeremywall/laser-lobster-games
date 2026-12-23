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
  /** Holding on for all they're worth, or tumbling about. */
  straining?: boolean;
  dizzy?: boolean;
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

/** The leafy star on top of a tomato. */
function leaves(g: G) {
  filled(g, '#3f9a3c', () => {
    g.moveTo(-1.5, -1.75);
    for (const [cx, cy, x, y] of [[-0.6, -2.3, -0.35, -2.2], [-0.4, -2.9, 0.1, -3.1], [0.3, -2.6, 0.35, -2.2], [0.9, -2.3, 1.5, -1.75], [0.8, -1.75, 0.5, -1.85], [0.2, -1.5, 0, -1.3], [-0.2, -1.5, -0.5, -1.85], [-0.8, -1.75, -1.5, -1.75]] as const) g.quadraticCurveTo(cx, cy, x, y);
  }, 0.16);
}
/** A jalapeño's stalk. */
function stalk(g: G) {
  stroke(g, '#1d6b34', 0.6, () => { g.moveTo(0, -2.2); g.quadraticCurveTo(0.1, -2.9, 0.7, -3); });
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

const stroke = (g: G, color: string, width: number, path: () => void) => {
  g.beginPath();
  path();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
};
const filled = (g: G, color: string, path: () => void, edge = 0.14) => {
  g.beginPath();
  path();
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (edge === 0) return;
  g.strokeStyle = INK;
  g.lineWidth = edge;
  g.stroke();
};

/** What makes each one's face its own. It's drawn round the eyes, which are `y` down, and it's what a ghost keeps. */
const FEATURES: Record<Food, (g: G, y: number, look: Look) => void> = {
  // Two big goofy front teeth.
  bean(g, y, look) {
    if (look.worried || look.straining) return;
    for (const side of [-1, 1]) filled(g, '#ffffff', () => g.roundRect(side * 0.2 - 0.19, y + 1.32, 0.38, 0.5, 0.08), 0.11);
  },
  // One eyebrow that thinks it's better than you.
  cheese(g, y) {
    stroke(g, '#a8690c', 0.3, () => { g.moveTo(-1.25, y - 0.95); g.quadraticCurveTo(-0.7, y - 1.05, -0.25, y - 0.8); });
    stroke(g, '#a8690c', 0.3, () => { g.moveTo(0.25, y - 1.2); g.quadraticCurveTo(0.75, y - 1.75, 1.3, y - 1.15); });
  },
  // Half asleep, whatever happens.
  avocado(g, y, look) {
    if (look.worried || look.dizzy) return;
    for (const side of [-1, 1]) {
      filled(g, '#8fbf4a', () => { g.moveTo(side * 0.68 - 0.68, y - 0.08); g.bezierCurveTo(side * 0.68 - 0.68, y - 1.02, side * 0.68 + 0.68, y - 1.02, side * 0.68 + 0.68, y - 0.08); });
    }
  },
  // A very serious mustache.
  jalapeno(g, y) {
    for (const side of [-1, 1]) {
      stroke(g, INK, 0.36, () => { g.moveTo(side * 0.2, y - 0.62); g.lineTo(side * 1.2, y - 1.12); });
      filled(g, INK, () => { g.moveTo(0, y + 0.72); g.quadraticCurveTo(side * 0.75, y + 0.5, side * 1.2, y + 1.02); g.quadraticCurveTo(side * 1.5, y + 0.95, side * 1.6, y + 0.5); g.quadraticCurveTo(side * 1.75, y + 1.5, side * 0.95, y + 1.32); g.quadraticCurveTo(side * 0.4, y + 1.25, 0, y + 0.95); }, 0);
    }
  },
  // Rosy cheeks, and lashes to flutter.
  tomato(g, y) {
    for (const side of [-1, 1]) {
      dot(g, side * 1.45, y + 0.85, 0.42, 0.28);
      g.fillStyle = '#ffb3a6d0';
      g.fill();
      for (const [x, up] of [[0.95, 0.72], [1.25, 0.42]] as const) stroke(g, INK, 0.16, () => { g.moveTo(side * x, y - up); g.lineTo(side * (x + 0.35), y - up - 0.35); });
    }
  },
  // Round glasses, for such a small grain.
  rice(g, y) {
    for (const side of [-1, 1]) stroke(g, '#c0392b', 0.19, () => g.arc(side * 0.7, y, 0.86, 0, Math.PI * 2));
    stroke(g, '#c0392b', 0.19, () => { g.moveTo(-0.12, y - 0.25); g.quadraticCurveTo(0, y - 0.42, 0.12, y - 0.25); });
  },
  // Always has its tongue out.
  lettuce(g, y, look) {
    if (look.worried || look.straining) return;
    filled(g, '#ff7d9b', () => { g.moveTo(0.02, y + 1.3); g.lineTo(0.62, y + 1.22); g.bezierCurveTo(0.95, y + 2.2, 0.1, y + 2.3, 0.02, y + 1.3); });
    for (const side of [-1, 1]) stroke(g, '#3f7a22', 0.2, () => { g.moveTo(side * 0.35, y - 1); g.quadraticCurveTo(side * 0.75, y - 1.4, side * 1.15, y - 1.05); });
  },
  // About a hundred years old: bushy eyebrows and a beard.
  raisin(g, y) {
    for (const side of [-1, 1]) {
      filled(g, '#f4eefa', () => { g.moveTo(side * 0.12, y - 0.6); g.quadraticCurveTo(side * 0.7, y - 1.5, side * 1.6, y - 0.85); g.quadraticCurveTo(side * 1, y - 0.8, side * 0.12, y - 0.6); });
    }
    filled(g, '#f4eefa', () => { g.moveTo(-0.8, y + 1.7); g.quadraticCurveTo(-0.7, y + 2.5, -0.3, y + 2.35); g.quadraticCurveTo(0, y + 3.05, 0.3, y + 2.35); g.quadraticCurveTo(0.7, y + 2.5, 0.8, y + 1.7); g.quadraticCurveTo(0, y + 2.05, -0.8, y + 1.7); });
  },
};

function drawFace(g: G, look: Look) {
  const y = EYES[look.food];
  const lean = look.face * 0.35;
  // A blink every few seconds, each at their own time.
  const blink = !look.dizzy && (look.time + look.color.length + look.color.charCodeAt(2) * 0.37) % 3.7 < 0.12;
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
    if (look.dizzy) {
      // Round and round.
      stroke(g, INK, 0.15, () => { for (let i = 0; i <= 18; i++) g.lineTo(x + Math.cos(i * 0.7 + look.time * 9 * side) * i * 0.027, y + Math.sin(i * 0.7 + look.time * 9 * side) * i * 0.03); });
      continue;
    }
    // Squeezed up with the effort.
    if (look.straining && !look.worried) stroke(g, INK, 0.22, () => { g.moveTo(x - side * 0.38, y); g.lineTo(x + side * 0.3, y - 0.3); g.moveTo(x - side * 0.38, y); g.lineTo(x + side * 0.3, y + 0.3); });
    else {
      dot(g, x + look.face * 0.2, y + 0.08, look.worried ? 0.22 : 0.32);
      g.fillStyle = INK;
      g.fill();
    }
  }
  const mouth = y + 1.2;
  if (look.dizzy) stroke(g, INK, 0.2, () => { for (let i = 0; i <= 8; i++) g.lineTo(lean - 0.6 + i * 0.15, mouth + 0.15 + Math.sin(i * 1.6 + look.time * 14) * 0.14); });
  else if (look.worried) {
    dot(g, lean, mouth + 0.15, 0.34, 0.42 + Math.sin(look.time * 22) * 0.06);
    g.fillStyle = '#6b1f3c';
    g.fill();
  } else if (look.straining) {
    // Gritted teeth.
    filled(g, '#ffffff', () => g.roundRect(lean - 0.55, mouth - 0.12, 1.1, 0.46, 0.16), 0.15);
    stroke(g, INK, 0.09, () => { for (const x of [-0.2, 0.15]) { g.moveTo(lean + x, mouth - 0.1); g.lineTo(lean + x, mouth + 0.32); } g.moveTo(lean - 0.5, mouth + 0.11); g.lineTo(lean + 0.5, mouth + 0.11); });
  } else stroke(g, INK, 0.24, () => g.arc(lean, mouth - 0.3, 0.48, 0.25, Math.PI - 0.25));
  g.save();
  g.translate(lean, 0);
  FEATURES[look.food](g, y, look);
  g.restore();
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
    stalk(g);
  }
  drawBody(g, look.food);
  if (look.food === 'tomato') {
    leaves(g);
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

/** What's left of each ingredient on its ghost's sheet, before the face goes on. */
const HAUNTED: Record<Food, (g: G) => void> = {
  bean: (g) => { for (const [x, y] of [[-1.35, 0.6], [1.3, 1], [0.4, 1.4], [1.1, -1.7]] as const) { dot(g, x, y, 0.24); g.fill(); } },
  cheese: (g) => { for (const [x, y, size] of [[-1.3, 0.9, 0.42], [1.25, 0.6, 0.5], [0.2, 1.35, 0.32], [1, -1.9, 0.3]] as const) { dot(g, x, y, size, size * 0.85); g.fill(); } },
  avocado(g) {
    dot(g, 0, 1.15, 0.85, 0.72);
    g.fillStyle = '#8a5230cc';
    g.fill();
  },
  jalapeno: stalk,
  tomato(g) {
    g.translate(0, -0.55);
    leaves(g);
  },
  rice: (g) => { for (const [x, y, turn] of [[-1.2, 0.9, 0.6], [1.2, 0.8, -0.5], [0.3, 1.5, 0.2]] as const) { dot(g, x, y, 0.2, 0.42, turn); g.fill(); } },
  // A frilly bonnet.
  lettuce(g) {
    filled(g, COLORS.lettuce.main, () => {
      g.moveTo(-1.75, -1.5);
      for (const [cx, cy, x, y] of [[-2.7, -2.2, -1.6, -2.4], [-1.5, -3.6, -0.6, -2.9], [0, -4, 0.6, -2.9], [1.5, -3.6, 1.6, -2.4], [2.7, -2.2, 1.75, -1.5], [0, -2.9, -1.75, -1.5]] as const) g.quadraticCurveTo(cx, cy, x, y);
    }, 0.2);
  },
  raisin(g) {
    for (const side of [-1, 1]) stroke(g, COLORS.raisin.main, 0.18, () => { g.moveTo(side * 1.8, 0.4); g.quadraticCurveTo(side * 1.2, 0.6, side * 1.1, 1.3); g.moveTo(side * 0.5, -2.3); g.quadraticCurveTo(side * 0.9, -2, side * 1.5, -1.9); });
  },
};

/** A little sheet ghost in the ingredient's color, with something left of who it was. */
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
  g.save();
  g.lineCap = 'round';
  g.fillStyle = COLORS[look.food].main;
  HAUNTED[look.food](g);
  g.restore();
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
  g.lineCap = 'round';
  g.translate(look.face * 0.35, 0);
  FEATURES[look.food](g, -0.75, { ...look, worried: false, straining: false, dizzy: look.food === 'avocado' });
  g.restore();
}
