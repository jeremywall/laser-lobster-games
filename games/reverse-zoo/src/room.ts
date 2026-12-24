import type { PropKind } from './signs.ts';
import { DOOR_REACH, EAT_REACH, PLAYER_RADIUS } from './tuning.ts';

/**
 * The two enclosures, a living room and an office: what stands where, and keeping people and props out of it. The
 * server and the browser share it. They're the same size, with the gorilla's door, his bin, the time-out chair and the
 * trough in the same places. x goes right on screen, z comes toward the glass (and the camera), and the middle is 0, 0.
 */

export const EDGE_X = 6;
export const EDGE_Z = 4;

export interface Spot { x: number; z: number }
export interface Box { x0: number; x1: number; z0: number; z1: number }

export type RoomId = 'living' | 'office';
export type PlaceId = 'couch' | 'tv' | 'rug' | 'mailbox' | 'copier' | 'cooler' | 'swivel' | 'plant';

export interface Place {
  /** As the hints call it. */
  name: string;
  box: Box;
  /** You're there when your middle is in the box, or this close to it. */
  reach: number;
}

/** The couch's seat can be walked on. Only its back is solid. */
export const places: Record<PlaceId, Place> = {
  couch: { name: 'the couch', box: { x0: -3.4, x1: 0.6, z0: -3.5, z1: -2.2 }, reach: 0.5 },
  tv: { name: 'the TV', box: { x0: 2.8, x1: 4.8, z0: -4, z1: -3.2 }, reach: 1.7 },
  rug: { name: 'the rug', box: { x0: -1.6, x1: 2.8, z0: -0.9, z1: 2 }, reach: 0.15 },
  mailbox: { name: 'the mailbox', box: { x0: -4.6, x1: -4, z0: 0.3, z1: 0.9 }, reach: 1.4 },
  copier: { name: 'the photocopier', box: { x0: -3.4, x1: -1.6, z0: -4, z1: -3 }, reach: 1.7 },
  cooler: { name: 'the water cooler', box: { x0: 3.7, x1: 4.4, z0: -4, z1: -3.3 }, reach: 1.9 },
  swivel: { name: 'the swivel chair', box: { x0: 1.2, x1: 1.9, z0: 0.5, z1: 1.2 }, reach: 1.4 },
  plant: { name: 'the potted plant', box: { x0: -3.7, x1: -3, z0: 0.2, z1: 0.9 }, reach: 1.4 },
};

/** How high the couch's seat is. */
export const SEAT_HEIGHT = 0.5;

/** Where the gorilla's bin and the time-out chair stand, and the trough for feeding time. */
export const bin: Box = { x0: -5.75, x1: -4.95, z0: 2.9, z1: 3.7 };
export const chair: Box = { x0: -5.75, x1: -5.05, z0: -3.75, z1: -3.05 };
export const trough: Box = { x0: 4.1, x1: 4.75, z0: 0.35, z1: 2.55 };
export const middleOf = (b: Box): Spot => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
/** Where you get up from the chair. */
export const chairFront: Spot = { x: -5.1, z: -2.4 };
/** The gorilla's door, in the back wall. Its middle is where you stand to open it, and he comes in from `outside`. */
export const door: Spot = { x: 1.7, z: -3.4 };
export const outside: Spot = { x: 1.7, z: -5.2 };

const spots = (...list: [number, number][]): Spot[] => list.map(([x, z]) => ({ x, z }));

/** Where people start each day, in either room. Seats move round one a day. */
export const starts = spots([-2.4, 3], [2.4, 3], [-0.8, 3], [0.8, 3], [-2.4, -1.4], [3.6, -1.4], [-5, -1], [5.3, -0.9]);

export interface Room {
  id: RoomId;
  /** What the animals call it. */
  name: string;
  /** The places its signs can send people. */
  places: readonly PlaceId[];
  /** Stands in for a partner, for anyone left without one. The animals can't tell the difference. */
  standIn: PlaceId;
  /** The props it always has at least one of. */
  props: readonly PropKind[];
  /** Where props turn up, all clear of the furniture and of each other. */
  propSpots: readonly Spot[];
  /** What you can't walk through. */
  solids: readonly Box[];
}

