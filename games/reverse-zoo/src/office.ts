import * as THREE from 'three';
import { middleOf, places } from './room.ts';
import { ball, box, cone, createBlob, drawn, paint, part, pivot, tube } from './shapes.ts';
import { createShell, hang, WALL_Z } from './shell.ts';

/** The office, as the animals imagine it. Nobody told them what the machines are for. Where things stand comes from room.ts. */

/** Carpet tiles, each with a paw print pressed into it. */
function carpet(g: CanvasRenderingContext2D): void {
  for (let row = 0; row < 4; row++) {
    for (let n = 0; n < 4; n++) {
      const [x, y] = [n * 128, row * 128];
      g.fillStyle = (row + n) % 2 ? '#8c9bb5' : '#9aa8c0';
      g.fillRect(x, y, 128, 128);
      g.fillStyle = (row + n) % 2 ? '#8594ae' : '#93a1ba';
      g.beginPath();
      g.ellipse(x + 64, y + 76, 20, 15, 0, 0, Math.PI * 2);
      g.fill();
      for (const [px, py] of [[38, 58], [54, 44], [74, 44], [90, 58]] as const) {
        g.beginPath();
        g.ellipse(x + px, y + py, 8, 10, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = '#7683a0';
      g.lineWidth = 2;
      g.strokeRect(x, y, 128, 128);
    }
  }
}

/** Wallpaper with little neckties on it, for a businesslike feel. */
function neckties(g: CanvasRenderingContext2D, marks: string): void {
  g.fillStyle = marks;
  for (const [x, y] of [[32, 12], [96, 76]] as const) {
    g.beginPath();
    for (const [dx, dy] of [[-6, 0], [6, 0], [4, 9], [10, 30], [0, 40], [-10, 30], [-4, 9]] as const) g.lineTo(x + dx, y + dy);
    g.fill();
  }
}

/** It makes copies of paws, all day long. */
function createCopier() {
  const { x0, x1, z0, z1 } = places.copier.box;
  const { x, z } = middleOf(places.copier.box);
  const wide = x1 - x0;
  const deep = z1 - z0;
  const group = pivot(new THREE.Group(), x, 0, z);
  const pale = paint(0xe2e7ec);
  const gray = paint(0x8d99a6);
  const dark = paint(0x59616e);
  part(group, box, pale, [0, 0.47, 0], [wide - 0.3, 0.94, deep]);
  part(group, box, gray, [0, 0.06, 0], [wide - 0.24, 0.12, deep + 0.02]);
  for (const y of [0.3, 0.56]) {
    part(group, box, gray, [0, y, deep / 2], [wide - 0.5, 0.2, 0.03]);
    part(group, box, dark, [0, y + 0.03, deep / 2 + 0.02], [0.36, 0.05, 0.03]);
  }
  // The glass on top, the light sweeping along under the lid, and the lid held open.
  part(group, box, dark, [-0.12, 0.96, 0], [wide - 0.62, 0.06, deep - 0.16]);
  const light = part(group, box, new THREE.MeshBasicMaterial({ color: 0xc8ffd2 }), [0, 1, 0], [0.12, 0.03, deep - 0.22]);
  const lid = pivot(group, -0.12, 1, -deep / 2 + 0.08);
  lid.rotation.x = -1.05;
  part(lid, box, pale, [0, 0.03, deep / 2 - 0.08], [wide - 0.58, 0.08, deep - 0.12]);
  part(group, box, gray, [wide / 2 - 0.3, 1, 0.2], [0.28, 0.1, 0.5]);
  for (const [n, color] of [0xff5a48, 0x5dff7a, 0xffd84a].entries()) part(group, ball, new THREE.MeshBasicMaterial({ color }), [wide / 2 - 0.3, 1.06, 0.06 + n * 0.14], [0.05, 0.04, 0.05]);
  // Copies slide out of the side into a tray.
  part(group, box, gray, [wide / 2 - 0.02, 0.6, 0.05], [0.34, 0.04, 0.62]);
  const page = new THREE.MeshLambertMaterial({ map: drawn(96, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 96, 128);
    g.fillStyle = '#8a5a2b';
    for (const [px, py, r] of [[48, 78, 17], [24, 54, 8], [40, 40, 8], [57, 40, 8], [72, 54, 8]] as const) {
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
  }), side: THREE.DoubleSide });
  const sheet = part(group, new THREE.PlaneGeometry(0.42, 0.52).rotateX(-Math.PI / 2), page, [wide / 2, 0.65, 0.05], [1, 1, 1]);
  return {
    group: group.parent as THREE.Group,
    update(time: number) {
      const t = (time % 2.6) / 2.6;
      light.position.x = -0.12 + Math.sin(Math.min(1, t * 2) * Math.PI - Math.PI / 2) * (wide / 2 - 0.42);
      light.visible = t < 0.5;
      sheet.position.x = wide / 2 - 0.34 + Math.min(1, Math.max(0, t - 0.5) * 4) * 0.36;
      sheet.visible = t > 0.5;
    },
  };
}

/** A water cooler, with a goldfish in. Where else would you keep it? */
function createCooler() {
  const { x, z } = middleOf(places.cooler.box);
  const group = pivot(new THREE.Group(), x, 0, z);
  const white = paint(0xf2f5f8);
  part(group, box, white, [0, 0.48, 0], [0.66, 0.96, 0.62]);
  part(group, box, paint(0xb9c4cf), [0, 0.62, 0.31], [0.46, 0.26, 0.03]);
  for (const [side, color] of [[-1, 0x3f7fd1], [1, 0xe2463c]] as const) part(group, box, paint(color), [side * 0.1, 0.7, 0.36], [0.08, 0.08, 0.1]);
  part(group, box, paint(0x8d99a6), [0, 0.46, 0.38], [0.4, 0.04, 0.16]);
  part(group, cone, white, [0, 0.55, 0.4], [0.06, 0.12, 0.06]).rotation.x = Math.PI;
  part(group, tube, paint(0x3f7fd1), [0, 0.99, 0], [0.2, 0.08, 0.2]);
  const water = new THREE.MeshLambertMaterial({ color: 0x6fd0ff, emissive: 0x1c5a80, transparent: true, opacity: 0.55, depthWrite: false });
  part(group, tube, water, [0, 1.42, 0], [0.31, 0.74, 0.31]).renderOrder = 4;
  part(group, ball, water, [0, 1.79, 0], [0.31, 0.12, 0.31]).renderOrder = 4;
  const fish = pivot(group, 0, 1.42, 0);
  const orange = paint(0xff8a2b);
  part(fish, ball, orange, [0, 0, 0.14], [0.13, 0.08, 0.05]);
  part(fish, cone, orange, [-0.15, 0, 0.14], [0.07, 0.12, 0.03]).rotation.z = -Math.PI / 2;
  part(fish, ball, paint(0x14202b), [0.07, 0.02, 0.18], [0.018, 0.02, 0.015]);
  const air = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bubbles = [0, 1, 2, 3].map((i) => part(group, ball, air, [Math.sin(i * 2.2) * 0.16, 1.1, Math.cos(i * 2.2) * 0.1 + 0.08], [0.035, 0.035, 0.035]));
  return {
    group: group.parent as THREE.Group,
    update(time: number) {
      fish.rotation.y = time * 0.9;
      fish.position.y = 1.4 + Math.sin(time * 1.3) * 0.12;
      bubbles.forEach((b, i) => { b.position.y = 1.1 + ((time * 0.35 + i * 0.27) % 1) * 0.66; });
    },
  };
}

/** A swivel chair that turns by itself, slowly, as if someone's just got up. */
function createSwivel() {
  const { x, z } = middleOf(places.swivel.box);
  const group = pivot(new THREE.Group(), x, 0, z);
  const metal = paint(0x3a424d);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = pivot(group, 0, 0.12, 0);
    leg.rotation.y = a;
    part(leg, box, metal, [0, 0, 0.17], [0.07, 0.06, 0.34]);
    part(leg, ball, paint(0x14202b), [0, -0.05, 0.33], [0.06, 0.07, 0.06]);
  }
  part(group, tube, metal, [0, 0.3, 0], [0.05, 0.36, 0.05]);
  const top = pivot(group, 0, 0.5, 0);
  const purple = paint(0x8a6fe0);
  part(top, ball, purple, [0, 0, 0], [0.36, 0.1, 0.35]);
  part(top, box, metal, [0, 0.2, -0.33], [0.08, 0.4, 0.04]);
  part(top, ball, paint(0x6a4fc0), [0, 0.52, -0.33], [0.32, 0.32, 0.08]);
  for (const side of [-1, 1]) {
    part(top, box, metal, [side * 0.35, 0.12, -0.04], [0.04, 0.24, 0.05]);
    part(top, box, metal, [side * 0.35, 0.25, 0], [0.09, 0.04, 0.32]);
  }
  return {
    group: group.parent as THREE.Group,
    // Round it goes, with a little rest now and then.
    update(time: number) { top.rotation.y = time * 0.8 + Math.sin(time * 0.8) * 0.8; },
  };
}

