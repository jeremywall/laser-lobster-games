import * as THREE from 'three';
import { dimmable } from './dark.ts';
import { awayFrom } from './house.ts';
import type { Mansion, Spot } from './house.ts';
import type { HouseView } from './shared.ts';
import { CHANDELIER_LANDS, isGoing, LASTS, TRAP_OPENS } from './things.ts';
import type { Thing } from './things.ts';
import { CHANDELIER_REACH } from './tuning.ts';
import { around, ball, BOOKS, cone, cube, DARK_WOOD, drum, Heap, WOOD } from './world.ts';

/** Draws what people can use in the house: the vault and its plates, trapdoors, chandeliers, bookcases and switches. */

const GOLD = 0xf2c23e;
const STEEL = 0x7c88b4;
const GREEN = 0x57e08a;
/** Each trapdoor has a color, shared by its lever and the way out, so you can see where it goes. */
const TRAP_COLORS = [0xff9a3d, 0x4fb8ff] as const;
/** How high the chandeliers hang, and how they lie once they've landed. */
const HANGS = 2.7;
const LANDED = 0.2;
/** How many ticks a chandelier takes to fall, and to be winched back up. */
const DROPS = 4;
const WINCHES = 22;

const lamp = (color: THREE.ColorRepresentation, glow: number) =>
  dimmable(new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(glow) }));
