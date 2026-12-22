import * as THREE from 'three';
import type { ItemKind } from './items.ts';
import { LURCH_LENGTH } from './physics.ts';
import { angleTo, clamp } from './purse.ts';
import { ITEM_RADIUS } from './tuning.ts';

/** The items, built from simple shapes, and the words that float over them. They go toward +z. */

type Vec = [number, number, number];

const ball = new THREE.SphereGeometry(1, 24, 18);

function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec = [1, 1, 1]): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

const matte = (color: number) => new THREE.MeshLambertMaterial({ color });
const shiny = (color: number, glow = 0x000000) => new THREE.MeshPhongMaterial({ color, emissive: glow, specular: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4).multiplyScalar(0.45), shininess: 50 });

export interface Pose {
  /** How far it's gone along the ground, in meters, which rolls or topples it. */
  gone: number;
  /** 0 is still and 1 is top speed. */
  pace: number;
  /** Seconds, for things that wobble. */
  time: number;
  /** Which way round the camera is (see view.ts). */
  turn: number;
}

interface Model {
  /** Turns to face the way it goes. */
  body: THREE.Group;
  /** `yaw` is which way it's going. */
  pose(p: Pose, yaw: number): void;
}

/** Two googly eyes, looking toward +z. */
function createEyes(parent: THREE.Object3D, at: Vec = [0, 0, 0]): THREE.Group {
  const eyes = new THREE.Group();
  eyes.position.set(...at);
  const [white, black] = [new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 }), matte(0x16121c)];
  for (const side of [-1, 1]) {
    part(eyes, ball, white, [side * 0.15, 0, 0], [0.15, 0.15, 0.13]);
    part(eyes, ball, black, [side * 0.14, 0.035, 0.085], [0.075, 0.085, 0.06]);
  }
  parent.add(eyes);
  return eyes;
}

/** How far a wheel's flat side can turn away from the camera, in radians. */
const WHEEL_TURN = 1;
/**
 * For things that roll on their edge. Rolling straight at the camera they'd be a thin line, so they're drawn
 * turned a bit, and leaning, to show their flat side. The function returned poses it, and says which side that is (1 is +x).
 */
function createWheel(body: THREE.Group) {
  body.rotation.order = 'YXZ';
  let side = 1;
  let shown: number | null = null;
  let last = 0;
  return (yaw: number, turn: number, time: number, lean: number) => {
    const facing = yaw - turn;
    if (-Math.sin(facing) * side < -0.25) side = -side;
    const flat = (-side * Math.PI) / 2;
    const want = flat + clamp(angleTo(flat, facing), -WHEEL_TURN, WHEEL_TURN) - facing;
    const share = 1 - Math.exp(-14 * clamp(time - last, 0, 0.1));
    last = time;
    shown = shown === null ? want : shown + angleTo(shown, want) * share;
    body.rotation.y = shown;
    body.rotation.z = side * lean;
    return side;
  };
}

