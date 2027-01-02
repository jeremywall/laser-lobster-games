import * as THREE from 'three';
import { groundAt, HALF, seeded } from './arena.ts';
import type { Arena, Box } from './arena.ts';
import { litMaterial } from './lighting.ts';
import { FRONTS, MAIN_HALF } from './neon.ts';
import type { NeonStrip } from './neon.ts';
import type { Vec } from './shapes.ts';

/**
 * How the Neon map looks (neon.ts says where everything on it goes): its sky and sun, the grid on its ground, its wet road,
 * its lit windows and signs, the mountains past its edge, and every glowing edge. world.ts puts it all on the map.
 *
 * None of it is a real light. What glows is a plain color that takes no light, so Low has all of it, and it's right without
 * the glow round bright things that High adds (bloom). The grid is part of the ground: it's worked out for each pixel from where that is,
 * so it lies on the land over every hill, and each line fades into the average of what it would be once it's too thin to see, so nothing shimmers.
 */

// --- The colors ---

/** Change these to tune the map's colors. */
export const NEON = {
  /** The sky, from overhead down to the horizon, and the haze everything far off fades into, which is the color of the mountains past the map's edge. */
  sky: { top: 0x120631, high: 0x3d1470, low: 0xe0348a, horizon: 0xff8a4a, haze: 0x43195c },
  sun: { top: 0xffe65a, middle: 0xff8a4f, bottom: 0xff2f8e, stripes: 0x4a1560 },
  ground: { dark: 0x0e0719, light: 0x3b1a55 },
  /** The grid out of town, and round it. */
  grid: { far: 0xc42ab4, near: 0x23c4e0 },
  road: 0x0a0612, sidewalk: 0x1a1231,
  /** The low wall round the map, and the ledges, roofs and foundations of its buildings. */
  stone: 0x2b2048,
  buildings: [0x2a1d48, 0x1d2348, 0x351d42, 0x221a3c, 0x2b2550],
  /** Each building's edges are one of these. */
  trims: [0x2fe0ff, 0xff5a8c, 0x5a86ff, 0xff8a3c],
  cube: { body: 0x1f1b46, edge: 0x2fe0ff }, pyramid: { body: 0x2f1a47, edge: 0xff5a8c }, wall: { body: 0x1c2450, edge: 0x5a86ff }, crate: { body: 0x9a86e0, edge: 0xff9a3c },
  rock: { body: 0x4b3c72, edge: 0x7c5fc4 }, car: 0x2fe0ff, curb: 0x1ba6c4, lane: 0xf0c84a,
  /** A mountain's edges, from its foot to its top, and the canyon's. */
  mountain: { foot: 0xb02ac0, top: 0xffa052 }, canyon: { floor: 0x2a6cff, rim: 0x2fe0ff },
  /** Palms: their leaves, their trunks, and what a high-poly one's bark is multiplied by. */
  leaves: [0xff5fae, 0x38d6e8], trunk: 0x3a2f5c, bark: [0.4, 0.32, 0.72] as const,
  /** The light round the edges of people, so nobody vanishes against dark ground. */
  rim: 0xb9a4ff,
} as const;
/** How much brighter everything that glows is with bloom on (High), and without it. */
const GLOWS = { bloom: 1.75, plain: 1.15 } as const;
/** High: how much wider than a glowing line the soft glow round it is, and how bright. Most of these colors aren't what bloom calls bright (see finish.ts), so they have their own. */
const HALO = { wider: 5.5, strength: 0.34 } as const;
/** How wide one square of the grid is, and how much of it its line is. */
const GRID = { cell: 4, line: 0.03 } as const;
/** The grid's gone by this share of the way to where the fog's thickest, having started to go at the first. */
const GRID_FADES = [0.3, 0.74] as const;
/** Signs pulse once in this many seconds, by this much. They never go faster than one every 2 seconds. */
export const SIGN_PULSE = { seconds: 5.5, by: 0.13 } as const;
/** How high the sun's middle is over the horizon and how wide it is, both as slopes, and which way the light falls. */
const SUN = { up: 0.17, wide: 0.19, light: 0.62 } as const;

/** Everything the map's shaders share. */
const uniforms = {
  neonTime: { value: 0 }, neonGlow: { value: 1 }, neonHaze: { value: new THREE.Color() }, neonSun: { value: new THREE.Vector3(1, 0, 0) },
  neonLand: { value: null as THREE.DataTexture | null }, neonFronts: { value: null as THREE.Texture | null },
  /** Which way the strip runs (1, 0) or (0, 1), and how far it reaches from the middle. */
  neonStrip: { value: new THREE.Vector3(1, 0, 100) },
};
const color = (hex: number) => new THREE.Color(hex);
/**
 * three.js mixes fog in after it's mapped colors to the screen, when it draws straight to that (below High): so the haze comes out just as it's written, where
 * everything else comes out darker. This is the color that comes out as \`hex\`, for the sky and the far mountains to meet the fog without a seam. It undoes \`ACESFilmicToneMapping\`.
 */
function unmapped(hex: number): THREE.Color {
  const exposure = 1.05 / 0.6;
  const into = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777);
  const out = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
  const c = new THREE.Vector3(...color(hex).toArray()).applyMatrix3(out.invert());
  // y = (x (x + a) - b) / (x (d x + e) + g), the other way round.
  const undo = (y: number) => {
    const [a, b, d, e, g] = [0.0245786, 0.000090537, 0.983729, 0.432951, 0.238081];
    const [p, q, r] = [1 - d * y, a - e * y, -b - g * y];
    return (-q + Math.sqrt(q * q - 4 * p * r)) / (2 * p);
  };
  const v = new THREE.Vector3(undo(c.x), undo(c.y), undo(c.z)).applyMatrix3(into.invert()).divideScalar(exposure);
  return new THREE.Color(Math.max(0, v.x), Math.max(0, v.y), Math.max(0, v.z));
}
/** A color as a shader has it, which is how bright it really is and not what's sent to the screen. */
const glsl = (hex: number) => `vec3( ${color(hex).toArray().map((n) => n.toFixed(5)).join(', ')} )`;
const f = (n: number) => n.toFixed(4);
const vec = (c: readonly number[]) => `vec3( ${c.map(f).join(', ')} )`;

