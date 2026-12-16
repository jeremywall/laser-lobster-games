import { CENTER, RADIUS, SIZE } from './shared.ts';

/** Draws one frame. All positions are in sea units, not pixels. */

export interface LobsterSprite {
  x: number;
  y: number;
  angle: number;
  color: string;
  name: string;
  isMe: boolean;
  /** 0 to 1 while charging, -1 when not. */
  charge: number;
  shoving: boolean;
}

/** Where someone fell in. */
export interface Splash { x: number; y: number; color: string; name: string; age: number }

export interface Scene {
  time: number;
  berg: number;
  lobsters: LobsterSprite[];
  splashes: Splash[];
}

const INK = '#04182a';
/** How long a splash's rings spread. The fallen lobster's float stays until the round ends. */
export const SPLASH_SECONDS = 1.2;

/** The ice's wobbly edge: bumps of these sizes, the same every frame. */
const EDGE_BUMPS = Array.from({ length: 48 }, (_, i) => Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 4.1) * 0.5);

export function drawScene(g: CanvasRenderingContext2D, scale: number, scene: Scene) {
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  drawSea(g, scene.time);
  drawBerg(g, scene.berg);
  for (const s of scene.splashes) drawSplash(g, s, scene.time);
  for (const l of scene.lobsters) drawLobster(g, l, scene.time);
}

function drawSea(g: CanvasRenderingContext2D, time: number) {
  const sea = g.createRadialGradient(CENTER, CENTER, 10, CENTER, CENTER, 75);
  sea.addColorStop(0, '#1b7fa8');
  sea.addColorStop(1, '#06304f');
  g.fillStyle = sea;
  g.fillRect(0, 0, SIZE, SIZE);
  g.strokeStyle = '#ffffff18';
  g.lineWidth = 0.5;
  for (let i = 0; i < 12; i++) {
    const x = (i * 37 + 11) % SIZE;
    const y = (i * 53 + 7 + time * 2) % SIZE;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 3, y - 1.5, x + 6, y);
    g.stroke();
  }
}

function bergPath(g: CanvasRenderingContext2D, radius: number, grow: number) {
  g.beginPath();
  EDGE_BUMPS.forEach((bump, i) => {
    const a = (i / EDGE_BUMPS.length) * Math.PI * 2;
    const r = radius + grow + bump * 0.9;
    if (i === 0) g.moveTo(CENTER + Math.cos(a) * r, CENTER + Math.sin(a) * r);
    else g.lineTo(CENTER + Math.cos(a) * r, CENTER + Math.sin(a) * r);
  });
  g.closePath();
}

function drawBerg(g: CanvasRenderingContext2D, radius: number) {
  // The underwater part, then the top.
  bergPath(g, radius, 2.5);
  g.fillStyle = '#7fd3ee66';
  g.fill();
  bergPath(g, radius, 0);
  const ice = g.createRadialGradient(CENTER - radius * 0.3, CENTER - radius * 0.3, 1, CENTER, CENTER, radius);
  ice.addColorStop(0, '#ffffff');
  ice.addColorStop(0.7, '#dff6ff');
  ice.addColorStop(1, '#a9e4f7');
  g.fillStyle = ice;
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 0.8;
  g.stroke();
  // A few cracks, so it looks like ice.
  g.strokeStyle = '#9fd8ee';
  g.lineWidth = 0.35;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.4;
    g.beginPath();
    g.moveTo(CENTER + Math.cos(a) * radius * 0.25, CENTER + Math.sin(a) * radius * 0.25);
    g.lineTo(CENTER + Math.cos(a + 0.2) * radius * 0.6, CENTER + Math.sin(a + 0.2) * radius * 0.6);
    g.lineTo(CENTER + Math.cos(a + 0.1) * radius * 0.85, CENTER + Math.sin(a + 0.1) * radius * 0.85);
    g.stroke();
  }
}

