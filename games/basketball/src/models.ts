import * as THREE from 'three';
import type { Act } from './shared.ts';
import { BALL_RADIUS, RIM_RADIUS } from './shared.ts';

/** Lobsters, the ball and the hoops, built from simple shapes. Everything faces +z. */

const ball = new THREE.SphereGeometry(1, 16, 12);
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const capsule = new THREE.CapsuleGeometry(1, 1, 4, 10);
type Vec = [number, number, number];

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Slightly glossy paint, shared between everything of the same colour. */
export function paint(color: THREE.ColorRepresentation, rough = 0.6, glow = 0): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHex()}/${rough}/${glow}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: rough });
    if (glow) {
      material.emissive = new THREE.Color(color);
      material.emissiveIntensity = glow;
    }
    materials.set(key, material);
  }
  return material;
}

function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec, turn: Vec = [0, 0, 0]): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

/** Frees everything an object uses on the graphics card, except the shared shapes and paints. */
export function disposeAll(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && ![ball, rod, capsule].includes(mesh.geometry as never)) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      if (![...materials.values()].includes(m as THREE.MeshStandardMaterial)) m.dispose();
    }
  });
}

export function disposeShared() {
  ball.dispose();
  rod.dispose();
  capsule.dispose();
  for (const m of materials.values()) m.dispose();
  materials.clear();
}

export interface LobsterModel {
  root: THREE.Group;
  /** Where the ball sits when held, in the lobster's own space. */
  hands: THREE.Object3D;
  /** Set every frame. `run` is 0 standing to 1 flat out; `time` is in seconds. */
  pose(p: { run: number; act: Act; actT: number; time: number; holding: boolean; fire: boolean; dt: number }): void;
}

/**
 * A lobster standing up on its tail end, about 1.5 tall: a shell in its team's colour and big
 * claws, headband and antennae in its own colour, so you can tell people apart.
 */