/** Changes what a material draws, on top of any changes it has already. `name` is different for every change. */
function change(material: THREE.Material, name: string, how: (shader: THREE.WebGLProgramParametersWithUniforms) => void): void {
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? '' : material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    how(shader);
  };
  material.customProgramCacheKey = () => `${key}/neon ${name}`;
}
/** Makes something glow a little in its own color, so it reads in the dark. `where` is a shader's own test of which pixels do. */
export function selfLit(material: THREE.Material, much: number, where = 'true'): void {
  change(material, `lit ${much} ${where}`, (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if ( ${where} ) totalEmissiveRadiance += diffuseColor.rgb * ${f(much)};`);
  });
}

/** Which way the sun is, from anywhere on the map: at one end of the strip. */
const sunWay = ({ alongX }: NeonStrip) => new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1);
/** Where the light comes from, as `TO_SUN` in world.ts: from the sun's side, but high enough that shadows aren't endless. */
export const neonLight = (strip: NeonStrip): THREE.Vector3 => sunWay(strip).add(new THREE.Vector3(strip.alongX ? 0 : 0.5, SUN.light, strip.alongX ? 0.5 : 0)).setLength(115);

// --- The sky ---

const SKY = /* glsl */ `
  /** The sky any way up from the horizon, without the sun. */
  vec3 neonSkyAt( vec3 way, vec3 sun ) {
    float up = max( way.y, 0.0 );
    float side = dot( way.xz, sun.xz ) / max( length( way.xz ), 1e-3 );
    // The orange is only on the sun's side of it.
    vec3 low = mix( ${glsl(NEON.sky.low)}, ${glsl(NEON.sky.horizon)}, ( 1.0 - smoothstep( 0.0, 0.13, up ) ) * smoothstep( -0.5, 0.9, side ) );
    low = mix( mix( low, ${glsl(NEON.sky.high)}, 0.45 ), low, smoothstep( -1.0, 0.6, side ) );
    vec3 c = mix( low, ${glsl(NEON.sky.high)}, smoothstep( 0.03, 0.34, up ) );
    return mix( c, ${glsl(NEON.sky.top)}, smoothstep( 0.24, 0.8, up ) );
  }`;

/** The whole sky, worked out for each pixel, at every quality level: the same few sums are all it takes. */
export function createNeonSky(strip: NeonStrip): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, neonSun: { value: sunWay(strip) } },
    vertexShader: /* glsl */ `
      varying vec3 vAt;
      void main() {
        vec4 at = modelMatrix * vec4( position, 1.0 );
        vAt = at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 neonSun;
      uniform vec3 neonHaze;
      uniform float neonGlow;
      varying vec3 vAt;
      ${SKY}
      float hash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
      void main() {
        vec3 way = normalize( vAt - cameraPosition );
        vec3 c = neonSkyAt( way, neonSun );
        // A few stars, high up. They keep still.
        vec3 cell = floor( way * 70.0 );
        float star = hash( cell );
        vec3 off = way * 70.0 - cell - 0.5;
        c += vec3( 0.8, 0.75, 1.0 ) * step( 0.9955, star ) * smoothstep( 0.2, 0.05, length( off ) ) * smoothstep( 0.16, 0.45, way.y );
        // The sun: where this is on it, from -1 to 1 across and up.
        float toward = dot( way.xz, neonSun.xz ), ahead = max( toward, 0.2 );
        {
          vec2 at = vec2( dot( way.xz, vec2( - neonSun.z, neonSun.x ) ), way.y ) / ahead;
          at = ( at - vec2( 0.0, ${f(SUN.up)} ) ) / ${f(SUN.wide)};
          // Only in front of it: behind you there'd be another.
          float out1 = length( at ) + 50.0 * step( toward, 0.3 ), edge = min( fwidth( out1 ), 0.1 );
          c += ${glsl(NEON.sun.bottom)} * 0.42 * neonGlow * exp( - 2.4 * max( out1 - 0.9, 0.0 ) );
          vec3 disc = mix( mix( ${glsl(NEON.sun.bottom)}, ${glsl(NEON.sun.middle)}, smoothstep( -0.9, 0.0, at.y ) ), ${glsl(NEON.sun.top)}, smoothstep( -0.05, 0.75, at.y ) ) * mix( 1.15, neonGlow, 0.5 );
          // Dark stripes across it, thicker toward the bottom.
          float down = ( 0.34 - at.y ) * 5.2;
          float thick = clamp( 0.1 + ( 0.34 - at.y ) * 0.48, 0.0, 0.86 );
          float soft = min( fwidth( down ), 0.3 ) + 0.01;
          float stripe = step( 0.0, down ) * ( 1.0 - smoothstep( thick - soft, thick + soft, fract( down ) ) ) * smoothstep( 0.0, soft, fract( down ) );
          disc = mix( disc, mix( c, ${glsl(NEON.sun.stripes)}, 0.72 ), stripe );
          c = mix( c, disc, 1.0 - smoothstep( 1.0 - edge, 1.0 + edge, out1 ) );
        }
        c = mix( c, neonHaze, 1.0 - smoothstep( -0.03, 0.012, way.y ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
  mesh.name = 'neon sky';
  mesh.renderOrder = -1;
  return mesh;
}

// --- Glowing edges ---

/** One glowing line. */
interface Bar { from: Vec; to: Vec; wide: number; colors: readonly [number, number]; id: number }
/**
 * Glowing lines: building edges, mountain creases, curbs. Each is a flat ribbon that the graphics card turns to face you, so it's two
 * triangles, and it never gets thinner than about a pixel, only dimmer, so a far one doesn't break up into dots. `id` is what it's on (see smash.ts), or -1.
 */
export class Bars {
  private bars: Bar[] = [];
  /** `colors` are one for each end, or one for all of it. */
  add(from: Vec, to: Vec, wide: number, colors: number | readonly [number, number], id = -1): void {
    this.bars.push({ from, to, wide, colors: typeof colors === 'number' ? [colors, colors] : colors, id });
  }
  get count(): number {
    return this.bars.length;
  }
  /**
   * The lines as meshes, grouped the way `group` says. `each` hears about every line: where its middle is, what it's on, and how to put it out.
   */
  meshes(material: THREE.Material, group: (x: number, z: number) => string, each?: (bar: { at: Vec; id: number }, out: () => void) => void): THREE.Mesh[] {
    const groups = new Map<string, Bar[]>();
    for (const bar of this.bars) {
      const key = group((bar.from[0] + bar.to[0]) / 2, (bar.from[2] + bar.to[2]) / 2);
      const list = groups.get(key);
      if (list) list.push(bar);
      else groups.set(key, [bar]);
    }
    return [...groups.values()].map((bars) => {
      const geometry = new THREE.BufferGeometry();
      const lists = { position: new Float32Array(bars.length * 12), way: new Float32Array(bars.length * 12), edge: new Float32Array(bars.length * 8), color: new Float32Array(bars.length * 12) };
      const index: number[] = [];
      const [c, way] = [new THREE.Color(), new THREE.Vector3()];
      bars.forEach(({ from, to, wide, colors }, n) => {
        way.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
        for (let k = 0; k < 4; k++) {
          const far = k > 1;
          lists.position.set(far ? to : from, (n * 4 + k) * 3);
          way.toArray(lists.way, (n * 4 + k) * 3);
          lists.edge.set([k % 2 ? wide : -wide, far ? wide : -wide], (n * 4 + k) * 2);
          c.set(colors[far ? 1 : 0]).toArray(lists.color, (n * 4 + k) * 3);
        }
        index.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 2, n * 4 + 1, n * 4 + 3);
      });
      for (const [name, size] of [['position', 3], ['way', 3], ['edge', 2], ['color', 3]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(lists[name], size));
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'neon edges';
      if (each) bars.forEach(({ from, to, id }, n) => each({ at: [0, 1, 2].map((k) => (from[k]! + to[k]!) / 2) as Vec, id }, () => {
        const edge = geometry.getAttribute('edge') as THREE.BufferAttribute;
        const position = geometry.getAttribute('position') as THREE.BufferAttribute;
        edge.array.fill(0, n * 8, n * 8 + 8);
        for (let k = 1; k < 4; k++) position.setXYZ(n * 4 + k, ...from);
        edge.addUpdateRange(n * 8, 8);
        position.addUpdateRange(n * 12, 12);
        edge.needsUpdate = position.needsUpdate = true;
      }));
      return mesh;
    });
  }
}

/** The glowing lines' material. With `fog` they fade into it far off. With `halo` it's the soft glow round them instead, which goes over them. */
export function barMaterial(fog = true, halo = false): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog, ...(halo && { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) });
  change(material, `bars${halo ? ' halo' : ''}`, (shader) => {
    shader.vertexShader = `attribute vec3 way;\nattribute vec2 edge;\nvarying float vDim;\nvarying vec2 vAcross;\n${shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
      {
        vec3 along = way;
        #ifdef USE_INSTANCING
          along = mat3( instanceMatrix ) * along;
        #endif
        along = normalize( ( modelViewMatrix * vec4( along, 0.0 ) ).xyz );
        float off = length( mvPosition.xyz );
        float wide = abs( edge.x )${halo ? ` * ${f(HALO.wider)}` : ''};
        vAcross = vec2( sign( edge.x ), length( mvPosition.xyz ) );
        // About a pixel and a bit across at least, on a screen 800 high.
        float least = off * 0.0014 / projectionMatrix[ 1 ][ 1 ];
        float drawn = max( wide, wide > 0.0 ? least : 0.0 );
        vDim = wide > 0.0 ? mix( 1.0, wide / drawn, 0.55 ) : 0.0;
        vec3 side = cross( along, mvPosition.xyz );
        mvPosition.xyz += normalize( side + vec3( 0.0, 1e-5, 0.0 ) ) * sign( edge.x ) * drawn + along * edge.y${halo ? ' * 0.0' : ''};
        gl_Position = projectionMatrix * mvPosition;
        // A little nearer as far as what hides what goes, so it's never half in the wall it's on.
        vec4 near = projectionMatrix * vec4( mvPosition.xyz * max( 0.5, 1.0 - ( ${halo ? '0.15' : 'wide * 1.5'} + 0.002 * off ) / off ), 1.0 );
        gl_Position.z = near.z / near.w * gl_Position.w;
      }`)}`;
    shader.fragmentShader = `uniform float neonGlow;\nvarying float vDim;\nvarying vec2 vAcross;\n${shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb *= neonGlow * vDim;${halo ? `
  float across = 1.0 - abs( vAcross.x );
  diffuseColor.rgb *= ${f(HALO.strength)} * across * across;` : ''}`)
      // Added to what's behind it, fog would only make it brighter.
      .replace('#include <fog_fragment>', halo ? '#ifdef USE_FOG\n  gl_FragColor.rgb *= 1.0 - smoothstep( fogNear, fogFar, vFogDepth );\n#endif' : '#include <fog_fragment>')}`;
  });
  return material;
}

/** The twelve edges of a block. */
export const blockEdges = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): [Vec, Vec][] => [
  ...[y0, y1].flatMap((y): [Vec, Vec][] => [[[x0, y, z0], [x1, y, z0]], [[x0, y, z1], [x1, y, z1]], [[x0, y, z0], [x0, y, z1]], [[x1, y, z0], [x1, y, z1]]]),
  ...[[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]): [Vec, Vec] => [[x!, y0, z!], [x!, y1, z!]]),
];

// --- The ground ---

/** How the land's lit and colored, for each unit of the map: the light on it, how cyan its lines are, and how much of them shows. */
function landPicture(arena: Arena): THREE.DataTexture {
  const size = HALF * 2 + 1;
  const data = new Uint8Array(size * size * 4);
  const { alongX, reach } = arena.strip!;
  const light = neonLight(arena.strip!).normalize();
  const step = THREE.MathUtils.smoothstep;
  const quiet = new Float32Array(size * size).fill(1);
  /** The grid keeps clear of what you're looking for, so it stands out. */
  const hush = (x: number, z: number, from: number, to: number) => {
    for (let k = Math.floor(z - to); k <= z + to; k++) for (let i = Math.floor(x - to); i <= x + to; i++) {
      if (Math.abs(i) > HALF || Math.abs(k) > HALF) continue;
      const at = (k + HALF) * size + i + HALF;
      quiet[at] = Math.min(quiet[at]!, 0.12 + 0.88 * step(Math.hypot(i - x, k - z), from, to));
    }
  };
  for (const p of arena.pads) hush(p.x, p.z, 2.6, 5.5);
  for (const p of arena.loot) hush(p.x, p.z, 1.6, 3.6);
  for (const p of arena.pickups) hush(p.x, p.z, 0.9, 2.3);
  const hilly = arena.hills.map((h) => [h.x, h.z, h.r * h.r] as const);
  for (let k = 0; k < size; k++) for (let i = 0; i < size; i++) {
    const [x, z] = [i - HALF, k - HALF];
    let much = 0.2;
    if (hilly.some(([hx, hz, r]) => (x - hx) * (x - hx) + (z - hz) * (z - hz) < r)) {
      const [sx, sz] = [(groundAt(arena, x + 0.5, z) - groundAt(arena, x - 0.5, z)), (groundAt(arena, x, z + 0.5) - groundAt(arena, x, z - 0.5))];
      const y = groundAt(arena, x, z);
      if (sx || sz || y) {
        const facing = (-sx * light.x + light.y - sz * light.z) / Math.hypot(sx, 1, sz);
        much = THREE.MathUtils.clamp(0.16 + (facing - light.y + 0.28) * 0.75, 0.04, 1);
        if (y < 0) much *= 1 + y * 0.045;
      }
    }
    const [u, v] = alongX ? [x, z] : [z, x];
    const away = Math.hypot(Math.max(0, Math.abs(u) - reach), Math.max(0, Math.abs(v) - 46));
    data.set([255 * (1 - step(away, 4, 46)), 255 * quiet[k * size + i]!, 255 * much, 255], (k * size + i) * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const PLACE_VERTEX = (shader: THREE.WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = `varying vec3 vNeonAt;\n${shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  vNeonAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`)}`;
};
/** Lines \`cell\` apart each way, \`line\` of it wide, that fade into their average where they're too thin to draw. */
const LINES = /* glsl */ `
  float neonLines( vec2 at, float line ) {
    vec2 thin = fwidth( at );
    vec2 drawn = clamp( vec2( line ), thin, vec2( 0.5 ) );
    vec2 from = 1.0 - abs( fract( at ) * 2.0 - 1.0 );
    vec2 on = smoothstep( drawn + thin * 1.5, drawn - thin * 1.5, from ) * clamp( line / drawn, 0.0, 1.0 );
    on = mix( on, vec2( line ), clamp( thin * 2.0 - 1.0, 0.0, 1.0 ) );
    return mix( on.x, 1.0, on.y );
  }
  float neonBlot( vec2 p ) {
    vec2 i = floor( p ), t = fract( p );
    t = t * t * ( 3.0 - 2.0 * t );
    vec4 n = fract( sin( vec4( dot( i, vec2( 127.1, 311.7 ) ), dot( i + vec2( 1, 0 ), vec2( 127.1, 311.7 ) ), dot( i + vec2( 0, 1 ), vec2( 127.1, 311.7 ) ), dot( i + 1.0, vec2( 127.1, 311.7 ) ) ) ) * 43758.5453 );
    return mix( mix( n.x, n.y, t.x ), mix( n.z, n.w, t.x ), t.y );
  }`;

export type NeonFloor = 'land' | 'road' | 'sidewalk';
/** What the ground's drawn with. `fine` (Medium and High) is set by `setFine`: it shines, and the strip's shops are mirrored in its road. */
export function floorMaterial(kind: NeonFloor, fogFar: number): THREE.MeshStandardMaterial {
  const material = litMaterial({ roughness: 1, metalness: 0 });
  change(material, `floor ${kind}`, (shader) => {
    PLACE_VERTEX(shader);
    shader.fragmentShader = /* glsl */ `
      varying vec3 vNeonAt;
      uniform sampler2D neonLand;
      uniform sampler2D neonFronts;
      uniform vec3 neonSun;
      uniform vec3 neonStrip;
      uniform float neonGlow;
      ${LINES}
      ${SKY}
      ${shader.fragmentShader
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          // Red: how near the town it is. Green: how much of the lines shows. Blue: how light it is.
          vec3 neonHere = texture2D( neonLand, ( vNeonAt.xz + ${f(HALF + 0.5)} ) / ${f(HALF * 2 + 1)} ).rgb;
          ${kind === 'land' ? `diffuseColor.rgb = mix( ${glsl(NEON.ground.dark)}, ${glsl(NEON.ground.light)}, neonHere.b );` : `diffuseColor.rgb = ${glsl(kind === 'road' ? NEON.road : NEON.sidewalk)};`}`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          vec3 neonEye = normalize( cameraPosition - vNeonAt );
          float neonFade = 1.0 - smoothstep( ${f(fogFar * GRID_FADES[0])}, ${f(fogFar * GRID_FADES[1])}, length( vViewPosition ) );
          ${kind === 'land' ? /* glsl */ `
            vec2 neonCell = vNeonAt.xz / ${f(GRID.cell)};
            // A line, and a soft glow beside it.
            vec2 neonBeside = abs( fract( neonCell - 0.5 ) - 0.5 );
            float neonOn = neonLines( neonCell, ${f(GRID.line)} ) * mix( 1.0, neonGlow, 0.6 ) + 0.13 * ( exp( - 11.0 * neonBeside.x ) + exp( - 11.0 * neonBeside.y ) );
            totalEmissiveRadiance += mix( ${glsl(NEON.grid.far)}, ${glsl(NEON.grid.near)}, neonHere.r ) * neonOn * neonFade * neonHere.g;
            // Faces turned to the sun have some of its light, whatever the quality.
            totalEmissiveRadiance += diffuseColor.rgb * 0.55;` : ''}
          ${kind === 'sidewalk' ? /* glsl */ `
            totalEmissiveRadiance += ${glsl(NEON.grid.near)} * neonLines( vNeonAt.xz / 2.0, 0.02 ) * 0.3 * neonFade * neonHere.g + diffuseColor.rgb * 0.5;` : ''}
          #ifdef NEON_FINE
          {
            // Ripples and puddles.
            float wet = ${kind === 'road' ? 'smoothstep( 0.2, 0.62, neonBlot( vNeonAt.xz * 0.23 ) * 0.7 + neonBlot( vNeonAt.xz * 0.9 ) * 0.3 )' : kind === 'land' ? '0.35 * neonBlot( vNeonAt.xz * 0.2 )' : '0.4'};
            vec2 stir = vec2( neonBlot( vNeonAt.xz * 5.0 ), neonBlot( vNeonAt.xz * 5.0 + 37.0 ) ) - 0.5;
            vec3 face = normalize( ${kind === 'land' ? 'inverseTransformDirection( normal, viewMatrix )' : 'vec3( 0.0, 1.0, 0.0 )'} + vec3( stir.x, 0.0, stir.y ) * mix( 0.12, 0.02, wet ) );
            vec3 way = reflect( - neonEye, face );
            way.y = abs( way.y );
            vec3 seen = neonSkyAt( way, neonSun );
            ${kind === 'land' ? '' : /* glsl */ `
              // Where the way it's reflected meets the line of shops on one side of the road or the other.
              vec2 here = vec2( dot( vNeonAt.xz, neonStrip.xy ), dot( vNeonAt.xz, neonStrip.yx ) );
              vec2 going = vec2( dot( way.xz, neonStrip.xy ), dot( way.xz, neonStrip.yx ) );
              if ( abs( here.y ) < ${f(FRONTS)} && abs( going.y ) > 1e-3 ) {
                float other = sign( going.y );
                float far = ( other * ${f(FRONTS)} - here.y ) / going.y;
                vec2 at = vec2( here.x + going.x * far, way.y * far );
                if ( abs( at.x ) < neonStrip.z && at.y < ${f(FRONT_HIGH)} ) {
                  vec4 shop = vec4( 0.0 );
                  // Smeared up and down, the more the further off it is, as on a wet road.
                  for ( int i = -1; i <= 1; i ++ ) {
                    float high = clamp( at.y * ( 1.0 + float( i ) * 0.1 ) + float( i ) * 0.12, 0.05, ${f(FRONT_HIGH - 0.1)} );
                    shop += texture2D( neonFronts, vec2( at.x / neonStrip.z * 0.5 + 0.5, ( high / ${f(FRONT_HIGH)} + step( 0.0, other ) ) * 0.5 ), 0.5 + far * 0.03 );
                  }
                  shop /= 3.0;
                  seen = mix( seen, shop.rgb / max( shop.a, 0.05 ) * 1.5, shop.a );
                }
              }`}
            float slant = pow( 1.0 - clamp( dot( neonEye, face ), 0.0, 1.0 ), ${kind === 'road' ? '3.0' : '4.0'} );
            totalEmissiveRadiance += seen * ( ${kind === 'road' ? '0.16 + 0.8 * slant' : '0.02 + 0.3 * slant'} ) * mix( ${kind === 'road' ? '0.45' : '0.3'}, 1.0, wet );
          }
          #else
            ${kind === 'road' ? /* glsl */ `
              // Low has no shops in it, but it's as shiny.
              float slant = 1.0 - clamp( neonEye.y, 0.0, 1.0 );
              totalEmissiveRadiance += neonSkyAt( reflect( - neonEye, vec3( 0.0, 1.0, 0.0 ) ), neonSun ) * ( 0.06 + 0.34 * slant * slant * slant * slant );` : ''}
          #endif`)}`;
  });
  return material;
}

// --- Walls and windows ---

/**
 * Which windows are lit, and how. Each tile of a wall has a number, counting on from its building's first (\`firstTile\`), and everything goes by whole numbers from there,
 * so that the picture the road mirrors (\`frontsPicture\`) has the very same windows lit as the wall itself does.
 */
export const firstTile = (b: Pick<Box, 'tint'>): number => 1 + (b.tint % 12);
/** What's behind the glass: amber, pink and blue, as they really are. */
const INSIDE = [[1, 0.5, 0.2], [1, 0.16, 0.5], [0.12, 0.66, 1]] as const;
/** The windows come in this many kinds, and each two of the first six have one of those colors. The rest are dark. */
const KINDS = 13;
const kindOf = (tile: number, row: number, right: number, up: number): number => (tile * 5 + row * 7 + right * 3 + up * 11 + ((tile * tile) % KINDS)) % KINDS;
const insideOf = (kind: number): string => `#${new THREE.Color(...INSIDE[kind]!).getHexString()}`;

/** A building's wall, by the texture coordinates `Faces.sides` gives it: windows two by two on tiles about 7 across, where `dressBuilding` in world.ts puts their frames, some of them lit; or a shop's front. */
export function wallMaterial(shop: boolean): THREE.MeshStandardMaterial {
  const material = litMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  change(material, `wall ${shop}`, (shader) => {
    shader.vertexShader = `varying vec2 vTile;\nflat varying float vWall;\n${shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  vTile = uv;
  // The same for a whole wall, and different for the next one.
  vWall = fract( dot( position, abs( normal ) ) * 0.137 + color.r * 77.0 + color.g * 131.0 );`)}`;
    shader.fragmentShader = /* glsl */ `
      varying vec2 vTile;
      flat varying float vWall;
      uniform float neonGlow;
      uniform vec3 neonSun;
      ${SKY}
      float neonHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) + vWall * 91.7 ) * 43758.5453 ); }
      vec3 neonInside( float kind ) {
        return kind < 0.5 ? ${vec(INSIDE[0])} : kind < 1.5 ? ${vec(INSIDE[1])} : kind < 2.5 ? ${vec(INSIDE[2])} : vec3( 0.0 );
      }
      /** How much of a pane from its middle \`at\`, reaching \`size\` each way, covers this pixel. */
      float neonPane( vec2 p, vec2 at, vec2 size, vec2 thin ) {
        vec2 in1 = clamp( ( size - abs( p - at ) ) / max( thin, 1e-4 ) + 0.5, 0.0, 1.0 );
        return in1.x * in1.y;
      }
      ${shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        {
          vec2 tile = fract( vTile ), thin = fwidth( vTile ), which = floor( vTile );
          vec3 lit = vec3( 0.0 );
          float glass = 0.0;
          ${shop ? /* glsl */ `
            // Two big windows with shelves in them, and a glass door between.
            float side = step( 0.5, tile.x );
            float pane = neonPane( tile, vec2( mix( 0.2324, 0.7676, side ), 0.477 ), vec2( 0.184, 0.38 ), thin );
            float door = neonPane( tile, vec2( 0.5, 0.4 ), vec2( 0.058, 0.33 ), thin );
            vec3 inside = neonInside( mod( which.x, 3.0 ) );
            float shelf = 1.0 - 0.45 * smoothstep( 0.62, 0.7, fract( tile.y * 6.0 ) ) * step( tile.y, 0.56 );
            float goods = 0.72 + 0.28 * step( 0.35, neonHash( floor( vec2( tile.x * 30.0, tile.y * 6.0 ) ) + which * 7.0 ) );
            lit = inside * mix( 0.34, 0.95, smoothstep( 0.1, 0.85, tile.y ) ) * mix( 1.0, shelf * goods, clamp( 1.0 - thin.x * 14.0, 0.0, 1.0 ) ) * pane + inside * 0.4 * door;
            glass = max( pane, door );` : /* glsl */ `
            vec2 corner = vec2( step( 0.5, tile.x ), step( 0.496, tile.y ) );
            vec2 middle = vec2( 0.25, 0.246 ) + corner * 0.5;
            glass = neonPane( tile, middle, vec2( 0.1364, 0.1643 ), thin );
            vec3 inside = neonInside( floor( mod( which.x * 5.0 + which.y * 7.0 + corner.x * 3.0 + corner.y * 11.0 + mod( which.x * which.x, ${f(KINDS)} ), ${f(KINDS)} ) * 0.5 ) );
            // A blind partway down some of them.
            float blind = smoothstep( 0.0, thin.y * 2.0 + 0.004, middle.y + 0.16 - 0.3 * neonHash( which + corner * 5.0 + 3.0 ) - tile.y );
            lit = inside * mix( 0.35, 0.85, blind ) * glass;`}
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.012, 0.03 ), glass );
          totalEmissiveRadiance += lit * mix( 1.0, neonGlow, 0.25 ) + diffuseColor.rgb * 0.45 * ( 1.0 - glass );
          #ifdef NEON_FINE
            // What isn't lit has the sky in it.
            vec3 eye = normalize( vViewPosition );
            vec3 way = inverseTransformDirection( reflect( - eye, normalize( vNormal ) ), viewMatrix );
            totalEmissiveRadiance += neonSkyAt( way, neonSun ) * glass * ( 0.1 + 0.6 * pow( 1.0 - clamp( dot( eye, normalize( vNormal ) ), 0.0, 1.0 ), 3.0 ) );
          #endif
        }`)}`;
  });
  return material;
}

