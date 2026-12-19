import * as THREE from 'three';
import { createHoop, paint } from './models.ts';
import type { HoopModel } from './models.ts';
import { ARC, HALF_LENGTH, HALF_WIDTH, HOOP, RIM_Y } from './shared.ts';

/** The court by the beach: a wooden floor with its lines, two hoops, sand, sea, palms and sky. */

export const SKY = 0x8fd3ff;
const SAND = 0xf1d9a2;
const SEA = 0x2f9fd0;
/** The whole court, end to end; the game is played in the half near the live hoop. */
const COURT_LENGTH = HALF_LENGTH * 2;
/** Pixels per court unit in the floor picture. */
const PX = 24;
const APRON = 1.2;

function floorTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const w = Math.round((HALF_WIDTH * 2 + APRON * 2) * PX);
  const h = Math.round((COURT_LENGTH + APRON * 2) * PX);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  // Planks: bands of honey wood running the length of the court.
  for (let x = 0; x < w; x += 10) {
    const shade = 200 + Math.floor(Math.random() * 30);
    g.fillStyle = `rgb(${shade + 20},${shade - 40},${shade - 110})`;
    g.fillRect(x, 0, 10, h);
    g.fillStyle = 'rgba(80,40,10,0.18)';
    g.fillRect(x, 0, 1, h);
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = 'rgba(80,40,10,0.15)';
    g.fillRect(Math.floor(Math.random() * (w / 10)) * 10, Math.random() * h, 10, 1);
  }
  // Court units to pixels: x across, z along, with the live baseline at the top of the picture.
  const px = (x: number) => (x + HALF_WIDTH + APRON) * PX;
  const pz = (z: number) => (z + APRON) * PX;
  g.fillStyle = 'rgba(30,96,145,0.55)';
  g.fillRect(0, 0, w, APRON * PX);
  g.fillRect(0, h - APRON * PX, w, APRON * PX);
  g.fillRect(0, 0, APRON * PX, h);
  g.fillRect(w - APRON * PX, 0, APRON * PX, h);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.strokeRect(px(-HALF_WIDTH), pz(0), HALF_WIDTH * 2 * PX, COURT_LENGTH * PX);
  g.beginPath();
  g.moveTo(px(-HALF_WIDTH), pz(HALF_LENGTH));
  g.lineTo(px(HALF_WIDTH), pz(HALF_LENGTH));
  g.stroke();
  g.beginPath();
  g.arc(px(0), pz(HALF_LENGTH), 1.8 * PX, 0, Math.PI * 2);
  g.stroke();
  for (const end of [0, 1]) {
    const hz = end === 0 ? HOOP.z : COURT_LENGTH - HOOP.z;
    const dir = end === 0 ? 1 : -1;
    // The key, painted, and the free-throw circle.
    g.fillStyle = end === 0 ? 'rgba(232,68,58,0.35)' : 'rgba(30,96,145,0.35)';
    const keyTop = end === 0 ? 0 : COURT_LENGTH - 5.8;
    g.fillRect(px(-2.45), pz(keyTop), 4.9 * PX, 5.8 * PX);
    g.strokeRect(px(-2.45), pz(keyTop), 4.9 * PX, 5.8 * PX);
    g.beginPath();
    g.arc(px(0), pz(end === 0 ? 5.8 : COURT_LENGTH - 5.8), 1.8 * PX, 0, Math.PI * 2);
    g.stroke();
    // The three-point arc, as far as the baseline.
    const reach = Math.acos(-HOOP.z / ARC);
    g.beginPath();
    const start = dir > 0 ? Math.PI / 2 - reach : -Math.PI / 2 - reach;
    g.arc(px(0), pz(hz), ARC * PX, start, start + reach * 2);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function sandTexture(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#f1d9a2';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) {
    const l = 190 + Math.floor(Math.random() * 60);
    g.fillStyle = `rgba(${l},${l - 25},${l - 80},0.5)`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(20, 20);
  return t;
}

function palm(height: number, lean: number): THREE.Group {
  const group = new THREE.Group();
  const bark = paint(0x9a6b3f, 0.9);
  const leaf = paint(0x3d9a3a, 0.7);
  const segments = 6;
  let x = 0;
  let y = 0;
  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.16 - i * 0.012, 0.2 - i * 0.012, height / segments + 0.05, 7), bark);
    x += lean * (i / segments) * 0.35;
    y += height / segments;
    seg.position.set(x, y - height / segments / 2, 0);
    seg.rotation.z = -lean * 0.25;
    seg.castShadow = true;
    group.add(seg);
  }
  const leafShape = new THREE.ConeGeometry(0.35, 2.6, 4, 1);
  leafShape.translate(0, 1.3, 0);
  leafShape.scale(1, 1, 0.25);
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.Mesh(leafShape, leaf);
    frond.position.set(x, y, 0);
    frond.rotation.set(0, (i / 7) * Math.PI * 2, 1.15 + (i % 2) * 0.25);
    frond.castShadow = true;
    group.add(frond);
  }
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), paint(0x6b4423, 0.8));
    nut.position.set(x + Math.cos(i * 2.1) * 0.18, y - 0.15, Math.sin(i * 2.1) * 0.18);
    group.add(nut);
  }
  return group;
}

