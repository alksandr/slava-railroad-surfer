import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createHoverboardModel } from './entities/Hoverboard';
import { HumanRig } from './entities/HumanRig';
import { createTrainCarModel } from './entities/TrainModel';
import { getSkin } from './shop/Skins';

const canvas = document.querySelector<HTMLCanvasElement>('#review')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f4f2);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8b9299, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 4.2);
key.position.set(5, 8, 6);
key.castShadow = true;
scene.add(key);
const rim = new THREE.DirectionalLight(0xb8eaff, 2.2);
rim.position.set(-5, 4, -5);
scene.add(rim);

const params = new URLSearchParams(location.search);
const asset = params.get('asset') ?? 'hoverboard';
const view = params.get('view') ?? 'match';
let model: THREE.Object3D;
if (asset === 'train') {
  model = createTrainCarModel(0xc4c6c4, 'review', 18, false);
} else if (asset === 'jake') {
  model = new HumanRig(getSkin('runner')).root;
  model.rotation.y = 0.18;
} else {
  model = createHoverboardModel();
  model.rotation.set(-0.12, -0.72, 0.04);
}
scene.add(model);
model.updateMatrixWorld(true);

const bounds = new THREE.Box3().setFromObject(model);
const sphere = bounds.getBoundingSphere(new THREE.Sphere());
const target = asset === 'jake' ? new THREE.Vector3(0, 1.75, 0) : sphere.center.clone();
const framingMargin = 1.0;
const distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(35 / 2)) * framingMargin;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0xeeeeeb, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = asset === 'hoverboard' ? -0.22 : asset === 'jake' ? -0.1 : 0;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 100);
const viewDirections: Record<string, THREE.Vector3> = {
  match: new THREE.Vector3(0.72, asset === 'jake' ? 0.08 : 0.48, 1).normalize(),
  orbitLeft: new THREE.Vector3(-1, asset === 'jake' ? 0.15 : 0.42, 0.35).normalize(),
  orbitRear: new THREE.Vector3(0.25, asset === 'jake' ? 0.15 : 0.5, -1).normalize(),
};
const cameraAnchor = asset === 'jake' ? new THREE.Vector3(0, 0.92, 0) : target;
camera.position.copy(cameraAnchor).addScaledVector(viewDirections[view] ?? viewDirections.match, asset === 'jake' ? 4.2 : distance);
camera.lookAt(target);
const controls = new OrbitControls(camera, canvas);
controls.target.copy(target);
controls.enabled = false;

function frame() {
  renderer.render(scene, camera);
  (window as typeof window & { __ready?: boolean }).__ready = true;
}
frame();
