import * as THREE from 'three';
import { createVehicle } from './vehicles.ts';
import { HALF_WIDTH, boxSpots, center, gridSpot, LENGTH, locate, POINT_COUNT, WALL_AT } from './track.ts';

/** The haze at the horizon: the fog fades to this. */
export const SKY = 0xcde7f5;
const ZENITH = 0x4a9be8;
const FAR = 26;

const lambert = (color: number | string) => new THREE.MeshLambertMaterial({ color });

/** Frees everything a scene uses on the graphics card. */
export function disposeAll(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
}

/** Cheap repeatable noise, so the textures are the same every time. */
function noise(seed: number) {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.Texture {
  // Only the tests build a scene without a page, and they get blank textures.
  if (typeof document === 'undefined') return new THREE.Texture();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Speckled tarmac across the road, with edge lines and a dashed middle. Along the road is `v`. */
function roadTexture() {
  return canvasTexture(128, 256, (g) => {
    const r = noise(3);
    g.fillStyle = '#c4c4c8';
    g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(r() * 90);
      g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
      g.fillRect(r() * 128, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillRect(9, 0, 3, 256);
    g.fillRect(116, 0, 3, 256);
    g.fillStyle = 'rgba(255,235,120,0.75)';
    g.fillRect(62, 20, 4, 90);
  });
}

function grassTexture() {
  return canvasTexture(256, 256, (g) => {
    const r = noise(11);
    g.fillStyle = '#d8e8d0';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const l = 170 + Math.floor(r() * 85);
      g.fillStyle = `rgba(${l * 0.85},${l},${l * 0.8},0.35)`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 2 + r() * 4);
    }
  });
}

/** A strip along the track, between two distances from the center line. */
function ribbon(from: number, to: number, y: number, tint: (i: number) => THREE.Color, height = 0, map?: THREE.Texture): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const step = LENGTH / POINT_COUNT;
  for (let i = 0; i <= POINT_COUNT; i++) {
    const c = center(i * step);
    const color = tint(i);
    const v = (i * step) / 22;
    for (const side of [from, to]) {
      positions.push(c.x + c.rx * side, y, c.z + c.rz * side);
      colors.push(color.r, color.g, color.b);
      uvs.push(side === from ? 0 : 1, v);
    }
    if (height) {
      for (const side of [from, to]) {
        positions.push(c.x + c.rx * side, y + height, c.z + c.rz * side);
        colors.push(color.r, color.g, color.b);
        uvs.push(side === from ? 0 : 1, v);
      }
    }
  }
  const per = height ? 4 : 2;
  for (let i = 0; i < POINT_COUNT; i++) {
    const a = i * per;
    const b = a + per;
    if (height) {
      // The wall's two faces and its top.
      index.push(a, a + 2, b, b, a + 2, b + 2, a + 1, b + 1, a + 3, b + 1, b + 3, a + 3, a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
    } else {
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map }));
  return mesh;
}

/** How big the sun's shadow picture is, and how much ground it covers around you. */
export const SHADOW_SPAN = 110;

