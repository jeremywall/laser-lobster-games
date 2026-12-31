import * as THREE from 'three';
import type { Detail } from './detail.ts';
import { Clay, clayMaterial, lightShadow, withShadow } from './sculpt.ts';

/**
 * Drawing one version of a model at a time (see detail.ts): a thing that's all one piece with
 * `versionsOf`, and a creature or a machine with moving parts with `dress`.
 */

/**
 * Draws one version of something at a time. Each is made the first time it's asked for, by `make`,
 * and goes in `parent`.
 */
export function versionsOf(parent: THREE.Object3D, make: (version: Detail) => THREE.Object3D): (version: Detail) => void {
  const versions: Partial<Record<Detail, THREE.Object3D>> = {};
  let now: Detail | null = null;
  return (version) => {
    if (version === now) return;
    if (now) versions[now]!.visible = false;
    if (!versions[version]) parent.add((versions[version] = make(version)));
    versions[version].visible = true;
    now = version;
  };
}

const made = new Map<string, THREE.BufferGeometry>();
/** A joined shape by its name, made the first time it's asked for and shared from then on. `smooth` is as for `Clay`. The full one casts the lighter one's shadow. */
export function clayShape(name: string, version: Detail, sculpt: (c: Clay) => void, smooth = 1): THREE.BufferGeometry {
  const key = `${name}/${version}`;
  let shape = made.get(key);
  if (!shape) {
    const c = new Clay(version, smooth);
    sculpt(c);
    shape = c.build().shape;
    if (version === 'full') shape = withShadow(shape, clayShape(name, 'lighter', sculpt, smooth));
    made.set(key, shape);
  }
  return shape;
}

/** A part that moves: what it hangs from, its name, and how it's modeled. */
export type Part = readonly [joint: THREE.Object3D, name: string, sculpt: (c: Clay) => void];

/**
 * Gives a model its high-poly versions. What's in `group` already is its simple version, a mesh for
 * each bit, on joints that move. The others are one mesh on each joint, so they move just the same,
 * in far fewer draws. Returns what switches between them.
 */
export function dress(name: string, group: THREE.Object3D, parts: readonly Part[], version: Detail, smooth = 1): (version: Detail) => void {
  const simple: THREE.Object3D[] = [];
  group.traverse((o) => { if (o instanceof THREE.Mesh) simple.push(o); });
  const made: Partial<Record<Detail, THREE.Object3D[]>> = { simple };
  let now: Detail = 'simple';
  const detail = (next: Detail) => {
    if (next === now) return;
    for (const o of made[now]!) o.visible = false;
    made[next] ??= parts.map(([joint, part, sculpt]) => {
      const mesh = lightShadow(new THREE.Mesh(clayShape(`${name} ${part}`, next, sculpt, smooth), clayMaterial()));
      mesh.castShadow = true;
      joint.add(mesh);
      return mesh;
    });
    for (const o of made[next]) o.visible = true;
    now = next;
  };
  detail(version);
  return detail;
}