export function createLobster(teamColor: string, trim: string): LobsterModel {
  const root = new THREE.Group();
  const body = pivot(root, 0, 0, 0);
  const shell = paint(teamColor, 0.45);
  const dark = paint(new THREE.Color(teamColor).multiplyScalar(0.6), 0.55);
  const mine = paint(trim, 0.4);
  const white = paint(0xffffff, 0.3);
  const black = paint(0x111111, 0.3);

  // Tail fan behind, curled on the floor, then the body, a jersey band and the head.
  for (let i = 0; i < 3; i++) part(body, ball, dark, [0, 0.18 + i * 0.05, -0.28 - i * 0.14], [0.2 - i * 0.03, 0.08, 0.12]);
  part(body, ball, mine, [0, 0.14, -0.72], [0.26, 0.04, 0.14]);
  part(body, capsule, shell, [0, 0.82, 0], [0.27, 0.32, 0.23]);
  part(body, rod, mine, [0, 0.66, 0], [0.29, 0.08, 0.25]);
  for (const y of [0.78, 0.92, 1.04]) part(body, rod, dark, [0, y, -0.02], [0.275, 0.02, 0.235]);
  const head = pivot(body, 0, 1.28, 0.02);
  part(head, ball, shell, [0, 0, 0], [0.24, 0.22, 0.26]);
  part(head, rod, mine, [0, 0.07, 0], [0.245, 0.06, 0.265]);
  part(head, ball, dark, [0, -0.05, 0.22], [0.08, 0.06, 0.08]);
  for (const side of [-1, 1]) {
    part(head, rod, shell, [side * 0.09, 0.2, 0.12], [0.025, 0.16, 0.025], [0.3, 0, side * 0.2]);
    part(head, ball, white, [side * 0.11, 0.29, 0.15], [0.06, 0.06, 0.06]);
    part(head, ball, black, [side * 0.115, 0.3, 0.2], [0.028, 0.028, 0.028]);
    // Long antennae sweeping back.
    part(head, rod, mine, [side * 0.06, 0.32, -0.08], [0.012, 0.6, 0.012], [-0.9, 0, side * 0.25]);
  }

  // Legs: two to stand on, and little ones along the belly.
  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.12, 0.5, 0.02);
    part(leg, capsule, dark, [0, -0.22, 0], [0.07, 0.2, 0.07]);
    part(leg, ball, dark, [0, -0.46, 0.06], [0.09, 0.05, 0.14]);
    return leg;
  });
  for (const side of [-1, 1]) for (const y of [0.7, 0.82]) part(body, rod, dark, [side * 0.2, y, 0.16], [0.015, 0.16, 0.015], [0.6, 0, side * 0.6]);

  // Arms with big claws. The ball is held in front, between them.
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.3, 1.02, 0.05);
    part(arm, capsule, shell, [0, -0.04, 0.16], [0.06, 0.14, 0.06], [Math.PI / 2, 0, 0]);
    const claw = pivot(arm, 0, -0.02, 0.4);
    part(claw, ball, mine, [0, 0, 0.06], [0.13, 0.1, 0.17]);
    const pincer = pivot(claw, side * -0.04, 0.03, 0.14);
    part(pincer, ball, mine, [0, 0, 0.08], [0.05, 0.04, 0.12]);
    return { arm, claw, pincer, side };
  });
  const hands = pivot(body, 0, 0.95, 0.5);

  // Flames for being on fire, on the claws.
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa21f, transparent: true, opacity: 0.85, depthWrite: false });
  const fireCore = new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0.9, depthWrite: false });
  const cone = new THREE.ConeGeometry(0.12, 0.42, 8);
  const flames = arms.map((a) => {
    const f = new THREE.Mesh(cone, fireMat);
    f.position.set(0, 0.2, 0.06);
    const core = new THREE.Mesh(cone, fireCore);
    core.scale.setScalar(0.5);
    core.position.set(0, 0.12, 0.06);
    const holder = new THREE.Group();
    holder.add(f, core);
    holder.visible = false;
    a.claw.add(holder);
    return holder;
  });

  let phase = 0;
  return {
    root,
    hands,
    pose({ run, act, actT, time, holding, fire, dt }) {
      phase += dt * (4 + run * 9);
      const stride = Math.sin(phase) * 0.7 * run;
      legs[0]!.rotation.x = stride;
      legs[1]!.rotation.x = -stride;
      body.position.y = Math.abs(Math.cos(phase)) * 0.06 * run;
      body.rotation.x = run * 0.15;
      body.rotation.y = 0;
      head.rotation.x = -run * 0.1;
      const snap = 0.25 + 0.2 * Math.sin(time * 3);
      for (const a of arms) {
        a.arm.rotation.set(-0.2 - run * Math.sin(phase + (a.side > 0 ? 0 : Math.PI)) * 0.35, 0, 0);
        a.pincer.rotation.x = snap;
      }
      if (holding && act === 'none') {
        // Dribbling with one claw.
        arms[1]!.arm.rotation.x = 0.25 + Math.abs(Math.sin(time * 7)) * 0.4;
      }
      const u = (s: number) => Math.min(1, actT / s);
      switch (act) {
        case 'windup':
          for (const a of arms) a.arm.rotation.x = -2.5;
          body.rotation.x = -0.1;
          break;
        case 'shoot': {
          const k = u(0.4);
          for (const a of arms) a.arm.rotation.x = -2.5 + k * 1.3;
          break;
        }
        case 'dunk':
          for (const a of arms) a.arm.rotation.x = -2.9 + u(0.6) * 1.2;
          body.rotation.x = 0.3;
          break;
        case 'jump':
          for (const a of arms) {
            a.arm.rotation.x = -2.7;
            a.arm.rotation.z = a.side * 0.3;
          }
          break;
        case 'pass':
          for (const a of arms) a.arm.rotation.x = -1.4 + u(0.3) * 1.0;
          break;
        case 'steal':
          arms[1]!.arm.rotation.set(-0.6, Math.sin(u(0.3) * Math.PI) * -1.2, 0);
          arms[1]!.pincer.rotation.x = 0.6;
          break;
        case 'spin':
          body.rotation.y = u(0.5) * Math.PI * 2;
          break;
        default:
      }
      if (act !== 'jump') for (const a of arms) a.arm.rotation.z = 0;
      flames.forEach((f, i) => {
        f.visible = fire;
        if (fire) f.scale.set(1, 0.8 + 0.35 * Math.sin(time * 23 + i), 1);
      });
    },
  };
}