/** A red and white swirly peppermint, a bit flat, that rolls. */
function createMint(): Model {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fffdf7';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#ee2f45';
  for (let i = -2; i < 9; i++) {
    g.beginPath();
    g.moveTo(i * 42.7, 0);
    g.lineTo(i * 42.7 + 21, 0);
    g.lineTo(i * 42.7 + 63, 64);
    g.lineTo(i * 42.7 + 42, 64);
    g.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const body = new THREE.Group();
  const roll = new THREE.Group();
  body.add(roll);
  // Its swirls meet at the sides, so it's like a wheel with stripes.
  const candy = part(roll, ball, new THREE.MeshPhongMaterial({ map, specular: 0x888888, shininess: 50 }), [0, 0, 0], [0.56, 0.4, 0.56]);
  candy.rotation.z = Math.PI / 2;
  const wheel = createWheel(body);
  const eyes = createEyes(body);
  return {
    body,
    pose({ gone, pace, time, turn }, yaw) {
      body.position.y = 0.52;
      roll.rotation.x = gone / 0.56;
      const side = wheel(yaw, turn, time, 0.75 - 0.35 * pace);
      eyes.position.set(side * 0.38, 0.14, 0);
      eyes.rotation.y = (side * Math.PI) / 2;
    },
  };
}

/** A big gold coin that rolls on its edge, and leans over when it slows down. */
function createCoin(): Model {
  const gold = shiny(0xffc21f, 0x3a2200);
  const dark = shiny(0xd98e0a, 0x241400);
  const body = new THREE.Group();
  const roll = new THREE.Group();
  body.add(roll);
  part(roll, new THREE.CylinderGeometry(0.6, 0.6, 0.15, 36), dark, [0, 0, 0]).rotation.z = Math.PI / 2;
  part(roll, new THREE.TorusGeometry(0.55, 0.075, 10, 36), gold, [0, 0, 0], [1, 1, 1.5]).rotation.y = Math.PI / 2;
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const [r, a] = [i % 2 ? 0.16 : 0.36, (i * Math.PI) / 5];
    if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else star.moveTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  part(roll, new THREE.ExtrudeGeometry(star, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11), gold, [0, 0, 0]).rotation.y = Math.PI / 2;
  const wheel = createWheel(body);
  const eyes = createEyes(body);
  return {
    body,
    pose({ gone, pace, time, turn }, yaw) {
      const lean = 0.95 - 0.55 * pace + Math.sin(time * 5) * 0.04 * (1 - pace);
      roll.rotation.x = gone / 0.6;
      const side = wheel(yaw, turn, time, lean);
      eyes.position.set(side * 0.14, 0.2, 0);
      eyes.rotation.y = (side * Math.PI) / 2;
      body.position.y = 0.6 * Math.cos(lean) + 0.08;
    },
  };
}

/** A fat pink button with four holes that slides along flat, turning slowly. */
function createButton(): Model {
  const face = new THREE.Shape().absarc(0, 0, 0.6, 0, Math.PI * 2);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    face.holes.push(new THREE.Path().absarc(x * 0.17, y * 0.17, 0.095, 0, Math.PI * 2, true));
  }
  const body = new THREE.Group();
  const spin = new THREE.Group();
  body.add(spin);
  const pink = shiny(0xff6fb5, 0x38051f);
  part(spin, new THREE.ExtrudeGeometry(face, { depth: 0.16, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 28 }), pink, [0, 0.06, 0]).rotation.x = -Math.PI / 2;
  part(spin, new THREE.TorusGeometry(0.53, 0.09, 10, 36), shiny(0xff96cc, 0x38051f), [0, 0.24, 0]).rotation.x = Math.PI / 2;
  // Dark behind the holes, so they show against anything.
  part(spin, new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20), matte(0x5a1038), [0, 0.05, 0]);
  createEyes(body, [0, 0.42, 0.3]);
  return {
    body,
    pose({ gone, pace }) {
      spin.rotation.y = gone * 0.7;
      body.rotation.x = -0.18 * pace;
      body.position.y = 0.04 + 0.08 * pace;
    },
  };
}

function createKey(metal: THREE.Material): THREE.Group {
  const key = new THREE.Group();
  part(key, new THREE.TorusGeometry(0.17, 0.065, 8, 20), metal, [0, -0.17, 0], [1, 1, 1.1]);
  part(key, new THREE.BoxGeometry(0.11, 0.55, 0.1), metal, [0, -0.58, 0]);
  part(key, new THREE.BoxGeometry(0.17, 0.09, 0.1), metal, [0.12, -0.8, 0]);
  part(key, new THREE.BoxGeometry(0.13, 0.09, 0.1), metal, [0.1, -0.64, 0]);
  return key;
}

/** A big ring of three keys that shuffles along, swinging. */
function createKeys(): Model {
  const body = new THREE.Group();
  const silver = shiny(0xd4dde8, 0x1c2430);
  const lean = new THREE.Group();
  body.add(lean);
  part(lean, new THREE.TorusGeometry(0.32, 0.05, 8, 28), silver, [0, 0.36, 0]);
  const keys = [silver, shiny(0xe0a63a, 0x2a1800), shiny(0x7fb6e8, 0x0c1c30)].map((metal, i) => {
    const key = createKey(metal);
    key.position.set((i - 1) * 0.16, 0.12, (i - 1) * 0.05);
    lean.add(key);
    return key;
  });
  lean.scale.setScalar(1.05);
  createEyes(body, [0, 1.25, -0.05]);
  return {
    body,
    pose({ gone, pace, turn }, yaw) {
      const swing = Math.sin(gone * 4.2);
      // Lying back, so the keys show from the side and from above.
      lean.rotation.x = 0.62;
      lean.position.set(0, 0.78 + Math.abs(swing) * 0.12 * pace, 0.1);
      body.rotation.y = facingCamera(yaw, turn) + swing * 0.3 * pace;
      keys.forEach((key, i) => { key.rotation.z = (i - 1) * 0.42 + Math.sin(gone * 4.2 - i) * 0.4 * pace; });
    },
  };
}

