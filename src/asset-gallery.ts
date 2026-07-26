import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ASSET_IDS, createCatalogAsset, type AssetId } from './assets/AssetCatalog';
import { studioEnvironment } from './render/StudioEnv';

const canvas = document.querySelector<HTMLCanvasElement>('#gallery')!;
const select = document.querySelector<HTMLSelectElement>('#asset')!;
const meta = document.querySelector<HTMLDivElement>('#meta')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10151d);
// Without an environment map every high-metalness material resolves to near-black.
scene.environment = studioEnvironment(renderer);
scene.environmentIntensity = 0.85;
scene.add(new THREE.HemisphereLight(0xcce4ff, 0x29303a, 2.6));
const key = new THREE.DirectionalLight(0xffffff, 4.2);
key.position.set(5, 8, 6); key.castShadow = true; scene.add(key);
const rim = new THREE.DirectionalLight(0x57dfff, 2.1);
rim.position.set(-5, 5, -4); scene.add(rim);
const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 1000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x18212b, roughness: 0.94 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

for (const id of ASSET_IDS) {
  const option = document.createElement('option'); option.value = id; option.textContent = id; select.append(option);
}

let model: THREE.Object3D | null = null;
function show(id: AssetId) {
  model?.removeFromParent();
  model = createCatalogAsset(id);
  model.traverse((node) => { if (node instanceof THREE.Mesh) { node.castShadow = true; node.receiveShadow = true; } });
  scene.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const distance = Math.max(2.5, sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.25);
  controls.target.copy(sphere.center);
  camera.position.copy(sphere.center).add(new THREE.Vector3(distance * 0.7, distance * 0.48, distance));
  camera.lookAt(sphere.center);
  controls.update();
  select.value = id;
  const runtime = model.userData.sculptRuntime;
  meta.textContent = `${ASSET_IDS.indexOf(id) + 1} / ${ASSET_IDS.length} · procedural Three.js · ${runtime?.approximations?.[0] ?? 'single-view reconstruction'}`;
  history.replaceState(null, '', `?id=${id}`);
}

function move(delta: number) {
  const current = ASSET_IDS.indexOf(select.value as AssetId);
  show(ASSET_IDS[(current + delta + ASSET_IDS.length) % ASSET_IDS.length]);
}
select.addEventListener('change', () => show(select.value as AssetId));
document.querySelector('#prev')!.addEventListener('click', () => move(-1));
document.querySelector('#next')!.addEventListener('click', () => move(1));
addEventListener('keydown', (event) => { if (event.key === 'ArrowLeft') move(-1); if (event.key === 'ArrowRight') move(1); });

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const requested = new URLSearchParams(location.search).get('id') as AssetId | null;
show(requested && ASSET_IDS.includes(requested) ? requested : ASSET_IDS[0]);
function frame() { requestAnimationFrame(frame); controls.update(); renderer.render(scene, camera); }
frame();
