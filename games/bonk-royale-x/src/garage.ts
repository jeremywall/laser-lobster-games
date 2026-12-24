import type { InstancedMesh, TransformNode } from '@babylonjs/core';
import { Vector3 } from '@babylonjs/core';
import type { Arena } from './arena.ts';
import { ARROW_COLOR, ARROW_OVER, arrowAt, paintOf, piecesOf, Rig, WHEEL_TURN, wheelPieces, WHEELS } from './bodywork.ts';
import type { Piece, Shape } from './bodywork.ts';
import { bake, caster, Copies, Geo, paint, part, pivot, placeAt, shapes, shine, show, toWorld } from './engine.ts';
import { VEHICLES } from './vehicles.ts';
import type { Seen, VehicleKind } from './vehicles.ts';

/**
 * Draws the vehicles (see vehicles.ts, and bodywork.ts for what they're made of). Each one's parts
 * are baked together, and identical ones share the result, so a car costs a mesh or two. The wheels
 * are on their own, and the bouncing arrows are all drawn at once.
 */

/** Further away than this one isn't drawn at all, and further than this its wheels aren't. */
const SHOW = 220;
const DETAIL = 90;
/** The arrows show from further away, so you can find a ride. */
const ARROW_SHOW = 150;

const SHAPES: Record<Shape, Geo> = {
  box: shapes.box(1, 1, 1), ball: shapes.sphere(1, 12), drum: shapes.cylinder(1, 1, 1, 24), cone: shapes.cone(1, 1, 16),
};
/** How it shines: the bright paint is glossy and the silver bits are chrome. */
function lookOf(p: Piece, color: number) {
  if (p.lamp) return paint(color, 0.3, 0, 1.6);
  if (p.color === 'paint') return paint(color, 0.22, 0.12);
  return color === 0xc3cbd3 ? paint(color, 0.22, 0.85) : paint(color, 0.65);
}

interface Model { group: TransformNode; wheels: TransformNode; turns: { node: TransformNode; radius: number; front: boolean }[]; rig: Rig }

export function createGarage(arena: Arena) {
  const assemble = (root: TransformNode, pieces: Piece[], color: number): InstancedMesh[] => {
    for (const p of pieces) part(root, SHAPES[p.shape], lookOf(p, p.color === 'paint' ? color : p.color), p.at, p.size, p.turn);
    return bake(root);
  };

  function build(kind: VehicleKind, id: number): Model {
    const group = pivot(null, 0, 0, 0, 'vehicle');
    const color = paintOf(kind, id);
    assemble(pivot(group), piecesOf(kind), color);
    const wheels = pivot(group);
    const turns = WHEELS[kind].map(({ x, z, radius, wide, front }) => {
      const node = pivot(wheels, x, radius, z);
      const tire = pivot(node);
      assemble(tire, wheelPieces(radius, wide), color);
      tire.rotation.z = Math.PI / 2;
      return { node, radius, front };
    });
    return { group, wheels, turns, rig: new Rig(kind) };
  }

  const models = new Map<number, Model>();
  const arrows = new Copies(
    Geo.merge([shapes.cone(0.34, 0.5, 4).rotateX(Math.PI).translate(0, 0.25, 0), shapes.box(0.2, 0.42, 0.2).translate(0, 0.7, 0)]).flat()
      .mesh('vehicle arrows', shine('vehicle arrows', ARROW_COLOR, { bright: 1.25 })),
    Math.max(1, arena.vehicles.length),
  );
  caster(arrows.mesh, false);
  arrows.done(0);

  return {
    /** Draws every vehicle there is, seen from `viewer`. The arrows over empty ones are left out while you're driving. */
    show(vehicles: readonly Seen[], viewer: { x: number; y: number; z: number }, dt: number, time: number, withArrows: boolean) {
      const here = new Set(vehicles.map((v) => v.id));
      for (const [id, { group }] of models) if (!here.has(id)) show(group, false);
      let n = 0;
      for (const v of vehicles) {
        const far = Math.hypot(v.x - viewer.x, v.z - viewer.z);
        let model = models.get(v.id);
        if (!model) {
          if (far > SHOW) continue;
          models.set(v.id, model = build(v.kind, v.id));
        }
        // From up on the giant pigeon it's too far off for the small bits.
        const close = Math.hypot(far, v.y - viewer.y) < DETAIL;
        const { group, wheels, turns, rig } = model;
        show(group, far < SHOW);
        if (far >= SHOW) continue;
        const stance = rig.step(arena, v, dt, time);
        group.position.set(v.x, v.y + stance.lift, v.z);
        group.rotation.set(stance.pitch, v.yaw, stance.roll);
        show(wheels, close);
        if (close) for (const { node, radius, front } of turns) node.rotation.set(stance.spin / radius, front ? -stance.steer * WHEEL_TURN : 0, 0);
        if (!withArrows || v.driver || v.passenger || v.mode !== 0 || far > ARROW_SHOW) continue;
        const { up, turn } = arrowAt(v.id, time);
        // Bigger from far off, so it still catches the eye.
        arrows.set(n++, placeAt(v.x, v.y + ARROW_OVER[v.kind] + up, v.z, 0, turn, 0, 1 + Math.max(0, far - 25) * 0.012));
      }
      arrows.done(n);
    },
    /** Where someone in one sits (0 is the driver's seat), as it's drawn right now, and how it's tipped. */
    seat(id: number, kind: VehicleKind, seat = 0): { x: number; y: number; z: number; pitch: number; roll: number } | null {
      const model = models.get(id);
      if (!model?.group.isEnabled(false)) return null;
      const { group } = model;
      const { x, y, z } = toWorld(group, new Vector3(...VEHICLES[kind].seats[seat]!));
      return { x, y, z, pitch: group.rotation.x, roll: group.rotation.z };
    },
    rig: (id: number): Rig | undefined => models.get(id)?.rig,
  };
}
