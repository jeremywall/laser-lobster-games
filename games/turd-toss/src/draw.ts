import { ARENA, POWERS } from './shared.ts';
import type { Pickup, Power } from './shared.ts';

/**
 * A little 3D engine for the jungle: world points are (x, height, z), a camera follows an ape
 * from behind, and everything is projected onto a canvas and drawn far to near.
 */

export const BURST_SECONDS = 0.7;
/** How far behind the ape the camera sits, and how high. */
const CAM_BACK = 13;
const CAM_UP = 6.5;
const LOOK_AHEAD = 7;
const NEAR = 0.5;

export interface Burst { x: number; z: number; age: number }
export interface DrawApe {
  x: number; z: number; angle: number; color: string; name: string; hearts: number;
  isMe: boolean; powers: Power[]; ready: boolean; safe: boolean;
}
export interface DrawPoop { x: number; z: number; age: number }
export interface Scene {
  time: number;
  /** The ape the camera follows. */
  cam: { x: number; z: number; angle: number };
  apes: DrawApe[];
  poops: DrawPoop[];
  pickups: Pickup[];
  bursts: Burst[];
  safeRadius: number;
  /** 0 to 1: how stormy the sky is. */
  storm: number;
  /** 0 to 1: the screen is splattered, because we got hit. */
  splat: number;
}

type V3 = [number, number, number];

/** Trees and bushes around the edge, always in the same places. */
const SCENERY = (() => {
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length: 46 }, (_, i) => {
    const around = (i / 46) * Math.PI * 2 + random() * 0.1;
    const out = ARENA + 3 + random() * 14;
    return {
      x: Math.cos(around) * out, z: Math.sin(around) * out, size: 0.8 + random() * 0.7,
      tint: Math.floor(random() * 3), palm: random() < 0.4,
    };
  });
})();
const LEAVES = ['#1f7a34', '#2a9d3f', '#17692e'];

