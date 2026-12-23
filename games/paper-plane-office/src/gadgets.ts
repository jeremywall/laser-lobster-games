import * as THREE from 'three';
import { CUP, inside, isOn, TANK_HIGH } from './office.ts';
import type { Office } from './office.ts';
import { putterAt } from './putter.ts';
import { createSign, dice, join } from './shapes.ts';
import { MOST_SHEETS } from './sheets.ts';
import type { Sheet } from './sheets.ts';
import { BAND, CLIP, STICKY } from './supplies.ts';
import { PUTTER_LONG, SWITCH_NEAR, TAPE_NEAR } from './tuning.ts';

/** Everything lying about that does something: switches, drawers, tape, coffee, flying paper and whatever's been thrown. */

const ON = new THREE.Color(0x5dff9b);
const OFF = new THREE.Color(0xff5a4a);

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** A sticky note, a rubber band or a paper clip, about 1 across, facing +z. */
export function supplyShape(kind: number): THREE.BufferGeometry {
  if (kind === STICKY) return join([[box(1.1, 1.1, 0.06), 0xffe14d], [box(1.1, 0.24, 0.08, 0, 0.43), 0xe6bf28], [box(0.7, 0.07, 0.09, 0, 0.05), 0x8a6a10], [box(0.5, 0.07, 0.09, -0.1, -0.2), 0x8a6a10]]);
  if (kind === BAND) return join([[new THREE.TorusGeometry(0.5, 0.1, 6, 18).scale(1.15, 0.85, 1), 0xff5f8a]]);
  const wire = (long: number, wide: number, y: number) => [
    [box(0.1, long, 0.1, -wide, y), 0xdfe7f5], [box(0.1, long, 0.1, wide, y), 0xdfe7f5],
    [new THREE.TorusGeometry(wide, 0.05, 5, 8, Math.PI).translate(0, y + long / 2, 0), 0xdfe7f5], [new THREE.TorusGeometry(wide, 0.05, 5, 8, Math.PI).rotateZ(Math.PI).translate(0, y - long / 2, 0), 0xdfe7f5],
  ] as const;
  return join([...wire(0.8, 0.3, 0), ...wire(0.5, 0.17, 0.06)]);
}

/** The switches: a cord from the ceiling with a big glowing handle, a ring on the floor, and dashes along the floor to its fan. */
function cords(office: Office) {
  const { switches: SWITCHES } = office;
  const group = new THREE.Group();
  const lights = SWITCHES.map((s) => {
    const high = office.rooms.find((r) => r.name !== 'duct' && inside(r, s.x, 5, s.z))!.y1;
    const parts: THREE.BufferGeometry[] = [
      new THREE.CylinderGeometry(0.09, 0.09, high - 3, 5).translate(0, (high + 3) / 2, 0),
      new THREE.CylinderGeometry(0.35, 1, 2, 10).translate(0, 7, 0), new THREE.SphereGeometry(0.62, 10, 8).translate(0, 5.6, 0),
      new THREE.RingGeometry(SWITCH_NEAR - 0.3, SWITCH_NEAR, 28).rotateX(-Math.PI / 2).translate(0, 0.13, 0),
    ];
    for (let y = 10; y < high; y += 2.5) parts.push(new THREE.SphereGeometry(0.24, 6, 5).translate(0, y, 0));
    const [dx, dz] = [s.fan.x - s.x, s.fan.z - s.z];
    const far = Math.hypot(dx, dz);
    for (let at = SWITCH_NEAR + 1; at < far - 2; at += 2.4) parts.push(new THREE.PlaneGeometry(0.35, 1.2).rotateX(-Math.PI / 2).rotateY(Math.atan2(dx, dz)).translate((dx * at) / far, 0.11, (dz * at) / far));
    const mesh = new THREE.Mesh(join(parts.map((p) => [p, 0xffffff] as const)), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    mesh.position.set(s.x, 0, s.z);
    const sign = createSign('FAN SWITCH', 1.5, '#ffffff', '#23408f');
    sign.position.set(s.x, 10.6, s.z);
    sign.rotation.y = office.routeAt(office.progressAt(s.x, 5, s.z)).yaw + Math.PI;
    group.add(mesh, sign);
    return mesh.material;
  });
  return {
    group,
    /** `flips` is the seconds each has left before it goes back. It blinks just before. */
    update(flips: readonly number[], bits: number) {
      SWITCHES.forEach((s, i) => {
        const left = flips[i] ?? 0;
        lights[i]!.color.copy(isOn(s.fan, bits) ? ON : OFF).multiplyScalar(left > 0 && left < 1.5 && left % 0.3 < 0.15 ? 0.3 : 1);
      });
    },
  };
}

const lit = () => new THREE.MeshLambertMaterial({ vertexColors: true });
function several(shape: THREE.BufferGeometry, material: THREE.Material, many: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, material, many);
  mesh.frustumCulled = false;
  return mesh;
}

