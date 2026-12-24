import { PAPERS } from './papers.ts';
import type { Paper } from './papers.ts';
import { dice } from './shapes.ts';

/** What each paper looks like, painted here and made up by us. The same picture goes on the plane and on its button. */

const SIZE = 256;
type Painter = (g: CanvasRenderingContext2D) => void;
const font = (size: number, weight = 800) => `${weight} ${size}px "Nunito Variable", "Nunito", system-ui, sans-serif`;
const fill = (g: CanvasRenderingContext2D, color: string) => {
  g.fillStyle = color;
  g.fillRect(0, 0, SIZE, SIZE);
};
const line = (g: CanvasRenderingContext2D, color: string, width: number, ...points: [number, number][]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
/** Made-up writing: a wobbly line. */
const scribble = (g: CanvasRenderingContext2D, color: string, x: number, y: number, long: number, width = 3) =>
  line(g, color, width, ...Array.from({ length: Math.ceil(long / 5) }, (_, i): [number, number] => [x + i * 5, y + Math.sin(i * 1.9 + y) * 3 + (i % 5 === 4 ? 3 : 0)]));

const PAINTERS: Record<Paper['id'], Painter> = {
  lined(g) {
    fill(g, '#ffffff');
    for (let y = 26; y < SIZE; y += 18) line(g, '#7fa8e8', 3, [0, y], [SIZE, y]);
    line(g, '#ee6a6a', 4, [46, 0], [46, SIZE]);
    for (let i = 0; i < 6; i++) scribble(g, '#3a4a80', 56, 38 + i * 36, 110 + ((i * 47) % 70));
  },
  graph(g) {
    fill(g, '#f4fff6');
    for (let n = 0; n <= SIZE; n += 16) {
      const big = n % 64 === 0;
      line(g, big ? '#4fb07a' : '#a8dcb8', big ? 4 : 2, [n, 0], [n, SIZE]);
      line(g, big ? '#4fb07a' : '#a8dcb8', big ? 4 : 2, [0, n], [SIZE, n]);
    }
    line(g, '#d0402f', 7, [10, 220], [60, 170], [104, 188], [150, 96], [192, 120], [246, 30]);
  },
  pizza(g) {
    fill(g, '#fff0d0');
    for (let i = 0; i < 16; i++) for (const y of [0, 240]) {
      g.fillStyle = i % 2 ? '#d8382c' : '#2f8f4e';
      g.fillRect(i * 16, y, 16, 16);
    }
    g.fillStyle = '#c4281f';
    g.font = font(50, 900);
    g.textAlign = 'center';
    g.fillText('PIZZA', 128, 66);
    for (const [x, y] of [[72, 134], [184, 170]] as const) {
      g.fillStyle = '#d89a4a';
      g.beginPath();
      g.arc(x, y, 42, 0, 7);
      g.fill();
      g.fillStyle = '#ffd35a';
      g.beginPath();
      g.arc(x, y, 34, 0, 7);
      g.fill();
      g.fillStyle = '#d8382c';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(x + Math.cos(i * 1.2) * (i % 2 ? 20 : 9), y + Math.sin(i * 1.2) * (i % 2 ? 20 : 9), 7, 0, 7);
        g.fill();
      }
    }
    for (let i = 0; i < 3; i++) scribble(g, '#8a4a2a', 130, 94 + i * 15, 90);
    for (let i = 0; i < 3; i++) scribble(g, '#8a4a2a', 28, 196 + i * 15, 90);
  },
  tax(g) {
    fill(g, '#f6f3ff');
    g.fillStyle = '#3a3f58';
    g.font = font(27, 900);
    g.fillText('FORM 0-UCH', 14, 34);
    for (let i = 0; i < 7; i++) {
      const y = 48 + i * 29;
      g.strokeStyle = '#5a6080';
      g.lineWidth = 3;
      g.strokeRect(14, y, 150, 22);
      g.strokeRect(172, y, 70, 22);
      if (i % 3 !== 2) scribble(g, '#6a7090', 22, y + 12, 70 + ((i * 31) % 60), 2.5);
    }
    // A stamp.
    g.save();
    g.translate(170, 176);
    g.rotate(-0.35);
    g.strokeStyle = g.fillStyle = '#e0443a';
    g.lineWidth = 7;
    g.strokeRect(-66, -28, 132, 52);
    g.textAlign = 'center';
    g.font = font(38, 900);
    g.fillText('LATE!', 0, 12);
    g.restore();
  },
  map(g) {
    fill(g, '#eccf92');
    g.fillStyle = '#8fc0b8';
    g.fillRect(0, 0, 70, SIZE);
    g.beginPath();
    for (let y = 0; y <= SIZE; y += 32) g.arc(70, y, 22, 0, 7);
    g.fill();
    g.setLineDash([14, 12]);
    line(g, '#8a4a20', 7, [104, 236], [150, 190], [108, 146], [168, 104], [200, 62]);
    g.setLineDash([]);
    line(g, '#d0281f', 13, [186, 34], [224, 72]);
    line(g, '#d0281f', 13, [224, 34], [186, 72]);
    for (const [x, y] of [[200, 190], [224, 170], [212, 150]] as const) line(g, '#5a7a3a', 9, [x - 14, y + 12], [x, y - 14], [x + 14, y + 12]);
    line(g, '#6a4a2a', 5, [34, 40], [34, 84]);
    line(g, '#6a4a2a', 5, [14, 62], [54, 62]);
  },
  crayon(g) {
    fill(g, '#ffffff');
    const random = dice(3);
    // Coloring in, badly.
    const shade = (color: string, x: number, y: number, w: number, h: number) => { for (let i = 0; i < h; i += 7) line(g, color, 8, [x + random() * 9, y + i], [x + w - random() * 9, y + i + 5]); };
    shade('#5ab8f0', 0, 4, SIZE, 44);
    shade('#5cc45a', 0, 212, SIZE, 44);
    g.fillStyle = '#ffc928';
    g.beginPath();
    g.arc(212, 48, 30, 0, 7);
    g.fill();
    shade('#f0705a', 40, 136, 84, 76);
    line(g, '#8a3ac0', 10, [30, 138], [82, 88], [136, 138], [30, 138]);
    shade('#7a5030', 72, 172, 22, 40);
    // Somebody waving.
    line(g, '#e0408a', 9, [190, 150], [190, 190], [174, 218]);
    line(g, '#e0408a', 9, [190, 190], [208, 218]);
    line(g, '#e0408a', 9, [166, 146], [190, 164], [220, 138]);
    g.lineWidth = 8;
    g.beginPath();
    g.arc(190, 132, 17, 0, 7);
    g.stroke();
  },
};

/** Paints them all: one canvas each, in the same order as PAPERS. */
export function paintPapers(): HTMLCanvasElement[] {
  return PAPERS.map(({ id }) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d')!;
    g.lineCap = g.lineJoin = 'round';
    PAINTERS[id](g);
    return canvas;
  });
}
