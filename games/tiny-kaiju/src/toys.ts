import * as THREE from 'three';
import { angleTo } from './physics.ts';
import { painted, Sculpture } from './shapes.ts';
import type { FlyingView, State, Throwable, UnitView } from './shared.ts';
import { partAt } from './track.ts';
import { TRAIN_PARTS } from './tuning.ts';

/** The model train, the toy army, their foam darts, and whatever crabs are throwing about. */

const GREEN = 0x4f9a48;
const DEEP = 0x376f35;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A little green tank, like the ones that come in a bag. The turret turns by itself. */
function tankShapes(): { body: Sculpture; turret: Sculpture } {
  const body = new Sculpture().box(GREEN, [0, 0.24, 0], [0.5, 0.2, 0.78]).box(GREEN, [0, 0.3, 0.3], [0.46, 0.14, 0.24], [0.5, 0, 0]);
  for (const x of [-0.31, 0.31]) {
    body.box(DEEP, [x, 0.17, 0], [0.17, 0.24, 0.74]);
    for (const z of [-0.37, 0.37]) body.tube(DEEP, [x, 0.17, z], [0.12, 0.17, 0.12], { sides: 10, turn: [0, 0, Math.PI / 2] });
    for (const z of [-0.24, 0, 0.24]) body.tube(0x7cc46c, [x * 1.29, 0.17, z], [0.075, 0.03, 0.075], { sides: 8, turn: [0, 0, Math.PI / 2] });
  }
  const turret = new Sculpture().tube(GREEN, [0, 0.43, -0.04], [0.23, 0.2, 0.23], { top: 0.85, sides: 12 }).tube(DEEP, [0, 0.45, 0.34], [0.06, 0.5, 0.06], { sides: 8, turn: [Math.PI / 2, 0, 0] })
    .tube(0xff8a3d, [0, 0.45, 0.6], [0.085, 0.09, 0.085], { sides: 10, turn: [Math.PI / 2, 0, 0] }).tube(0x7cc46c, [0.05, 0.55, -0.08], [0.09, 0.05, 0.09], { sides: 10 });
  return { body, turret };
}

/** What a crab might be holding, or have thrown. Drawn around its middle. */
export function createProp(what: Throwable): THREE.Mesh {
  const s = new Sculpture();
  if (what === 'car') {
    s.box(0xe5484d, [0, -0.03, 0], [0.47, 0.21, 0.88]).box(0xe5484d, [0, 0.14, -0.05], [0.39, 0.18, 0.47]).box(0x9fd4ee, [0, 0.14, -0.05], [0.42, 0.13, 0.36]).box(0xfff3b0, [0, -0.01, 0.45], [0.36, 0.07, 0.02]);
    for (const x of [-0.23, 0.23]) for (const z of [-0.27, 0.27]) s.tube(0x24282e, [x, -0.13, z], [0.12, 0.09, 0.12], { sides: 10, turn: [0, 0, Math.PI / 2] });
  } else if (what === 'tree') {
    s.tube(0x7a5236, [0, -0.36, 0], [0.09, 0.4, 0.09], { sides: 7 }).ball(0x4fa65b, [0, 0.06, 0], [0.4, 0.4, 0.4]).ball(0x7cc05a, [0.06, 0.4, 0], [0.27, 0.28, 0.27]);
  } else {
    const { body, turret } = tankShapes();
    s.add(body.shape(), GREEN, [0, -0.3, 0]).add(turret.shape(), 0x5fae55, [0, -0.3, 0]);
  }
  return s.mesh();
}

export const PROP_COLORS: Record<Throwable, number> = { car: 0xe5484d, tree: 0x4fa65b, tank: GREEN };

