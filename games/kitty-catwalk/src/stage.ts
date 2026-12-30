import * as THREE from 'three';
import type { Cat } from './cat.ts';
import { starPath } from './paint.ts';
import { ball, box, cone, disposeAll, group, joined, ring, rod } from './shapes.ts';

/** The fashion show: a runway from the curtain to the camera, a crowd of cats, lights and confetti. */

/** Where the cat waits behind the curtain, and where it stops to pose. */
export const BACK_Z = -7;
export const FRONT_Z = 0;

const CONFETTI = 220;
const PARTY = ['#ff74b8', '#ffc933', '#9257e0', '#ffb0d2', '#ffe9a8', '#c79bf5'];
/** Camera flashes that can show at once, and how long each one lasts. */
const FLASHES = 4;
const FLASH_S = 0.22;

export interface Stage {
  scene: THREE.Scene;
  /** `cheer` goes from 0 to 1: how much the crowd jumps about. */
  update(time: number, dt: number, cheer: number): void;
  /** Confetti falls from the lights. */
  celebrate(): void;
  /** Someone in the crowd takes a photo. */
  flash(): void;
  /** The camera is this far back. A tall, thin screen needs it further off, and the fog mustn't reach the cat. */
  fogFrom(far: number): void;
  /** From 0, the lights as usual, to 1: the house lights down and the spotlights up, for the runway. */
  dim(amount: number): void;
  /** Lights a spot on the runway round each of these. */
  spotlight(cats: readonly Cat[]): void;
  dispose(): void;
}

/** A soft glow with four long points. */
function flashTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 46);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.25, '#fff3dcaa');
  glow.addColorStop(1, '#ffd9f000');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff';
  starPath(g, 64, 64, 62, 4, 0.1);
  g.fill();
  return new THREE.CanvasTexture(canvas);
}