// --- Signs ---

/** The shops, in our own silly style: what each sign says, a smaller line under it, and its two colors. */
export const SIGNS: readonly (readonly [name: string, line: string, one: string, two: string])[] = [
  ['PIXEL PINCHERS', 'ARCADE', '#5ff0ff', '#ff7ab0'], ['ROLLER LOBSTER', 'ROLLER RINK', '#ff8a5a', '#7af0ff'],
  ['THE WOBBLY WAFFLE', 'DINER · OPEN LATE-ISH', '#ffd86a', '#ff7ab0'], ['BE KIND, UNWIND', 'VIDEO STORE', '#8fb4ff', '#ffb45a'],
  ['MEGA MULLET', 'HAIR & REGRETS', '#ff8ab8', '#ffe07a'], ['SOGGY DISCO', 'LAUNDROMAT', '#7af0ff', '#b0a0ff'],
  ['CHEESE LOUISE', 'PIZZA BY THE YARD', '#ffb45a', '#ff8a8a'], ['GALAXY PUTT', 'INDOOR MINI GOLF', '#9affc8', '#8fb4ff'],
  ['DUCK! DUCK! GOO!', 'SLIME EMPORIUM', '#c8ff8a', '#ffd86a'], ['SPANDEX & SONS', 'SPORTSWEAR', '#ff9ad0', '#7af0ff'],
  ['CAPTAIN QUARTERS', 'PINBALL', '#ffd86a', '#8fb4ff'], ['THE PERM BANK', 'BIG HAIR, LOW INTEREST', '#b0a0ff', '#ff8a5a'],
];
/** The picture with every sign on it: this many across and down, each so many pixels. */
const SHEET = { across: 2, down: 6, wide: 512, high: 128 } as const;
/** How wide a sign is next to how high. */
export const SIGN_SHAPE = SHEET.wide / SHEET.high;

