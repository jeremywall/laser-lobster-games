import * as THREE from 'three';
import { takeShadow } from './hand.ts';
import type { HandShadow } from './hand.ts';
import { createLabel, sizeLabel } from './models.ts';
import { clamp, groundAt } from './purse.ts';
import type { Spot } from './purse.ts';
import type { State, Zone } from './shared.ts';
import { CLOUD_LASTS, HAND_REACH, INK_LASTS, PUDDLE_LASTS, STINK_LASTS } from './tuning.ts';

/** What tricks look like: lipstick streaks, ink, puddles, clouds of perfume, awful smells, strands of gum, and the spot the glasses see. */

/** A round patch, or a ring if `inner` is more than 0, that follows every slope and pocket under it. */
function drape(at: Spot, size: number, inner = 0, edge: (turn: number) => number = () => 1): THREE.BufferGeometry {
  const [rings, around] = [inner > 0 ? 1 : Math.max(2, Math.round(size * 5)), 36];
  const points: THREE.Vector3[] = [];
  const faces: number[] = [];
  for (let r = 0; r <= rings; r++) {
    for (let i = 0; i <= around; i++) {
      const turn = (i / around) * Math.PI * 2;
      const out = size * edge(turn) * (inner + (1 - inner) * (r / rings));
      const [x, z] = [at.x + Math.sin(turn) * out, at.z + Math.cos(turn) * out];
      points.push(new THREE.Vector3(x, groundAt(x, z) + 0.03, z));
      if (!r || !i) continue;
      const a = r * (around + 1) + i;
      faces.push(a - around - 2, a - 1, a, a - around - 2, a, a - around - 1);
    }
  }
  const shape = new THREE.BufferGeometry().setFromPoints(points);
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

function softBall(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const glow = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.55, '#ffffffe0');
  glow.addColorStop(1, '#ffffff00');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const flat = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
/** Clouds: how see-through each is at its thickest, a rival's and your own, and its colors. A smell hides nobody. */
const CLOUDS = {
  cloud: { thick: 0.8, thin: 0.22, lasts: CLOUD_LASTS, colors: [0xe9c8ff, 0xd9b0ff, 0xffd3f1] },
  stink: { thick: 0.26, thin: 0.16, lasts: STINK_LASTS, colors: [0x9fd436, 0x7fb32a, 0xc6e05a] },
};
/** The two that splash: their color, how shiny they are, and how long they last. */
const BLOTS = {
  ink: { color: 0x2b1f86, emissive: 0x0a0630, specular: 0x9a90ff, opacity: 0.92, lasts: INK_LASTS },
  puddle: { color: 0x3fb4f5, emissive: 0x06283a, specular: 0xffffff, opacity: 0.62, lasts: PUDDLE_LASTS },
};
const PUFFS = 13;

export function createEffects(scene: THREE.Scene, shadow: HandShadow, me: string) {
  const soft = softBall();
  // The hand's shadow falls on these too, so they never hide where it's coming.
  const lipstick = takeShadow(new THREE.MeshPhongMaterial({ color: 0xff3d8f, emissive: 0x3a0a20, specular: 0xffffff, shininess: 70, ...flat }), shadow);

  interface Shown { group: THREE.Object3D; update(zone: Zone, time: number): void; remove(): void }
  const shown = new Map<number, Shown>();

  function createPatch(zone: Zone): Shown {
    const blot = zone.kind === 'ink' || zone.kind === 'puddle' ? BLOTS[zone.kind] : null;
    const material = blot ? takeShadow(new THREE.MeshPhongMaterial({ color: blot.color, emissive: blot.emissive, specular: blot.specular, shininess: 60, ...flat }), shadow) : lipstick;
    const mesh = new THREE.Mesh(drape(zone, zone.size, 0, blot ? (a) => 0.94 + Math.sin(a * 5 + zone.n) * 0.07 + Math.sin(a * 9 + zone.n * 2) * 0.04 : undefined), material);
    mesh.renderOrder = blot ? 2 : 1;
    scene.add(mesh);
    return {
      group: mesh,
      update({ left }) {
        // Ink and water spread as they land. They all dry up at the end.
        if (blot) material.opacity = clamp(Math.min(left / 0.8, (blot.lasts - left) / 0.15 + 0.3), 0, 1) * blot.opacity;
        else mesh.visible = left > 0.6 || Math.floor(left * 12) % 2 === 0;
      },
      remove() {
        scene.remove(mesh);
        mesh.geometry.dispose();
        if (blot) material.dispose();
      },
    };
  }

  function createCloud(zone: Zone): Shown {
    const group = new THREE.Group();
    const { thick: rivals, thin, lasts, colors } = CLOUDS[zone.kind === 'stink' ? 'stink' : 'cloud'];
    const thick = zone.by === me ? thin : rivals;
    const puffs = Array.from({ length: PUFFS }, (_, i) => {
      const material = new THREE.SpriteMaterial({ map: soft, color: colors[i % 3], transparent: true, depthWrite: false, depthTest: false });
      const sprite = new THREE.Sprite(material);
      sprite.renderOrder = 7;
      group.add(sprite);
      return { sprite, material, turn: i * 2.4, out: Math.sqrt(i / PUFFS) * zone.size * 0.72 };
    });
    group.position.set(zone.x, groundAt(zone.x, zone.z), zone.z);
    scene.add(group);
    return {
      group,
      update({ left }, time) {
        const grown = clamp((lasts - left) / 0.35, 0.25, 1);
        for (const [i, { sprite, material, turn, out }] of puffs.entries()) {
          const a = turn + time * 0.25;
          sprite.position.set(Math.sin(a) * out * grown, 0.65 + Math.sin(time * 1.3 + i) * 0.15, Math.cos(a) * out * grown);
          sprite.scale.setScalar(zone.size * 0.95 * grown);
          material.opacity = thick * clamp(left / 0.9, 0, 1);
        }
      },
      remove() {
        scene.remove(group);
        for (const { material } of puffs) material.dispose();
      },
    };
  }

  // Where the hand goes next, for whoever is peeking.
  const markColor = new THREE.MeshBasicMaterial({ color: 0x86f4ff, ...flat, polygonOffsetFactor: -5 });
  let mark: { at: Spot; mesh: THREE.Mesh } | null = null;
  const markLabel = createLabel('Next!', '#86f4ff');
  markLabel.visible = false;
  scene.add(markLabel);
  function showNext(next: Spot | null, time: number) {
    if (mark && (!next || mark.at.x !== next.x || mark.at.z !== next.z)) {
      scene.remove(mark.mesh);
      mark.mesh.geometry.dispose();
      mark = null;
    }
    markLabel.visible = next !== null;
    if (!next) return;
    if (!mark) {
      mark = { at: next, mesh: new THREE.Mesh(drape(next, HAND_REACH, 0.86), markColor) };
      mark.mesh.renderOrder = 4;
      scene.add(mark.mesh);
    }
    markColor.opacity = 0.75 + Math.sin(time * 7) * 0.25;
    markLabel.position.set(next.x, groundAt(next.x, next.z) + 0.4 + Math.sin(time * 4) * 0.08, next.z);
  }

  // Gum, stretched between two people.
  const gum = new THREE.MeshPhongMaterial({ color: 0xff8cc6, specular: 0x886677, shininess: 40 });
  const strandShape = new THREE.CylinderGeometry(1, 1, 1, 10, 6).rotateX(Math.PI / 2);
  const bend = strandShape.getAttribute('position');
  // Thin in the middle.
  for (let i = 0; i < bend.count; i++) {
    const thin = 0.45 + Math.abs(bend.getZ(i)) * 1.1;
    bend.setXY(i, bend.getX(i) * thin, bend.getY(i) * thin);
  }
  strandShape.computeVertexNormals();
  const strands: THREE.Mesh[] = [];

  return {
    /** `wide` is how tall to draw the glasses' label (see `View.label`). */
    show(state: State, time: number, wide: number) {
      const seen = new Set(state.zones.map((z) => z.n));
      for (const [n, one] of shown) {
        if (seen.has(n)) continue;
        one.remove();
        shown.delete(n);
      }
      for (const zone of state.zones) {
        let one = shown.get(zone.n);
        if (!one) shown.set(zone.n, one = zone.kind === 'cloud' || zone.kind === 'stink' ? createCloud(zone) : createPatch(zone));
        one.update(zone, time);
      }
      showNext(state.next, time);
      sizeLabel(markLabel, wide);
    },
    /** Draws a strand between each pair of spots. */
    stretch(pairs: readonly (readonly [THREE.Vector3, THREE.Vector3])[]) {
      while (strands.length < pairs.length) {
        const strand = new THREE.Mesh(strandShape, gum);
        scene.add(strand);
        strands.push(strand);
      }
      strands.forEach((strand, i) => {
        const pair = pairs[i];
        strand.visible = pair !== undefined;
        if (!pair) return;
        const long = pair[0].distanceTo(pair[1]);
        const thick = clamp(0.24 / Math.sqrt(Math.max(0.3, long)), 0.12, 0.3);
        strand.position.lerpVectors(pair[0], pair[1], 0.5);
        strand.scale.set(thick, thick, Math.max(0.01, long));
        strand.lookAt(pair[1]);
      });
    },
  };
}
