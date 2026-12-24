import * as THREE from 'three';
import { EDGE_X, PLACE_IDS, places } from './places.ts';
import type { PlaceId, Spot } from './places.ts';
import { createScenery, GROUND } from './scenery.ts';
import type { State } from './shared.ts';
import { lampsAt, skyAt } from './sky.ts';
import type { Sky } from './sky.ts';
import { CAPSULE_POINTS, outline, shadeAt, sunAt } from './sun.ts';
import type { Capsule, Shape, Sun } from './sun.ts';
import { CLOUD_LASTS, CLOUD_WARNING } from './tuning.ts';

/**
 * Draws the sunlight, the clouds and every shadow on the ground. The shadows' shapes come from sun.ts, and the
 * places themselves are in scenery.ts.
 */

/** How dark shade and players' shadows are, how faded a shadow that can't be stomped is, and the glow's color. */
const SHADE_DARK = 0.36;
const SHADOW_DARK = 0.68;
const SHADOW_SAFE = 0.2;
const SHADOW_COLOR = new THREE.Color(0x0d1a33);
const GLOW_COLOR = new THREE.Color(0xfff04a);
/** How wide the outline round your own shadow is, in meters. */
const OUTLINE = 0.2;
/** The light under a cloud, and how much of the sun's gets through. */
const CLOUD_LIGHT = new THREE.Color(0xc3cfdf);
const CLOUD_SUN = 0.12;
/** How see-through a cloud is, so everyone under it can be seen, how high it floats, and how far it drifts each way. */
const CLOUD_OPACITY = 0.34;
const CLOUD_HEIGHT = 7;
const CLOUD_DRIFT = EDGE_X + 8;

/** A flat shape on the ground whose corners can change every frame. */
class Patch {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly spots: THREE.BufferAttribute;
  private readonly y: number;

  constructor(points: number, y: number, order: number, index: number[], material: THREE.MeshBasicMaterial) {
    this.y = y;
    this.spots = new THREE.BufferAttribute(new Float32Array(points * 3), 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.spots);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  /** Extra corners are all put on the last one, so they draw nothing. */
  set(points: readonly Spot[]) {
    for (let i = 0; i < this.spots.count; i++) {
      const p = points[Math.min(i, points.length - 1)]!;
      this.spots.setXYZ(i, p.x, this.y, p.z);
    }
    this.spots.needsUpdate = true;
  }
}

const flat = (options: THREE.MeshBasicMaterialParameters) =>
  new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, ...options });
/** Triangles that fill in a shape with no dents. */
const fan = (points: number) => Array.from({ length: points - 2 }, (_, i) => [0, i + 1, i + 2]).flat();
/** Triangles for the band between one outline and another round it. */
const band = (points: number) => Array.from({ length: points }, (_, i) => {
  const next = (i + 1) % points;
  return [i, next, points + i, next, points + next, points + i];
}).flat();

/** The shade of the trees and buildings. Where two overlap it's no darker, thanks to the stencil. */
function createShade(scene: THREE.Scene) {
  const material = flat({
    color: SHADOW_COLOR, opacity: SHADE_DARK,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });
  const most = Math.max(...PLACE_IDS.map((id) => shadeAt(sunAt(0), places[id]).length));
  const patches = Array.from({ length: most }, () => new Patch(CAPSULE_POINTS, 0.03, 1, fan(CAPSULE_POINTS), material));
  scene.add(...patches.map((p) => p.mesh));
  /** `strength` fades it out under a cloud. */
  return (shapes: readonly Shape[], strength: number) => {
    material.opacity = SHADE_DARK * strength;
    patches.forEach((patch, i) => {
      const shape = shapes[i];
      patch.mesh.visible = shape !== undefined && strength > 0.01;
      if (shape) patch.set(outline(shape));
    });
  };
}

export interface ShadowLook {
  hidden: boolean;
  /** In the shade, but with no shade time left. */
  glowing: boolean;
  safe: boolean;
}

/** One player's shadow. Yours has an outline in your color. */
export function createShadow(color: string | null) {
  const group = new THREE.Group();
  const fill = new Patch(CAPSULE_POINTS, 0.05, 2, fan(CAPSULE_POINTS), flat({ color: SHADOW_COLOR, opacity: 0 }));
  const edge = new Patch(CAPSULE_POINTS * 2, 0.06, 3, band(CAPSULE_POINTS), flat({ color: color ?? 0xffffff, opacity: 0 }));
  group.add(fill.mesh, edge.mesh);
  let dark = 0;
  let glow = 0;
  return {
    group,
    show(shape: Capsule, look: ShadowLook, dt: number, time: number) {
      const ease = 1 - Math.exp(-18 * dt);
      dark += ((look.hidden ? 0 : look.safe ? SHADOW_SAFE : SHADOW_DARK) - dark) * ease;
      glow += ((look.glowing && !look.safe ? 1 : 0) - glow) * ease;
      const inner = outline(shape);
      fill.set(inner);
      fill.mesh.material.color.copy(SHADOW_COLOR).lerp(GLOW_COLOR, glow);
      fill.mesh.material.opacity = dark + glow * (0.12 + Math.sin(time * 9) * 0.15);
      // Your own always has its outline. Anyone's glowing shadow gets one too.
      edge.mesh.visible = color !== null || glow > 0.05;
      if (!edge.mesh.visible) return;
      edge.set([...inner, ...outline(shape, OUTLINE)]);
      edge.mesh.material.opacity = (color === null ? glow : 1) * Math.min(1, dark / SHADOW_SAFE);
    },
  };
}

