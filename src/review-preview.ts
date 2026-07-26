import * as THREE from 'three';
import { ASSET_IDS, createCatalogAsset, type AssetId } from './assets/AssetCatalog';
import { studioEnvironment } from './render/StudioEnv';

/**
 * Headless review harness for the img2threejs loop. Renders any catalog asset at a fixed
 * set of review viewpoints against the same neutral backdrop the references use, so a
 * render can be compared to its reference without the game's stylised lighting in the way.
 *
 * `?asset=<id>&view=<match|orbitLeft|orbitRear|orbitTop>&clay=1`
 *
 * `clay=1` overrides every material with a neutral matte so the blockout, structural and
 * form passes are reviewed on silhouette and geometry alone, not on colour.
 */

const canvas = document.querySelector<HTMLCanvasElement>('#review')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const params = new URLSearchParams(location.search);
const asset = (params.get('asset') ?? ASSET_IDS[0]) as AssetId;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f0f0);
scene.environment = studioEnvironment(renderer);
scene.environmentIntensity = 1.0;

// Matches lightingFromPhoto in the specs: broad upper-left key, ambient backdrop fill,
// weak rear-right rim, soft contact shadow, no cast shadow reaching the backdrop.
scene.add(new THREE.HemisphereLight(0xffffff, 0xbfbfbf, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 4.0);
key.position.set(-5, 7, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 3;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 1.6);
rim.position.set(5, 4, -5);
scene.add(rim);

const model = createCatalogAsset(asset);
const originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
const clayMaterial = new THREE.MeshStandardMaterial({ color: 0xb8b8b8, roughness: 0.85, metalness: 0 });
model.traverse((node) => {
  if (!(node instanceof THREE.Mesh)) return;
  node.castShadow = true;
  node.receiveShadow = true;
  originalMaterials.set(node, node.material);
});
scene.add(model);
model.updateMatrixWorld(true);

const box = new THREE.Box3().setFromObject(model);
const sphere = box.getBoundingSphere(new THREE.Sphere());

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.ShadowMaterial({ opacity: 0.22 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = box.min.y - 0.002;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.01, 200);
// Azimuth/elevation pairs mirror qualityTargets.reviewViewpointDetail in every spec.
const VIEWS: Record<string, [number, number]> = {
  match: [35, 15],
  orbitLeft: [-75, 12],
  orbitRear: [160, 20],
  orbitTop: [35, 55],
};

/**
 * Per-asset reference camera. The `match` view only means anything if it reproduces the
 * angle the reference was shot from — a generic three-quarter puts the canister's window
 * and the emitter's fin triad in the wrong place and the comparison then measures the
 * camera, not the model. Angles are read off each reference image.
 */
const REFERENCE_CAMERA: Partial<Record<string, [number, number]>> = {
  jetpack: [14, 3],
  'shield-emitter': [8, 6],
  'boost-dash-canister': [10, 9],
  'upgrade-token': [34, 12],
  'hoverboard-refill-crate': [36, 26],
  'city-car': [38, 14],
  'delivery-van': [38, 16],
  'traffic-cone': [30, 14],
};

/**
 * Measured framing correction for the `match` view, per asset.
 *
 * The bounding-box fit below cannot reproduce a reference's framing on its own: it fits the
 * projected box CORNERS, and on a three-quarter view the nearest corner projects well
 * outside the actual silhouette, so the subject lands smaller than the reference. Tier-1
 * then reports a large `scaleDelta` and a depressed IoU — a camera error charged to the
 * model. (city-car measured aspectRatioDelta 0.004 against scaleDelta 0.416: the shape was
 * right and the framing was wrong.)
 *
 * `solve_camera_pose.py` emits `"solved": false` because one image cannot constrain a pose;
 * it asks the agent to close the loop by rendering and comparing silhouettes. These numbers
 * are that loop's output — regenerate them with:
 *
 *   python3 artifacts/img2threejs-batch3/framing.py <asset-id>
 *
 * `zoom` multiplies the fitted distance; `pan` shifts the subject in NDC. Absent entry = the
 * plain bbox fit, which is still what every orbit view uses.
 */
const REFERENCE_FRAMING: Partial<Record<string, { zoom: number; pan: [number, number] }>> = {
  'city-car': { zoom: 1.306, pan: [0.143, 0.138] },
};

function aim(view: string) {
  const [azimuth, elevation] =
    (view === 'match' ? REFERENCE_CAMERA[asset] : undefined) ?? VIEWS[view] ?? VIEWS.match;
  const a = THREE.MathUtils.degToRad(azimuth);
  const e = THREE.MathUtils.degToRad(elevation);
  const direction = new THREE.Vector3(
    Math.sin(a) * Math.cos(e),
    Math.sin(e),
    Math.cos(a) * Math.cos(e),
  );

  const place = (distance: number) => {
    camera.position.copy(sphere.center).addScaledVector(direction, distance);
    camera.lookAt(sphere.center);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  };

  // A bounding-SPHERE fit leaves a flat or elongated object sitting small in frame, which
  // the tier-1 scale check reads as a proportion failure in the model rather than in the
  // camera. Fit the projected bounding BOX instead: place, measure the widest NDC extent,
  // rescale the distance, repeat. Converges in a couple of passes.
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z), new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z), new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z), new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z), new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  const TARGET_NDC = 0.90;
  let distance = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(38 / 2))) * 1.06;
  for (let pass = 0; pass < 4; pass++) {
    place(distance);
    let extent = 0;
    for (const corner of corners) {
      const ndc = corner.clone().project(camera);
      extent = Math.max(extent, Math.abs(ndc.x), Math.abs(ndc.y));
    }
    if (!Number.isFinite(extent) || extent <= 0) break;
    distance *= extent / TARGET_NDC;
  }

  const framing = view === 'match' ? REFERENCE_FRAMING[asset] : undefined;
  if (!framing) {
    place(distance);
    return;
  }

  place(distance / framing.zoom);
  // Slide the camera in its own image plane. Moving the camera by -pan moves the subject by
  // +pan in NDC; the look-at target moves with it so the view direction is preserved.
  const halfHeight = (distance / framing.zoom) * Math.tan(THREE.MathUtils.degToRad(38 / 2));
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const shift = new THREE.Vector3()
    .addScaledVector(right, -framing.pan[0] * halfHeight * camera.aspect)
    .addScaledVector(up, -framing.pan[1] * halfHeight);
  camera.position.add(shift);
  camera.lookAt(sphere.center.clone().add(shift));
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
}

function setClay(on: boolean) {
  for (const [mesh, material] of originalMaterials) mesh.material = on ? clayMaterial : material;
}

/**
 * Render one view and hand back a PNG data URL. Capturing every viewpoint from a single
 * page load keeps the review loop to one navigation per asset instead of one per view.
 */
function capture(view: string, clay: boolean, shadow = true) {
  // The tier-1 silhouette gate segments the object out of the backdrop, and a cast shadow
  // on a light ground reads as part of that silhouette — it inflates the measured width and
  // wrecks IoU/aspect. Shadowless captures are for measurement; lit ones are for review.
  setClay(clay);
  ground.visible = shadow;
  key.castShadow = shadow;
  aim(view);
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
}

const api = window as typeof window & {
  __ready?: boolean;
  __capture?: typeof capture;
  __views?: string[];
};
api.__capture = capture;
api.__views = Object.keys(VIEWS);
capture('match', false);
api.__ready = true;
