import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const modelCache = new Map<string, Promise<THREE.Group>>();

function loadTemplate(url: string): Promise<THREE.Group> {
  const existing = modelCache.get(url);
  if (existing) return existing;

  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        modelCache.delete(url);
        reject(err);
      }
    );
  });

  modelCache.set(url, promise);
  return promise;
}

/**
 * Loads a Blender-compatible .glb model from /public/models/, caches the template,
 * and returns a fresh cloned Group ready to mount in any Three.js scene.
 */
export async function loadGlbClone(url: string): Promise<THREE.Group> {
  const template = await loadTemplate(url);
  const clone = template.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      // Mark geometries & materials as cached so engine.dispose() skips shared templates
      obj.geometry.userData.cached = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        m.userData.cached = true;
      });
    }
  });
  return clone;
}
