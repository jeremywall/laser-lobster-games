import { colOf, cookFrom, DIRS, dishOf, FOODS, RADIUS, RECIPES, rowOf } from './shared.ts';
import type { Food, Item, Kitchen, RecipeId, TileView } from './shared.ts';

const INK = '#1d1a2b';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

/** How each food looks raw, and once it's done if that's a different picture. */
export const FOOD_LOOK: Record<Food, { raw: string; done?: string; tint?: string }> = {
  bun: { raw: '🍞' },
  cheese: { raw: '🧀' },
  patty: { raw: '🥩', tint: 'sepia(1) saturate(1.6) brightness(0.55)' },
  sausage: { raw: '🌭', tint: 'saturate(1.6) brightness(0.8)' },
  lettuce: { raw: '🥬' },
  tomato: { raw: '🍅' },
  potato: { raw: '🥔', done: '🍟' },
  sandwich: { raw: '🥪', tint: 'sepia(0.7) saturate(1.8) brightness(0.9)' },
  batter: { raw: '🥣', done: '🥞' },
  icecream: { raw: '🍨', done: '🥤' },
};

export const DISH_LOOK: Record<RecipeId, { emoji: string; badge?: string }> = {
  burger: { emoji: '🍔' },
  hotdog: { emoji: '🌭' },
  fries: { emoji: '🍟' },
  shake: { emoji: '🥤' },
  cheeseburger: { emoji: '🍔', badge: '🧀' },
  grilledcheese: { emoji: '🥪' },
  pancakes: { emoji: '🥞' },
  salad: { emoji: '🥗' },
  deluxe: { emoji: '🍔', badge: '🥬' },
};

/** How a food is made, as little pictures: chop, then the cooker. */
export function stepsOf(food: Food): string {
  const info = FOODS[food];
  const cook = { grill: '🔥', fryer: '🫕', griddle: '🍳', blender: '🌀' };
  return (info.chop ? '🔪' : '') + (info.cook ? cook[info.cook] : '');
}

export interface CookSprite {
  x: number;
  y: number;
  facing: number;
  color: string;
  name: string;
  isMe: boolean;
  held: Item | null;
}

export interface Scene {
  kitchen: Kitchen;
  tiles: Map<number, TileView>;
  cooks: CookSprite[];
  /** The tile I'm facing, outlined, and whether it would refuse what I'm doing. */
  target: number | null;
  targetBad: boolean;
  myColor: string;
  /** Seconds, for flicker and flashing. */
  time: number;
}

export function drawScene(g: CanvasRenderingContext2D, scale: number, scene: Scene) {
  const k = scene.kitchen;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, k.cols, k.rows.length);
  for (let t = 0; t < k.kinds.length; t++) drawTile(g, scene, t);
  if (scene.target !== null) {
    const x = colOf(k, scene.target);
    const y = rowOf(k, scene.target);
    g.save();
    g.strokeStyle = scene.targetBad ? '#ff3b3b' : scene.myColor;
    g.lineWidth = 0.09;
    g.setLineDash([0.18, 0.1]);
    g.strokeRect(x + 0.06, y + 0.06, 0.88, 0.88);
    g.restore();
  }
  for (const t of scene.tiles.values()) drawOnTile(g, scene, t);
  // Me on top, so I never lose myself in a crowd.
  for (const c of scene.cooks) if (!c.isMe) drawCook(g, c);
  for (const c of scene.cooks) if (c.isMe) drawCook(g, c);
}

function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, r = 0.08) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

