import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin } from '@pixiv/three-vrm-animation';

// Every file under design/assets becomes a URL (works in dev and in the production build).
const urls = import.meta.glob('/design/assets/**/*.{vrm,glb,gltf,fbx,vrma,png,jpg,jpeg,webp,svg,ogg,mp3,wav}', {
  eager: true, query: '?url', import: 'default',
});

/** Resolves a design-relative path ("assets/props/tree.glb") to a URL, or null if missing. */
export function assetUrl(rel) {
  if (!rel) return null;
  const u = urls[`/design/${rel.replace(/^\.?\//, '')}`];
  if (!u) console.warn(`[design] asset não encontrado: design/${rel}`);
  return u || null;
}

// GLTFParser decodes embedded images with createImageBitmap when it exists. That path stalled at random
// during the parallel prop loading; forcing the <img> path (TextureLoader) is reliable everywhere.
class ImgGLTFLoader extends GLTFLoader {
  parse(data, path, onLoad, onError) {
    const cib = globalThis.createImageBitmap;
    globalThis.createImageBitmap = undefined;
    try { super.parse(data, path, onLoad, onError); } finally { globalThis.createImageBitmap = cib; }
  }
}
const gltfLoader = new ImgGLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
gltfLoader.register((parser) => new VRMAnimationLoaderPlugin(parser));
const fbxLoader = new FBXLoader();
const texLoader = new THREE.TextureLoader();

/** The build packs normals and colours as integers (scripts/compactar-glb.mjs): back to plain floats, as in the source files. */
export function soltar(scene) {
  const done = new Map();
  const loose = (a) => {
    if (!a || !a.normalized) return a;
    if (!done.has(a)) {
      const n = a.itemSize, out = new Float32Array(a.count * n);
      for (let i = 0, j = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[j++] = a.getComponent(i, k);
      done.set(a, new THREE.BufferAttribute(out, n));
    }
    return done.get(a);
  };
  scene.traverse((o) => { const g = o.geometry; if (g) for (const k of ['normal', 'color']) if (g.attributes[k]) g.setAttribute(k, loose(g.attributes[k])); });
}

const cache = new Map();
function withTimeout(promise, ms, what) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`tempo esgotado carregando design/${what}`)), ms))]);
}
const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

/** Loads .glb/.gltf/.vrm/.vrma (GLTF result with userData.vrm / vrmAnimations) or .fbx ({ scene, animations }). */
export function loadModel(rel) {
  return once(`m|${rel}`, async () => {
    const url = assetUrl(rel);
    if (!url) return null;
    if (/\.fbx$/i.test(rel)) {
      const obj = await fbxLoader.loadAsync(url);
      return { scene: obj, animations: obj.animations || [], userData: {} };
    }
    const gltf = await withTimeout(gltfLoader.loadAsync(url), 20000, rel);
    const vrm = gltf.userData.vrm;
    if (!vrm) soltar(gltf.scene);
    if (vrm) {
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons?.(gltf.scene);
      if (vrm.meta?.metaVersion === '0') VRMUtils.rotateVRM0(vrm);
    }
    return gltf;
  });
}

export function loadTexture(rel, { srgb = true, repeat = true } = {}) {
  return once(`t|${rel}|${srgb}`, async () => {
    const url = assetUrl(rel);
    if (!url) return null;
    const tex = await texLoader.loadAsync(url);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  });
}

export function loadAudio(rel, ctx) {
  return once(`a|${rel}`, async () => {
    const url = assetUrl(rel);
    if (!url) return null;
    const buf = await (await fetch(url)).arrayBuffer();
    return ctx.decodeAudioData(buf);
  });
}
