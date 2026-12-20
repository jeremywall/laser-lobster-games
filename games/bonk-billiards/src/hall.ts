import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CORNER_GAP, pockets, SIDE_GAP, TABLE_H, TABLE_W } from './physics.ts';

/**
 * The pool hall: a big green table with wooden rails and brass pockets, a lamp over it casting a
 * warm pool of light, and a dim room round it. The felt is at y = 0.
 */

/** The lamp's shadows, this many pixels across. */
export const SHADOW_SIZE = 2048;
/** How bright the lamp's bulbs are drawn: well past white, so they glow when the glow is on. */
export const BULB_GLOW = 6;
/** The cushions stand this tall and this deep. */
const CUSHION_HEIGHT = 0.5;
const CUSHION_DEPTH = 0.5;
/** The wooden rails round the cushions. */
const RAIL_WIDTH = 1.1;
/** The lamp hangs this high: above the whole-table view, so it never covers the table. */
const LAMP_HEIGHT = 11.5;

export interface Hall {
  group: THREE.Group;
  setShadows(on: boolean): void;
  /** The felt's woven texture, at this many pixels across, or flat green for 0. */
  setFelt(size: number): void;
  /** The room's reflections for the balls, or null. Made the first time it's asked for. */
  environment(on: boolean): THREE.Texture | null;
  setBloom(on: boolean): void;
  /** The pockets' size: 1, or bigger in Sudden Pockets. */
  setPocketScale(scale: number): void;
  /** Hides the lamp while the camera is above it, looking down past it. */
  update(cameraY: number): void;
  dispose(): void;
}

const HW = TABLE_W / 2;
const HH = TABLE_H / 2;