function emoji(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, filter = 'none') {
  g.save();
  g.font = `${size}px ${EMOJI}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (filter !== 'none') g.filter = filter;
  g.fillText(text, x, y);
  g.restore();
}

function drawTile(g: CanvasRenderingContext2D, scene: Scene, t: number) {
  const k = scene.kitchen;
  const x = colOf(k, t);
  const y = rowOf(k, t);
  const kind = k.kinds[t]!;
  if (kind === 'floor') {
    // Diner checkerboard.
    g.fillStyle = (x + y) % 2 ? '#f3ece0' : '#d8cbb6';
    g.fillRect(x, y, 1, 1);
    return;
  }
  if (kind === 'window') {
    g.fillStyle = '#e63946';
    g.fillRect(x, y, 1, 1);
    g.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) g.fillRect(x + i * 0.25, y, 0.125, 0.22);
    emoji(g, '🛎️', x + 0.5, y + 0.6, 0.48);
    return;
  }
  // Everything else sits on a counter.
  g.fillStyle = '#3f8f86';
  g.fillRect(x, y, 1, 1);
  box(g, x + 0.04, y + 0.04, 0.92, 0.86, '#7fd1c7', 0.06);
  switch (kind) {
    case 'crate': {
      box(g, x + 0.08, y + 0.08, 0.84, 0.8, '#b97a3d');
      g.strokeStyle = '#8a5524';
      g.lineWidth = 0.04;
      g.strokeRect(x + 0.14, y + 0.14, 0.72, 0.68);
      const food = k.crates[t]!;
      emoji(g, FOOD_LOOK[food].raw, x + 0.5, y + 0.5, 0.52);
      break;
    }
    case 'board':
      box(g, x + 0.12, y + 0.14, 0.76, 0.68, '#e9c590', 0.1);
      break;
    case 'grill':
      box(g, x + 0.08, y + 0.08, 0.84, 0.8, '#2f2f33');
      g.strokeStyle = '#6b6b70';
      g.lineWidth = 0.05;
      g.beginPath();
      for (let i = 1; i < 5; i++) {
        g.moveTo(x + 0.08 + i * 0.168, y + 0.14);
        g.lineTo(x + 0.08 + i * 0.168, y + 0.82);
      }
      g.stroke();
      break;
    case 'fryer':
      box(g, x + 0.08, y + 0.08, 0.84, 0.8, '#9aa3ab');
      box(g, x + 0.16, y + 0.16, 0.68, 0.64, '#e0a92a', 0.06);
      break;
    case 'griddle':
      box(g, x + 0.08, y + 0.08, 0.84, 0.8, '#4a4f57');
      box(g, x + 0.16, y + 0.16, 0.3, 0.1, '#ffffff22', 0.04);
      break;
    case 'blender':
      box(g, x + 0.26, y + 0.66, 0.48, 0.22, '#444');
      box(g, x + 0.3, y + 0.1, 0.4, 0.58, '#d6ecffcc', 0.06);
      break;
    case 'sink':
      box(g, x + 0.1, y + 0.1, 0.8, 0.76, '#c7ced6');
      box(g, x + 0.18, y + 0.18, 0.64, 0.6, '#5fa8d3', 0.12);
      break;
    case 'rack':
      box(g, x + 0.1, y + 0.1, 0.8, 0.76, '#c7ced6');
      break;
    case 'dirty':
      box(g, x + 0.1, y + 0.1, 0.8, 0.76, '#3b3b44');
      emoji(g, '↩️', x + 0.78, y + 0.22, 0.24);
      break;
    case 'trash':
      box(g, x + 0.18, y + 0.12, 0.64, 0.72, '#6c757d', 0.12);
      emoji(g, '🗑️', x + 0.5, y + 0.48, 0.48);
      break;
    default:
      break;
  }
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, amount: number, color: string) {
  box(g, x + 0.1, y - 0.02, 0.8, 0.14, '#000000aa', 0.05);
  box(g, x + 0.13, y + 0.01, 0.74 * Math.min(1, amount), 0.08, color, 0.03);
}

function drawOnTile(g: CanvasRenderingContext2D, scene: Scene, tile: TileView) {
  const k = scene.kitchen;
  const x = colOf(k, tile.i);
  const y = rowOf(k, tile.i);
  const kind = k.kinds[tile.i]!;
  const cx = x + 0.5;
  const cy = y + 0.48;
  if (tile.n) {
    const dirty = kind !== 'rack';
    const shown = Math.min(tile.n, 4);
    for (let i = 0; i < shown; i++) drawPlate(g, cx, cy + 0.08 - i * 0.07, 0.3, dirty);
    label(g, `${tile.n}`, x + 0.82, y + 0.8, 0.3);
    if (kind === 'sink' && tile.wash) bar(g, x, y + 0.02, tile.wash, '#7ee0ff');
  }
  if (tile.item) {
    const item = tile.item;
    drawItem(g, item, cx, cy, 0.62, k.menu, scene.time);
    if (item.k === 'food') {
      const cooking = FOODS[item.f].cook === kind;
      if (kind === 'board' && item.s === 'raw' && item.p > 0) bar(g, x, y + 0.02, item.p, '#7cff6b');
      if (cooking && item.s === cookFrom(item.f) && item.p > 0) bar(g, x, y + 0.02, item.p, '#7cff6b');
      if (cooking && kind !== 'blender' && (item.s === 'cooked' || item.s === 'burnt')) {
        // Burning: an orange bar, then red and flashing once it's burnt.
        const flash = item.s === 'burnt' || item.p > 0.5 ? Math.sin(scene.time * 14) > 0 : true;
        if (flash) bar(g, x, y + 0.02, item.p, item.s === 'burnt' ? '#ff2e2e' : '#ffb02e');
        if (item.s === 'burnt' || item.p > 0.5) emoji(g, '⚠️', x + 0.82, y + 0.24, 0.3);
      }
    }
  }
  if (tile.fire) {
    const flicker = 1 + Math.sin(scene.time * 17 + tile.i) * 0.08;
    emoji(g, '🔥', cx, cy - 0.05, 0.9 * flicker * (0.5 + tile.fire * 0.5));
    if (tile.fire < 1) bar(g, x, y + 0.86, tile.fire, '#ff5a2e');
  }
}

function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  g.save();
  g.font = `800 ${size}px 'Nunito Variable', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = INK;
  g.lineWidth = size * 0.3;
  g.lineJoin = 'round';
  g.strokeText(text, x, y);
  g.fillStyle = '#fff';
  g.fillText(text, x, y);
  g.restore();
}

