import * as THREE from 'three';
import { seeded } from './arena.ts';

/**
 * Surfaces drawn on canvases when the map loads, so the game downloads no pictures.
 *
 * Most are pale and get their color from the faces they're on, so one brick texture serves
 * every building.
 */

type Draw = (g: CanvasRenderingContext2D, size: number, random: () => number) => void;

/**
 * Every surface is painted at this many times its size in pixels: 2 at High (`bigTextures` in
 * quality.ts), so it stays sharp up close, and 1 below. The drawing itself is scaled to match, so
 * each pattern looks the same, only crisper. Set with `setTextureScale` before a map is built.
 */
export const BIG_TEXTURE_SCALE = 2;
let TEXTURE_SCALE = 1;

export function setTextureScale(big: boolean): void {
  TEXTURE_SCALE = big ? BIG_TEXTURE_SCALE : 1;
}

/** A canvas \`size\` units across, \`TEXTURE_SCALE\` pixels to a unit. */
function blank(size: number, readBack: boolean): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size * TEXTURE_SCALE;
  const g = c.getContext('2d', { willReadFrequently: readBack })!;
  g.scale(TEXTURE_SCALE, TEXTURE_SCALE);
  return [c, g];
}

/** `readBack` is for one that `relief` is painted on: then the browser keeps it where reading it is quick, not on the graphics card. */
function canvas(size: number, seed: number, draw: Draw, readBack = true): HTMLCanvasElement {
  const [c, g] = blank(size, readBack);
  draw(g, size, seeded(seed));
  return c;
}

function texture(source: HTMLCanvasElement, color = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(source);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  // Big textures get as much as the graphics card allows (three.js caps it there).
  t.anisotropy = TEXTURE_SCALE > 1 ? 16 : 8;
  return t;
}

const gray = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

/** Lots of small soft dots, for grit. */
function speckle(g: CanvasRenderingContext2D, size: number, random: () => number, count: number, from: number, to: number, r0: number, r1: number) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = gray(Math.floor(from + random() * (to - from)), 0.5 + random() * 0.5);
    g.beginPath();
    g.arc(random() * size, random() * size, r0 + random() * (r1 - r0), 0, Math.PI * 2);
    g.fill();
  }
}

/** Big soft blotches, so a repeated texture doesn't look like a grid. */
function blotches(g: CanvasRenderingContext2D, size: number, random: () => number, count: number, from: number, to: number) {
  for (let i = 0; i < count; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = size * (0.08 + random() * 0.2);
    const v = Math.floor(from + random() * (to - from));
    const fade = g.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, gray(v, 0.35));
    fade.addColorStop(1, gray(v, 0));
    g.fillStyle = fade;
    // Drawn nine times so the blotch wraps around the edges and the texture tiles cleanly.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
  }
}

/** A picture, and how strong its bumps are: the lighter it is, the higher it stands. */
export interface Surface { map: THREE.Texture; bump?: number }

// Change these to tune the light and shade painted on by `relief`.
/** How bright the whole sky is next to the sun. */
const SKY = 0.17;
/** Where the sun is (along the picture, down it and out of it) over the ground, and on a wall, where it mostly comes from above. */
const SUN = { ground: [0.47, 0.3, 0.83], wall: [0.3, -0.8, 0.52] } as const;
/** How bright it all is, to match what three.js's own bumps look like: they lean away from the light more than toward it. */
const DIM = 0.96;

/**
 * Paints the light and shade on a surface's bumps into its picture, `bump` times as strong as they come. Working it out for
 * every pixel on the screen, as three.js's `bumpMap` does, means reading the picture three more times there.
 */