/** A lipstick that topples end over end. */
function createLipstick(): Model {
  const body = new THREE.Group();
  const flip = new THREE.Group();
  body.add(flip);
  const gold = shiny(0xffcf4a, 0x3a2600);
  part(flip, new THREE.CylinderGeometry(0.29, 0.29, 0.62, 24), shiny(0x3b2a5c, 0x0a0614), [0, -0.33, 0]);
  part(flip, new THREE.CylinderGeometry(0.235, 0.235, 0.32, 24), gold, [0, 0.1, 0]);
  part(flip, new THREE.CylinderGeometry(0.31, 0.31, 0.08, 24), gold, [0, -0.02, 0]);
  const pink = shiny(0xff3d8f, 0x40001c);
  part(flip, new THREE.CylinderGeometry(0.19, 0.19, 0.3, 24), pink, [0, 0.36, 0]);
  part(flip, ball, pink, [0, 0.5, 0], [0.19, 0.17, 0.19]);
  const eyes = createEyes(body);
  return {
    body,
    pose({ gone }) {
      // Quick as it falls, and slow as it stands up again, like its speed.
      const n = gone / LURCH_LENGTH;
      const turn = Math.PI * n - Math.sin(Math.PI * 2 * n) * 0.45;
      flip.rotation.x = turn;
      body.position.y = 0.3 + 0.36 * Math.abs(Math.cos(turn));
      // They ride on whichever part is on top.
      eyes.position.set(0, 0.36 + 0.3 * Math.abs(Math.cos(turn)), 0.1);
    },
  };
}

/** A stick of pink gum half out of its wrapper, that stretches and squashes along. */
function createGum(): Model {
  const body = new THREE.Group();
  const stick = part(body, new THREE.BoxGeometry(0.56, 0.2, 1.3, 1, 1, 14), matte(0xff8cc6), [0, 0.2, 0]);
  const spots = stick.geometry.getAttribute('position');
  for (let i = 0; i < spots.count; i++) spots.setY(i, spots.getY(i) + Math.sin(spots.getZ(i) * 14) * 0.035);
  stick.geometry.computeVertexNormals();
  part(body, new THREE.BoxGeometry(0.64, 0.28, 0.72), shiny(0x35c4b5, 0x04201c), [0, 0.2, -0.3]);
  part(body, new THREE.BoxGeometry(0.65, 0.285, 0.16), matte(0xffffff), [0, 0.2, -0.3]);
  // Torn foil round the top.
  part(body, new THREE.BoxGeometry(0.61, 0.25, 0.14), shiny(0xe9eef5, 0x222831), [0, 0.2, 0.1]);
  createEyes(body, [0, 0.44, 0.45]);
  return {
    body,
    pose({ gone, pace }) {
      const squash = Math.sin(gone * 4.5) * 0.2 * pace;
      body.scale.set(1 - squash * 0.4, 1 + Math.max(0, -squash) * 2.2, 1 + squash);
      body.position.y = 0.02 + Math.max(0, -squash) * 0.3;
      body.rotation.x = -0.12;
    },
  };
}

/** A paper texture, painted by `draw`. */
function paper(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** See-through plastic or glass. */
const glassy = (color: number, opacity: number, glow = 0x000000) =>
  new THREE.MeshPhongMaterial({ color, emissive: glow, transparent: true, opacity, specular: 0xffffff, shininess: 90, depthWrite: false });

/** Flat things are a thin line from the side, so they only turn a little away from the camera. This undoes the rest of `yaw`. */
const facingCamera = (yaw: number, turn: number) => Math.sin(yaw - turn) * 0.55 - (yaw - turn);

/** A squashy see-through pack with a tissue sticking out of the top. */
function createTissues(): Model {
  const body = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2c2c34, side: THREE.DoubleSide });
  part(body, new THREE.CapsuleGeometry(0.2, 0.5, 6, 14).rotateZ(Math.PI / 2), white, [0, 0.27, 0], [1, 0.9, 1.5]);
  const wrap = part(body, new THREE.CapsuleGeometry(0.27, 0.62, 8, 18).rotateZ(Math.PI / 2), glassy(0x54b8ff, 0.5), [0, 0.28, 0], [1, 0.95, 1.45]);
  wrap.renderOrder = 1;
  // The sticky flap, and crimped ends.
  part(body, new THREE.BoxGeometry(0.42, 0.03, 0.2), matte(0x1f7fd6), [0, 0.52, 0.2]).rotation.x = 0.35;
  for (const side of [-1, 1]) part(body, new THREE.BoxGeometry(0.1, 0.05, 0.62), shiny(0x2f8fe0), [side * 0.6, 0.28, 0]);
  const tuft = new THREE.Group();
  tuft.position.set(0, 0.5, -0.08);
  for (let i = 0; i < 3; i++) {
    const sheet = part(tuft, new THREE.ConeGeometry(0.24, 0.5, 5, 1, true), white, [(i - 1) * 0.13, 0.14, (i % 2) * 0.06]);
    sheet.rotation.set(Math.PI + (i - 1) * 0.12, i, (i - 1) * -0.4);
  }
  body.add(tuft);
  createEyes(body, [0, 0.42, 0.38]);
  return {
    body,
    pose({ gone, pace, time }) {
      const squash = Math.sin(gone * 5) * 0.12 * pace;
      body.scale.set(1.05 - squash * 0.5, 1.05 + squash, 1.05 - squash * 0.5);
      body.rotation.z = Math.sin(gone * 2.5) * 0.1 * pace;
      tuft.rotation.z = Math.sin(time * 3) * 0.1 + Math.sin(gone * 5) * 0.25 * pace;
    },
  };
}

