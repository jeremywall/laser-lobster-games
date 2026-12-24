import * as THREE from 'three';
import { createFixtures } from './fixtures.ts';
import { createLiving } from './living.ts';
import { createOffice } from './office.ts';
import { clamp, EDGE_X, EDGE_Z, places, ROOM_IDS, rooms, SEAT_HEIGHT, trough } from './room.ts';
import type { Box, PlaceId, RoomId, Spot } from './room.ts';
import type { State } from './shared.ts';
import type { Sign } from './signs.ts';
import { EAT_REACH } from './tuning.ts';

/** Draws whichever room it is today, and the outlines on the floor. */

/** How high the floor is here: people, props and peanuts sit up on the couch's seat. The office has nothing to climb on. */
export function floorAt({ x, z }: Spot, room: RoomId): number {
  if (room !== 'living') return 0;
  const { x0, x1, z0, z1 } = places.couch.box;
  const inside = Math.min(x - x0, x1 - x, z1 - z) + 0.15;
  return z < z0 - 1 ? 0 : SEAT_HEIGHT * clamp(inside / 0.3, 0, 1);
}

/** The outline on the floor round the place to be. */
function createZone(b: Box, reach: number, material: THREE.Material): THREE.Mesh {
  const outline = (out: number): THREE.Vector2[] => {
    const points: THREE.Vector2[] = [];
    const corners = [[b.x1, b.z1, 0], [b.x0, b.z1, 1], [b.x0, b.z0, 2], [b.x1, b.z0, 3]] as const;
    for (const [x, z, turn] of corners) {
      for (let i = 0; i <= 8; i++) {
        const a = ((turn + i / 8) * Math.PI) / 2;
        // Never through a wall.
        points.push(new THREE.Vector2(clamp(x + Math.cos(a) * out, -EDGE_X + 0.05, EDGE_X - 0.05), -clamp(z + Math.sin(a) * out, -EDGE_Z + 0.05, EDGE_Z)));
      }
    }
    return points;
  };
  const shape = new THREE.Shape(outline(reach));
  shape.holes.push(new THREE.Path(outline(Math.max(0.01, reach - 0.14))));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.05;
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}

export function createWorld(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x173a35);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9b48a, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1d8, 1.7);
  sun.position.set(-4, 10, 9);
  scene.add(sun);
  const drawnRooms = { living: createLiving(), office: createOffice() };
  scene.add(drawnRooms.living.group, drawnRooms.office.group);
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff04a, transparent: true, depthWrite: false, toneMapped: false });
  /** Paler, for the stand-in on a sign for two: it'll do, but a partner's better. */
  const pale = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false });
  const zoneFor = (id: PlaceId, material: THREE.Material) => ({ id, mesh: createZone(places[id].box, places[id].reach, material) });
  const zones = ROOM_IDS.flatMap((id) => rooms[id].places).map((id) => zoneFor(id, glow));
  const standIns = ROOM_IDS.map((id) => zoneFor(rooms[id].standIn, pale));
  const dinner = createZone(trough, EAT_REACH, glow);
  scene.add(...[...zones, ...standIns].map((z) => z.mesh), dinner);
  const fixtures = createFixtures(scene, glow);
  return {
    /** `sinceEscape` is how long ago someone opened the door, in seconds. */
    show(state: State, sign: Sign | undefined, sinceEscape: number, dt: number, time: number) {
      for (const id of ROOM_IDS) drawnRooms[id].group.visible = state.room === id;
      drawnRooms[state.room].update(time);
      fixtures.show(state, sinceEscape, dt, time);
      dinner.visible = state.feeding !== null;
      glow.opacity = 0.62 + Math.sin(time * 5) * 0.3;
      pale.opacity = 0.32 + Math.sin(time * 5) * 0.14;
      for (const z of zones) z.mesh.visible = z.id === sign?.place;
      for (const z of standIns) z.mesh.visible = sign?.partner === true && z.id === rooms[state.room].standIn;
    },
    showKeys: fixtures.showKeys,
    dispose() {
      drawnRooms.living.dispose();
      for (const material of [glow, pale]) material.dispose();
    },
  };
}
