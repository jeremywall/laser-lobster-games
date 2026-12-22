import * as THREE from 'three';
import { createFixtures } from './fixtures.ts';
import { clamp, EDGE_X, EDGE_Z, PLACE_IDS, places, SEAT_HEIGHT, trough } from './room.ts';
import type { Box, PlaceId, Spot } from './room.ts';
import { ball, box, cone, createBlob, drawn, paint, part, pivot, tube } from './shapes.ts';
import type { Vec } from './shapes.ts';
import type { State } from './shared.ts';
import { EAT_REACH } from './tuning.ts';
import { WALL_HEIGHT } from './view.ts';

/** Draws the living room as the animals think humans like it. Where things stand comes from room.ts. */

/** How high the floor is here: people, props and peanuts sit up on the couch's seat. */
export function floorAt({ x, z }: Spot): number {
  const { x0, x1, z0, z1 } = places.couch.box;
  const inside = Math.min(x - x0, x1 - x, z1 - z) + 0.15;
  return z < z0 - 1 ? 0 : SEAT_HEIGHT * clamp(inside / 0.3, 0, 1);
}

function createShell(): THREE.Group {
  const group = new THREE.Group();
  const wood = drawn(512, 512, (g) => {
    const tones = ['#c98d55', '#c08349', '#d09761', '#bb7d45'];
    for (let row = 0; row < 8; row++) {
      for (let n = -1; n < 3; n++) {
        g.fillStyle = tones[(row * 3 + n + 5) % 4]!;
        const x = n * 220 + ((row * 97) % 220);
        g.fillRect(x, row * 64, 220, 64);
        g.fillStyle = '#7a4a2255';
        g.fillRect(x, row * 64, 3, 64);
      }
      g.fillStyle = '#7a4a2266';
      g.fillRect(0, row * 64, 512, 3);
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(1.5, 1);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(EDGE_X * 2, EDGE_Z * 2 + 0.5).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: wood }));
  floor.position.z = 0.25;
  group.add(floor);

  // Wallpaper with little fish bones on it: what else would anyone put on a wall?
  const paper = (wide: number, tint: string, marks: string) => {
    const map = drawn(128, 128, (g) => {
      g.fillStyle = tint;
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = marks;
      g.fillStyle = marks;
      g.lineWidth = 4;
      g.lineCap = 'round';
      for (const [x, y] of [[32, 36], [96, 100]] as const) {
        g.beginPath();
        g.moveTo(x - 16, y);
        g.lineTo(x + 14, y);
        for (const dx of [-6, 1, 8]) {
          g.moveTo(x + dx, y - 8);
          g.lineTo(x + dx, y + 8);
        }
        g.moveTo(x + 14, y);
        g.lineTo(x + 21, y - 7);
        g.moveTo(x + 14, y);
        g.lineTo(x + 21, y + 7);
        g.stroke();
        g.beginPath();
        g.arc(x - 18, y, 6, 0, Math.PI * 2);
        g.fill();
      }
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(wide / 1.5, WALL_HEIGHT / 1.5);
    return new THREE.MeshLambertMaterial({ map });
  };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(EDGE_X * 2, WALL_HEIGHT), paper(EDGE_X * 2, '#8fcfc0', '#a9ddd0'));
  back.position.set(0, WALL_HEIGHT / 2, -EDGE_Z);
  group.add(back);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(EDGE_Z * 2, WALL_HEIGHT), paper(EDGE_Z * 2, '#7dbdae', '#97cdc0'));
    wall.position.set(side * EDGE_X, WALL_HEIGHT / 2, 0);
    wall.rotation.y = -side * Math.PI / 2;
    group.add(wall);
    part(group, box, paint(0xfff3dc), [side * (EDGE_X - 0.03), 0.12, 0], [0.06, 0.24, EDGE_Z * 2]);
  }
  part(group, box, paint(0xfff3dc), [0, 0.12, -EDGE_Z + 0.03], [EDGE_X * 2, 0.24, 0.06]);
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

function createCouch(): THREE.Group {
  const group = new THREE.Group();
  const { x0, x1, z0, z1 } = places.couch.box;
  const wide = x1 - x0;
  const middle = (x0 + x1) / 2;
  const deep = z1 - z0;
  const green = paint(0x4f9e6a);
  const light = paint(0x6cbd86);
  part(group, box, green, [middle, SEAT_HEIGHT / 2 - 0.06, (z0 + z1) / 2], [wide, SEAT_HEIGHT - 0.1, deep]);
  for (const side of [-1, 1]) part(group, box, light, [middle + side * wide * 0.25, SEAT_HEIGHT - 0.08, (z0 + z1) / 2], [wide / 2 - 0.06, 0.16, deep - 0.02]);
  part(group, box, green, [middle, 0.62, (z0 - EDGE_Z) / 2], [wide, 1.24, z0 + EDGE_Z]);
  part(group, tube, green, [middle, 1.24, (z0 - EDGE_Z) / 2], [0.25, wide, 0.25]).rotation.z = Math.PI / 2;
  // Low arms, so nobody lying down is hidden.
  for (const x of [x0, x1]) part(group, tube, green, [x, SEAT_HEIGHT, (z0 + z1) / 2 - 0.1], [0.13, deep - 0.2, 0.13]).rotation.x = Math.PI / 2;
  return group;
}

