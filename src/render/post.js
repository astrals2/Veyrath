import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { opt } from '../design/loader.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uVignette: { value: 0 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uHaze: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // screen x, y, radius (of height), strength
    uShock: { value: new THREE.Vector4() },  // screen x, y, ring radius (of height), strength
    uAspect: { value: 1 },
    uTime: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSaturation, uContrast, uVignette; uniform vec3 uTint;
    uniform vec4 uHaze[2]; uniform vec4 uShock; uniform float uAspect, uTime;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      for (int i = 0; i < 2; i++) { // heat haze above the spirit fire
        vec4 h = uHaze[i];
        if (h.w <= 0.0) continue;
        vec2 q = (vUv - h.xy) * vec2(uAspect, 1.0) / max(h.z, 1e-4);
        float k = h.w * smoothstep(1.0, 0.2, length(q));
        uv += k * vec2(sin(vUv.y * 90.0 - uTime * 17.0 + sin(vUv.x * 40.0)), sin(vUv.x * 70.0 + uTime * 11.0) * 0.5);
      }
      if (uShock.w > 0.0) { // impact ring: pushes the image outwards along a thin circle
        vec2 q = (vUv - uShock.xy) * vec2(uAspect, 1.0);
        float d = length(q), band = (d - uShock.z) / max(uShock.z * 0.22, 0.02);
        uv -= q / max(d, 1e-4) * vec2(1.0 / uAspect, 1.0) * uShock.w * exp(-band * band);
      }
      vec4 c = texture2D(tDiffuse, uv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSaturation);
      c.rgb = (c.rgb - 0.18) * uContrast + 0.18;
      c.rgb *= uTint;
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.0);
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
    }`,
};

export function createPost(renderer, scene, camera, post = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const b = post.bloom;
  if (b) {
    const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), opt(b.strength, 0.4), opt(b.radius, 0.5), opt(b.threshold, 0.85));
    composer.addPass(bloom);
  }
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uSaturation.value = opt(post.saturation, 1);
  grade.uniforms.uContrast.value = opt(post.contrast, 1);
  grade.uniforms.uVignette.value = opt(post.vignette, 0);
  grade.uniforms.uTint.value.set(post.tint || '#ffffff');
  composer.addPass(grade);
  composer.userData = { haze: grade.uniforms };
  composer.addPass(new OutputPass());
  return composer;
}