function signSheet(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [SHEET.across * SHEET.wide, SHEET.down * SHEET.high];
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIGNS.forEach(([name, line, one, two], i) => {
    const [x, y] = [(i % SHEET.across) * SHEET.wide, Math.floor(i / SHEET.across) * SHEET.high];
    g.save();
    g.beginPath();
    g.rect(x, y, SHEET.wide, SHEET.high);
    g.clip();
    g.fillStyle = '#0d0820';
    g.fillRect(x, y, SHEET.wide, SHEET.high);
    /** A glass tube: a wide soft glow, its color, and a pale middle. */
    const tube = (draw: () => void, tint: string, wide: number) => {
      for (const [blur, width, style] of [[18, wide, tint], [8, wide, tint], [0, wide * 0.4, '#ffffffcc']] as const) {
        g.shadowColor = tint;
        g.shadowBlur = blur;
        g.strokeStyle = style;
        g.lineWidth = width;
        draw();
      }
      g.shadowBlur = 0;
    };
    tube(() => {
      g.beginPath();
      g.roundRect(x + 13, y + 12, SHEET.wide - 26, SHEET.high - 24, 22);
      g.stroke();
    }, two, 6);
    const write = (text: string, size: number, at: number, tint: string, most: number) => {
      g.font = `400 ${size}px 'Lilita One', sans-serif`;
      g.shadowColor = tint;
      for (const blur of [20, 9, 0]) {
        g.shadowBlur = blur;
        g.fillStyle = tint;
        g.fillText(text, x + SHEET.wide / 2, y + at, most);
      }
    };
    write(name, 56, 53, one, SHEET.wide - 64);
    write(line, 25, 97, two, SHEET.wide - 90);
    g.restore();
  });
  return c;
}