export function createWorld(shadowSize: number): { world: THREE.Group; sun: THREE.DirectionalLight } {
  const world = new THREE.Group();
  const grassMap = grassTexture();
  grassMap.repeat.set(1400 / 14, 1400 / 14);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5cb85c, map: grassMap }));
  grass.position.y = -0.05;
  grass.receiveShadow = true;
  world.add(grass);

  const asphalt = [new THREE.Color(0x5a606c), new THREE.Color(0x646b79)];
  const road = ribbon(-HALF_WIDTH, HALF_WIDTH, 0.02, (i) => asphalt[i % 2]!, 0, roadTexture());
  road.receiveShadow = true;
  world.add(road);
  const curb = [new THREE.Color(0xe53935), new THREE.Color(0xffffff)];
  const curbColor = (i: number) => curb[Math.floor(i / 2) % 2]!;
  world.add(ribbon(HALF_WIDTH - 1.2, HALF_WIDTH, 0.04, curbColor), ribbon(-HALF_WIDTH, -HALF_WIDTH + 1.2, 0.04, curbColor));
  const wall = [new THREE.Color(0x2b6cb0), new THREE.Color(0xf6e05e)];
  const wallColor = (i: number) => wall[Math.floor(i / 4) % 2]!;
  for (const [from, to] of [[WALL_AT, WALL_AT + 1.2], [-WALL_AT - 1.2, -WALL_AT]] as const) {
    const barrier = ribbon(from, to, 0, wallColor, 1.6);
    barrier.castShadow = true;
    barrier.receiveShadow = true;
    world.add(barrier);
  }

  // The start line: a checkered strip across the road.
  const line = center(0);
  const checks = new THREE.Group();
  const white = lambert(0xffffff);
  const black = lambert(0x111111);
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 2; row++) {
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH / 6, 1.5).rotateX(-Math.PI / 2), (col + row) % 2 ? white : black);
      tile.position.set((col - 5.5) * (HALF_WIDTH / 6), 0.06, (row - 0.5) * 1.5);
      checks.add(tile);
    }
  }
  checks.position.set(line.x, 0, line.z);
  checks.rotation.y = line.yaw + Math.PI;
  world.add(checks);
  // An arch over it.
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 1), lambert(0xff7043));
    post.position.set(line.x + line.rx * side * (WALL_AT + 2), 4.5, line.z + line.rz * side * (WALL_AT + 2));
    post.castShadow = true;
    world.add(post);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2, 2.2, (WALL_AT + 2) * 2), lambert(0xff7043));
  bar.position.set(line.x, 9, line.z);
  bar.rotation.y = Math.atan2(line.rx, line.rz);
  bar.castShadow = true;
  world.add(bar);

  // Trees and rocks, away from the road.
  let seed = 7;
  const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const trunk = new THREE.CylinderGeometry(0.6, 0.9, 4, 6);
  const leaves = new THREE.ConeGeometry(3.6, 9, 7);
  const trunks = new THREE.InstancedMesh(trunk, lambert(0x6d4c41), 160);
  const crowns = new THREE.InstancedMesh(leaves, lambert(0x2e7d32), 160);
  const m = new THREE.Matrix4();
  let placed = 0;
  for (let tries = 0; tries < 2000 && placed < 160; tries++) {
    const x = (random() * 2 - 1) * 420;
    const z = (random() * 2 - 1) * 420;
    if (Math.abs(locate(x, z).side) < WALL_AT + FAR * 0.5) continue;
    const scale = 0.8 + random() * 0.9;
    trunks.setMatrixAt(placed, m.makeScale(scale, scale, scale).setPosition(x, 2 * scale, z));
    crowns.setMatrixAt(placed, m.makeScale(scale, scale, scale).setPosition(x, 8 * scale, z));
    placed++;
  }
  trunks.count = crowns.count = placed;
  trunks.castShadow = crowns.castShadow = true;
  world.add(trunks, crowns);

  // `position` is read-only on Object3D, so it can't go through Object.assign.
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.set(60, 120, 40);
  if (shadowSize > 0) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW_SPAN / 2;
    cam.right = cam.top = SHADOW_SPAN / 2;
    cam.near = 20;
    cam.far = 320;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.4;
  }
  world.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a8a4a, 1.5), sun, sun.target);
  return { world, sun };
}

/** A soft round blob, for clouds, sun glow and dust. */
function blobTexture(): THREE.Texture {
  return canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }, false);
}