function createTv() {
  const group = new THREE.Group();
  const { x0, x1, z0, z1 } = places.tv.box;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2;
  const wood = paint(0x8a5a2b);
  part(group, box, wood, [x, 0.3, z], [x1 - x0, 0.5, z1 - z0]);
  part(group, box, paint(0x6b4420), [x, 1.12, z], [1.7, 1.1, 0.62]);
  // The animals' favorite channel: a fish.
  const screens = [0, 1].map((n) => drawn(128, 96, (g) => {
    g.fillStyle = n ? '#3fa9e0' : '#57bdf0';
    g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#ff9a3d';
    g.beginPath();
    g.ellipse(58 + n * 8, 48 + n * 4, 28, 17, 0, 0, Math.PI * 2);
    g.moveTo(80 + n * 8, 48 + n * 4);
    g.lineTo(108 + n * 8, 30 + n * 12);
    g.lineTo(108 + n * 8, 68 - n * 6);
    g.fill();
    g.fillStyle = '#14202b';
    g.beginPath();
    g.arc(44 + n * 8, 43 + n * 4, 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffffaa';
    g.lineWidth = 3;
    for (const [bx, by] of [[18, 26], [26, 12], [14, 60]] as const) {
      g.beginPath();
      g.arc(bx, by - n * 7, 5, 0, Math.PI * 2);
      g.stroke();
    }
  }));
  const screen = new THREE.MeshBasicMaterial({ map: screens[0]! });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.84), screen);
  face.position.set(x - 0.18, 1.13, z1 - 0.07);
  group.add(face);
  for (const y of [1.36, 1.1]) part(group, tube, paint(0xffd84a), [x + 0.62, y, z1 - 0.06], [0.08, 0.06, 0.08]).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    const aerial = part(group, tube, paint(0xd9dee3), [x + side * 0.22, 1.95, z], [0.02, 0.7, 0.02]);
    aerial.rotation.z = -side * 0.5;
  }
  return { group, screens, update(time: number) { screen.map = screens[Math.floor(time * 1.6) % 2]!; } };
}

function createRug(): THREE.Group {
  const group = new THREE.Group();
  const { x0, x1, z0, z1 } = places.rug.box;
  const map = drawn(512, 340, (g) => {
    const rings = ['#d8574a', '#ffd98a', '#d8574a', '#f3a84f', '#fff0c9'];
    rings.forEach((color, i) => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(i * 26, i * 26, 512 - i * 52, 340 - i * 52, 34 - i * 4);
      g.fill();
    });
    // A paw print in the middle.
    g.fillStyle = '#d8574a';
    g.beginPath();
    g.ellipse(256, 186, 34, 26, 0, 0, Math.PI * 2);
    g.fill();
    for (const [x, y] of [[212, 158], [238, 138], [274, 138], [300, 158]] as const) {
      g.beginPath();
      g.ellipse(x, y, 13, 17, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.5 }),
  );
  rug.position.set((x0 + x1) / 2, 0.015, (z0 + z1) / 2);
  group.add(rug);
  return group;
}

function createMailbox(): THREE.Group {
  const { x0, x1, z0, z1 } = places.mailbox.box;
  const group = pivot(new THREE.Group(), (x0 + x1) / 2, 0, (z0 + z1) / 2);
  part(group, box, paint(0x8a5a2b), [0, 0.42, 0], [0.18, 0.84, 0.18]);
  // It grew out of the floor, as far as anyone can tell.
  for (let i = 0; i < 5; i++) part(group, cone, paint(0x5fae54), [Math.sin(i * 1.3) * 0.28, 0.12, Math.cos(i * 1.3) * 0.28], [0.08, 0.26, 0.08]).rotation.z = Math.sin(i * 1.3) * -0.4;
  const blue = paint(0x3f7fd1);
  const pale = paint(0x7db1ee);
  part(group, box, blue, [0, 0.98, 0], [0.5, 0.3, 0.78]);
  part(group, tube, blue, [0, 1.13, 0], [0.25, 0.78, 0.25]).rotation.x = Math.PI / 2;
  part(group, box, pale, [0, 0.98, 0.4], [0.44, 0.26, 0.03]);
  part(group, tube, pale, [0, 1.13, 0.4], [0.22, 0.03, 0.22]).rotation.x = Math.PI / 2;
  part(group, box, paint(0x24507f), [0, 1.08, 0.43], [0.16, 0.05, 0.04]);
  const red = paint(0xe2463c);
  part(group, box, red, [0.29, 1.32, 0.05], [0.04, 0.5, 0.05]);
  part(group, box, red, [0.29, 1.5, 0.16], [0.04, 0.16, 0.24]);
  return group.parent as THREE.Group;
}

