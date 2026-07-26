import * as THREE from 'three';
import { createMagneticPowerupModel } from './entities/MagneticPowerup';

const canvas = document.querySelector<HTMLCanvasElement>('#preview')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe7e8ea);
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 100);
camera.position.set(3.2, 2.4, 5.8);
camera.lookAt(0, 0.25, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x667080, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 4.5);
key.position.set(-3, 5, 5);
key.castShadow = true;
scene.add(key);
const rim = new THREE.DirectionalLight(0x73dfff, 2.2);
rim.position.set(4, 2, -3);
scene.add(rim);

const model = createMagneticPowerupModel();
model.rotation.set(-0.05, -0.35, 0);
scene.add(model);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(3.6, 64),
  new THREE.MeshStandardMaterial({ color: 0xd4d6da, roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.92;
floor.receiveShadow = true;
scene.add(floor);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

const startedAt = performance.now();
function frame() {
  requestAnimationFrame(frame);
  const elapsed = (performance.now() - startedAt) / 1000;
  model.rotation.y = -0.35 + Math.sin(elapsed * 0.35) * 0.18;
  model.userData.tick?.(elapsed);
  renderer.render(scene, camera);
}
frame();
