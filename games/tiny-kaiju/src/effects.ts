import * as THREE from 'three';
import type { MonsterKind, Throwable } from './shared.ts';
import { painted, Sculpture } from './shapes.ts';
import { createProp } from './toys.ts';
import { GUST_REACH, GUST_SPEED, SODA_REACH, SODA_SPEED, SPIN_RIVAL_REACH } from './tuning.ts';

/** What each power looks like: the soda, the ball, the gust, the tongue, the whirl of the spin, and whatever the crab's holding up. It turns with its monster. */

export interface PowerEffect {
  group: THREE.Group;
  /** `age` is how long it's been going, in seconds, or -1 for not at all. `far` is how far the server says it's got. */
  show(age: number, far: number, holding: Throwable | null, stride: number, dt: number, time: number): void;
}

const glass = (color: THREE.ColorRepresentation, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

/** A rod that starts at the monster's mouth and gets longer. */
const rod = (thick: number, end = 1) => new THREE.CylinderGeometry(thick * end, thick, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5);

export function createPowerEffect(kind: MonsterKind, color: string): PowerEffect {
  const group = new THREE.Group();
  const add = <T extends THREE.Object3D>(thing: T): T => {
    group.add(thing);
    return thing;
  };

  if (kind === 'lizard') {
    // Orange soda, wider the further it goes, and full of bubbles.
    const stream = add(new THREE.Mesh(rod(0.16, 2.9), glass(0xff9a2e, 0.72)));
    const fizz = add(new THREE.Mesh(rod(0.07, 3), glass(0xfff0c2, 0.85)));
    const bubbles = Array.from({ length: 14 }, (_, i) => add(new THREE.Mesh(new THREE.SphereGeometry(0.1 + (i % 3) * 0.045, 8, 6), glass(i % 2 ? 0xffffff : 0xffc36b, 0.9))));
    for (const one of [stream, fizz]) one.position.set(0, 0.95, 0.5);
    return {
      group,
      show(age, _far, _holding, _stride, _dt, time) {
        const front = Math.min(SODA_REACH, age * SODA_SPEED);
        group.visible = age >= 0 && front > 0.6;
        if (!group.visible) return;
        for (const one of [stream, fizz]) {
          one.scale.set(1 + Math.sin(time * 50) * 0.12, 1 + Math.cos(time * 43) * 0.12, front - 0.4);
          one.rotation.x = 0.06;
        }
        bubbles.forEach((b, i) => {
          const along = ((i / bubbles.length + time * 2.6) % 1) * front;
          b.position.set(Math.sin(i * 2.4 + time * 9) * (0.12 + along * 0.07), 0.95 - along * 0.05 + Math.cos(i * 1.7 + time * 11) * (0.1 + along * 0.05), 0.4 + along);
        });
      },
    };
  }

  if (kind === 'moth') {
    // Bows of wind, one after another, lying flat so they show from above.
    const bow = new THREE.TorusGeometry(1, 0.075, 6, 20, Math.PI * 0.72).rotateZ(Math.PI * 0.14).rotateX(Math.PI / 2);
    const bows = Array.from({ length: 6 }, (_, i) => add(new THREE.Mesh(bow, glass(i % 2 ? 0xffffff : 0xcdefff, 0.8))));
    return {
      group,
      show(age, _far, _holding, _stride, _dt, time) {
        group.visible = age >= 0;
        if (!group.visible) return;
        bows.forEach((one, i) => {
          const far = age * GUST_SPEED - i * 0.75;
          one.visible = far > 0.3 && far < GUST_REACH;
          const wide = 0.6 + far * 0.32;
          one.position.set(Math.sin(time * 20 + i * 2) * 0.12, 0.7 + (i % 3) * 0.25, far + 0.6 - wide * 0.7);
          one.scale.set(wide, 1.4, wide * 0.7);
          one.material.opacity = 0.95 * (1 - far / (GUST_REACH + 1.5));
        });
      },
    };
  }

  if (kind === 'frog') {
    const pink = new THREE.MeshLambertMaterial({ color: 0xff7f9e });
    const tongue = add(new THREE.Mesh(rod(0.11), pink));
    const tip = add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), pink));
    tongue.position.set(0, 0.92, 0.45);
    let long = 0;
    return {
      group,
      show(age, far, _holding, _stride, dt) {
        long += ((age >= 0 ? far : 0) - long) * (1 - Math.exp(-32 * dt));
        group.visible = long > 0.3;
        if (!group.visible) return;
        tongue.scale.set(1, 1, long);
        tip.position.set(0, 0.92, 0.45 + long);
      },
    };
  }

  if (kind === 'hamster') {
    const ball = add(new THREE.Group());
    ball.position.y = 1.02;
    ball.add(new THREE.Mesh(new THREE.SphereGeometry(1.02, 22, 16), glass(color, 0.3)));
    const bands = new Sculpture();
    for (const turn of [0, Math.PI / 2]) bands.ring(0xffffff, [0, 0, 0], 1.02, 0.045, [0, turn, 0]);
    ball.add(bands.ring(0xf2b632, [0, 0, 0], 1.03, 0.06, [Math.PI / 2, 0, 0]).mesh(painted));
    return {
      group,
      show(age, _far, _holding, stride) {
        group.visible = age >= 0;
        ball.rotation.x = stride;
      },
    };
  }

  if (kind === 'dino') {
    const swoosh = [0, Math.PI].map((from) => add(new THREE.Mesh(new THREE.RingGeometry(1.1, SPIN_RIVAL_REACH, 30, 1, from, Math.PI * 0.7).rotateX(-Math.PI / 2), glass(from ? '#ffffff' : color, 0.7))));
    return {
      group,
      show(age, _far, _holding, _stride, _dt, time) {
        group.visible = age >= 0;
        swoosh.forEach((one, i) => {
          one.position.y = 0.55 + i * 0.12;
          one.rotation.y = -time * 24;
          one.material.opacity = 0.75 - age * 0.8;
        });
      },
    };
  }

  // The crab: one of each, and only the one it's got shows.
  const props = (['car', 'tree', 'tank'] as const).map((what) => {
    const mesh = add(createProp(what));
    mesh.position.set(0, 2.1, 0.25);
    return { what, mesh };
  });
  return {
    group,
    show(age, _far, holding, _stride, _dt, time) {
      group.visible = age >= 0 && holding !== null;
      for (const { what, mesh } of props) {
        mesh.visible = what === holding;
        mesh.rotation.z = Math.sin(time * 18) * 0.1;
      }
    },
  };
}
