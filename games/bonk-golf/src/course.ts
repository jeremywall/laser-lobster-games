import * as THREE from 'three';
import type { Hazard, Hole, Mover, Pad } from './holes.ts';
import { createBox, createCrab, createPalm, paint, part, shapes } from './models.ts';
import {
  cannonAim, crabAt, erupting, flipperAngle, hash, hazardShift, krakenAt, KRAKEN_GONE, KRAKEN_LIES, KRAKEN_SLAM,
  tiltSlope, turntableAngle, windmillAngle, WINDMILL_SHUT,
} from './obstacles.ts';
import { floorAt, voidY } from './physics.ts';
import { has } from './quality.ts';

/**
 * A hole, drawn from its data in holes.ts: the floor, the rails, water and lava, the cup and
 * every moving obstacle, put where obstacles.ts says they are at the hole's time.
 */

// Change these to tune how the course looks.
/** Lava and power-up boxes are this many times brighter than white with the glow on, so they glow. */
export const GLOW = 3.5;
/** Rails are this high and thick. */
const RAIL_HEIGHT = 0.5;
const RAIL_THICK = 0.26;
/** Rails on slopes are drawn in pieces at most this long, so they follow the floor. */
const RAIL_PIECE = 2;
/** The sea round the course, from the middle out. */
const SEA_SIZE = 420;

const LOOKS: Record<NonNullable<Pad['look']>, number> = {
  green: 0x4fd162, fairway: 0x63c95a, rock: 0x5a4842, wood: 0xb0763c, metal: 0x6b4ad1,
};

export interface Course {
  group: THREE.Group;
  /** Moves everything that moves to the hole's time `t`. `boxes` says which boxes are there. */
  update(t: number, boxes: readonly boolean[], time: number, dt: number): void;
  /** Where to draw a ball going round loop-de-loop `index`, `progress` of the way round. */
  loopSpot(index: number, progress: number, r: number, out: THREE.Vector3): THREE.Vector3;
  /** A bumper near (x, z) was hit: it squashes. */
  bump(x: number, z: number): void;
  /** Animated water and lava, or still. */
  setWater(animated: boolean): void;
  /** The height to draw things at (x, z): the floor, or the water. */
  groundAt(x: number, z: number, t: number): number;
  dispose(): void;
}

/** A canvas painted by `draw`, as a repeating texture. */
function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void, srgb = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Mown stripes, and with grass detail, fine blades. */
function grassTexture(size: number, color: number, detail: boolean, seed: number): THREE.CanvasTexture {
  return canvasTexture(size, (g, s) => {
    const base = new THREE.Color(color);
    g.fillStyle = `#${base.getHexString()}`;
    g.fillRect(0, 0, s, s);
    g.fillStyle = `#${base.clone().multiplyScalar(1.1).getHexString()}`;
    g.fillRect(0, 0, s, s / 2);
    if (!detail) return;
    let n = seed;
    const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < s * 6; i++) {
      const shade = 0.8 + random() * 0.45;
      g.strokeStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
      g.lineWidth = 1;
      const x = random() * s;
      const y = random() * s;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (random() - 0.5) * 3, y - 2 - random() * (s / 80));
      g.stroke();
    }
  });
}

function speckleTexture(size: number, color: number, spots: number, seed: number): THREE.CanvasTexture {
  return canvasTexture(size, (g, s) => {
    const base = new THREE.Color(color);
    g.fillStyle = `#${base.getHexString()}`;
    g.fillRect(0, 0, s, s);
    let n = seed;
    const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < spots; i++) {
      g.fillStyle = `#${base.clone().multiplyScalar(0.75 + random() * 0.5).getHexString()}`;
      const r = (1 + random() * 3) * (s / 128);
      g.beginPath();
      g.arc(random() * s, random() * s, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function rippleTexture(size: number, color: number, light: number): THREE.CanvasTexture {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = `#${new THREE.Color(light).getHexString()}`;
    g.lineWidth = s / 64;
    for (let i = 0; i < 14; i++) {
      const y = (i / 14) * s;
      g.beginPath();
      for (let x = 0; x <= s; x += 4) g.lineTo(x, y + Math.sin((x / s) * Math.PI * 4 + i) * (s / 40));
      g.stroke();
    }
  });
}

function arrowTexture(size: number): THREE.CanvasTexture {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = '#3b3f4a';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#ffd23f';
    for (const y of [0.15, 0.65]) {
      g.beginPath();
      g.moveTo(s * 0.2, s * y);
      g.lineTo(s * 0.8, s * (y + 0.17));
      g.lineTo(s * 0.2, s * (y + 0.34));
      g.lineTo(s * 0.35, s * (y + 0.17));
      g.closePath();
      g.fill();
    }
  });
}