export interface World {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  /** The live hoop, whose net swings and rim rattles. */
  hoop: HoopModel;
  palms: THREE.Object3D[];
  /** The arc lit up while the ball needs clearing. */
  clearRing: THREE.Mesh;
  update(time: number): void;
}

export function createWorld(netDetail: number): World {
  const group = new THREE.Group();
  group.add(new THREE.HemisphereLight(0xdff4ff, 0xc9a46b, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(-8, 18, 10);
  sun.target.position.set(0, 0, 7);
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 50;
  sun.shadow.bias = -0.0008;
  group.add(sun, sun.target);

  const sand = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshLambertMaterial({ color: SAND, map: sandTexture() }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(10, -0.02, 14);
  sand.receiveShadow = true;
  group.add(sand);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: SEA }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(225, -0.01, 14);
  group.add(sea);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 160), new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.8 }));
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(25.5, 0, 14);
  group.add(foam);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_WIDTH * 2 + APRON * 2, COURT_LENGTH + APRON * 2),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.55 }),
  );
  // Laid flat, the picture's top (the live baseline's apron) is toward -z and its left toward -x.
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, COURT_LENGTH / 2);
  floor.receiveShadow = true;
  group.add(floor);

  const hoop = createHoop(RIM_Y, netDetail);
  hoop.group.position.set(HOOP.x, 0, HOOP.z);
  group.add(hoop.group);
  const far = createHoop(RIM_Y, Math.max(6, netDetail / 2));
  far.group.position.set(HOOP.x, 0, COURT_LENGTH - HOOP.z);
  far.group.rotation.y = Math.PI;
  group.add(far.group);

  // The clear line, lit up over the arc while a new team must take the ball out past it.
  const reach = Math.acos(-HOOP.z / ARC);
  const clearRing = new THREE.Mesh(
    new THREE.RingGeometry(ARC - 0.09, ARC + 0.09, 64, 1, -Math.PI / 2 - reach, reach * 2),
    new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  clearRing.rotation.x = -Math.PI / 2;
  clearRing.position.set(HOOP.x, 0.02, HOOP.z);
  clearRing.visible = false;
  group.add(clearRing);

  // Palms along the far side and the ends, in an order that spreads them out as more are shown.
  const spots: [number, number, number][] = [
    [11, 3, 0.5], [12, 18, -0.4], [-11, -4, 0.3], [11.5, 26, 0.6], [13, 10, -0.5], [-10, 31, -0.3],
    [14.5, 0, 0.2], [10.5, -5, -0.6], [13.5, 22, 0.4], [-13, 0, 0.5], [16, 14, -0.2], [12, 32, 0.3],
  ];
  const palms = spots.map(([x, z, lean], i) => {
    const p = palm(5.5 + (i % 3) * 0.9, lean);
    p.position.set(x, 0, z);
    p.rotation.y = i * 1.7;
    group.add(p);
    return p;
  });

  // A couple of beach umbrellas and a bench by the near side, for colour.
  const umbrella = (x: number, z: number, color: number) => {
    const u = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), paint(0xffffff, 0.5));
    pole.position.y = 1.2;
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.5, 10, 1, true), paint(color, 0.6));
    top.position.y = 2.4;
    top.castShadow = true;
    u.add(pole, top);
    u.position.set(x, 0, z);
    group.add(u);
  };
  umbrella(10, 6, 0xff5a5f);
  umbrella(10.5, 15, 0xffd23f);
  umbrella(9.5, 23, 0x4dd4ac);

  return {
    group, sun, hoop, palms, clearRing,
    update(time) {
      (foam.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(time * 0.8);
      foam.position.x = 25.5 + Math.sin(time * 0.8) * 0.6;
      for (const [i, p] of palms.entries()) p.rotation.z = Math.sin(time * 0.7 + i) * 0.02;
    },
  };
}