export function createStage(modest: boolean): Stage {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#3a1458');
  const fog = scene.fog = new THREE.Fog('#3a1458', 11, 24);
  const house = new THREE.HemisphereLight(0xffffff, 0xc79be8, 1.9);
  scene.add(house);
  const key = new THREE.DirectionalLight(0xfff3e0, 2);
  key.position.set(2.5, 5, 7);
  scene.add(key);
  const lambert = (color: string) => new THREE.MeshLambertMaterial({ color });
  const glow = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });

  /** Everything that never moves, joined up at the end. */
  const still = new THREE.Group();

  // The runway, with a gold edge and bulbs along it.
  const runway = lambert('#ffc4e6');
  const gold = lambert('#ffc933');
  still.add(box(runway, [4.4, 0.5, 12], [0, -0.25, -3.4]));
  for (const s of [-1, 1]) still.add(box(gold, [0.14, 0.56, 12.1], [s * 2.25, -0.25, -3.4]));
  still.add(box(gold, [4.64, 0.56, 0.14], [0, -0.25, 2.65]));
  still.add(box(lambert('#4d1c73'), [40, 0.1, 40], [0, -0.6, 0]));
  const bulbs: THREE.MeshBasicMaterial[] = [glow('#fff3b0'), glow('#fff3b0')];
  for (let i = 0; i < 16; i++) for (const s of [-1, 1]) still.add(ball(bulbs[i % 2]!, [0.06, 0.06, 0.06], [s * 2.25, 0.06, 2.4 - i * 0.72]));
  for (let i = 0; i < 7; i++) still.add(ball(bulbs[i % 2]!, [0.06, 0.06, 0.06], [-1.8 + i * 0.6, 0.06, 2.65]));

  // Curtains, in folds, with a big gold arch.
  const folds = [lambert('#d9468f'), lambert('#b8327a')];
  for (let i = 0; i < 34; i++) {
    const x = -10 + i * 0.6;
    if (Math.abs(x) < 1.1) continue;
    still.add(rod(folds[i % 2]!, 0.36, 0.36, 9, [x, 4, -7.6], [0, 0, 0], 10));
  }
  still.add(box(lambert('#5b1a78'), [3, 6, 0.1], [0, 3, -8.6]));
  const arch = ring(gold, 1.75, 0.13, [0, 2.3, -7.1], [-Math.PI / 2, 0, 0], Math.PI);
  still.add(arch, rod(gold, 0.13, 0.13, 2.4, [-1.75, 1.1, -7.1]), rod(gold, 0.13, 0.13, 2.4, [1.75, 1.1, -7.1]));

  scene.add(joined(still));

  // The crowd: cats, seen from the side of the runway.
  const fans: { cat: THREE.Group; y: number; phase: number }[] = [];
  const furs = ['#6b4a8f', '#8a5a9c', '#5a4a86', '#a0628f'].map(lambert);
  const rows = modest ? 1 : 2;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < 9; i++) {
      for (const s of [-1, 1]) {
        const m = furs[(i * 3 + row + (s + 1)) % furs.length]!;
        const cat = joined(group(
          ball(m, [0.36, 0.32, 0.32]),
          cone(m, 0.13, 0.26, [-0.2, 0.32, 0], [0, 0, 0.3], 8),
          cone(m, 0.13, 0.26, [0.2, 0.32, 0], [0, 0, -0.3], 8),
          ball(m, [0.4, 0.5, 0.36], [0, -0.65, 0]),
        ));
        const y = 0.05 + row * 0.35;
        cat.position.set(s * (3.1 + row * 0.95), y, 1.6 - i * 1.02 + row * 0.4);
        cat.rotation.y = -s * 0.7;
        scene.add(cat);
        fans.push({ cat, y, phase: i * 1.7 + row * 2 + s });
      }
    }
  }

  // Some of them have brought cameras.
  const snappers = fans.filter((_, i) => i % 5 === 1);
  for (const { cat } of snappers) cat.add(joined(group(box(folds[1]!, [0.26, 0.17, 0.12], [0, 0.02, 0.36]), ball(gold, [0.06, 0.06, 0.05], [0, 0.02, 0.43]))));
  const flashMap = flashTexture();
  const flashes = Array.from({ length: FLASHES }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashMap, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, left: 0 };
  });
  let nextFlash = 0;

  // Spotlights: soft beams and a pool of light.
  const beams = [-1, 1].map((s) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.3, 8, 24, 1, true), new THREE.MeshBasicMaterial({
      color: s === 1 ? '#ffe9b0' : '#ffb8ea', transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    }));
    scene.add(beam);
    return { beam, s };
  });
  const pools = [0, 1].map(() => {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.95, 36).rotateX(-Math.PI / 2), glow('#fff6d8', 0.55));
    pool.position.y = 0.012;
    const shade = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28).rotateX(-Math.PI / 2), glow('#8a3f86', 0.35));
    shade.position.y = 0.01;
    pool.add(shade);
    scene.add(pool);
    return pool;
  });

  // Confetti, all in one mesh.
  const paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONFETTI);
  paper.frustumCulled = false;
  paper.visible = false;
  const bits = Array.from({ length: CONFETTI }, (_, i) => {
    paper.setColorAt(i, new THREE.Color(PARTY[i % PARTY.length]!));
    return { x: 0, y: -1, z: 0, spin: 0, fall: 0 };
  });
  scene.add(paper);
  const dummy = new THREE.Object3D();

  return {
    scene,
    update(time, dt, cheer) {
      for (const { cat, y, phase } of fans) {
        cat.position.y = y + Math.abs(Math.sin(time * (1.6 + cheer * 4) + phase)) * (0.04 + cheer * 0.22);
        cat.rotation.z = Math.sin(time * 1.3 + phase) * 0.06;
      }
      bulbs.forEach((b, i) => b.color.set(Math.floor(time * 2.5) % 2 === i ? '#fffbe0' : '#e8a53a'));
      for (const f of flashes) {
        if (!f.sprite.visible) continue;
        f.left -= dt;
        f.sprite.visible = f.left > 0;
        f.sprite.material.opacity = Math.max(0, f.left / FLASH_S);
        f.sprite.scale.setScalar(1.5 - 0.6 * (f.left / FLASH_S));
      }
      if (!paper.visible) return;
      let falling = false;
      bits.forEach((bit, i) => {
        bit.y -= bit.fall * dt;
        if (bit.y > 0.02) falling = true;
        dummy.position.set(bit.x + Math.sin(time * 2 + i) * 0.15, Math.max(bit.y, 0.02), bit.z);
        dummy.rotation.set(bit.y > 0.02 ? time * bit.spin : Math.PI / 2, bit.y > 0.02 ? i : 0, i);
        dummy.updateMatrix();
        paper.setMatrixAt(i, dummy.matrix);
      });
      paper.instanceMatrix.needsUpdate = true;
      if (!falling) paper.visible = false;
    },
    celebrate() {
      for (const bit of bits) {
        bit.x = (Math.random() - 0.5) * 6;
        bit.y = 3.5 + Math.random() * 4;
        bit.z = -2 + Math.random() * 4;
        bit.spin = 2 + Math.random() * 6;
        bit.fall = 1 + Math.random() * 0.9;
      }
      paper.visible = true;
    },
    flash() {
      const f = flashes[nextFlash++ % FLASHES]!;
      const { cat } = snappers[Math.floor(Math.random() * snappers.length)]!;
      f.sprite.position.set(cat.position.x, cat.position.y + 0.1, cat.position.z).add(new THREE.Vector3(-Math.sign(cat.position.x) * 0.3, 0, 0.35));
      f.left = FLASH_S;
      f.sprite.visible = true;
    },
    fogFrom(far) {
      fog.near = far + 4;
      fog.far = far + 20;
    },
    dim(amount) {
      house.intensity = 1.9 - amount * 0.75;
      for (const { beam } of beams) beam.material.opacity = 0.09 + amount * 0.05;
      for (const pool of pools) pool.material.opacity = 0.55 + amount * 0.3;
    },
    spotlight(cats) {
      pools.forEach((pool, i) => {
        const cat = cats[i];
        pool.visible = !!cat?.group.visible;
        if (cat) pool.position.set(cat.group.position.x, 0.012, cat.group.position.z);
      });
      const middle = cats[0]?.group.position;
      if (!middle) return;
      for (const { beam, s } of beams) {
        beam.position.set(middle.x + s * 1.5, 3.7, middle.z - 0.8);
        beam.rotation.z = s * -0.36;
      }
    },
    dispose() {
      disposeAll(scene, true);
      paper.dispose();
    },
  };
}