/** A pink paper coupon, long out of date, that flutters along. */
function createCoupon(): Model {
  const map = paper(256, 192, (g) => {
    g.fillStyle = '#ff9ccb';
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = '#8c1450';
    g.lineWidth = 7;
    g.setLineDash([17, 11]);
    g.strokeRect(12, 12, 232, 168);
    g.fillStyle = '#8c1450';
    g.textAlign = 'center';
    g.font = '900 78px "Lilita One", sans-serif';
    g.fillText('25¢', 128, 98);
    g.font = '900 40px "Lilita One", sans-serif';
    g.fillText('OFF 1987', 128, 150);
  });
  const body = new THREE.Group();
  const lean = new THREE.Group();
  body.add(lean);
  const sheet = part(lean, new THREE.PlaneGeometry(1.3, 0.98, 10, 1), new THREE.MeshLambertMaterial({ map, emissive: 0x30101f, side: THREE.DoubleSide }), [0, 0, 0]);
  const spots = sheet.geometry.getAttribute('position');
  const eyes = createEyes(lean, [0, 0.46, 0.1]);
  return {
    body,
    pose({ gone, pace, time, turn }, yaw) {
      for (let i = 0; i < spots.count; i++) {
        const x = spots.getX(i);
        spots.setZ(i, 0.1 * Math.cos(x * 2.4) + Math.sin(x * 4 + gone * 3 + time * 1.5) * (0.035 + 0.08 * pace));
      }
      spots.needsUpdate = true;
      sheet.geometry.computeVertexNormals();
      // Leaning back, so it shows from the side and from above.
      lean.rotation.set(-0.85, 0, Math.sin(gone * 2.2) * 0.2 * pace);
      lean.position.set(0, 0.5 + Math.abs(Math.sin(gone * 2.2)) * 0.12 * pace, 0);
      eyes.rotation.x = 0.4;
      body.rotation.y = facingCamera(yaw, turn);
    },
  };
}

/** A see-through pink pen that glides along point first. */
function createPen(): Model {
  const body = new THREE.Group();
  const roll = new THREE.Group();
  body.add(roll);
  const pink = shiny(0xff4fa3, 0x3a0a20);
  const along = (radius: number, end: number, length: number) => new THREE.CylinderGeometry(end, radius, length, 6).rotateX(Math.PI / 2);
  part(roll, along(0.055, 0.055, 1.1), matte(0x3a22b0), [0, 0, -0.05]);
  part(roll, along(0.17, 0.17, 1.1), glassy(0xff8cc4, 0.5, 0x2a0818), [0, 0, -0.05]).renderOrder = 1;
  part(roll, along(0.17, 0.05, 0.3), shiny(0xffd25e, 0x3a2600), [0, 0, 0.64]);
  part(roll, ball, matte(0x3a22b0), [0, 0, 0.8], [0.05, 0.05, 0.05]);
  part(roll, along(0.185, 0.185, 0.22), pink, [0, 0, -0.64]);
  part(roll, new THREE.BoxGeometry(0.08, 0.05, 0.5), pink, [0, 0.21, -0.45]);
  createEyes(body, [0, 0.4, 0.22]);
  return {
    body,
    pose({ gone, pace, turn }, yaw) {
      roll.rotation.z = Math.sin(gone * 2) * 0.5;
      // Its point is up a bit, and it never points straight at the camera, where it would be a dot.
      const facing = yaw - turn;
      const end = Math.cos(facing);
      body.rotation.set(-0.16 - 0.12 * pace, end * Math.abs(end) * 0.5 * (Math.sin(facing) < 0 ? -1 : 1), 0, 'YXZ');
      body.position.y = 0.32;
    },
  };
}

