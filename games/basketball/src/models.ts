import * as THREE from 'three';
import type { Act } from './shared.ts';
import { BALL_RADIUS, RIM_RADIUS } from './shared.ts';

/** People, the ball and the hoops, built from simple shapes. Everything faces +z. */

const ball = new THREE.SphereGeometry(1, 16, 12);
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const capsule = new THREE.CapsuleGeometry(1, 1, 4, 10);
const cube = new THREE.BoxGeometry(1, 1, 1);
const fireCone = new THREE.ConeGeometry(0.09, 0.32, 8);
const flameTurn = new THREE.Quaternion();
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
    if (mesh.geometry && ![ball, rod, capsule, cube, fireCone].includes(mesh.geometry as never)) mesh.geometry.dispose();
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
  cube.dispose();
  fireCone.dispose();
  for (const m of materials.values()) m.dispose();
  materials.clear();
}

export interface PersonModel {
  root: THREE.Group;
  /** Where the ball sits when held, in the person's own space. It moves with the pose: by the dribbling hand, or at the chest. */
  hands: THREE.Object3D;
  /**
   * Set every frame. `run` is 0 standing to 1 flat out (more when sprinting); `time` is in
   * seconds; `mood` is 1 cheering a win, -1 down after a loss, 0 while playing.
   */
  pose(p: { run: number; act: Act; actT: number; time: number; holding: boolean; fire: boolean; mood: number; dt: number }): void;
}

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];
const HAIR = [0x2a1a10, 0x111111, 0x6b3a1e, 0xd8b04a, 0x3b2416, 0xa0461d];

/** A googly eye. Its pupil rolls around inside and settles at the bottom, like a real one. */
function googlyEye(head: THREE.Object3D, x: number) {
  const r = 0.05;
  const eye = pivot(head, x, 0.035, 0.12);
  part(eye, ball, paint(0xffffff, 0.15), [0, 0, 0], [r, r, r * 0.55]);
  const pupil = part(eye, ball, paint(0x111111, 0.2), [0, -r * 0.45, r * 0.42], [r * 0.5, r * 0.5, r * 0.2]);
  const at = new THREE.Vector2(0, -0.45);
  const speed = new THREE.Vector2();
  return (dt: number, shake: number) => {
    // Pulled down, slowed by friction, and knocked about by running and jumping.
    speed.y -= 9 * dt;
    speed.x += (Math.random() - 0.5) * shake * dt * 60;
    speed.y += (Math.random() - 0.45) * shake * dt * 60;
    speed.multiplyScalar(Math.exp(-3 * dt));
    at.addScaledVector(speed, dt);
    if (at.length() > 0.55) {
      at.setLength(0.55);
      // Bounce off the rim, losing most of the speed.
      const out = at.clone().normalize();
      speed.addScaledVector(out, -1.6 * speed.dot(out));
    }
    pupil.position.set(at.x * r, at.y * r, r * 0.42);
  };
}

/** A hairdo, different for each person, under a headband in their own colour. */
function hair(head: THREE.Object3D, look: number, trim: THREE.Material) {
  const h = paint(HAIR[look % HAIR.length]!, 0.85);
  switch (look % 5) {
    case 1:
      // A big round afro.
      part(head, ball, h, [0, 0.08, -0.03], [0.22, 0.2, 0.21]);
      break;
    case 2:
      // A ponytail.
      part(head, ball, h, [0, 0.05, -0.02], [0.158, 0.15, 0.16]);
      part(head, capsule, h, [0, -0.02, -0.2], [0.045, 0.1, 0.045], [0.5, 0, 0]);
      break;
    case 3:
      // A bun on top.
      part(head, ball, h, [0, 0.05, -0.02], [0.158, 0.15, 0.16]);
      part(head, ball, h, [0, 0.19, -0.04], [0.07, 0.065, 0.07]);
      break;
    case 4:
      // A buzz cut.
      part(head, ball, h, [0, 0.035, -0.015], [0.153, 0.15, 0.158]);
      break;
    default:
      // Short and spiky.
      part(head, ball, h, [0, 0.05, -0.02], [0.158, 0.15, 0.16]);
      for (const [x, z] of [[-0.06, 0.04], [0.05, 0.05], [0, -0.04]]) part(head, ball, h, [x!, 0.15, z!], [0.05, 0.05, 0.05]);
  }
  part(head, rod, trim, [0, 0.06, 0], [0.165, 0.04, 0.17]);
}

