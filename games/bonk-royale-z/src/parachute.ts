import * as THREE from 'three';
import { CANOPY_HEIGHT, CANOPY_RADIUS, CANOPY_REACH, CANOPY_SQUASH, chuteCords, harnessPoint } from './chute.ts';
import type { Detail } from './detail.ts';
import { litMaterial } from './lighting.ts';
import { Clay, clayMaterial, of, surface, tinted } from './sculpt.ts';
import type { Sculpture } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/** The parachute over someone floating down, in their color. Its shape is worked out in chute.ts. */

export interface ChuteModel {
  group: THREE.Group;
  detail(version: Detail): void;
}

/** How many panels the detailed canopy is sewn from. */
const PANELS = 12;
const CLOTH = of('ripstop', 'team', 0.6);
const PALE = of('ripstop', 'pale', 0.65);
const CORD = of('webbing', 0xeeeeee, 0.8);
const WEB = of('webbing', 0x2a2d33, 0.75);

const shapes = new Map<Detail, Sculpture>();
function chuteShape(version: Detail): Sculpture {
  let made = shapes.get(version);
  if (made) return made;
  const c = new Clay(version);
  const fine = c.fine;
  /** The canopy at an angle round it and a share of the way from its top to its rim. Each panel puffs up between its seams. */
  const cloth = (a: number, out: number, inside = 0): Vec => {
    const across = ((((a / (Math.PI * 2)) * PANELS) % 1) + 1) % 1;
    const puff = Math.sin(across * Math.PI) ** 0.8 * out;
    const e = out * CANOPY_REACH;
    const r = CANOPY_RADIUS * (1 + 0.035 * puff) - inside;
    // The rim is scalloped: it hangs lowest at each seam, where the cords pull.
    const rim = Math.max(0, out - 0.8) / 0.2;
    return [Math.sin(a) * Math.sin(e) * r, CANOPY_HEIGHT + Math.cos(e) * r * CANOPY_SQUASH + 0.11 * rim * rim * puff, Math.cos(a) * Math.sin(e) * r];
  };
  const [across, down] = fine ? [8, 14] : [4, 7];
  for (let i = 0; i < PANELS; i++) {
    const from = (i / PANELS) * Math.PI * 2;
    const wide = (Math.PI * 2) / PANELS;
    const paint = i % 2 ? CLOTH : PALE;
    c.add(surface(across, down, (u, v) => cloth(from + u * wide, 1 - v), false), paint);
    // Its underside, a little inside it.
    c.add(surface(across, down, (u, v) => cloth(from + (1 - u) * wide, 1 - v, 0.014), false), paint);
    c.sweep(WEB, [0.1, 0.3, 0.5, 0.7, 0.88, 1].map((out) => cloth(from + 1e-4, out, -0.006)), 0.014, { steps: 3, sides: fine ? 6 : 4 });
    // The rolled edge round the bottom.
    c.sweep(CLOTH, Array.from({ length: 5 }, (_, k) => cloth(from + 1e-4 + (k / 4) * (wide - 2e-4), 1)), 0.022, { steps: 2, sides: fine ? 7 : 5 });
  }
  c.turn(CLOTH, [[0, -0.02], [0.2, -0.05, 0.01], [0.21, -0.03, 0.01], [0.06, 0.03, 0.02], [0, 0.035]], [0, CANOPY_HEIGHT + CANOPY_RADIUS * CANOPY_SQUASH + 0.02, 0]);
  // The four main cords come down to the harness. Each one splits in three on its way up to the seams.
  chuteCords().forEach((cord, i) => {
    const a = Math.PI / 4 + (i * Math.PI * 2) / 4;
    const h = harnessPoint(a);
    const low: Vec = [h.x, h.y, h.z];
    const top = new THREE.Vector3(cord.mid.x * 2 - h.x, cord.mid.y * 2 - h.y, cord.mid.z * 2 - h.z);
    const split = new THREE.Vector3(...low).lerp(top, 0.42);
    const at: Vec = [split.x, split.y, split.z];
    c.sweep(WEB, [low, at], 0.017, { steps: 2, sides: fine ? 8 : 5 });
    c.ball(of('metal', 0xb8bcc2, 0.3, 0.8), at, [0.032, 0.032, 0.032]);
    // Cords count round from +x, and the canopy's seams from +z.
    const seam = Math.round(((Math.PI / 2 - a) / (Math.PI * 2)) * PANELS - 0.5);
    for (const n of [-1, 0, 1]) c.sweep(CORD, [at, cloth(((seam + n + 0.5) / PANELS) * Math.PI * 2 - Math.PI / PANELS + 1e-4, 1)], 0.0095, { steps: 2, sides: fine ? 6 : 4 });
  });
  made = c.build();
  shapes.set(version, made);
  return made;
}

/** Bonk Royale's own parachute: the simple version. */
function simpleChute(color: string): THREE.Group {
  const group = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(CANOPY_RADIUS, 16, 8, 0, Math.PI * 2, 0, CANOPY_REACH),
    litMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }),
  );
  canopy.scale.y = CANOPY_SQUASH;
  canopy.position.y = CANOPY_HEIGHT;
  const cord = new THREE.MeshBasicMaterial({ color: 0xeeeeee });
  for (const c of chuteCords()) {
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, c.length), cord);
    line.position.set(c.mid.x, c.mid.y, c.mid.z);
    line.quaternion.set(c.turn.x, c.turn.y, c.turn.z, c.turn.w);
    group.add(line);
  }
  group.add(canopy);
  return group;
}

export function createChute(color: string, version: Detail = 'full'): ChuteModel {
  const group = new THREE.Group();
  const versions = new Map<Detail, THREE.Object3D>();
  const detail = (to: Detail) => {
    if (!versions.has(to)) {
      const team = new THREE.Color(color);
      const model = to === 'simple' ? simpleChute(color)
        : new THREE.Mesh(tinted(chuteShape(to), { team, pale: team.clone().lerp(new THREE.Color(0xffffff), 0.38) }), clayMaterial());
      versions.set(to, model);
      group.add(model);
    }
    for (const [name, model] of versions) model.visible = name === to;
  };
  detail(version);
  return { group, detail };
}
