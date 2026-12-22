import * as THREE from 'three';
import { takeShadow } from './hand.ts';
import type { HandShadow } from './hand.ts';
import { BACK_CORNER, HALF_X, HALF_Z, liningAt, outside, POCKETS } from './purse.ts';
import type { Spot } from './purse.ts';
import type { ViewKind } from './shared.ts';

/** The purse itself, what it's sitting on, and little puffs. */

/** How thick the leather is, and how far its sides lean out. */
const THICK = 0.4;
const LEAN = 0.75;
/** How high the opening is at the back, and on the side the camera looks from, where it would get in the way. */
const RIM_HIGH = 3.1;
const RIM_LOW = 1.5;
const LEATHER = 0x9c2f52;

function painted(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** Quilted satin, with a stitched diamond pattern and a tiny flower in each. */
const quilt = () => painted(128, 128, (g) => {
  g.fillStyle = '#4f9fa3';
  g.fillRect(0, 0, 128, 128);
  const puff = (x: number, y: number) => {
    const glow = g.createRadialGradient(x, y, 4, x, y, 58);
    glow.addColorStop(0, '#6cbcbdcc');
    glow.addColorStop(1, '#6cbcbd00');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
  };
  for (const [x, y] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]] as const) puff(x, y);
  g.strokeStyle = '#2f7479';
  g.lineWidth = 2.5;
  g.setLineDash([7, 5]);
  g.beginPath();
  g.moveTo(-4, 60); g.lineTo(68, 132); g.moveTo(60, -4); g.lineTo(132, 68);
  g.moveTo(68, -4); g.lineTo(-4, 68); g.moveTo(132, 60); g.lineTo(60, 132);
  g.stroke();
  g.fillStyle = '#d9f0ea';
  for (const [x, y] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]] as const) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.beginPath();
      g.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 2.6, 0, 7);
      g.fill();
    }
  }
});

/** A crocheted blanket on Grandma's lap. */
const blanket = () => painted(256, 256, (g) => {
  const colors = ['#e8b877', '#d98f6a', '#c9b38c', '#e0a08a'];
  for (let i = 0; i < 4; i++) {
    const [x, y] = [(i % 2) * 128, (i >> 1) * 128];
    for (const [inset, color] of [[0, '#f4e6cd'], [12, colors[i]!], [34, '#f4e6cd'], [46, colors[(i + 1) % 4]!]] as const) {
      g.fillStyle = color;
      g.fillRect(x + inset, y + inset, 128 - inset * 2, 128 - inset * 2);
    }
  }
  g.strokeStyle = '#7a4a2a26';
  for (let i = 0; i < 256; i += 8) {
    g.beginPath();
    g.moveTo(0, i); g.lineTo(256, i); g.moveTo(i, 0); g.lineTo(i, 256);
    g.stroke();
  }
});

/** The soft floor: a grid pulled in to the purse's outline, with rounded corners at the back only. */
function createFloor(shadow: HandShadow): THREE.Mesh {
  const [across, along] = [84, 48];
  const shape = new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2, across, along).rotateX(-Math.PI / 2);
  const at = shape.getAttribute('position');
  const uv = shape.getAttribute('uv');
  for (let i = 0; i < at.count; i++) {
    let [x, z] = [at.getX(i), at.getZ(i)];
    const out = z < 0 ? outside(x, z, 0) : null;
    if (out) {
      x += out.nx * out.far;
      z += out.nz * out.far;
    }
    at.setXYZ(i, x, liningAt(x, z), z);
    uv.setXY(i, x / 1.9, z / 1.9);
  }
  shape.computeVertexNormals();
  return new THREE.Mesh(shape, takeShadow(new THREE.MeshPhongMaterial({ map: quilt(), specular: 0x334444, shininess: 18 }), shadow));
}

interface EdgePoint { x: number; z: number; nx: number; nz: number }

/** The outline of the purse, from the front left corner round the back to the front right, and across the front if `all`. */
function outline(all: boolean): EdgePoint[] {
  const points: EdgePoint[] = [];
  const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, n: number) => {
    for (let i = 0; i <= n; i++) points.push({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, nx, nz });
  };
  const curve = (cx: number, cz: number, r: number, from: number, to: number) => {
    for (let i = 1; i < 12; i++) {
      const a = from + ((to - from) * i) / 12;
      points.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
    }
  };
  const [ix, iz] = [HALF_X - BACK_CORNER, HALF_Z - BACK_CORNER];
  line(-HALF_X, HALF_Z, -HALF_X, -iz, -1, 0, 10);
  curve(-ix, -iz, BACK_CORNER, Math.PI, Math.PI * 1.5);
  line(-ix, -HALF_Z, ix, -HALF_Z, 0, -1, 14);
  curve(ix, -iz, BACK_CORNER, Math.PI * 1.5, Math.PI * 2);
  line(HALF_X, -iz, HALF_X, HALF_Z, 1, 0, 10);
  if (all) {
    line(HALF_X, HALF_Z, -HALF_X, HALF_Z, 0, 1, 24);
  }
  return points;
}