export function drawScene(g: CanvasRenderingContext2D, w: number, h: number, s: Scene) {
  // --- Camera ---
  const fx = Math.cos(s.cam.angle);
  const fz = Math.sin(s.cam.angle);
  const pos: V3 = [s.cam.x - fx * CAM_BACK, CAM_UP, s.cam.z - fz * CAM_BACK];
  const look: V3 = [s.cam.x + fx * LOOK_AHEAD, 1.2, s.cam.z + fz * LOOK_AHEAD];
  const d = norm(sub(look, pos));
  const right: V3 = [-fz, 0, fx];
  const up = cross(right, d);
  const focal = Math.min(h * 0.85, w * 0.6);

  /** Camera space: x right, y up, z ahead. */
  const toCam = (p: V3): V3 => {
    const r = sub(p, pos);
    return [dot(r, right), dot(r, up), dot(r, d)];
  };
  const screen = (c: V3): [number, number] => [w / 2 + (c[0] / c[2]) * focal, h * 0.5 - (c[1] / c[2]) * focal];
  /** Where a world point lands, and how big a unit looks there. Null if it's behind us. */
  const at = (x: number, y: number, z: number) => {
    const c = toCam([x, y, z]);
    if (c[2] < NEAR) return null;
    const [sx, sy] = screen(c);
    return { x: sx, y: sy, scale: focal / c[2], depth: c[2] };
  };

  /** Traces a flat shape on the ground (or at a height), cut off at the front of the camera. */
  function trace(points: V3[]) {
    let cs = points.map(toCam);
    const out: V3[] = [];
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i]!;
      const b = cs[(i + 1) % cs.length]!;
      const ain = a[2] >= NEAR;
      const bin = b[2] >= NEAR;
      if (ain) out.push(a);
      if (ain !== bin) {
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
      }
    }
    cs = out;
    cs.forEach((c, i) => {
      const [x, y] = screen(c);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    if (cs.length > 0) g.closePath();
  }
  const circle = (cx: number, cz: number, r: number, y = 0, steps = 56): V3[] =>
    Array.from({ length: steps }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    });

  // --- Sky and ground ---
  const dark = s.storm;
  const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, mix([70, 170, 240], [40, 40, 70], dark));
  sky.addColorStop(1, mix([200, 240, 255], [95, 90, 120], dark));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  g.fillStyle = mix([30, 100, 45], [20, 55, 40], dark);
  g.beginPath();
  trace(circle(0, 0, 400, 0, 24));
  g.fill();
  g.fillStyle = mix([95, 190, 70], [60, 120, 70], dark);
  g.beginPath();
  trace(circle(0, 0, ARENA));
  g.fill();
  // Stripes of lighter grass, so you can feel yourself moving.
  g.strokeStyle = mix([120, 210, 90], [75, 140, 85], dark);
  g.lineWidth = 2;
  for (let r = 8; r < ARENA; r += 8) {
    g.beginPath();
    trace(circle(0, 0, r, 0, 48));
    g.stroke();
  }
  g.strokeStyle = '#6b4a25';
  g.lineWidth = Math.max(3, h / 90);
  g.beginPath();
  trace(circle(0, 0, ARENA));
  g.stroke();

  // The storm: everything beyond the calm circle is dark and swirly.
  if (s.safeRadius < ARENA || s.storm >= 1) {
    g.fillStyle = `rgba(70, 20, 110, ${0.35 + 0.1 * Math.sin(s.time * 3)})`;
    g.beginPath();
    trace(circle(0, 0, ARENA));
    trace(circle(0, 0, Math.max(0.5, s.safeRadius), 0, 56).reverse());
    g.fill('evenodd');
    g.strokeStyle = `rgba(255, 120, 255, ${0.7 + 0.3 * Math.sin(s.time * 6)})`;
    g.lineWidth = Math.max(3, h / 110);
    g.beginPath();
    trace(circle(0, 0, s.safeRadius));
    g.stroke();
    // Glowing curtain at the edge of the calm circle.
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const top = at(Math.cos(a) * s.safeRadius, 5, Math.sin(a) * s.safeRadius);
      const base = at(Math.cos(a) * s.safeRadius, 0, Math.sin(a) * s.safeRadius);
      if (!top || !base || base.depth < 8) continue;
      g.strokeStyle = 'rgba(210, 120, 255, 0.28)';
      g.lineWidth = Math.max(2, base.scale * 0.5);
      g.beginPath();
      g.moveTo(base.x, base.y);
      g.lineTo(top.x, top.y);
      g.stroke();
    }
  }

  // --- Things, far to near ---
  type Item = { depth: number; draw: () => void };
  const items: Item[] = [];
  const add = (x: number, z: number, draw: (p: NonNullable<ReturnType<typeof at>>) => void) => {
    const p = at(x, 0, z);
    if (p) items.push({ depth: p.depth, draw: () => draw(p) });
  };

  for (const tree of SCENERY) add(tree.x, tree.z, (p) => drawTree(g, p, tree.size, tree.palm, LEAVES[tree.tint]!, s.time));
  for (const item of s.pickups) add(item.x, item.z, (p) => drawPickup(g, p, item, s.time));
  for (const ape of s.apes) add(ape.x, ape.z, (p) => drawApe(g, p, ape, right, d, s.time));
  for (const poop of s.poops) {
    const lift = 2.2 + 0.6 * Math.sin(Math.min(1, poop.age / 1.4) * Math.PI);
    const p = at(poop.x, lift, poop.z);
    const shadow = at(poop.x, 0, poop.z);
    if (p && shadow) {
      items.push({
        depth: p.depth,
        draw: () => {
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.beginPath();
          g.ellipse(shadow.x, shadow.y, shadow.scale * 0.8, shadow.scale * 0.25, 0, 0, Math.PI * 2);
          g.fill();
          drawPoop(g, p.x, p.y, p.scale * 0.8, s.time * 9 + poop.age * 8);
        },
      });
    }
  }
  for (const b of s.bursts) {
    if (b.age < 0) continue;
    add(b.x, b.z, (p) => drawBurst(g, p, b.age));
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();

  // --- Aim marker: where you're throwing ---
  const me = s.apes.find((a) => a.isMe);
  if (me) {
    for (let k = 1; k <= 3; k++) {
      const r = 8 * k;
      const p = at(me.x + Math.cos(me.angle) * r, 0.1, me.z + Math.sin(me.angle) * r);
      if (!p) continue;
      g.fillStyle = `rgba(255,255,255,${0.7 - k * 0.15})`;
      g.beginPath();
      g.ellipse(p.x, p.y, p.scale * 0.5, p.scale * 0.17, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  // --- Weather ---
  if (s.storm > 0.3) {
    g.strokeStyle = `rgba(200, 220, 255, ${0.25 * s.storm})`;
    g.lineWidth = Math.max(1, h / 300);
    g.beginPath();
    for (let i = 0; i < 70 * s.storm; i++) {
      const x = ((i * 97.13 + s.time * 140) % (w + 80)) - 40;
      const y = ((i * 53.7 + s.time * 700) % h);
      g.moveTo(x, y);
      g.lineTo(x - 12, y + 34);
    }
    g.stroke();
    // Now and then, lightning.
    const flash = Math.max(0, Math.sin(s.time * 0.9 + 1.3) - 0.985) * 40;
    if (s.storm >= 1 && flash > 0) {
      g.fillStyle = `rgba(255,255,255,${Math.min(0.5, flash)})`;
      g.fillRect(0, 0, w, h);
    }
  }

  // --- Splatted! ---
  if (s.splat > 0) {
    g.fillStyle = `rgba(101, 67, 33, ${Math.min(0.85, s.splat)})`;
    for (let i = 0; i < 9; i++) {
      const x = ((i * 0.37 + 0.11) % 1) * w;
      const y = ((i * 0.53 + 0.17) % 1) * h * 0.9;
      const r = (0.05 + ((i * 0.29) % 0.08)) * h * (0.5 + s.splat * 0.5);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// --- Drawing the things ---

type Spot = { x: number; y: number; scale: number; depth: number };

function drawTree(g: CanvasRenderingContext2D, p: Spot, size: number, palm: boolean, leaf: string, time: number) {
  const hgt = (palm ? 9 : 7) * size * p.scale;
  g.strokeStyle = '#5c3b1e';
  g.lineWidth = Math.max(2, p.scale * 0.9 * size);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p.x, p.y);
  g.lineTo(p.x + (palm ? Math.sin(time * 0.8 + p.x) * p.scale * 0.2 : 0), p.y - hgt);
  g.stroke();
  g.fillStyle = leaf;
  const top = p.y - hgt;
  if (palm) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.ellipse(p.x + Math.cos(a) * 2.3 * size * p.scale, top + Math.sin(a) * 0.9 * size * p.scale,
        2.6 * size * p.scale, 0.8 * size * p.scale, a * 0.4, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    for (const [dx, dy, r] of [[0, 0, 3.2], [-2.4, 1.4, 2.4], [2.4, 1.4, 2.4], [0, -2, 2.4]] as const) {
      g.beginPath();
      g.arc(p.x + dx * size * p.scale, top + dy * size * p.scale, r * size * p.scale, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function drawPoop(g: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#7a4a22';
  const wob = Math.sin(spin) * 0.08 * r;
  for (const [dy, rw, rh] of [[0.5, 1, 0.55], [0, 0.72, 0.45], [-0.45, 0.45, 0.38]] as const) {
    g.beginPath();
    g.ellipse(wob * (1 - dy), dy * r, rw * r, rh * r, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.moveTo(-0.14 * r, -0.7 * r);
  g.quadraticCurveTo(0.1 * r + wob, -1.25 * r, 0.22 * r, -1.05 * r);
  g.lineTo(0.2 * r, -0.65 * r);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(-0.28 * r, 0.3 * r, 0.16 * r, 0, Math.PI * 2);
  g.arc(0.28 * r, 0.3 * r, 0.16 * r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#222';
  g.beginPath();
  g.arc(-0.26 * r, 0.32 * r, 0.07 * r, 0, Math.PI * 2);
  g.arc(0.3 * r, 0.32 * r, 0.07 * r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawPickup(g: CanvasRenderingContext2D, p: Spot, item: Pickup, time: number) {
  const bob = Math.sin(time * 3 + item.id) * 0.25;
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath();
  g.ellipse(p.x, p.y, p.scale * 0.9, p.scale * 0.3, 0, 0, Math.PI * 2);
  g.fill();
  const cy = p.y - p.scale * (2 + bob);
  g.fillStyle = 'rgba(255, 255, 160, 0.35)';
  g.beginPath();
  g.arc(p.x, cy, p.scale * 1.6, 0, Math.PI * 2);
  g.fill();
  g.font = `${p.scale * 2.4}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(POWERS[item.power].icon, p.x, cy);
}

function drawApe(
  g: CanvasRenderingContext2D, p: Spot, ape: DrawApe, right: V3, d: V3, time: number,
) {
  const u = p.scale;
  const fx = Math.cos(ape.angle);
  const fz = Math.sin(ape.angle);
  // Which way they face compared with the camera: toward us shows the face.
  const toward = -(fx * d[0] + fz * d[2]);
  const side = fx * right[0] + fz * right[2];
  const sway = Math.sin(time * 9 + ape.x) * 0.05;
  g.save();
  if (ape.safe && Math.floor(time * 12) % 2 === 0) g.globalAlpha = 0.35;
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  g.ellipse(p.x, p.y, u * 1.5, u * 0.5, 0, 0, Math.PI * 2);
  g.fill();

  const fur = ape.color;
  const dark = 'rgba(0,0,0,0.25)';
  const by = p.y - u * 1.6;
  // Legs, body, arms.
  g.fillStyle = fur;
  g.beginPath();
  g.ellipse(p.x - u * 0.55, p.y - u * 0.5, u * 0.45, u * 0.55, 0, 0, Math.PI * 2);
  g.ellipse(p.x + u * 0.55, p.y - u * 0.5, u * 0.45, u * 0.55, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(p.x, by - u * (0.1 + sway), u * 1.15, u * 1.35, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = dark;
  g.beginPath();
  g.ellipse(p.x, by + u * 0.1, u * 0.7, u * 0.8, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = fur;
  g.beginPath();
  g.ellipse(p.x - u * 1.25, by + u * 0.1, u * 0.35, u * 0.9, 0.2, 0, Math.PI * 2);
  g.ellipse(p.x + u * 1.25, by + u * 0.1, u * 0.35, u * 0.9, -0.2, 0, Math.PI * 2);
  g.fill();
  // Head.
  const hy = by - u * 1.75;
  g.beginPath();
  g.arc(p.x, hy, u * 1.05, 0, Math.PI * 2);
  g.arc(p.x - u * 1.05, hy, u * 0.4, 0, Math.PI * 2);
  g.arc(p.x + u * 1.05, hy, u * 0.4, 0, Math.PI * 2);
  g.fill();
  if (toward > -0.1) {
    // Face.
    const shift = side * u * 0.35 * (toward > 0 ? 1 : 0.5);
    g.fillStyle = '#f2d2a9';
    g.beginPath();
    g.ellipse(p.x + shift, hy + u * 0.15, u * 0.82, u * 0.7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(p.x + shift - u * 0.33, hy - u * 0.05, u * 0.22, 0, Math.PI * 2);
    g.arc(p.x + shift + u * 0.33, hy - u * 0.05, u * 0.22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#222';
    g.beginPath();
    g.arc(p.x + shift - u * 0.31, hy - u * 0.03, u * 0.1, 0, Math.PI * 2);
    g.arc(p.x + shift + u * 0.35, hy - u * 0.03, u * 0.1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#7a3f2a';
    g.lineWidth = Math.max(1, u * 0.08);
    g.beginPath();
    g.arc(p.x + shift, hy + u * 0.25, u * 0.28, 0.2, Math.PI - 0.2);
    g.stroke();
  } else {
    g.fillStyle = dark;
    g.beginPath();
    g.arc(p.x, hy - u * 0.1, u * 0.7, 0, Math.PI * 2);
    g.fill();
  }
  // A fresh poop, held up high, or nothing while you wait.
  if (ape.ready) drawPoop(g, p.x + u * 1.5, by - u * 1.3 - Math.abs(sway) * u, u * 0.5, 0);
  g.globalAlpha = 1;
  // A coconut shield is a brown bubble.
  if (ape.powers.includes('shield')) {
    g.strokeStyle = 'rgba(150, 100, 50, 0.9)';
    g.fillStyle = 'rgba(190, 140, 80, 0.25)';
    g.lineWidth = Math.max(2, u * 0.2);
    g.beginPath();
    g.ellipse(p.x, p.y - u * 2.4, u * 2.2, u * 3, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.restore();

  // Name and hearts floating above.
  const label = hy - u * 1.9;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${Math.max(11, u * 0.8)}px sans-serif`;
  g.lineWidth = Math.max(3, u * 0.25);
  g.strokeStyle = 'rgba(4, 24, 42, 0.8)';
  g.fillStyle = ape.isMe ? '#ffe45c' : '#fff';
  g.strokeText(ape.name, p.x, label - u * 0.9);
  g.fillText(ape.name, p.x, label - u * 0.9);
  g.font = `${Math.max(10, u * 0.8)}px sans-serif`;
  g.fillText('❤️'.repeat(Math.max(0, ape.hearts)), p.x, label);
}

function drawBurst(g: CanvasRenderingContext2D, p: Spot, age: number) {
  const t = age / BURST_SECONDS;
  g.fillStyle = `rgba(110, 70, 30, ${1 - t})`;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4;
    const out = p.scale * (0.5 + 2.8 * t) * (0.7 + (i % 3) * 0.25);
    const up = p.scale * (2 + Math.sin(t * Math.PI) * 1.5);
    g.beginPath();
    g.arc(p.x + Math.cos(a) * out, p.y - up + Math.sin(a) * out * 0.4 + t * p.scale * 2, p.scale * 0.45 * (1 - t * 0.5), 0, Math.PI * 2);
    g.fill();
  }
}

// --- A little vector maths ---

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const norm = (a: V3): V3 => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(',')})`;