/** The lights on the server room's machines, all one draw, blinking away by themselves on the graphics card. */
function blinkers(office: Office): THREE.Mesh {
  const random = dice(64);
  const lists = { position: [] as number[], tint: [] as number[], beat: [] as number[] };
  const { place, plan } = office.sectionOf('server');
  for (const o of plan.solids) {
    if (o.kind !== 'rack') continue;
    for (const side of [-1, 1]) for (let x = o.x0 + 0.9; x < o.x1 - 0.8; x += 1.25) for (let k = 0; k < 6; k++) {
      if (random() < 0.45) continue;
      const y = 1.1 + (k * o.y1) / 6 + random() * 0.5;
      const z = side < 0 ? o.z0 - 0.16 : o.z1 + 0.16;
      const wide = random() < 0.2 ? 0.8 : 0.32;
      const color = new THREE.Color([0x5dff9b, 0x5dff9b, 0x4fd8ff, 0xffb03d, 0xff5a4a][Math.floor(random() * 5)]!);
      const [fast, late] = [random() < 0.35 ? 0 : 1 + random() * 5, random() * 6];
      for (const [dx, dy] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
        const p = place.spot({ x: x + dx * wide, z });
        lists.position.push(p.x, y + dy * 0.32, p.z);
        lists.tint.push(color.r, color.g, color.b);
        lists.beat.push(fast, late);
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(lists.position, 3));
  shape.setAttribute('tint', new THREE.Float32BufferAttribute(lists.tint, 3));
  shape.setAttribute('beat', new THREE.Float32BufferAttribute(lists.beat, 2));
  return new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: `
attribute vec3 tint;
attribute vec2 beat;
uniform float time;
varying vec3 vColor;
void main() {
  vColor = tint * (beat.x == 0.0 ? 0.9 : step(0.0, sin(time * beat.x + beat.y)) * 0.95 + 0.12);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
  #include <colorspace_fragment>
}`,
  }));
}