function trainParts(): THREE.Mesh[] {
  const wheels = (s: Sculpture) => {
    s.box(0x2b2f36, [0, 0.16, 0], [0.4, 0.09, 0.92]);
    for (const x of [-0.21, 0.21]) for (const z of [-0.28, 0.28]) s.tube(0x1c2026, [x, 0.13, z], [0.13, 0.07, 0.13], { sides: 12, turn: [0, 0, Math.PI / 2] }).tube(0xf2b632, [x * 1.18, 0.13, z], [0.05, 0.03, 0.05], { sides: 8, turn: [0, 0, Math.PI / 2] });
    return s;
  };
  const engine = wheels(new Sculpture()).tube(0xd63c3c, [0, 0.42, 0.16], [0.23, 0.66, 0.23], { sides: 16, turn: [Math.PI / 2, 0, 0] }).tube(0x2b2f36, [0, 0.42, 0.5], [0.2, 0.05, 0.2], { sides: 16, turn: [Math.PI / 2, 0, 0] })
    .box(0xd63c3c, [0, 0.5, -0.3], [0.5, 0.56, 0.38]).box(0x9fd4ee, [0, 0.62, -0.3], [0.53, 0.2, 0.22]).box(0x2b2f36, [0, 0.82, -0.3], [0.6, 0.07, 0.5]);
  engine.tube(0x2b2f36, [0, 0.76, 0.32], [0.075, 0.28, 0.075], { top: 1.6, sides: 12 }).ball(0xf2b632, [0, 0.67, 0.05], [0.1, 0.1, 0.1]).ball(0xfff3b0, [0, 0.42, 0.54], [0.09, 0.09, 0.05]).box(0xf2b632, [0, 0.12, 0.52], [0.42, 0.13, 0.12], [0.5, 0, 0]);
  const logs = wheels(new Sculpture()).box(0x3f7fd6, [0, 0.27, 0], [0.5, 0.14, 0.88]);
  for (const [x, y] of [[-0.12, 0.44], [0.12, 0.44], [0, 0.62]] as const) logs.tube(0xa9744a, [x, y, 0], [0.12, 0.8, 0.12], { sides: 9, turn: [Math.PI / 2, 0, 0] }).tube(0xe8c795, [x, y, 0], [0.09, 0.82, 0.09], { sides: 9, turn: [Math.PI / 2, 0, 0] });
  const sweets = wheels(new Sculpture()).box(0xf2b632, [0, 0.4, 0], [0.5, 0.4, 0.88]);
  for (let i = 0; i < 9; i++) sweets.ball([0xff8cc6, 0x8bd3a0, 0xffffff, 0x6fb7d6, 0xe5484d][i % 5]!, [((i % 3) - 1) * 0.15, 0.62, (Math.floor(i / 3) - 1) * 0.26], [0.12, 0.12, 0.13]);
  const caboose = wheels(new Sculpture()).box(0x2f9e8f, [0, 0.46, 0], [0.5, 0.52, 0.8]).box(0x9fd4ee, [0, 0.54, 0], [0.53, 0.2, 0.5]).box(0xfff6e2, [0, 0.75, 0], [0.6, 0.07, 0.94]).box(0x2f9e8f, [0, 0.86, 0], [0.32, 0.17, 0.36]);
  return [engine, logs, sweets, caboose].slice(0, TRAIN_PARTS).map((s) => s.mesh());
}

type Moment = { a: State; b: State; t: number };