function material(color: THREE.ColorRepresentation, rough: number, metal = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

/** The felt: fine noise for the nap, a few faint marks of play, darker towards the cushions. */
function paintFelt(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size / 2;
  const g = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  const image = g.getImageData(0, 0, w, h);
  const d = image.data;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // The weave: tiny crossing threads, and noise.
      const weave = ((x + y) % 2 === 0 ? 6 : 0) + ((x * 3 + y) % 5 === 0 ? -5 : 0);
      const edge = Math.min(x / w, 1 - x / w, (y / h) * 2, (1 - y / h) * 2);
      const shade = 232 + weave + (random() - 0.5) * 34 - Math.max(0, 0.08 - edge) * 260;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, shade));
    }
  }
  g.putImageData(image, 0, 0);
  // Faint chalk smudges and the worn path down the middle.
  for (let k = 0; k < 14; k++) {
    const x = random() * w;
    const y = random() * h;
    const r = (0.02 + random() * 0.05) * w;
    const smudge = g.createRadialGradient(x, y, 0, x, y, r);
    smudge.addColorStop(0, 'rgba(255,255,255,0.10)');
    smudge.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = smudge;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function createHall(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Hall {
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(0x120d10);
  scene.fog = new THREE.Fog(0x120d10, 30, 70);

  // --- The room ---
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), material(0x2b1a12, 0.8));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3;
  floor.receiveShadow = true;
  group.add(floor);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(70, 20, 50), material(0x2a1c24, 0.95));
  walls.material.side = THREE.BackSide;
  walls.position.y = 7;
  group.add(walls);
  // A dado rail and some framed pictures, glimpsed in the gloom.
  const frame = material(0x8a6a3a, 0.5, 0.4);
  for (const [x, z, turn] of [[-12, -24.9, 0], [10, -24.9, 0], [-34.9, 0, Math.PI / 2], [34.9, -6, -Math.PI / 2]] as const) {
    const picture = new THREE.Group();
    picture.add(new THREE.Mesh(new THREE.BoxGeometry(5, 3.4, 0.15), frame));
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.8), material([0x3d6b8a, 0x8a4a3d, 0x4a7a4a, 0x7a6a3d][Math.abs(Math.round(x)) % 4]!, 0.9));
    canvas.position.z = 0.09;
    picture.add(canvas);
    picture.position.set(x, 4, z);
    picture.rotation.y = turn;
    group.add(picture);
  }

  // --- The table ---
  const wood = material(0x6b3a1e, 0.45);
  const darkWood = material(0x3d2010, 0.55);
  const brass = material(0xb8893a, 0.35, 0.85);
  const cushionMaterial = material(0x1f8a4c, 0.85);
  const feltMaterial = material(0x22a05a, 0.9);

  const felt = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_W + 1.2, TABLE_H + 1.2), feltMaterial);
  felt.rotation.x = -Math.PI / 2;
  felt.receiveShadow = true;
  group.add(felt);

  // The rails: four wooden pieces round the outside, with pearl sights along them.
  const outerW = TABLE_W + 2 * (CUSHION_DEPTH + RAIL_WIDTH);
  const outerH = TABLE_H + 2 * (CUSHION_DEPTH + RAIL_WIDTH);
  const railY = CUSHION_HEIGHT * 0.6;
  for (const s of [-1, 1]) {
    const long = new THREE.Mesh(new THREE.BoxGeometry(outerW, CUSHION_HEIGHT * 1.3, RAIL_WIDTH), wood);
    long.position.set(0, railY, s * (HH + CUSHION_DEPTH + RAIL_WIDTH / 2));
    const short = new THREE.Mesh(new THREE.BoxGeometry(RAIL_WIDTH, CUSHION_HEIGHT * 1.3, TABLE_H + 2 * CUSHION_DEPTH), wood);
    short.position.set(s * (HW + CUSHION_DEPTH + RAIL_WIDTH / 2), railY, 0);
    for (const m of [long, short]) {
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
  }
  const pearl = material(0xf4ecd8, 0.3);
  const sight = new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12);
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(sight, pearl);
      m.position.set(-HW + (i * TABLE_W) / 8, railY + CUSHION_HEIGHT * 0.66, s * (HH + CUSHION_DEPTH + RAIL_WIDTH / 2));
      group.add(m);
    }
  }
  for (let i = 1; i < 4; i++) {
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(sight, pearl);
      m.position.set(s * (HW + CUSHION_DEPTH + RAIL_WIDTH / 2), railY + CUSHION_HEIGHT * 0.66, -HH + (i * TABLE_H) / 4);
      group.add(m);
    }
  }
  // The body underneath, and its legs.
  const body = new THREE.Mesh(new THREE.BoxGeometry(outerW - 0.4, 1.4, outerH - 0.4), darkWood);
  // Its top a little under the felt, so the two never flicker through each other.
  body.position.y = -0.76;
  body.receiveShadow = true;
  group.add(body);
  const legShape = new THREE.CylinderGeometry(0.45, 0.35, 2.4, 14);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legShape, darkWood);
      leg.position.set(sx * (HW + 0.3), -2.2, sz * (HH + 0.3));
      group.add(leg);
    }
  }

  // The cushions and pockets, built again when the pockets grow.
  const pocketGroup = new THREE.Group();
  group.add(pocketGroup);
  const hole = new THREE.MeshBasicMaterial({ color: 0x050403 });
  function buildPockets(scale: number) {
    for (const child of [...pocketGroup.children]) {
      pocketGroup.remove(child);
      (child as THREE.Mesh).geometry.dispose();
    }
    const cg = CORNER_GAP * scale;
    const sg = SIDE_GAP * scale;
    const cushion = (x0: number, x1: number, z0: number, z1: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), CUSHION_HEIGHT, Math.abs(z1 - z0)), cushionMaterial);
      m.position.set((x0 + x1) / 2, CUSHION_HEIGHT / 2, (z0 + z1) / 2);
      m.castShadow = m.receiveShadow = true;
      pocketGroup.add(m);
    };
    for (const s of [-1, 1]) {
      // Long rails, either side of the middle pocket; short rails between the corners.
      cushion(-HW + cg, -sg, s * HH, s * (HH + CUSHION_DEPTH));
      cushion(sg, HW - cg, s * HH, s * (HH + CUSHION_DEPTH));
      cushion(s * HW, s * (HW + CUSHION_DEPTH), -HH + cg, HH - cg);
    }
    for (const p of pockets(scale)) {
      const r = p.r + 0.15;
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(r, 28), hole);
      mouth.rotation.x = -Math.PI / 2;
      mouth.position.set(p.x, 0.01, p.z);
      pocketGroup.add(mouth);
      // A brass rim round the mouth, flat on the felt.
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.05, 6, 28), brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(p.x, 0.02, p.z);
      pocketGroup.add(ring);
    }
  }
  buildPockets(1);

  // --- The lamp: a long green glass shade on chains, with three bulbs ---
  const lamp = new THREE.Group();
  lamp.position.y = LAMP_HEIGHT;
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d6b3a, roughness: 0.35, metalness: 0.2, emissive: 0x0c3a1c, emissiveIntensity: 0.6 });
  const shade = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 2.2), glass);
  lamp.add(shade);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.12, 2.5), brass);
  trim.position.y = -0.45;
  lamp.add(trim);
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: 0xfff1d0 });
  for (const x of [-4.5, 0, 4.5]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), bulbMaterial);
    bulb.position.set(x, -0.55, 0);
    lamp.add(bulb);
  }
  const chain = new THREE.CylinderGeometry(0.04, 0.04, 6, 6);
  for (const x of [-5.5, 5.5]) {
    const c = new THREE.Mesh(chain, brass);
    c.position.set(x, 3.2, 0);
    lamp.add(c);
  }
  group.add(lamp);

  // The light: a warm spot from the lamp covering the table, and a dim glow round the room.
  const spot = new THREE.SpotLight(0xffe6bf, 2.3, 0, 0.92, 0.5, 0);
  spot.position.set(0, LAMP_HEIGHT - 0.6, 0);
  spot.target.position.set(0, 0, 0);
  spot.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  spot.shadow.camera.near = 6;
  spot.shadow.camera.far = 18;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.02;
  group.add(spot, spot.target);
  const fill = new THREE.PointLight(0xffd9a0, 0.6, 0, 0);
  fill.position.set(0, 6, 0);
  group.add(fill);
  group.add(new THREE.HemisphereLight(0x6a5a70, 0x20140c, 0.55));

  let feltMap: THREE.CanvasTexture | null = null;
  let feltSize = 0;
  let env: THREE.Texture | null = null;

  return {
    group,
    setShadows(on) {
      spot.castShadow = on;
    },
    setFelt(size) {
      if (size === feltSize) return;
      feltSize = size;
      feltMap?.dispose();
      feltMap = size ? paintFelt(size) : null;
      feltMaterial.map = feltMap;
      feltMaterial.needsUpdate = true;
    },
    environment(on) {
      if (!on) return null;
      if (!env) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      }
      return env;
    },
    setBloom(on) {
      bulbMaterial.color.setRGB(1, 0.94, 0.82).multiplyScalar(on ? BULB_GLOW : 1);
    },
    setPocketScale(scale) {
      buildPockets(scale);
    },
    update(cameraY) {
      lamp.visible = cameraY < LAMP_HEIGHT - 0.5;
    },
    dispose() {
      feltMap?.dispose();
      env?.dispose();
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
