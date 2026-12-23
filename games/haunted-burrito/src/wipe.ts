import { INK } from './food.ts';

/** Between rounds the eater wipes the whole picture with a napkin, and there's a new meal behind it. */

/** How long it takes, and how long before the new round it starts, so it covers everything as that changes. */
const WIPE_MS = 1100;
export const WIPE_EARLY = 0.46;

export interface Wipe { start(): void; stop(): void }

export function createWipe(cloth: HTMLCanvasElement): Wipe {
  let moving: Animation | null = null;
  cloth.hidden = true;

  /** The napkin, a bit wider than the picture, with wavy edges and a glove pushing it along. */
  function paint() {
    const { width: w, height: h } = (cloth.parentElement!.getBoundingClientRect());
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const wide = w * 1.3;
    cloth.width = Math.round(wide * sharp);
    cloth.height = Math.round(h * sharp);
    const g = cloth.getContext('2d')!;
    g.scale(sharp, sharp);
    const size = Math.max(26, Math.min(w, h) / 9);
    const wave = size * 0.35;
    g.beginPath();
    for (let y = -10; y <= h + 10; y += 8) g.lineTo(wave * 2 + Math.sin(y / size) * wave, y);
    for (let y = h + 10; y >= -10; y -= 8) g.lineTo(wide - wave * 2 + Math.sin(y / size + 1) * wave, y);
    g.closePath();
    g.save();
    g.clip();
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 0, wide, h);
    g.fillStyle = '#ff6f6f88';
    for (let x = 0; x < wide; x += size * 2) g.fillRect(x, 0, size, h);
    for (let y = 0; y < h; y += size * 2) g.fillRect(0, y, wide, size);
    // Soft folds.
    for (let i = 0; i < 5; i++) {
      const x = (wide * (i + 0.6)) / 5;
      const fold = g.createLinearGradient(x - size, 0, x + size, 0);
      fold.addColorStop(0, '#2a123000');
      fold.addColorStop(0.5, '#2a123022');
      fold.addColorStop(1, '#2a123000');
      g.fillStyle = fold;
      g.fillRect(x - size, 0, size * 2, h);
    }
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.stroke();
    // The glove, on the front edge.
    const hand = Math.min(w, h) / 7;
    g.translate(wide - wave * 2 - hand * 1.3, h * 0.55);
    g.rotate(0.25);
    g.lineWidth = hand * 0.07;
    g.lineCap = 'round';
    for (const [color, width] of [[INK, hand * 1.1], ['#ff8a3c', hand * 0.96]] as const) {
      g.beginPath();
      g.moveTo(-hand * 0.6, hand * 0.8);
      g.lineTo(-hand * 3, h);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.fillStyle = '#fff8ec';
    g.strokeStyle = INK;
    g.lineWidth = hand * 0.08;
    g.beginPath();
    g.ellipse(0, 0, hand * 0.85, hand * 0.75, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.roundRect(hand * 0.3, -hand * 0.78 + i * hand * 0.39, hand * 0.95, hand * 0.36, hand * 0.18);
      g.fill();
      g.stroke();
    }
  }

  return {
    start() {
      if (moving) return;
      cloth.hidden = false;
      paint();
      // Without the movement for anyone who's asked for less of it.
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const frames: Keyframe[] = still
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }]
        : [{ translate: '-101%' }, { translate: '-12%', offset: 0.4 }, { translate: '-11%', offset: 0.55 }, { translate: '78%' }];
      moving = cloth.animate(frames, { duration: WIPE_MS, easing: 'linear' });
      moving.onfinish = moving.oncancel = () => {
        cloth.hidden = true;
        moving = null;
      };
    },
    stop: () => moving?.cancel(),
  };
}
