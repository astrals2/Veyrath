/**
 * Light of a figure (SCHEMA §24, `look`): some of the sky fills the shaded side and draws a thin edge around the body, so people and
 * creatures read against the ground at any hour. It follows the hemisphere light, so it dims at night with everything else.
 */
import * as THREE from 'three';
import { opt } from '../util/opt.js';

/** After the lights are summed, before the colour goes out. `side` is 0 facing the camera and 1 at the outline. */
export const FIGURA_GLSL = `
        #if NUM_HEMI_LIGHTS > 0
          outgoingLight += (diffuseColor.rgb * uFill + uBorda * pow(max(0.0001, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))), 3.0)) * hemisphereLights[0].skyColor;
        #endif`;
export const figuraUniforms = (look = {}) => ({ uFill: { value: opt(look.fill, 0) }, uBorda: { value: new THREE.Color(look.edge || '#888888').multiplyScalar(opt(look.edgeStrength, 0)) } });

const DONE = new WeakMap();
/** The lit copy of a material, one per source and look. */
export function figura(mat, U) {
  if (!mat.isMeshStandardMaterial && !mat.isMeshToonMaterial) return mat;
  if (!DONE.has(mat)) {
    const m = mat.clone();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.fragmentShader = `uniform float uFill; uniform vec3 uBorda;\n${s.fragmentShader.replace('#include <opaque_fragment>', `${FIGURA_GLSL}\n#include <opaque_fragment>`)}`;
    };
    m.customProgramCacheKey = () => 'figura';
    DONE.set(mat, m);
  }
  return DONE.get(mat);
}
