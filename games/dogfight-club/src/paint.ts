import * as THREE from 'three';
import { BREEDS } from './breeds.ts';
import { FINISH, ONLY, PARTS } from './shapes.ts';

/** The materials. There are no lights: the sun is worked out here, in three flat tones like a cartoon. */

export const SKY = { top: '#2f9bff', mid: '#7fd0ff', low: '#dcf6ff' } as const;
export const INK = '#27306b';
export const SEA = { deep: '#22b3d8', pale: '#49d3e6' } as const;
export const LAND = { sand: '#ffe7a3', grass: '#6fd66c', top: '#43b457' } as const;
/** Where the sun is. */
const SUN = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
/** Far things fade into the sky between these. */
const HAZE = { near: 180, far: 1250 } as const;
/** Clouds are gone this close to the camera, and whole this far off. */
const DISSOLVE = { gone: 16, whole: 60 } as const;

/**
 * Moves each vertex to where it is in the world. With `MOVING`, parts of a plane, a puppy or a duck move by themselves too
 * (`PARTS` in shapes.ts), and only the parts this one has are drawn (`ONLY`). Each has its own `move`, which means:
 *
 * - a plane's: how far it's turning right, how far it's pulling up, whether it's hurt, and where it is in its wobbles
 * - a puppy's: its breed, whether it's under a parachute, how far its mouth's open, and the same
 * - a duck's: nothing but the last
 */
const MOVE = /* glsl */ `
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  bool hidden = false;
  #ifdef MOVING
    int k = int(part + 0.5);
    vec3 off = p.xyz - pivot;
    float side = sign(pivot.x);
    if (k == ${PARTS.leftFlap}) swing(off.zy, n.zy, move.x * 0.5);
    else if (k == ${PARTS.rightFlap}) swing(off.zy, n.zy, -move.x * 0.5);
    else if (k == ${PARTS.elevator}) swing(off.zy, n.zy, move.y * -0.5);
    else if (k == ${PARTS.rudder}) swing(off.zx, n.zx, move.x * 0.5);
    else if (k == ${PARTS.engine}) off.xy *= 1.0 + 0.045 * sin(time * 13.0 + move.w);
    else if (k == ${PARTS.scarf}) {
      float far = -off.z;
      off.y += sin(time * 8.0 - far * 2.6 + move.w) * 0.16 * far;
      off.x += sin(time * 5.0 - far * 1.9 + move.w + pivot.x * 9.0) * 0.14 * far;
    }
    else if (k == ${PARTS.ear}) swing(off.xy, n.xy, side * (0.16 + 0.2 * sin(time * 6.5 + move.w + side * 0.5)) * (1.0 - 0.5 * move.y));
    else if (k == ${PARTS.wave}) swing(off.xy, n.xy, 0.3 + 0.55 * sin(time * 7.0 + move.w));
    else if (k == ${PARTS.jaw}) swing(off.zy, n.zy, move.z * -0.75);
    else if (k == ${PARTS.wing}) swing(off.xy, n.xy, side * (0.35 + 0.6 * sin(time * 15.0 + move.w)));
    p.xyz = pivot + off;
    int o = int(only + 0.5);
    hidden = o == ${ONLY.floating} ? move.y < 0.5 : o == ${ONLY.hurt} ? move.z < 0.5 : o != 0 && o != int(move.x + 1.5);
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  n = normalize(n);`;

const MOVERS = /* glsl */ `
  #ifdef MOVING
    attribute float part;
    attribute float only;
    attribute vec3 pivot;
    attribute vec4 move;
    uniform float time;
    /** Turns two of a part's three directions, and its normal's. */
    void swing(inout vec2 p, inout vec2 n, float a) {
      mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
      p = m * p;
      n = m * n;
    }
  #endif`;
/** Out of sight, if this one doesn't have that part. */
const HIDE = 'if (hidden) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);';

const FADE = /* glsl */ `
  uniform vec3 haze;
  vec3 faded(vec3 c, float far) { return mix(c, haze, smoothstep(${HAZE.near.toFixed(1)}, ${HAZE.far.toFixed(1)}, far) * 0.92); }`;