/** A sky dome: blue overhead and hazy at the horizon, with a sun and some clouds. Keep it centered on the camera. */
export function createSky(): THREE.Group {
  const group = new THREE.Group();
  const geometry = new THREE.SphereGeometry(700, 24, 14);
  const top = new THREE.Color(ZENITH);
  const haze = new THREE.Color(SKY);
  const colors: number[] = [];
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const up = Math.max(0, pos.getY(i) / 700);
    const c = haze.clone().lerp(top, Math.pow(up, 0.55));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -2;
  group.add(dome);
  const blob = blobTexture();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: blob, color: 0xfff1c0, fog: false, depthWrite: false, transparent: true }));
  glow.scale.set(260, 260, 1);
  glow.position.set(60, 120, 40).setLength(650);
  glow.renderOrder = -1;
  group.add(glow);
  const r = noise(5);
  for (let i = 0; i < 12; i++) {
    const angle = r() * Math.PI * 2;
    const lift = 0.12 + r() * 0.3;
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: blob, fog: false, depthWrite: false, transparent: true, opacity: 0.55 + r() * 0.3 }));
    cloud.scale.set(120 + r() * 120, 36 + r() * 24, 1);
    cloud.position.set(Math.cos(angle) * 620, lift * 650, Math.sin(angle) * 620);
    cloud.renderOrder = -1;
    group.add(cloud);
  }
  return group;
}

/** Puffs of dust and smoke from a fixed pool, so nothing is made while racing. */
export function createDust(count: number) {
  const texture = blobTexture();
  const group = new THREE.Group();
  const puffs = Array.from({ length: count }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0 }));
    sprite.visible = false;
    group.add(sprite);
    return { sprite, life: 0, span: 1, vx: 0, vy: 0, vz: 0, size: 1 };
  });
  let next = 0;
  return {
    group,
    emit(x: number, z: number, vx: number, vz: number, color: number, size: number) {
      const p = puffs[next]!;
      next = (next + 1) % count;
      p.life = p.span = 0.7 + Math.random() * 0.4;
      p.vx = vx + (Math.random() - 0.5) * 2;
      p.vz = vz + (Math.random() - 0.5) * 2;
      p.vy = 1.2 + Math.random();
      p.size = size;
      p.sprite.position.set(x, 0.4, z);
      (p.sprite.material as THREE.SpriteMaterial).color.set(color);
      p.sprite.visible = true;
    },
    update(dt: number) {
      for (const p of puffs) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.sprite.visible = false;
          continue;
        }
        const age = 1 - p.life / p.span;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.sprite.scale.setScalar(p.size * (0.6 + age * 1.6));
        (p.sprite.material as THREE.SpriteMaterial).opacity = 0.55 * (1 - age);
      }
    },
  };
}

/** A name floating above a kart. */
export function createLabel(name: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.font = '700 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = '#04182a';
  g.strokeText(name, 128, 32, 240);
  g.fillStyle = color;
  g.fillText(name, 128, 32, 240);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false, transparent: true }));
  sprite.scale.set(6, 1.5, 1);
  sprite.renderOrder = 5;
  return sprite;
}

const TIRE = new THREE.MeshLambertMaterial({ color: 0x222222 });

/** One of the wacky vehicles (see `vehicles.ts`), painted in `color`. Faces +z. */
export function createKart(color: string, vehicle: number) {
  const root = new THREE.Group();
  const { body, wheels } = createVehicle(vehicle, color, TIRE);
  root.add(body);
  body.traverse((o) => {
    o.castShadow = true;
  });
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(2.7, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  bubble.position.y = 1.2;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa726 }));
  flame.position.set(0, 0.8, -3.2);
  root.add(bubble, flame);
  return {
    root,
    body,
    bubble,
    flame,
    /** Spins the wheels as the kart rolls `distance` units. */
    roll(distance: number) {
      for (const w of wheels) w.tire.rotation.x += distance / w.radius;
    },
    /** Turns the front wheels, in radians. */
    steer(angle: number) {
      for (const w of wheels) if (w.steers) w.pivot.rotation.y = angle;
    },
  };
}

export function createBox(): THREE.Group {
  const group = new THREE.Group();
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.4, 2.4),
    new THREE.MeshLambertMaterial({ color: 0xffd54f, emissive: 0x5a4500, transparent: true, opacity: 0.85 }),
  );
  const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  group.add(cube, mark);
  return group;
}

export function createBanana(): THREE.Mesh {
  const peel = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.28, 8, 14, Math.PI * 1.1).rotateX(-Math.PI / 2), lambert(0xffeb3b));
  peel.position.y = 0.3;
  return peel;
}

export { boxSpots, gridSpot };