/** Joins rows of points into a surface. */
function sheet(rows: THREE.Vector3[][], scale: number): THREE.BufferGeometry {
  const across = rows[0]!.length;
  const shape = new THREE.BufferGeometry().setFromPoints(rows.flat());
  const uv: number[] = [];
  const faces: number[] = [];
  rows.forEach((row, r) => {
    let gone = 0;
    row.forEach((p, i) => {
      if (i) gone += p.distanceTo(row[i - 1]!);
      uv.push(gone / scale, (r / (rows.length - 1)) * (2 / scale));
      if (!i || !r) return;
      const a = r * across + i;
      faces.push(a - across - 1, a - across, a - 1, a - across, a, a - 1);
    });
  });
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

/**
 * The sides, with a zipper round the opening. `toward` is the way to the camera, where the opening is
 * lower. Only the inside of each side is drawn, so the near one never hides anybody.
 */
function createSides(toward: Spot, cut: boolean, lining: THREE.Material, leather: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const edge = outline(!cut);
  const top = (p: EdgePoint) => {
    const near = Math.max(0, p.nx * toward.x + p.nz * toward.z);
    return RIM_HIGH + (RIM_LOW - RIM_HIGH) * (cut ? 0 : near > 0 ? near : 0);
  };
  // Corners between two straight sides would jump from one height to the other, so smooth them out.
  let tops = edge.map(top);
  const beside = (i: number, t: number) => (cut ? tops[i] ?? t : tops.at(i % tops.length)!);
  for (let n = 0; n < 5; n++) tops = tops.map((t, i) => (beside(i - 1, t) + t * 2 + beside(i + 1, t)) / 4);
  // All the way round, it ends where it began.
  if (!cut) {
    edge.push(edge[0]!);
    tops.push(tops[0]!);
  }
  const at = (p: EdgePoint, i: number, t: number, out = 0) => {
    const y0 = liningAt(p.x, p.z);
    const lean = LEAN * t + out;
    return new THREE.Vector3(p.x + p.nx * lean, y0 + (tops[i]! - y0) * t, p.z + p.nz * lean);
  };
  const rows = [0, 0.33, 0.66, 1].map((t) => edge.map((p, i) => at(p, i, t)));
  group.add(new THREE.Mesh(sheet(rows, 1.9), lining));

  const curve = new THREE.CatmullRomCurve3(edge.map((p, i) => at(p, i, 1, 0.14)).filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]!) > 0.02));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.24, 8), leather));
  const count = Math.floor(curve.getLength() / 0.24);
  const teeth = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.13, 0.12, 0.2), new THREE.MeshPhongMaterial({ color: 0xffd25e, emissive: 0x3a2800, specular: 0xffffff, shininess: 70 }), count,
  );
  const pose = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt(i / count);
    const next = curve.getTangentAt(i / count);
    pose.position.copy(p).y += 0.23;
    pose.rotation.set(0, Math.atan2(-next.z, next.x), 0);
    pose.updateMatrix();
    teeth.setMatrixAt(i, pose.matrix);
  }
  group.add(teeth);
  return group;
}

/** The cut edge at the front: leather outside and padding inside, up both sides and along the floor. */
function createCutEdge(leather: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const inner: THREE.Vector2[] = [];
  const side = liningAt(HALF_X, HALF_Z);
  inner.push(new THREE.Vector2(-HALF_X - LEAN, RIM_HIGH));
  for (let i = 0; i <= 48; i++) {
    const x = -HALF_X + (i / 48) * HALF_X * 2;
    inner.push(new THREE.Vector2(x, i === 0 || i === 48 ? side : liningAt(x, HALF_Z)));
  }
  inner.push(new THREE.Vector2(HALF_X + LEAN, RIM_HIGH));
  /** The same line, moved outward. */
  const off = (far: number) => inner.map((p, i) => {
    const [a, b] = [inner[Math.max(0, i - 1)]!, inner[Math.min(inner.length - 1, i + 1)]!];
    const along = b.clone().sub(a).normalize();
    return new THREE.Vector2(p.x + along.y * far, p.y - along.x * far);
  });
  for (const [from, to, material, z] of [
    [0, THICK * 0.45, new THREE.MeshLambertMaterial({ color: 0xf6ead2 }), 0],
    [THICK * 0.45, THICK, leather, 0.02],
  ] as const) {
    const shape = new THREE.Shape([...(from ? off(from) : inner), ...off(to).reverse()]);
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.16 + z, bevelEnabled: false }), material);
    mesh.position.z = HALF_Z;
    group.add(mesh);
  }
  return group;
}

