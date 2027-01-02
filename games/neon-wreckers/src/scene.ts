import * as THREE from 'three';
import { bowlAt, DECKS, FLAT_RADIUS, LOOP, PADS, PILLARS, RIM_HEIGHT, RIM_RADIUS, SLABS, TUNNEL } from './arena.ts';
import { addPalms, addSignPosts } from './backdrop.ts';
import { NEON, SUN } from './looks.ts';
import { Crew } from './crew.ts';
import { Build } from './shapes.ts';
import type { V } from './shapes.ts';
import { PAD_REACH } from './tuning.ts';
import { isWeapon } from './weapons.ts';
import type { PadItem } from './weapons.ts';

/** Sunset Grid: the arena, the sky, and the one material everything solid is drawn with. */

/** Toward the middle of the sun. */
const TO_SUN = new THREE.Vector3(Math.cos(SUN), 0.27, Math.sin(SUN)).normalize();
/** How much brighter than full the lights are while the glow effect's on, so it can tell them from everything else. */
const BLAZE = 1.3;

/**
 * Plain colors with no lights: faces are a little lighter toward the sky, glowing parts are at
 * full brightness and pulse slowly (once every 6 seconds), and the floor gets its grid lines here.
 *
 * Two extras can be switched on with `dress`: paint and glass that mirror the sky, and lights
 * brighter than full for the glow effect. Dents, soot, a dangling bumper and pop-up headlights
 * are only for shapes in an `Assorted` (see assorted.ts).
 */
