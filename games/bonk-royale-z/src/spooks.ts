import * as THREE from 'three';
import { LOOPS } from './clips.ts';
import type { Detail } from './detail.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { litMaterial } from './lighting.ts';
import { loopPose } from './recorded.ts';
import { surface } from './sculpt.ts';
import { ball, capsule, paint, part, pivot } from './shapes.ts';
import type { Vec } from './shapes.ts';
import { FOREARM, UPPER_ARM } from './skeleton.ts';
import { aboutX, plus, times, toLine, turned } from './turns.ts';

/** The ghosts people float about as once they're out (the rules are in ghost.ts). */

/** Ghost slime's green: on a ghost ready to slime, on a slimed player's body, and splatted across their screen. */
export const SLIME_GREEN = 0x5cff3a;

/** How brightly the glints in a ghost's eyes shine: brighter than white, so they twinkle in the bloom at High. */
const GLINT = 3;

/** Where a ghost's arms join on, and how far along an arm its middle is. Its arms and the way it leans are a recording of someone being a ghost (see "Motion capture" in DESIGN.md). */
const ARM_FROM: Vec = [0.54, 0.83, 0.03];
const ARM_LONG = 0.15;
/** How much of the recorded lean shows. */
const HAUNT_LEAN = 0.6;
const ARM_UP = new THREE.Vector3(0, 1, 0);

export interface GhostModel {
  group: THREE.Group;
  /** Bobs and wiggles. `time` is in seconds. */
  float(time: number): void;
  /** Glows a brighter slime green while it's ready to slime someone, in its own color while it recharges. */
  ready(on: boolean): void;
  /** Draws this version of it (see detail.ts). Each is made the first time it's asked for. */
  detail(version: Detail): void;
}

/** The simple version's wavy sheet, from its round top down to the scalloped hem, 1 unit tall. Shared by every ghost. */
let sheet: THREE.BufferGeometry | null = null;
function simpleSheet(): THREE.BufferGeometry {
  if (sheet) return sheet;
  const outline: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    outline.push(new THREE.Vector2(Math.sin(a) * 0.42, 0.62 + Math.cos(a) * 0.38));
  }
  outline.push(new THREE.Vector2(0.44, 0.2), new THREE.Vector2(0.48, 0));
  const geometry = new THREE.LatheGeometry(outline.reverse(), 20);
  // Scallop the hem: lift the bottom edge up and down round the ghost.
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    if (y > 0.25) continue;
    const angle = Math.atan2(at.getX(i), at.getZ(i));
    at.setY(i, y + (0.25 - y) * 0.35 * (1 + Math.cos(angle * 6)));
  }
  geometry.computeVertexNormals();
  return sheet = geometry;
}

const sheets = new Map<Detail, THREE.BufferGeometry>();
/** The detailed sheet: folds that deepen on their way down to a rolled, scalloped hem. The same size as the simple one, drawn at 1.5 by 1.6. */
function foldedSheet(version: Detail): THREE.BufferGeometry {
  let made = sheets.get(version);
  if (!made) {
    const fine = version === 'full';
    made = surface(fine ? 96 : 40, fine ? 40 : 18, (u, v) => {
      const a = u * Math.PI * 2;
      // From the hem's inside, round its edge, and up over the head.
      const t = Math.max(0, (v - 0.12) / 0.88);
      const inside = v < 0.12 ? 1 - v / 0.12 : 0;
      const low = 1 - Math.min(1, t / 0.62);
      const e = Math.max(0, (t - 0.62) / 0.38) * (Math.PI / 2);
      const wide = 0.42 * Math.cos(e) + low * 0.055;
      const fold = low ** 1.4 * (0.026 * Math.cos(a * 6) + 0.012 * Math.cos(a * 11 + 1));
      const hem = 0.0875 * (1 + Math.cos(a * 6)) * Math.max(0, low - 0.35) / 0.65;
      const y = t < 0.62 ? hem + (0.62 - hem) * (t / 0.62) : 0.62 + Math.sin(e) * 0.38;
      const r = Math.max(0, wide + fold - inside * 0.03);
      return [Math.sin(a) * r, y + inside * 0.045, Math.cos(a) * r];
    });
    sheets.set(version, made);
  }
  return made;
}