/** How high up the shops' fronts are painted for the road to mirror. */
const FRONT_HIGH = 17;
/** A building with its front on the main road, which side of it that is, and its sign: which, and where its middle is. */
interface Front { index: number; box: Box; side: 1 | -1; sign: number; u: number; y: number; wide: number }
/** Every building in line along the main road, with a sign each. No two next to each other have the same. */
export function frontsOf(arena: Arena): Front[] {
  const { alongX } = arena.strip!;
  const random = seeded(arena.seed + 29);
  const start = Math.floor(random() * SIGNS.length);
  const fronts: Front[] = [];
  arena.boxes.forEach((box, index) => {
    if (box.look !== 'building') return;
    const [near, far, u0, u1] = alongX ? [box.z0, box.z1, box.x0, box.x1] : [box.x0, box.x1, box.z0, box.z1];
    const side = Math.abs(near - FRONTS) < 0.01 ? 1 : Math.abs(far + FRONTS) < 0.01 ? -1 : 0;
    if (!side) return;
    const wide = Math.min(u1 - u0 - 2.5, 9.5);
    const high = wide / SIGN_SHAPE;
    // Over the shop's ledge, and not past a low roof.
    fronts.push({ index, box, side, sign: (start + fronts.length * 5) % SIGNS.length, u: (u0 + u1) / 2, y: Math.min(3.95 + high / 2, (box.h - (box.y ?? 0)) + 0.45 - high / 2), wide });
  });
  return fronts;
}

