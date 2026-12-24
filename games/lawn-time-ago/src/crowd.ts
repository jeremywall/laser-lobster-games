import * as THREE from 'three';

/**
 * Lots of copies of one model, all over the map, in one draw. Only the ones the camera could see
 * are sent to be drawn: near enough, and in front of it. So a longer track, with more along it,
 * costs no more to draw. The list is only made again once the camera has moved or turned a bit.
 */

/** Copies this far outside the picture, or behind the camera, are still drawn: it covers their size, their shadows and how far the camera gets between lists. */
const SPARE = 45;
/** The last bit of the range, where they grow from nothing, so none pops up. */
const GROW = 35;
/** Only copies this near can cast a shadow anyone sees: the sun's shadow picture is only as big as the ground around you. */
const SHADOWS = 110;
/** How far the camera moves or turns (in radians) before the list is made again. */
const MOVED = 4;
const TURNED = 0.08;

export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private readonly all: Float32Array;
  private readonly total: number;
  private readonly range: number;
  private near = 0;
  private seen: { x: number; z: number; yaw: number; wide: number } | null = null;

  /** `places` are where every copy goes. None is drawn from further than `range` away. */
  constructor(shape: THREE.BufferGeometry, material: THREE.Material, places: readonly THREE.Matrix4[], range: number) {
    this.total = places.length;
    this.range = range;
    this.all = new Float32Array(this.total * 16);
    places.forEach((place, i) => place.toArray(this.all, i * 16));
    const mesh = new THREE.InstancedMesh(shape, material, Math.max(1, this.total));
    this.mesh = mesh;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    // `look` does that.
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    // The nearest are first in the list, so shadows can stop there.
    let count = 0;
    mesh.onBeforeShadow = () => {
      count = mesh.count;
      mesh.count = this.near;
    };
    mesh.onAfterShadow = () => { mesh.count = count; };
  }

  /** Call every frame, with the camera where it'll be drawn from. */
  look(camera: THREE.PerspectiveCamera): void {
    const { x, z } = camera.position;
    const e = camera.matrixWorld.elements;
    // The camera looks along its own -z.
    const yaw = Math.atan2(-e[8]!, -e[10]!);
    const wide = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const was = this.seen;
    if (was && Math.hypot(x - was.x, z - was.z) < MOVED && Math.abs(Math.sin((yaw - was.yaw) / 2)) < TURNED / 2 && Math.abs(wide - was.wide) < 0.05) return;
    this.seen = { x, z, yaw, wide };
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const { all, range, mesh } = this;
    const to = mesh.instanceMatrix.array;
    let n = 0;
    for (const shadows of [true, false]) {
      for (let i = 0; i < this.total * 16; i += 16) {
        const dx = all[i + 12]! - x;
        const dz = all[i + 14]! - z;
        const away = Math.hypot(dx, dz);
        if (away >= range || away < SHADOWS !== shadows) continue;
        const ahead = dx * fx + dz * fz;
        if (ahead < -SPARE || Math.abs(dx * fz - dz * fx) > Math.max(0, ahead) * wide + SPARE) continue;
        const size = Math.min(1, (range - away) / GROW);
        for (let k = 0; k < 16; k++) to[n + k] = all[i + k]! * (k < 12 ? size : 1);
        n += 16;
      }
      if (shadows) this.near = n / 16;
    }
    mesh.count = n / 16;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, n);
    mesh.instanceMatrix.needsUpdate = true;
  }
}