/** A potted plant with a face and a tie on: near enough a person, as far as the animals can tell. */
function createPlant() {
  const { x, z } = middleOf(places.plant.box);
  const group = pivot(new THREE.Group(), x, 0, z);
  part(group, new THREE.CylinderGeometry(0.4, 0.29, 0.6, 18), paint(0xe07a4a), [0, 0.3, 0], [1, 1, 1]);
  part(group, tube, paint(0xc9653a), [0, 0.58, 0], [0.43, 0.1, 0.43]);
  part(group, tube, paint(0x5a3a22), [0, 0.63, 0], [0.38, 0.03, 0.38]);
  for (const side of [-1, 1]) {
    part(group, ball, paint(0xffffff), [side * 0.12, 0.42, 0.33], [0.075, 0.085, 0.05]);
    part(group, ball, paint(0x14202b), [side * 0.12, 0.41, 0.375], [0.035, 0.042, 0.02]);
  }
  part(group, ball, paint(0x7a3520), [0, 0.27, 0.32], [0.08, 0.025, 0.03]);
  const leaves = pivot(group, 0, 0.62, 0);
  const greens = [0x4c9a45, 0x65b85a, 0x3f8a4c].map(paint);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const out = 0.08 + (i / 11) * 0.2;
    const leaf = pivot(leaves, 0, 0, 0);
    leaf.rotation.set(Math.cos(a) * (0.15 + out * 1.9), 0, -Math.sin(a) * (0.15 + out * 1.9));
    part(leaf, ball, greens[i % 3]!, [0, 0.5, 0], [0.13, 0.42, 0.06]).rotation.y = a;
  }
  return {
    group: group.parent as THREE.Group,
    update(time: number) { leaves.rotation.z = Math.sin(time * 1.1) * 0.05; },
  };
}