/** The strip's shops as the road sees them: every front along it, one side over the other. */
function frontsPicture(arena: Arena, fronts: readonly Front[], sheet: HTMLCanvasElement): { map: THREE.CanvasTexture; dim(front: Front): void } {
  const { reach } = arena.strip!;
  const [wide, high] = [2048, 128];
  const c = document.createElement('canvas');
  [c.width, c.height] = [wide, high * 2];
  const g = c.getContext('2d')!;
  for (const { box, side, sign, u, y, wide: across, index } of fronts) {
    const [u0, u1] = arena.strip!.alongX ? [box.x0, box.x1] : [box.z0, box.z1];
    const px = (at: number) => ((at / reach) * 0.5 + 0.5) * wide;
    // The far side's in the top half of the picture, which is where a texture's coordinates are over a half.
    const foot = side > 0 ? high : high * 2;
    const py = (up: number) => foot - (up / FRONT_HIGH) * high;
    const tall = box.h - (box.y ?? 0);
    const area = (a: number, b: number, low: number, top: number) => g.fillRect(px(a), py(top), px(b) - px(a), py(low) - py(top));
    g.fillStyle = '#0c0818';
    area(u0, u1, 0, tall + 0.5);
    const tiles = Math.max(1, Math.round((u1 - u0) / 7));
    const each = (u1 - u0) / tiles;
    const rows = Math.max(1, Math.round((tall - 3.5) / 7));
    // A wall's tiles are counted from left to right as you face it, which is the other way along the road on one side of it.
    const back = (arena.strip!.alongX ? side : -side) > 0;
    for (let i = 0; i < tiles; i++) {
      const left = u0 + i * each;
      const tile = firstTile(box) + (back ? tiles - 1 - i : i);
      g.fillStyle = insideOf(tile % 3);
      for (const s of [-1, 1]) area(left + each / 2 + s * 1.9 - 1.25, left + each / 2 + s * 1.9 + 1.25, 0.4, 3);
      const high = (tall - 3.5) / rows;
      for (let row = 0; row < rows; row++) for (const up of [0, 1]) for (const right of [0, 1]) {
        const kind = kindOf(tile, row, right, up) >> 1;
        if (kind > 2) continue;
        g.fillStyle = insideOf(kind);
        const [along, middle] = [left + (back ? 0.75 - right * 0.5 : 0.25 + right * 0.5) * each, 3.5 + (row + 0.246 + up * 0.5) * high];
        area(along - 0.136 * each, along + 0.136 * each, middle - 0.164 * high, middle + 0.164 * high);
      }
    }
    const edge = `#${color(trimOf(box, index)).getHexString()}`;
    g.fillStyle = edge;
    for (const at of [u0, u1]) area(at - 0.14, at + 0.14, 0, tall + 0.5);
    area(u0, u1, tall + 0.25, tall + 0.6);
    const shown = across / SIGN_SHAPE;
    g.save();
    g.translate(px(u), py(y));
    // Facing one side of the road, left and right are the other way round along it.
    g.scale((arena.strip!.alongX ? side : -side) > 0 ? -1 : 1, 1);
    const [half, tip] = [((across / 2 / reach) * wide) / 2, ((shown / 2) * high) / FRONT_HIGH];
    g.drawImage(sheet, (sign % SHEET.across) * SHEET.wide, Math.floor(sign / SHEET.across) * SHEET.high, SHEET.wide, SHEET.high, -half, -tip, half * 2, tip * 2);
    g.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return {
    map,
    /** Paints over a sign that's been put out. */
    dim({ side, u, y, wide: across }) {
      const px = (at: number) => ((at / reach) * 0.5 + 0.5) * wide;
      const [half, foot] = [across / SIGN_SHAPE / 2, side > 0 ? high : high * 2];
      g.fillStyle = 'rgba(8, 5, 18, 0.85)';
      g.fillRect(px(u - across / 2), foot - ((y + half) / FRONT_HIGH) * high, px(u + across / 2) - px(u - across / 2), ((half * 2) / FRONT_HIGH) * high);
      map.needsUpdate = true;
    },
  };
}
/** The color of a building's edges. */
export const trimOf = (box: Box, index: number): number => NEON.trims[(box.tint + index) % NEON.trims.length]!;

/** How far out from the wall a sign is. */
export const SIGN_OUT = 0.42;
/** Every sign, in one draw. `dim` turns one down for good, once a rocket's hit it. */
function createSigns(arena: Arena, fronts: readonly Front[], sheet: HTMLCanvasElement, mirrored: (front: Front) => void): { mesh: THREE.Mesh; dim(index: number, spots: readonly { at: Vec; reach: number }[]): void } {
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  const [at, uv, pulse, index]: number[][] = [[], [], [], []];
  const { alongX } = arena.strip!;
  const middles: Vec[] = [];
  fronts.forEach(({ box, side, sign, u, y, wide }, n) => {
    const v = side * (FRONTS - SIGN_OUT);
    const high = wide / SIGN_SHAPE;
    const up = (box.y ?? 0) + y;
    middles.push(alongX ? [u, up, v] : [v, up, u]);
    // Which way is right along it, as you face it from the road.
    const right = (alongX ? side : -side) * (wide / 2);
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const along = u - s * right;
      at!.push(...(alongX ? [along, up + (t * high) / 2, v] : [v, up + (t * high) / 2, along]));
      uv!.push((sign % SHEET.across + (s + 1) / 2) / SHEET.across, 1 - (Math.floor(sign / SHEET.across) + (1 - t) / 2) / SHEET.down);
      pulse!.push(n * 2.4, 1);
    }
    index!.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at!, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv!, 2));
  const pulses = new THREE.Float32BufferAttribute(pulse!, 2);
  geometry.setAttribute('pulse', pulses);
  geometry.setIndex(index!);
  const material = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  change(material, 'signs', (shader) => {
    shader.vertexShader = `attribute vec2 pulse;\nuniform float neonTime;\nvarying float vPulse;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  // Slowly up and down, each in its own time.
  vPulse = pulse.y * ( 1.0 + ${f(SIGN_PULSE.by)} * sin( neonTime * ${f((Math.PI * 2) / SIGN_PULSE.seconds)} + pulse.x ) );`)}`;
    shader.fragmentShader = `uniform float neonGlow;\nvarying float vPulse;\n${shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= vPulse * mix( 1.0, neonGlow, 0.5 );')}`;
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'neon signs';
  return {
    mesh,
    dim(box, spots) {
      const n = fronts.findIndex((front) => front.index === box);
      if (n < 0) return;
      const [[x, y, z], half] = [middles[n]!, fronts[n]!.wide / 2];
      const hit = spots.some(({ at: [sx, sy, sz], reach }) => (
        Math.abs((alongX ? sx - x : sz - z)) < half + reach && Math.abs(alongX ? sz - z : sx - x) < 1 + reach && Math.abs(sy - y) < half / SIGN_SHAPE + reach));
      if (!hit || pulses.getY(n * 4) < 1) return;
      mirrored(fronts[n]!);
      for (let k = 0; k < 4; k++) pulses.setY(n * 4 + k, 0.16);
      pulses.needsUpdate = true;
    },
  };
}

// --- The mountains past the edge ---

/** How many there are in the ring round the map, how far out they stand from its middle, and how high. */
const RANGE = { count: 46, out: [345, 520], high: [44, 100] } as const;
/** They're only scenery: dark folded peaks, the color of the haze, so whatever's far off on the map fades into them. */
function createRange(arena: Arena): THREE.Group {
  const random = seeded(arena.seed + 37);
  const between = ([min, max]: readonly [number, number]) => min + random() * (max - min);
  const sun = sunWay(arena.strip!);
  const [at, colors]: [number[], number[]] = [[], []];
  const bars = new Bars();
  const [haze, lit, edge] = [color(NEON.sky.haze), color(0x6a2470), color(0xc23aa8)];
  const c = new THREE.Color();
  for (let i = 0; i < RANGE.count; i++) {
    const way = ((i + random() * 0.8) / RANGE.count) * Math.PI * 2;
    const [dx, dz] = [Math.sin(way), Math.cos(way)];
    // Low in front of the sun, so you see most of it.
    const clear = THREE.MathUtils.smoothstep(dx * sun.x + dz * sun.z, 0.86, 0.97);
    const out = between(RANGE.out);
    const high = between(RANGE.high) * (out / 430) * (1 - 0.72 * clear);
    const [mx, mz, wide] = [dx * out, dz * out, high * (1.25 + random() * 0.5) + 14];
    const sides = 6;
    const turn = random() * Math.PI;
    const foot = Array.from({ length: sides }, (_, k): Vec => {
      const a = turn + ((k + random() * 0.5) / sides) * Math.PI * 2;
      const r = wide * (0.8 + random() * 0.4);
      return [mx + Math.sin(a) * r, -2, mz + Math.cos(a) * r];
    });
    const shoulder = foot.map(([x, , z], k): Vec => {
      const t = 0.42 + random() * 0.18;
      return [mx + (x - mx) * t, high * (k % 2 ? 0.36 : 0.56), mz + (z - mz) * t];
    });
    const top: Vec = [mx + (random() - 0.5) * 8, high, mz + (random() - 0.5) * 8];
    const face = (spots: readonly Vec[], light: number) => {
      for (const [x, y, z] of spots) {
        at.push(x, y, z);
        // The last number is how much of it isn't haze.
        colors.push(lit.r, lit.g, lit.b, light * THREE.MathUtils.clamp(y / high, 0, 1));
      }
    };
    for (let k = 0; k < sides; k++) {
      const [a, b, d, e] = [foot[k]!, foot[(k + 1) % sides]!, shoulder[k]!, shoulder[(k + 1) % sides]!];
      const light = ((k * 37 + i * 11) % 10) / 10;
      face([a, b, d], light * 0.6);
      face([d, b, e], light);
      face([d, e, top], 1 - light);
      const line = (p: Vec, q: Vec) => {
        const tone = (y: number) => c.copy(haze).lerp(edge, 0.15 + 0.75 * THREE.MathUtils.clamp(y / high, 0, 1)).getHex();
        bars.add(p, q, 0.32, [tone(p[1]), tone(q[1])]);
      };
      line(a, d);
      line(d, e);
      line(d, top);
      line(d, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  change(material, 'range', (shader) => {
    shader.fragmentShader = `uniform vec3 neonHaze;\n${shader.fragmentShader.replace('#include <color_fragment>', '  diffuseColor.rgb = mix( neonHaze, vColor.rgb, vColor.a );')}`;
  });
  const peaks = new THREE.Mesh(geometry, material);
  peaks.name = 'far mountains';
  group.add(peaks, ...bars.meshes(barMaterial(false), () => 'all'));
  return group;
}

// --- All of it ---

export interface NeonLook {
  /** What's drawn with the map that isn't a part of it. */
  group: THREE.Group;
  signs: THREE.Mesh;
  /** Puts out a building's sign if a rocket hit it. */
  dim(index: number, spots: readonly { at: Vec; reach: number }[]): void;
  /** Medium and High have shiny ground and glass (`fine`), and High has bloom, with everything that glows a bit brighter, and maps its colors to the screen at the very end (`finish`). */
  setLook(fine: boolean, bloom: boolean, finish: boolean): void;
  update(time: number): void;
  /** Keeps a material changing along with the rest. */
  follows<M extends THREE.Material>(material: M): M;
}

/** Gets everything ready for a map: the pictures its shaders look up, its sky, its signs and the mountains past it. */
export function createNeonLook(arena: Arena): NeonLook {
  const strip = arena.strip!;
  uniforms.neonLand.value?.dispose();
  uniforms.neonFronts.value?.dispose();
  uniforms.neonLand.value = landPicture(arena);
  const [sheet, fronts] = [signSheet(), frontsOf(arena)];
  const mirror = frontsPicture(arena, fronts, sheet);
  uniforms.neonFronts.value = mirror.map;
  uniforms.neonStrip.value.set(strip.alongX ? 1 : 0, strip.alongX ? 0 : 1, strip.reach);
  uniforms.neonSun.value.copy(sunWay(strip));
  const { mesh, dim } = createSigns(arena, fronts, sheet, mirror.dim);
  const group = new THREE.Group();
  group.add(createNeonSky(strip), createRange(arena));
  const following: THREE.Material[] = [];
  let isFine = false;
  const fit = (material: THREE.Material) => {
    material.defines ??= {};
    if (isFine) material.defines.NEON_FINE = 1;
    else delete material.defines.NEON_FINE;
    material.needsUpdate = true;
  };
  return {
    group, signs: mesh, dim,
    setLook(fine, bloom, finish) {
      uniforms.neonHaze.value.copy(finish ? color(NEON.sky.haze) : unmapped(NEON.sky.haze));
      uniforms.neonGlow.value = bloom ? GLOWS.bloom : GLOWS.plain;
      if (fine === isFine) return;
      isFine = fine;
      following.forEach(fit);
    },
    update(time) {
      uniforms.neonTime.value = time;
    },
    follows(material) {
      following.push(material);
      fit(material);
      return material;
    },
  };
}

/** Where the road's own lines go: dashes down the middle of each road, and a curb round each sidewalk. They're on flat ground. */
export function streetLines(arena: Arena, bars: Bars, raise: (x: number, z: number) => number): void {
  const line = (x0: number, z0: number, x1: number, z1: number, wide: number, tint: number, up = 0.02) => {
    const y = raise((x0 + x1) / 2, (z0 + z1) / 2) + up;
    bars.add([x0, y, z0], [x1, y, z1], wide, tint);
  };
  for (const s of arena.strips) {
    if (s.look === 'sidewalk') {
      for (const [x0, z0, x1, z1] of [[s.x0, s.z0, s.x1, s.z0], [s.x0, s.z1, s.x1, s.z1], [s.x0, s.z0, s.x0, s.z1], [s.x1, s.z0, s.x1, s.z1]] as const) line(x0, z0, x1, z1, 0.07, NEON.curb, 0.05);
      continue;
    }
    if (s.look !== 'road') continue;
    const alongX = s.x1 - s.x0 > s.z1 - s.z0;
    const [from, to, middle] = alongX ? [s.x0, s.x1, (s.z0 + s.z1) / 2] : [s.z0, s.z1, (s.x0 + s.x1) / 2];
    const mark = (a: number, b: number, across: number, tint: number, wide: number) => (alongX ? line(a, across, b, across, wide, tint) : line(across, a, across, b, wide, tint));
    for (let at = from + 1.5; at + 3 < to; at += 6) mark(at, at + 3, middle, NEON.lane, 0.08);
    // The main road has a line down each side out of town, where there's no curb.
    const { reach } = arena.strip!;
    if (to - from > HALF) for (const side of [-1, 1]) for (const [a, b] of [[from, -reach], [reach, to]] as const) {
      for (let at = a; at < b - 0.1; at += 20) mark(at, Math.min(b, at + 20), side * (MAIN_HALF - 0.15), NEON.curb, 0.07);
    }
  }
}

/** The glowing creases of the mountains and the canyon, lying on the ground as it's drawn. */
export function creaseLines(arena: Arena, bars: Bars, drawn: (x: number, z: number) => number): void {
  const tone = new THREE.Color();
  for (const hill of arena.hills) {
    const folds = (hill.big ?? hill.valley)?.folds ?? [];
    const [low, high] = hill.valley ? [color(NEON.canyon.floor), color(NEON.canyon.rim)] : [color(NEON.mountain.foot), color(NEON.mountain.top)];
    const tint = (y: number) => tone.copy(low).lerp(high, THREE.MathUtils.clamp(hill.valley ? 1 - y / hill.h : y / 24, 0, 1)).getHex();
    const wide = hill.valley ? 0.06 : 0.045 + Math.min(0.05, hill.h * 0.002);
    for (const [x0, y0, z0, x1, y1, z1] of folds) {
      // In short pieces, as the ground's drawn a little over a crease that goes in.
      const pieces = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 4));
      const spot = (i: number): Vec => {
        const t = i / pieces;
        const [x, z] = [hill.x + x0 + (x1 - x0) * t, hill.z + z0 + (z1 - z0) * t];
        return [x, Math.max(y0 + (y1 - y0) * t, drawn(x, z)) + 0.04, z];
      };
      for (let i = 0; i < pieces; i++) {
        const [a, b] = [spot(i), spot(i + 1)];
        bars.add(a, b, wide, [tint(a[1]), tint(b[1])]);
      }
    }
  }
}
