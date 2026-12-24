import { BACK, box, Floor, FRONT, WIDE, WALL_HEIGHT } from './hotel.ts';

/**
 * The hotel's floors, in the order they're played. Every room has at least two ways in and at least
 * three pieces of furniture to hide in.
 */

/**
 * The first floor. The lobby is inside the front door, with the lounge to the west and the library
 * to the east. A hallway runs right across, and north of it are the game room, the music room and the
 * laundry.
 */
export const first = new Floor({
  name: 'First floor',
  rooms: [
    { id: 'lobby', name: 'Lobby', x0: -8, x1: 8, z0: FRONT, z1: -3 },
    { id: 'lounge', name: 'Lounge', x0: -WIDE, x1: -8, z0: FRONT, z1: -3 },
    { id: 'library', name: 'Library', x0: 8, x1: WIDE, z0: FRONT, z1: -3 },
    { id: 'hall', name: 'Hallway', x0: -WIDE, x1: WIDE, z0: -3, z1: 2 },
    { id: 'games', name: 'Game room', x0: -WIDE, x1: -8, z0: 2, z1: BACK },
    { id: 'music', name: 'Music room', x0: -8, x1: 8, z0: 2, z1: BACK },
    { id: 'laundry', name: 'Laundry', x0: 8, x1: WIDE, z0: 2, z1: BACK },
  ],
  doors: [
    { x: 0, z: FRONT, wide: 5, across: true },
    // Off the south side of the hallway.
    { x: -16, z: -3, wide: 4, across: true }, { x: 0, z: -3, wide: 6, across: true }, { x: 16, z: -3, wide: 4, across: true },
    // Off the north side.
    { x: -17, z: 2, wide: 4, across: true }, { x: 0, z: 2, wide: 4.5, across: true }, { x: 17, z: 2, wide: 4, across: true },
    // Between the rooms.
    { x: -8, z: -9.5, wide: 4, across: false }, { x: 8, z: -9.5, wide: 4, across: false },
    { x: -8, z: 10.5, wide: 4, across: false }, { x: 8, z: 10.5, wide: 4, across: false },
  ],
  walls: [
    ...[FRONT, -3, 2].map((at) => ({ across: true, at, from: -WIDE, to: WIDE })),
    ...[-8, 8].flatMap((at) => [{ across: false, at, from: FRONT, to: -3 }, { across: false, at, from: 2, to: BACK }]),
  ],
  hides: [
    // Lobby
    box('desk', 6, -5.3, 3.4, 1.2, 1.15),
    box('clock', -7.1, -3.9, 1.2, 1.2, 2.8),
    box('luggage', -6.4, -14.9, 2.6, 1.6, 1.6),
    box('plant', 6.9, -14.9, 1.6, 1.6, 1.9),
    // Lounge
    box('sofa', -15, -8.5, 3.6, 1.4, 1.1),
    box('armchair', -18, -12.8, 1.5, 1.5, 1.2),
    box('cabinet', -10.6, -15.1, 2.8, 1.2, 2.2),
    // Library
    box('bookcase', 13, -12.2, 5, 1, 2.6),
    box('bookcase', 18.7, -8, 1, 4.6, 2.6),
    box('desk', 12.4, -6.6, 2.4, 1.2, 1.1),
    box('globe', 21.1, -14.8, 1.8, 1.8, 1.7),
    // Hallway
    box('cabinet', -8, 1.1, 2.6, 1.2, 1.2),
    box('plant', 8, -2.1, 1.2, 1.2, 1.7),
    box('wardrobe', -21.4, -0.5, 1.2, 2, 2.5),
    // Game room
    box('pingpong', -15, 9.6, 4, 2.2, 1),
    box('arcade', -21.3, 12.4, 1.4, 2.2, 2.2),
    box('toybox', -9.5, 3, 2.4, 1.4, 1),
    // Music room
    box('piano', 0, 12, 3, 2.2, 1.6),
    box('drum', -6.7, 3.3, 2, 2, 1.5),
    box('wardrobe', 6.5, 15.4, 2.4, 1.2, 2.5),
    // Laundry
    box('washers', 18, 15.3, 5, 1.4, 1.3),
    box('hamper', 9.3, 3.3, 2, 2, 1.4),
    box('table', 14.5, 8.8, 3.2, 1.5, 1),
    box('cabinet', 21.3, 7, 1.4, 3, 2.3),
  ],
  stands: [[3.8, -15.1], [-11.9, -4], [9.2, -4.2], [-12, 1.3], [11.5, 1.3], [4.2, 3], [12.6, 3]],
  lampStands: [1],
  breakables: [
    { kind: 'chandelier', x: 0, y: 5, z: -9.5 },
    { kind: 'lamp', x: 7.3, y: 1.15, z: -5.3 },
    { kind: 'lamp', x: 13.3, y: 1.1, z: -6.6 },
    { kind: 'lamp', x: 1.1, y: 1.6, z: 12.6 },
    { kind: 'plates', x: -8.7, y: 1.2, z: 1.1 },
    { kind: 'plates', x: -16.2, y: 0.84, z: 9.1 },
    { kind: 'plates', x: 15.7, y: 1, z: 8.8 },
    { kind: 'plates', x: 16.4, y: 1.3, z: 15.3 },
  ],
  nooks: [],
  extras: [box('fireplace', -21.4, -9, 1.2, 3.2, WALL_HEIGHT)],
});