/** What offices have on their walls, probably. */
function createDecor(): THREE.Group {
  const group = new THREE.Group();
  // Business is up. And down. It's measured in bananas.
  hang(group, [-2.5, 2.35, WALL_Z], 1.4, 0.95, 0, (g) => {
    g.fillStyle = '#fffdf5';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#59616e';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(16, 12);
    g.lineTo(16, 112);
    g.lineTo(118, 112);
    g.stroke();
    g.strokeStyle = '#e2463c';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.beginPath();
    for (const [x, y] of [[20, 90], [38, 58], [52, 78], [72, 30], [82, 96], [96, 44], [112, 18]] as const) g.lineTo(x, y);
    g.stroke();
    g.strokeStyle = '#ffcf2e';
    g.lineWidth = 8;
    g.lineCap = 'round';
    for (const x of [34, 64, 94]) {
      g.beginPath();
      g.arc(x, 98, 10, 0.3, Math.PI - 0.3);
      g.stroke();
    }
  }, 0x8d99a6);
  // A clock that's always nearly lunch, twice.
  const clock = pivot(group, -0.15, 2.4, WALL_Z + 0.03);
  part(clock, tube, paint(0x3a424d), [0, 0, 0], [0.4, 0.06, 0.4]).rotation.x = Math.PI / 2;
  part(clock, tube, paint(0xffffff), [0, 0, 0.02], [0.34, 0.06, 0.34]).rotation.x = Math.PI / 2;
  for (const [turn, long, color] of [[0.35, 0.24, 0x14202b], [-0.3, 0.17, 0x14202b], [2.4, 0.26, 0xe2463c]] as const) {
    const hand = pivot(clock, 0, 0, 0.06);
    hand.rotation.z = -turn;
    part(hand, box, paint(color), [0, long / 2, 0], [0.04, long, 0.02]);
  }
  // A poster to keep everyone's spirits up: a cat, asleep.
  hang(group, [5.3, 2.2, WALL_Z], 0.8, 1.1, -0.04, (g) => {
    g.fillStyle = '#2f62c9';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffcf5c';
    g.beginPath();
    g.ellipse(64, 66, 42, 20, 0, 0, Math.PI * 2);
    g.ellipse(34, 58, 18, 15, 0, 0, Math.PI * 2);
    g.moveTo(20, 50);
    g.lineTo(22, 34);
    g.lineTo(34, 45);
    g.lineTo(46, 34);
    g.lineTo(48, 50);
    g.fill();
    g.strokeStyle = '#3b2414';
    g.lineWidth = 3;
    for (const x of [27, 41]) {
      g.beginPath();
      g.arc(x, 57, 4, 0.2, Math.PI - 0.2);
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    g.font = '900 24px "Nunito Variable", sans-serif';
    g.textAlign = 'center';
    g.fillText('WORK!', 64, 112);
  }, 0xffffff);
  // The view, through blinds.
  hang(group, [-4.25, 2, WALL_Z], 1.05, 1.15, 0, (g) => {
    g.fillStyle = '#9fdcff';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#5f7fa8';
    for (const [x, h] of [[8, 60], [36, 84], [66, 48], [92, 72]] as const) g.fillRect(x, 128 - h, 24, h);
    g.fillStyle = '#fffdf5';
    for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 128, 6);
  }, 0xe2e7ec);
  return group;
}

export function createOffice() {
  const group = new THREE.Group();
  const shell = createShell({
    floor: carpet, floorWide: 6, floorDeep: 6, paper: neckties, back: ['#e9d8a6', '#dcc78c'], sides: ['#dcc992', '#cfb97c'], trim: 0x8a6a3c,
  });
  const machines = [createCopier(), createCooler(), createSwivel(), createPlant()];
  group.add(shell, createDecor());
  for (const m of machines) group.add(m.group);
  for (const id of ['cooler', 'swivel', 'plant'] as const) {
    const { x, z } = middleOf(places[id].box);
    const shade = createBlob(0.5);
    shade.position.set(x, 0.02, z);
    group.add(shade);
  }
  return {
    group,
    update(time: number) {
      for (const m of machines) m.update(time);
    },
  };
}