/** Flat-topped pockets sewn onto the lining, with stitches along the edges and a pearl button. */
function createPockets(shadow: HandShadow): THREE.Group {
  const group = new THREE.Group();
  const cloth = takeShadow(new THREE.MeshLambertMaterial({ color: 0x3f7fa8 }), shadow);
  const topCloth = takeShadow(new THREE.MeshLambertMaterial({ color: 0x62a3cc }), shadow);
  const thread = new THREE.MeshLambertMaterial({ color: 0xf6ead2 });
  const pearl = new THREE.MeshPhongMaterial({ color: 0xfff3e2, specular: 0xffffff, shininess: 90 });
  for (const p of POCKETS) {
    const [wide, deep, high] = [p.x1 - p.x0, p.z1 - p.z0, p.top + 0.4];
    const [x, z] = [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2];
    const box = new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep), [cloth, cloth, topCloth, cloth, cloth, cloth]);
    box.position.set(x, p.top - high / 2, z);
    group.add(box);
    const stitch = (sx: number, sy: number, sz: number, w: number, h: number, d: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), thread);
      mesh.position.set(sx, sy, sz);
      group.add(mesh);
    };
    for (let i = p.x0 + 0.2; i < p.x1 - 0.1; i += 0.3) {
      stitch(i, p.top - 0.14, p.z1 + 0.01, 0.16, 0.045, 0.03);
      stitch(i, p.top + 0.01, p.z1 - 0.14, 0.16, 0.03, 0.045);
    }
    for (let i = p.z0 + 0.2; i < p.z1 - 0.1; i += 0.3) {
      if (p.x0 > 0) stitch(p.x0 + 0.14, p.top + 0.01, i, 0.045, 0.03, 0.16);
      if (p.x0 > 0) stitch(p.x0 - 0.01, p.top - 0.14, i, 0.03, 0.045, 0.16);
      if (p.x1 < HALF_X) stitch(p.x1 - 0.14, p.top + 0.01, i, 0.045, 0.03, 0.16);
      if (p.x0 < 0) stitch(p.x0 + 0.14, p.top + 0.01, i, 0.045, 0.03, 0.16);
    }
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), pearl);
    button.position.set(x, p.top * 0.6, p.z1 + 0.02);
    group.add(button);
  }
  return group;
}

export function createWorld(scene: THREE.Scene, kind: ViewKind, shadow: HandShadow) {
  scene.background = new THREE.Color(kind === 'cutaway' ? 0xf3d9b8 : 0xd9a679);
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xa07a8c, 2));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
  sun.position.set(-4, 12, 7);
  scene.add(sun);

  const lap = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshLambertMaterial({ map: blanket() }));
  lap.material.map!.repeat.set(26, 26);
  lap.rotation.x = -Math.PI / 2;
  lap.position.y = -THICK - 0.12;
  scene.add(lap, createFloor(shadow), createPockets(shadow));

  const lining = new THREE.MeshPhongMaterial({ map: quilt(), color: 0xc9d6dc, specular: 0x223333, shininess: 14 });
  const leather = new THREE.MeshPhongMaterial({ color: LEATHER, specular: 0x553344, shininess: 30 });
  /** From above, the low side is wherever the camera looks from: the front, or the right on a tall screen. */
  const sides = kind === 'cutaway'
    ? [createSides({ x: 0, z: 1 }, true, lining, leather)]
    : [createSides({ x: 0, z: 1 }, false, lining, leather), createSides({ x: 1, z: 0 }, false, lining, leather)];
  scene.add(...sides);
  if (kind === 'cutaway') scene.add(createCutEdge(leather));

  // Two handles, up behind the back.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(3, 0.26, 10, 48, Math.PI), leather);
  handle.position.set(0, RIM_HIGH - 0.1, -HALF_Z - LEAN - 0.3);
  handle.rotation.x = -0.5;
  scene.add(handle);

  return {
    /** Which way round the camera is, after the screen changes shape. */
    face(turn: number) {
      if (sides.length < 2) return;
      sides[0]!.visible = turn === 0;
      sides[1]!.visible = turn !== 0;
    },
  };
}

/** Soft rings that spread out where something lands or gets shoved. */
export function createPuffs(scene: THREE.Scene) {
  const shape = new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2);
  const puffs = Array.from({ length: 14 }, () => {
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    mesh.renderOrder = 5;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, age: 1, size: 1 };
  });
  let next = 0;
  return {
    add(at: Spot & { y: number }, size: number, color = '#ffffff') {
      const puff = puffs[next++ % puffs.length]!;
      puff.mesh.position.set(at.x, at.y + 0.12, at.z);
      puff.mesh.material.color.set(color);
      puff.age = 0;
      puff.size = size;
    },
    update(dt: number) {
      for (const puff of puffs) {
        puff.age = Math.min(1, puff.age + dt * 2.8);
        puff.mesh.visible = puff.age < 1;
        puff.mesh.scale.setScalar(0.4 + (puff.size - 0.4) * (1 - (1 - puff.age) ** 2));
        puff.mesh.material.opacity = (1 - puff.age) * 0.9;
      }
    },
  };
}