/**
 * The second floor. The ballroom is inside the terrace doors, with the restaurant to the west (and the
 * kitchen behind it) and the royal suite to the east. A corridor runs from the kitchen along the four
 * other guest rooms at the back.
 */
export const second = new Floor({
  name: 'Second floor',
  rooms: [
    { id: 'ballroom', name: 'Ballroom', x0: -7, x1: 9, z0: FRONT, z1: 1 },
    { id: 'restaurant', name: 'Restaurant', x0: -WIDE, x1: -7, z0: FRONT, z1: -2 },
    { id: 'suite', name: 'Royal suite', x0: 9, x1: WIDE, z0: FRONT, z1: 1 },
    { id: 'kitchen', name: 'Kitchen', x0: -WIDE, x1: -7, z0: -2, z1: 9 },
    { id: 'corridor', name: 'Corridor', x0: -7, x1: WIDE, z0: 1, z1: 6 },
    { id: 'twin', name: 'Twin room', x0: -WIDE, x1: -7, z0: 9, z1: BACK },
    { id: 'rose', name: 'Rose room', x0: -7, x1: 3, z0: 6, z1: BACK },
    { id: 'sky', name: 'Sky room', x0: 3, x1: 13, z0: 6, z1: BACK },
    { id: 'moon', name: 'Moon room', x0: 13, x1: WIDE, z0: 6, z1: BACK },
  ],
  doors: [
    { x: 0, z: FRONT, wide: 5, across: true },
    // Out of the ballroom.
    { x: -7, z: -9, wide: 4, across: false }, { x: 9, z: -9, wide: 4, across: false }, { x: 0, z: 1, wide: 5, across: true },
    // Two swing doors between the restaurant and the kitchen.
    { x: -18.5, z: -2, wide: 3.5, across: true }, { x: -11, z: -2, wide: 3.5, across: true },
    { x: 16, z: 1, wide: 4, across: true },
    { x: -7, z: 3.5, wide: 3.2, across: false }, { x: -14.5, z: 9, wide: 4, across: true },
    // Off the north side of the corridor, and between the guest rooms.
    { x: -1.5, z: 6, wide: 3.4, across: true }, { x: 8, z: 6, wide: 3.4, across: true }, { x: 18, z: 6, wide: 3.4, across: true },
    { x: -7, z: 11.5, wide: 3.2, across: false }, { x: 3, z: 12, wide: 3.2, across: false }, { x: 13, z: 12, wide: 3.2, across: false },
  ],
  walls: [
    { across: true, at: FRONT, from: -WIDE, to: WIDE },
    { across: true, at: -2, from: -WIDE, to: -7 }, { across: true, at: 9, from: -WIDE, to: -7 },
    { across: true, at: 1, from: -7, to: WIDE }, { across: true, at: 6, from: -7, to: WIDE },
    { across: false, at: -7, from: FRONT, to: BACK }, { across: false, at: 9, from: FRONT, to: 1 },
    { across: false, at: 3, from: 6, to: BACK }, { across: false, at: 13, from: 6, to: BACK },
  ],
  hides: [
    // Ballroom
    box('piano', 6, -1.9, 3, 2.2, 1.6),
    box('buffet', -5.7, -4, 1.4, 4, 1),
    box('sofa', -5, -14.9, 3, 1.3, 1.1),
    box('harp', 7.5, -14.3, 1.6, 1.6, 2.1),
    box('clock', 7.9, -5.6, 1.2, 1.2, 2.8),
    // Restaurant
    box('dining', -18, -12, 2.4, 2.4, 1.05),
    box('dining', -12.6, -12, 2.4, 2.4, 1.05),
    box('dining', -14.8, -6.6, 2.4, 2.4, 1.05),
    box('cart', -21.2, -7.6, 1.2, 2.2, 1.35),
    box('cabinet', -9.6, -15.1, 2.8, 1.2, 2.2),
    // Kitchen
    box('stove', -21.3, 3, 1.4, 4, 1.2),
    box('counter', -14.5, 3.6, 5, 1.6, 1.05),
    box('fridge', -21.1, 7.6, 1.6, 1.6, 2.4),
    box('cabinet', -9.2, 8, 2.6, 1.2, 2.2),
    // Royal suite
    box('bed', 20.2, -8, 3.4, 2.8, 1.1),
    box('tub', 20.4, -14.4, 2.8, 1.6, 0.95),
    box('sofa', 14.5, -10.5, 3.2, 1.4, 1.1),
    box('wardrobe', 21.3, -1.8, 1.2, 2.4, 2.5),
    box('cabinet', 11.4, -15.1, 2.6, 1.1, 1.3),
    // Corridor
    box('cabinet', 4.6, 1.9, 2.6, 1.1, 1.2),
    box('plant', 12.8, 5.1, 1.2, 1.2, 1.7),
    box('wardrobe', 21.4, 3.5, 1.2, 2, 2.5),
    box('luggage', 10.7, 1.85, 2.2, 1.1, 1.2),
    // Twin room
    box('bed', -19.5, 14.4, 2, 3, 1),
    box('bed', -11.5, 14.4, 2, 3, 1),
    box('wardrobe', -21.4, 10.6, 1.2, 2.2, 2.5),
    box('luggage', -15.5, 15.2, 2.4, 1.4, 1.4),
    // Rose room
    box('bed', -2, 14.3, 2.4, 3.2, 1),
    box('armchair', -5.9, 7.1, 1.5, 1.5, 1.2),
    box('cabinet', 2, 8.8, 1.2, 2.4, 1.3),
    box('wardrobe', 1.5, 15.3, 2, 1.2, 2.5),
    // Sky room
    box('bed', 8, 14.3, 2.4, 3.2, 1),
    box('tub', 4.15, 7.65, 1.6, 2.6, 0.95),
    box('desk', 11.7, 9, 1.2, 2.4, 1.1),
    box('globe', 4.2, 15.1, 1.7, 1.7, 1.7),
    // Moon room
    box('bed', 18.5, 14.3, 2.4, 3.2, 1),
    box('wardrobe', 21.4, 9.8, 1.2, 2.2, 2.5),
    box('armchair', 14.8, 15.1, 1.5, 1.5, 1.2),
    box('luggage', 14.9, 7.5, 2, 1.4, 1.2),
  ],
  stands: [[-8, -13], [-6.1, -12.3], [8.1, -12.1], [8.2, 1.9], [19.7, 1.9], [12, 0], [-4.6, 15.4], [16.6, 15.4], [10.3, 15.4]],
  lampStands: [3, 6, 8],
  breakables: [
    { kind: 'chandelier', x: 1, y: 5, z: -7.5 },
    { kind: 'plates', x: -18.5, y: 1.05, z: -11.7 },
    { kind: 'plates', x: -12.2, y: 1.05, z: -12.4 },
    { kind: 'plates', x: -15.1, y: 1.05, z: -6.3 },
    { kind: 'plates', x: -16.1, y: 1.05, z: 3.8 },
    { kind: 'plates', x: -12.9, y: 1.05, z: 3.4 },
    { kind: 'plates', x: -5.7, y: 1, z: -5.2 },
    { kind: 'vase', x: 6.7, y: 1.6, z: -1.4 },
    { kind: 'lamp', x: 10.6, y: 1.3, z: -15.1 },
    { kind: 'lamp', x: 11.7, y: 1.1, z: 9.8 },
  ],
  nooks: [
    // Ballroom, restaurant and kitchen
    [4.6, -15.1], [8.1, -3.4], [-6.1, -0.2], [-21.2, -15], [-15.3, -15.1], [-15, -1.1], [-18.9, 8.2],
    // Royal suite and corridor
    [10.1, -4.6], [16.4, -15.1], [10.2, 5.2], [-4.5, 5.2],
    // The other guest rooms
    [-8.2, 15.2], [1.8, 6.9], [11.9, 15.2], [21.3, 15.2], [21.2, 7.2],
  ],
  larder: { x: -14.5, z: 3.6 },
});

