import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Shared studio environment map for the asset-review surfaces.
 *
 * A `MeshStandardMaterial` with high metalness reflects the environment and almost nothing
 * else — with no `scene.environment` set, every metal in the scene resolves to near-black
 * regardless of how many direct lights are added. The reference images are studio renders
 * with a full surrounding backdrop, so any metal asset compared against them needs an
 * environment or the comparison measures the missing IBL rather than the model.
 *
 * The PMREM is built once and cached; callers share the same render target.
 */
let cached: THREE.Texture | null = null;

export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  if (!cached) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    cached = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }
  return cached;
}

export function disposeStudioEnvironment() {
  cached?.dispose();
  cached = null;
}