/** A springy wire hairpin, with little blobs on the ends. */
function createHairpin(): Model {
  const body = new THREE.Group();
  const metal = shiny(0xa9b7cf, 0x232b3a);
  const wire: THREE.Vector3[] = [];
  // Down one side, round the bend, and back up the crinkled side.
  for (let i = 0; i <= 8; i++) wire.push(new THREE.Vector3(0.2 + i * 0.006, 0, 0.62 - i * 0.14));
  for (let i = 1; i < 8; i++) wire.push(new THREE.Vector3(Math.cos((i / 8) * Math.PI) * 0.25, 0, -0.5 - Math.sin((i / 8) * Math.PI) * 0.25));
  for (let i = 0; i <= 16; i++) wire.push(new THREE.Vector3(-0.25 + i * 0.004 + Math.sin(i * 1.6) * 0.055, 0, -0.5 + i * 0.07));
  part(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 110, 0.075, 8), metal, [0, 0, 0]);
  const tip = matte(0x2b2f45);
  part(body, ball, tip, [wire[0]!.x, 0, wire[0]!.z], [0.115, 0.115, 0.115]);
  part(body, ball, tip, [wire.at(-1)!.x, 0, wire.at(-1)!.z], [0.115, 0.115, 0.115]);
  createEyes(body, [0, 0.2, -0.42]);
  return {
    body,
    pose({ gone, pace }) {
      const n = gone / LURCH_LENGTH;
      const up = Math.sin(Math.PI * n) ** 2;
      body.position.y = 0.2 + 0.4 * up * Math.max(0.15, pace);
      body.rotation.x = -0.28 - Math.sin(Math.PI * 2 * n) * 0.35 * pace;
      body.scale.setScalar(1.12);
    },
  };
}

/** Round reading glasses that scuttle along on their arms, with eyes in the lenses. */
function createGlasses(): Model {
  const body = new THREE.Group();
  const lean = new THREE.Group();
  body.add(lean);
  const frame = shiny(0xe8a92c, 0x382000);
  const lens = glassy(0xc7f0ff, 0.4, 0x10303a);
  const [white, black] = [new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 }), matte(0x16121c)];
  const arms: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    part(lean, new THREE.TorusGeometry(0.3, 0.055, 10, 30), frame, [side * 0.36, 0, 0]);
    part(lean, new THREE.CircleGeometry(0.29, 28), lens, [side * 0.36, 0, 0.02]).renderOrder = 1;
    part(lean, ball, white, [side * 0.34, 0, -0.08], [0.21, 0.21, 0.08]);
    part(lean, ball, black, [side * 0.32, 0.03, -0.02], [0.1, 0.11, 0.05]);
    const arm = part(lean, new THREE.CapsuleGeometry(0.045, 0.75, 4, 8).rotateX(Math.PI / 2).translate(0, 0, -0.4), frame, [side * 0.68, 0.06, 0]);
    arms.push(arm);
  }
  part(lean, new THREE.TorusGeometry(0.09, 0.045, 8, 14, Math.PI), frame, [0, 0.02, 0]);
  return {
    body,
    pose({ gone, pace, turn }, yaw) {
      // Lying back, so the lenses show from the side and from above.
      lean.rotation.set(-0.8, 0, Math.sin(gone * 6) * 0.1 * pace);
      lean.position.set(0, 0.5 + Math.abs(Math.sin(gone * 6)) * 0.06 * pace, 0.12);
      arms.forEach((arm, i) => { arm.rotation.x = -0.35 + Math.sin(gone * 6 + i * Math.PI) * 0.35 * pace; });
      body.rotation.y = facingCamera(yaw, turn);
    },
  };
}

