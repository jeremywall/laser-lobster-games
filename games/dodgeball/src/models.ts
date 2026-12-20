import * as THREE from 'three';
import { BALL_RADIUS } from './ball.ts';
import type { Act } from './shared.ts';

/**
 * People, the ball, name labels and the "POW" star, built from simple shapes. Everything faces +z.
 * The people are Dodgeball's own copy of Bonk Royale's cartoon person (googly eyes, a big grin and
 * a silly hat), in gym kit.
 */

const ball = new THREE.SphereGeometry(1, 16, 12);
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const capsule = new THREE.CapsuleGeometry(1, 1, 4, 10);
const cube = new THREE.BoxGeometry(1, 1, 1);
const cone = new THREE.ConeGeometry(1, 1, 12);
const SHARED: THREE.BufferGeometry[] = [ball, rod, capsule, cube, cone];
type Vec = [number, number, number];
const along: Vec = [Math.PI / 2, 0, 0];

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Slightly glossy paint, shared between everything of the same colour. */
export function paint(color: THREE.ColorRepresentation, rough = 0.6, metal = 0, glow = 0): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHex()}/${rough}/${metal}/${glow}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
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
    if (mesh.geometry && !SHARED.includes(mesh.geometry)) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      if (![...materials.values()].includes(m as THREE.MeshStandardMaterial)) m.dispose();
    }
  });
}

export function disposeShared() {
  for (const g of SHARED) g.dispose();
  for (const m of materials.values()) m.dispose();
  materials.clear();
}

/** What a person is doing, for their pose. */
export type Mood = 'play' | 'bench' | 'cheer' | 'win' | 'lose';

export interface PersonModel {
  root: THREE.Group;
  /**
   * Set every frame. `run` is 0 standing to 1 flat out; `time` and `dt` are in seconds. `mood`
   * is how they feel: playing, sitting on the bench (cheering, or with `cheer`), or after a round.
   */
  pose(p: {
    run: number; act: Act; actT: number; ducking: boolean; dodgeDir: number; holding: boolean; mood: Mood; time: number; dt: number;
  }): void;
}

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];