const color = (c: string) => ({ value: new THREE.Color(c) });
const haze = () => color(SKY.low);

/** The time, shared by everything that moves by itself. */
export type Clock = { value: number };

interface Kind {
  /** With parts that move by themselves, and toy-like shine. Needs a `move` for each copy. */
  moving?: Clock;
  /** Dissolves right by the camera, so nobody's ever blinded by a cloud. */
  cloud?: boolean;
}

/** Everything solid, in the colors it was built with. */
export function createPaint({ moving, cloud }: Kind = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { ...(moving && { MOVING: 1 }), ...(cloud && { CLOUD: 1 }) },
    uniforms: {
      haze: haze(), sun: { value: SUN }, sand: color(LAND.sand), grass: color(LAND.grass), top: color(LAND.top),
      ...(moving && { time: moving, furs: { value: BREEDS.map((b) => new THREE.Color(b.fur)) }, muzzles: { value: BREEDS.map((b) => new THREE.Color(b.muzzle)) } }),
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float finish;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying float vFar;
      varying float vBright;
      varying float vLand;
      varying float vRock;
      varying float vHigh;
      ${MOVERS}
      #ifdef MOVING
        uniform vec3 furs[${BREEDS.length}];
        uniform vec3 muzzles[${BREEDS.length}];
        varying float vGloss;
        varying vec3 vToEye;
      #endif
      void main() {
        ${MOVE}
        int f = int(finish + 0.5);
        vColor = color;
        #ifdef USE_INSTANCING_COLOR
          if (f == ${FINISH.paint}) vColor *= instanceColor;
        #endif
        #ifdef MOVING
          if (f == ${FINISH.fur}) vColor = furs[int(move.x + 0.5)];
          if (f == ${FINISH.muzzle}) vColor = muzzles[int(move.x + 0.5)];
          vGloss = f == ${FINISH.paint} || f == ${FINISH.gloss} ? 1.0 : 0.0;
          vToEye = cameraPosition - p.xyz;
        #endif
        vBright = f == ${FINISH.bright} ? 1.0 : 0.0;
        vLand = f == ${FINISH.land} ? 1.0 : 0.0;
        vRock = f == ${FINISH.rock} ? 1.0 : 0.0;
        vHigh = p.y;
        vNormal = n;
        vec4 seen = viewMatrix * modelMatrix * p;
        vFar = length(seen.xyz);
        gl_Position = projectionMatrix * seen;
        ${HIDE}
      }`,
    fragmentShader: /* glsl */ `
      ${FADE}
      uniform vec3 sun;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying float vFar;
      varying float vBright;
      varying float vLand;
      varying float vRock;
      varying float vHigh;
      uniform vec3 sand;
      uniform vec3 grass;
      uniform vec3 top;
      #ifdef MOVING
        varying float vGloss;
        varying vec3 vToEye;
      #endif
      void main() {
        #ifdef CLOUD
          // Thinner the nearer it is, in a fine, still pattern.
          float whole = smoothstep(${DISSOLVE.gone.toFixed(1)}, ${DISSOLVE.whole.toFixed(1)}, vFar);
          if (whole < 1.0 && whole <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;
        #endif
        vec3 land = mix(sand, mix(grass, top, smoothstep(23.0, 23.6, vHigh)), smoothstep(4.3, 4.7, vHigh));
        vec3 color = mix(vColor, land, vLand);
        // Bands in the rock.
        color *= 1.0 - 0.1 * vRock * smoothstep(0.55, 0.6, abs(fract(vHigh * 0.075) * 2.0 - 1.0));
        vec3 normal = normalize(vNormal);
        float lit = dot(normal, sun);
        vec3 shade = mix(vec3(0.62, 0.7, 0.88), vec3(0.88, 0.9, 0.96), smoothstep(-0.14, -0.08, lit));
        shade = mix(shade, vec3(1.04, 1.03, 1.0), smoothstep(0.3, 0.36, lit));
        color *= mix(shade, vec3(1.0), vBright);
        #ifdef MOVING
          // A spot of sun on shiny things, and a soft light along the edge.
          vec3 eye = normalize(vToEye);
          float spot = smoothstep(0.955, 0.965, dot(normal, normalize(sun + eye)));
          float edge = smoothstep(0.62, 0.68, 1.0 - dot(normal, eye)) * smoothstep(0.0, 0.1, lit);
          color = mix(color, vec3(1.0), vGloss * max(spot * 0.8, edge * 0.22));
        #endif
        gl_FragColor = vec4(faded(color, vFar), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Dark edges: the same shape again, a bit bigger and inside out. They're thicker far off, so planes stay easy to see. */
export function createOutline(moving?: Clock): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    defines: moving ? { MOVING: 1 } : {},
    uniforms: { haze: haze(), ink: color(INK), ...(moving && { time: moving }) },
    vertexShader: /* glsl */ `
      varying float vFar;
      ${MOVERS}
      void main() {
        ${MOVE}
        vec4 seen = viewMatrix * modelMatrix * p;
        vFar = length(seen.xyz);
        seen.xyz += mat3(viewMatrix) * n * clamp(vFar * 0.0022, 0.05, 0.45);
        gl_Position = projectionMatrix * seen;
        ${HIDE}
      }`,
    fragmentShader: /* glsl */ `
      ${FADE}
      uniform vec3 ink;
      varying float vFar;
      void main() {
        gl_FragColor = vec4(faded(ink, vFar * 0.6), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Words that always face you, from a picture of them. */
export function createWordPaint(picture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { picture: { value: picture } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 seen = viewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        seen.xy += position.xy * length(instanceMatrix[0].xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D picture;
      varying vec2 vUv;
      void main() {
        gl_FragColor = texture2D(picture, vUv);
        #include <colorspace_fragment>
      }`,
  });
}

/** A soap bubble: clear in the middle, and white round its edge. */
export function createBubblePaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vSeen;
      void main() {
        ${MOVE}
        vec4 seen = viewMatrix * modelMatrix * p;
        vNormal = mat3(viewMatrix) * n;
        vSeen = seen.xyz;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vSeen;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vSeen)));
        gl_FragColor = vec4(1.0, 1.0, 1.0, 0.08 + 0.75 * smoothstep(0.55, 0.95, edge));
      }`,
  });
}

/** The sea: a few soft bands of light that drift, and paler toward the sky. */
export function createSeaPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { haze: haze(), time: { value: 0 }, deep: color(SEA.deep), pale: color(SEA.pale) },
    vertexShader: /* glsl */ `
      varying vec3 vSpot;
      varying float vFar;
      void main() {
        vec4 spot = modelMatrix * vec4(position, 1.0);
        vSpot = spot.xyz;
        vec4 seen = viewMatrix * spot;
        vFar = length(seen.xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      ${FADE}
      uniform float time;
      uniform vec3 deep;
      uniform vec3 pale;
      varying vec3 vSpot;
      varying float vFar;
      void main() {
        vec2 s = vSpot.xz * 0.05;
        float wave = sin(s.x + sin(s.y * 1.3 + time * 0.25) * 1.5) + sin(s.y * 1.1 - time * 0.2 + sin(s.x * 0.7) * 1.8);
        // The bands would only shimmer far off.
        float near = 1.0 - smoothstep(120.0, 420.0, vFar);
        vec3 c = mix(deep, pale, 0.35 + 0.35 * smoothstep(0.6, 0.75, wave) * near);
        gl_FragColor = vec4(faded(c, vFar), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function createSky(): THREE.Mesh {
  const paint = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { top: color(SKY.top), mid: color(SKY.mid), low: color(SKY.low) },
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
      varying vec3 vWay;
      void main() {
        float up = normalize(vWay).y;
        vec3 c = mix(low, mid, smoothstep(0.0, 0.2, up));
        gl_FragColor = vec4(mix(c, top, smoothstep(0.15, 0.75, up)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), paint);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
