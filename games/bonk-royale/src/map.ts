import { groundAt, HALF, INLAND, isGentle, lowestOf, SHORE, trunkRadius } from './arena.ts';
import type { Arena, Hill } from './arena.ts';
import { facesOf } from './mountains.ts';
import type { Ride } from './ride.ts';
import type { Zone } from './shared.ts';

/** The zoo animals' colors on the map, by id: [face, head and ring]. */
const ANIMAL_COLORS: [string, string][] = [['#262326', '#e8a39a'], ['#b7804a', '#f3dcb8'], ['#3a383c', '#c8c4cc']];

/** The little map in the corner. Up on the map is always the same way. Of everyone else only your teammates show on it (see teams.ts), but the giant pigeon everyone rides in on and the line it flies, UFOs, the sasquatch, the giant pigeon, the pirate ship, its treasure, garden gnomes that have come alive, the tsunami's wave, the kraken's tentacles, eggs from the chicken rain, escaped zoo animals, vehicles nobody's driving, the magic mushroom ring, the disco ball and bounce pads do. */

/** In canvas pixels. The page shows it smaller, so small things on the bigger maps stay sharp. */
const SIZE = 320;
const SPAN = HALF + 6;
const SCALE = SIZE / (SPAN * 2);
// Seen from above with +z going up, +x goes to the left.
const at = (n: number) => SIZE / 2 - n * SCALE;

const COLORS: Record<string, string> = {
  building: '#6d6a66', house: '#9a5b48', cabin: '#6b4a32', hut: '#b98b5a', tower: '#d8312a', shed: '#8f6a48',
  crate: '#c79a62', rock: '#8a8a86', car: '#3b6fa8', fence: '#eeeeee', hedge: '#2f6a32', log: '#6e4a2e',
  fountain: '#7fd0ee', bench: '#8a5a36',
};
const STRIPS = { road: '#4a4d52', sidewalk: '#b4b0a6', lawn: '#6fa84f', sand: '#e3cf98', path: '#9c8a6a' };
const GROUND = { city: '#8a8578', island: '#7fb85a', suburbs: '#7d8f5a', forest: '#3f5233', neon: '#1d1033' };
/** Neon's own colors: everything's dark but what you can hide behind, in glowing outlines. */
const NEON_COLORS: Record<string, string> = {
  building: '#3f6f9c', cube: '#8a5cae', pyramid: '#a866b4', wall: '#8a5cae', rock: '#5a62a0', crate: '#c08a78', car: '#7f86b8',
};
const NEON_STRIPS: Record<string, string> = { road: '#0b0714', sidewalk: '#33235a' };

