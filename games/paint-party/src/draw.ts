import { BLANK, COLS, HEIGHT, RADIUS, ROWS, TILE, WIDTH } from './shared.ts';

const INK = '#04182a';

export interface PainterSprite {
  x: number;
  y: number;
  angle: number;
  color: string;
  name: string;
  isMe: boolean;
  dashing: boolean;
}

export interface Scene {
  /** One character per tile: BLANK or a slot digit. */
  floor: string;
  /** Colour by slot digit. */
  slotColors: string[];
  painters: PainterSprite[];
}

export function drawScene(g: CanvasRenderingContext2D, scale: number, scene: Scene) {
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, WIDTH, HEIGHT);
  drawFloor(g, scene);
  // Me on top, so I never lose myself in a crowd.
  for (const p of scene.painters) if (!p.isMe) drawPainter(g, p);
  for (const p of scene.painters) if (p.isMe) drawPainter(g, p);
}

function drawFloor(g: CanvasRenderingContext2D, scene: Scene) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const tile = scene.floor[row * COLS + col] ?? BLANK;
      const x = col * TILE;
      const y = row * TILE;
      if (tile === BLANK) {
        g.fillStyle = (row + col) % 2 ? '#e9e4f2' : '#dcd5ea';
        g.fillRect(x, y, TILE, TILE);
      } else {
        g.fillStyle = scene.slotColors[Number(tile)] ?? '#888';
        g.fillRect(x, y, TILE, TILE);
        // A little shine, so painted tiles look wet.
        g.fillStyle = '#ffffff2e';
        g.fillRect(x + 0.6, y + 0.6, TILE * 0.45, TILE * 0.22);
      }
    }
  }
  // Grout lines.
  g.strokeStyle = '#04182a22';
  g.lineWidth = 0.15;
  g.beginPath();
  for (let col = 1; col < COLS; col++) {
    g.moveTo(col * TILE, 0);
    g.lineTo(col * TILE, HEIGHT);
  }
  for (let row = 1; row < ROWS; row++) {
    g.moveTo(0, row * TILE);
    g.lineTo(WIDTH, row * TILE);
  }
  g.stroke();
}

/** A round paint blob with eyes looking the way it's going. */
function drawPainter(g: CanvasRenderingContext2D, p: PainterSprite) {
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.angle);
  if (p.dashing) {
    // Speed streaks behind.
    g.strokeStyle = '#ffffffb0';
    g.lineWidth = 0.5;
    g.lineCap = 'round';
    for (const off of [-1.4, 0, 1.4]) {
      g.beginPath();
      g.moveTo(-RADIUS - 1, off);
      g.lineTo(-RADIUS - 4.5, off);
      g.stroke();
    }
  }
  g.beginPath();
  g.arc(0, 0, RADIUS, 0, Math.PI * 2);
  g.fillStyle = p.color;
  g.fill();
  g.strokeStyle = p.isMe ? '#fff' : INK;
  g.lineWidth = p.isMe ? 0.7 : 0.45;
  g.stroke();
  for (const side of [-1, 1]) {
    g.beginPath();
    g.arc(RADIUS * 0.35, side * RADIUS * 0.38, 0.62, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.beginPath();
    g.arc(RADIUS * 0.48, side * RADIUS * 0.38, 0.3, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
  }
  g.restore();

  // Names sit above, or below when there's no room.
  const gap = RADIUS + 2.4;
  const labelY = p.y - gap < 2.5 ? p.y + gap : p.y - gap;
  g.save();
  g.font = "800 2.6px 'Nunito Variable', sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = INK;
  g.lineWidth = 0.8;
  g.lineJoin = 'round';
  const half = g.measureText(p.name).width / 2 + 1;
  const labelX = Math.min(WIDTH - half, Math.max(half, p.x));
  g.strokeText(p.name, labelX, labelY);
  g.fillStyle = '#fff';
  g.fillText(p.name, labelX, labelY);
  g.restore();
}
