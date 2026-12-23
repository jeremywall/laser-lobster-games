import * as THREE from 'three';

/** Little things all the models use. Copied from Snack Bombers. */

/** Repeatable random numbers, so everyone's office is the same. */
export function dice(seed: number): () => number {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** A texture painted by `draw`. */
export function picture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const FONT = '800 44px "Nunito Variable", "Nunito", system-ui, sans-serif';
function measure(text: string): number {
  const g = document.createElement('canvas').getContext('2d')!;
  g.font = FONT;
  return Math.ceil(g.measureText(text).width);
}

/** Words that float over a plane. `userData.wide` is its width for a height of 1. */
export function createLabel(text: string, color: string): THREE.Sprite {
  const width = measure(text) + 40;
  const map = picture(width, 68, (g) => {
    g.font = FONT;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineWidth = 12;
    g.strokeStyle = '#0c1330';
    g.strokeText(text, width / 2, 36);
    g.fillStyle = color;
    g.fillText(text, width / 2, 36);
  });
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false }));
  label.userData.wide = width / 68;
  label.renderOrder = 10;
  return label;
}

/** A sign that hangs in the office, lit from inside. `high` is how tall it is, and it's as wide as its words need. */
export function createSign(text: string, high: number, ink: string, plate: string): THREE.Mesh {
  const width = measure(text) + 56;
  const map = picture(width, 76, (g) => {
    g.fillStyle = plate;
    g.fillRect(0, 0, width, 76);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.strokeRect(5, 5, width - 10, 66);
    g.font = FONT;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = ink;
    g.fillText(text, width / 2, 41);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry((high * width) / 76, high), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
}

/** Frees everything these use on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    if (!(node instanceof THREE.Sprite)) geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}

/** Joins shapes into one, each with its own color. They all have to be indexed or none of them. */
export function join(parts: readonly (readonly [THREE.BufferGeometry, THREE.ColorRepresentation])[]): THREE.BufferGeometry {
  const [at, normals, colors]: [number[], number[], number[]] = [[], [], []];
  for (const [shape, tint] of parts) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    const color = new THREE.Color(tint);
    at.push(...flat.getAttribute('position').array);
    normals.push(...flat.getAttribute('normal').array);
    for (let i = 0; i < flat.getAttribute('position').count; i++) colors.push(color.r, color.g, color.b);
    if (flat !== shape) flat.dispose();
    shape.dispose();
  }
  const joined = new THREE.BufferGeometry();
  joined.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  joined.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  joined.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return joined;
}