/** The boss's fish tank: the water, and some fish going up and down it. */
function fishTank(office: Office) {
  const group = new THREE.Group();
  const { place, plan } = office.sectionOf('boss');
  const tank = place.box(plan.solids.find((s) => s.kind === 'tank')!);
  const middle = { x: (tank.x0 + tank.x1) / 2, z: (tank.z0 + tank.z1) / 2 };
  const alongX = tank.x1 - tank.x0 > tank.z1 - tank.z0;
  const long = Math.max(tank.x1 - tank.x0, tank.z1 - tank.z0);
  const [wide, deep] = [tank.x1 - tank.x0 - 0.5, tank.z1 - tank.z0 - 0.5];
  const water = new THREE.Mesh(new THREE.BoxGeometry(wide, TANK_HIGH - 5.6, deep).translate(0, (TANK_HIGH + 5) / 2, 0), new THREE.MeshBasicMaterial({ color: 0x2f9fe0, transparent: true, opacity: 0.4, depthWrite: false }));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2).translate(0, TANK_HIGH - 0.4, 0), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.55, depthWrite: false }));
  water.renderOrder = 4;
  top.renderOrder = 5;
  const body = join([
    [new THREE.SphereGeometry(0.9, 10, 8).scale(1.35, 0.9, 0.5), 0xffffff], [new THREE.ConeGeometry(0.75, 1.1, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.3).translate(-1.6, 0, 0), 0xffe0a0],
    [new THREE.SphereGeometry(0.17, 6, 5).translate(0.75, 0.2, 0.36), 0x10131c], [new THREE.SphereGeometry(0.17, 6, 5).translate(0.75, 0.2, -0.36), 0x10131c],
  ]);
  const FISH = [0xff8a3d, 0xffd23c, 0xff5f8a, 0xff8a3d, 0x9be7ff, 0xb9f59a];
  const fish = new THREE.InstancedMesh(body, new THREE.MeshBasicMaterial({ vertexColors: true }), FISH.length);
  FISH.forEach((color, i) => fish.setColorAt(i, new THREE.Color(color)));
  fish.frustumCulled = false;
  group.position.set(middle.x, 0, middle.z);
  if (!alongX) fish.rotation.y = Math.PI / 2;
  group.add(water, top, fish);
  const pose = new THREE.Object3D();
  return {
    group,
    update(time: number) {
      FISH.forEach((_, i) => {
        const t = time * (0.28 + i * 0.05) + i * 2.3;
        pose.position.set(Math.sin(t) * (long / 2 - 3.5), 9 + Math.sin(i * 2.1) * 2 + Math.sin(time * 1.3 + i) * 0.5, Math.cos(i * 1.7) * 2.8);
        pose.rotation.set(0, Math.cos(t) > 0 ? 0 : Math.PI, Math.sin(time * 7 + i) * 0.06);
        pose.scale.setScalar(0.9 + (i % 3) * 0.25);
        pose.updateMatrix();
        fish.setMatrixAt(i, pose.matrix);
      });
      fish.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The boss's clock, with a golf putter for a pendulum, and stripes on the floor under its swing. */
function bossClock(office: Office) {
  const group = new THREE.Group();
  const { pivot } = putterAt(office, 0)!;
  const { place } = office.sectionOf('boss');
  const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
  const face = new THREE.Mesh(join([
    [box(7.5, 7.5, 2.4, 0, 3), 0x7a4526], [box(8.2, 0.7, 3, 0, 6.9), 0xe0b050], [box(8.2, 0.7, 3, 0, -0.9), 0xe0b050],
    ...[-1, 1].flatMap((side) => [
      [new THREE.CylinderGeometry(3, 3, 0.2, 24).rotateX(Math.PI / 2).translate(0, 3, side * 1.25), 0xfff3d0], [box(0.35, 2.2, 0.1, 0, 3.9, side * 1.42), 0x1a1d28], [box(0.35, 1.7, 0.1, side * 0.6, 3.3, side * 1.42), 0x1a1d28],
    ] as const),
    [new THREE.CylinderGeometry(0.4, 0.4, 3, 8).translate(0, 8, 0), 0xe0b050],
  ]), paint);
  const putter = new THREE.Mesh(join([
    [new THREE.CylinderGeometry(0.26, 0.26, PUTTER_LONG - 1, 8).translate(0, -(PUTTER_LONG - 1) / 2, 0), 0xeef2fa], [new THREE.CylinderGeometry(0.5, 0.42, 5, 8).translate(0, -3, 0), 0xc4281f],
    [box(1.4, 1.6, 5.2, 0, -PUTTER_LONG, 0.9), 0xd8a850], [box(1.7, 0.5, 5.4, 0, -PUTTER_LONG - 0.7, 0.9), 0xfff3d0],
  ]), paint);
  for (const mesh of [face, putter]) {
    mesh.position.set(pivot.x, pivot.y, pivot.z);
    group.add(mesh);
  }
  const across = place.way(1, 0);
  // So its own x is the way it swings.
  const yaw = Math.atan2(-across.z, across.x);
  face.rotation.y = yaw;
  putter.rotation.order = 'YXZ';
  putter.rotation.y = yaw;
  const stripes: (readonly [THREE.BufferGeometry, number])[] = [];
  for (let x = -16; x <= 16; x += 4) stripes.push([new THREE.PlaneGeometry(2.4, 1.1).rotateX(-Math.PI / 2).translate(x, 0.2, 0), 0xffd23c]);
  const floor = new THREE.Mesh(join(stripes), paint);
  floor.position.set(pivot.x, 0, pivot.z);
  floor.rotation.y = yaw;
  group.add(floor);
  return { group, update(time: number) { putter.rotation.z = putterAt(office, time)!.lean; } };
}

export function createGadgets(office: Office) {
  const { cups: CUPS, drawers: DRAWERS, drips: DRIPS, tapes: TAPES } = office;
  const group = new THREE.Group();
  const pose = new THREE.Object3D();
  const put = (mesh: THREE.InstancedMesh, i: number) => {
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  };
  const { group: hung, update: updateCords } = cords(office);
  const [lights, tank, clock] = [blinkers(office), fishTank(office), bossClock(office)];

  // Drawers, open, with things sticking out of them, and a glow from the floor up to show how high they count.
  const drawer = join([
    [box(3, 0.16, 2.2, 0, -0.7), 0x9a6a3a], [box(3, 1.4, 0.16, 0, 0, 1.1), 0xf2a03d], [box(3, 1.1, 0.16, 0, -0.15, -1.1), 0xc98a4a], [box(0.16, 1.1, 2.2, 1.5, -0.15), 0xc98a4a], [box(0.16, 1.1, 2.2, -1.5, -0.15), 0xc98a4a],
    [box(0.9, 0.24, 0.3, 0, 0, 1.3), 0xfff3c4], [box(0.9, 0.9, 0.08, -0.8, 0.35, 0.1).rotateZ(0.2), 0xffe14d], [new THREE.TorusGeometry(0.42, 0.09, 5, 12).translate(0.15, 0.6, -0.2), 0xff5f8a], [box(0.12, 1.2, 0.12, 0.95, 0.5, 0.2), 0xdfe7f5], [box(0.12, 1, 0.12, 1.25, 0.45, 0.2), 0xdfe7f5],
  ]);
  const drawers = several(drawer, new THREE.MeshBasicMaterial({ vertexColors: true }), DRAWERS.length);
  const beams = several(new THREE.CylinderGeometry(0.9, 1.5, 16, 10, 1, true).translate(0, 8, 0), new THREE.MeshBasicMaterial({ color: 0xffc04a, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), DRAWERS.length);
  beams.renderOrder = 4;

  // Tape: the rolls go round, over a ring on the floor that shows how near you have to be.
  const roll = join([[new THREE.TorusGeometry(1.05, 0.42, 8, 18), 0xffe9a0], [new THREE.CylinderGeometry(0.66, 0.66, 0.7, 12).rotateX(Math.PI / 2), 0x4f86c6], [box(0.3, 1.1, 0.8), 0xffffff]]);
  const rolls = several(roll, new THREE.MeshBasicMaterial({ vertexColors: true }), TAPES.length);
  const near = several(new THREE.RingGeometry(TAPE_NEAR - 0.35, TAPE_NEAR, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.5, depthWrite: false }), TAPES.length);
  TAPES.forEach((t, i) => {
    pose.position.set(t.x, 0.12, t.z);
    pose.rotation.set(0, 0, 0);
    pose.scale.setScalar(1);
    put(near, i);
  });

  // Mugs, full to the top.
  const mug = join([
    [new THREE.CylinderGeometry(CUP.radius, CUP.radius * 0.88, CUP.high, 14).translate(0, CUP.high / 2, 0), 0xf4f1e8], [new THREE.CylinderGeometry(CUP.radius + 0.02, CUP.radius + 0.02, 0.5, 14).translate(0, CUP.high * 0.55, 0), 0xe5484d],
    [new THREE.CylinderGeometry(CUP.radius * 0.86, CUP.radius * 0.86, 0.06, 14).translate(0, CUP.high + 0.02, 0), 0x5a3014], [new THREE.TorusGeometry(0.66, 0.17, 6, 12).translate(CUP.radius + 0.3, CUP.high / 2, 0), 0xf4f1e8],
  ]);
  const mugs = several(mug, lit(), CUPS.length);
  CUPS.forEach((c, i) => {
    pose.position.set(c.x, c.y, c.z);
    pose.rotation.set(0, i * 1.9, 0);
    put(mugs, i);
  });

  // Drips.
  const EACH = 7;
  const drops = several(new THREE.SphereGeometry(0.42, 7, 6).scale(1, 1.7, 1), new THREE.MeshBasicMaterial({ color: 0xb06a34 }), DRIPS.length * EACH);
  const streams = several(new THREE.CylinderGeometry(0.5, 1.5, 26, 10, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ color: 0x9a5a28, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), DRIPS.length);
  streams.renderOrder = 4;
  DRIPS.forEach((d, i) => {
    pose.position.set(d.x, 0, d.z);
    pose.rotation.set(0, 0, 0);
    put(streams, i);
  });

  const papers = several(new THREE.PlaneGeometry(2.2, 2.9), new THREE.MeshBasicMaterial({ color: 0xfaf6ea, side: THREE.DoubleSide }), MOST_SHEETS);
  /** One of each that's flying about, by number. */
  const shapes = [STICKY, BAND, CLIP].map(supplyShape);
  const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
  const flying = new Map<number, THREE.Mesh>();
  group.add(hung, lights, tank.group, clock.group, drawers, beams, rolls, near, mugs, drops, streams, papers);

  return {
    group,
    /** `swing` is how long the race has been going, for the boss's clock, and `looked` says whether you've just looked in a drawer. */
    update(time: number, { swing, flips, bits, sheets, shots, looked }: { swing: number; flips: readonly number[]; bits: number; sheets: readonly Sheet[]; shots: readonly { n: number; kind: number; x: number; y: number; z: number }[]; looked: (drawer: number) => boolean }) {
      updateCords(flips, bits);
      (lights.material as THREE.ShaderMaterial).uniforms.time!.value = time;
      tank.update(time);
      clock.update(swing);
      DRAWERS.forEach((d, i) => {
        const size = looked(i) ? 0.35 : 1;
        pose.position.set(d.x, 7 + Math.sin(time * 2 + i) * 0.4, d.z);
        pose.rotation.set(0.15, time * 0.9 + i, 0);
        pose.scale.setScalar(size * 0.95);
        put(drawers, i);
        pose.position.y = 0;
        pose.rotation.set(0, 0, 0);
        pose.scale.set(size === 1 ? 1 : 0, 1, size === 1 ? 1 : 0);
        put(beams, i);
      });
      TAPES.forEach((t, i) => {
        pose.position.set(t.x + 0.5, 6, t.z);
        pose.rotation.set(0, 0, -time * 1.6);
        pose.scale.setScalar(1);
        put(rolls, i);
      });
      DRIPS.forEach((d, i) => {
        for (let k = 0; k < EACH; k++) {
          const t = (time * 0.85 + k / EACH + i * 0.31) % 1;
          pose.position.set(d.x + Math.sin(k * 7) * 0.35, 26 * (1 - t * t), d.z + Math.cos(k * 5) * 0.35);
          pose.rotation.set(0, 0, 0);
          put(drops, i * EACH + k);
        }
      });
      papers.count = Math.min(sheets.length, MOST_SHEETS);
      sheets.slice(0, papers.count).forEach((s, i) => {
        pose.position.set(s.x, Math.max(0.15, s.y), s.z);
        pose.rotation.set(s.age * 3.1 + 0.6, s.age * 1.7, Math.sin(s.age * 5) * 0.5);
        put(papers, i);
      });
      const seen = new Set<number>();
      for (const s of shots) {
        seen.add(s.n);
        let mesh = flying.get(s.n);
        if (!mesh) {
          mesh = new THREE.Mesh(shapes[s.kind], paint);
          mesh.scale.setScalar(1.5);
          flying.set(s.n, mesh);
          group.add(mesh);
        }
        mesh.position.set(s.x, s.y, s.z);
        mesh.rotation.set(time * 7, time * 11, 0);
      }
      for (const [n, mesh] of flying) {
        if (seen.has(n)) continue;
        group.remove(mesh);
        flying.delete(n);
      }
    },
    dispose() {
      for (const shape of shapes) shape.dispose();
      paint.dispose();
    },
  };
}