/** A googly eye. Its pupil rolls around inside and settles at the bottom, like a real one. */
function googlyEye(head: THREE.Object3D, x: number) {
  const r = 0.052;
  const eye = pivot(head, x, 0.035, 0.118);
  part(eye, ball, paint(0xffffff, 0.15), [0, 0, 0], [r, r, r * 0.55]);
  part(eye, rod, paint(0xdddddd, 0.3), [0, 0, -0.01], [r * 1.08, 0.012, r * 1.08], along);
  const pupil = part(eye, ball, paint(0x111111, 0.2), [0, -r * 0.45, r * 0.42], [r * 0.5, r * 0.5, r * 0.2]);
  const at = new THREE.Vector2(0, -0.45);
  const speed = new THREE.Vector2();
  return (dt: number, shake: number) => {
    // Pulled down, slowed by friction, and knocked about by running, diving and getting hit.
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

/** A silly hat in the player's own colour, different for each player. Returns something to call every frame. */
function hat(head: THREE.Object3D, kind: number, trim: THREE.Material): (dt: number) => void {
  const white = paint(0xf6f3ea, 0.8);
  switch (kind % 6) {
    case 1: {
      // A propeller beanie.
      part(head, ball, trim, [0, 0.05, -0.01], [0.168, 0.14, 0.172]);
      part(head, cube, trim, [0, 0.02, 0.15], [0.22, 0.02, 0.1]);
      part(head, rod, paint(0x888888, 0.3, 0.8), [0, 0.22, 0], [0.012, 0.08, 0.012]);
      const spinner = pivot(head, 0, 0.26, 0);
      part(spinner, cube, paint(0xff3b3b, 0.5), [0.1, 0, 0], [0.2, 0.012, 0.05], [0.3, 0, 0]);
      part(spinner, cube, paint(0x3b8bff, 0.5), [-0.1, 0, 0], [0.2, 0.012, 0.05], [-0.3, 0, 0]);
      part(spinner, ball, paint(0xffd23f, 0.4), [0, 0, 0], [0.025, 0.025, 0.025]);
      return (dt) => { spinner.rotation.y += dt * 14; };
    }
    case 2: {
      // A party hat with spots and a pompom.
      part(head, cone, trim, [0, 0.33, -0.02], [0.13, 0.36, 0.13], [-0.12, 0, 0.1]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const y = 0.22 + (i % 2) * 0.1;
        const r = 0.105 - (y - 0.15) * 0.3;
        part(head, ball, white, [Math.cos(a) * r + 0.01, y, Math.sin(a) * r - 0.01], [0.018, 0.018, 0.018]);
      }
      part(head, ball, white, [0.035, 0.51, -0.05], [0.045, 0.045, 0.045]);
      return () => {};
    }
    case 3: {
      // A viking helmet with horns.
      part(head, ball, trim, [0, 0.06, -0.01], [0.175, 0.15, 0.18]);
      part(head, rod, paint(0xb8bcc2, 0.3, 0.8), [0, 0.01, 0], [0.178, 0.03, 0.183]);
      const horn = paint(0xf2e6c8, 0.5);
      for (const side of [-1, 1]) {
        part(head, cone, horn, [side * 0.19, 0.12, 0], [0.04, 0.12, 0.04], [0, 0, -side * 1.1]);
        part(head, cone, horn, [side * 0.245, 0.21, 0], [0.025, 0.1, 0.025], [0, 0, -side * 0.2]);
      }
      return () => {};
    }
    case 4: {
      // A cowboy hat.
      part(head, rod, trim, [0, 0.1, 0], [0.3, 0.015, 0.27]);
      part(head, rod, trim, [0, 0.18, 0], [0.13, 0.15, 0.12]);
      part(head, rod, paint(0x3a2a1c, 0.7), [0, 0.13, 0], [0.135, 0.03, 0.125]);
      return () => {};
    }
    case 5: {
      // A big puffy chef's hat.
      part(head, rod, trim, [0, 0.13, 0], [0.16, 0.1, 0.16]);
      for (const [x, z] of [[0.06, 0.05], [-0.07, 0.04], [0.0, -0.07], [0.0, 0.0]]) {
        part(head, ball, trim, [x!, 0.27, z!], [0.12, 0.1, 0.12]);
      }
      return () => {};
    }
    default: {
      // A sweatband and a backwards cap.
      part(head, ball, trim, [0, 0.06, -0.01], [0.165, 0.13, 0.17]);
      part(head, cube, trim, [0, 0.03, -0.17], [0.24, 0.025, 0.12]);
      part(head, rod, paint(0xffffff, 0.8), [0, 0.0, 0], [0.163, 0.035, 0.168]);
      return () => {};
    }
  }
}

/**
 * A cartoon person about 1.8 tall, in their team's gym kit (a T-shirt in Red or Blue, dark shorts)
 * with their own colour as the trim: a hat, a stripe across the shirt, wristbands and sock
 * stripes. `look` picks their skin and hat.
 */
export function createPerson(teamColor: string, trim: string, look: number): PersonModel {
  const root = new THREE.Group();
  const kit = paint(teamColor, 0.6);
  const mine = paint(trim, 0.45);
  const skin = paint(SKIN[look % SKIN.length]!, 0.6);
  const shorts = paint(0x26262e, 0.85);
  const shoe = paint(0xf4f4f4, 0.5);
  const sole = paint(0x222222, 0.8);

  // Everything, tipped for a dive and lowered for ducking and sitting.
  const whole = pivot(root, 0, 0, 0);

  const legs = [-1, 1].map((side) => {
    const hip = pivot(whole, side * 0.11, 0.9, 0);
    part(hip, capsule, skin, [0, -0.24, 0], [0.075, 0.2, 0.075]);
    const knee = pivot(hip, 0, -0.42, 0);
    part(knee, capsule, skin, [0, -0.2, 0], [0.065, 0.17, 0.065]);
    // A tube sock with a stripe of their colour, and a sneaker.
    part(knee, rod, paint(0xffffff, 0.8), [0, -0.3, 0], [0.07, 0.14, 0.07]);
    part(knee, rod, mine, [0, -0.27, 0], [0.072, 0.03, 0.072]);
    const ankle = pivot(knee, 0, -0.4, 0);
    part(ankle, cube, shoe, [0, -0.02, 0.05], [0.13, 0.09, 0.26]);
    part(ankle, cube, sole, [0, -0.065, 0.05], [0.14, 0.03, 0.28]);
    return { hip, knee, ankle };
  });

  // Leans from the hips.
  const torso = pivot(whole, 0, 0.9, 0);
  part(torso, capsule, shorts, [0, 0.0, 0], [0.21, 0.1, 0.15]);
  for (const side of [-1, 1]) part(torso, rod, shorts, [side * 0.11, -0.12, 0], [0.1, 0.18, 0.1]);
  // A T-shirt with a stripe of their colour across the chest.
  part(torso, capsule, kit, [0, 0.32, 0], [0.22, 0.2, 0.155]);
  part(torso, cube, mine, [0, 0.38, 0.15], [0.34, 0.05, 0.02]);
  part(torso, rod, kit, [0, 0.52, 0], [0.11, 0.03, 0.09]);
  part(torso, rod, skin, [0, 0.58, 0], [0.06, 0.1, 0.06]);

  const head = pivot(torso, 0, 0.72, 0);
  part(head, ball, skin, [0, 0, 0], [0.15, 0.17, 0.155]);
  part(head, ball, skin, [0, -0.025, 0.155], [0.03, 0.035, 0.03]);
  for (const side of [-1, 1]) part(head, ball, skin, [side * 0.15, 0, 0], [0.025, 0.045, 0.03]);
  // A big goofy grin.
  part(head, ball, paint(0x5a1f1f, 0.6), [0, -0.085, 0.12], [0.06, 0.022, 0.03]);
  const eyes = [googlyEye(head, -0.06), googlyEye(head, 0.06)];
  const hatTick = hat(head, look, mine);

  // Arms: each turns at its shoulder (forward and up, then out to the side) and bends at the elbow.
  const arms = [-1, 1].map((side) => {
    const shoulder = pivot(torso, side * 0.26, 0.48, 0);
    shoulder.rotation.order = 'YXZ';
    part(shoulder, ball, kit, [0, 0, 0], [0.085, 0.07, 0.085]);
    part(shoulder, capsule, skin, [0, -0.13, 0], [0.055, 0.1, 0.055]);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    part(elbow, capsule, skin, [0, -0.11, 0], [0.05, 0.09, 0.05]);
    part(elbow, rod, mine, [0, -0.19, 0], [0.058, 0.06, 0.058]);
    part(elbow, ball, skin, [0, -0.27, 0], [0.058, 0.064, 0.05]);
    return { shoulder, elbow, side };
  });
  // The right arm (on the -x side, facing +z) throws and carries the ball.
  const [right, left] = arms as [typeof arms[0], typeof arms[0]];

  let phase = 0;
  return {
    root,
    pose({ run, act, actT, ducking, dodgeDir, holding, mood, time, dt }) {
      phase += dt * (4 + run * 9);
      const u = (s: number) => Math.min(1, actT / s);
      const ease = (k: number) => k * k * (3 - 2 * k);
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
      const crouch = (k: number) => k * 0.11;

      // Running: legs and arms swinging opposite, with a bob.
      legs.forEach((l, i) => {
        const p = phase + (i ? Math.PI : 0);
        leg(l, Math.sin(p) * 0.8 * run, run * (0.25 + 0.9 * Math.max(0, -Math.cos(p))) + 0.12);
      });
      arms.forEach((a, i) => {
        const p = phase + (i ? 0 : Math.PI);
        arm(a, Math.sin(p) * 0.6 * run + 0.1, 0.12, 0.3 + run * 0.9);
      });
      whole.position.set(0, Math.abs(Math.cos(phase)) * 0.06 * run - crouch(0.12 + run * 0.3), 0);
      whole.rotation.set(0, 0, 0);
      torso.rotation.set(run * 0.15, 0, Math.sin(phase) * 0.04 * run);
      head.rotation.set(-run * 0.1, 0, 0);
      let shake = run * 0.8;
      // Carrying a ball: low at the right side (where the server counts it, for blocking).
      if (holding) arm(right, 0.25, 0.55, 0.5);

      switch (act) {
        case 'charge': {
          // Winding up: the ball cocked back behind the head, the other arm pointing the way, leaning back.
          const k = ease(u(0.25));
          arm(right, 2.2 + k * 0.6, 0.35, 1.5 * k + 0.4);
          arm(left, 1.4 * k, -0.1, 0.1);
          torso.rotation.set(-0.2 * k, 0.4 * k, 0);
          head.rotation.set(0, -0.3 * k, 0);
          leg(legs[0]!, -0.3 * k, 0.3);
          leg(legs[1]!, 0.4 * k, 0.2);
          break;
        }
        case 'throw': {
          // The arm whips over and down, with a big step and a lean into it.
          const k = ease(u(0.2));
          arm(right, 2.8 - k * 2.0, 0.2, 0.9 * (1 - k)) ;
          arm(left, 0.6, 0.4, 0.4);
          torso.rotation.set(0.35 * k, -0.35 * k, 0);
          leg(legs[1]!, 0.6 * k, 0.3);
          leg(legs[0]!, -0.4 * k, 0.5);
          shake = 2;
          break;
        }
        case 'catch':
          // Both hands out in front, ready.
          for (const a of arms) arm(a, 1.35, -0.35, 0.5);
          torso.rotation.set(0.1, 0, 0);
          whole.position.y -= crouch(0.4);
          legs.forEach((l) => leg(l, 0.25, 0.5));
          break;
        case 'fumble':
          // Missed it: arms flung wide, wobbling.
          for (const a of arms) arm(a, 1.0, 0.9 + 0.2 * Math.sin(time * 20), 0.2);
          torso.rotation.set(-0.1, 0, 0.1 * Math.sin(time * 15));
          shake = 3;
          break;
        case 'caught': {
          // Hugging the ball to the chest, knocked back a little.
          const k = 1 - u(0.35);
          for (const a of arms) arm(a, 0.9, -0.55, 1.8);
          torso.rotation.set(-0.25 * k, 0, 0);
          shake = 2;
          break;
        }
        case 'dodge': {
          // A dive sideways: tipped over toward the way they go, arms out, legs trailing.
          const k = Math.sin(Math.PI * u(0.4));
          whole.rotation.z = -dodgeDir * 1.2 * k;
          whole.position.y = -0.2 * k;
          whole.position.x = 0;
          for (const a of arms) arm(a, 2.4, 0.5, 0.2);
          legs.forEach((l, i) => leg(l, i ? 0.3 : -0.2, 0.4));
          shake = 4;
          break;
        }
        default:
      }
      if (ducking && act !== 'dodge') {
        // Ducking: squatting low with the hands over the head.
        legs.forEach((l) => leg(l, 1.3, 2.0));
        whole.position.y = -crouch(2.0 + 1.0);
        torso.rotation.set(0.5, 0, 0);
        if (act !== 'charge') {
          for (const a of arms) arm(a, 2.7, -0.5, 1.9);
          if (holding) arm(right, 0.5, 0.6, 1.0);
        }
        head.rotation.set(0.3, 0, 0);
      }

      if (mood === 'bench' || mood === 'cheer') {
        // Sitting on the bench: thighs forward, shins down; cheering, both arms wave overhead.
        legs.forEach((l) => leg(l, 1.5, 1.5, 0));
        whole.position.y = -0.42;
        torso.rotation.set(-0.05, 0, 0);
        if (mood === 'cheer') {
          arms.forEach((a, i) => arm(a, 2.6 + 0.35 * Math.sin(time * 9 + i * Math.PI), 0.45, 0.4));
          whole.position.y += Math.abs(Math.sin(time * 9)) * 0.05;
          shake = 2;
        } else {
          arms.forEach((a, i) => arm(a, 0.7 + 0.15 * Math.sin(time * 2 + i), 0.15, 1.2));
          shake = 0.2;
        }
        head.rotation.set(-0.1, 0, 0.1 * Math.sin(time * 1.3));
      } else if (mood === 'win') {
        // Won: bouncing on the spot with both fists pumping in the air.
        const beat = Math.abs(Math.sin(time * 6));
        whole.position.y = beat * 0.16;
        whole.rotation.set(0, 0, 0);
        legs.forEach((l) => leg(l, 0.2 * (1 - beat), 0.4 * (1 - beat), 0.3 * beat));
        arms.forEach((a, i) => arm(a, 2.6 + 0.3 * Math.sin(time * 6 + i * Math.PI), 0.35, 0.5));
        torso.rotation.set(-0.1, 0, 0);
        head.rotation.set(-0.3, 0, 0.15 * Math.sin(time * 3));
        shake = 2;
      } else if (mood === 'lose') {
        // Lost: bent over with hands on the knees, head down.
        legs.forEach((l) => leg(l, 0.35, 0.55));
        whole.position.y = -crouch(0.55);
        whole.rotation.set(0, 0, 0);
        torso.rotation.set(0.75, 0, 0);
        for (const a of arms) arm(a, 0.75, 0.12, 0.1);
        head.rotation.set(0.25, 0, 0);
        shake = 0;
      }

      for (const eye of eyes) eye(dt, shake);
      hatTick(dt);
    },
  };
}

/** A canvas picture, or a blank one in the tests. */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A bouncy red rubber dodgeball with a pebbly grip and a seam. */
export function createBall(): THREE.Mesh {
  const map = canvasTexture(128, 64, (g) => {
    g.fillStyle = '#d8262b';
    g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,10,15' : '255,120,120'},${Math.random() * 0.25})`;
      g.fillRect(Math.random() * 128, Math.random() * 64, 1.5, 1.5);
    }
    g.strokeStyle = 'rgba(90,0,8,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 32);
    g.lineTo(128, 32);
    g.stroke();
  });
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 20, 14),
    new THREE.MeshStandardMaterial({ map, roughness: 0.45, emissive: new THREE.Color(0x400000), emissiveIntensity: 0 }),
  );
  mesh.castShadow = true;
  return mesh;
}

/** A cartoon "POW!" star, for hits: a flat sprite that always faces the camera. */
export function createPow(): THREE.Sprite {
  const map = canvasTexture(256, 256, (g) => {
    g.translate(128, 128);
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const r = i % 2 ? 70 + (i % 4) * 6 : 124;
      const a = (i / 24) * Math.PI * 2;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = '#ffe14d';
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = '#e8443a';
    g.stroke();
    g.rotate(-0.15);
    g.font = '900 78px "Lilita One", "Nunito Variable", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.strokeStyle = '#04182a';
    g.strokeText('POW!', 0, 6);
    g.fillStyle = '#ffffff';
    g.fillText('POW!', 0, 6);
  });
  // A touch brighter than white, so it glows with bloom on.
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
  sprite.renderOrder = 6;
  sprite.visible = false;
  return sprite;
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
  label.scale.set((0.03 * canvas.width) / canvas.height, 0.03, 1);
  label.renderOrder = 5;
  return label;
}
