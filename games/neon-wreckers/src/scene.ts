import * as THREE from 'three';
import { bowlAt, DECKS, FLAT_RADIUS, LOOP, PADS, PILLARS, RIM_HEIGHT, RIM_RADIUS, SLABS, TUNNEL } from './arena.ts';
import { Build } from './shapes.ts';
import { PAD_REACH } from './tuning.ts';
import { isWeapon } from './weapons.ts';
import type { PadItem } from './weapons.ts';

/** Sunset Grid: the arena, the sky, and the one material everything solid is drawn with. */

export const NEON = { magenta: '#ff2e9a', cyan: '#22e0ff', orange: '#ff9a2e', violet: '#9a5bff', lime: '#b6ff3c', white: '#fff3ff' } as const;
/** Where the sun sits, as an angle round from +x toward +z. */
const SUN = Math.PI * 0.25;

/**
 * Plain colors with no lights: faces are a little lighter toward the sky, glowing parts are at
 * full brightness and pulse slowly (once every 6 seconds), and the floor gets its grid lines here.
 */
export function createPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float finish;
      varying vec3 vColor;
      varying vec3 vSpot;
      varying float vGlow;
      varying float vGrid;
      void main() {
        vec3 c = color;
        vec3 n = normal;
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          if (finish > 0.5 && finish < 1.5 || finish > 2.5 && finish < 3.5) c *= instanceColor;
        #endif
        vGlow = finish > 1.5 && finish < 3.5 ? 1.0 : 0.0;
        vGrid = finish > 3.5 ? 1.0 : 0.0;
        n = normalize(mat3(modelMatrix) * n);
        float light = 0.6 + 0.3 * n.y + 0.2 * dot(n, vec3(0.7, 0.0, 0.7));
        vColor = mix(c * clamp(light, 0.3, 1.1), c, vGlow);
        vec4 world = modelMatrix * p;
        vSpot = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 vColor;
      varying vec3 vSpot;
      varying float vGlow;
      varying float vGrid;
      // Lines that stay smooth and fade instead of shimmering far away.
      vec2 lines(vec2 uv, float width) {
        vec2 d = fwidth(uv);
        vec2 w = max(vec2(width), d);
        vec2 off = abs(fract(uv - 0.5) - 0.5);
        return smoothstep(w + d, max(w - d, 0.0), off) * clamp(width / w, 0.0, 1.0);
      }
      void main() {
        float pulse = 0.93 + 0.07 * sin(time * 1.047);
        vec3 c = vColor * mix(1.0, pulse, vGlow);
        if (vGrid > 0.5) {
          vec2 uv = vSpot.xz / 8.0;
          vec2 near = lines(uv, 0.014);
          // A soft glow either side of each line, gone by the time lines are close together.
          vec2 halo = 1.0 - min(abs(fract(uv - 0.5) - 0.5) / 0.13, 1.0);
          halo = halo * halo * 0.34 * (1.0 - min(fwidth(uv) * 4.0, 1.0));
          c += (vec3(1.0, 0.03, 0.34) * (near.x + halo.x) + vec3(0.02, 0.62, 1.0) * (near.y + halo.y)) * pulse * 0.8;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

type V = readonly [number, number, number];

/** The whole arena as one mesh. */
export function createArena(paint: THREE.Material): THREE.Mesh {
  const b = new Build();
  const at = (a: number, r: number, y: number): V => [Math.cos(a) * r, y, Math.sin(a) * r];
  const around = (n: number, fn: (a: number, c: number, i: number) => void) => {
    for (let i = 0; i < n; i++) fn((i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2, i);
  };

  // The floor and the bowl's curve, in narrower rings where it's steeper.
  const rings = [0, FLAT_RADIUS, 160, 174.6, 177.4, 179.8, 181.6, 182.8, 183.6, RIM_RADIUS];
  around(96, (a, c, i) => {
    for (let k = 1; k < rings.length; k++) {
      const [r0, r1] = [rings[k - 1]!, rings[k]!];
      const [y0, y1] = [bowlAt(r0), bowlAt(r1)];
      const corners: V[] = [at(a, r0, y0), at(c, r0, y0), at(c, r1, y1), at(a, r1, y1)];
      b.face(r0 === 0 ? [corners[0]!, corners[2]!, corners[3]!] : corners, r0 < 174 ? '#150a30' : i % 8 < 4 ? '#24104a' : '#1c0c3c', 'grid');
    }
    // Where it turns steep, and the glowing edge cars fly off. It's rounded off outside, so nothing past it looks like floor.
    const steep = rings[3]!;
    b.face([at(a, steep, bowlAt(steep) + 0.05), at(c, steep, bowlAt(steep) + 0.05), at(c, steep + 0.5, bowlAt(steep + 0.5) + 0.05), at(a, steep + 0.5, bowlAt(steep + 0.5) + 0.05)], NEON.cyan, 'glow');
    b.face([at(a, RIM_RADIUS - 0.12, bowlAt(RIM_RADIUS - 0.25)), at(c, RIM_RADIUS - 0.12, bowlAt(RIM_RADIUS - 0.25)), at(c, RIM_RADIUS, RIM_HEIGHT + 0.25), at(a, RIM_RADIUS, RIM_HEIGHT + 0.25)], NEON.magenta, 'glow');
    b.face([at(a, RIM_RADIUS, RIM_HEIGHT + 0.25), at(c, RIM_RADIUS, RIM_HEIGHT + 0.25), at(c, RIM_RADIUS + 0.9, RIM_HEIGHT), at(a, RIM_RADIUS + 0.9, RIM_HEIGHT)], NEON.magenta, 'glow');
    b.face([at(a, RIM_RADIUS + 0.9, RIM_HEIGHT), at(c, RIM_RADIUS + 0.9, RIM_HEIGHT), at(c, RIM_RADIUS + 2, RIM_HEIGHT - 6), at(a, RIM_RADIUS + 2, RIM_HEIGHT - 6)], '#1a0d38');
  });

  // The raised roads.
  for (const { inner, outer, y, thick, mid, half } of DECKS) {
    const whole = half >= Math.PI;
    const n = whole ? 64 : 16;
    for (let i = 0; i < n; i++) {
      const a = mid - half + (i / n) * half * 2;
      const c = mid - half + ((i + 1) / n) * half * 2;
      b.face([at(a, inner, y), at(c, inner, y), at(c, outer, y), at(a, outer, y)], '#3b2470');
      b.face([at(c, inner, y - thick), at(a, inner, y - thick), at(a, outer, y - thick), at(c, outer, y - thick)], '#1a0d38');
      b.face([at(a, outer, y - thick), at(a, outer, y), at(c, outer, y), at(c, outer, y - thick)], '#4a2a8c');
      b.face([at(c, inner, y - thick), at(c, inner, y), at(a, inner, y), at(a, inner, y - thick)], '#4a2a8c');
      b.strip(at(a, outer, y), at(c, outer, y), 0.3, NEON.cyan);
      b.strip(at(a, inner, y), at(c, inner, y), 0.3, NEON.cyan);
      // A dashed line down the middle.
      const m = (inner + outer) / 2;
      if (i % 2 === 0) b.face([at(a, m - 0.15, y + 0.04), at(c, m - 0.15, y + 0.04), at(c, m + 0.15, y + 0.04), at(a, m + 0.15, y + 0.04)], NEON.violet, 'glow');
    }
  }

  for (const s of SLABS) {
    /** Along it, across it, and up. */
    const p = (l: number, w: number, h: number): V => [s.x + s.ux * l - s.uz * w, h, s.z + s.uz * l + s.ux * w];
    const { hl, hw, y0, y1 } = s;
    const roof = s.kind === 'roof';
    const under = roof ? y0 - s.thick : 0;
    b.face([p(-hl, hw, y0), p(hl, hw, y1), p(hl, -hw, y1), p(-hl, -hw, y0)], roof ? '#3b2470' : '#43246e');
    b.face([p(-hl, hw, under), p(hl, hw, under), p(hl, hw, y1), p(-hl, hw, y0)], '#341a62');
    b.face([p(hl, -hw, under), p(-hl, -hw, under), p(-hl, -hw, y0), p(hl, -hw, y1)], '#341a62');
    b.face([p(hl, hw, under), p(hl, -hw, under), p(hl, -hw, y1), p(hl, hw, y1)], '#57248a');
    if (roof) {
      b.face([p(-hl, -hw, under), p(-hl, hw, under), p(-hl, hw, y0), p(-hl, -hw, y0)], '#57248a');
      b.face([p(-hl, -hw, under), p(hl, -hw, under), p(hl, hw, under), p(-hl, hw, under)], '#22104a');
      continue;
    }
    const lift = 0.05;
    b.strip(p(-hl, hw, y0 + lift), p(hl, hw, y1 + lift), 0.28, NEON.orange);
    b.strip(p(-hl, -hw, y0 + lift), p(hl, -hw, y1 + lift), 0.28, NEON.orange);
    b.strip(p(hl, -hw, y1), p(hl, hw, y1), 0.28, NEON.orange);
    // Chevrons pointing up the ramp.
    const rise = (l: number) => y0 + ((y1 - y0) * (l + hl)) / (2 * hl) + lift;
    for (let l = -hl + 2.2; l < hl - 2; l += 4) {
      for (const side of [-1, 1]) {
        const corners = [p(l, side * 2.2, rise(l)), p(l + 1.6, 0, rise(l + 1.6)), p(l + 2.3, 0, rise(l + 2.3)), p(l + 0.7, side * 2.2, rise(l + 0.7))];
        b.face(side < 0 ? corners : corners.reverse(), '#c45a2a', 'glow');
      }
    }
  }
  // Light strips inside the tunnels, and round their ends.
  for (const t of SLABS) {
    if (t.kind !== 'roof') continue;
    const p = (l: number, h: number, w: number): V => [t.x + t.ux * l - t.uz * w, h, t.z + t.uz * l + t.ux * w];
    for (const side of [-1, 1]) {
      const w = side * (TUNNEL.width / 2 - 0.05);
      for (const h of [0.9, 3.2]) b.strip(p(-TUNNEL.length / 2, h, w), p(TUNNEL.length / 2, h, w), 0.18, h < 2 ? NEON.magenta : NEON.cyan);
      const l = side * (TUNNEL.length / 2 + 0.05);
      const top = TUNNEL.y - TUNNEL.thick;
      b.strip(p(l, 0, -TUNNEL.width / 2), p(l, top, -TUNNEL.width / 2), 0.35, NEON.magenta);
      b.strip(p(l, 0, TUNNEL.width / 2), p(l, top, TUNNEL.width / 2), 0.35, NEON.magenta);
      b.strip(p(l, top, -TUNNEL.width / 2), p(l, top, TUNNEL.width / 2), 0.35, NEON.magenta);
    }
  }

  for (const q of PILLARS) {
    const leg = q.top < LOOP.y;
    b.drum(q.x, 0, q.z, q.r, q.r, q.top, leg ? 6 : 8, '#5a3a9c');
    // Bright rings low down, so you see it coming.
    for (const h of leg ? [1] : [1, q.top - 0.5]) b.drum(q.x, h, q.z, q.r + 0.12, q.r + 0.12, 0.35, leg ? 6 : 8, leg ? NEON.violet : NEON.white, 'glow');
  }

  const mesh = new THREE.Mesh(b.done(), paint);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** The dusk sky, the big striped sun and a jagged line of mountains, all on one dome. */
export function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: new THREE.Vector3(Math.cos(SUN), 0.27, Math.sin(SUN)).normalize() } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sun;
      varying vec3 vDir;
      float peak(float a, float n, float shift) { return abs(fract(a * n + shift) - 0.5) * 2.0; }
      void main() {
        vec3 d = normalize(vDir);
        float up = d.y;
        vec3 c = mix(vec3(0.95, 0.16, 0.36), vec3(0.23, 0.03, 0.34), smoothstep(0.02, 0.34, up));
        c = mix(c, vec3(0.018, 0.006, 0.09), smoothstep(0.28, 0.85, up));
        // How far across and up from the middle of the sun, in sun widths.
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), sun));
        vec2 s = vec2(dot(d, side), dot(d, cross(sun, side))) / 0.3;
        float r = length(s);
        float edge = fwidth(r);
        // Not its mirror image on the other side of the sky.
        if (dot(d, sun) < 0.0) r = 9.0;
        c += vec3(0.9, 0.12, 0.3) * exp(-max(r - 1.0, 0.0) * 2.6) * 0.4;
        float disc = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, r);
        // Dark bands that get thicker toward the bottom.
        float gap = clamp(0.5 - s.y, 0.0, 1.5) * 0.36;
        float band = s.y * 5.0;
        float stripe = smoothstep(gap - fwidth(band), gap + fwidth(band), fract(band));
        if (s.y > 0.5) stripe = 1.0;
        c = mix(c, mix(vec3(1.0, 0.07, 0.3), vec3(1.0, 0.72, 0.1), s.y * 0.5 + 0.5), disc * stripe);
        float a = atan(d.z, d.x) / 6.28318;
        float ridge = 0.1 + 0.075 * peak(a, 9.0, 0.1) + 0.05 * peak(a, 23.0, 0.35) + 0.018 * peak(a, 61.0, 0.0);
        float gone = fwidth(up) + 0.0005;
        c = mix(c, vec3(0.2, 0.85, 1.0), (1.0 - smoothstep(0.0, gone * 1.5, abs(up - ridge))) * 0.55);
        c = mix(vec3(0.045, 0.012, 0.13), c, smoothstep(ridge - gone, ridge, up));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  // Further away than the far side of the arena.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), mat);
  sky.frustumCulled = false;
  // Last, so only the sky you can see is worked out.
  sky.renderOrder = 1;
  return sky;
}

