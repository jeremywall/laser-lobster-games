import {
  HEIGHT, LASER_WIDTH, POWERS, RADIUS, radiusOf, SWEEP_GAP, TINY_RADIUS, WIDTH,
} from './shared.ts';
import type { Laser, Pickup, Power } from './shared.ts';

/** Draws one frame. All positions are in arena units, not pixels. */

export interface LobsterSprite {
  x: number;
  y: number;
  angle: number;
  color: string;
  name: string;
  isMe: boolean;
  alive: boolean;
  powers: Power[];
  /** Show a ghost where its laser would go. */
  aiming: boolean;
}

export interface Burst { x: number; y: number; color: string; age: number }

export interface Scene {
  time: number;
  lobsters: LobsterSprite[];
  lasers: Laser[];
  pickups: Pickup[];
  bursts: Burst[];
  colorOf(playerId: string): string;
}

const LIME = '#c6ff3d';
const INK = '#04182a';
export const BURST_SECONDS = 0.6;
/** How long before a laser turns on that its charge-up flash builds. */
const CHARGE_SECONDS = 0.35;

export function drawScene(g: CanvasRenderingContext2D, scale: number, scene: Scene) {
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  drawWater(g, scene.time);
  for (const item of scene.pickups) drawPickup(g, item, scene.time);
  for (const laser of scene.lasers) if (laser.warning) drawLaser(g, laser, scene);
  for (const l of scene.lobsters) if (!l.alive) drawLobster(g, l, scene.time);
  for (const l of scene.lobsters) if (l.alive) drawLobster(g, l, scene.time);
  for (const laser of scene.lasers) if (!laser.warning) drawLaser(g, laser, scene);
  for (const burst of scene.bursts) drawBurst(g, burst);
}

function drawWater(g: CanvasRenderingContext2D, time: number) {
  const water = g.createRadialGradient(WIDTH / 2, 0, 5, WIDTH / 2, 20, 95);
  water.addColorStop(0, '#15889a');
  water.addColorStop(1, '#083a5a');
  g.fillStyle = water;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.strokeStyle = '#ffffff14';
  g.lineWidth = 0.5;
  for (let i = 0; i < 9; i++) {
    const x = (i * 37 + 11) % WIDTH;
    const y = HEIGHT + 5 - ((time * (3 + (i % 3)) + i * 23) % (HEIGHT + 10));
    g.beginPath();
    g.arc(x, y, 0.8 + (i % 3) * 0.6, 0, Math.PI * 2);
    g.stroke();
  }
}

function drawPickup(g: CanvasRenderingContext2D, item: Pickup, time: number) {
  const y = item.y + Math.sin(time * 3 + item.id) * 0.5;
  g.beginPath();
  g.arc(item.x, y, 4.4, 0, Math.PI * 2);
  g.fillStyle = '#e9fbff';
  g.fill();
  g.strokeStyle = '#ffb31a';
  g.lineWidth = 0.9;
  g.stroke();
  emoji(g, POWERS[item.power].icon, item.x, y, 5);
}