const armShapes = new Map<Detail, THREE.BufferGeometry>();
/** A stubby arm with a mitten: three fat fingers and a thumb. It points along +y from the shoulder. */
function mitten(version: Detail): THREE.BufferGeometry {
  let made = armShapes.get(version);
  if (!made) {
    const fine = version === 'full';
    const [around, rows] = fine ? [22, 18] : [12, 10];
    const tube = (from: Vec, to: Vec, r0: number, r1: number): THREE.BufferGeometry => {
      const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      const long = a.distanceTo(b);
      return surface(around, rows, (u, v) => {
        // Rounded off at both ends.
        const y = v * (long + r1) - r0 * 0.3;
        const end = Math.max(0, (y - long) / r1);
        const r = v === 0 ? 0 : (r0 + (r1 - r0) * Math.min(1, v)) * Math.sqrt(Math.max(0, 1 - end * end)) * Math.min(1, v * 5);
        return [Math.sin(u * Math.PI * 2) * r, y, Math.cos(u * Math.PI * 2) * r];
      }).applyQuaternion(q).translate(...from);
    };
    made = mergeGeometries([
      tube([0, -0.14, 0], [0, 0.12, 0], 0.115, 0.095),
      ...[-0.055, 0, 0.055].map((z) => tube([0, 0.13, z * 0.8], [0.02, 0.235 - Math.abs(z) * 0.5, z * 1.35], 0.045, 0.038)),
      tube([0, 0.08, 0.06], [0.01, 0.13, 0.145], 0.042, 0.035),
    ]);
    armShapes.set(version, made);
  }
  return made;
}

/**
 * A see-through, glowing cartoon ghost in a player's color, with big round eyes, an "oo" mouth and
 * stubby arms. It's 1.6 units tall, floating with its hem at its feet, facing +z.
 */
