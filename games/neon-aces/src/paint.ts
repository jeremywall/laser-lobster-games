import * as THREE from 'three';
import { CITY, GROUND, INK, SKY, SUN, SUN_AT } from './colors.ts';

/**
 * The materials. There are no lights, shadows or blurring: everything glows by being drawn bright, with a soft edge worked out in
 * its own shader, so it looks neon on any computer.
 */

const color = (c: string) => ({ value: new THREE.Color(c) });
/** Which way the sun is. */
const SUN_WAY = new THREE.Vector3(Math.sin(SUN_AT.turn), 0, Math.cos(SUN_AT.turn));

/** The lines along the edges of a face: how much of a line is here, and the soft light beside it. `wide` is half a line. */
const LINES = /* glsl */ `
  varying vec3 vEdge;
  vec2 lines(float wide, float soft) {
    // At least about a pixel, so far off things are still drawn in their color.
    vec3 px = fwidth(vEdge) + 1e-5;
    vec3 on = 1.0 - smoothstep(max(vec3(wide), px * 0.7), max(vec3(wide), px * 0.7) + px, vEdge);
    vec3 near = exp(-vEdge / soft);
    return vec2(max(on.x, max(on.y, on.z)), max(near.x, max(near.y, near.z)));
  }`;

/** Jets, their pieces and missiles: dark, with edges in the player's color. `glow` is how bright each is, and `push` how long its flames are. */
export function createJetPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec3 fill;
      attribute vec3 edge;
      attribute float kind;
      attribute float glow;
      attribute float push;
      varying vec3 vEdge;
      varying vec3 vFill;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vSeen;
      varying float vKind;
      varying float vGlow;
      varying float vAlong;
      void main() {
        vec3 at = position;
        vAlong = clamp((-2.94 - at.z) / 2.06, 0.0, 1.0);
        if (kind > 3.5) at.z = -2.94 + (at.z + 2.94) * push;
        vec4 seen = viewMatrix * instanceMatrix * vec4(at, 1.0);
        vEdge = edge;
        vFill = fill;
        vColor = instanceColor;
        vNormal = mat3(viewMatrix) * mat3(instanceMatrix) * normal;
        vSeen = seen.xyz;
        vKind = kind;
        vGlow = glow;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      ${LINES}
      varying vec3 vFill;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vSeen;
      varying float vKind;
      varying float vGlow;
      varying float vAlong;
      void main() {
        vec2 line = lines(0.05, 0.14);
        vec3 n = normalize(vNormal);
        // Lit from above, and brighter where it turns away from you.
        float up = 0.55 + 0.45 * n.y;
        float rim = pow(1.0 - abs(dot(n, normalize(vSeen))), 3.0);
        vec3 body = vFill * (0.35 + 0.9 * up) + vColor * (0.015 + 0.03 * up + 0.16 * rim + 0.22 * line.y * line.y) * vGlow;
        vec3 hot = mix(vColor, vec3(1.0), 0.1) * vGlow;
        vec3 c = mix(body, hot, line.x);
        if (vKind > 1.5) c = mix(vColor * (0.28 + 0.3 * up), mix(vColor, vec3(1.0), 0.45), line.x) * vGlow;
        if (vKind > 2.5) c = mix(vColor, vec3(1.0), 0.15) * vGlow;
        // Flames are white inside, and your color at the end.
        if (vKind > 3.5) c = mix(vec3(1.0), vColor, smoothstep(0.0, 0.5, vAlong)) * vGlow;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Dark edges: the same shape a bit bigger and inside out. You can't see them against the night, but they cut jets out of the sun. Thicker far off. */
export function createEdgePaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { ink: color(INK) },
    vertexShader: /* glsl */ `
      void main() {
        vec4 seen = viewMatrix * instanceMatrix * vec4(position, 1.0);
        seen.xyz += mat3(viewMatrix) * normalize(mat3(instanceMatrix) * normal) * clamp(length(seen.xyz) * 0.0025, 0.04, 0.5);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Light that's laid over what's behind it. With an alpha of 0 it only adds, and with 1 it covers. */
const LIGHT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** The shield round a new jet: lines, with a little light between them. */
export function createShieldPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...LIGHT,
    vertexShader: /* glsl */ `
      attribute vec3 edge;
      varying vec3 vEdge;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vSeen;
      void main() {
        vec4 seen = viewMatrix * instanceMatrix * vec4(position, 1.0);
        vEdge = edge;
        vColor = instanceColor;
        vNormal = mat3(viewMatrix) * mat3(instanceMatrix) * normal;
        vSeen = seen.xyz;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      ${LINES}
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vSeen;
      void main() {
        vec2 line = lines(0.03, 0.25);
        float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vSeen)));
        float much = 0.7 * line.x + 0.2 * line.y + 0.4 * rim * rim;
        gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.3), 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * much, much * 0.5);
      }`,
  });
}

/** What far things fade into: the color of the sky low down. */
const FADE = /* glsl */ `
  uniform vec3 haze;
  float faded(float far) { return smoothstep(200.0, 1500.0, far); }`;

/** The towers, the gateways and the mountains. */
export function createCityPaint(): THREE.ShaderMaterial {
  const [amber, pink, blue] = CITY.window;
  return new THREE.ShaderMaterial({
    uniforms: { haze: color(SKY.low), amber: color(amber), pink: color(pink), blue: color(blue) },
    vertexShader: /* glsl */ `
      attribute vec3 fill;
      attribute vec3 line;
      attribute vec3 edge;
      attribute vec3 wall;
      varying vec3 vEdge;
      varying vec3 vFill;
      varying vec3 vLine;
      varying vec3 vWall;
      varying vec3 vNormal;
      varying float vFar;
      varying float vHigh;
      void main() {
        vec4 seen = viewMatrix * vec4(position, 1.0);
        vEdge = edge;
        vFill = fill;
        vLine = line;
        vWall = wall;
        vNormal = normal;
        vHigh = position.y;
        vFar = length(seen.xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      ${LINES}
      ${FADE}
      uniform vec3 amber;
      uniform vec3 pink;
      uniform vec3 blue;
      varying vec3 vFill;
      varying vec3 vLine;
      varying vec3 vWall;
      varying vec3 vNormal;
      varying float vFar;
      varying float vHigh;
      float dice(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      void main() {
        vec2 line = lines(0.28, 1.1);
        float shade = 0.8 + 0.35 * dot(normalize(vNormal), vec3(0.5, 0.6, -0.62));
        vec3 c = vFill * shade + vLine * line.y * 0.14;
        if (vWall.z > -0.5) {
          vec2 at = vWall.xy;
          vec3 cell = vec3(floor(at), floor(vWall.z + 0.5));
          float lit = dice(cell);
          float which = dice(cell + 7.0);
          vec3 light = which < 0.5 ? amber : which < 0.75 ? pink : blue;
          vec2 in1 = abs(fract(at) - 0.5);
          vec2 px = fwidth(at) + 1e-5;
          vec2 open = 1.0 - smoothstep(vec2(0.27, 0.3) - px * 0.5, vec2(0.27, 0.3) + px * 0.5, in1);
          // Far off they blur into an even light, so they never shimmer.
          float blur = smoothstep(0.25, 0.7, max(px.x, px.y));
          float pane = open.x * open.y * step(0.62, lit);
          c += mix(light * pane, (amber * 0.5 + pink * 0.25 + blue * 0.25) * 0.11, blur);
        }
        c = mix(c, vLine, line.x);
        gl_FragColor = vec4(mix(c, haze, faded(vFar) * 0.55), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The grid on the ground, in squares of 20, with brighter lines round every 5. */
export function createGroundPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { haze: color(SKY.low), base: color(GROUND.base), line: color(GROUND.line), far: color(GROUND.far) },
    vertexShader: /* glsl */ `
      varying vec2 vSpot;
      varying float vFar;
      void main() {
        vec4 spot = modelMatrix * vec4(position, 1.0);
        vSpot = spot.xz;
        vec4 seen = viewMatrix * spot;
        vFar = length(seen.xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      ${FADE}
      uniform vec3 base;
      uniform vec3 line;
      uniform vec3 far;
      varying vec2 vSpot;
      varying float vFar;
      /** How much of the lines every \`each\` units is here: sharp close by, and their even share of the light far off. */
      vec2 grid(float each, float wide) {
        vec2 at = vSpot / each;
        vec2 px = max(fwidth(at), vec2(1e-5));
        vec2 off = abs(fract(at - 0.5) - 0.5);
        float half1 = wide / each * 0.5;
        vec2 w = max(vec2(half1), px * 0.7);
        vec2 on = (1.0 - smoothstep(w - px * 0.5, w + px * 0.7, off)) * min(vec2(1.0), half1 / w * 2.0);
        on = mix(on, vec2(half1 * 3.0), smoothstep(0.25, 0.6, px));
        vec2 soft = exp(-off * each / 1.3) * (1.0 - smoothstep(0.05, 0.25, px));
        return vec2(max(on.x, on.y), max(soft.x, soft.y));
      }
      void main() {
        vec2 small = grid(20.0, 0.5);
        vec2 big = grid(100.0, 1.1);
        float much = max(small.x * 0.75, big.x) + 0.3 * max(small.y * 0.7, big.y);
        vec3 c = mix(base, far, smoothstep(250.0, 1100.0, vFar) * 0.5) + line * much;
        gl_FragColor = vec4(mix(c, haze, faded(vFar) * 0.7), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The night, its stars, and a big striped sun. None of it moves or twinkles. */
export function createSky(): THREE.Mesh {
  const paint = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: color(SKY.top), mid: color(SKY.mid), low: color(SKY.low), way: { value: SUN_WAY },
      sunTop: color(SUN.top), sunMiddle: color(SUN.middle), sunLow: color(SUN.low), sunGlow: color(SUN.glow),
    },
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 mid;
      uniform vec3 low;
      uniform vec3 way;
      uniform vec3 sunTop;
      uniform vec3 sunMiddle;
      uniform vec3 sunLow;
      uniform vec3 sunGlow;
      varying vec3 vWay;
      float dice(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
      void main() {
        vec3 d = normalize(vWay);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.22, d.y));
        c = mix(c, top, smoothstep(0.16, 0.7, d.y));
        // Stars, one to a square at most.
        vec2 sky = vec2(atan(d.x, d.z) * 28.0, d.y * 34.0);
        vec2 cell = floor(sky);
        vec2 at = vec2(dice(cell), dice(cell + 31.0)) * 0.6 + 0.2;
        vec2 off = (fract(sky) - at) * vec2(length(d.xz), 1.0);
        float px = 34.0 * max(fwidth(d.y), 1e-5);
        float r = 0.035 + 0.045 * dice(cell + 5.0);
        float star = (1.0 - smoothstep(max(r, px) * 0.6, max(r, px) * 1.5, length(off))) * step(0.8, dice(cell + 77.0)) * smoothstep(0.06, 0.25, d.y) * (1.0 - smoothstep(0.75, 0.9, d.y));
        c += vec3(0.5, 0.5, 0.7) * star;
        // The sun.
        vec2 s = vec2(dot(d, vec3(way.z, 0.0, -way.x)), d.y - ${SUN_AT.high.toFixed(3)}) / ${SUN_AT.size.toFixed(3)};
        if (dot(d, way) > 0.0) {
          float far = length(s);
          c += sunGlow * 0.55 * exp(-max(far - 1.0, 0.0) * 2.6);
          float soft = max(fwidth(far), 1e-4);
          float disk = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, far);
          // Gaps across its lower half, wider further down.
          float band = s.y * 6.2 + 0.3;
          float gap = clamp(-s.y * 0.62 + 0.06, 0.0, 0.7) * step(s.y, 0.02);
          float edge = max(fwidth(band), 1e-4);
          float in1 = abs(fract(band) - 0.5) * 2.0;
          disk *= mix(1.0, smoothstep(gap - edge * 2.0, gap + edge * 2.0, in1), step(0.001, gap));
          vec3 sun = mix(sunLow, sunMiddle, smoothstep(-0.9, -0.05, s.y));
          sun = mix(sun, sunTop, smoothstep(-0.05, 0.7, s.y));
          c = mix(c, sun, disk);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), paint);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

/** Trails, which are flat ribbons that always turn to face you. */
export function createRibbonPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...LIGHT,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 way;
      attribute vec4 tint;
      attribute vec3 shape;
      varying vec4 vTint;
      varying float vSide;
      varying float vRim;
      void main() {
        vec4 seen = viewMatrix * vec4(position, 1.0);
        vec3 side = cross(mat3(viewMatrix) * way, seen.xyz);
        float far = length(seen.xyz);
        side *= 1.0 / max(length(side), 1e-4);
        vSide = sign(shape.x);
        vRim = shape.y;
        vTint = tint;
        // Never thinner than about a pixel, and gone right by the camera, so they don't hide what's ahead.
        vTint.a *= smoothstep(shape.z, shape.z + 8.0, far);
        seen.xyz += side * vSide * max(abs(shape.x), far * 0.0016);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vTint;
      varying float vSide;
      varying float vRim;
      void main() {
        float off = abs(vSide);
        float soft = 1.0 - smoothstep(0.3, 1.0, off);
        float core = 1.0 - smoothstep(0.12, 0.45, off);
        // With a rim it covers what's behind it, and has dark sides to show up on the sun.
        vec3 light = vTint.rgb * mix(soft, smoothstep(0.95, 0.5, off), vRim) + vec3(0.22) * core * vRim;
        float cover = mix(0.55 * soft, smoothstep(1.0, 0.85, off), vRim);
        gl_FragColor = vec4(light, 1.0);
        #include <colorspace_fragment>
        // Faded as it's seen, not as light adds up, or faint ones would be far too bright.
        gl_FragColor = vec4(gl_FragColor.rgb * vTint.a, cover * vTint.a);
      }`,
  });
}

/** Lines of light from `a` to `b`, drawn flat to the screen with round ends, so they can be seen from any side and from right behind. */
export const SPARK = {
  /** A bolt: white inside, your color round that, and dark round the edge. */
  bolt: 0,
  /** A spark: only light, a bit soft. */
  spark: 1,
  /** A soft glow round something, behind it. */
  halo: 2,
} as const;

export function createSparkPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...LIGHT,
    vertexShader: /* glsl */ `
      attribute vec3 a;
      attribute vec3 b;
      attribute vec4 tint;
      attribute vec2 shape;
      varying vec2 vAt;
      varying float vLong;
      varying vec4 vTint;
      varying float vKind;
      void main() {
        vec3 from = (viewMatrix * vec4(a, 1.0)).xyz;
        vec3 to = (viewMatrix * vec4(b, 1.0)).xyz;
        float far = max(1.0, -0.5 * (from.z + to.z));
        float r = max(shape.x, far * 0.0024);
        // Both ends as if they were the same way off, which is close enough for something this small.
        vec2 along = to.xy * (far / max(0.5, -to.z)) - from.xy * (far / max(0.5, -from.z));
        float size = length(along);
        vec2 way = size > 1e-4 ? along / size : vec2(1.0, 0.0);
        vLong = size / r;
        vKind = shape.y;
        vTint = tint;
        vAt = vec2(mix(-1.0, vLong + 1.0, position.x), position.y);
        vec3 seen = vec3(from.xy * (far / max(0.5, -from.z)) + (way * vAt.x + vec2(-way.y, way.x) * vAt.y) * r, -far);
        // A glow goes behind what it's round.
        if (vKind > 1.5) seen *= 1.0 + 3.6 / far;
        gl_Position = min(-from.z, -to.z) < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(seen, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying float vLong;
      varying vec4 vTint;
      varying float vKind;
      void main() {
        float off = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLong), vAt.y));
        if (off > 1.0) discard;
        vec3 light;
        float cover;
        float much = vTint.a;
        if (vKind < 0.5) {
          light = vTint.rgb * (1.0 - smoothstep(0.58, 0.72, off)) + vec3(0.45) * (1.0 - smoothstep(0.0, 0.4, off));
          cover = 1.0 - smoothstep(0.88, 1.0, off);
        } else if (vKind < 1.5) {
          light = vTint.rgb * (1.0 - smoothstep(0.3, 1.0, off)) + vec3(0.25) * (1.0 - smoothstep(0.0, 0.45, off));
          cover = 0.7 * (1.0 - smoothstep(0.3, 0.9, off));
        } else {
          light = vTint.rgb;
          cover = 0.0;
          much *= (1.0 - off) * (1.0 - off);
        }
        gl_FragColor = vec4(min(light, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * much, cover * much);
      }`,
  });
}
