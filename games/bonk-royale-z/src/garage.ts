import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Arena } from './arena.ts';
import { ARROW_COLOR, ARROW_OVER, arrowAt, paintOf, piecesOf, Rig, WHEEL_TURN, wheelPieces, WHEELS } from './bodywork.ts';
import type { Piece, Shape } from './bodywork.ts';
import { BODIES, wheelOf } from './coachwork.ts';
import type { Detail } from './detail.ts';
import { painted } from './models.ts';
import { Clay, clayMaterial, lightShadow, sculptureWithShadow, tinted } from './sculpt.ts';
import type { Sculpture } from './sculpt.ts';
import { arrowShape } from './spectacles.ts';
import { VEHICLES } from './vehicles.ts';
import type { Seen, VehicleKind } from './vehicles.ts';
import { clayShape } from './versions.ts';

/**
 * Draws the vehicles (see vehicles.ts, bodywork.ts for what the simple ones are made of, and
 * coachwork.ts for the high-poly ones). Each one's body is a single shape with its colors painted
 * on, shared by every other one like it, so it's cheap to draw on a Chromebook. The wheels, the
 * simple ones' lamps and the bouncing arrow are drawn on their own.
 */

/** Further away than this one isn't drawn at all, and further than this it's only its body. */
const SHOW = 170;
const DETAIL = 60;
/** The arrows show from further away, so you can find a ride. */
const ARROW_SHOW = 130;

/** Low-poly on purpose: there can be a few in view at once. */
const SHAPES: Record<Shape, THREE.BufferGeometry> = {
  box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 14, 9), drum: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 10),
};
const merge = (pieces: Piece[], paint: number) => mergeGeometries(pieces.map((p) => painted(SHAPES[p.shape], p.color === 'paint' ? paint : p.color, p.at, p.size, p.turn)));

interface Model {
  group: THREE.Group;
  wheels: THREE.Group;
  turns: { mesh: THREE.Mesh; radius: number; front: boolean }[];
  lamps: THREE.Mesh;
  rig: Rig;
  /** How far it's raised to ride over a big hill's bumps (see bumps.ts). */
  raised: number;
  version: Detail;
  detail(version: Detail): void;
}

/** The high-poly bodies, kept for the next map. Everything but the color is shared between one kind's paints. */
const bodies = new Map<string, Sculpture>();
const paintedBodies = new Map<string, THREE.BufferGeometry>();
function bodyOf(kind: VehicleKind, version: Detail): Sculpture {
  const key = `${kind}/${version}`;
  let body = bodies.get(key);
  if (!body) {
    const c = new Clay(version, 0.65);
    BODIES[kind](c);
    body = c.build();
    if (version === 'full') body = sculptureWithShadow(body, bodyOf(kind, 'lighter'));
    bodies.set(key, body);
  }
  return body;
}
/** One kind's body in this version and paint. */
export function bodyShape(kind: VehicleKind, version: Detail, color: number): THREE.BufferGeometry {
  if (version === 'simple') return merge(piecesOf(kind), color);
  const key = `${kind}/${version}/${color}`;
  let shape = paintedBodies.get(key);
  if (!shape) paintedBodies.set(key, shape = tinted(bodyOf(kind, version), { paint: color }));
  return shape;
}
/** One of a kind's wheels, `radius` by `wide`, its axle along x. */
export const wheelShape = (kind: VehicleKind, version: Detail, radius: number, wide: number): THREE.BufferGeometry =>
  (version === 'simple' ? merge(wheelPieces(radius, wide), 0).rotateZ(Math.PI / 2) : clayShape(`wheel ${kind} ${radius} ${wide}`, version, wheelOf(kind, radius, wide), 0.7));

/**
 * `detail` picks the version to draw one in, this far from the camera and drawn in that version now.
 * `best` is the best version there is now.
 */