/**
 * A cartoon person about 1.8 tall, in their team's kit (jersey, shorts) with their own colour as
 * the trim: the jersey's collar, chest stripe and number, the shorts' stripes, a headband,
 * wristbands and the shoes' stripes, so you can tell people apart. `look` picks the skin and hair.
 */
export function createPerson(teamColor: string, trim: string, look: number): PersonModel {
  const root = new THREE.Group();
  const kit = paint(teamColor, 0.55);
  const mine = paint(trim, 0.45);
  const skin = paint(SKIN[look % SKIN.length]!, 0.6);
  const shoe = paint(0xf4f4f4, 0.5);
  const sole = paint(0x222222, 0.8);

  // Everything, turned for the spin move and lifted for hops and crouches.
  const whole = pivot(root, 0, 0, 0);

  const legs = [-1, 1].map((side) => {
    const hip = pivot(whole, side * 0.11, 0.9, 0);
    part(hip, capsule, skin, [0, -0.24, 0], [0.075, 0.2, 0.075]);
    const knee = pivot(hip, 0, -0.42, 0);
    part(knee, capsule, skin, [0, -0.2, 0], [0.065, 0.17, 0.065]);
    // A sock and a sneaker with a stripe of their colour.
    part(knee, rod, paint(0xffffff, 0.8), [0, -0.32, 0], [0.07, 0.1, 0.07]);
    const ankle = pivot(knee, 0, -0.4, 0);
    part(ankle, cube, shoe, [0, -0.02, 0.05], [0.13, 0.09, 0.26]);
    part(ankle, cube, sole, [0, -0.065, 0.05], [0.14, 0.03, 0.28]);
    part(ankle, cube, mine, [side * 0.066, -0.015, 0.05], [0.01, 0.035, 0.16]);
    return { hip, knee, ankle, side };
  });

  // Leans from the hips.
  const torso = pivot(whole, 0, 0.9, 0);
  // Baggy shorts with a stripe down each side.
  part(torso, capsule, kit, [0, 0.0, 0], [0.21, 0.1, 0.15]);
  for (const side of [-1, 1]) {
    part(torso, rod, kit, [side * 0.11, -0.14, 0], [0.1, 0.2, 0.1]);
    part(torso, cube, mine, [side * 0.205, -0.1, 0], [0.012, 0.28, 0.05]);
  }
  // A sleeveless jersey: trim at the collar and arm holes, a stripe and a big number on the front.
  part(torso, capsule, kit, [0, 0.32, 0], [0.21, 0.2, 0.15]);
  part(torso, rod, mine, [0, 0.52, 0], [0.11, 0.03, 0.09]);
  part(torso, cube, mine, [0, 0.43, 0.145], [0.3, 0.035, 0.02]);
  part(torso, cube, mine, [0, 0.28, 0.15], [0.03, 0.16, 0.02]);
  part(torso, cube, mine, [0, 0.355, 0.15], [0.07, 0.025, 0.02]);
  part(torso, cube, mine, [0, 0.205, 0.15], [0.08, 0.025, 0.02]);
  part(torso, rod, skin, [0, 0.58, 0], [0.06, 0.1, 0.06]);

  const head = pivot(torso, 0, 0.72, 0);
  part(head, ball, skin, [0, 0, 0], [0.15, 0.17, 0.155]);
  part(head, ball, skin, [0, -0.025, 0.155], [0.03, 0.035, 0.03]);
  for (const side of [-1, 1]) part(head, ball, skin, [side * 0.15, 0, 0], [0.025, 0.045, 0.03]);
  // A big goofy grin.
  part(head, ball, paint(0x5a1f1f, 0.6), [0, -0.085, 0.12], [0.06, 0.022, 0.03]);
  const eyes = [googlyEye(head, -0.06), googlyEye(head, 0.06)];
  hair(head, look, mine);

  // Arms: each turns at its shoulder (toward where it points, then up and down) and bends at the elbow.
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa21f, transparent: true, opacity: 0.85, depthWrite: false });
  const fireCore = new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0.9, depthWrite: false });
  const arms = [-1, 1].map((side) => {
    const shoulder = pivot(torso, side * 0.25, 0.48, 0);
    shoulder.rotation.order = 'YXZ';
    part(shoulder, ball, kit, [0, 0, 0], [0.08, 0.06, 0.08]);
    part(shoulder, capsule, skin, [0, -0.13, 0], [0.055, 0.1, 0.055]);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    part(elbow, capsule, skin, [0, -0.11, 0], [0.05, 0.09, 0.05]);
    part(elbow, rod, mine, [0, -0.19, 0], [0.058, 0.06, 0.058]);
    const hand = pivot(elbow, 0, -0.27, 0);
    part(hand, ball, skin, [0, 0, 0], [0.058, 0.064, 0.05]);
    // Flames for being on fire, on the hands.
    const flame = new THREE.Group();
    const f = new THREE.Mesh(fireCone, fireMat);
    f.position.set(0, 0.06, 0);
    const core = new THREE.Mesh(fireCone, fireCore);
    core.scale.setScalar(0.5);
    core.position.set(0, 0.01, 0);
    flame.add(f, core);
    flame.visible = false;
    hand.add(flame);
    return { shoulder, elbow, hand, flame, side };
  });
  // Its right hand (on the -x side, facing +z) dribbles and steals; the other guards.
  const [right, left] = arms as [typeof arms[0], typeof arms[0]];
  const hands = pivot(whole, 0, 1.15, 0.38);

  let phase = 0;
  return {
    root,
    hands,
    pose({ run, act, actT, time, holding, fire, mood, dt }) {
      phase += dt * (4 + run * 9);
      const u = (s: number) => Math.min(1, actT / s);
      const ease = (k: number) => k * k * (3 - 2 * k);
      const sprint = Math.max(0, Math.min(1, (run - 1) / 0.3));
      // Arms: forward/up (`up`, 0 hanging, π straight up), out to the side (`out`), swung round (`swing`), elbow bend.
      const arm = (a: typeof right, up: number, out: number, bend: number, swing = 0) => {
        a.shoulder.rotation.set(-up, swing * a.side, out * a.side);
        a.elbow.rotation.x = -bend;
      };
      // Legs: forward swing at the hip (negative is back), knee bend, foot tip.
      const leg = (l: typeof legs[0], hip: number, knee: number, foot = 0) => {
        l.hip.rotation.set(-hip, 0, 0);
        l.knee.rotation.x = knee;
        l.ankle.rotation.x = foot + (hip - knee) * 0.6;
      };
      // Bending the knees lowers everyone by about this much a radian.
      const crouch = (k: number) => k * 0.11;

      // Running: legs and arms swinging opposite, a bob, and leaning in harder to sprint.
      legs.forEach((l, i) => {
        const p = phase + (i ? Math.PI : 0);
        leg(l, Math.sin(p) * 0.8 * run, run * (0.25 + 0.9 * Math.max(0, -Math.cos(p))) + 0.08);
      });
      arms.forEach((a, i) => {
        const p = phase + (i ? 0 : Math.PI);
        arm(a, Math.sin(p) * (0.5 + 0.4 * sprint) * run + 0.1, 0.12, 0.3 + run * (0.9 + 0.3 * sprint));
      });
      whole.position.y = Math.abs(Math.cos(phase)) * 0.06 * run - crouch(0.08 + run * 0.3);
      whole.rotation.y = 0;
      torso.rotation.set(run * 0.12 + sprint * 0.22, 0, Math.sin(phase) * 0.04 * run);
      head.rotation.set(-run * 0.1 - sprint * 0.18, 0, 0);
      hands.position.set(0, 1.15, 0.38);
      let shake = run * 0.8;

      if (holding && act === 'none') {
        // Dribbling with the right hand, low and to the side, its hand following the ball up and
        // down; the other arm out to guard it.
        const bounce = Math.abs(Math.sin(time * 7));
        arm(right, 0.35 + bounce * 0.3, 0.15, 0.4 + bounce * 0.5);
        arm(left, 0.9, 0.5, 0.5);
        torso.rotation.x += 0.15;
        whole.position.y -= crouch(0.4);
        legs.forEach((l) => { l.knee.rotation.x += 0.4; l.hip.rotation.x -= 0.2; });
        hands.position.set(-0.3, 0.85, 0.42);
      }
      switch (act) {
        case 'windup': {
          // Sinking into the knees as the meter fills, the ball up over the forehead.
          const k = Math.min(1, actT / 0.6);
          legs.forEach((l) => leg(l, 0.3 + k * 0.4, 0.5 + k * 0.8));
          whole.position.y = -crouch(0.5 + k * 0.8);
          torso.rotation.set(0.05, 0, 0);
          for (const a of arms) arm(a, 2.6, -0.13, 0.6);
          head.rotation.set(-0.25, 0, 0);
          break;
        }
        case 'shoot': {
          // Springing up out of the crouch, arms reaching up and the wrists flicking through.
          const k = ease(u(0.15));
          const hop = Math.sin(Math.PI * u(0.4)) * 0.14;
          legs.forEach((l) => leg(l, 0.7 * (1 - k), 1.3 * (1 - k) + 0.05, 0.4 * k));
          whole.position.y = -crouch(1.3 * (1 - k)) + hop;
          torso.rotation.set(0, 0, 0);
          for (const a of arms) arm(a, 2.6 + 0.2 * k, -0.13, 0.6 * (1 - k) + 0.25 * u(0.4));
          head.rotation.set(-0.3, 0, 0);
          break;
        }
        case 'dunk': {
          // Rising with the ball up high and one knee driving, then slamming it down through the rim.
          const k = u(0.6);
          const slam = ease(Math.max(0, Math.min(1, (k - 0.4) / 0.25)));
          leg(legs[0]!, 1.2 - slam * 0.6, 1.5 - slam * 0.6);
          leg(legs[1]!, -0.3, 0.7);
          torso.rotation.set(0.15 + slam * 0.3, 0, 0);
          for (const a of arms) arm(a, 3.0 - slam * 1.5, -0.1, 0.4 - slam * 0.3);
          head.rotation.set(-0.3 + slam * 0.3, 0, 0);
          whole.position.y = 0;
          shake = 2;
          break;
        }
        case 'jump':
          // Up to block: both arms reaching high and wide, knees tucked.
          for (const a of arms) arm(a, 3.0, 0.3, 0.05);
          legs.forEach((l) => leg(l, 0.4, 0.9, 0.3));
          torso.rotation.set(-0.05, 0, 0);
          head.rotation.set(-0.35, 0, 0);
          whole.position.y = 0;
          shake = 2;
          break;
        case 'pass': {
          // A chest pass: both hands punched out in front, with a step into it.
          const k = ease(u(0.2));
          for (const a of arms) arm(a, 1.1 + k * 0.45, -0.3, 1.6 - k * 1.5);
          leg(legs[0]!, 0.5 * k, 0.4);
          leg(legs[1]!, -0.3 * k, 0.3);
          torso.rotation.set(0.1 + k * 0.15, 0, 0);
          hands.position.set(0, 1.15, 0.3 + k * 0.25);
          break;
        }
        case 'steal': {
          // Low and lunging, the right hand swiping across from the side.
          const k = ease(u(0.3));
          arm(right, 1.5, 0, 0.15, 0.9 - k * 1.6);
          arm(left, 0.6, 0.4, 0.6, 0);
          leg(legs[0]!, 0.6, 0.9);
          leg(legs[1]!, -0.4, 0.5);
          torso.rotation.set(0.4, 0, 0);
          whole.position.y = -crouch(0.9);
          head.rotation.set(-0.3, 0, 0);
          break;
        }
        case 'spin':
          // A full turn on one foot, the ball tucked in at the chest.
          whole.rotation.y = ease(u(0.5)) * Math.PI * 2;
          for (const a of arms) arm(a, 0.7, -0.35, 1.7);
          leg(legs[1]!, 0.1, 0.3);
          leg(legs[0]!, 0.5, 1.2);
          torso.rotation.set(0.1, 0, 0);
          hands.position.set(0, 1.15, 0.3);
          shake = 3;
          break;
        default:
      }

      if (mood > 0) {
        // Won: bouncing on the spot with both fists pumping in the air.
        const beat = Math.abs(Math.sin(time * 6));
        whole.position.y = beat * 0.16;
        legs.forEach((l) => leg(l, 0.2 * (1 - beat), 0.4 * (1 - beat), 0.3 * beat));
        arms.forEach((a, i) => arm(a, 2.6 + 0.3 * Math.sin(time * 6 + i * Math.PI), 0.35, 0.5));
        torso.rotation.set(-0.1, 0, 0);
        head.rotation.set(-0.3, 0, 0.15 * Math.sin(time * 3));
        shake = 2;
      } else if (mood < 0) {
        // Lost: bent over with hands on the knees, head down.
        legs.forEach((l) => leg(l, 0.35, 0.55));
        whole.position.y = -crouch(0.55);
        torso.rotation.set(0.75, 0, 0);
        for (const a of arms) arm(a, 0.75, 0.12, 0.1);
        head.rotation.set(0.25, 0, 0);
        shake = 0;
      }

      for (const eye of eyes) eye(dt, shake);
      arms.forEach((a, i) => {
        a.flame.visible = fire;
        // The flames point up the way the world does, however the hand is turned.
        if (fire) {
          a.flame.scale.set(1, 0.8 + 0.35 * Math.sin(time * 23 + i), 1);
          a.hand.getWorldQuaternion(flameTurn).invert();
          a.flame.quaternion.copy(flameTurn);
        }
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

/** A name that floats over a person's head and stays the same size on screen. */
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