function emoji(g: CanvasRenderingContext2D, icon: string, x: number, y: number, size: number) {
  g.font = `${size}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(icon, x, y + size * 0.08);
}

// --- Lasers ---

/** The straight pieces that make up a laser: one for a line, two around a gap. */
function segments(laser: Laser): [number, number, number, number][] {
  if (laser.kind === 'line') {
    const dx = Math.cos(laser.angle) * 200;
    const dy = Math.sin(laser.angle) * 200;
    return [[laser.x - dx, laser.y - dy, laser.x + dx, laser.y + dy]];
  }
  const from = laser.gap - SWEEP_GAP;
  const to = laser.gap + SWEEP_GAP;
  return laser.axis === 'x'
    ? [[laser.at, -10, laser.at, from], [laser.at, to, laser.at, HEIGHT + 10]]
    : [[-10, laser.at, from, laser.at], [to, laser.at, WIDTH + 10, laser.at]];
}

function drawLaser(g: CanvasRenderingContext2D, laser: Laser, scene: Scene) {
  const color = laser.kind === 'line' && laser.by ? scene.colorOf(laser.by) : LIME;
  const stroke = (style: string, width: number) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.beginPath();
    for (const [x1, y1, x2, y2] of segments(laser)) {
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    g.stroke();
  };
  g.save();
  // Flat ends, so the gap in a sweep is exactly as wide as it looks.
  g.lineCap = 'butt';
  if (laser.warning) {
    g.globalAlpha = 0.22;
    stroke(color, LASER_WIDTH);
    g.globalAlpha = 0.95;
    g.setLineDash([2.4, 2.4]);
    stroke(color, 0.7);
    if (laser.kind === 'sweep') drawSweepArrows(g, laser, color);
    // Charge-up: a flickering flash that builds over the last moments of the warning.
    const charge = 1 - Math.max(0, laser.left) / CHARGE_SECONDS;
    if (charge > 0) {
      const flicker = 0.65 + 0.35 * Math.sin(scene.time * 70);
      g.setLineDash([]);
      g.shadowColor = color;
      g.shadowBlur = 6 + 14 * charge;
      g.globalAlpha = Math.min(1, charge * flicker);
      stroke(color, LASER_WIDTH * (0.5 + 0.9 * charge));
      g.globalAlpha = Math.min(1, charge * charge * flicker);
      stroke('#fff', LASER_WIDTH * 0.3);
    }
  } else {
    // Neon glow: a soft halo, then the bright colored beam, then a white-hot core.
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.globalAlpha = 0.3;
    stroke(color, LASER_WIDTH * 1.9);
    g.globalAlpha = 1;
    stroke(color, LASER_WIDTH);
    g.shadowBlur = 6;
    stroke('#fff', LASER_WIDTH * 0.4);
  }
  g.restore();
}

/** Shows which way a sweeping laser is about to go. */
function drawSweepArrows(g: CanvasRenderingContext2D, laser: Extract<Laser, { kind: 'sweep' }>, color: string) {
  g.setLineDash([]);
  g.strokeStyle = color;
  g.lineWidth = 1;
  const length = laser.axis === 'x' ? HEIGHT : WIDTH;
  for (let along = 8; along < length; along += 12) {
    if (Math.abs(along - laser.gap) < SWEEP_GAP) continue;
    const back = laser.at + laser.dir * 4;
    const tip = laser.at + laser.dir * 6.5;
    const points = [[back, along - 2], [tip, along], [back, along + 2]] as const;
    g.beginPath();
    points.forEach(([a, b], i) => {
      const [x, y] = laser.axis === 'x' ? [a, b] : [b, a];
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
  }
}

// --- Lobsters ---

function drawLobster(g: CanvasRenderingContext2D, l: LobsterSprite, time: number) {
  const radius = radiusOf(l.powers);
  if (l.aiming) {
    g.save();
    g.globalAlpha = 0.5;
    g.strokeStyle = l.color;
    g.lineWidth = 0.5;
    g.setLineDash([1.5, 2.5]);
    g.beginPath();
    g.moveTo(l.x - Math.cos(l.angle) * 200, l.y - Math.sin(l.angle) * 200);
    g.lineTo(l.x + Math.cos(l.angle) * 200, l.y + Math.sin(l.angle) * 200);
    g.stroke();
    g.restore();
  }

  g.save();
  g.globalAlpha = l.alive ? 1 : 0.42;
  g.translate(l.x, l.y);
  if (l.isMe) {
    g.strokeStyle = '#fff';
    g.lineWidth = 0.5;
    g.beginPath();
    g.arc(0, 0, radius + 2.2, 0, Math.PI * 2);
    g.stroke();
  }
  g.save();
  g.rotate(l.angle);
  g.scale(radius / RADIUS, radius / RADIUS);
  drawBody(g, l.color, time + l.x * 0.05, l.powers.includes('turbo'), l.powers.includes('claw'));
  g.restore();

  if (l.powers.includes('shield')) {
    g.beginPath();
    g.arc(0, 0, radius + 1.6, 0, Math.PI * 2);
    g.fillStyle = '#8fe3ff40';
    g.fill();
    g.strokeStyle = '#bdf2ff';
    g.lineWidth = 0.8;
    g.stroke();
  }
  g.restore();

  // Names sit above, or below when there's no room.
  const gap = (radius === TINY_RADIUS ? 5 : 7.5) + (l.isMe ? 1 : 0);
  const labelY = l.y - gap < 3 ? l.y + gap + 1 : l.y - gap;
  g.save();
  g.globalAlpha = l.alive ? 1 : 0.6;
  g.font = "800 3.2px 'Nunito Variable', sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = INK;
  g.lineWidth = 0.9;
  const half = g.measureText(l.name).width / 2 + 1;
  const labelX = Math.min(WIDTH - half, Math.max(half, l.x));
  g.strokeText(l.name, labelX, labelY);
  g.fillStyle = '#fff';
  g.fillText(l.name, labelX, labelY);
  g.restore();
}

/** A lobster seen from above, facing right, about RADIUS units in each direction. */
function drawBody(
  g: CanvasRenderingContext2D, color: string, time: number, turbo: boolean, boxing: boolean,
) {
  const wiggle = Math.sin(time * (turbo ? 22 : 9)) * 0.18;
  if (turbo) {
    g.strokeStyle = '#ffe27a';
    g.lineWidth = 0.6;
    for (const y of [-2, 0, 2]) {
      g.beginPath();
      g.moveTo(-5.5, y);
      g.lineTo(-8.5 - Math.abs(wiggle) * 8, y);
      g.stroke();
    }
  }
  g.strokeStyle = color;
  g.fillStyle = color;

  // Legs, arms, and feelers
  g.lineWidth = 0.5;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-0.6 + i * 0.9, side * 1.2);
      g.lineTo(-1.2 + i * 1.1 + wiggle * (i % 2 ? 2 : -2), side * 3);
      g.stroke();
    }
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(1.4, side * 1.1);
    g.quadraticCurveTo(1.8, side * 3, 3.3, side * 2.7);
    g.stroke();
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(2.4, side * 0.5);
    g.quadraticCurveTo(4.4, side * 0.6, 5.6, side * (1.4 + wiggle));
    g.stroke();
    g.lineWidth = 0.5;
  }

  // Tail
  g.save();
  g.translate(-1.4, 0);
  g.rotate(wiggle);
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.ellipse(-i * 0.95, 0, 0.8, 1.35 - i * 0.2, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.moveTo(-2.3, 0);
  g.lineTo(-4, -1.6);
  g.quadraticCurveTo(-4.7, 0, -4, 1.6);
  g.closePath();
  g.fill();
  g.restore();

  // Body
  g.beginPath();
  g.ellipse(0.5, 0, 2.5, 1.65, 0, 0, Math.PI * 2);
  g.fill();

  // Claws
  for (const side of [-1, 1]) {
    g.save();
    g.translate(3.6, side * 2.6);
    if (boxing) {
      g.fillStyle = '#e5263b';
      g.strokeStyle = '#fff';
      g.lineWidth = 0.4;
      g.beginPath();
      g.arc(0.9, 0, 1.9, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-0.6, 0);
      g.quadraticCurveTo(0.4, -1.7, 2.2, -0.8);
      g.lineTo(0.9, 0);
      g.lineTo(2.2, 0.8);
      g.quadraticCurveTo(0.4, 1.7, -0.6, 0);
      g.fill();
    }
    g.restore();
  }

  // Eyes
  for (const side of [-1, 1]) {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(2.2, side * 0.85, 0.72, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = INK;
    g.beginPath();
    g.arc(2.45, side * 0.85, 0.36, 0, Math.PI * 2);
    g.fill();
  }
}

function drawBurst(g: CanvasRenderingContext2D, burst: Burst) {
  const t = burst.age / BURST_SECONDS;
  g.save();
  g.globalAlpha = 1 - t;
  g.strokeStyle = burst.color;
  g.lineWidth = 1.2 * (1 - t) + 0.2;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.beginPath();
    g.moveTo(burst.x + Math.cos(a) * (3 + t * 6), burst.y + Math.sin(a) * (3 + t * 6));
    g.lineTo(burst.x + Math.cos(a) * (4 + t * 11), burst.y + Math.sin(a) * (4 + t * 11));
    g.stroke();
  }
  g.restore();
}
