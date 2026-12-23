import * as THREE from 'three';
import type { ItemKind } from './items.ts';
import type { Kit } from './kit.ts';
import { Sculpture } from './shapes.ts';

/** A suburban dad on a ride-on mower, facing +z and about 4 long. Everything in their player's color matches. */

const SKIN = [0xf2c39b, 0xc68642, 0x8d5524, 0xffdbac, 0xe0ac69];
const HAIR = [0x5b3a21, 0x2a2320, 0xa8a49c, 0xb5651d, 0x1d1a1a];
const DARK = 0x2a2d31;

export function createMower(color: string, look: number, kit: Kit) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const main = new THREE.Color(color);
  const deep = main.clone().multiplyScalar(0.62);
  // Not a paler one: a red player's looked like bare skin.
  const shirt = main.clone().multiplyScalar(0.85);

  // The mower.
  const machine = new Sculpture()
    .box(DARK, [0, 0.72, -0.1], [1.05, 0.3, 3.5])
    // The deck the blades are under, sticking out both sides.
    .box(deep, [0, 0.5, 0.15], [2.9, 0.3, 1.7])
    .tube(deep, [0, 0.5, 0.15], [1.42, 0.34, 1.42], { sides: 12 })
    .box(0xf4f4f0, [1.62, 0.5, 0.1], [0.5, 0.16, 0.8], [0, 0, -0.35])
    // The hood, with its lights.
    .box(main, [0, 1.12, 1.25], [1.2, 0.62, 1.5])
    .tube(main, [0, 1.42, 1.25], [0.6, 1.5, 0.3], { turn: [Math.PI / 2, 0, 0] })
    .box(DARK, [0, 1.05, 2.02], [0.95, 0.42, 0.08])
    .ball(0xfff6c8, [-0.36, 1.36, 1.98], [0.16, 0.16, 0.1])
    .ball(0xfff6c8, [0.36, 1.36, 1.98], [0.16, 0.16, 0.1])
    .box(0xf4f4f0, [0, 1.2, 1.25], [1.24, 0.12, 1.3])
    .box(DARK, [0, 1.5, 0.52], [0.9, 0.5, 0.14], [-0.3, 0, 0])
    // Fenders, and the seat.
    .box(main, [-0.95, 1.22, -1.05], [0.62, 0.16, 1.45])
    .box(main, [0.95, 1.22, -1.05], [0.62, 0.16, 1.45])
    .box(DARK, [0, 1.22, -0.8], [1.05, 0.22, 0.95])
    .box(DARK, [0, 1.7, -1.3], [1.05, 0.95, 0.2], [-0.15, 0, 0])
    // What makes it a time machine: a humming coil and a clock, held on with tape.
    .box(0xc9ced6, [0, 1.15, -1.85], [1.1, 0.5, 0.7])
    .ring(0xb48cff, [0, 1.75, -1.85], 0.42, 0.1, [Math.PI / 2, 0, 0])
    .ring(0xb48cff, [0, 1.95, -1.85], 0.3, 0.08, [Math.PI / 2, 0, 0])
    .ball(0x8ff5ff, [0, 2.15, -1.85], [0.24, 0.24, 0.24])
    .tube(0xffffff, [0, 1.2, -2.23], [0.24, 0.06, 0.24], { turn: [Math.PI / 2, 0, 0] })
    .mesh();
  body.add(machine);

  // The dad, in one piece so he can lean.
  const skin = SKIN[look % SKIN.length]!;
  const hair = HAIR[(look * 3 + 1) % HAIR.length]!;
  const khaki = 0xcdb98a;
  const man = new Sculpture()
    .ball(shirt, [0, 0.55, 0], [0.56, 0.72, 0.46])
    .ball(shirt, [0, 0.38, 0.17], [0.5, 0.44, 0.42])
    .box(0xffffff, [0, 1.12, 0.12], [0.42, 0.14, 0.42])
    .ball(skin, [0, 1.56, 0.06], [0.4, 0.46, 0.4])
    .ball(hair, [0, 1.6, -0.09], [0.42, 0.34, 0.36])
    .ball(skin, [0, 1.5, 0.45], [0.1, 0.1, 0.12])
    .box(hair, [0, 1.36, 0.43], [0.34, 0.1, 0.1])
    .box(0x1a1a1a, [0, 1.63, 0.4], [0.6, 0.15, 0.1])
    // The visor.
    .ring(main, [0, 1.79, 0.03], 0.38, 0.09, [Math.PI / 2, 0, 0])
    .box(main, [0, 1.78, 0.56], [0.62, 0.06, 0.5], [0.16, 0, 0]);
  for (const side of [-1, 1]) {
    man
      // Arms out to the wheel.
      .ball(shirt, [side * 0.52, 0.86, 0.12], [0.2, 0.2, 0.26])
      .tube(skin, [side * 0.44, 0.66, 0.52], [0.11, 0.85, 0.11], { sides: 7, turn: [1.25, 0, side * 0.12] })
      // Shorts, shins, white socks pulled right up, and sandals.
      .box(khaki, [side * 0.28, 0.06, 0.38], [0.4, 0.34, 0.95])
      .tube(skin, [side * 0.34, -0.12, 0.88], [0.13, 0.34, 0.13], { sides: 7, turn: [-0.3, 0, 0] })
      .tube(0xffffff, [side * 0.34, -0.46, 0.98], [0.15, 0.52, 0.15], { sides: 7, turn: [-0.2, 0, 0] })
      .box(0xffffff, [side * 0.34, -0.7, 1.16], [0.24, 0.16, 0.5])
      .box(0x7a4a24, [side * 0.34, -0.8, 1.16], [0.3, 0.08, 0.6])
      .box(0x7a4a24, [side * 0.34, -0.68, 1.26], [0.29, 0.2, 0.12]);
  }
  const dad = man.mesh();
  dad.position.set(0, 1.35, -0.72);
  body.add(dad);

  const wheel = new Sculpture().ring(DARK, [0, 0, 0], 0.34, 0.06).box(DARK, [0, 0, 0], [0.6, 0.08, 0.05]).mesh();
  const column = new THREE.Group();
  column.position.set(0, 1.98, 0.3);
  column.rotation.x = -0.75;
  column.add(wheel);
  body.add(column);

  const tires: { pivot: THREE.Group; tire: THREE.Mesh; radius: number; front: boolean }[] = [];
  for (const [x, z, radius, wide, front] of [
    [-0.92, 1.45, 0.42, 0.34, true], [0.92, 1.45, 0.42, 0.34, true], [-1.05, -1.1, 0.72, 0.5, false], [1.05, -1.1, 0.72, 0.5, false],
  ] as const) {
    const tire = new Sculpture()
      .tube(0x1f2124, [0, 0, 0], [radius, wide, radius], { sides: 14, turn: [0, 0, Math.PI / 2] })
      .tube(0xf0efe6, [0, 0, 0], [radius * 0.55, wide + 0.04, radius * 0.55], { sides: 5, turn: [0, 0, Math.PI / 2] })
      .mesh();
    const pivot = new THREE.Group();
    pivot.position.set(x, radius, z);
    pivot.add(tire);
    root.add(pivot);
    tires.push({ pivot, tire, radius, front });
  }

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb13d }));
  flame.position.set(0, 0.9, -3.3);
  flame.visible = false;
  root.add(flame);

  // What he's holding, up over his shoulder where everyone behind can see it.
  const holding = new THREE.Mesh(undefined, kit.material);
  holding.visible = false;
  holding.castShadow = true;
  body.add(holding);

  return {
    root,
    body,
    flame,
    /** Shows the item he has, or a lance out in front once he's charging with it. */
    hold(kind: ItemKind | null, charging: boolean, time: number) {
      const shown = charging ? 'lance' : kind;
      holding.visible = shown !== null;
      if (!shown) return;
      holding.geometry = kit.shape(shown);
      if (charging) {
        holding.position.set(-0.75, 1.75, 1.6);
        holding.rotation.set(0.04, 0, 0);
        holding.scale.setScalar(1);
      } else {
        holding.position.set(-1.05, 2.9, -0.9);
        holding.rotation.set(shown === 'lance' ? -1.2 : 0, shown === 'lance' ? 0 : time * 1.5, 0);
        holding.scale.setScalar(shown === 'lance' ? 0.75 : 0.62);
      }
    },
    /** Takes the kit's own shape and paint back out, so it isn't thrown away with the mower. */
    release() {
      holding.removeFromParent();
    },
    /** `distance` rolled, `turn` for the front wheels in radians, and `lean` for the dad. */
    move(distance: number, turn: number, lean: number) {
      for (const t of tires) {
        t.tire.rotation.x += distance / t.radius;
        if (t.front) t.pivot.rotation.y = turn;
      }
      wheel.rotation.z = -turn * 3;
      dad.rotation.z = lean;
    },
  };
}
