import type { Course } from './courses.ts';
import { iconFor } from './history.ts';
import type { Ground, History } from './history.ts';
import type { MowerView } from './shared.ts';
import { CUT_HALF, HALF_WIDTH } from './tuning.ts';

/** The small map: the track from above, the history spots, the boost boxes, and a dot for everyone. */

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
    const points = Math.ceil(track.length / 13);
    loop = Array.from({ length: points }, (_, i) => track.center((i / points) * track.length));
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
    // A bit wider than life, but with room left between one stretch and the next.
    const wide = HALF_WIDTH * 2.3 * scale;
    for (const [color, more] of [['#1c2b1a', 6], ['#a6dd62', 0]] as const) {
      paper.strokeStyle = color;
      paper.lineWidth = wide + more;
      line(paper, loop, true);
      paper.lineWidth = CUT_HALF * 2.3 * scale + more;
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
    paper.font = '27px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    paper.textAlign = 'center';
    paper.textBaseline = 'middle';
    spots.forEach((_, i) => {
      const now = iconFor(ground.course, i, ground.age, history);
      if (now) paper.fillText(now, ...at(spotAt[i]!.x, spotAt[i]!.z));
    });
  }

  return {
    /** `boxes` are the middles of the groups of boost boxes with any left in them. */
    draw(ground: Ground, history: History, mowers: MowerView[], boxes: readonly { x: number; z: number }[]) {
      layOut(ground, history);
      g.clearRect(0, 0, SIZE, SIZE);
      g.drawImage(under, 0, 0);
      // Three side by side would be too small to tell apart, so there's one dot for each group.
      for (const box of boxes) {
        g.fillStyle = '#ffe629';
        g.strokeStyle = '#0a4fd0';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(...at(box.x, box.z), 5.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      // You last, so you're on top.
      for (const m of [...mowers].sort((a, b) => Number(a.id === me) - Number(b.id === me))) {
        if (m.hold > 0 && m.id !== me) continue;
        g.fillStyle = colorOf(m.id);
        g.strokeStyle = m.id === me ? '#ffffff' : '#1c2b1a';
        g.lineWidth = m.id === me ? 5 : 3;
        g.beginPath();
        g.arc(...at(m.x, m.z), m.id === me ? 13 : 8, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    },
  };
}