export function createPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, blaze: { value: 1 }, sun: { value: TO_SUN } },
    vertexShader: /* glsl */ `
      #ifdef ASSORTED
        uniform sampler2D corners;
        uniform float longest;
        attribute vec4 look;
        varying vec3 vLocal;
        varying float vHurt;
      #else
        attribute vec3 color;
        attribute float finish;
      #endif
      varying vec3 vColor;
      varying vec3 vSpot;
      varying float vGlow;
      varying float vGrid;
      #ifdef SHINE
        varying vec3 vNormal;
        varying float vShine;
      #endif
      void main() {
        #ifdef ASSORTED
          int i = int(look.x * longest + position.x + 0.5) * 3;
          ivec2 size = textureSize(corners, 0);
          ivec2 row = ivec2(i % size.x, i / size.x);
          vec4 one = texelFetch(corners, row, 0);
          vec4 two = texelFetch(corners, row + ivec2(1, 0), 0);
          vec4 three = texelFetch(corners, row + ivec2(2, 0), 0);
          vec3 at = one.xyz;
          vec3 n = two.xyz;
          float finish = two.w;
          vec3 color = three.rgb;
          vLocal = at + look.x;
          // Drivers never get a scratch.
          vHurt = one.w > 2.5 ? 0.0 : look.y;
          if (one.w > 1.5 && one.w < 2.5) {
            // Pop-up headlights, folded down into the hood.
            at.y -= (1.0 - look.w) * 0.28;
          } else if (one.w > 0.5 && one.w < 1.5 && look.z > 0.0) {
            // The bumper hangs from its left end and trails along the ground.
            vec2 arm = vec2(at.x + 0.9, at.y - three.w);
            at.y = three.w + arm.y * cos(look.z) - arm.x * sin(look.z);
            at.x = -0.9 + arm.x * cos(look.z * 2.6) + arm.y * sin(look.z);
            at.z -= arm.x * sin(look.z * 2.6);
          }
          // Dents push whole corners in, the same way for every face that shares one.
          vec3 bend = vec3(sin(at.z * 3.3 + at.y * 5.1 + look.x), sin(at.x * 2.9 + at.z * 2.3), sin(at.y * 4.3 + at.x * 3.7 + at.z * 1.3));
          if (one.w < 0.5) at += bend * vec3(-0.5 * sign(at.x) * sign(bend.x), 0.45, 0.5) * 0.36 * look.y;
        #else
          vec3 at = position;
          vec3 n = normal;
        #endif
        vec3 c = color;
        vec4 p = vec4(at, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          if (finish > 0.5 && finish < 1.5 || finish > 2.5 && finish < 3.5) c *= instanceColor;
        #endif
        vGlow = finish > 1.5 && finish < 3.5 ? 1.0 : 0.0;
        vGrid = finish > 3.5 && finish < 4.5 ? 1.0 : 0.0;
        n = normalize(mat3(modelMatrix) * n);
        #ifdef SHINE
          vNormal = n;
          vShine = finish > 4.5 ? 1.0 : finish > 0.5 && finish < 1.5 ? 0.5 : 0.0;
        #endif
        float light = 0.6 + 0.3 * n.y + 0.2 * dot(n, vec3(0.7, 0.0, 0.7));
        vColor = mix(c * clamp(light, 0.3, 1.1), c, vGlow);
        vec4 world = modelMatrix * p;
        vSpot = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float blaze;
      uniform vec3 sun;
      varying vec3 vColor;
      varying vec3 vSpot;
      varying float vGlow;
      varying float vGrid;
      #ifdef ASSORTED
        varying vec3 vLocal;
        varying float vHurt;
      #endif
      #ifdef SHINE
        varying vec3 vNormal;
        varying float vShine;
      #endif
      // Lines that stay smooth and fade instead of shimmering far away.
      vec2 lines(vec2 uv, float width) {
        vec2 d = fwidth(uv);
        vec2 w = max(vec2(width), d);
        vec2 off = abs(fract(uv - 0.5) - 0.5);
        return smoothstep(w + d, max(w - d, 0.0), off) * clamp(width / w, 0.0, 1.0);
      }
      void main() {
        float pulse = 0.93 + 0.07 * sin(time * 1.047);
        vec3 c = vColor * mix(1.0, pulse * blaze, vGlow);
        #ifdef SHINE
          if (vShine > 0.0) {
            // What's mirrored is a made-up sky: pink at the horizon, purple above, the dark floor below, and the sun.
            vec3 n = normalize(vNormal);
            vec3 eye = normalize(vSpot - cameraPosition);
            vec3 r = reflect(eye, n);
            vec3 sky = mix(vec3(0.95, 0.12, 0.42), vec3(0.16, 0.05, 0.5), smoothstep(0.0, 0.55, r.y));
            sky = mix(vec3(0.03, 0.01, 0.08), sky, smoothstep(-0.06, 0.02, r.y));
            sky += vec3(1.0, 0.55, 0.2) * smoothstep(0.9, 0.97, dot(r, sun)) * 1.3;
            float edge = pow(1.0 - clamp(-dot(eye, n), 0.0, 1.0), 3.0);
            c += sky * vShine * (0.22 + 0.78 * edge);
          }
        #endif
        #ifdef ASSORTED
          if (vHurt > 0.01 && vGlow < 0.5) {
            // Soft patches of soot, more of them the worse it is.
            vec3 q = vLocal;
            float soot = sin(q.x * 2.3 + q.z * 2.9) * sin(q.y * 3.1 + q.z * 1.7 + 1.0) + 0.3 * sin(q.z * 5.3 - q.x * 4.1);
            c = mix(c, vec3(0.022, 0.012, 0.035), smoothstep(1.0 - 1.3 * vHurt, 2.1 - 1.3 * vHurt, soot) * 0.9);
          }
        #endif
        if (vGrid > 0.5) {
          vec2 uv = vSpot.xz / 8.0;
          vec2 near = lines(uv, 0.014);
          // A soft glow either side of each line, gone by the time lines are close together.
          vec2 halo = 1.0 - min(abs(fract(uv - 0.5) - 0.5) / 0.13, 1.0);
          halo = halo * halo * 0.34 * (1.0 - min(fwidth(uv) * 4.0, 1.0));
          c += (vec3(1.0, 0.03, 0.34) * (near.x * blaze + halo.x) + vec3(0.02, 0.62, 1.0) * (near.y * blaze + halo.y)) * pulse * 0.8;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Switches the extras for High on or off, on the paint and everything that shares its clock. */
export function dress(paints: readonly THREE.ShaderMaterial[], sky: THREE.Mesh, shine: boolean, glow: boolean): void {
  for (const m of paints) {
    if (shine !== ('SHINE' in (m.defines ?? {}))) {
      const { SHINE: _, ...rest } = (m.defines ?? {}) as Record<string, unknown>;
      m.defines = shine ? { ...rest, SHINE: '' } : rest;
      m.needsUpdate = true;
    }
    m.uniforms.blaze!.value = glow ? BLAZE : 1;
  }
  (sky.material as THREE.ShaderMaterial).uniforms.blaze!.value = glow ? 1.1 : 1;
}


/** The whole arena as one shape. */
export function arenaShape(): THREE.BufferGeometry {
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
      // A glowing ridge along both edges. Its corners are shared from piece to piece, so there are no gaps.
      for (const r of [inner, outer]) {
        b.face([at(a, r - 0.16, y - 0.05), at(a, r, y + 0.2), at(c, r, y + 0.2), at(c, r - 0.16, y - 0.05)].reverse(), NEON.cyan, 'glow');
        b.face([at(a, r + 0.16, y - 0.12), at(a, r, y + 0.2), at(c, r, y + 0.2), at(c, r + 0.16, y - 0.12)], NEON.cyan, 'glow');
      }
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
    b.ridge(p(-hl, hw, y0 + lift), p(hl, hw, y1 + lift), 0.3, NEON.orange);
    b.ridge(p(-hl, -hw, y0 + lift), p(hl, -hw, y1 + lift), 0.3, NEON.orange);
    b.ridge(p(hl, -hw, y1), p(hl, hw, y1), 0.3, NEON.orange);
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
    /** A flat strip of light, facing the same way as its corners go round. */
    const light = (corners: V[], color: string, flip: boolean) => b.face(flip ? corners.reverse() : corners, color, 'glow');
    const top = TUNNEL.y - TUNNEL.thick;
    for (const side of [-1, 1]) {
      const w = side * (TUNNEL.width / 2 - 0.05);
      const half = TUNNEL.length / 2;
      for (const h of [0.9, 3.2]) light([p(-half, h - 0.1, w), p(-half, h + 0.1, w), p(half, h + 0.1, w), p(half, h - 0.1, w)], h < 2 ? NEON.magenta : NEON.cyan, side < 0);
      const l = side * (half + 0.05);
      const wide = TUNNEL.width / 2;
      for (const s of [-1, 1]) light([p(l, 0, s * wide - 0.18), p(l, 0, s * wide + 0.18), p(l, top, s * wide + 0.18), p(l, top, s * wide - 0.18)], NEON.magenta, side > 0);
      light([p(l, top - 0.18, -wide), p(l, top - 0.18, wide), p(l, top + 0.18, wide), p(l, top + 0.18, -wide)], NEON.magenta, side > 0);
    }
  }

  for (const q of PILLARS) {
    const leg = q.top < LOOP.y;
    b.drum(q.x, 0, q.z, q.r, q.r, q.top, leg ? 6 : 8, '#5a3a9c');
    // Bright rings low down, so you see it coming.
    for (const h of leg ? [1] : [1, q.top - 0.5]) b.drum(q.x, h, q.z, q.r + 0.12, q.r + 0.12, 0.35, leg ? 6 : 8, leg ? NEON.violet : NEON.white, 'glow', false);
  }

  addPalms(b);
  addSignPosts(b);

  return b.done();
}

/** Everything nearer the middle than this is always drawn. */
const CORE = 62;
const SECTORS = 16;

/**
 * The arena in two draws: the middle, and as much of the rest as could be in view. The rest is
 * sorted into slices, like a pizza, with the whole pizza in the buffer twice. So whichever slices
 * are next to each other, they're one run of triangles.
 */
export class Arena {
  readonly core: THREE.Mesh;
  readonly rest: THREE.Mesh;
  /** Where each slice starts in the run of triangles, and a box round it. */
  private starts: number[] = [];
  private boxes = Array.from({ length: SECTORS }, () => new THREE.Box3());
  private turn: number;

  constructor(paint: THREE.Material) {
    const g = arenaShape();
    const at = g.getAttribute('position');
    const core: number[] = [];
    const slices: number[][] = Array.from({ length: SECTORS }, () => []);
    const p = new THREE.Vector3();
    for (let i = 0; i < at.count; i += 3) {
      const mid = new THREE.Vector3();
      for (let k = 0; k < 3; k++) mid.add(p.fromBufferAttribute(at, i + k));
      mid.divideScalar(3);
      const s = Math.min(SECTORS - 1, Math.floor((Math.atan2(mid.z, mid.x) / (Math.PI * 2) + 0.5) * SECTORS));
      if (Math.hypot(mid.x, mid.z) < CORE) core.push(i, i + 1, i + 2);
      else {
        slices[s]!.push(i, i + 1, i + 2);
        for (let k = 0; k < 3; k++) this.boxes[s]!.expandByPoint(p.fromBufferAttribute(at, i + k));
      }
    }
    let n = 0;
    for (const s of slices) {
      this.starts.push(n);
      n += s.length;
    }
    this.turn = n;
    const mesh = (index: number[]) => {
      // They share the corners, so they're only sent to the graphics chip once.
      const part = new THREE.BufferGeometry();
      for (const [name, data] of Object.entries(g.attributes)) part.setAttribute(name, data);
      part.setIndex(index);
      const m = new THREE.Mesh(part, paint);
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      return m;
    };
    this.core = mesh(core);
    const all = slices.flat();
    this.rest = mesh([...all, ...all]);
  }

  /** Leaves out the longest run of slices that can't be seen. */
  show(view: THREE.Frustum): void {
    const [from, count] = longestGap(this.boxes.map((b) => view.intersectsBox(b)));
    this.rest.visible = count < SECTORS;
    const first = (from + count) % SECTORS;
    const start = this.starts[first]!;
    const end = this.starts[from % SECTORS]!;
    this.rest.geometry.setDrawRange(start, count === 0 ? this.turn : (end - start + this.turn) % this.turn);
  }
}

/** The longest run of falses in a ring: where it starts, and how long it is. */
export function longestGap(seen: readonly boolean[]): [from: number, count: number] {
  let best: [number, number] = [0, 0];
  for (let i = 0; i < seen.length; i++) {
    let n = 0;
    while (n < seen.length && !seen[(i + n) % seen.length]) n++;
    if (n > best[1]) best = [i, n];
  }
  return best;
}

/** The dusk sky with its stars, the big striped sun, angular mountains, and a skyline across from the sun. It's all worked out for each pixel of one box. */
export function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: TO_SUN }, blaze: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sun;
      uniform float blaze;
      varying vec3 vDir;
      float peak(float a) { return abs(fract(a) - 0.5) * 2.0; }
      float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Hills made of straight lines. x is how high they are here, y is 1 on the side facing the sun.
      vec2 hills(float a, float big, float small, float shift) {
        float one = a * big + shift;
        float two = a * small + shift * 3.0;
        return vec2(peak(one) * 0.62 + peak(two) * 0.38, step(0.5, fract(two)));
      }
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
        if (up > 0.16 && r > 1.02) {
          // Stars, laid out on a flat sheet overhead. They don't twinkle.
          vec2 sheet = d.xz / (up + 0.9) * 40.0;
          vec2 cell = floor(sheet);
          float luck = dice(cell);
          vec2 spot = vec2(0.25) + 0.5 * vec2(dice(cell + 7.0), dice(cell + 19.0));
          float size = 0.035 + 0.06 * fract(luck * 91.0);
          float blur = max(fwidth(sheet.x), fwidth(sheet.y)) * 0.8;
          float star = step(0.72, luck) * (1.0 - smoothstep(size, size + blur, length(fract(sheet) - spot)));
          c += vec3(0.9, 0.85, 1.0) * star * smoothstep(0.16, 0.5, up) * (0.35 + 0.65 * fract(luck * 37.0));
        }
        c += vec3(0.9, 0.12, 0.3) * exp(-max(r - 1.0, 0.0) * 2.6) * 0.4;
        float disc = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, r);
        // Dark bands that get thicker toward the bottom.
        float gap = clamp(0.5 - s.y, 0.0, 1.5) * 0.36;
        float band = s.y * 5.0;
        float stripe = smoothstep(gap - fwidth(band), gap + fwidth(band), fract(band));
        if (s.y > 0.5) stripe = 1.0;
        c = mix(c, mix(vec3(1.0, 0.07, 0.3), vec3(1.0, 0.72, 0.1), s.y * 0.5 + 0.5) * blaze, disc * stripe);

        if (up < 0.36) {
          float gone = fwidth(up) + 0.0005;
          // All the way round is 0 to 1, with the sun at 0.
          float a = fract((atan(d.z, d.x) - atan(sun.z, sun.x)) / 6.28318 + 1.0);
          float town = smoothstep(0.34, 0.4, a) * (1.0 - smoothstep(0.66, 0.72, a));
          // Far mountains, each side a flat color, with a bright line along the top.
          vec2 far = hills(a, 9.0, 27.0, 0.1);
          float ridge = 0.085 + 0.17 * far.x * (1.0 - town * 0.75);
          c = mix(mix(vec3(0.085, 0.02, 0.2), vec3(0.2, 0.035, 0.29), far.y) + vec3(0.25, 0.0, 0.16) * max(0.0, 0.14 - up), c, smoothstep(ridge - gone, ridge, up));
          c = mix(c, vec3(0.2, 0.85, 1.0), (1.0 - smoothstep(gone * 0.4, gone * 1.7, abs(up - ridge))) * 0.75);
          // The skyline: blocks of different heights, with some of their windows lit.
          if (town > 0.0) {
            float lot = a * 150.0;
            float id = floor(lot);
            float tall = 0.075 + (0.05 + 0.15 * dice(vec2(id, 3.0)) * dice(vec2(id, 8.0))) * town;
            float here = smoothstep(0.03, 0.03 + fwidth(lot) * 1.5, min(fract(lot), 1.0 - fract(lot)) + 0.02);
            float block = (1.0 - smoothstep(tall - gone, tall, up)) * here;
            vec2 window = vec2(fract(lot) * 5.0, up * 130.0);
            vec2 pane = abs(fract(window) - 0.5);
            float lit = step(0.62, dice(floor(window) + id * 13.0)) * step(pane.x, 0.3) * step(pane.y, 0.28) * step(up, tall - 0.008);
            // Far too small to see cleanly on a small screen, so they fade into a glow there.
            lit = mix(lit, 0.16, clamp(fwidth(window.y) * 1.6 - 0.4, 0.0, 1.0));
            vec3 shade = mix(vec3(0.05, 0.016, 0.15), vec3(0.11, 0.03, 0.25), dice(vec2(id, 5.0)));
            vec3 lamp = dice(vec2(id, 21.0)) > 0.5 ? vec3(1.0, 0.6, 0.25) : vec3(0.25, 0.8, 1.0);
            c = mix(c, mix(shade, lamp, lit * 0.8), block);
          }
          // Near mountains, darker and lower.
          vec2 close = hills(a, 14.0, 43.0, 0.37);
          float hill = 0.045 + 0.085 * close.x * (1.0 - town * 0.6);
          c = mix(mix(vec3(0.028, 0.008, 0.095), vec3(0.06, 0.014, 0.15), close.y), c, smoothstep(hill - gone, hill, up));
          c = mix(c, vec3(1.0, 0.12, 0.5), (1.0 - smoothstep(gone * 0.4, gone * 1.5, abs(up - hill))) * 0.6);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  // Its sides are further away than a palm seen from right across the arena, and its corners are nearer than the camera can see.
  const sky = new THREE.Mesh(new THREE.BoxGeometry(1000, 1000, 1000), mat);
  sky.frustumCulled = false;
  // Last, so only the sky you can see is worked out.
  sky.renderOrder = 1;
  return sky;
}

/** The glowing plates things sit on, and a soft column of light over the full ones: green for weapons, white for repair kits, blue for turbo. */
export class Pads {
  private plates: Crew;
  private beams: Crew;
  private places = PADS.map((p) => padPlace(p, new THREE.Matrix4()));
  private above = PADS.map((p) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));

  constructor(paint: THREE.Material) {
    const plate = new Build()
      .drum(0, 0, 0, PAD_REACH * 0.72, PAD_REACH * 0.66, 0.16, 8, '#2b1a55')
      .drum(0, 0.02, 0, PAD_REACH * 0.84, PAD_REACH * 0.72, 0.1, 8, '#ffffff', 'paintGlow', false).done();
    const beam = new THREE.CylinderGeometry(1.5, 1.9, 7, 8, 1, true);
    beam.translate(0, 3.5, 0);
    const light = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float h; varying vec3 c; void main() { h = position.y / 7.0; c = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float h; varying vec3 c; void main() { gl_FragColor = vec4(c * 0.3 * (1.0 - h) * (1.0 - h), 1.0); }',
    });
    this.plates = new Crew(new THREE.InstancedMesh(plate, paint, PADS.length));
    this.beams = new Crew(new THREE.InstancedMesh(beam, light, PADS.length));
  }

  get meshes(): THREE.Object3D[] {
    return [this.plates.mesh, this.beams.mesh];
  }

  /** `inView` is whether anything at a pad could be on the screen. */
  show(pads: readonly (PadItem | null)[], inView: (i: number) => boolean): void {
    this.plates.start();
    this.beams.start();
    pads.forEach((item, i) => {
      if (!inView(i)) return;
      const color = item === null ? EMPTY : isWeapon(item) ? FULL : BOOST[item];
      this.plates.add(this.places[i]!, color);
      if (item !== null) this.beams.add(this.above[i]!, color);
    });
    this.plates.finish();
    this.beams.finish();
  }
}
const FULL = new THREE.Color(NEON.lime);
const BOOST = { repair: new THREE.Color(NEON.white), turbo: new THREE.Color(NEON.cyan) };
const EMPTY = new THREE.Color('#3b4a2c');

/** Flat on the floor, or tilted to match the bowl. */
function padPlace(p: { x: number; z: number; y: number }, m: THREE.Matrix4): THREE.Matrix4 {
  const r = Math.hypot(p.x, p.z);
  const slope = (bowlAt(r + 0.1) - bowlAt(r - 0.1)) / 0.2;
  const up = p.y === LOOP.y ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3((-p.x / r || 0) * slope, 1, (-p.z / r || 0) * slope).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  return m.compose(new THREE.Vector3(p.x, p.y + 0.03, p.z), turn, new THREE.Vector3(1, 1, 1));
}

export function disposeAll(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.Material[]) {
      if (m instanceof THREE.ShaderMaterial) (m.uniforms.corners?.value as THREE.Texture | undefined)?.dispose();
      if ('map' in m) (m.map as THREE.Texture | null)?.dispose();
      m.dispose();
    }
  });
}