function drawSplash(g: CanvasRenderingContext2D, s: Splash, time: number) {
  const t = Math.min(1, s.age / SPLASH_SECONDS);
  g.save();
  // Rings spreading out.
  if (t < 1) {
    g.globalAlpha = 1 - t;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 0.6;
    for (const r of [3 + t * 9, 1 + t * 5]) {
      g.beginPath();
      g.arc(s.x, s.y, r, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // Then a little bobbing head, so they can see where they ended up.
  g.globalAlpha = 0.7;
  const bob = Math.sin(time * 3 + s.x) * 0.4;
  g.fillStyle = s.color;
  g.beginPath();
  g.arc(s.x, s.y + bob, 1.6, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#ffffffaa';
  g.lineWidth = 0.3;
  g.beginPath();
  g.arc(s.x, s.y + bob, 2.6, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

function drawLobster(g: CanvasRenderingContext2D, l: LobsterSprite, time: number) {
  g.save();
  g.translate(l.x, l.y);
  // A shadow on the ice.
  g.fillStyle = '#04182a22';
  g.beginPath();
  g.ellipse(0.5, 0.8, RADIUS + 0.5, RADIUS, 0, 0, Math.PI * 2);
  g.fill();
  if (l.isMe) {
    g.strokeStyle = INK;
    g.lineWidth = 0.5;
    g.beginPath();
    g.arc(0, 0, RADIUS + 1.6, 0, Math.PI * 2);
    g.stroke();
  }
  if (l.charge >= 0) {
    // A ring that fills as the shove charges, and an arrow showing where it'll go.
    g.strokeStyle = l.charge >= 1 ? '#ff5a36' : '#ffb31a';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, RADIUS + 2.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, l.charge));
    g.stroke();
    const reach = RADIUS + 3 + l.charge * 6;
    g.save();
    g.rotate(l.angle);
    g.globalAlpha = 0.8;
    g.fillStyle = g.strokeStyle;
    g.beginPath();
    g.moveTo(reach + 2, 0);
    g.lineTo(reach, -1.4);
    g.lineTo(reach, 1.4);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.save();
  g.rotate(l.angle);
  const scale = RADIUS / 4;
  // Squash a little while charging, and stretch in a shove.
  const squash = l.charge >= 0 ? 1 - l.charge * 0.12 : l.shoving ? 1.12 : 1;
  g.scale(scale * squash, scale / squash);
  drawBody(g, l.color, time + l.x * 0.05, l.shoving);
  g.restore();
  g.restore();

  // Names sit above, or below when there's no room.
  const gap = RADIUS + 3.5;
  const labelY = l.y - gap < 3 ? l.y + gap + 1 : l.y - gap;
  g.save();
  g.font = "800 3.2px 'Nunito Variable', sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = INK;
  g.lineWidth = 0.9;
  const half = g.measureText(l.name).width / 2 + 1;
  const labelX = Math.min(SIZE - half, Math.max(half, l.x));
  g.strokeText(l.name, labelX, labelY);
  g.fillStyle = '#fff';
  g.fillText(l.name, labelX, labelY);
  g.restore();
}

/** A lobster seen from above, facing right, about 4 units in each direction. */
function drawBody(g: CanvasRenderingContext2D, color: string, time: number, shoving: boolean) {
  const wiggle = Math.sin(time * 9) * 0.18;
  if (shoving) {
    g.strokeStyle = '#ffffffcc';
    g.lineWidth = 0.6;
    for (const y of [-2, 0, 2]) {
      g.beginPath();
      g.moveTo(-5.5, y);
      g.lineTo(-9, y);
      g.stroke();
    }
  }
  g.strokeStyle = color;
  g.fillStyle = color;

  // Legs and feelers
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

  // Claws, held out flat for shoving
  for (const side of [-1, 1]) {
    g.save();
    g.translate(3.6, side * 2.6);
    g.beginPath();
    g.moveTo(-0.6, 0);
    g.quadraticCurveTo(0.4, -1.7, 2.2, -0.8);
    g.lineTo(0.9, 0);
    g.lineTo(2.2, 0.8);
    g.quadraticCurveTo(0.4, 1.7, -0.6, 0);
    g.fill();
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
