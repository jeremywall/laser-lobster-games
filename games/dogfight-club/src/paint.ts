import * as THREE from 'three';

/** The materials. There are no lights: the sun is worked out here, in three flat tones like a cartoon. */

export const SKY = { top: '#2f9bff', mid: '#7fd0ff', low: '#dcf6ff' } as const;
export const INK = '#27306b';
/** Where the sun is. */
const SUN = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
/** Far things fade into the sky between these. */
const HAZE = { near: 180, far: 1250 } as const;

const MOVE = /* glsl */ `
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  n = normalize(n);`;

const FADE = /* glsl */ `
  uniform vec3 haze;
  vec3 faded(vec3 c, float far) { return mix(c, haze, smoothstep(${HAZE.near.toFixed(1)}, ${HAZE.far.toFixed(1)}, far) * 0.92); }`;

const color = (c: string) => ({ value: new THREE.Color(c) });
const haze = () => color(SKY.low);

/** Everything solid, in the colors it was built with. */
export function createPaint(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { haze: haze(), sun: { value: SUN }, sand: color('#ffe7a3'), grass: color('#6fd66c'), top: color('#43b457') },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float finish;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying float vFar;
      varying float vBright;
      varying float vLand;
      varying float vHigh;
      void main() {
        ${MOVE}
        vColor = color;
        #ifdef USE_INSTANCING_COLOR
          if (finish > 0.5 && finish < 1.5) vColor *= instanceColor;
        #endif
        vBright = step(1.5, finish) * step(finish, 2.5);
        vLand = step(2.5, finish);
        vHigh = p.y;
        vNormal = n;
        vec4 seen = viewMatrix * modelMatrix * p;
        vFar = length(seen.xyz);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      ${FADE}
      uniform vec3 sun;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying float vFar;
      varying float vBright;
      varying float vLand;
      varying float vHigh;
      uniform vec3 sand;
      uniform vec3 grass;
      uniform vec3 top;
      void main() {
        vec3 land = mix(sand, mix(grass, top, smoothstep(23.0, 23.6, vHigh)), smoothstep(3.3, 3.6, vHigh));
        vec3 color = mix(vColor, land, vLand);
        float lit = dot(normalize(vNormal), sun);
        vec3 shade = mix(vec3(0.62, 0.7, 0.88), vec3(0.88, 0.9, 0.96), smoothstep(-0.14, -0.08, lit));
        shade = mix(shade, vec3(1.04, 1.03, 1.0), smoothstep(0.3, 0.36, lit));
        gl_FragColor = vec4(faded(color * mix(shade, vec3(1.0), vBright), vFar), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Dark edges: the same shape again, a bit bigger and inside out. They're thicker far off, so planes stay easy to see. */
export function createOutline(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { haze: haze(), ink: color(INK) },
    vertexShader: /* glsl */ `
      varying float vFar;
      void main() {
        ${MOVE}
        vec4 seen = viewMatrix * modelMatrix * p;
        vFar = length(seen.xyz);
        seen.xyz += mat3(viewMatrix) * n * clamp(vFar * 0.0022, 0.05, 0.45);
        gl_Position = projectionMatrix * seen;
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
    uniforms: { haze: haze(), time: { value: 0 }, deep: color('#22b3d8'), pale: color('#49d3e6') },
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
