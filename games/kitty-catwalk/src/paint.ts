import * as THREE from 'three';
import type { Color, Item } from './items.ts';

/** The colors, patterns and glitter that clothes are painted with. */

export const HEX: Record<Color, string> = {
  pink: '#ff74b8',
  purple: '#9257e0',
  blue: '#3a97f2',
  green: '#3dbb5e',
  red: '#e93645',
  orange: '#ff8b2b',
  gold: '#ffc933',
  silver: '#b9c4d3',
  white: '#ffffff',
  black: '#322d3f',
  brown: '#a06a3d',
};

type Pattern = 'plain' | 'stripes' | 'checks' | 'dots' | 'scales' | 'stars';

const TILE = 128;

export function starPath(g: CanvasRenderingContext2D, x: number, y: number, r: number, points = 5, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const size = i % 2 ? r * inner : r;
    const a = (i * Math.PI) / points - Math.PI / 2;
    g.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
  }
  g.closePath();
}

const mix = (hex: string, other: string, share: number) => `#${new THREE.Color(hex).lerp(new THREE.Color(other), share).getHexString()}`;

/** One tile of a pattern, in `a` with `b` on it. Only ever these two colors, so clues stay true. */
function drawTile(g: CanvasRenderingContext2D, pattern: Pattern, a: string, b: string, glitter: boolean) {
  g.fillStyle = a;
  g.fillRect(0, 0, TILE, TILE);
  g.fillStyle = g.strokeStyle = b;
  const half = TILE / 2;
  if (pattern === 'stripes') g.fillRect(0, 0, TILE, half);
  if (pattern === 'checks') {
    g.fillRect(0, 0, half, half);
    g.fillRect(half, half, half, half);
  }
  if (pattern === 'dots') {
    for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]] as const) {
      g.beginPath();
      g.arc(x * TILE, y * TILE, TILE * 0.15, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (pattern === 'stars') {
    for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]] as const) {
      starPath(g, x * TILE, y * TILE, TILE * 0.22);
      g.fill();
    }
  }
  if (pattern === 'scales') {
    g.lineWidth = TILE * 0.07;
    for (const [x, y] of [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1], [0.5, -0.5]] as const) {
      g.beginPath();
      g.arc(x * TILE, y * TILE, half, 0, Math.PI);
      g.stroke();
    }
  }
  if (glitter) {
    for (let i = 0; i < 90; i++) {
      // The same flecks every time.
      const spot = (n: number) => { const s = Math.sin((i + 1) * n) * 43758.5453; return s - Math.floor(s); };
      g.fillStyle = i % 3 ? mix(i % 2 ? a : b, '#ffffff', 0.65) : mix(a, '#000000', 0.2);
      starPath(g, spot(12.9) * TILE, spot(78.2) * TILE, 1.5 + spot(37.7) * 4, 4, 0.35);
      g.fill();
    }
  }
}

/** Makes materials, and keeps them so the same one isn't made twice. */
export class Paints {
  private readonly made = new Map<string, THREE.Material>();
  private readonly textures: THREE.Texture[] = [];

  /** The paint pots for one item: only its own colors. */
  for(item: Item): ItemPaint {
    return new ItemPaint(this, item);
  }

  private keep<M extends THREE.Material>(key: string, make: () => M): M {
    let found = this.made.get(key);
    if (!found) this.made.set(key, found = make());
    return found as M;
  }

  cloth(a: Color, b: Color, pattern: Pattern, repeat: readonly [number, number], glitter: boolean): THREE.Material {
    return this.keep(`${a} ${b} ${pattern} ${repeat} ${glitter}`, () => {
      const metal = a === 'gold' || a === 'silver';
      const material = new THREE.MeshPhongMaterial({
        color: HEX[a],
        side: THREE.DoubleSide,
        shininess: metal || glitter ? 90 : 18,
        specular: metal || glitter ? 0x888888 : 0x1c1c1c,
      });
      if (metal) material.emissive.set(HEX[a]).multiplyScalar(0.18);
      if (pattern !== 'plain' || glitter) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = TILE;
        drawTile(canvas.getContext('2d')!, pattern, HEX[a], HEX[b], glitter);
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(...repeat);
        map.anisotropy = 4;
        this.textures.push(map);
        material.map = map;
        material.color.set('#ffffff');
      }
      return material;
    });
  }

  glass(color: Color): THREE.Material {
    return this.keep(`glass ${color}`, () => new THREE.MeshPhongMaterial({
      color: HEX[color], transparent: true, opacity: 0.24, shininess: 120, specular: 0x999999, depthWrite: false,
    }));
  }

  /** A little twinkle, in a pale version of the color. */
  twinkle(color: Color): THREE.Material {
    return this.keep(`twinkle ${color}`, () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const g = canvas.getContext('2d')!;
      g.fillStyle = mix(HEX[color], '#ffffff', 0.75);
      starPath(g, 32, 32, 31, 4, 0.2);
      g.fill();
      g.strokeStyle = HEX[color];
      g.lineWidth = 2;
      g.stroke();
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      this.textures.push(map);
      return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
    });
  }

  dispose() {
    for (const material of this.made.values()) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.made.clear();
  }
}

/** Colors are asked for by their place in the item's list, so a model can't use one that isn't on it. */
export class ItemPaint {
  private readonly paints: Paints;
  private readonly item: Item;
  constructor(paints: Paints, item: Item) {
    this.paints = paints;
    this.item = item;
  }
  private color(i: number): Color {
    const color = this.item.colors[i];
    if (!color) throw new Error(`${this.item.id} has no color ${i}`);
    return color;
  }
  private get glitter() { return this.item.look.includes('sparkly'); }
  plain = (i = 0) => this.paints.cloth(this.color(i), this.color(i), 'plain', [3, 3], this.glitter);
  stripes = (i = 0, j = 1, n = 4) => this.paints.cloth(this.color(i), this.color(j), 'stripes', [1, n], this.glitter);
  checks = (i = 0, j = 1, n = 3) => this.paints.cloth(this.color(i), this.color(j), 'checks', [n * 2, n], this.glitter);
  dots = (i = 0, j = 1, n = 2) => this.paints.cloth(this.color(i), this.color(j), 'dots', [n * 2, n], this.glitter);
  scales = (i = 0, j = 1, n = 4) => this.paints.cloth(this.color(i), this.color(j), 'scales', [n * 2, n], this.glitter);
  stars = (i = 0, j = 1, n = 2) => this.paints.cloth(this.color(i), this.color(j), 'stars', [n * 2, n], this.glitter);
  glass = (i = 0) => this.paints.glass(this.color(i));
  twinkle = () => this.paints.twinkle(this.color(0));
}
