import * as THREE from 'three';

/**
 * Soap, as on a bubble: nearly clear in the middle and brighter toward the edge, with slow bands of
 * pink, gold, green and blue swimming over it, and two bright glints. Seen from inside, only the bands show.
 * One material, shared by every bubble, so `swirlSoap` moves them all.
 */
const soapTime = { value: 0 };
const soapLight = { value: 1 };
let soap: THREE.ShaderMaterial | null = null;
export function soapFilm(): THREE.ShaderMaterial {
  return soap ??= new THREE.ShaderMaterial({
    uniforms: { time: soapTime, light: soapLight },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vSpot;
      void main() {
        #ifdef USE_INSTANCING
          mat4 at = modelViewMatrix * instanceMatrix;
        #else
          mat4 at = modelViewMatrix;
        #endif
        vec4 view = at * vec4(position, 1.0);
        vNormal = mat3(at) * normal;
        vView = -view.xyz;
        vSpot = position;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float light;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vSpot;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vView);
        float edge = 1.0 - abs(dot(n, v));
        float swim = vSpot.y * 2.2 + sin(vSpot.x * 3.0 + time * 0.7) * 0.6 + sin(vSpot.z * 2.6 - time * 0.5) * 0.6 + edge * 1.6 + time * 0.15;
        vec3 bands = 0.55 + 0.45 * cos(6.2832 * (swim * 0.45 + vec3(0.0, 0.33, 0.67)));
        float rim = pow(edge, 2.4);
        float glint = smoothstep(0.93, 0.97, dot(n, normalize(vec3(-0.5, 0.6, 0.62)))) + 0.6 * smoothstep(0.975, 0.99, dot(n, normalize(vec3(0.45, -0.5, 0.74))));
        float alpha = gl_FrontFacing ? 0.12 + 0.7 * rim : 0.13 + 0.14 * rim;
        if (!gl_FrontFacing) glint = 0.0;
        vec3 color = mix(bands, vec3(1.0), min(1.0, 0.12 * rim + glint));
        gl_FragColor = vec4(color * light, min(1.0, alpha + glint * 0.8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
/** Swims the colors on every bubble, and dims them in the dark (0 to 1). Call it every frame, with the time in seconds. */
export function swirlSoap(time: number, dark: number): void {
  soapTime.value = time % 1000;
  soapLight.value = 1 - 0.55 * dark;
}

const bubbleShape = new THREE.SphereGeometry(1, 36, 24);
/** A bubble, 1 unit from its middle to its edge. */
export function createBubble(): THREE.Mesh {
  const mesh = new THREE.Mesh(bubbleShape, soapFilm());
  // In front of other see-through things, such as the zone's wall behind it.
  mesh.renderOrder = 3;
  return mesh;
}