/** Rings that puff out where a stomp lands, bigger and golden when it lands on a shadow. */
export function createPuffs(scene: THREE.Scene) {
  const shape = new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2);
  const puffs = Array.from({ length: 12 }, () => {
    const mesh = new THREE.Mesh(shape, flat({ color: 0xffffff, opacity: 0 }));
    mesh.renderOrder = 4;
    mesh.position.y = 0.08;
    scene.add(mesh);
    return { mesh, age: 1, size: 1 };
  });
  let next = 0;
  return {
    add(at: Spot, hit: boolean) {
      const puff = puffs[next++ % puffs.length]!;
      puff.mesh.position.set(at.x, 0.08, at.z);
      puff.mesh.material.color.set(hit ? 0xffe14d : 0xffffff);
      puff.age = 0;
      puff.size = hit ? 2.6 : 1.5;
    },
    update(dt: number) {
      for (const puff of puffs) {
        puff.age = Math.min(1, puff.age + dt * 2.6);
        puff.mesh.visible = puff.age < 1;
        puff.mesh.scale.setScalar(0.5 + (puff.size - 0.5) * (1 - (1 - puff.age) ** 2));
        puff.mesh.material.opacity = (1 - puff.age) * 0.85;
      }
    },
  };
}

/** One big soft cloud that drifts across from the left. It's see-through, and never darker where its puffs overlap. */
function createCloud(scene: THREE.Scene) {
  const group = new THREE.Group();
  const shape = new THREE.SphereGeometry(1, 20, 14);
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a93a0, transparent: true });
  // Drawn first without color, so only its nearest side shows.
  const outer = new THREE.MeshBasicMaterial({ colorWrite: false });
  for (const [x, z, wide, tall] of [
    [0, 0, 4.4, 2.2], [-4, 0.8, 3.2, 1.7], [4.1, 0.6, 3.4, 1.8], [-1.6, -2.4, 3.3, 1.9], [2.2, -2.1, 3, 1.7], [-6.6, 1.4, 2, 1.1],
    [6.9, 1.3, 2.1, 1.2], [0.8, 2.3, 3, 1.4],
  ] as const) {
    for (const [material, order] of [[outer, 8], [white, 9]] as const) {
      const puff = new THREE.Mesh(shape, material);
      puff.position.set(x, 0, z);
      puff.scale.set(wide, tall, wide * 0.8);
      puff.renderOrder = order;
      group.add(puff);
    }
  }
  // Only the transparent list is sorted after the shadows, so both have to be in it.
  outer.transparent = true;
  group.visible = false;
  scene.add(group);
  return (cloud: State['cloud']) => {
    group.visible = cloud !== null;
    if (!cloud) return;
    const gone = 1 - cloud.left / (CLOUD_WARNING + CLOUD_LASTS);
    group.position.set((gone * 2 - 1) * CLOUD_DRIFT, CLOUD_HEIGHT, -0.5);
    white.opacity = CLOUD_OPACITY * Math.min(1, gone * 8, (1 - gone) * 8);
  };
}

/** What the world looks like at one moment. */
export interface Scene {
  place: PlaceId;
  day: number;
  sun: Sun;
  shade: readonly Shape[];
  cloud: State['cloud'];
}

export function createWorld(scene: THREE.Scene) {
  const background = new THREE.Color();
  scene.background = background;
  // All built at the start, so a new round never stutters. Only one shows at a time.
  const all = PLACE_IDS.map((id) => ({ id, ...createScenery(id) }));
  scene.add(...all.map((s) => s.group));
  const setShade = createShade(scene);
  const showCloud = createCloud(scene);
  const sky = new THREE.HemisphereLight(0xffffff, 0x9fc48a, 1.7);
  const light = new THREE.DirectionalLight(0xffffff, 1.9);
  scene.add(sky, light);
  const tint = (color: THREE.Color, [r, g, b]: Sky['sun']) => color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  /** How far a cloud has covered the sun, from 0 to 1. */
  let cover = 0;

  return {
    show({ place, day, sun, shade, cloud }: Scene, dt: number, time: number) {
      cover += ((cloud?.wait === 0 ? 1 : 0) - cover) * (1 - Math.exp(-14 * dt));
      setShade(shade, 1 - cover);
      showCloud(cloud);
      const colors = skyAt(day);
      light.position.set(-sun.dx * sun.stretch, 1, -sun.dz * sun.stretch).normalize().multiplyScalar(20);
      tint(light.color, colors.sun);
      light.intensity = colors.sunPower * (1 - cover * (1 - CLOUD_SUN));
      tint(sky.color, colors.sky).lerp(CLOUD_LIGHT, cover);
      sky.intensity = colors.skyPower;
      sky.groundColor.set(GROUND[place].bounce);
      background.set(GROUND[place].around);
      for (const s of all) {
        s.group.visible = s.id === place;
        if (s.group.visible) s.update(time, day, Math.max(lampsAt(day), cover * 0.5));
      }
    },
    /** Turns whatever's in front of someone see-through. */
    seeThrough(place: PlaceId, people: readonly Spot[], eye: THREE.Vector3, dt: number) {
      all.find((s) => s.id === place)?.seeThrough(people, eye, dt);
    },
  };
}

/** Frees everything a scene put on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
  });
}
