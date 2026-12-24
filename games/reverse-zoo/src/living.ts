import * as THREE from 'three';
import { EDGE_Z, places, SEAT_HEIGHT } from './room.ts';
import { ball, box, cone, createBlob, drawn, paint, part, pivot, tube } from './shapes.ts';
import { createShell, hang, WALL_Z } from './shell.ts';

/** The living room, as the animals think humans like it. Where things stand comes from room.ts. */

function floorboards(g: CanvasRenderingContext2D): void {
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
}

/** Wallpaper with little fish bones on it: what else would anyone put on a wall? */
function fishBones(g: CanvasRenderingContext2D, marks: string): void {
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
  // A portrait of a sandwich, hung crooked.
  hang(group, [-1.4, 2.15, WALL_Z], 1.1, 0.8, 0.07, (g) => {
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
  hang(group, [5.35, 2.4, WALL_Z], 0.75, 0.75, -0.05, (g) => {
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
  hang(group, [-4.2, 1.95, WALL_Z], 1.1, 1.2, 0, (g) => {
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
  for (const side of [-1, 1]) part(group, box, paint(0xe86a5c), [-4.2 + side * 0.72, 1.95, WALL_Z + 0.05], [0.3, 1.6, 0.1]);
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

export function createLiving() {
  const group = new THREE.Group();
  const shell = createShell({
    floor: floorboards, floorWide: 8, floorDeep: 8.5, paper: fishBones,
    back: ['#8fcfc0', '#a9ddd0'], sides: ['#7dbdae', '#97cdc0'], trim: 0xfff3dc,
  });
  const tv = createTv();
  group.add(shell, createCouch(), tv.group, createRug(), createMailbox(), createDecor());
  const mailShade = createBlob(0.5);
  mailShade.position.set(-4.3, 0.02, 0.6);
  group.add(mailShade);
  return {
    group,
    update: tv.update,
    /** Pictures that might not be on anything just now, so `disposeAll` would miss them. */
    dispose() {
      for (const map of tv.screens) map.dispose();
    },
  };
}