/** A round glass bottle of pink scent, with a squeezy bulb, that waddles. */
function createPerfume(): Model {
  const body = new THREE.Group();
  const gold = shiny(0xffcf4a, 0x3a2600);
  part(body, ball, new THREE.MeshPhongMaterial({ color: 0xb48bff, emissive: 0x2a1650, shininess: 60 }), [0, 0.4, 0], [0.37, 0.28, 0.32]);
  part(body, ball, glassy(0xe6dcff, 0.42, 0x221a33), [0, 0.45, 0], [0.5, 0.46, 0.43]).renderOrder = 1;
  part(body, new THREE.CylinderGeometry(0.3, 0.34, 0.08, 24), gold, [0, 0.05, 0]);
  part(body, new THREE.CylinderGeometry(0.13, 0.16, 0.18, 18), gold, [0, 0.95, 0]);
  part(body, new THREE.CylinderGeometry(0.04, 0.05, 0.2, 10).rotateX(Math.PI / 2), gold, [0, 1.02, 0.16]);
  const bulb = part(body, ball, matte(0x7a4fd8), [0.4, 1.02, -0.06], [0.2, 0.15, 0.15]);
  part(body, new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8).rotateZ(Math.PI / 2), gold, [0.2, 1.02, -0.03]);
  createEyes(body, [0, 0.62, 0.42]);
  return {
    body,
    pose({ gone, pace, time }) {
      body.rotation.z = Math.sin(gone * 4) * 0.2 * pace;
      body.position.y = 0.03 + Math.abs(Math.sin(gone * 4)) * 0.08 * pace;
      bulb.scale.x = 0.2 + Math.sin(time * 2.5) * 0.012;
    },
  };
}

const MAKE: Record<ItemKind, () => Model> = {
  mint: createMint, coin: createCoin, button: createButton, keys: createKeys, lipstick: createLipstick, gum: createGum,
  tissues: createTissues, coupon: createCoupon, pen: createPen, hairpin: createHairpin, glasses: createGlasses, perfume: createPerfume,
};

/** One item with googly eyes, that faces the way it's going. */
export function createItem(kind: ItemKind) {
  const group = new THREE.Group();
  const facing = new THREE.Group();
  const model = MAKE[kind]();
  facing.add(model.body);
  group.add(facing);
  return {
    group,
    pose(yaw: number, pose: Pose) {
      facing.rotation.y = yaw;
      model.pose(pose, yaw);
    },
  };
}
export type ItemModel = ReturnType<typeof createItem>;

/** A bright ring under each player in their color. Yours is bigger, with a white edge. */
export function createRing(color: string, isMe: boolean) {
  const group = new THREE.Group();
  const flat = (c: string, inner: number, outer: number, y: number) => {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    );
    mesh.position.y = y;
    mesh.renderOrder = 3;
    group.add(mesh);
  };
  if (isMe) flat('#ffffff', ITEM_RADIUS + 0.03, ITEM_RADIUS + 0.33, 0.05);
  flat(color, ITEM_RADIUS + 0.08, ITEM_RADIUS + (isMe ? 0.26 : 0.22), 0.06);
  return group;
}

/** A picture of each item, for the cards. Uses the game's own renderer before its first frame. */
export function drawPictures(renderer: THREE.WebGLRenderer, kinds: readonly ItemKind[]): Record<ItemKind, string> {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a0b8, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 5, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 30);
  camera.position.set(0, 3.4, 4);
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(192, 192, false);
  const pictures = {} as Record<ItemKind, string>;
  for (const kind of kinds) {
    const item = createItem(kind);
    item.pose(0.5, { gone: 0, pace: 0, time: 0, turn: 0 });
    scene.add(item.group);
    // Fill the picture, whatever shape the item is.
    const box = new THREE.Box3().setFromObject(item.group).getBoundingSphere(new THREE.Sphere());
    camera.lookAt(box.center);
    camera.fov = (2 * Math.asin((box.radius * 0.93) / camera.position.distanceTo(box.center)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    pictures[kind] = renderer.domElement.toDataURL();
    scene.remove(item.group);
    disposeAll(item.group);
  }
  renderer.setPixelRatio(ratio);
  return pictures;
}

/** Words that float over the ground and stay the same size on screen (see `sizeLabel`). */
export function createLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 44px "Nunito Variable", sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 36;
  canvas.height = 64;
  g.font = font;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#2a1024';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false }));
  label.userData.wide = canvas.width / canvas.height;
  label.renderOrder = 10;
  return label;
}

/** `tall` is a share of the screen's height, as three.js measures it: see `View.label` in view.ts. */
export function sizeLabel(label: THREE.Sprite, tall: number): void {
  label.scale.set(tall * (label.userData.wide as number), tall, 1);
}

export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    if (geometry !== ball) geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
  });
}