/** A water or lava material that can ripple: waves in its shape and a drifting pattern. */
function liquid(kind: 'water' | 'lava', size: number, bloom: boolean) {
  const water = kind === 'water';
  const map = water ? rippleTexture(size, 0x2fb5e6, 0x8fe3ff) : rippleTexture(size, 0xff6a1a, 0xffd23f);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: water ? 0.15 : 0.6, metalness: 0, transparent: water, opacity: water ? 0.88 : 1,
  });
  if (!water) {
    material.emissive = new THREE.Color(0xff4a10);
    material.emissiveIntensity = bloom ? GLOW * 0.6 : 0.8;
  }
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waveTime = time;
    shader.vertexShader = `uniform float waveTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 wp = modelMatrix * vec4(position, 1.0);
      transformed.z += (sin(wp.x * 0.45 + waveTime * 1.7) + cos(wp.z * 0.38 + waveTime * 1.3)) * 0.06;`,
    );
  };
  return { material, map, time };
}

/** A pad's box: its top follows the floor, and its sides go down below the lowest pad. */
function padGeometry(pad: Pad, bottom: number): THREE.BufferGeometry {
  const w = pad.x1 - pad.x0;
  const d = pad.z1 - pad.z0;
  const geometry = new THREE.BoxGeometry(w, 1, d, Math.max(1, Math.round(w / 4)), 1, Math.max(1, Math.round(d / 4)));
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) + (pad.x0 + pad.x1) / 2;
    const z = position.getZ(i) + (pad.z0 + pad.z1) / 2;
    // A seesaw pad is built flat and tilted as a whole.
    const top = pad.y + (pad.sx ?? 0) * (x - pad.x0) + (pad.sz ?? 0) * (z - pad.z0);
    const y = position.getY(i) > 0 ? top : Math.min(bottom, top - 0.6);
    position.setXYZ(i, x, y, z);
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x / 4, z / 4);
    else uv.setXY(i, (x + z) / 4, y / 4);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createCourse(hole: Hole, holeIndex: number, rung: number): Course {
  const group = new THREE.Group();
  const big = has(rung, 'bigTextures');
  const detail = has(rung, 'grass');
  const bloom = has(rung, 'bloom');
  const size = big ? 512 : 256;
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    disposables.push(thing);
    return thing;
  };
  const volcano = hole.scene === 'volcano';
  const lowest = voidY(hole) + 4;

  // --- The seesaw green turns as a whole, with everything on it ---
  const tiltPad = hole.pads.find((p) => p.tilt);
  const tilt = new THREE.Group();
  if (tiltPad) {
    tilt.position.set(tiltPad.tilt!.x, 0, 0);
    group.add(tilt);
  }
  const onTilt = (x: number, z: number) =>
    !!tiltPad && x >= tiltPad.x0 - 0.01 && x <= tiltPad.x1 + 0.01 && z >= tiltPad.z0 + 0.01 && z <= tiltPad.z1 + 0.01;
  /** Puts something at (x, y, z), on the seesaw if that's where it is. */
  function place(object: THREE.Object3D, x: number, y: number, z: number) {
    if (onTilt(x, z)) {
      object.position.set(x - tiltPad!.tilt!.x, y, z);
      tilt.add(object);
    } else {
      object.position.set(x, y, z);
      group.add(object);
    }
  }
  const floor0 = (x: number, z: number) => floorAt(hole, x, z, 0) ?? 0;

  // --- The floor ---
  const side = paint(volcano ? 0x3a302c : 0xe8c98f, 0.95);
  const bottomSide = paint(volcano ? 0x2a2220 : 0xc9a46a, 0.95);
  hole.pads.forEach((pad, i) => {
    const color = LOOKS[pad.look ?? (volcano ? 'rock' : 'green')];
    const map = keep(pad.look === 'rock' ? speckleTexture(size, color, 220, holeIndex * 31 + i)
      : pad.look === 'metal' ? speckleTexture(size, color, 90, 7)
      : grassTexture(size, color, detail, holeIndex * 17 + i));
    const top = keep(new THREE.MeshStandardMaterial({ map, roughness: pad.look === 'metal' ? 0.35 : 0.9, metalness: pad.look === 'metal' ? 0.3 : 0 }));
    const mesh = new THREE.Mesh(keep(padGeometry(pad, lowest)), [side, side, top, bottomSide, side, side]);
    mesh.receiveShadow = true;
    if (pad.tilt) {
      mesh.position.x = -pad.tilt.x;
      tilt.add(mesh);
    } else {
      group.add(mesh);
    }
  });

  // --- The rails ---
  const railBody = paint(0xf5efe0, 0.7);
  const railCap = paint(volcano ? 0xff7a2f : [0xff5a7a, 0x3fa9ff, 0xffb020, 0x3fdc8a, 0xb06bff][holeIndex % 5]!, 0.5);
  for (const wall of hole.walls) {
    const pts = wall.closed ? [...wall.pts, wall.pts[0]!] : wall.pts;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i]!;
      const [bx, bz] = pts[i + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      const pieces = Math.max(1, Math.ceil(length / RAIL_PIECE));
      const yaw = Math.atan2(bx - ax, bz - az);
      for (let p = 0; p < pieces; p++) {
        const s0 = p / pieces;
        const s1 = (p + 1) / pieces;
        const mx = ax + (bx - ax) * (s0 + s1) / 2;
        const mz = az + (bz - az) * (s0 + s1) / 2;
        const y = Math.max(floor0(ax + (bx - ax) * s0, az + (bz - az) * s0), floor0(ax + (bx - ax) * s1, az + (bz - az) * s1), floor0(mx, mz));
        const piece = new THREE.Group();
        piece.rotation.y = yaw;
        const long = (length / pieces) + RAIL_THICK;
        const body = part(piece, shapes.cube, railBody, [0, (RAIL_HEIGHT - 0.4) / 2, 0], [RAIL_THICK, RAIL_HEIGHT + 0.4, long]);
        body.receiveShadow = true;
        part(piece, shapes.cube, railCap, [0, RAIL_HEIGHT, 0], [RAIL_THICK + 0.06, 0.08, long]);
        place(piece, mx, y, mz);
      }
    }
  }

  // --- Water and lava ---
  const liquids: ReturnType<typeof liquid>[] = [];
  const streams: { mesh: THREE.Mesh; hazard: Hazard }[] = [];
  function liquidMesh(kind: 'water' | 'lava', geometry: THREE.BufferGeometry, repeat: number) {
    const l = liquid(kind, size, bloom);
    keep(l.material);
    keep(l.map);
    l.map.repeat.set(repeat, repeat);
    liquids.push(l);
    const mesh = new THREE.Mesh(keep(geometry), l.material);
    mesh.receiveShadow = kind === 'water';
    return mesh;
  }
  for (const h of hole.hazards) {
    const w = h.x1 - h.x0;
    const d = h.z1 - h.z0;
    if (h.y !== undefined) {
      const mesh = liquidMesh(h.kind, new THREE.PlaneGeometry(w, d, Math.ceil(w / 4), Math.ceil(d / 4)).rotateX(-Math.PI / 2), w / 12);
      mesh.position.set((h.x0 + h.x1) / 2, h.y, (h.z0 + h.z1) / 2);
      group.add(mesh);
    } else {
      // A stream on the floor: its shape follows the slope.
      const geometry = new THREE.PlaneGeometry(w, d, 2, Math.ceil(d)).rotateX(-Math.PI / 2);
      const position = geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) {
        const z = position.getZ(i) + (h.z0 + h.z1) / 2;
        position.setY(i, floor0((h.x0 + h.x1) / 2, z) + 0.04);
      }
      geometry.computeVertexNormals();
      const mesh = liquidMesh(h.kind, geometry, 1);
      mesh.position.set((h.x0 + h.x1) / 2, 0, (h.z0 + h.z1) / 2);
      group.add(mesh);
      streams.push({ mesh, hazard: h });
    }
  }
  // The sea all round, or a lava lake far below the volcano.
  const seaY = hole.sea ?? (volcano ? lowest - 6 : null);
  if (seaY !== null && !hole.hazards.some((h) => h.y !== undefined && h.x1 - h.x0 > 60)) {
    const sea = liquidMesh(volcano ? 'lava' : 'water', new THREE.PlaneGeometry(SEA_SIZE, SEA_SIZE, 48, 48).rotateX(-Math.PI / 2), 30);
    sea.position.set(0, seaY, 30);
    group.add(sea);
  } else if (!volcano) {
    const sand = new THREE.Mesh(keep(new THREE.CircleGeometry(SEA_SIZE / 2, 32).rotateX(-Math.PI / 2)), paint(0x2fb5e6, 0.2));
    sand.position.set(0, -1.3, 30);
    group.add(sand);
  }
  // Sandy islands under the beach holes, and dark rock under the volcano.
  const [x0, z0, x1, z1] = [
    Math.min(...hole.pads.map((p) => p.x0)), Math.min(...hole.pads.map((p) => p.z0)),
    Math.max(...hole.pads.map((p) => p.x1)), Math.max(...hole.pads.map((p) => p.z1)),
  ];
  if (hole.scene === 'beach') {
    const island = new THREE.Mesh(shapes.ball, paint(0xf1d59a, 1));
    island.scale.set((x1 - x0) / 2 + 9, 2.2, (z1 - z0) / 2 + 9);
    island.position.set((x0 + x1) / 2, (seaY ?? -1.2) - 1.6, (z0 + z1) / 2);
    island.receiveShadow = true;
    group.add(island);
  }

  // --- Scenery: palms on the beach, rocks and smoking cones by the volcano ---
  let seed = hash(holeIndex + 101);
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const a = random() * Math.PI * 2;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const out = 1 + random() * 0.35;
    const x = cx + Math.sin(a) * ((x1 - x0) / 2 + 6) * out;
    const z = cz + Math.cos(a) * ((z1 - z0) / 2 + 6) * out;
    if (floorAt(hole, x, z, 0) !== null) continue;
    if (volcano) {
      const rock = new THREE.Mesh(shapes.cone, paint(0x3b2f2b, 0.95));
      const r = 2 + random() * 4;
      rock.scale.set(r, r * (1.2 + random()), r);
      rock.position.set(x, lowest - 4 + r * 0.6, z);
      group.add(rock);
    } else if (hole.scene === 'beach') {
      const palm = createPalm(3.5 + random() * 2.5, 0.5 + random());
      palm.rotation.y = random() * Math.PI * 2;
      palm.position.set(x, (seaY ?? -1.2) + 0.3, z);
      group.add(palm);
    }
  }
  if (volcano) {
    // The volcano itself, behind the crater.
    const mountain = new THREE.Mesh(shapes.cone, paint(0x4a3a34, 0.95));
    mountain.scale.set(40, 34, 40);
    mountain.position.set(0, lowest + 6, z1 + 40);
    group.add(mountain);
    const glow = new THREE.Mesh(shapes.cone, paint(0xff5a1a, 0.6, 0, bloom ? GLOW : 1));
    glow.scale.set(5, 3, 5);
    glow.position.set(0, lowest + 22.6, z1 + 40);
    glow.rotation.x = Math.PI;
    group.add(glow);
  }

  // --- The cup ---
  const cupY = floor0(hole.cup.x, hole.cup.z);
  const cup = new THREE.Group();
  const hollow = new THREE.Mesh(keep(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2)), paint(0x111111, 1));
  hollow.position.y = 0.015;
  cup.add(hollow);
  const rim = new THREE.Mesh(keep(new THREE.RingGeometry(0.42, 0.5, 24).rotateX(-Math.PI / 2)), paint(0xffffff, 0.6));
  rim.position.y = 0.012;
  cup.add(rim);
  part(cup, shapes.rod, paint(0xffffff, 0.4), [0, 1.2, 0], [0.03, 2.4, 0.03]);
  const flagGeometry = keep(new THREE.PlaneGeometry(0.9, 0.55, 8, 1));
  const flag = new THREE.Mesh(flagGeometry, keep(new THREE.MeshStandardMaterial({
    color: 0xff3b3b, side: THREE.DoubleSide, emissive: 0xff2020, emissiveIntensity: bloom ? 1.2 : 0.25,
  })));
  flag.position.set(0.45, 2.1, 0);
  cup.add(flag);
  const flagBase = Float32Array.from((flagGeometry.getAttribute('position') as THREE.BufferAttribute).array);
  place(cup, hole.cup.x, cupY, hole.cup.z);
  // The crater's fountain, when it erupts.
  const fountain = new THREE.Mesh(shapes.cone, paint(0xff6a1a, 0.5, 0, bloom ? GLOW : 1.2));
  fountain.visible = false;
  if (hole.cup.erupt) place(fountain, hole.cup.x, cupY, hole.cup.z);

  // --- Power-up boxes ---
  const boxes = hole.boxes.map(([x, z]) => {
    const box = createBox(bloom ? GLOW * 0.7 : 0.4);
    place(box, x, floor0(x, z) + 0.65, z);
    return box;
  });

  // --- Moving obstacles ---
  const movers: ((t: number, time: number, dt: number) => void)[] = [];
  const bumpers: { mesh: THREE.Group; x: number; z: number; squash: number }[] = [];
  const loops: { m: Extract<Mover, { kind: 'loop' }>; y: number }[] = [];
  hole.movers.forEach((m, index) => {
    switch (m.kind) {
      case 'windmill': {
        const mill = new THREE.Group();
        const white = paint(0xfaf6ee, 0.8);
        const roof = paint(0xd94a3a, 0.7);
        const half = m.width / 2;
        for (const s of [-1, 1]) part(mill, shapes.cube, white, [s * (half + 1.15), 1.5, 0], [2.3, 3, 3]);
        part(mill, shapes.cube, white, [0, 2.35, 0], [m.width + 0.02, 1.3, 3]);
        part(mill, shapes.rod, white, [0, 4.6, 0.3], [2.1, 3.2, 2.1]);
        part(mill, shapes.cone, roof, [0, 7.0, 0.3], [2.6, 1.8, 2.6]);
        const hub = new THREE.Group();
        hub.position.set(0, 4.6, -1.7);
        mill.add(hub);
        part(hub, shapes.rod, paint(0x6b4a2b, 0.8), [0, 0, 0], [0.35, 0.5, 0.35], [Math.PI / 2, 0, 0]);
        for (let b = 0; b < 4; b++) {
          const blade = new THREE.Group();
          blade.rotation.z = (b * Math.PI) / 2;
          hub.add(blade);
          part(blade, shapes.cube, paint(0x8a5a33, 0.8), [0, -2.1, 0], [0.18, 4.2, 0.12]);
          part(blade, shapes.cube, paint(b % 2 ? 0xfff0d8 : 0xffd0c0, 0.9), [0.45, -2.5, 0.05], [0.8, 3.0, 0.04]);
        }
        place(mill, m.x, m.y, m.z);
        movers.push((t) => {
          // A blade points straight down in the middle of each time the tunnel is shut.
          hub.rotation.z = -(windmillAngle(m, t) - (WINDMILL_SHUT / 2) * (Math.PI / 2));
        });
        return;
      }
      case 'kraken': {
        const arm = new THREE.Group();
        const purple = paint(0x8b3fc4, 0.5);
        const suckers = paint(0xf7b9e4, 0.6);
        const segments: THREE.Group[] = [];
        let parent: THREE.Object3D = arm;
        for (let i = 0; i < 9; i++) {
          const seg = new THREE.Group();
          seg.position.y = i === 0 ? 0 : 0.75;
          parent.add(seg);
          const r = 0.55 - i * 0.05;
          part(seg, shapes.capsule, purple, [0, 0.38, 0], [r, 0.4, r]);
          part(seg, shapes.ball, suckers, [0, 0.38, r * 0.85], [r * 0.4, r * 0.4, r * 0.15]);
          segments.push(seg);
          parent = seg;
        }
        group.add(arm);
        const warning = new THREE.Mesh(keep(new THREE.RingGeometry(m.radius - 0.25, m.radius, 32).rotateX(-Math.PI / 2)),
          keep(new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.6, depthWrite: false })));
        group.add(warning);
        const water = hole.hazards.find((h) => h.kind === 'water' && h.y !== undefined)?.y ?? -1.2;
        movers.push((t, time) => {
          const { n, spot, u } = krakenAt(m, t);
          const side = n % 2 ? 1 : -1;
          const [sx, sz] = spot;
          const floor = floor0(sx, sz);
          arm.position.set(sx + side * 4.4, water - 0.2, sz);
          warning.position.set(sx, floor + 0.03, sz);
          warning.visible = u < KRAKEN_SLAM;
          warning.scale.setScalar(0.6 + 0.4 * Math.min(1, u / KRAKEN_SLAM));
          (warning.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.35 * Math.abs(Math.sin(time * 10));
          let rise = 0;
          let lean = 0;
          if (u < KRAKEN_SLAM) {
            rise = Math.min(1, u / 0.8);
            lean = -0.15;
          } else if (u < KRAKEN_LIES) {
            rise = 1;
            lean = Math.min(1, (u - KRAKEN_SLAM) / 0.15) * 1.25;
          } else {
            rise = Math.max(0, 1 - (u - KRAKEN_LIES) / (KRAKEN_GONE - KRAKEN_LIES));
            lean = 1.25 * rise;
          }
          arm.visible = rise > 0.01;
          arm.position.y = water - 0.2 - (1 - rise) * 6;
          arm.rotation.z = side * lean;
          segments.forEach((seg, i) => {
            seg.rotation.z = side * (u < KRAKEN_SLAM ? Math.sin(time * 4 + i * 0.7) * 0.12 : 0.04);
            seg.rotation.x = Math.sin(time * 3 + i) * 0.05;
          });
        });
        return;
      }
      case 'cannon': {
        const cannon = new THREE.Group();
        const iron = paint(0x2b2d33, 0.45, 0.6);
        const wood = paint(0x7a4a26, 0.8);
        part(cannon, shapes.cube, wood, [0, 0.3, 0.4], [1.6, 0.5, 2.0]);
        for (const s of [-1, 1]) part(cannon, shapes.rod, wood, [s * 0.9, 0.45, 0.4], [0.45, 0.12, 0.45], [0, 0, Math.PI / 2]);
        const barrel = new THREE.Group();
        barrel.position.set(0, 0.8, 0.3);
        cannon.add(barrel);
        part(barrel, shapes.rod, iron, [0, 0, 1.0], [0.55, 2.4, 0.55], [Math.PI / 2 - 0.25, 0, 0]);
        part(barrel, shapes.rod, paint(0x111111, 1), [0, 0.3, 2.2], [0.4, 0.05, 0.4], [Math.PI / 2 - 0.25, 0, 0]);
        part(barrel, shapes.ball, iron, [0, -0.25, -0.15], [0.62, 0.62, 0.62]);
        // A funnel at the back, where the ball rolls in.
        part(cannon, shapes.rod, paint(0xffd23f, 0.6), [0, 0.05, -0.2], [0.95, 0.1, 0.95]);
        place(cannon, m.x, floor0(m.x, m.z), m.z);
        movers.push((t) => { barrel.rotation.y = cannonAim(m, t); });
        return;
      }
      case 'conveyor': {
        const map = keep(arrowTexture(128));
        const w = m.x1 - m.x0;
        const d = m.z1 - m.z0;
        map.repeat.set(w / 2.5, d / 2.5);
        map.rotation = Math.atan2(m.vz, m.vx);
        map.center.set(0.5, 0.5);
        const belt = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ map, roughness: 0.6 })));
        belt.receiveShadow = true;
        place(belt, (m.x0 + m.x1) / 2, floor0((m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2) + 0.02, (m.z0 + m.z1) / 2);
        const speed = Math.hypot(m.vx, m.vz);
        movers.push((t) => { map.offset.set(-(t * speed) / 2.5, 0); });
        return;
      }
      case 'turntable': {
        const table = new THREE.Group();
        part(table, shapes.rod, paint(0x3fa9ff, 0.5), [0, 0.03, 0], [m.r, 0.06, m.r]);
        part(table, shapes.rod, paint(0xffffff, 0.5), [0, 0.04, 0], [m.r * 0.3, 0.07, m.r * 0.3]);
        part(table, shapes.cube, paint(0xff5a7a, 0.5), [0, 0.25, 0], [0.36, 0.4, m.r * 2]);
        place(table, m.x, floor0(m.x, m.z), m.z);
        movers.push((t) => { table.rotation.y = turntableAngle(m, t); });
        return;
      }
      case 'bumper': {
        const bumper = new THREE.Group();
        part(bumper, shapes.rod, paint(0xff3fc8, 0.35), [0, 0.35, 0], [m.r, 0.7, m.r]);
        part(bumper, shapes.rod, paint(0xff8ae0, 0.3, 0, bloom ? 1.4 : 0.5), [0, 0.72, 0], [m.r * 0.8, 0.06, m.r * 0.8]);
        part(bumper, shapes.ball, paint(0xffd23f, 0.3), [0, 0.75, 0], [m.r * 0.4, m.r * 0.25, m.r * 0.4]);
        place(bumper, m.x, floor0(m.x, m.z), m.z);
        const b = { mesh: bumper, x: m.x, z: m.z, squash: 0 };
        bumpers.push(b);
        movers.push((_, __, dt) => {
          b.squash = Math.max(0, b.squash - dt * 4);
          const s = 1 + Math.sin(b.squash * 18) * b.squash * 0.2;
          bumper.scale.set(s, 2 - s, s);
        });
        return;
      }
      case 'flipper': {
        const flipper = new THREE.Group();
        part(flipper, shapes.capsule, paint(0xffffff, 0.4), [0, 0.25, m.len / 2], [0.2, m.len / 2, 0.2], [Math.PI / 2, 0, 0]);
        part(flipper, shapes.rod, paint(0xff3b3b, 0.4), [0, 0.3, 0], [0.32, 0.5, 0.32]);
        place(flipper, m.x, floor0(m.x, m.z), m.z);
        movers.push((t) => { flipper.rotation.y = flipperAngle(m, t); });
        return;
      }
      case 'crab': {
        const crab = createCrab();
        crab.group.scale.setScalar(m.r / 0.6);
        // Crabs walk sideways.
        crab.group.rotation.y = Math.atan2(m.b[0] - m.a[0], m.b[1] - m.a[1]) + Math.PI / 2;
        place(crab.group, m.a[0], floor0(m.a[0], m.a[1]), m.a[1]);
        movers.push((t, time) => {
          const [x, z] = crabAt(m, t);
          crab.group.position.x = x - (onTilt(x, z) ? tiltPad!.tilt!.x : 0);
          crab.group.position.z = z;
          crab.walk(time);
        });
        return;
      }
      case 'loop': {
        const y = floor0(m.x, m.z);
        const track = new THREE.Group();
        const ring = keep(new THREE.TorusGeometry(m.r + 0.25, 0.09, 8, 48));
        for (const s of [-1, 1]) {
          const rail = new THREE.Mesh(ring, paint(0xffd23f, 0.4, 0.3));
          rail.rotation.y = Math.PI / 2;
          rail.position.x = (s * m.width) / 2.6;
          track.add(rail);
        }
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          part(track, shapes.cube, paint(0x3fa9ff, 0.5), [0, -Math.cos(a) * (m.r + 0.25), Math.sin(a) * (m.r + 0.25)], [m.width / 1.3, 0.06, 0.5], [a, 0, 0]);
        }
        place(track, m.x, y + m.r, m.z);
        loops[index] = { m, y };
        return;
      }
      case 'jump': {
        const w = m.x1 - m.x0;
        const d = m.z1 - m.z0;
        const pad = new THREE.Group();
        part(pad, shapes.cube, paint(0x2bd9ff, 0.3, 0, bloom ? GLOW * 0.6 : 0.5), [0, 0.05, 0], [w, 0.1, d]);
        for (let i = 0; i < 3; i++) part(pad, shapes.cone, paint(0xffffff, 0.3), [0, 0.12, -d / 3 + (i * d) / 3], [0.5, 0.05, 0.4], [Math.PI / 2, 0, 0]);
        place(pad, (m.x0 + m.x1) / 2, floor0((m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2), (m.z0 + m.z1) / 2);
        return;
      }
    }
  });

  let animated = has(rung, 'water');
  function setWater(on: boolean) {
    animated = on;
    for (const l of liquids) {
      l.material.map = on ? l.map : null;
      l.material.color.set(on ? 0xffffff : l.material.transparent ? 0x2fb5e6 : 0xff6a1a);
      l.material.needsUpdate = true;
      if (!on) l.time.value = 0;
    }
  }
  setWater(animated);

  return {
    group,
    update(t, shown, time, dt) {
      if (tiltPad) tilt.rotation.z = Math.atan(tiltSlope(tiltPad, t));
      for (const s of streams) s.mesh.position.x = (s.hazard.x0 + s.hazard.x1) / 2 + hazardShift(s.hazard, t);
      for (const move of movers) move(t, time, dt);
      boxes.forEach((box, i) => {
        box.visible = shown[i] ?? true;
        box.rotation.y = time * 1.5 + i;
        box.children[0]!.position.y = Math.sin(time * 3 + i) * 0.12;
      });
      if (animated) {
        for (const l of liquids) {
          l.time.value = time;
          l.map.offset.set(time * 0.02, time * (l.material.transparent ? 0.03 : 0.08));
        }
      }
      // The flag ripples.
      const position = flagGeometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) {
        const x = flagBase[i * 3]! + 0.45;
        position.setZ(i, Math.sin(time * 6 - x * 5) * 0.08 * x);
      }
      position.needsUpdate = true;
      if (hole.cup.erupt) {
        const on = erupting(hole.cup, t);
        fountain.visible = on;
        if (on) {
          const u = (time * 8) % 1;
          fountain.scale.set(0.6 + u * 0.2, 3 + Math.sin(time * 20) * 0.6, 0.6 + u * 0.2);
          fountain.position.y = cupY + 1.5;
        }
      }
    },
    loopSpot(index, progress, r, out) {
      const loop = loops[index];
      if (!loop) return out.set(0, 0, 0);
      const a = progress * Math.PI * 2;
      const radius = loop.m.r - r;
      return out.set(loop.m.x, loop.y + loop.m.r - Math.cos(a) * radius - r, loop.m.z + Math.sin(a) * radius);
    },
    bump(x, z) {
      for (const b of bumpers) if (Math.hypot(b.x - x, b.z - z) < 3) b.squash = 1;
    },
    setWater,
    groundAt(x, z, t) {
      return floorAt(hole, x, z, t) ?? seaY ?? 0;
    },
    dispose() {
      for (const d of disposables) d.dispose();
      group.removeFromParent();
    },
  };
}