/** Just for looks: things on the walls, slightly wrong. */
function createDecor(): THREE.Group {
  const group = new THREE.Group();
  const wall = -EDGE_Z + 0.04;
  const frame = (at: Vec, wide: number, high: number, turn: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const f = pivot(group, ...at);
    f.rotation.z = turn;
    part(f, box, paint(0xe0b13d), [0, 0, 0], [wide + 0.16, high + 0.16, 0.06]);
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshLambertMaterial({ map: drawn(128, 128, draw) }));
    picture.position.z = 0.04;
    f.add(picture);
  };
  // A portrait of a sandwich, hung crooked.
  frame([-1.4, 2.15, wall], 1.1, 0.8, 0.07, (g) => {
    g.fillStyle = '#f7ead0';
    g.fillRect(0, 0, 128, 128);
    for (const [y, h, color] of [[30, 24, '#d9964a'], [54, 9, '#5fae54'], [63, 10, '#e2463c'], [73, 7, '#ffd84a'], [80, 22, '#d9964a']] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(18, y, 92, h, 7);
      g.fill();
    }
  });
  // A bone, framed, over the plant.
  frame([5.35, 2.4, wall], 0.75, 0.75, -0.05, (g) => {
    g.fillStyle = '#ffb3a7';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#fffaf0';
    g.fillRect(34, 56, 60, 16);
    for (const [x, y] of [[32, 54], [32, 74], [96, 54], [96, 74]] as const) {
      g.beginPath();
      g.arc(x, y, 13, 0, Math.PI * 2);
      g.fill();
    }
  });
  // A window with a painted-on sun.
  frame([-4.2, 1.95, wall], 1.1, 1.2, 0, (g) => {
    g.fillStyle = '#9fdcff';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#7cc96b';
    g.fillRect(0, 92, 128, 36);
    g.fillStyle = '#ffd84a';
    g.beginPath();
    g.arc(92, 34, 18, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(60, 0, 8, 128);
    g.fillRect(0, 58, 128, 8);
  });
  for (const side of [-1, 1]) part(group, box, paint(0xe86a5c), [-4.2 + side * 0.72, 1.95, wall + 0.05], [0.3, 1.6, 0.1]);
  // A plant in a slipper-pink pot.
  const plant = pivot(group, 5.5, 0, -3.5);
  part(plant, new THREE.CylinderGeometry(0.32, 0.22, 0.45, 14), paint(0xf08fa6), [0, 0.23, 0], [1, 1, 1]);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    const leaf = part(plant, ball, paint(i % 2 ? 0x4c9a45 : 0x65b85a), [Math.sin(a) * 0.22, 0.85 + (i % 3) * 0.16, Math.cos(a) * 0.2], [0.13, 0.42, 0.08]);
    leaf.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.6);
  }
  return group;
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
  const tv = createTv();
  scene.add(createShell(), createCouch(), tv.group, createRug(), createMailbox(), createDecor());
  const mailShade = createBlob(0.5);
  mailShade.position.set(-4.3, 0.02, 0.6);
  scene.add(mailShade);
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff04a, transparent: true, depthWrite: false, toneMapped: false });
  const zones = PLACE_IDS.map((id) => ({ id, mesh: createZone(places[id].box, places[id].reach, glow) }));
  const dinner = createZone(trough, EAT_REACH, glow);
  scene.add(...zones.map((z) => z.mesh), dinner);
  const fixtures = createFixtures(scene, glow);
  return {
    /** `place` is where the sign says to be, if it does. `sinceEscape` is how long ago someone opened the door, in seconds. */
    show(state: State, place: PlaceId | undefined, sinceEscape: number, dt: number, time: number) {
      fixtures.show(state, sinceEscape, dt, time);
      dinner.visible = state.feeding !== null;
      tv.update(time);
      glow.opacity = 0.62 + Math.sin(time * 5) * 0.3;
      for (const z of zones) z.mesh.visible = z.id === place;
    },
    showKeys: fixtures.showKeys,
    /** Pictures that might not be on anything just now, so `disposeAll` would miss them. */
    dispose() {
      for (const map of tv.screens) map.dispose();
    },
  };
}
