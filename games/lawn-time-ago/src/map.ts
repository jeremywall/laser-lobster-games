import type { Course } from './courses.ts';
import { iconFor } from './history.ts';
import type { Ground, History } from './history.ts';
import type { MowerView } from './shared.ts';

/** The small map: the track from above, the history spots, and a dot for everyone. */

const SIZE = 280;

export function createMap(canvas: HTMLCanvasElement, colorOf: (id: string) => string, me: string) {
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  const under = document.createElement('canvas');
  under.width = under.height = SIZE;
  const paper = under.getContext('2d')!;

  let loop: { x: number; z: number }[] = [];
  let middle = [0, 0];
  let scale = 1;
  /** Fits a track on the map. */
  function unfold({ track }: Course) {
    loop = Array.from({ length: 90 }, (_, i) => track.center((i / 90) * track.length));
    const xs = loop.map((p) => p.x);
    const zs = loop.map((p) => p.z);
    middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    scale = (SIZE * 0.86) / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  }
  // From above, x goes right and z comes down the page.
  const at = (x: number, z: number): [number, number] => [SIZE / 2 + (x - middle[0]!) * scale, SIZE / 2 + (z - middle[1]!) * scale];

  function line(to: CanvasRenderingContext2D, points: { x: number; z: number }[], closed: boolean) {
    to.beginPath();
    points.forEach((p, i) => (i === 0 ? to.moveTo(...at(p.x, p.z)) : to.lineTo(...at(p.x, p.z))));
    if (closed) to.closePath();
    to.stroke();
  }

  let drawn = '';
  /** The part that only changes when somebody mows something. */
  function layOut(ground: Ground, history: History) {
    const key = ground.key + history.map((by) => (by ? 1 : 0)).join('');
    if (key === drawn) return;
    drawn = key;
    const { track, ponds, spots, spotAt } = ground.course;
    unfold(ground.course);
    paper.clearRect(0, 0, SIZE, SIZE);
    paper.lineJoin = paper.lineCap = 'round';
    const cut = Array.from({ length: 14 }, (_, i) => track.cutPoint(track.cut.from + ((track.cut.to - track.cut.from) * i) / 13));
    for (const [color, wide] of [['#1c2b1a', 26], ['#a6dd62', 19]] as const) {
      paper.strokeStyle = color;
      paper.lineWidth = wide;
      line(paper, loop, true);
      paper.lineWidth = wide - 9;
      if (ground.open) line(paper, cut, false);
    }
    paper.fillStyle = '#3b9ad1';
    for (const pond of ponds) {
      paper.beginPath();
      paper.arc(...at(pond.x, pond.z), pond.r * scale, 0, Math.PI * 2);
      paper.fill();
    }
    // The start line.
    const start = track.center(0);
    paper.strokeStyle = '#ffffff';
    paper.lineWidth = 5;
    line(paper, [-14, 14].map((side) => ({ x: start.x + start.rx * side, z: start.z + start.rz * side })), false);
    paper.font = '30px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    paper.textAlign = 'center';
    paper.textBaseline = 'middle';
    spots.forEach((_, i) => {
      const now = iconFor(ground.course, i, ground.age, history);
      if (now) paper.fillText(now, ...at(spotAt[i]!.x, spotAt[i]!.z));
    });
  }

  return {
    draw(ground: Ground, history: History, mowers: MowerView[]) {
      layOut(ground, history);
      g.clearRect(0, 0, SIZE, SIZE);
      g.drawImage(under, 0, 0);
      // You last, so you're on top.
      for (const m of [...mowers].sort((a, b) => Number(a.id === me) - Number(b.id === me))) {
        if (m.hold > 0 && m.id !== me) continue;
        g.fillStyle = colorOf(m.id);
        g.strokeStyle = m.id === me ? '#ffffff' : '#1c2b1a';
        g.lineWidth = m.id === me ? 5 : 3;
        g.beginPath();
        g.arc(...at(m.x, m.z), m.id === me ? 13 : 9, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    },
  };
}