export function relief(map: THREE.Texture, bump: number, on: keyof typeof SUN): void {
  const source = map.image as HTMLCanvasElement;
  const { width, height } = source;
  const g = source.getContext('2d')!;
  const picture = g.getImageData(0, 0, width, height);
  const { data } = picture;
  const high = new Float32Array(width * height);
  const level = Float32Array.from({ length: 256 }, (_, v) => bump * Math.pow(v / 255, 2.2));
  for (let i = 0; i < high.length; i++) high[i] = level[data[i * 4]!]!;
  const [sx, sy, out] = SUN[on];
  // From one spot to the next but one, so the shade's still there from a few steps away, where the picture's drawn smaller.
  const step = 2 * TEXTURE_SCALE;
  const lit = new Float32Array(high.length);
  for (let y = 0, i = 0; y < height; y++) {
    const below = ((y + step) % height) * width;
    for (let x = 0; x < width; x++, i++) {
      const dx = high[y * width + ((x + step) % width)]! - high[i]!;
      const dy = high[below + x]! - high[i]!;
      const falls = (out - dx * sx - dy * sy) / Math.sqrt(1 + dx * dx + dy * dy);
      lit[i] = (DIM * (SKY + Math.max(0, falls))) / (SKY + out);
    }
  }
  for (let i = 0; i < high.length; i++) {
    const shade = Math.pow(lit[i]!, 1 / 2.2);
    for (let k = i * 4; k < i * 4 + 3; k++) data[k] = data[k]! * shade;
  }
  g.putImageData(picture, 0, 0);
}

export function asphalt(): Surface {
  return {
    map: texture(canvas(512, 3, (g, s, r) => {
      g.fillStyle = gray(206);
      g.fillRect(0, 0, s, s);
      blotches(g, s, r, 18, 170, 235);
      speckle(g, s, r, 9000, 140, 255, 0.4, 1.6);
      // A couple of tarred cracks.
      g.strokeStyle = gray(90, 0.7);
      g.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        let x = r() * s;
        let y = r() * s;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 9; k++) {
          x += (r() - 0.5) * 50;
          y += (r() - 0.3) * 30;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    })),
    bump: 0.6,
  };
}

export function grass(): Surface {
  return {
    map: texture(canvas(512, 4, (g, s, r) => {
      g.fillStyle = gray(200);
      g.fillRect(0, 0, s, s);
      blotches(g, s, r, 22, 150, 255);
      g.lineCap = 'round';
      for (let i = 0; i < 14000; i++) {
        const x = r() * s;
        const y = r() * s;
        const v = 120 + Math.floor(r() * 135);
        // A little yellow or blue in some blades, under the lawn's own green.
        const warm = r() < 0.3 ? 20 : 0;
        g.strokeStyle = `rgba(${v + warm},${v + warm / 2},${v - warm},0.9)`;
        g.lineWidth = 1 + r() * 1.5;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 5, y - 4 - r() * 7);
        g.stroke();
      }
    })),
    bump: 1.2,
  };
}

/** Square paving slabs, two by two. */
export function paving(): Surface {
  return {
    map: texture(canvas(256, 5, (g, s, r) => {
      g.fillStyle = gray(222);
      g.fillRect(0, 0, s, s);
      blotches(g, s, r, 10, 195, 245);
      speckle(g, s, r, 2500, 170, 250, 0.4, 1.3);
      g.fillStyle = gray(150);
      for (const at of [0, s / 2]) {
        g.fillRect(at, 0, 3, s);
        g.fillRect(0, at, s, 3);
      }
    })),
    bump: 1.5,
  };
}

export function sand(): Surface {
  return {
    map: texture(canvas(256, 6, (g, s, r) => {
      g.fillStyle = gray(232);
      g.fillRect(0, 0, s, s);
      blotches(g, s, r, 10, 205, 255);
      // Ripples left by the wind.
      g.strokeStyle = gray(200, 0.5);
      g.lineWidth = 2;
      for (let y = 0; y < s; y += 11) {
        g.beginPath();
        for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin((x / s) * Math.PI * 4 + y) * 3);
        g.stroke();
      }
      speckle(g, s, r, 4000, 180, 255, 0.3, 0.9);
    })),
    bump: 0.8,
  };
}

