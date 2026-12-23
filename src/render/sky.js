import * as THREE from 'three';
import { opt } from '../design/loader.js';

/** Gradient sky dome with sun disc/glow and procedural clouds. Colors from map.sky. */
export function createSky(sky, lighting) {
  const clouds = sky.clouds || {};
  const uniforms = {
    uZenith: { value: new THREE.Color(sky.zenith || '#808080') },
    uHorizon: { value: new THREE.Color(sky.horizon || '#a0a0a0') },
    uGround: { value: new THREE.Color(sky.ground || '#606060') },
    uSunColor: { value: new THREE.Color(sky.sunColor || '#ffffff') },
    uSunDir: { value: new THREE.Vector3(...(lighting.sunDirection || [0.3, 1, 0.2])).normalize() },
    uSunSize: { value: opt(sky.sunSize, 0.04) },
    uSunGlow: { value: opt(sky.sunGlow, 0.3) },
    uCloudColor: { value: new THREE.Color(clouds.color || '#ffffff') },
    uCloudCoverage: { value: sky.clouds ? opt(clouds.coverage, 0.4) : 0 },
    uCloudSpeed: { value: opt(clouds.speed, 0.01) },
    uCloudHeight: { value: opt(clouds.height, 0.25) },
    uTime: { value: 0 },
    uStars: { value: 0 }, uMoon: { value: 0 }, // night (src/world/tempo.js)
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uGround, uSunColor, uSunDir, uCloudColor;
      uniform float uSunSize, uSunGlow, uCloudCoverage, uCloudSpeed, uCloudHeight, uTime, uStars, uMoon;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += vnoise(p) * a; p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHorizon, uGround, pow(clamp(-h * 3.0, 0.0, 1.0), 0.6));
        float sd = dot(d, normalize(uSunDir));
        float sun = smoothstep(cos(uSunSize), cos(uSunSize * 0.85), sd);
        float glow = pow(max(sd, 0.0), 8.0) * uSunGlow + pow(max(sd, 0.0), 64.0) * uSunGlow;
        col += uSunColor * glow;
        if (uStars > 0.01 && h > 0.0) {
          vec3 q = d * 90.0, c = floor(q), f = fract(q) - 0.5;
          float r = hash(c.xy + c.z * 17.3);
          if (r > 0.966) { vec3 o = (vec3(hash(c.yz), hash(c.zx + 3.1), hash(c.xy + 7.7)) - 0.5) * 0.5; float s = smoothstep(0.2, 0.0, length(f - o)); col += vec3(0.86, 0.92, 1.0) * s * uStars * smoothstep(0.02, 0.25, h) * (0.55 + 0.45 * sin(uTime * (1.0 + r * 40.0 - 38.0) + r * 900.0)) * (0.35 + 26.0 * (r - 0.966)); }
        }
        if (h > 0.0 && uCloudCoverage > 0.0) {
          vec2 uv = d.xz / (h + uCloudHeight) * 1.6 + vec2(uTime * uCloudSpeed, uTime * uCloudSpeed * 0.4);
          float n = fbm(uv);
          float c = smoothstep(1.0 - uCloudCoverage, 1.0 - uCloudCoverage + 0.25, n);
          float shade = mix(0.82, 1.05, smoothstep(0.3, 0.9, fbm(uv * 1.7 + 3.0)));
          c *= smoothstep(0.0, 0.18, h);
          col = mix(col, uCloudColor * shade + uSunColor * pow(max(sd, 0.0), 6.0) * 0.25, c * 0.92);
        }
        if (uMoon > 0.5 && sun > 0.0) { // soft seas on the disc
          vec3 s1 = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), s2 = cross(s1, uSunDir);
          vec2 m = vec2(dot(d, s1), dot(d, s2)) / uSunSize;
          col = mix(col, uSunColor * (1.0 - 0.2 * smoothstep(0.42, 0.62, fbm(m * 2.3 + 5.0))), sun);
        } else col = mix(col, uSunColor, sun);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.name = 'sky';
  return mesh;
}