function drawPlate(g: CanvasRenderingContext2D, x: number, y: number, r: number, dirty: boolean) {
  g.beginPath();
  g.ellipse(x, y, r, r * 0.9, 0, 0, Math.PI * 2);
  g.fillStyle = dirty ? '#c9b994' : '#ffffff';
  g.fill();
  g.strokeStyle = dirty ? '#8a7a55' : '#b8c4cf';
  g.lineWidth = 0.035;
  g.stroke();
  if (dirty) {
    g.fillStyle = '#7a5a2a99';
    for (const [dx, dy, s] of [[-0.1, -0.05, 0.06], [0.08, 0.06, 0.05], [0.05, -0.1, 0.035]] as const) {
      g.beginPath();
      g.arc(x + dx * (r / 0.3), y + dy * (r / 0.3), s * (r / 0.3), 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** Draws a carried or set-down thing, `size` tiles across. */
export function drawItem(g: CanvasRenderingContext2D, item: Item, x: number, y: number, size: number, menu: readonly RecipeId[], time: number) {
  if (item.k === 'ext') {
    emoji(g, '🧯', x, y, size * 0.85);
    return;
  }
  if (item.k === 'plate') {
    drawPlate(g, x, y, size * 0.5, !!item.dirty);
    const dish = dishOf(item.parts, menu);
    if (dish) {
      const look = DISH_LOOK[dish];
      emoji(g, look.emoji, x, y - size * 0.04, size * 0.72);
      if (look.badge) emoji(g, look.badge, x + size * 0.3, y + size * 0.22, size * 0.34);
    } else {
      // Parts so far, in a little ring.
      item.parts.forEach((f, i) => {
        const a = (i / Math.max(1, item.parts.length)) * Math.PI * 2 - Math.PI / 2;
        const spread = item.parts.length > 1 ? size * 0.17 : 0;
        drawFood(g, f, 'done', x + Math.cos(a) * spread, y + Math.sin(a) * spread, size * 0.46);
      });
    }
    return;
  }
  if (item.s === 'chopped') {
    for (const [dx, dy] of [[-0.16, 0.08], [0.16, 0.08], [0, -0.12]] as const) {
      drawFood(g, item.f, 'raw', x + dx * size, y + dy * size, size * 0.45);
    }
  } else {
    drawFood(g, item.f, item.s === 'raw' ? 'raw' : 'done', x, y, size * 0.78);
  }
  if (item.s === 'burnt') {
    g.beginPath();
    g.arc(x, y, size * 0.4, 0, Math.PI * 2);
    g.fillStyle = '#1a1110c8';
    g.fill();
    const puff = (time * 1.5) % 1;
    g.globalAlpha = 1 - puff;
    emoji(g, '💨', x + size * 0.1, y - size * (0.3 + puff * 0.4), size * 0.4);
    g.globalAlpha = 1;
  }
}

function drawFood(g: CanvasRenderingContext2D, food: Food, look: 'raw' | 'done', x: number, y: number, size: number) {
  const info = FOOD_LOOK[food];
  if (look === 'done' && FOODS[food].cook) {
    if (info.done) emoji(g, info.done, x, y, size);
    else emoji(g, info.raw, x, y, size, info.tint);
  } else if (look === 'done' && FOODS[food].chop) {
    for (const [dx, dy] of [[-0.16, 0.08], [0.16, 0.08], [0, -0.12]] as const) emoji(g, info.raw, x + dx * size, y + dy * size, size * 0.55);
  } else {
    emoji(g, info.raw, x, y, size);
  }
}

/** A round cook in a chef's hat, looking the way they face, holding what they carry. */
function drawCook(g: CanvasRenderingContext2D, c: CookSprite) {
  const [fx, fy] = DIRS[c.facing] ?? DIRS[1]!;
  g.save();
  g.translate(c.x, c.y);
  // Shadow.
  g.beginPath();
  g.ellipse(0, 0.08, RADIUS * 1.15, RADIUS * 0.9, 0, 0, Math.PI * 2);
  g.fillStyle = '#00000033';
  g.fill();
  // Apron body.
  g.beginPath();
  g.arc(0, 0, RADIUS * 1.05, 0, Math.PI * 2);
  g.fillStyle = c.color;
  g.fill();
  g.strokeStyle = c.isMe ? '#fff' : INK;
  g.lineWidth = c.isMe ? 0.07 : 0.045;
  g.stroke();
  // Eyes, looking the way they face.
  for (const side of [-1, 1]) {
    const ex = fx * 0.17 + -fy * side * 0.11;
    const ey = fy * 0.17 + fx * side * 0.11 + 0.02;
    g.beginPath();
    g.arc(ex, ey, 0.07, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.beginPath();
    g.arc(ex + fx * 0.025, ey + fy * 0.025, 0.035, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
  }
  // Chef's hat, a puff on top, set back from the way they face.
  g.beginPath();
  g.ellipse(-fx * 0.1, -fy * 0.1 - 0.12, 0.2, 0.15, 0, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.strokeStyle = '#c9c9d6';
  g.lineWidth = 0.025;
  g.stroke();
  g.restore();
  if (c.held) drawItem(g, c.held, c.x + fx * 0.42, c.y + fy * 0.42 + 0.04, 0.5, MENU_ALL, 0);
  const labelY = c.y - 0.62 < 0.2 ? c.y + 0.65 : c.y - 0.62;
  label(g, c.name, c.x, labelY, 0.28);
}

const MENU_ALL = Object.keys(RECIPES) as RecipeId[];