export function gravel(): Surface {
  return {
    map: texture(canvas(256, 7, (g, s, r) => {
      g.fillStyle = gray(190);
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = gray(140 + Math.floor(r() * 115));
        g.beginPath();
        g.ellipse(r() * s, r() * s, 1.5 + r() * 3, 1 + r() * 2.2, r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    })),
    bump: 1.4,
  };
}

/** Bare earth with a few pebbles, under everything else. */
export function dirt(): Surface {
  return {
    map: texture(canvas(256, 8, (g, s, r) => {
      g.fillStyle = gray(205);
      g.fillRect(0, 0, s, s);
      blotches(g, s, r, 16, 160, 245);
      speckle(g, s, r, 3000, 150, 250, 0.5, 2);
    })),
    bump: 1,
  };
}

const CURTAINS = ['#e8c35a', '#d96a5a', '#7fb0d9', '#9ad08a', '#e8e0d0', '#c98ad9'];

/**
 * Glass with a sky in it. What's behind is sometimes a curtain, a plant or a cat,
 * because somebody lives there.
 */
function glass(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number) {
  const sky = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  sky.addColorStop(0, '#9cc4de');
  sky.addColorStop(0.45, '#4f7894');
  sky.addColorStop(1, '#22384a');
  g.fillStyle = sky;
  g.fillRect(x, y, w, h);
  const what = r();
  if (what < 0.35) {
    g.fillStyle = CURTAINS[Math.floor(r() * CURTAINS.length)]!;
    g.globalAlpha = 0.85;
    g.fillRect(x, y, w * 0.28, h);
    g.fillRect(x + w * 0.72, y, w * 0.28, h);
    g.globalAlpha = 1;
  } else if (what < 0.45) {
    // A cat on the sill.
    g.fillStyle = '#1d1d22';
    const cx = x + w * (0.3 + r() * 0.4);
    const base = y + h;
    g.beginPath();
    g.ellipse(cx, base - h * 0.12, w * 0.14, h * 0.13, 0, 0, Math.PI * 2);
    g.arc(cx + w * 0.05, base - h * 0.3, w * 0.09, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(cx - w * 0.02, base - h * 0.34);
    g.lineTo(cx + w * 0.0, base - h * 0.45);
    g.lineTo(cx + w * 0.05, base - h * 0.36);
    g.moveTo(cx + w * 0.07, base - h * 0.36);
    g.lineTo(cx + w * 0.12, base - h * 0.45);
    g.lineTo(cx + w * 0.13, base - h * 0.33);
    g.fill();
  } else if (what < 0.55) {
    // A pot plant.
    g.fillStyle = '#b5653a';
    g.fillRect(x + w * 0.4, y + h * 0.8, w * 0.2, h * 0.2);
    g.fillStyle = '#3f8a3a';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(x + w * (0.38 + r() * 0.24), y + h * (0.62 + r() * 0.15), w * 0.08, 0, Math.PI * 2);
      g.fill();
    }
  } else if (what < 0.62) {
    // Lights on inside.
    g.fillStyle = '#ffe9a8';
    g.globalAlpha = 0.6;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
  }
  // A streak of reflected light across the glass.
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.moveTo(x + w * 0.15, y + h);
  g.lineTo(x + w * 0.45, y);
  g.lineTo(x + w * 0.6, y);
  g.lineTo(x + w * 0.3, y + h);
  g.fill();
}

/** Brick, with two by two windows that each look a little different. Seven units square. */
export function officeWall(): Surface {
  return { map: texture(canvas(512, 9, (g, s, r) => {
    g.fillStyle = gray(225);
    g.fillRect(0, 0, s, s);
    // Bricks, a few shades apart.
    const bh = 10;
    for (let row = 0; row * bh < s; row++) {
      const shift = row % 2 ? 0 : 14;
      for (let x = -shift; x < s; x += 28) {
        g.fillStyle = gray(200 + Math.floor(r() * 50));
        g.fillRect(x + 1, row * bh + 1, 26, bh - 2);
      }
    }
    for (const cx of [0, 1]) for (const cy of [0, 1]) {
      const x = cx * 256 + 58;
      const y = cy * 256 + 46;
      const w = 140;
      const h = 168;
      // Stone sill and lintel, then a frame, then glass.
      g.fillStyle = gray(245);
      g.fillRect(x - 14, y + h + 2, w + 28, 14);
      g.fillRect(x - 8, y - 14, w + 16, 12);
      g.fillStyle = gray(70);
      g.fillRect(x - 6, y - 4, w + 12, h + 8);
      glass(g, x, y, w, h, r);
      g.fillStyle = gray(70);
      g.fillRect(x + w / 2 - 3, y, 6, h);
      g.fillRect(x, y + h * 0.38, w, 6);
    }
  })), bump: 0.8 };
}

/** Shop windows and a door along the bottom of a building. Seven units wide. */
export function shopFront(): Surface {
  return { map: texture(canvas(512, 10, (g, s, r) => {
    g.fillStyle = gray(215);
    g.fillRect(0, 0, s, s);
    speckle(g, s, r, 1500, 180, 240, 0.5, 1.5);
    const top = 70;
    for (const [x, w] of [[24, 190], [298, 190]] as const) {
      g.fillStyle = gray(55);
      g.fillRect(x - 8, top - 8, w + 16, s - top - 22);
      glass(g, x, top, w, s - top - 46, r);
    }
    // The door.
    g.fillStyle = gray(55);
    g.fillRect(222, top + 30, 68, s - top - 22);
    glass(g, 230, top + 40, 52, s - top - 90, r);
    g.fillStyle = '#d9b23a';
    g.fillRect(272, 330, 6, 22);
    // Kickplate and step.
    g.fillStyle = gray(160);
    g.fillRect(0, s - 26, s, 26);
  })), bump: 0.8 };
}

/** Painted wooden siding with one window and shutters. 3.4 units square. */
export function siding(): Surface {
  return { map: texture(canvas(256, 11, (g, s, r) => {
    for (let y = 0; y < s; y += 16) {
      g.fillStyle = gray(236 + Math.floor(r() * 12));
      g.fillRect(0, y, s, 16);
      g.fillStyle = gray(190);
      g.fillRect(0, y + 14, s, 2);
    }
    const x = 78;
    const y = 52;
    const w = 100;
    const h = 120;
    g.fillStyle = gray(70);
    g.fillRect(x - 34, y - 4, 26, h + 8);
    g.fillRect(x + w + 8, y - 4, 26, h + 8);
    g.fillStyle = gray(55);
    for (let k = 0; k < 8; k++) {
      g.fillRect(x - 30, y + 6 + k * 14, 18, 4);
      g.fillRect(x + w + 12, y + 6 + k * 14, 18, 4);
    }
    g.fillStyle = gray(255);
    g.fillRect(x - 8, y - 8, w + 16, h + 16);
    glass(g, x, y, w, h, r);
    g.fillStyle = gray(255);
    g.fillRect(x + w / 2 - 3, y, 6, h);
    g.fillRect(x, y + h / 2 - 3, w, 6);
    g.fillRect(x - 12, y + h + 6, w + 24, 8);
  })), bump: 0.8 };
}

/** Rows of roof shingles, each a little different. Two units square. */
export function shingles(): Surface {
  return {
    map: texture(canvas(256, 12, (g, s, r) => {
      g.fillStyle = gray(150);
      g.fillRect(0, 0, s, s);
      const rows = 10;
      const h = s / rows;
      for (let row = 0; row < rows; row++) {
        const shift = row % 2 ? 0 : 16;
        for (let x = -shift; x < s; x += 32) {
          g.fillStyle = gray(175 + Math.floor(r() * 70));
          g.fillRect(x + 1, row * h, 30, h - 3);
          g.fillStyle = gray(110, 0.7);
          g.fillRect(x + 1, row * h + h - 5, 30, 3);
        }
      }
    })),
    bump: 2,
  };
}

/** Wooden planks with grain, for crates. One crate side. */
export function crateWood(): Surface {
  return {
    map: texture(canvas(256, 13, (g, s, r) => {
      g.fillStyle = '#dcb27a';
      g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 64) {
        g.fillStyle = `rgb(${210 + r() * 30},${165 + r() * 25},${110 + r() * 20})`;
        g.fillRect(0, y + 2, s, 60);
        g.strokeStyle = 'rgba(120,80,40,0.35)';
        g.lineWidth = 1.5;
        for (let k = 0; k < 6; k++) {
          const gy = y + 8 + r() * 50;
          g.beginPath();
          for (let x = 0; x <= s; x += 16) g.lineTo(x, gy + Math.sin(x / 30 + k) * 2.5);
          g.stroke();
        }
      }
      g.strokeStyle = '#8a6237';
      g.lineWidth = 20;
      g.strokeRect(10, 10, s - 20, s - 20);
      g.lineWidth = 16;
      g.beginPath();
      g.moveTo(18, 18);
      g.lineTo(s - 18, s - 18);
      g.stroke();
      g.fillStyle = '#5a5f66';
      for (const [x, y] of [[20, 20], [s - 20, 20], [20, s - 20], [s - 20, s - 20]]) {
        g.beginPath();
        g.arc(x!, y!, 5, 0, Math.PI * 2);
        g.fill();
      }
    })),
    bump: 1.5,
  };
}