/** A canvas picture, or a blank one in the tests. */
function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** An orange ball with black seams. */
export function createBall(): THREE.Mesh {
  const map = canvasTexture(128, 64, (g) => {
    g.fillStyle = '#e8762c';
    g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(120,50,10,${Math.random() * 0.25})`;
      g.fillRect(Math.random() * 128, Math.random() * 64, 1.5, 1.5);
    }
    g.strokeStyle = '#2a160a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 32);
    g.lineTo(128, 32);
    g.moveTo(32, 0);
    g.lineTo(32, 64);
    g.moveTo(96, 0);
    g.lineTo(96, 64);
    g.stroke();
    g.beginPath();
    g.ellipse(64, 32, 18, 32, 0, 0, Math.PI * 2);
    g.stroke();
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 20, 14), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
  mesh.castShadow = true;
  return mesh;
}

export interface HoopModel {
  group: THREE.Group;
  /** Call each frame; `swish` is how hard the net is swinging, 0 to 1, and `rattle` the rim. */
  update(time: number, swish: number, rattle: number): void;
}

/**
 * A hoop on a pole behind the baseline, facing +z. Its rim's middle is the group's origin at
 * floor level, and the rim is `rimY` up.
 */
export function createHoop(rimY: number, netDetail: number): HoopModel {
  const group = new THREE.Group();
  const metal = paint(0x8b9199, 0.4);
  const orange = paint(0xff6a1a, 0.35, 0.15);
  part(group, rod, metal, [0, 1.95, -2.0], [0.09, 3.9, 0.09]);
  part(group, rod, metal, [0, 3.7, -1.2], [0.05, 1.6, 0.05], [Math.PI / 2, 0, 0]);
  const board = part(group, new THREE.BoxGeometry(1.8, 1.05, 0.05), paint(0xffffff, 0.25), [0, rimY + 0.4, -0.38], [1, 1, 1]);
  board.receiveShadow = true;
  const square = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshBasicMaterial({ color: 0xd8332b }));
  square.position.set(0, rimY + 0.22, -0.35);
  group.add(square);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.37), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  inner.position.set(0, rimY + 0.22, -0.349);
  group.add(inner);
  part(group, new THREE.BoxGeometry(0.06, 0.04, 0.2), orange, [0, rimY, -0.28], [1, 1, 1]);
  const rim = pivot(group, 0, rimY, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RIM_RADIUS, 0.018, 8, 28), orange);
  ring.rotation.x = Math.PI / 2;
  rim.add(ring);
  // The net: a tapering open tube of white string.
  const points = [new THREE.Vector2(RIM_RADIUS, 0), new THREE.Vector2(RIM_RADIUS * 0.8, -0.22), new THREE.Vector2(RIM_RADIUS * 0.6, -0.45)];
  const netGeometry = new THREE.LatheGeometry(points, netDetail);
  const net = new THREE.Mesh(netGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.85 }));
  rim.add(net);
  return {
    group,
    update(time, swish, rattle) {
      net.scale.y = 1 + swish * 0.35 * Math.abs(Math.sin(time * 18));
      net.rotation.x = swish * 0.25 * Math.sin(time * 11);
      net.rotation.z = swish * 0.2 * Math.sin(time * 9 + 1) + 0.03 * Math.sin(time * 1.3);
      rim.rotation.x = rattle * 0.12 * Math.sin(time * 40);
      rim.position.y = rimY - rattle * 0.05 * Math.abs(Math.sin(time * 30));
    },
  };
}

/** A name that floats over a lobster's head and stays the same size on screen. */
export function createLabel(text: string, color: string): THREE.Sprite {
  if (typeof document === 'undefined') return new THREE.Sprite();
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 40px "Nunito Variable", sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 32;
  canvas.height = 60;
  g.font = font;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 10;
  g.strokeStyle = '#04182a';
  g.strokeText(text, 16, 32);
  g.fillStyle = color;
  g.fillText(text, 16, 32);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, transparent: true }));
  label.scale.set((0.032 * canvas.width) / canvas.height, 0.032, 1);
  label.renderOrder = 5;
  return label;
}