/** The glowing plates things sit on, and a soft column of light over the full ones: green for weapons, white for repair kits, blue for turbo. */
export function createPads(paint: THREE.Material): { plates: THREE.InstancedMesh; beams: THREE.InstancedMesh; show(pads: readonly (PadItem | null)[]): void } {
  const plate = new Build()
    .drum(0, 0, 0, PAD_REACH * 0.72, PAD_REACH * 0.66, 0.16, 8, '#2b1a55')
    .drum(0, 0.02, 0, PAD_REACH * 0.84, PAD_REACH * 0.8, 0.1, 8, '#ffffff', 'paintGlow').done();
  const plates = new THREE.InstancedMesh(plate, paint, PADS.length);
  const beam = new THREE.CylinderGeometry(1.5, 1.9, 7, 12, 1, true);
  beam.translate(0, 3.5, 0);
  const light = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float h; varying vec3 c; void main() { h = position.y / 7.0; c = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float h; varying vec3 c; void main() { gl_FragColor = vec4(c * 0.3 * (1.0 - h) * (1.0 - h), 1.0); }',
  });
  const beams = new THREE.InstancedMesh(beam, light, PADS.length);
  plates.frustumCulled = beams.frustumCulled = false;
  const m = new THREE.Matrix4();
  PADS.forEach((p, i) => plates.setMatrixAt(i, padPlace(p, m)));
  const weapon = new THREE.Color(NEON.lime);
  const boosts = { repair: new THREE.Color(NEON.white), turbo: new THREE.Color(NEON.cyan) };
  // Sets the beams' colors up before the first draw.
  beams.setColorAt(0, weapon);
  const empty = new THREE.Color('#3b4a2c');
  let last = '';
  return {
    plates, beams,
    show(pads) {
      const now = pads.join();
      if (now === last) return;
      last = now;
      let n = 0;
      pads.forEach((item, i) => {
        const color = item === null ? empty : isWeapon(item) ? weapon : boosts[item];
        plates.setColorAt(i, color);
        if (item === null) return;
        beams.setMatrixAt(n, m.makeTranslation(PADS[i]!.x, PADS[i]!.y, PADS[i]!.z));
        beams.setColorAt(n++, color);
      });
      beams.count = n;
      beams.visible = n > 0;
      beams.instanceMatrix.needsUpdate = true;
      beams.instanceColor!.needsUpdate = true;
      plates.instanceColor!.needsUpdate = true;
    },
  };
}

/** Flat on the floor, or tilted to match the bowl. */
function padPlace(p: { x: number; z: number; y: number }, m: THREE.Matrix4): THREE.Matrix4 {
  const r = Math.hypot(p.x, p.z);
  const slope = (bowlAt(r + 0.1) - bowlAt(r - 0.1)) / 0.2;
  const up = p.y === LOOP.y ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3((-p.x / r || 0) * slope, 1, (-p.z / r || 0) * slope).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  return m.compose(new THREE.Vector3(p.x, p.y + 0.03, p.z), turn, new THREE.Vector3(1, 1, 1));
}

/** A name on a little sign that always faces you. It shows through things, so you can find people. */
export function createTag(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.font = "800 36px 'Nunito Variable', Nunito, sans-serif";
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 9;
  c.lineJoin = 'round';
  c.strokeStyle = '#12062c';
  c.strokeText(text, 128, 32, 240);
  c.fillStyle = color;
  c.fillText(text, 128, 32, 240);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
  sprite.renderOrder = 3;
  return sprite;
}

export function disposeAll(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.Material[]) {
      if ('map' in m) (m.map as THREE.Texture | null)?.dispose();
      m.dispose();
    }
  });
}