export function createMap(canvas: HTMLCanvasElement, arena: Arena) {
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;

  const base = document.createElement('canvas');
  base.width = base.height = SIZE;
  const b = base.getContext('2d')!;
  const rect = (x0: number, x1: number, z0: number, z1: number) =>
    b.fillRect(at(x1), at(z1), (x1 - x0) * SCALE, (z1 - z0) * SCALE);
  if (arena.round) {
    b.fillStyle = '#1f8fc9';
    b.fillRect(0, 0, SIZE, SIZE);
    b.fillStyle = '#e3cf98';
    b.beginPath();
    b.arc(at(0), at(0), (SHORE + 4) * SCALE, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = GROUND.island;
    b.beginPath();
    b.arc(at(0), at(0), INLAND * SCALE, 0, Math.PI * 2);
    b.fill();
  } else {
    b.fillStyle = '#26303a';
    b.fillRect(0, 0, SIZE, SIZE);
    b.fillStyle = GROUND[arena.kind];
    rect(-HALF, HALF, -HALF, HALF);
  }
  // Hills are lighter the higher they go, so you can find high ground, and valleys darker the deeper they go. The City's and the Suburbs' rises are too gentle to be worth finding.
  const neon = arena.kind === 'neon';
  if (neon) drawNeonLand();
  else if (arena.hills.length > 0 && !isGentle(arena)) {
    const cell = 4;
    for (let px = 0; px < SIZE; px += cell) {
      for (let pz = 0; pz < SIZE; pz += cell) {
        const [x, z] = [(SIZE / 2 - px - cell / 2) / SCALE, (SIZE / 2 - pz - cell / 2) / SCALE];
        const height = groundAt(arena, x, z);
        if (Math.abs(height) < 0.3) continue;
        b.fillStyle = height > 0 ? `rgba(255, 248, 214, ${Math.min(0.4, (height / arena.peak) * 0.4).toFixed(3)})`
          : `rgba(6, 12, 14, ${((height / lowestOf(arena)) * 0.62).toFixed(3)})`;
        b.fillRect(px, pz, cell, cell);
      }
    }
  }
  for (const s of arena.strips) {
    b.fillStyle = neon ? NEON_STRIPS[s.look]! : STRIPS[s.look];
    rect(Math.max(s.x0, -HALF), Math.min(s.x1, HALF), Math.max(s.z0, -HALF), Math.min(s.z1, HALF));
  }
  /** Neon's grid, and its mountains with every fold, the brighter the further they face from the sun's side. */
  function drawNeonLand() {
    b.strokeStyle = '#7a2478';
    b.lineWidth = 0.7;
    b.beginPath();
    for (let n = -HALF; n <= HALF; n += 30) {
      b.moveTo(at(n), at(-HALF));
      b.lineTo(at(n), at(HALF));
      b.moveTo(at(-HALF), at(n));
      b.lineTo(at(HALF), at(n));
    }
    b.stroke();
    b.strokeStyle = '#d868c0';
    b.lineWidth = 1;
    for (const hill of arena.hills) {
      for (const face of facesOf(hill as Required<Hill>)) {
        const [x, z] = [(face[0][0] + face[1][0] + face[2][0]) / 3 - hill.x, (face[0][2] + face[1][2] + face[2][2]) / 3 - hill.z];
        b.fillStyle = `hsl(282, 42%, ${(34 + (18 * (x + z)) / Math.max(1, Math.hypot(x, z) * 1.5)).toFixed(0)}%)`;
        b.beginPath();
        face.forEach(([px, , pz], i) => (i ? b.lineTo(at(px), at(pz)) : b.moveTo(at(px), at(pz))));
        b.closePath();
        b.fill();
        b.stroke();
      }
    }
  }
  for (const t of arena.trees) {
    b.fillStyle = neon ? '#58b8c8' : t.kind === 'pine' ? '#24502c' : '#3f8a3a';
    b.beginPath();
    b.arc(at(t.x), at(t.z), Math.max(1.4, trunkRadius(t) * 4 * SCALE), 0, Math.PI * 2);
    b.fill();
  }
  for (const box of arena.boxes) {
    b.fillStyle = (neon ? NEON_COLORS : COLORS)[box.look] ?? '#777';
    rect(box.x0, box.x1, box.z0, box.z1);
  }
  // Bounce pads: a pink ring with a white middle, big enough to spot.
  for (const pad of arena.pads) {
    b.fillStyle = '#ff3fc8';
    b.strokeStyle = '#ffffff';
    b.lineWidth = 1.5;
    b.beginPath();
    b.arc(at(pad.x), at(pad.z), 5, 0, Math.PI * 2);
    b.fill();
    b.stroke();
    b.fillStyle = '#ffffff';
    b.beginPath();
    b.arc(at(pad.x), at(pad.z), 1.6, 0, Math.PI * 2);
    b.fill();
  }

  return {
    draw(
      zone: Zone | null, ufos: readonly (readonly number[])[], squatch: { x: number; z: number } | null,
      pigeon: { x: number; z: number } | null, ship: { x: number; z: number } | null, chest: { x: number; z: number } | null,
      me: { x: number; z: number; yaw: number; color: string } | null, disco = false,
      gnomes: readonly { x: number; z: number }[] = [], wave: { side: number; front: number } | null = null,
      tentacles: readonly { x: number; z: number; slam: { x: number; z: number } | null }[] = [],
      eggs: readonly { x: number; z: number }[] = [],
      animals: readonly { id: number; x: number; z: number }[] = [],
      shrooms: readonly { big: boolean; x: number; z: number }[] = [],
      ride: { line: Ride; x: number; z: number; yaw: number } | null = null,
      mates: readonly { x: number; z: number; yaw: number; color: string; down: boolean }[] = [],
      vehicles: readonly { x: number; z: number; yaw: number }[] = []) {
      g.drawImage(base, 0, 0);
      // In a disco storm, the outside cycles through the rainbow.
      const hue = Math.floor(performance.now() / 8) % 360;
      if (zone) {
        // Shade everything outside the safe circle.
        g.save();
        g.beginPath();
        g.rect(0, 0, SIZE, SIZE);
        g.arc(at(zone.x), at(zone.z), zone.r * SCALE, 0, Math.PI * 2, true);
        g.fillStyle = disco ? `hsla(${hue}, 100%, 60%, 0.35)` : '#7a3cff55';
        g.fill();
        g.restore();
        g.lineWidth = 3;
        g.strokeStyle = disco ? `hsl(${(hue + 180) % 360}, 100%, 70%)` : '#ffffff';
        g.beginPath();
        g.arc(at(zone.x), at(zone.z), zone.r * SCALE, 0, Math.PI * 2);
        g.stroke();
        if (zone.nr < zone.r) {
          g.setLineDash([7, 5]);
          g.strokeStyle = '#ffffffcc';
          g.beginPath();
          g.arc(at(zone.nx), at(zone.nz), Math.max(1, zone.nr * SCALE), 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
      }
      // With the storm off there's no circle, and a disco storm is everywhere.
      if (!zone && disco) {
        g.fillStyle = `hsla(${hue}, 100%, 60%, 0.35)`;
        g.fillRect(0, 0, SIZE, SIZE);
      }
      // The disco ball hangs over the middle of the safe circle: a silver ball with a pulsing rainbow ring.
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 180);
      if (disco) {
        const [x, z] = [at(zone?.x ?? 0), at(zone?.z ?? 0)];
        g.fillStyle = '#d8dde6';
        g.strokeStyle = '#33334a';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, z, 7, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.beginPath();
        g.moveTo(x - 7, z);
        g.lineTo(x + 7, z);
        g.moveTo(x, z - 7);
        g.lineTo(x, z + 7);
        g.stroke();
        g.strokeStyle = `hsla(${hue}, 100%, 65%, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, z, 9 + pulse * 12, 0, Math.PI * 2);
        g.stroke();
      }
      // Each vehicle nobody's driving is a little yellow car from above, facing the way it does.
      for (const v of vehicles) {
        g.save();
        g.translate(at(v.x), at(v.z));
        g.rotate(-v.yaw);
        g.fillStyle = '#1b1b1f';
        g.fillRect(-4.2, -4.6, 8.4, 2.6);
        g.fillRect(-4.2, 2, 8.4, 2.6);
        g.fillStyle = '#ffe14d';
        g.fillRect(-2.8, -5.6, 5.6, 11.2);
        g.fillStyle = '#04182a';
        g.fillRect(-1.8, -2.4, 3.6, 2.4);
        g.restore();
      }
      // Each UFO is a green saucer, with a ring that pulses so it catches the eye.
      for (const ufo of ufos) {
        const [, x, , z] = ufo as [number, number, number, number];
        g.fillStyle = '#7dff6a';
        g.strokeStyle = '#0b2a06';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(at(x!), at(z!), 9, 5, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.strokeStyle = `rgba(125, 255, 106, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(at(x!), at(z!), 10 + pulse * 14, 0, Math.PI * 2);
        g.stroke();
      }
      // The sasquatch is a brown footprint, shown the whole time it's out, so you can keep away.
      if (squatch) {
        const [x, z] = [at(squatch.x), at(squatch.z)];
        g.fillStyle = '#8a5a30';
        g.strokeStyle = '#fff3d6';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x, z + 1, 5, 7, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.beginPath();
        for (const t of [-1, 0, 1]) g.arc(x + t * 4, z - 8 + Math.abs(t) * 1.5, 2, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = `rgba(192, 138, 79, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, z, 9 + pulse * 10, 0, Math.PI * 2);
        g.stroke();
      }
      // The giant pigeon is a gray bird with a pulsing white ring, shown the whole time it's here.
      if (pigeon) {
        const [x, z] = [at(pigeon.x), at(pigeon.z)];
        g.fillStyle = '#8b95aa';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x, z + 1, 7, 5, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#4f9a7c';
        g.beginPath();
        g.arc(x, z - 5, 3.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#2d2e36';
        g.beginPath();
        g.moveTo(x - 1.5, z - 8);
        g.lineTo(x + 1.5, z - 8);
        g.lineTo(x, z - 11);
        g.closePath();
        g.fill();
        g.strokeStyle = `rgba(255, 255, 255, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, z, 10 + pulse * 12, 0, Math.PI * 2);
        g.stroke();
      }
      // The pirate ship is a little brown boat with a black flag, pulled in to the map's edge when
      // it's further out, and its treasure chest is a gold box with a pulsing gold ring.
      if (ship) {
        const out = Math.hypot(ship.x, ship.z);
        const pull = out > SPAN - 8 ? (SPAN - 8) / out : 1;
        const [x, z] = [at(ship.x * pull), at(ship.z * pull)];
        g.fillStyle = '#7a4a26';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x - 9, z);
        g.lineTo(x + 9, z);
        g.lineTo(x + 6, z + 5);
        g.lineTo(x - 6, z + 5);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#1b1b1f';
        g.fillRect(x - 1, z - 10, 2, 10);
        g.fillRect(x + 1, z - 10, 7, 5);
        g.strokeStyle = `rgba(255, 255, 255, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, z, 11 + pulse * 12, 0, Math.PI * 2);
        g.stroke();
      }
      if (chest) {
        const [x, z] = [at(chest.x), at(chest.z)];
        g.fillStyle = '#ffc93c';
        g.strokeStyle = '#5a3412';
        g.lineWidth = 2;
        g.fillRect(x - 6, z - 4, 12, 8);
        g.strokeRect(x - 6, z - 4, 12, 8);
        g.strokeStyle = `rgba(255, 201, 60, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, z, 9 + pulse * 10, 0, Math.PI * 2);
        g.stroke();
      }
      // The tsunami is a thick, pulsing blue line across the map where its front is, with the flood
      // shaded behind it. Out at sea it's pulled in to the map's edge, like the ship.
      if (wave) {
        const front = Math.min(wave.front, SPAN - 4);
        const [sx, sz] = [Math.sin(wave.side), Math.cos(wave.side)];
        const [ax, az] = [Math.cos(wave.side), -Math.sin(wave.side)];
        const reach = SPAN * 1.5;
        const corner = (out: number, across: number) => [at(sx * out + ax * across), at(sz * out + az * across)] as const;
        g.fillStyle = '#3aa0e066';
        g.beginPath();
        g.moveTo(...corner(front, -reach));
        g.lineTo(...corner(front, reach));
        g.lineTo(...corner(front + reach, reach));
        g.lineTo(...corner(front + reach, -reach));
        g.closePath();
        g.fill();
        g.strokeStyle = `rgba(255, 255, 255, ${0.6 + 0.4 * pulse})`;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(...corner(front, -reach));
        g.lineTo(...corner(front, reach));
        g.stroke();
        g.strokeStyle = '#1d6fb8';
        g.lineWidth = 3;
        g.stroke();
      }
      // Each of the kraken's tentacles is a purple blob with a pulsing ring, on the shore where it
      // comes up, and where one is about to slam is a little red circle on the sand.
      for (const arm of tentacles) {
        const [x, z] = [at(arm.x), at(arm.z)];
        g.fillStyle = '#9b4fd1';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, z, 6, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.strokeStyle = `rgba(155, 79, 209, ${1 - pulse})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, z, 8 + pulse * 10, 0, Math.PI * 2);
        g.stroke();
        if (arm.slam) {
          g.strokeStyle = '#ff3b2f';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(at(arm.slam.x), at(arm.slam.z), 5, 0, Math.PI * 2);
          g.stroke();
        }
      }
      // Each egg about to pop is a little white egg in a red ring, so you can steer clear.
      for (const egg of eggs) {
        const [x, z] = [at(egg.x), at(egg.z)];
        g.strokeStyle = '#ff3b2f';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, z, 5 + pulse * 2, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = '#fff3dc';
        g.beginPath();
        g.ellipse(x, z, 2.2, 3, 0, 0, Math.PI * 2);
        g.fill();
      }
      // Each gnome that's up and about is a little red pointy hat, so you can see them coming.
      for (const gnome of gnomes) {
        const [x, z] = [at(gnome.x), at(gnome.z)];
        g.fillStyle = '#e8413c';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x, z - 5);
        g.lineTo(x + 3.5, z + 3);
        g.lineTo(x - 3.5, z + 3);
        g.closePath();
        g.fill();
        g.stroke();
      }
      // Each escaped zoo animal is a round face in its own color, with a pulsing ring: the ostrich
      // black with a pink head, the kangaroo sandy, the gorilla dark gray with a silver ring.
      for (const animal of animals) {
        const [x, z] = [at(animal.x), at(animal.z)];
        const [fill, ring] = ANIMAL_COLORS[animal.id] ?? ANIMAL_COLORS[0]!;
        g.fillStyle = fill;
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, z, 5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = ring;
        g.beginPath();
        g.arc(x, z - 1, 2, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = ring;
        g.globalAlpha = 1 - pulse;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, z, 7 + pulse * 7, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
      // The magic mushroom ring: a red, white-spotted dot for each bouncy cap and a little gold one
      // for each mushroom to eat, under a soft pulsing purple ring so it's easy to spot.
      if (shrooms.length > 0) {
        const cx = shrooms.reduce((sum, m) => sum + m.x, 0) / shrooms.length;
        const cz = shrooms.reduce((sum, m) => sum + m.z, 0) / shrooms.length;
        g.strokeStyle = '#d98bff';
        g.globalAlpha = 1 - pulse;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(at(cx), at(cz), 10 + pulse * 10, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
      for (const m of shrooms) {
        const [x, z] = [at(m.x), at(m.z)];
        g.fillStyle = m.big ? '#ff4d6d' : '#ffd23f';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x, z, m.big ? 4 : 2.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      // The ride in: the line it flies, dashed, with an arrowhead at the far end, bright where it
      // still has to go; and the pigeon, a cream bird with its wings out.
      if (ride) {
        const { x0, z0, x1, z1 } = ride.line;
        const [fx, fz, tx, tz, x, z] = [at(x0), at(z0), at(x1), at(z1), at(ride.x), at(ride.z)];
        const line = (ax: number, az: number, bx: number, bz: number, width: number, color: string) => {
          g.lineWidth = width;
          g.strokeStyle = color;
          g.beginPath();
          g.moveTo(ax, az);
          g.lineTo(bx, bz);
          g.stroke();
        };
        line(fx, fz, tx, tz, 7, '#04182a88');
        g.setLineDash([9, 6]);
        line(fx, fz, x, z, 3, '#ffffff66');
        line(x, z, tx, tz, 4, '#ffe14d');
        g.setLineDash([]);
        const turned = (cx: number, cz: number, draw: () => void) => {
          g.save();
          g.translate(cx, cz);
          g.rotate(-ride.yaw);
          draw();
          g.restore();
        };
        turned(tx, tz, () => {
          g.fillStyle = '#ffe14d';
          g.strokeStyle = '#04182a';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(0, -11);
          g.lineTo(8, 3);
          g.lineTo(-8, 3);
          g.closePath();
          g.fill();
          g.stroke();
        });
        turned(x, z, () => {
          g.fillStyle = '#c98a55';
          g.strokeStyle = '#04182a';
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(0, 0, 19, 5.5, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = '#fff3dc';
          g.beginPath();
          g.ellipse(0, 1, 6.5, 12, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.beginPath();
          g.arc(0, -12, 4.5, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        });
      }
      const arrow = (who: { x: number; z: number; yaw: number; color: string }, size: number, edge: string) => {
        g.save();
        g.translate(at(who.x), at(who.z));
        g.rotate(-who.yaw);
        g.scale((SIZE / 240) * size, (SIZE / 240) * size);
        g.beginPath();
        g.moveTo(0, -11);
        g.lineTo(8, 8);
        g.lineTo(0, 3);
        g.lineTo(-8, 8);
        g.closePath();
        g.fillStyle = who.color;
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = edge;
        g.stroke();
        g.restore();
      };
      // Teammates are smaller arrows in the team's color, or a pulsing red cross where one's knocked down.
      for (const mate of mates) {
        if (!mate.down) {
          arrow(mate, 0.85, '#04182a');
          continue;
        }
        const [x, z] = [at(mate.x), at(mate.z)];
        g.strokeStyle = `rgba(255, 70, 50, ${1 - pulse})`;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, z, 9 + pulse * 14, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = '#e2332a';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, z, 9, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#ffffff';
        g.fillRect(x - 5, z - 1.5, 10, 3);
        g.fillRect(x - 1.5, z - 5, 3, 10);
      }
      if (me) arrow(me, 1, '#fff');
    },
  };
}