export function createGarage(scene: THREE.Scene, arena: Arena, detail: (x: number, y: number, z: number, was: Detail) => Detail, best: () => Detail, bumpUnder: (x: number, y: number, z: number, reach: number) => number = () => 0) {
  const bodyLook = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 });
  const wheelLook = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const lampLook = new THREE.MeshBasicMaterial({ vertexColors: true });
  const shapes = new Map<string, THREE.BufferGeometry>();
  const shared = (key: string, make: () => THREE.BufferGeometry) => {
    let shape = shapes.get(key);
    if (!shape) shapes.set(key, shape = make());
    return shape;
  };

  function build(kind: VehicleKind, id: number): Model {
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    const paint = paintOf(kind, id);
    const body = new THREE.Mesh(shared(`${kind}/${paint}`, () => merge(piecesOf(kind).filter((p) => !p.lamp), paint)), bodyLook);
    lightShadow(body).castShadow = body.receiveShadow = true;
    const lit = piecesOf(kind).filter((p) => p.lamp);
    // The go-kart and some others have no lamps, so an empty mesh stands in for them.
    const lamps = lit.length > 0 ? new THREE.Mesh(shared(`${kind}/lamps`, () => merge(lit, paint)), lampLook) : new THREE.Mesh();
    const wheels = new THREE.Group();
    const simpleBody = body.geometry;
    const simpleWheel = (radius: number, wide: number) => shared(`wheel/${radius}/${wide}`, () => wheelShape(kind, 'simple', radius, wide));
    const turns = WHEELS[kind].map(({ x, z, radius, wide, front }) => {
      const mesh = lightShadow(new THREE.Mesh(simpleWheel(radius, wide), wheelLook));
      mesh.position.set(x, radius, z);
      mesh.rotation.order = 'YXZ';
      mesh.castShadow = true;
      wheels.add(mesh);
      return { mesh, radius, front };
    });
    group.add(body, lamps, wheels);
    scene.add(group);
    return {
      group, wheels, turns, lamps, rig: new Rig(kind), raised: 0, version: 'simple',
      detail(version) {
        if (version === this.version) return;
        this.version = version;
        const simple = version === 'simple';
        body.geometry = simple ? simpleBody : bodyShape(kind, version, paint);
        body.material = simple ? bodyLook : clayMaterial();
        turns.forEach(({ mesh, radius }, i) => {
          const { wide } = WHEELS[kind][i]!;
          mesh.geometry = simple ? simpleWheel(radius, wide) : wheelShape(kind, version, radius, wide);
          mesh.material = simple ? wheelLook : clayMaterial();
        });
      },
    };
  }

  const models = new Map<number, Model>();
  const plainArrow = mergeGeometries([
    new THREE.ConeGeometry(0.34, 0.5, 4).rotateX(Math.PI).translate(0, 0.25, 0), new THREE.BoxGeometry(0.2, 0.42, 0.2).translate(0, 0.7, 0),
  ].map((g) => (g.index ? g.toNonIndexed() : g)));
  const arrowLook = new THREE.MeshStandardMaterial({ color: ARROW_COLOR, emissive: ARROW_COLOR, emissiveIntensity: 0.9, roughness: 0.5 });
  const arrows = new THREE.InstancedMesh(plainArrow, arrowLook, Math.max(1, arena.vehicles.length));
  arrows.frustumCulled = false;
  arrows.count = 0;
  scene.add(arrows);
  const place = new THREE.Object3D();
  const at = new THREE.Vector3();

  return {
    /** Draws every vehicle there is, seen from `viewer`. The arrows over empty ones are left out while you're driving. */
    show(vehicles: readonly Seen[], viewer: { x: number; y: number; z: number }, dt: number, time: number, withArrows: boolean) {
      const here = new Set(vehicles.map((v) => v.id));
      for (const [id, { group }] of models) if (!here.has(id)) group.visible = false;
      let n = 0;
      const simple = best() === 'simple';
      arrows.geometry = simple ? plainArrow : clayShape('arrow', 'lighter', arrowShape);
      arrows.material = simple ? arrowLook : clayMaterial();
      for (const v of vehicles) {
        const far = Math.hypot(v.x - viewer.x, v.z - viewer.z);
        let model = models.get(v.id);
        if (!model) {
          if (far > SHOW) continue;
          models.set(v.id, model = build(v.kind, v.id));
        }
        // From up on the giant pigeon it's too far off for the small bits.
        const close = Math.hypot(far, v.y - viewer.y) < DETAIL;
        const { group, wheels, turns, lamps, rig } = model;
        group.visible = far < SHOW;
        if (!group.visible) continue;
        const stance = rig.step(arena, v, dt, time);
        model.raised += (bumpUnder(v.x, v.y, v.z, VEHICLES[v.kind].radius * 0.8) - model.raised) * (1 - Math.exp(-12 * dt));
        group.position.set(v.x, v.y + stance.lift + model.raised, v.z);
        group.rotation.set(stance.pitch, v.yaw, stance.roll);
        model.detail(detail(v.x, v.y + 0.6, v.z, model.version));
        wheels.visible = close;
        // The high-poly body has its lamps in it.
        lamps.visible = close && model.version === 'simple';
        if (wheels.visible) for (const { mesh, radius, front } of turns) mesh.rotation.set(stance.spin / radius, front ? -stance.steer * WHEEL_TURN : 0, 0);
        if (!withArrows || v.driver || v.passenger || v.mode !== 0 || far > ARROW_SHOW) continue;
        const { up, turn } = arrowAt(v.id, time);
        place.position.set(v.x, v.y + ARROW_OVER[v.kind] + up, v.z);
        place.rotation.set(0, turn, 0);
        // Bigger from far off, so it still catches the eye.
        place.scale.setScalar(1 + Math.max(0, far - 25) * 0.012);
        place.updateMatrix();
        arrows.setMatrixAt(n++, place.matrix);
      }
      arrows.count = n;
      arrows.instanceMatrix.needsUpdate = true;
    },
    /** Where someone in one sits (0 is the driver's seat), as it's drawn right now, and how it's tipped. */
    seat(id: number, kind: VehicleKind, seat = 0): { x: number; y: number; z: number; pitch: number; roll: number } | null {
      const model = models.get(id);
      if (!model?.group.visible) return null;
      const [left, up, ahead] = VEHICLES[kind].seats[seat]!;
      const { group } = model;
      group.updateMatrixWorld();
      group.localToWorld(at.set(left, up, ahead));
      return { x: at.x, y: at.y, z: at.z, pitch: group.rotation.x, roll: group.rotation.z };
    },
    rig: (id: number): Rig | undefined => models.get(id)?.rig,
  };
}