export function createToys(scene: THREE.Scene, puff: (x: number, y: number, z: number, count: number, size: number, speed: number) => void, burst: (at: { x: number; y: number; z: number }, color: number) => void) {
  const train = trainParts();
  scene.add(...train);
  /** Where each part was last drawn, for the bits that fly off when it hits something. */
  const wrecked = train.map(() => null as { x: number; y: number; z: number } | null);
  let engine = 0;
  let steamAt = 0;
  let tumble = 0;

  const shapes = tankShapes();
  const [bodyShape, turretShape] = [shapes.body.shape(), shapes.turret.shape()];
  const heli = new Sculpture().ball(GREEN, [0, 0.1, 0.08], [0.32, 0.3, 0.44]).ball(0x9fd4ee, [0, 0.16, 0.3], [0.25, 0.21, 0.26]).box(DEEP, [0, 0.14, -0.55], [0.1, 0.12, 0.7]).box(GREEN, [0, 0.3, -0.86], [0.05, 0.34, 0.2]).tube(DEEP, [0, 0.42, 0], [0.04, 0.16, 0.04], { sides: 6 });
  for (const x of [-0.24, 0.24]) heli.box(DEEP, [x, -0.3, 0.05], [0.05, 0.05, 0.8]).box(DEEP, [x * 0.8, -0.2, 0.05], [0.04, 0.2, 0.04]);
  const heliShape = heli.tube(0xff8a3d, [0, -0.08, 0.5], [0.07, 0.24, 0.07], { sides: 8, turn: [Math.PI / 2, 0, 0] }).shape();
  const rotorShape = new Sculpture().box(DEEP, [0, 0, 0], [1.7, 0.03, 0.13]).box(DEEP, [0, 0, 0], [0.13, 0.03, 1.7]).shape();
  const chuteShape = new Sculpture().add(new THREE.SphereGeometry(0.85, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), 0xfff6e2, [0, 1.1, 0]).add(new THREE.SphereGeometry(0.86, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.18), 0xe5484d, [0, 1.1, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) chuteShape.box(0xffffff, [x * 0.33, 0.92, z * 0.33], [0.02, 1.1, 0.02], [z * 0.42, 0, x * -0.42]);
  const chute = chuteShape.shape();
  const clone = (shape: THREE.BufferGeometry) => {
    const mesh = new THREE.Mesh(shape, painted);
    mesh.castShadow = true;
    return mesh;
  };
  /** A glow at the end of the barrel, which is the warning that it's about to fire. */
  const hot = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  const glowShape = new THREE.SphereGeometry(0.13, 10, 8);

  function createUnit(kind: UnitView['kind']) {
    const group = new THREE.Group();
    const body = clone(kind === 'tank' ? bodyShape : heliShape);
    const top = clone(kind === 'tank' ? turretShape : rotorShape);
    if (kind === 'heli') top.position.y = 0.52;
    const glow = new THREE.Mesh(glowShape, hot);
    const parachute = clone(chute);
    group.add(body, top, glow, parachute);
    // A bit bigger than they really are, like the monsters.
    group.scale.setScalar(1.25);
    scene.add(group);
    return { group, body, top, glow, parachute, kind };
  }
  const units = new Map<number, ReturnType<typeof createUnit>>();

  const dartShape = new Sculpture().tube(0xff8a3d, [0, 0, -0.03], [0.075, 0.36, 0.075], { sides: 8, turn: [Math.PI / 2, 0, 0] }).ball(0x3f7fd6, [0, 0, 0.18], [0.1, 0.1, 0.09]).shape();
  const flying = new Map<number, { mesh: THREE.Mesh; what: FlyingView['what'] }>();
  // Drawn from the start, out of sight, so the first of each doesn't make the game stutter.
  const spare = createUnit('tank');
  spare.group.visible = false;

  function showTrain(state: State, moment: Moment, engineAt: number, dt: number, time: number) {
    const { train: view } = state;
    const past = moment.b.train.wreck;
    if (past || view.wreck) {
      tumble += dt;
      train.forEach((mesh, i) => {
        const [a, b] = [moment.a.train.wreck?.[i], past?.[i]];
        const part = b ?? null;
        if (past && !part && wrecked[i]) {
          burst(wrecked[i]!, [0xd63c3c, 0x3f7fd6, 0xf2b632, 0x2f9e8f][i]!);
          wrecked[i] = null;
        }
        // The rest of it stays put until the news is old enough to draw.
        if (!past) return;
        mesh.visible = part !== null;
        if (!part) return;
        const from = a ?? part;
        mesh.position.set(mix(from[0], part[0], moment.t), Math.abs(Math.sin(tumble * 9 + i)) * 0.25, mix(from[1], part[1], moment.t));
        mesh.rotation.set(0, from[2] + angleTo(from[2], part[2]) * moment.t, Math.sin(tumble * 7 + i * 2) * 0.5, 'YXZ');
        wrecked[i] = { x: mesh.position.x, y: 0.4, z: mesh.position.z };
      });
      return;
    }
    tumble = 0;
    const shown = !view.away;
    wrecked.forEach((at, i) => {
      if (at) burst(at, 0x8a5a3c);
      wrecked[i] = null;
    });
    if (shown && !train[0]!.visible) puff(partAt(engineAt, 0).x, 0.3, partAt(engineAt, 0).z, 8, 0.4, 2);
    // It glides to where it should be, unless it's a long way off.
    const off = engineAt - engine;
    engine = Math.abs(off) > 2 ? engineAt : engine + off * (1 - Math.exp(-25 * dt));
    train.forEach((mesh, i) => {
      mesh.visible = shown;
      const at = partAt(engine, i);
      mesh.position.set(at.x, view.running ? Math.abs(Math.sin(time * 14 + i)) * 0.02 : 0, at.z);
      mesh.rotation.set(0, at.yaw, view.running ? Math.sin(time * 9 + i * 1.7) * 0.025 : 0);
    });
    if (shown && view.running && time > steamAt) {
      steamAt = time + 0.28;
      const at = partAt(engine, 0);
      puff(at.x + Math.sin(at.yaw) * 0.32, 1.1, at.z + Math.cos(at.yaw) * 0.32, 1, 0.2, 0.3);
    }
  }

  function showArmy(moment: Moment, stiff: boolean, time: number) {
    const now = moment.b.army;
    for (const u of now) {
      const was = moment.a.army.find((o) => o.n === u.n) ?? u;
      let one = units.get(u.n);
      if (!one) units.set(u.n, one = createUnit(u.kind));
      const { t } = moment;
      const bob = u.kind === 'heli' && !stiff ? Math.sin(time * 2.6 + u.n) * 0.12 : 0;
      one.group.position.set(mix(was.x, u.x, t), mix(was.y, u.y, t) + bob, mix(was.z, u.z, t));
      const yaw = was.yaw + angleTo(was.yaw, u.yaw) * t;
      const aim = was.aim + angleTo(was.aim, u.aim) * t;
      one.body.rotation.y = yaw;
      one.top.rotation.y = u.kind === 'tank' ? aim : stiff ? 0.4 : time * 26;
      one.parachute.visible = u.landing;
      one.parachute.rotation.z = Math.sin(time * 3 + u.n) * 0.12;
      one.glow.visible = u.aiming;
      one.glow.scale.setScalar(0.8 + Math.sin(time * 30) * 0.45);
      const [out, up] = u.kind === 'tank' ? [0.7, 0.45] : [0.68, -0.08];
      one.glow.position.set(Math.sin(aim) * out, up, Math.cos(aim) * out);
    }
    for (const [n, one] of units) {
      if (now.some((u) => u.n === n)) continue;
      scene.remove(one.group);
      units.delete(n);
    }
  }

  function showFlying(moment: Moment, time: number) {
    const now = moment.b.flying;
    for (const f of now) {
      const was = moment.a.flying.find((o) => o.n === f.n) ?? f;
      let one = flying.get(f.n);
      if (!one) {
        one = { mesh: f.what === 'dart' ? clone(dartShape) : createProp(f.what), what: f.what };
        if (f.what === 'dart') one.mesh.scale.setScalar(1.5);
        flying.set(f.n, one);
        scene.add(one.mesh);
      }
      const { t } = moment;
      one.mesh.position.set(mix(was.x, f.x, t), mix(was.y, f.y, t), mix(was.z, f.z, t));
      one.mesh.rotation.set(f.what === 'dart' ? 0 : time * 9, f.yaw, 0, 'YXZ');
    }
    for (const [n, one] of flying) {
      if (now.some((f) => f.n === n)) continue;
      if (one.what !== 'dart') {
        const { x, y, z } = one.mesh.position;
        burst({ x, y: Math.max(0.1, y), z }, PROP_COLORS[one.what]);
        one.mesh.geometry.dispose();
      }
      scene.remove(one.mesh);
      flying.delete(n);
    }
  }

  return {
    /** `engineAt` is how far round the track the engine is right now. The rest is drawn as it was at `moment`, like the other players. */
    show(state: State, moment: Moment, engineAt: number, dt: number, time: number) {
      const stiff = state.dad?.stage === 'look';
      showTrain(state, moment, engineAt, dt, time);
      showArmy(moment, stiff, time);
      showFlying(moment, time);
    },
  };
}
