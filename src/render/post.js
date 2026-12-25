import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { opt } from '../design/loader.js';

const HEAT = 4; // hot air sources refracting the picture at once
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uVignette: { value: 0 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uHeat: { value: Array.from({ length: HEAT }, () => new THREE.Vector4(0, 0, 0, 0)) }, // screen x, y, radius, strength
    uHeatN: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSaturation, uContrast, uVignette; uniform vec3 uTint;
    uniform float uTime, uAspect; uniform vec4 uHeat[4]; uniform int uHeatN;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      for (int i = 0; i < 4; i++) {
        if (i >= uHeatN) break;
        vec2 q = (vUv - uHeat[i].xy) * vec2(uAspect, 1.0); float k = 1.0 - smoothstep(0.2, 1.0, length(q) / uHeat[i].z);
        uv += vec2(sin(q.y * 95.0 - uTime * 13.0) + sin(q.y * 41.0 + q.x * 30.0 - uTime * 8.0), cos(q.x * 70.0 + uTime * 9.0)) * k * uHeat[i].w * 0.0022;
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
  const S = post.slow || {}, tint = new THREE.Color(post.tint || '#ffffff'), cold = new THREE.Color(S.tint || post.tint || '#ffffff');
  /** Picture of the slow time (SCHEMA §47): 0 = the usual, 1 = `post.slow`. */
  composer.setMood = (k) => {
    if (k === composer.mood) return;
    composer.mood = k;
    const U = grade.uniforms, mix = (name, d) => { const a = opt(post[name], d); return a + (opt(S[name], a) - a) * k; };
    U.uSaturation.value = mix('saturation', 1); U.uContrast.value = mix('contrast', 1); U.uVignette.value = mix('vignette', 0);
    U.uTint.value.lerpColors(tint, cold, k);
  };
  composer.setMood(0);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  // Smooth edges: the scene is always drawn in renderTarget2, multisampled while the machine can pay for it; FXAA on the final picture otherwise.
  const fxaa = new FXAAPass(); composer.addPass(fxaa);
  const scenery = composer.renderTarget2, draw = composer.render.bind(composer);
  composer.renderTarget1.depthBuffer = false; // only full-screen passes write there
  composer.setAntialias = (samples) => { fxaa.enabled = samples < 2; if (scenery.samples === samples) return; scenery.samples = samples; scenery.dispose(); };
  composer.render = (dt) => { composer.readBuffer = scenery; composer.writeBuffer = composer.renderTarget1; draw(dt); };
  composer.setAntialias(0);
  /** Projects the hot air sources ({pos, radius, k}, see CombatFx.heat) for the grade pass. */
  composer.setHeat = (list, time) => {
    const U = grade.uniforms; let n = 0;
    U.uTime.value = time % 100; U.uAspect.value = camera.aspect;
    for (const h of list) {
      if (n >= HEAT) break;
      const d = _p.copy(h.pos).distanceTo(camera.position);
      _p.project(camera);
      if (_p.z > 1 || d > 60) continue;
      U.uHeat.value[n++].set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5, h.radius / (d * Math.tan((camera.fov * Math.PI) / 360) * 2), h.k);
    }
    U.uHeatN.value = n;
  };
  return composer;
}
const _p = new THREE.Vector3();
