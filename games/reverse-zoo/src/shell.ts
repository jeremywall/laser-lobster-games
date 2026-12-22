import * as THREE from 'three';
import { EDGE_X, EDGE_Z } from './room.ts';
import { box, drawn, paint, part, pivot } from './shapes.ts';
import type { Vec } from './shapes.ts';
import { WALL_HEIGHT } from './view.ts';

/** What both rooms have: a floor, three walls and the glass, and pictures to hang up. */

type Draw = (g: CanvasRenderingContext2D) => void;

export interface Shell {
  /** Drawn on 512 x 512, and covering `floorWide` by `floorDeep` meters. */
  floor: Draw;
  floorWide: number;
  floorDeep: number;
  /** Drawn on 128 x 128, 1.5 m square, in one color for the back wall and another for the sides. */
  paper: (g: CanvasRenderingContext2D, marks: string) => void;
  back: readonly [tint: string, marks: string];
  sides: readonly [tint: string, marks: string];
  /** The skirting board. */
  trim: number;
}

export function createShell({ floor, floorWide, floorDeep, paper, back, sides, trim }: Shell): THREE.Group {
  const group = new THREE.Group();
  const [wide, deep] = [EDGE_X * 2, EDGE_Z * 2 + 0.5];
  const ground = drawn(512, 512, floor);
  ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
  ground.repeat.set(wide / floorWide, deep / floorDeep);
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: ground }));
  floorMesh.position.z = 0.25;
  group.add(floorMesh);

  const wall = (long: number, [tint, marks]: readonly [string, string]) => {
    const map = drawn(128, 128, (g) => {
      g.fillStyle = tint;
      g.fillRect(0, 0, 128, 128);
      paper(g, marks);
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(long / 1.5, WALL_HEIGHT / 1.5);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(long, WALL_HEIGHT), new THREE.MeshLambertMaterial({ map }));
    group.add(mesh);
    return mesh;
  };
  wall(wide, back).position.set(0, WALL_HEIGHT / 2, -EDGE_Z);
  for (const side of [-1, 1]) {
    const mesh = wall(EDGE_Z * 2, sides);
    mesh.position.set(side * EDGE_X, WALL_HEIGHT / 2, 0);
    mesh.rotation.y = -side * Math.PI / 2;
    part(group, box, paint(trim), [side * (EDGE_X - 0.03), 0.12, 0], [0.06, 0.24, EDGE_Z * 2]);
  }
  part(group, box, paint(trim), [0, 0.12, -EDGE_Z + 0.03], [wide, 0.24, 0.06]);
  // The sill the glass stands on, and a faint shine across the glass.
  part(group, box, paint(0x5a3c26), [0, -0.12, EDGE_Z + 0.55], [EDGE_X * 2 + 0.6, 0.3, 0.25]);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });
  for (const [x, wide] of [[-4.4, 1.1], [-3.1, 0.4], [3.6, 0.8]] as const) {
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(wide, 3.6), shine);
    streak.position.set(x, 1.7, EDGE_Z + 0.5);
    streak.rotation.z = -0.35;
    streak.renderOrder = 7;
    group.add(streak);
  }
  return group;
}

/** Just in front of the back wall, for hanging things on it. */
export const WALL_Z = -EDGE_Z + 0.04;

/** A picture in a frame, drawn on 128 x 128. */
export function hang(group: THREE.Group, at: Vec, wide: number, high: number, turn: number, draw: Draw, color = 0xe0b13d): void {
  const f = pivot(group, ...at);
  f.rotation.z = turn;
  part(f, box, paint(color), [0, 0, 0], [wide + 0.16, high + 0.16, 0.06]);
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshLambertMaterial({ map: drawn(128, 128, draw) }));
  picture.position.z = 0.04;
  f.add(picture);
}