/**
 * The third floor. The attic is inside the barn doors, with the trunk room to the west and the
 * dressing-up room to the east. North of them it's open to the sky: the rooftop, with a greenhouse at
 * its west end. The middle of the roof is kept clear for the boss.
 */
export const third = new Floor({
  name: 'Third floor',
  rooms: [
    { id: 'attic', name: 'Attic', x0: -7, x1: 7, z0: FRONT, z1: -3 },
    { id: 'trunks', name: 'Trunk room', x0: -WIDE, x1: -7, z0: FRONT, z1: -3 },
    { id: 'costumes', name: 'Dressing-up room', x0: 7, x1: WIDE, z0: FRONT, z1: -3 },
    { id: 'glass', name: 'Greenhouse', x0: -WIDE, x1: -10, z0: -3, z1: BACK },
    { id: 'roof', name: 'Rooftop', x0: -10, x1: WIDE, z0: -3, z1: BACK },
  ],
  doors: [
    { x: 0, z: FRONT, wide: 5, across: true },
    { x: -7, z: -9, wide: 4, across: false }, { x: 7, z: -9, wide: 4, across: false },
    // Out to the greenhouse, and two ways onto the roof.
    { x: -16, z: -3, wide: 4, across: true }, { x: 0, z: -3, wide: 6, across: true }, { x: 15, z: -3, wide: 4, across: true },
    // Between the greenhouse and the roof.
    { x: -10, z: 3, wide: 4, across: false }, { x: -10, z: 11, wide: 4, across: false },
  ],
  walls: [
    { across: true, at: FRONT, from: -WIDE, to: WIDE }, { across: true, at: -3, from: -WIDE, to: WIDE },
    { across: false, at: -7, from: FRONT, to: -3 }, { across: false, at: 7, from: FRONT, to: -3 },
    { across: false, at: -10, from: -3, to: BACK },
  ],
  hides: [
    // Attic
    box('boxes', -5.5, -14.4, 2, 2, 1.7),
    box('clock', 6, -14.9, 1.2, 1.2, 2.8),
    box('horse', 5.5, -6, 2, 1.1, 1.5),
    box('trunk', -5.3, -4.4, 2.2, 1.3, 1),
    // Trunk room
    box('trunk', -20.4, -14.8, 2.4, 1.4, 1),
    box('trunk', -13, -9.6, 2.6, 1.5, 1),
    box('luggage', -19.6, -8.4, 2.4, 1.4, 1.4),
    box('armchair', -11, -14.8, 1.5, 1.5, 1.2),
    box('boxes', -20.6, -4.5, 2, 2, 1.7),
    // Dressing-up room
    box('rack', 12.5, -12.4, 3.6, 1.1, 2),
    box('rack', 18, -9, 1.1, 3.6, 2),
    box('wardrobe', 9.4, -4.1, 2.4, 1.2, 2.5),
    box('trunk', 20.6, -14.8, 2.2, 1.3, 1),
    box('toybox', 20.4, -4.2, 2.4, 1.4, 1),
    // Greenhouse
    box('planter', -16, 5.5, 2, 5, 1),
    box('planter', -14, 15, 4, 1.4, 1),
    box('table', -20.9, 4, 1.5, 3.2, 1),
    box('plant', -21.1, -1.9, 1.2, 1.2, 1.7),
    box('plant', -11.2, 7, 1.2, 1.2, 1.7),
    box('tub', -20.3, 14.9, 2.8, 1.6, 0.95),
    // Rooftop
    box('chimney', -7, 14.6, 2, 2, 3.2),
    box('chimney', 20.5, -1.4, 2, 2, 3.2),
    box('tank', 20, 14, 3, 3, 3.2),
    box('coop', 7, 15, 4, 1.4, 1.9),
  ],
  stands: [[-16.5, -15], [4.1, -15.1], [4.2, -3.9], [8, -15], [21.3, -11.4], [-11.2, -2.1], [-17.6, 15.2], [4.2, -2.1], [11.6, -2.1]],
  lampStands: [2, 5, 7],
  breakables: [
    { kind: 'chandelier', x: 0, y: 5, z: -9.5 },
    { kind: 'plates', x: -12.6, y: 1, z: -9.6 },
    { kind: 'plates', x: -20.4, y: 1, z: -14.8 },
    { kind: 'plates', x: 20.6, y: 1, z: -14.8 },
    { kind: 'plates', x: -20.9, y: 1, z: 4.8 },
    { kind: 'vase', x: -5.3, y: 1, z: -4.4 },
  ],
  nooks: [
    // Attic, trunk room and dressing-up room
    [-6.2, -12.2], [6.2, -12.3], [-21.2, -11.4], [-13.6, -15.1], [-8.2, -4.2], [-12.9, -4.2], [-8.2, -14.6],
    [16.5, -15.1], [8.2, -6.2], [21.2, -6.8],
    // Greenhouse
    [-21.2, 9.5], [-21.2, 1], [-11.1, 14.9],
  ],
  lair: { x0: -6, x1: 18.5, z0: 0.5, z1: 12.5 },
});

export const floors: readonly Floor[] = [first, second, third];
/** The floor a round is played on, from 1. */
export const floorOf = (round: number): Floor => floors[Math.min(floors.length, Math.max(1, round)) - 1]!;