const glass = (color: THREE.ColorRepresentation, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** How far it's gone toward `to` this frame, easing in. */
const ease = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

/** `ticks` is how long ago something was set off, or a negative number if it hasn't been. */
interface Moving { show(ticks: number, dt: number, time: number): void }

export function createThings(scene: THREE.Scene, mansion: Mansion) {
  const { bookcases, gates, passages, plates, things, vault, vaultTurned, vaultWalls, walls } = mansion;
  const material = dimmable(new THREE.MeshLambertMaterial({ vertexColors: true }));
  /** Everything that never moves. */
  const still = new Heap();
  const mesh = (parent: THREE.Object3D, shape: THREE.BufferGeometry, paint: THREE.Material, at: [number, number, number], size: [number, number, number]) => {
    const made = new THREE.Mesh(shape, paint);
    made.position.set(...at);
    made.scale.set(...size);
    parent.add(made);
    return made;
  };
  const group = (x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const made = new THREE.Group();
    made.position.set(x, y, z);
    parent.add(made);
    return made;
  };

  // --- The vault ---

  still.box(vault, 0, 0.04, 0x2a2350);
  still.box({ x0: vault.x0 + 0.3, x1: vault.x1 - 0.3, z0: vault.z0 + 0.3, z1: vault.z1 - 0.3 }, 0.04, 0.01, 0x453a86);
  for (const wall of vaultWalls) {
    still.box(wall, 0, 1, STEEL);
    still.box({ x0: wall.x0 - 0.04, x1: wall.x1 + 0.04, z0: wall.z0 - 0.04, z1: wall.z1 + 0.04 }, 1, 0.09, GOLD);
  }
  const bars = gates.map((gate) => {
    const heap = new Heap();
    const wide = Math.max(gate.x1 - gate.x0, gate.z1 - gate.z0);
    for (let i = 0; i < 7; i++) heap.add(drum, GOLD, [-wide / 2 + 0.15 + i * 0.25, 0.5, 0], [0.045, 1, 0.045]);
    for (const y of [0.3, 0.9]) heap.box(around(0, 0, wide, 0.08), y, 0.09, 0xc99a28);
    // The lock.
    heap.box(around(0, 0, 0.34, 0.16), 0.46, 0.34, 0xc99a28);
    heap.add(ball, 0x2a2350, [0, 0.64, 0], [0.06, 0.08, 0.1]);
    const made = heap.build(material);
    made.position.set((gate.x0 + gate.x1) / 2, 0, (gate.z0 + gate.z1) / 2);
    made.rotation.y = vaultTurned ? Math.PI / 2 : 0;
    scene.add(made);
    return made;
  });
  let opened = 0;

  // --- The floor plates, and the line on the floor from each to its lamps on the vault ---

  const green = new THREE.Color(GREEN);
  const plateModels = plates.map((plate) => {
    const lit = lamp(GOLD, 0.25);
    still.add(drum, 0x2a2350, [plate.x, 0.02, plate.z], [0.86, 0.05, 0.86]);
    const slab = mesh(scene, drum, lit, [plate.x, 0.08, plate.z], [0.7, 0.1, 0.7]);
    const mark = mesh(slab, drum, lamp(0x2a2350, 0), [0, 0.51, 0], [0.62, 0.02, 0.62]);
    mesh(mark, drum, lit, [0, 0.5, 0], [0.78, 1, 0.78]);
    plate.line.slice(1).forEach((to, i) => {
      const from = plate.line[i]!;
      mesh(scene, cube, lit, [(from.x + to.x) / 2, 0.035, (from.z + to.z) / 2], [Math.abs(to.x - from.x) + 0.1, 0.03, Math.abs(to.z - from.z) + 0.1]);
    });
    // Its two lamps are on the corners of the vault on its own side.
    for (const end of [-1, 1]) {
      const at = [(vault.x1 - 0.1) * (vaultTurned ? end : Math.sign(plate.x)), 1.2, (vault.z1 - 0.1) * (vaultTurned ? Math.sign(plate.z) : end)] as const;
      mesh(scene, ball, lit, [...at], [0.15, 0.15, 0.15]);
    }
    let press = 0;
    return (held: boolean, dt: number) => {
      press = ease(press, held ? 1 : 0, 18, dt);
      slab.position.y = 0.08 - press * 0.05;
      lit.color.set(GOLD).lerp(green, press);
      lit.emissive.copy(lit.color).multiplyScalar(0.25 + press * 0.55);
    };
  });

  // --- Things to set off ---

  /** Which way the nearest wall is, for something that stands against it. */
  const wallWay = (at: Spot): Spot =>
    [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }].map((way) => ({
      way, far: Math.min(...walls.map((w) => awayFrom({ x: at.x + way.x * 0.3, z: at.z + way.z * 0.3 }, w))),
    })).reduce((best, next) => (next.far < best.far ? next : best)).way;

  const make: { [K in Thing['kind']]: (thing: Extract<Thing, { kind: K }>, n: number) => Moving } = {
    trapdoor(thing, n) {
      const { hole, out } = thing;
      const color = TRAP_COLORS[n]!;
      const [x, z, wide] = [(hole.x0 + hole.x1) / 2, (hole.z0 + hole.z1) / 2, hole.x1 - hole.x0];
      still.box({ x0: hole.x0 - 0.1, x1: hole.x1 + 0.1, z0: hole.z0 - 0.1, z1: hole.z1 + 0.1 }, 0, 0.036, color);
      mesh(scene, cube, new THREE.MeshBasicMaterial({ color: 0x05040c }), [x, 0.03, z], [wide, 0.02, wide]);
      const flaps = [-1, 1].map((side) => mesh(scene, cube, dimmable(new THREE.MeshLambertMaterial({ color: side < 0 ? 0x7a4d2c : 0x855534 })), [x, 0.05, z], [wide / 2, 0.03, wide]));
      // The way out: a round hatch in the same color, with arrows pointing up out of it.
      still.add(drum, color, [out.x, 0.02, out.z], [0.66, 0.05, 0.66]);
      still.add(drum, 0x2a2350, [out.x, 0.03, out.z], [0.55, 0.05, 0.55]);
      for (const turn of [0, 1, 2]) {
        const a = (turn * Math.PI * 2) / 3;
        still.add(cone, color, [out.x + Math.sin(a) * 0.28, 0.07, out.z + Math.cos(a) * 0.28], [0.14, 0.24, 0.03], [Math.PI / 2, 0, -a]);
      }
      // The lever.
      still.box(around(thing.x, thing.z, 0.8, 0.44), 0, 0.5, STEEL);
      still.box(around(thing.x, thing.z, 0.86, 0.5), 0.5, 0.06, color);
      const stick = group(thing.x, 0.5, thing.z);
      mesh(stick, drum, lamp(0xd8dcf0, 0.1), [0, 0.44, 0], [0.07, 0.88, 0.07]);
      mesh(stick, ball, lamp(color, 0.45), [0, 0.92, 0], [0.22, 0.22, 0.22]);
      let open = 0;
      let pulled = 0;
      return {
        show(ticks, dt, time) {
          open = ease(open, ticks >= TRAP_OPENS ? 1 : 0, 24, dt);
          pulled = ease(pulled, ticks >= 0 ? 1 : 0, 16, dt);
          stick.rotation.z = 0.6 - pulled * 1.2;
          // It rattles as it's about to open.
          const shake = ticks >= 0 && ticks < TRAP_OPENS ? Math.sin(time * 70) * 0.03 : 0;
          flaps.forEach((flap, i) => {
            const side = i ? 1 : -1;
            const width = (wide / 2) * (1 - open * 0.9);
            flap.scale.x = width;
            flap.position.x = x + side * (wide / 2 - width / 2) + shake;
          });
        },
      };
    },

    chandelier(thing) {
      const { at } = thing;
      // Where it lands, marked on the floor.
      const spot = mesh(scene, new THREE.RingGeometry(CHANDELIER_REACH - 0.09, CHANDELIER_REACH, 44).rotateX(-Math.PI / 2), glass(GOLD, 0.35), [at.x, 0.05, at.z], [1, 1, 1]);
      const danger = mesh(scene, new THREE.CircleGeometry(CHANDELIER_REACH, 40).rotateX(-Math.PI / 2), glass(0xff4a3d, 0), [at.x, 0.052, at.z], [1, 1, 1]);
      spot.renderOrder = danger.renderOrder = 1;
      // The rope, on a hook by the wall.
      const back = wallWay(thing);
      const [x, z] = [thing.x + back.x * 0.22, thing.z + back.z * 0.22];
      still.add(drum, 0xb07a48, [x + 0.3, 1.15, z], [0.08, 2.3, 0.08]);
      still.box({ x0: x - 0.1, x1: x + 0.38, z0: z - 0.06, z1: z + 0.06 }, 2.24, 0.12, 0xb07a48);
      still.add(drum, DARK_WOOD, [x + 0.3, 0.04, z], [0.24, 0.08, 0.24]);
      const rope = group(x, 0.25, z);
      mesh(rope, drum, lamp(0xd9b98a, 0.15), [0, 1.6, 0], [0.055, 0.9, 0.055]);
      mesh(rope, cone, lamp(0xe0453f, 0.35), [0, 1, 0], [0.24, 0.5, 0.24]);
      mesh(rope, ball, lamp(GOLD, 0.3), [0, 1.24, 0], [0.14, 0.14, 0.14]);

      const hanging = group(at.x, HANGS, at.z);
      const metal = new Heap();
      metal.add(new THREE.TorusGeometry(1, 0.06, 8, 28).rotateX(Math.PI / 2), GOLD, [0, 0, 0]);
      metal.add(new THREE.TorusGeometry(0.5, 0.05, 8, 20).rotateX(Math.PI / 2), GOLD, [0, 0.3, 0]);
      metal.add(ball, GOLD, [0, 0, 0], [0.17, 0.2, 0.17]);
      metal.add(drum, 0xc99a28, [0, 0.45, 0], [0.045, 0.9, 0.045]);
      for (const turn of [0, Math.PI / 2]) metal.add(cube, 0xc99a28, [0, 0, 0], [2, 0.05, 0.06], [0, turn, 0]);
      const candles = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);
      for (const [cx, cz] of candles) metal.add(drum, 0xf6f0ff, [cx, 0.17, cz], [0.06, 0.24, 0.06]);
      hanging.add(metal.build(material));
      const flame = new THREE.MeshBasicMaterial({ color: 0xffc95a });
      // All its flames are one shape, which flickers together.
      const fire = new Heap();
      for (const [cx, cz] of candles) fire.add(ball, 0xffffff, [cx, 0, cz], [0.07, 0.13, 0.07]);
      const flames = mesh(hanging, fire.shape(), flame, [0, 0.38, 0], [1, 1, 1]);
      let pulled = 0;
      return {
        show(ticks, dt, time) {
          pulled = ease(pulled, ticks >= 0 && ticks < CHANDELIER_LANDS ? 1 : 0, 14, dt);
          rope.position.y = -pulled * 0.28;
          const warning = ticks >= 0 && ticks < CHANDELIER_LANDS;
          const down = Math.min(1, Math.max(0, (ticks - (CHANDELIER_LANDS - DROPS)) / DROPS)) ** 2;
          const up = Math.max(0, (ticks - (LASTS.chandelier - WINCHES)) / WINCHES);
          const low = ticks < 0 ? 0 : Math.max(0, down - up);
          hanging.position.y = HANGS + (LANDED - HANGS) * low;
          const shake = warning ? Math.sin(time * 55) * 0.07 : 0;
          hanging.rotation.set(low >= 0.99 ? 0.1 : shake, 0, low >= 0.99 ? -0.08 : Math.sin(time * 1.2) * 0.03 + shake);
          flames.visible = low === 0;
          flames.scale.y = 1 + Math.sin(time * 14 + at.x) * 0.1 + Math.sin(time * 9.3) * 0.12;
          danger.material.opacity = warning ? 0.35 + Math.sin(time * 26) * 0.2 : 0;
          danger.visible = warning;
        },
      };
    },

    passage(thing) {
      const b = bookcases[thing.passage]!;
      const { upright } = passages[thing.passage]!;
      const [long, deep] = upright ? [b.z1 - b.z0, b.x1 - b.x0] : [b.x1 - b.x0, b.z1 - b.z0];
      // Hinged at one end, and swinging into the room it's hidden from. The second is the first, turned halfway round.
      const whole = group((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
      whole.rotation.y = (thing.passage ? Math.PI : 0) + (upright ? Math.PI / 2 : 0);
      const hinge = group(-long / 2, 0, 0, whole);
      const heap = new Heap();
      heap.box({ x0: 0, x1: long, z0: -deep / 2, z1: deep / 2 }, 0, 0.12, WOOD);
      heap.box({ x0: 0, x1: long, z0: -0.05, z1: 0.05 }, 0, 1.25, DARK_WOOD);
      for (const x of [0.05, long - 0.05]) heap.box(around(x, 0, 0.1, deep), 0, 1.25, WOOD);
      for (const y of [0.6, 1.2]) heap.box({ x0: 0, x1: long, z0: -deep / 2, z1: deep / 2 }, y, 0.08, WOOD);
      for (const [row, y] of [0.12, 0.68, 1.28].entries()) {
        for (let i = 0; i < 9; i++) {
          for (const side of [-1, 1]) heap.box(around(0.2 + i * 0.15, side * 0.18, 0.12, 0.26), y, 0.32 + ((i * 7 + row) % 4) * 0.03, BOOKS[(i * 5 + row * 2 + (side > 0 ? 1 : 0)) % BOOKS.length]!);
        }
      }
      hinge.add(heap.build(material));
      // One book glows: that's the one to pull.
      const book = mesh(hinge, cube, lamp(0xff5fd2, 0.7), [long / 2, 1.5, 0], [0.16, 0.46, 0.5]);
      let open = 0;
      return {
        show(ticks, dt) {
          open = ease(open, ticks >= 0 ? 1 : 0, 9, dt);
          hinge.rotation.y = open * 1.65;
          book.rotation.z = open * 0.5;
        },
      };
    },

    lights(thing) {
      still.box(around(thing.x, thing.z, 0.4, 0.3), 0, 0.1, DARK_WOOD);
      still.add(drum, DARK_WOOD, [thing.x, 0.5, thing.z], [0.06, 0.9, 0.06]);
      still.box(around(thing.x, thing.z, 0.4, 0.16), 0.75, 0.52, 0xf0ecff);
      const toggle = mesh(scene, cube, lamp(0x2a2350, 0), [thing.x, 1.01, thing.z + 0.1], [0.12, 0.24, 0.1]);
      const bulb = new THREE.MeshBasicMaterial({ color: 0xffe89a });
      mesh(scene, ball, bulb, [thing.x, 1.45, thing.z], [0.17, 0.2, 0.17]);
      return {
        show(ticks) {
          const off = ticks >= 0;
          toggle.rotation.x = off ? 0.6 : -0.6;
          bulb.color.set(off ? 0x3a3560 : 0xffe89a);
        },
      };
    },
  };
  const count = new Map<string, number>();
  const moving = things.map((thing): Moving => {
    const n = count.get(thing.kind) ?? 0;
    count.set(thing.kind, n + 1);
    return (make[thing.kind] as (t: Thing, i: number) => Moving)(thing, n);
  });
  scene.add(still.build(material));

  /** A ring round whatever you could use just now. */
  const nearRing = mesh(scene, new THREE.RingGeometry(0.62, 0.76, 32).rotateX(-Math.PI / 2), glass(0xffffff, 0.9), [0, 0.07, 0], [1, 1, 1]);
  nearRing.renderOrder = 4;

  return {
    /** `since` is how many ticks ago the state came. `near` is the number of the thing you could use, if any. */
    show(house: HouseView, since: number, near: number | null, dt: number, time: number) {
      opened = ease(opened, house.vault ? 1 : 0, 16, dt);
      for (const gate of bars) gate.position.y = -opened * 1.08;
      plateModels.forEach((show, i) => show(house.plates[i]!, dt));
      moving.forEach((m, i) => {
        const ticks = house.things[i]!;
        m.show(isGoing(ticks) ? ticks + since : -1, dt, time);
      });
      nearRing.visible = near !== null;
      if (near !== null) {
        nearRing.position.set(things[near]!.x, 0.07, things[near]!.z);
        nearRing.scale.setScalar(1 + Math.sin(time * 6) * 0.08);
      }
    },
  };
}
