import * as THREE from 'three';
import { BALL_RADIUS } from './physics.ts';
import type { PowerKind } from './shared.ts';

/**
 * The balls, their name labels, the rings under them and the power-up tokens, built from simple
 * shapes and textures painted on a canvas.
 */

const ballShape = new THREE.SphereGeometry(1, 32, 20);

/**
 * A pool ball's paint: players 1 to 4 are solid in their colour, 5 to 8 white with a wide band of
 * it, like stripes. Each has their number in a white circle on two sides. `size` is the canvas
 * width (it's half as tall).
 */
export function paintBall(color: string, number: number, size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size / 2;
  const g = canvas.getContext('2d')!;
  const w = size;
  const h = size / 2;
  const striped = number > 4;
  g.fillStyle = striped ? '#f7f3e8' : color;
  g.fillRect(0, 0, w, h);
  if (striped) {
    g.fillStyle = color;
    g.fillRect(0, h * 0.27, w, h * 0.46);
  }
  // The number circles. At the equator a canvas pixel spans the same angle across and up, so a
  // circle on the canvas is a circle on the ball.
  for (const u of [0.25, 0.75]) {
    g.beginPath();
    g.arc(u * w, h / 2, w * 0.058, 0, Math.PI * 2);
    g.fillStyle = '#fbf8ef';
    g.fill();
    g.fillStyle = '#16120e';
    g.font = `900 ${Math.round(w * 0.07)}px "Nunito Variable", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(number), u * w, h / 2 + w * 0.004);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** A glossy ball. Its material is its own, so it can fade while ghostly. */
export function createBall(): THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial> {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0, envMapIntensity: 0.6 });
  const mesh = new THREE.Mesh(ballShape, material);
  mesh.scale.setScalar(BALL_RADIUS);
  mesh.castShadow = true;
  return mesh;
}

/** A name in a pill of their colour, as a sprite that's always the same size on screen. */
export function createLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 36px "Nunito Variable", sans-serif';
  g.font = font;
  const width = Math.ceil(g.measureText(text).width) + 32;
  canvas.width = width + 8;
  canvas.height = 60;
  g.font = font;
  g.fillStyle = '#120c0acc';
  g.beginPath();
  g.roundRect(4, 4, width, 52, 26);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = color;
  g.stroke();
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.fillText(text, 4 + width / 2, 32);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false, depthTest: false }));
  label.center.set(0.5, 0);
  label.scale.set((0.045 * canvas.width) / canvas.height, 0.045, 1);
  label.renderOrder = 5;
  return label;
}

/** The segments the cooldown ring is cut into. */
export const RING_SEGMENTS = 48;

/**
 * A flat ring round a ball on the felt. The cooldown ring drains by drawing fewer of its
 * segments (`setFill`); the others are whole.
 */
export function createRing(inner: number, outer: number, color: THREE.ColorRepresentation, opacity: number) {
  // Starting at the top (far side) and going round clockwise as seen from above.
  const geometry = new THREE.RingGeometry(inner, outer, RING_SEGMENTS, 1, Math.PI / 2, Math.PI * 2);
  const material = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  return {
    mesh,
    material,
    /** Shows this share of the ring, 0 to 1. */
    setFill(fill: number) {
      geometry.setDrawRange(0, Math.round(Math.max(0, Math.min(1, fill)) * RING_SEGMENTS) * 6);
    },
  };
}

const countdownTextures = new Map<string, THREE.CanvasTexture>();
/** "1.5", "1.0" or "0.5" (or with a waiting shot's "✓"), painted once and shared. */
export function countdownTexture(text: string): THREE.CanvasTexture {
  let map = countdownTextures.get(text);
  if (!map) {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const g = canvas.getContext('2d')!;
    g.font = '400 50px "Lilita One", sans-serif';
    // Longer words (a waiting shot's "1.0 ✓") are drawn smaller to fit.
    const wide = g.measureText(text).width;
    if (wide > 84) g.font = `400 ${Math.floor((50 * 84) / wide)}px "Lilita One", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 9;
    g.strokeStyle = '#120c0a';
    g.strokeText(text, 48, 34);
    g.fillStyle = '#ffffff';
    g.fillText(text, 48, 34);
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    countdownTextures.set(text, map);
  }
  return map;
}

/** The seconds left, on top of a ball, facing the camera. */
export function createCountdown(): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ sizeAttenuation: false, depthTest: false, fog: false }));
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 6;
  return sprite;
}

export const POWER_COLORS: Record<PowerKind, number> = { heavy: 0xb0b8c8, bouncy: 0xff7a2f, magnet: 0xff3355 };

/** A power-up on the felt: a glowing ring with its picture floating over it. */
export function createPowerToken(kind: PowerKind, emoji: string): { group: THREE.Group; glow: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const glow = new THREE.MeshStandardMaterial({ color: POWER_COLORS[kind], emissive: POWER_COLORS[kind], emissiveIntensity: 1, roughness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 10, 32), glow);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.08;
  group.add(ring);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const g = canvas.getContext('2d')!;
  g.font = '64px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 48, 54);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const picture = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false }));
  picture.scale.setScalar(0.9);
  picture.position.y = 0.75;
  group.add(picture);
  return { group, glow };
}
