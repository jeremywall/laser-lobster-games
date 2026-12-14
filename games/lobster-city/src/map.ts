import { BLOCK, BLOCKS, isPark, LIMIT, line } from './city.ts';

/** The little map in the corner. Up on the map is always the same way. */

const SIZE = 260;
const SCALE = SIZE / (LIMIT * 2);
// Seen from above with +z going up, +x goes to the left.
const at = (n: number) => SIZE / 2 - n * SCALE;

export interface Dot { x: number; z: number; color: string }

export function createMap(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;

  const streets = document.createElement('canvas');
  streets.width = streets.height = SIZE;
  const s = streets.getContext('2d')!;
  s.fillStyle = '#4c5566';
  s.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < BLOCKS; i++) {
    for (let j = 0; j < BLOCKS; j++) {
      s.fillStyle = isPark(i, j) ? '#7ccf6c' : '#d9d3c7';
      const x = (line(i) + line(i + 1)) / 2 + BLOCK / 2;
      const z = (line(j) + line(j + 1)) / 2 + BLOCK / 2;
      s.fillRect(at(x), at(z), BLOCK * SCALE, BLOCK * SCALE);
    }
  }

  return {
    draw(bikes: readonly { x: number; z: number }[], friends: readonly Dot[], me: Dot & { yaw: number }) {
      g.drawImage(streets, 0, 0);
      g.fillStyle = '#e5352f';
      for (const b of bikes) g.fillRect(at(b.x) - 4, at(b.z) - 4, 8, 8);
      g.lineWidth = 3;
      g.strokeStyle = '#04182a';
      for (const f of friends) {
        g.beginPath();
        g.arc(at(f.x), at(f.z), 8, 0, Math.PI * 2);
        g.fillStyle = f.color;
        g.fill();
        g.stroke();
      }
      g.save();
      g.translate(at(me.x), at(me.z));
      g.rotate(-me.yaw);
      g.beginPath();
      g.moveTo(0, -17);
      g.lineTo(12, 13);
      g.lineTo(0, 6);
      g.lineTo(-12, 13);
      g.closePath();
      g.fillStyle = me.color;
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#fff';
      g.stroke();
      g.restore();
    },
  };
}
