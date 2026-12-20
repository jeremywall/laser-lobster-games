import type { KittenLook } from './shared.ts';

/** Draws kittens on a canvas, so there are no pictures to download. */

interface Coat {
  fur: string;
  /** Stripes, or patches for a calico. */
  marks: string | null;
  eyes: string;
  /** Muzzle and tummy. */
  light: string;
  /** Eyebrows, closed eyes and mouth, where dark ink wouldn't show. */
  line?: string;
}

const COATS: Record<KittenLook, Coat> = {
  ginger: { fur: '#f5a54a', marks: '#d9762a', eyes: '#6fc24a', light: '#ffe2bd' },
  grey: { fur: '#a3acb8', marks: '#7c8592', eyes: '#f2c94c', light: '#e6eaf0' },
  black: { fur: '#2e2b36', marks: null, eyes: '#b6e34b', light: '#4a4656', line: '#e8e2f0' },
  calico: { fur: '#fff6ea', marks: '#f0a050', eyes: '#58b7e8', light: '#ffffff' },
  white: { fur: '#fbf8f3', marks: null, eyes: '#5aa9f0', light: '#ffffff' },
  tabby: { fur: '#b48c62', marks: '#6e5236', eyes: '#8fcf5a', light: '#f0dcc0' },
};

const INK = '#2a1c22';
const PINK = '#ff8fab';

/** 'roar' is the jump scare, 'happy' is right after, and 'calm' is sitting around afterwards. */
export type Mood = 'roar' | 'happy' | 'calm';

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, turn = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}

/** A kitten's head, centered on (x, y), about `r` across from the middle. */
function head(g: CanvasRenderingContext2D, x: number, y: number, r: number, look: KittenLook, mood: Mood) {
  const coat = COATS[look];
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Ears
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + side * r * 0.95, y - r * 0.05);
    g.lineTo(x + side * r * 0.82, y - r * 1.05);
    g.lineTo(x + side * r * 0.2, y - r * 0.72);
    g.closePath();
    g.fillStyle = look === 'calico' && side === -1 ? '#3a3030' : coat.fur;
    g.fill();
    g.beginPath();
    g.moveTo(x + side * r * 0.8, y - r * 0.2);
    g.lineTo(x + side * r * 0.76, y - r * 0.86);
    g.lineTo(x + side * r * 0.36, y - r * 0.66);
    g.closePath();
    g.fillStyle = PINK;
    g.fill();
  }

  // Head, with its markings kept inside it.
  g.beginPath();
  g.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2);
  g.fillStyle = coat.fur;
  g.fill();
  g.save();
  g.clip();
  if (look === 'calico') {
    ellipse(g, x - r * 0.7, y - r * 0.5, r * 0.6, r * 0.5, '#3a3030', 0.4);
    ellipse(g, x + r * 0.75, y - r * 0.35, r * 0.55, r * 0.6, coat.marks!, -0.3);
  } else if (coat.marks) {
    g.strokeStyle = coat.marks;
    g.lineWidth = r * 0.09;
    for (const dx of [-0.22, 0, 0.22]) {
      g.beginPath();
      g.moveTo(x + dx * r, y - r * 0.86);
      g.lineTo(x + dx * r * 0.7, y - r * (dx === 0 ? 0.45 : 0.55));
      g.stroke();
    }
    for (const side of [-1, 1]) {
      for (const dy of [0, 0.18]) {
        g.beginPath();
        g.moveTo(x + side * r, y + r * (dy - 0.05));
        g.lineTo(x + side * r * 0.72, y + r * dy);
        g.stroke();
      }
    }
  }
  ellipse(g, x, y + r * 0.42, r * 0.5, r * 0.36, coat.light);
  g.restore();

  // Blushing cheeks
  g.globalAlpha = 0.45;
  for (const side of [-1, 1]) ellipse(g, x + side * r * 0.58, y + r * 0.3, r * 0.16, r * 0.1, PINK);
  g.globalAlpha = 1;

  // Eyes: wide and fierce-ish for a roar, happy crescents after.
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.4;
    const ey = y - r * 0.05;
    if (mood === 'happy') {
      g.strokeStyle = coat.line ?? INK;
      g.lineWidth = r * 0.07;
      g.beginPath();
      g.arc(ex, ey + r * 0.06, r * 0.16, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      continue;
    }
    const big = mood === 'roar' ? 0.24 : 0.2;
    ellipse(g, ex, ey, r * big, r * big * 1.08, coat.eyes);
    ellipse(g, ex, ey + r * 0.02, r * big * 0.62, r * big * 0.86, INK);
    ellipse(g, ex - r * 0.07, ey - r * 0.08, r * 0.07, r * 0.07, '#fff');
    ellipse(g, ex + r * 0.06, ey + r * 0.07, r * 0.03, r * 0.03, '#fff');
    if (mood === 'roar') {
      // Eyebrows doing their very best to look scary.
      g.strokeStyle = coat.line ?? INK;
      g.lineWidth = r * 0.06;
      g.beginPath();
      g.moveTo(ex - side * r * 0.22, ey - r * 0.22);
      g.lineTo(ex + side * r * 0.2, ey - r * 0.38);
      g.stroke();
    }
  }

  // Nose
  g.beginPath();
  g.moveTo(x - r * 0.08, y + r * 0.2);
  g.lineTo(x + r * 0.08, y + r * 0.2);
  g.lineTo(x, y + r * 0.3);
  g.closePath();
  g.fillStyle = PINK;
  g.fill();

  // Mouth
  g.strokeStyle = coat.line ?? INK;
  g.lineWidth = r * 0.045;
  if (mood === 'roar') {
    g.beginPath();
    g.ellipse(x, y + r * 0.52, r * 0.26, r * 0.22, 0, 0, Math.PI * 2);
    g.fillStyle = '#7a1630';
    g.fill();
    ellipse(g, x, y + r * 0.64, r * 0.15, r * 0.08, '#ff6f91');
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + side * r * 0.17, y + r * 0.33);
      g.lineTo(x + side * r * 0.1, y + r * 0.33);
      g.lineTo(x + side * r * 0.135, y + r * 0.45);
      g.closePath();
      g.fillStyle = '#fff';
      g.fill();
    }
  } else {
    g.beginPath();
    g.moveTo(x, y + r * 0.3);
    g.quadraticCurveTo(x - r * 0.02, y + r * 0.42, x - r * 0.14, y + r * 0.4);
    g.moveTo(x, y + r * 0.3);
    g.quadraticCurveTo(x + r * 0.02, y + r * 0.42, x + r * 0.14, y + r * 0.4);
    g.stroke();
  }

  // Whiskers
  g.strokeStyle = look === 'black' ? '#d8d4e0' : '#ffffffd0';
  g.lineWidth = r * 0.025;
  for (const side of [-1, 1]) {
    for (const tilt of [-0.12, 0, 0.12]) {
      g.beginPath();
      g.moveTo(x + side * r * 0.34, y + r * (0.32 + tilt * 0.4));
      g.lineTo(x + side * r * 1.08, y + r * (0.26 + tilt * 1.6));
      g.stroke();
    }
  }
  g.restore();
}