export const rooms: Record<RoomId, Room> = {
  living: {
    id: 'living',
    name: 'the living room',
    places: ['couch', 'tv', 'rug', 'mailbox'],
    standIn: 'mailbox',
    props: ['lamp', 'phone', 'shoe', 'pillow', 'toaster', 'umbrella', 'banana', 'duck'],
    propSpots: spots(
      [-4.2, -3], [-2.6, -2.8], [-0.4, -2.8], [2.4, -2.3], [5.4, -2.4], [-4, -1.6], [-1.4, -1.5], [1.1, -1.5], [3.4, -0.6],
      [5.2, 0.2], [-2.7, 0.4], [0.6, 0.5], [-5.3, 2], [-3.4, 2.4], [-0.6, 2.2], [1.8, 2.3], [3.3, 3], [5.4, 3.2],
    ),
    solids: [{ ...places.couch.box, z0: -EDGE_Z, z1: places.couch.box.z0 }, places.tv.box, places.mailbox.box, bin, chair, trough],
  },
  office: {
    id: 'office',
    name: 'the office',
    places: ['copier', 'cooler', 'swivel', 'plant'],
    standIn: 'plant',
    props: ['briefcase', 'stapler', 'mug', 'keyboard', 'tie', 'donut', 'clipboard', 'plunger'],
    propSpots: spots(
      [-4.2, -3], [-0.7, -3], [0.2, -2.1], [2.8, -2.6], [5.4, -2.8], [-4, -1.6], [-1.8, -1.6], [1.6, -1.2], [3.6, -0.9],
      [5.2, 0.2], [-1.6, 0.2], [-0.1, 0.8], [-5.3, 1.6], [-4.1, 2.5], [-1.7, 2.2], [0.4, 2.4], [2.8, 2.4], [5.4, 3.2],
    ),
    solids: [places.copier.box, places.cooler.box, places.swivel.box, places.plant.box, bin, chair, trough],
  },
};
export const ROOM_IDS = Object.keys(rooms) as RoomId[];

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export const boxDistance = (p: Spot, b: Box) => Math.hypot(p.x - clamp(p.x, b.x0, b.x1), p.z - clamp(p.z, b.z0, b.z1));

export const isAt = (p: Spot, id: PlaceId) => boxDistance(p, places[id].box) <= places[id].reach;

export const isAtTrough = (p: Spot) => boxDistance(p, trough) <= EAT_REACH;
export const isAtDoor = (p: Spot) => distance(p, door) <= DOOR_REACH;

/** Moves someone, or a prop, out of the furniture and back inside the walls. */
export function pushOut(p: Spot, { solids }: Room, radius = PLAYER_RADIUS): void {
  // Twice, in case leaving one thing meant bumping into another.
  for (let i = 0; i < 2; i++) {
    for (const b of solids) {
      const x = clamp(p.x, b.x0, b.x1);
      const z = clamp(p.z, b.z0, b.z1);
      if (x !== p.x || z !== p.z) {
        const far = Math.hypot(p.x - x, p.z - z);
        if (far < radius) {
          p.x = x + ((p.x - x) / far) * radius;
          p.z = z + ((p.z - z) / far) * radius;
        }
        continue;
      }
      // Right inside: out by the nearest side that's in the room.
      const ways: [number, number, number][] = [
        [p.x - b.x0, b.x0 - radius, p.z], [b.x1 - p.x, b.x1 + radius, p.z],
        [p.z - b.z0, p.x, b.z0 - radius], [b.z1 - p.z, p.x, b.z1 + radius],
      ];
      const [, outX, outZ] = ways.filter(([, wx, wz]) => Math.abs(wx) < EDGE_X && Math.abs(wz) < EDGE_Z)
        .reduce((best, way) => (way[0] < best[0] ? way : best));
      p.x = outX;
      p.z = outZ;
    }
    p.x = clamp(p.x, -EDGE_X + radius, EDGE_X - radius);
    p.z = clamp(p.z, -EDGE_Z + radius, EDGE_Z - radius);
  }
}