export function bark(): Surface {
  return {
    map: texture(canvas(128, 14, (g, s, r) => {
      g.fillStyle = gray(200);
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i++) {
        g.strokeStyle = gray(110 + Math.floor(r() * 120), 0.8);
        g.lineWidth = 1 + r() * 3;
        const x = r() * s;
        g.beginPath();
        g.moveTo(x, 0);
        for (let y = 0; y <= s; y += 16) g.lineTo(x + Math.sin(y / 20 + i) * 3, y);
        g.stroke();
      }
    })),
    bump: 2.5,
  };
}

/** Light and dark patches, so a tree's crown looks like lots of leaves. */
export function leaves(): Surface {
  return {
    map: texture(canvas(256, 15, (g, s, r) => {
      g.fillStyle = gray(190);
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = gray(120 + Math.floor(r() * 135));
        g.beginPath();
        g.ellipse(r() * s, r() * s, 3 + r() * 5, 2 + r() * 3, r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    })),
    bump: 2,
  };
}

/** Gentle waves, as a normal map. */
export function waves(): THREE.Texture {
  const size = 256 * TEXTURE_SCALE;
  const height = (x: number, y: number) => {
    const u = (x / size) * Math.PI * 2;
    const v = (y / size) * Math.PI * 2;
    return Math.sin(u * 3 + v * 2) * 0.5 + Math.sin(u * 7 - v * 5) * 0.25 + Math.sin(u * 2 - v * 9) * 0.2 + Math.sin(u * 13 + v * 11) * 0.08;
  };
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = height(x + 1, y) - height(x - 1, y);
      const dy = height(x, y + 1) - height(x, y - 1);
      const n = new THREE.Vector3(-dx * 6 * TEXTURE_SCALE, -dy * 6 * TEXTURE_SCALE, 1).normalize();
      const i = (y * size + x) * 4;
      image.data[i] = (n.x * 0.5 + 0.5) * 255;
      image.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      image.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return texture(c, false);
}

/**
 * High only: broken white foam, for where the sea meets the sand: thick along the bottom edge (the
 * shore), in patches, thinning out to nothing at the top. Wraps sideways. Used as an alpha map.
 */
export function foam(): THREE.Texture {
  const t = texture(canvas(256, 19, (g, s, r) => {
    g.fillStyle = 'black';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      // Most blobs near the bottom, fewer and fainter further up.
      const up = Math.pow(r(), 2.2);
      const y = s * (1 - up * 0.9);
      const x = r() * s;
      const v = Math.floor(255 * (1 - up) * (0.6 + r() * 0.4));
      g.fillStyle = gray(v, 0.85);
      const rx = 3 + r() * 9;
      const ry = 1.5 + r() * 3;
      for (const dx of [-s, 0, s]) {
        g.beginPath();
        g.ellipse(x + dx, y, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, false), false);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A tuft of grass blades on a clear background, for little clumps scattered on lawns. */
export function tuft(): THREE.Texture {
  const t = texture(canvas(128, 16, (g, s, r) => {
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = s * (0.25 + r() * 0.5);
      const v = 150 + Math.floor(r() * 100);
      g.strokeStyle = `rgb(${v * 0.55},${v},${v * 0.35})`;
      g.lineWidth = 3 + r() * 3;
      g.beginPath();
      g.moveTo(x, s);
      g.quadraticCurveTo(x + (r() - 0.5) * 30, s * 0.5, x + (r() - 0.5) * 50, s * (0.05 + r() * 0.35));
      g.stroke();
    }
  }, false));
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Upright wooden boards, for huts, sheds and cabins. Two units square. */
export function boards(): Surface {
  return {
    map: texture(canvas(256, 17, (g, s, r) => {
      for (let x = 0; x < s; x += 32) {
        const v = 185 + Math.floor(r() * 60);
        g.fillStyle = gray(v);
        g.fillRect(x, 0, 32, s);
        g.strokeStyle = gray(v - 50, 0.5);
        g.lineWidth = 1;
        for (let k = 0; k < 4; k++) {
          const gx = x + 4 + r() * 24;
          g.beginPath();
          for (let y = 0; y <= s; y += 16) g.lineTo(gx + Math.sin(y / 25 + k + x) * 1.5, y);
          g.stroke();
        }
        g.fillStyle = gray(90);
        g.fillRect(x, 0, 2, s);
        g.fillStyle = gray(70);
        for (const y of [20, s - 20]) {
          g.beginPath();
          g.arc(x + 16, y, 2.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    })),
    bump: 1.5,
  };
}