/** A paw held up, with its toe beans showing. */
function paw(g: CanvasRenderingContext2D, x: number, y: number, r: number, look: KittenLook) {
  const coat = COATS[look];
  ellipse(g, x, y, r, r * 1.05, coat.fur);
  for (const [dx, dy] of [[-0.5, -0.45], [-0.17, -0.68], [0.17, -0.68], [0.5, -0.45]] as const) {
    ellipse(g, x + dx * r, y + dy * r, r * 0.17, r * 0.2, PINK);
  }
  ellipse(g, x, y + r * 0.1, r * 0.38, r * 0.3, PINK);
}

/** The full-screen jump scare: a face and two paws up, filling a square canvas. */
export function drawPounce(canvas: HTMLCanvasElement, look: KittenLook, mood: 'roar' | 'happy') {
  const size = canvas.width;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, size, size);
  head(g, size / 2, size * 0.5, size * 0.34, look, mood);
  if (mood === 'roar') {
    paw(g, size * 0.14, size * 0.74, size * 0.11, look);
    paw(g, size * 0.86, size * 0.74, size * 0.11, look);
  }
}

/** A kitten sitting down, facing out, on a canvas twice as tall as it is wide... ish. */
export function drawSitting(canvas: HTMLCanvasElement, look: KittenLook) {
  const w = canvas.width;
  const h = canvas.height;
  const coat = COATS[look];
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, w, h);
  // Tail, curling round the side.
  g.strokeStyle = look === 'calico' ? '#3a3030' : coat.fur;
  g.lineCap = 'round';
  g.lineWidth = w * 0.09;
  g.beginPath();
  g.moveTo(w * 0.62, h * 0.9);
  g.quadraticCurveTo(w * 0.98, h * 0.88, w * 0.88, h * 0.58);
  g.stroke();
  // Body and tummy
  ellipse(g, w * 0.5, h * 0.74, w * 0.3, h * 0.22, coat.fur);
  ellipse(g, w * 0.5, h * 0.76, w * 0.16, h * 0.16, coat.light);
  if (look === 'calico') ellipse(g, w * 0.32, h * 0.7, w * 0.1, h * 0.09, coat.marks!);
  // Front paws
  for (const side of [-1, 1]) ellipse(g, w * (0.5 + side * 0.11), h * 0.94, w * 0.09, h * 0.05, coat.light);
  head(g, w * 0.5, h * 0.42, w * 0.3, look, 'calm');
}