export function createGhost(color: string, version: Detail = 'full'): GhostModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const glow = litMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45), emissive: new THREE.Color(color), emissiveIntensity: 0.7,
    roughness: 0.4, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const face = new THREE.MeshBasicMaterial({ color: 0x1b1030, transparent: true, opacity: 0.85 });
  const versions = new Map<Detail, { model: THREE.Group; cloth: THREE.Mesh; arms: THREE.Mesh[] }>();
  let shown: Detail | null = null;
  const make = (to: Detail) => {
    const model = pivot(body, 0, 0, 0);
    const simple = to === 'simple';
    const cloth = new THREE.Mesh(simple ? simpleSheet() : foldedSheet(to), glow);
    cloth.scale.set(1.5, 1.6, 1.5);
    model.add(cloth);
    const arms: THREE.Mesh[] = [];
    if (simple) {
      for (const side of [-1, 1]) {
        part(model, ball, face, [side * 0.17, 1.12, 0.55], [0.1, 0.15, 0.06]);
        part(model, ball, paint(0xffffff, 0.2, 0, GLINT), [side * 0.15, 1.16, 0.6], [0.035, 0.035, 0.02]);
        arms.push(part(model, capsule, glow, [side * 0.66, 0.75, 0.08], [0.1, 0.18, 0.1]));
      }
      part(model, ball, face, [0, 0.86, 0.6], [0.08, 0.1, 0.05]);
    } else {
      // The face is one dark shape: eyes, brows, a little "oo" mouth and stitches, and the glints and rosy cheeks others.
      const fine = to === 'full';
      const egg = (at: Vec, size: Vec, turn: Vec = [0, 0, 0], sides = fine ? 26 : 14) => {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size));
        return new THREE.SphereGeometry(1, sides, Math.round(sides * 0.6)).applyMatrix4(m);
      };
      const dark = [egg([0, 0.86, 0.6], [0.075, 0.1, 0.05])];
      const bright = [egg([0.02, 0.9, 0.645], [0.012, 0.018, 0.008], [0, 0, 0], 8)];
      const rosy: THREE.BufferGeometry[] = [];
      for (const side of [-1, 1]) {
        dark.push(egg([side * 0.17, 1.12, 0.55], [0.1, 0.15, 0.06], [0, side * 0.12, 0]));
        dark.push(egg([side * 0.19, 1.325, 0.49], [0.075, 0.017, 0.02], [-0.5, side * 0.3, side * -0.32], fine ? 16 : 10));
        bright.push(egg([side * 0.17 - 0.025, 1.175, 0.602], [0.034, 0.04, 0.016]), egg([side * 0.17 + 0.03, 1.06, 0.604], [0.016, 0.018, 0.01], [0, 0, 0], 10));
        rosy.push(egg([side * 0.315, 0.95, 0.535], [0.062, 0.04, 0.02], [0, side * 0.52, 0], fine ? 18 : 10));
        if (fine) for (let i = 0; i < 3; i++) dark.push(egg([side * (0.085 + i * 0.012), 0.8 - i * 0.022, 0.628], [0.012, 0.004, 0.006], [0, 0, side * -0.6], 8));
        arms.push(part(model, mitten(to), glow, [side * 0.66, 0.75, 0.08], [1, 1, side]));
      }
      model.add(new THREE.Mesh(mergeGeometries(dark), face), new THREE.Mesh(mergeGeometries(bright), paint(0xffffff, 0.2, 0, GLINT)));
      model.add(new THREE.Mesh(mergeGeometries(rosy), new THREE.MeshBasicMaterial({ color: 0xff7aa8, transparent: true, opacity: 0.5, depthWrite: false })));
    }
    model.traverse((o) => { o.castShadow = false; });
    return { model, cloth, arms };
  };
  const detail = (to: Detail) => {
    if (to === shown) return;
    if (!versions.has(to)) versions.set(to, make(to));
    for (const [name, { model }] of versions) model.visible = name === to;
    shown = to;
  };
  detail(version);
  const own = { color: glow.color.clone(), emissive: glow.emissive.clone() };
  const slimy = { color: new THREE.Color(SLIME_GREEN).lerp(new THREE.Color(0xffffff), 0.35), emissive: new THREE.Color(SLIME_GREEN) };
  let lit: boolean | null = null;
  const way = new THREE.Vector3();
  return {
    group,
    detail,
    float(time) {
      const { cloth, arms } = versions.get(shown!)!;
      body.position.y = Math.sin(time * 2.2) * 0.12;
      const pose = loopPose('haunt', time / LOOPS.haunt.seconds);
      const [tip, , lean] = toLine(pose.chest);
      body.rotation.x = tip * HAUNT_LEAN;
      body.rotation.z = lean * HAUNT_LEAN;
      cloth.rotation.y = Math.sin(time * 3) * 0.25;
      arms.forEach((arm, i) => {
        const side = i === 0 ? 0 : 1;
        // The way the hand is from the shoulder: a ghost's arms have no elbows.
        const upper = pose.arms!.upper[side];
        const hand = turned(times(upper, aboutX(-pose.arms!.elbow[side])), [0, -FOREARM, 0]);
        way.set(...plus(turned(upper, [0, -UPPER_ARM, 0]), hand)).normalize();
        arm.position.set((side ? 1 : -1) * ARM_FROM[0], ARM_FROM[1], ARM_FROM[2]).addScaledVector(way, ARM_LONG);
        arm.quaternion.setFromUnitVectors(ARM_UP, way);
      });
    },
    ready(on) {
      if (on === lit) return;
      lit = on;
      const look = on ? slimy : own;
      glow.color.copy(look.color);
      glow.emissive.copy(look.emissive);
      glow.emissiveIntensity = on ? 1.4 : 0.7;
      glow.opacity = on ? 0.65 : 0.55;
    },
  };
}
