import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Materials, geo } from '../render/Materials';

/**
 * Reference-matched equipment props, rebuilt from `assets/img2threejs/*.png` through the
 * img2threejs pipeline. Specs, detail inventories and per-material reference PBR evidence
 * live in `artifacts/img2threejs-batch2/<asset-id>/`.
 *
 * These are shop/gallery props: none of them is on the collision path, so every collider
 * here is a carry/trigger proxy and none of them participates in `OBSTACLES`.
 *
 * Every model exposes `root.userData.sculptRuntime` with named nodes, sockets, collider
 * metadata, material slots and the list of surfaces inferred from a single view.
 */

// ---------------------------------------------------------------------------
// shared helpers
// ---------------------------------------------------------------------------

function rbox(w: number, h: number, d: number, r: number, key: string) {
  return geo(`equip:${key}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
}

function socket(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const node = new THREE.Object3D();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function part(parent: THREE.Object3D, name: string, mesh: THREE.Mesh) {
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Revolve a 2D profile. Continuous-sculpt components in the specs (tanks, bells, barrels,
 * lenses) are lathed rather than stacked from boxes so their curvature survives an orbit.
 *
 * `LatheGeometry` derives its winding from the profile order: a counter-clockwise profile
 * in the (radius, height) plane produces outward normals, a clockwise one produces inward
 * normals and the whole surface then disappears under backface culling — the object reads
 * as see-through rather than as an obviously broken mesh. Authoring profiles top-down is
 * natural enough that this is worth normalising here instead of trusting every call site,
 * so the signed area decides and the profile is reversed when it comes out clockwise.
 */
function lathe(key: string, points: Array<[number, number]>, segments = 24) {
  return geo(`equip:lathe:${key}`, () => {
    let area = 0;
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      area += x0 * y1 - x1 * y0;
    }
    const ordered = area < 0 ? [...points].reverse() : points;
    return new THREE.LatheGeometry(ordered.map(([x, y]) => new THREE.Vector2(x, y)), segments);
  });
}

/** Regular polygon prism — used for hex bolts, octagon bezels and the hexagonal token. */
function prism(key: string, radius: number, height: number, sides: number) {
  return geo(`equip:prism:${key}`, () => new THREE.CylinderGeometry(radius, radius, height, sides));
}

function instanced(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: THREE.Matrix4[],
) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

function place(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, scale = ONE) {
  return new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), scale);
}

/** Evenly spaced transforms around the Y axis at `radius`, each facing outward. */
function ring(count: number, radius: number, y: number, spin = 0, tilt = 0) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + spin;
    return place(Math.cos(a) * radius, y, Math.sin(a) * radius, tilt, -a, 0);
  });
}

// ---------------------------------------------------------------------------
// jetpack
// ---------------------------------------------------------------------------

/**
 * Twin orange pressure tanks either side of a dark spine plate, with a padded harness,
 * a carry handle, an octagonal pressure gauge and two heat-tinted thruster bells.
 * +Z faces away from the wearer's back — the side the reference shows.
 */
export function createJetpackModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'jetpack';

  const tankMat = Materials.solid(0xb44a1c, 'jet-tank', { metalness: 0.2, roughness: 0.52 });
  const bandMat = Materials.solid(0xe4dfd1, 'jet-band', { metalness: 0.15, roughness: 0.58 });
  const steelMat = Materials.solid(0x5c5f64, 'jet-steel', { metalness: 0.92, roughness: 0.34 });
  const boltMat = Materials.solid(0x96989c, 'jet-bolt', { metalness: 0.94, roughness: 0.3 });
  const heatMat = Materials.solid(0x4a464e, 'jet-heat', { metalness: 0.88, roughness: 0.42 });
  const lipMat = Materials.solid(0x8a6a58, 'jet-lip', { metalness: 0.95, roughness: 0.26 });
  const strapMat = Materials.cloth(0x28282b, 'jet-strap');
  const glowMat = Materials.emissive(0x5ab4ff, 'jet-thrust', 6.0);
  // the throat disc is a flat plane seen from both above (down the bell) and below, and
  // the cache key is unique to this asset, so widening it here cannot affect anything else
  glowMat.side = THREE.DoubleSide;
  const dialMat = Materials.solid(0xd6d0c0, 'jet-dial', { metalness: 0.0, roughness: 0.2 });

  // -- spine backplate: flat bolted armour plate with milled recesses
  const backplate = part(root, 'backplate', new THREE.Mesh(rbox(0.34, 0.86, 0.15, 0.03, 'jet-backplate'), steelMat));
  backplate.position.set(0, 0, -0.06);
  for (let i = 0; i < 4; i++) {
    const recess = part(backplate, 'panel-recess', new THREE.Mesh(rbox(0.19, 0.13, 0.012, 0.015, 'jet-recess'), steelMat));
    recess.position.set(0, 0.27 - i * 0.19, 0.066);
  }

  // -- tanks: lathed capsule wall so the domes stay continuous from any angle
  const tankProfile: Array<[number, number]> = [
    [0.0, -0.34], [0.075, -0.335], [0.118, -0.315], [0.14, -0.27],
    [0.145, -0.16], [0.145, 0.16], [0.14, 0.245], [0.118, 0.30],
    [0.075, 0.335], [0.0, 0.345],
  ];

  const hoopGeo = geo('equip:jet-hoop', () => new THREE.TorusGeometry(0.148, 0.017, 8, 26).rotateX(Math.PI / 2));
  const rivetGeo = geo('equip:jet-rivet', () => new THREE.SphereGeometry(0.011, 8, 6));

  for (const side of [-1, 1] as const) {
    const tank = part(root, 'tank', new THREE.Mesh(lathe('jet-tank', tankProfile, 26), tankMat));
    tank.position.set(side * 0.24, 0.06, 0);

    const band = part(tank, 'tank-white-band', new THREE.Mesh(
      geo('equip:jet-white-band', () => new THREE.CylinderGeometry(0.1465, 0.1465, 0.14, 26, 1, true)),
      bandMat,
    ));
    band.position.y = -0.02;

    for (const y of [0.115, -0.155]) {
      const hoop = part(tank, 'hoop-band', new THREE.Mesh(hoopGeo, steelMat));
      hoop.position.y = y;
      tank.add(instanced('hoop-rivet', rivetGeo, boltMat,
        ring(6, 0.152, y, side > 0 ? 0.3 : 0.0)));
    }

    // valve cap with a knurled skirt
    const cap = part(tank, 'valve-cap', new THREE.Mesh(
      geo('equip:jet-cap', () => new THREE.CylinderGeometry(0.072, 0.078, 0.055, 20)), steelMat));
    cap.position.y = 0.355;
    cap.add(instanced('cap-knurl', geo('equip:jet-knurl', () => new THREE.BoxGeometry(0.008, 0.05, 0.012)),
      steelMat, ring(18, 0.077, 0)));

    // nozzle collar: banded spool between tank base and bell
    const collar = part(tank, 'nozzle-collar', new THREE.Mesh(
      geo('equip:jet-collar', () => new THREE.CylinderGeometry(0.085, 0.09, 0.12, 20)), steelMat));
    collar.position.y = -0.35;
    for (let i = 0; i < 3; i++) {
      const rib = part(collar, 'collar-rib', new THREE.Mesh(
        geo('equip:jet-rib', () => new THREE.TorusGeometry(0.088, 0.009, 6, 20).rotateX(Math.PI / 2)), steelMat));
      rib.position.y = 0.04 - i * 0.04;
    }
    collar.add(instanced('collar-rivet', rivetGeo, boltMat, ring(6, 0.094, 0.0)));

    // bell: lathed flare, glowing throat disc recessed inside the lip
    const bell = part(tank, 'nozzle-bell', new THREE.Mesh(lathe('jet-bell', [
      [0.078, 0.13], [0.086, 0.07], [0.10, 0.0], [0.125, -0.07], [0.15, -0.125],
      [0.141, -0.13], [0.117, -0.075], [0.094, -0.005], [0.076, 0.07], [0.069, 0.13],
    ], 26), heatMat));
    bell.position.set(0, -0.49, 0.02);
    bell.rotation.x = 0.42;

    const lip = part(bell, 'bell-lip', new THREE.Mesh(
      geo('equip:jet-lip', () => new THREE.TorusGeometry(0.145, 0.012, 8, 26).rotateX(Math.PI / 2)), lipMat));
    lip.position.y = -0.126;
    const glow = part(bell, 'bell-glow', new THREE.Mesh(
      geo('equip:jet-glow', () => new THREE.CircleGeometry(0.115, 22).rotateX(Math.PI / 2)), glowMat));
    glow.position.y = -0.124;
    socket(bell, side < 0 ? 'thrustLeft' : 'thrustRight', 0, -0.14, 0);
  }

  const topHousing = part(backplate, 'top-housing', new THREE.Mesh(rbox(0.34, 0.13, 0.20, 0.025, 'jet-housing'), steelMat));
  topHousing.position.set(0, 0.44, 0.02);
  const housingLid = part(topHousing, 'housing-lid', new THREE.Mesh(rbox(0.24, 0.03, 0.14, 0.012, 'jet-housing-lid'), steelMat));
  housingLid.position.y = 0.07;

  // -- pressure gauge on the right tank (octagonal bezel + glazed dial)
  const gauge = part(root, 'pressure-gauge', new THREE.Mesh(prism('jet-gauge', 0.075, 0.045, 8), steelMat));
  gauge.position.set(0.36, 0.0, 0.075);
  gauge.rotation.set(Math.PI / 2, 0, 0.4);
  const dial = part(gauge, 'gauge-dial', new THREE.Mesh(
    geo('equip:jet-dial', () => new THREE.CylinderGeometry(0.055, 0.055, 0.008, 22)), dialMat));
  dial.position.y = 0.023;
  dial.add(instanced('gauge-tick', geo('equip:jet-tick', () => new THREE.BoxGeometry(0.004, 0.003, 0.008)),
    steelMat, ring(12, 0.033, 0.004)));
  const needle = part(dial, 'gauge-needle', new THREE.Mesh(
    geo('equip:jet-needle', () => new THREE.BoxGeometry(0.004, 0.003, 0.03)), steelMat));
  needle.position.set(0.007, 0.005, -0.012);
  needle.rotation.y = 0.5;

  // -- harness: swept straps, keepers, chest buckle
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.36, 0.02), new THREE.Vector3(0, 0.20, 0.075),
    new THREE.Vector3(0, -0.05, 0.085), new THREE.Vector3(0, -0.28, 0.055),
    new THREE.Vector3(0, -0.40, 0.0),
  ]);
  const strapGeo = geo('equip:jet-strap', () => new THREE.TubeGeometry(strapCurve, 20, 0.032, 8, false));

  for (const side of [-1, 1] as const) {
    const strap = part(backplate, 'shoulder-strap', new THREE.Mesh(strapGeo, strapMat));
    strap.position.set(side * 0.075, 0, 0.075);
    strap.scale.set(2.0, 1, 0.7);
    for (const y of [0.12, -0.16]) {
      const keeper = part(backplate, 'strap-keeper', new THREE.Mesh(rbox(0.055, 0.03, 0.05, 0.008, 'jet-keeper'), steelMat));
      keeper.position.set(side * 0.075, y, 0.145);
    }
  }
  const chest = part(backplate, 'chest-strap', new THREE.Mesh(rbox(0.22, 0.045, 0.028, 0.008, 'jet-chest'), strapMat));
  chest.position.set(0, -0.03, 0.18);
  const buckle = part(chest, 'chest-buckle', new THREE.Mesh(rbox(0.07, 0.05, 0.02, 0.006, 'jet-buckle'), steelMat));
  buckle.position.z = 0.02;

  // -- carry handle and crossover pipe
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.075, 0.43, -0.02), new THREE.Vector3(-0.06, 0.485, -0.02),
    new THREE.Vector3(0, 0.50, -0.02), new THREE.Vector3(0.06, 0.485, -0.02),
    new THREE.Vector3(0.075, 0.43, -0.02),
  ]);
  const handle = part(root, 'carry-handle', new THREE.Mesh(
    geo('equip:jet-handle', () => new THREE.TubeGeometry(handleCurve, 18, 0.016, 8, false)), steelMat));
  handle.scale.set(1, 1, 1.6);

  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.43, -0.02), new THREE.Vector3(0.17, 0.45, -0.01),
    new THREE.Vector3(0.235, 0.40, 0.0),
  ]);
  part(root, 'crossover-pipe', new THREE.Mesh(
    geo('equip:jet-pipe', () => new THREE.TubeGeometry(pipeCurve, 14, 0.012, 7, false)), steelMat));

  // -- hex bolts on the plate and collar seams
  const boltGeo = prism('jet-bolt', 0.011, 0.012, 6);
  const boltPlaces: THREE.Matrix4[] = [];
  for (const y of [0.38, 0.19, -0.19, -0.38]) {
    for (const x of [-0.12, 0.12]) boltPlaces.push(place(x, y, 0.005, Math.PI / 2, 0, 0));
  }
  for (const x of [-0.1, 0.1]) boltPlaces.push(place(x, 0.44, 0.0, Math.PI / 2, 0, 0));
  backplate.add(instanced('hex-bolt', boltGeo, boltMat, boltPlaces));

  const sockets = {
    wearerSpine: socket(root, 'wearerSpine', 0, 0.05, -0.19),
    thrustLeft: root.getObjectByName('thrustLeft')!,
    thrustRight: root.getObjectByName('thrustRight')!,
  };

  root.userData.sculptRuntime = {
    assetId: 'jetpack',
    nodes: { root, backplate, topHousing, gauge, handle },
    sockets,
    collider: { type: 'box', halfExtents: [0.39, 0.475, 0.21], center: [0, 0, 0], isTrigger: true },
    materialSlots: { tank: tankMat, band: bandMat, steel: steelMat, heat: heatMat, lip: lipMat, strap: strapMat, glow: glowMat, dial: dialMat },
    approximations: [
      'the wearer-facing front of the backplate is fully occluded in the reference; its panelling is inferred',
      'tank backs and bell undersides are hidden; revolved symmetry is assumed',
      'the crossover pipe disappears behind the right tank — its far routing is inferred (confidence 0.62)',
    ],
  };
  return root;
}

// ---------------------------------------------------------------------------
// shield emitter
// ---------------------------------------------------------------------------

/**
 * Disc emitter: stepped concentric plates, a recessed field of four green channels,
 * a domed hub lens and three chamfered fins at 120 degrees. The disc faces +Z.
 */
export function createShieldEmitterModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'shield-emitter';

  const plateMat = Materials.solid(0x62656a, 'shield-plate', { metalness: 0.93, roughness: 0.38 });
  const darkMat = Materials.solid(0x202226, 'shield-recess', { metalness: 0.8, roughness: 0.62 });
  const boltMat = Materials.solid(0x96989c, 'shield-bolt', { metalness: 0.94, roughness: 0.32 });
  const glowMat = Materials.emissive(0x22c25f, 'shield-glow', 1.7);
  const lensMat = Materials.emissive(0x1fa855, 'shield-lens', 1.5);
  const coreMat = Materials.emissive(0x8dffc0, 'shield-lens-core', 3.4);

  // The disc is built face-up then rotated, so every ring shares one lathe axis.
  const disc = new THREE.Group();
  disc.name = 'disc-stack';
  disc.rotation.x = Math.PI / 2;
  root.add(disc);

  // stepped concentric profile: rim -> mid ring -> recessed groove floor
  const rimRing = part(disc, 'rim-ring', new THREE.Mesh(lathe('shield-body', [
    [0.0, -0.10], [0.51, -0.10], [0.51, 0.02], [0.495, 0.07], [0.44, 0.09],
    [0.43, 0.055], [0.38, 0.05], [0.37, 0.02], [0.20, 0.02], [0.19, -0.005], [0.0, -0.005],
  ], 44), plateMat));

  const grooveFloor = part(disc, 'groove-floor', new THREE.Mesh(
    geo('equip:shield-floor', () => new THREE.CylinderGeometry(0.37, 0.37, 0.01, 40)), darkMat));
  grooveFloor.position.y = 0.018;

  // four recessed emissive channels
  [0.16, 0.22, 0.28, 0.34].forEach((radius, index) => {
    const arc = part(disc, 'arc-ring', new THREE.Mesh(
      geo(`equip:shield-arc:${index}`, () => new THREE.TorusGeometry(radius, 0.016, 8, 48).rotateX(Math.PI / 2)),
      glowMat,
    ));
    arc.position.y = 0.022;
  });

  // mid ring with four notches, expressed as short dark inserts
  const midRing = part(disc, 'mid-ring', new THREE.Mesh(
    geo('equip:shield-mid', () => new THREE.TorusGeometry(0.40, 0.028, 8, 44).rotateX(Math.PI / 2)), plateMat));
  midRing.position.y = 0.045;
  disc.add(instanced('mid-notch', geo('equip:shield-notch', () => new THREE.BoxGeometry(0.06, 0.03, 0.07)),
    darkMat, ring(4, 0.40, 0.05, Math.PI / 4)));

  // rim hardware
  disc.add(instanced('rim-bolt', prism('shield-bolt', 0.026, 0.022, 6), boltMat, ring(12, 0.455, 0.088)));
  disc.add(instanced('rim-panel-cut', geo('equip:shield-cut', () => new THREE.BoxGeometry(0.008, 0.02, 0.075)),
    darkMat, ring(8, 0.47, 0.082, Math.PI / 8)));

  // hub: stepped boss, retaining collar, domed lens
  const hub = part(disc, 'hub', new THREE.Mesh(lathe('shield-hub', [
    [0.0, 0.10], [0.17, 0.10], [0.175, 0.06], [0.155, 0.03], [0.12, 0.02], [0.0, 0.02],
  ], 28), plateMat));
  hub.position.y = 0.02;

  const collar = part(disc, 'lens-collar', new THREE.Mesh(
    geo('equip:shield-collar', () => new THREE.TorusGeometry(0.095, 0.022, 8, 26).rotateX(Math.PI / 2)), plateMat));
  collar.position.y = 0.115;
  disc.add(instanced('collar-slot', geo('equip:shield-slot', () => new THREE.BoxGeometry(0.02, 0.012, 0.008)),
    darkMat, ring(4, 0.095, 0.132)));

  const lens = part(disc, 'hub-lens', new THREE.Mesh(
    geo('equip:shield-lens', () => new THREE.SphereGeometry(0.078, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2)), lensMat));
  lens.position.y = 0.115;
  const lensCore = part(lens, 'lens-hot-core', new THREE.Mesh(
    geo('equip:shield-core', () => new THREE.SphereGeometry(0.032, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), coreMat));
  lensCore.position.y = 0.052;

  disc.add(instanced('hub-stud', geo('equip:shield-stud', () => new THREE.CylinderGeometry(0.011, 0.011, 0.014, 8)),
    boltMat, ring(4, 0.135, 0.105, Math.PI / 4)));
  const port = part(disc, 'hub-port', new THREE.Mesh(rbox(0.045, 0.014, 0.022, 0.004, 'shield-port'), darkMat));
  port.position.set(0.0, 0.108, -0.13);

  // three radial fins, chamfered wedges with an emissive edge channel
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.10, 0.13);
  finShape.lineTo(0.10, 0.15);
  finShape.lineTo(0.085, 0.52);
  finShape.lineTo(0.02, 0.60);
  finShape.lineTo(-0.075, 0.55);
  finShape.closePath();
  const finGeo = geo('equip:shield-fin', () =>
    new THREE.ExtrudeGeometry(finShape, { depth: 0.075, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }),
  );

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const fin = part(root, 'radial-fin', new THREE.Mesh(finGeo, plateMat));
    fin.position.set(0, 0, 0.055);
    fin.rotation.z = angle - Math.PI / 2;
    const strip = part(fin, 'fin-edge-strip', new THREE.Mesh(
      geo('equip:shield-strip', () => new THREE.BoxGeometry(0.018, 0.38, 0.014)), glowMat));
    strip.position.set(0.088, 0.33, 0.084);
  }

  // rear shell — inferred, the reference shows only its edge
  const back = part(disc, 'back-shell', new THREE.Mesh(lathe('shield-back', [
    [0.0, -0.19], [0.30, -0.175], [0.44, -0.135], [0.48, -0.105], [0.0, -0.10],
  ], 32), plateMat));

  const sockets = {
    emitterAxis: socket(root, 'emitterAxis', 0, 0, 0.13),
    carryGrip: socket(root, 'carryGrip', 0, -0.45, 0),
  };

  root.userData.sculptRuntime = {
    assetId: 'shield-emitter',
    nodes: { root, disc, rimRing, hub, lens, back },
    sockets,
    collider: { type: 'cylinder', halfExtents: [0.51, 0.51, 0.13], center: [0, 0, 0], isTrigger: true },
    materialSlots: { plate: plateMat, recess: darkMat, bolt: boltMat, glow: glowMat, lens: lensMat, lensCore: coreMat },
    approximations: [
      'the entire rear face is hidden in the reference; the dished back shell is inferred (confidence 0.55)',
      'fin cross-section behind the disc face is occluded; constant thickness assumed',
      'four arc channels are read from the reference — a fifth faint ring near the hub is possible',
    ],
  };
  return root;
}

// ---------------------------------------------------------------------------
// boost dash canister
// ---------------------------------------------------------------------------

/** Standing steel flask: lugged collars, hazard band, bezelled plasma window, tripod feet. */
export function createBoostCanisterModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'boost-dash-canister';

  const steelMat = Materials.solid(0xaeb2b8, 'boost-steel', { metalness: 0.95, roughness: 0.24 });
  const darkMat = Materials.solid(0x484a4e, 'boost-dark', { metalness: 0.9, roughness: 0.42 });
  const brassMat = Materials.solid(0xb28e48, 'boost-brass', { metalness: 0.92, roughness: 0.3 });
  const hazardMat = Materials.hazard('#e2b026', '#1e1e20', 'boost-hazard');
  // one texture tile carries four diagonal bars; three tiles around the barrel matches the
  // reference's stripe pitch — a single stretched tile reads as a barber-pole spiral
  for (const map of [hazardMat.map, hazardMat.normalMap, hazardMat.roughnessMap]) {
    if (!map) continue;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.repeat.set(3, 1);
    map.needsUpdate = true;
  }
  const plasmaMat = Materials.emissive(0x1ab4e8, 'boost-plasma', 2.2);

  // barrel: single lathed wall between the collars
  const barrel = part(root, 'barrel', new THREE.Mesh(lathe('boost-barrel', [
    [0.0, 0.30], [0.255, 0.30], [0.262, 0.24], [0.262, -0.24], [0.255, -0.30], [0.0, -0.30],
  ], 32), steelMat));
  barrel.position.y = 0.70;

  const hazard = part(barrel, 'hazard-band', new THREE.Mesh(
    geo('equip:boost-hazard', () => new THREE.CylinderGeometry(0.264, 0.264, 0.26, 32, 1, true)), hazardMat));
  hazard.position.y = -0.02;

  // cap collar with its lug ring, brass nut, ribbed stem and handwheel
  const capCollar = part(root, 'cap-collar', new THREE.Mesh(lathe('boost-cap', [
    [0.0, -0.10], [0.29, -0.10], [0.31, -0.06], [0.31, 0.05], [0.30, 0.10],
    [0.245, 0.10], [0.235, 0.055], [0.10, 0.045], [0.095, 0.075], [0.0, 0.075],
  ], 32), steelMat));
  capCollar.position.y = 1.06;
  capCollar.add(instanced('cap-lug', geo('equip:boost-lug', () => new THREE.BoxGeometry(0.085, 0.11, 0.06)),
    steelMat, ring(6, 0.315, -0.01)));

  const brass = part(capCollar, 'brass-nut', new THREE.Mesh(
    geo('equip:boost-brass', () => new THREE.CylinderGeometry(0.115, 0.115, 0.035, 24)), brassMat));
  brass.position.y = 0.06;
  brass.add(instanced('brass-knurl', geo('equip:boost-bknurl', () => new THREE.BoxGeometry(0.006, 0.03, 0.01)),
    brassMat, ring(24, 0.118, 0)));

  const stem = part(capCollar, 'valve-stem', new THREE.Mesh(
    geo('equip:boost-stem', () => new THREE.CylinderGeometry(0.048, 0.052, 0.075, 16)), darkMat));
  stem.position.y = 0.115;
  for (let i = 0; i < 4; i++) {
    const rib = part(stem, 'stem-rib', new THREE.Mesh(
      geo('equip:boost-srib', () => new THREE.TorusGeometry(0.05, 0.008, 6, 16).rotateX(Math.PI / 2)), darkMat));
    rib.position.y = 0.03 - i * 0.022;
  }

  const wheel = part(capCollar, 'handwheel', new THREE.Mesh(
    geo('equip:boost-wheel', () => new THREE.CylinderGeometry(0.115, 0.105, 0.042, 22)), steelMat));
  wheel.position.y = 0.175;
  wheel.add(instanced('wheel-knurl', geo('equip:boost-wknurl', () => new THREE.BoxGeometry(0.008, 0.036, 0.014)),
    steelMat, ring(20, 0.118, 0)));
  const boss = part(wheel, 'wheel-boss', new THREE.Mesh(
    geo('equip:boost-boss', () => new THREE.SphereGeometry(0.036, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), steelMat));
  boss.position.y = 0.02;

  // window: stepped octagon bezel over a lathed plasma column
  const bezelOuter = new THREE.Shape();
  const oct = (w: number, h: number) => {
    const c = Math.min(w, h) * 0.28;
    return [[-w, -h + c], [-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c]] as Array<[number, number]>;
  };
  oct(0.125, 0.26).forEach(([x, y], i) => (i ? bezelOuter.lineTo(x, y) : bezelOuter.moveTo(x, y)));
  bezelOuter.closePath();
  const bezelHole = new THREE.Path();
  oct(0.085, 0.215).forEach(([x, y], i) => (i ? bezelHole.lineTo(x, y) : bezelHole.moveTo(x, y)));
  bezelHole.closePath();
  bezelOuter.holes.push(bezelHole);

  const bezel = part(root, 'window-bezel', new THREE.Mesh(
    geo('equip:boost-bezel', () => new THREE.ExtrudeGeometry(bezelOuter, {
      depth: 0.05, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2,
    })), steelMat));
  bezel.position.set(0, 0.70, 0.235);

  const core = part(root, 'window-core', new THREE.Mesh(lathe('boost-core', [
    [0.0, 0.21], [0.05, 0.20], [0.078, 0.16], [0.085, 0.0], [0.078, -0.16], [0.05, -0.20], [0.0, -0.21],
  ], 18), plasmaMat));
  core.position.set(0, 0.70, 0.255);
  core.scale.z = 0.42;

  // base skirt with its lug ring and splayed feet
  const base = part(root, 'base-assembly', new THREE.Mesh(lathe('boost-base', [
    [0.0, 0.12], [0.24, 0.12], [0.26, 0.08], [0.295, 0.04], [0.30, -0.03],
    [0.285, -0.10], [0.26, -0.12], [0.0, -0.12],
  ], 32), steelMat));
  base.position.y = 0.28;
  base.add(instanced('base-lug', geo('equip:boost-blug', () => new THREE.BoxGeometry(0.085, 0.10, 0.06)),
    steelMat, ring(6, 0.30, 0.0)));
  base.add(instanced('foot', geo('equip:boost-foot', () => new THREE.BoxGeometry(0.15, 0.16, 0.13)),
    steelMat, ring(3, 0.235, -0.19, Math.PI / 6, 0.26)));

  const sockets = {
    groundContact: socket(root, 'groundContact', 0, 0, 0),
    pickupAnchor: socket(root, 'pickupAnchor', 0, 0.7, 0),
    valveTop: socket(root, 'valveTop', 0, 1.32, 0),
  };

  root.userData.sculptRuntime = {
    assetId: 'boost-dash-canister',
    nodes: { root, barrel, capCollar, base, core, wheel },
    sockets,
    collider: { type: 'cylinder', halfExtents: [0.33, 0.69, 0.33], center: [0, 0.69, 0], isTrigger: true },
    materialSlots: { steel: steelMat, dark: darkMat, brass: brassMat, hazard: hazardMat, plasma: plasmaMat },
    approximations: [
      'the rear half of the barrel is hidden; the hazard band is assumed to wrap continuously with no rear window',
      'three feet are visible from the reference angle; a fourth rear foot is possible',
      'the internal plasma volume is invented — only its front face is visible in the reference',
      'the bezel is a flat extruded frame rather than a cylinder-conforming shell; it does not follow the barrel curvature exactly',
    ],
  };
  return root;
}

// ---------------------------------------------------------------------------
// upgrade token
// ---------------------------------------------------------------------------

/**
 * Hexagon with rounded vertices, in the reference's orientation: vertices at left and
 * right, flat edges top and bottom. That makes it wider (2r across vertices) than it is
 * tall (r*sqrt3 across flats) — the opposite of a pointy-top hexagon.
 */
function hexVertices(radius: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius);
  });
}

function hexShape(radius: number, fillet: number) {
  const shape = new THREE.Shape();
  const points = hexVertices(radius);
  for (let i = 0; i < 6; i++) {
    const previous = points[(i + 5) % 6];
    const current = points[i];
    const next = points[(i + 1) % 6];
    const entry = current.clone().add(previous.clone().sub(current).normalize().multiplyScalar(fillet));
    const exit = current.clone().add(next.clone().sub(current).normalize().multiplyScalar(fillet));
    if (i === 0) shape.moveTo(entry.x, entry.y);
    else shape.lineTo(entry.x, entry.y);
    shape.quadraticCurveTo(current.x, current.y, exit.x, exit.y);
  }
  shape.closePath();
  return shape;
}

/** Thick flat-top hexagonal medallion: recessed bolted face, raised amber chevron, knurled wall. */
export function createUpgradeTokenModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'upgrade-token';

  const steelMat = Materials.solid(0x5e6167, 'token-steel', { metalness: 0.9, roughness: 0.4 });
  const darkMat = Materials.solid(0x24262a, 'token-dark', { metalness: 0.85, roughness: 0.55 });
  const faceMat = Materials.solid(0x55585e, 'token-face', { metalness: 0.88, roughness: 0.44 });
  const amberMat = Materials.solid(0xfab618, 'token-amber', { metalness: 0.55, roughness: 0.28 });
  const boltMat = Materials.solid(0x98968e, 'token-bolt', { metalness: 0.94, roughness: 0.32 });

  const body = part(root, 'token-body', new THREE.Mesh(
    geo('equip:token-body', () => new THREE.ExtrudeGeometry(hexShape(0.355, 0.035), {
      depth: 0.110, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3,
    })), steelMat));
  body.position.z = -0.078;

  const face = part(root, 'face-plate', new THREE.Mesh(
    geo('equip:token-face', () => new THREE.ExtrudeGeometry(hexShape(0.275, 0.03), {
      depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2,
    })), faceMat));
  face.position.z = 0.034;

  const border = part(root, 'border-groove', new THREE.Mesh(
    geo('equip:token-border', () => {
      const ring = hexShape(0.305, 0.03);
      ring.holes.push(new THREE.Path(hexShape(0.268, 0.03).getPoints(72)));
      return new THREE.ExtrudeGeometry(ring, {
        depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2,
      });
    }), steelMat));
  border.position.z = 0.054;

  // raised chevron: a single upward arrow with a bevelled inner face
  const chevron = new THREE.Shape();
  const cp: Array<[number, number]> = [
    [0, 0.155], [0.185, -0.045], [0.185, -0.135], [0, 0.065], [-0.185, -0.135], [-0.185, -0.045],
  ];
  cp.forEach(([x, y], i) => (i ? chevron.lineTo(x, y) : chevron.moveTo(x, y)));
  chevron.closePath();
  const emblem = part(root, 'chevron-emblem', new THREE.Mesh(
    geo('equip:token-chevron', () => new THREE.ExtrudeGeometry(chevron, {
      depth: 0.028, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2,
    })), amberMat));
  emblem.position.set(0, -0.02, 0.048);

  // six hex bolts seated in the raised border, one at each hexagon vertex
  const boltPlaces = hexVertices(0.285).map(({ x, y }) => place(x, y, 0.086, Math.PI / 2, 0, 0));
  root.add(instanced('bolt-ring', prism('token-bolt', 0.038, 0.028, 6), boltMat, boltPlaces));

  // Diamond knurl on the side wall. The teeth run along the six flat edges — following a
  // circle here would push the bounding box out to a cylinder and lose the hex silhouette.
  const knurlGeo = geo('equip:token-knurl', () => new THREE.BoxGeometry(0.016, 0.022, 0.010));
  const knurlWall = hexVertices(0.355);
  const knurlStandoff = 0.011;
  const knurl: THREE.Matrix4[] = [];
  for (let edge = 0; edge < 6; edge++) {
    const from = knurlWall[edge];
    const to = knurlWall[(edge + 1) % 6];
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    // outward normal of this edge, so the teeth clear the bevelled body wall
    const nx = Math.cos(angle - Math.PI / 2);
    const ny = Math.sin(angle - Math.PI / 2);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) / 6;
        const x = from.x + (to.x - from.x) * t + nx * knurlStandoff;
        const y = from.y + (to.y - from.y) * t + ny * knurlStandoff;
        knurl.push(new THREE.Matrix4().compose(
          V.set(x, y, -0.012 + row * 0.024),
          Q.setFromEuler(E.set(0, 0, angle + (row === 0 ? 0.6 : -0.6))),
          ONE,
        ));
      }
    }
  }
  root.add(instanced('knurl-tooth', knurlGeo, steelMat, knurl));

  const back = part(root, 'back-plate', new THREE.Mesh(
    geo('equip:token-back', () => new THREE.ExtrudeGeometry(hexShape(0.30, 0.03), {
      depth: 0.01, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1,
    })), darkMat));
  back.position.z = -0.110;

  const sockets = {
    faceNormal: socket(root, 'faceNormal', 0, 0, 0.10),
    spinAxis: socket(root, 'spinAxis', 0, 0, 0),
  };

  root.userData.sculptRuntime = {
    assetId: 'upgrade-token',
    nodes: { root, body, face, emblem, back },
    sockets,
    collider: { type: 'box', halfExtents: [0.31, 0.355, 0.095], center: [0, 0, 0], isTrigger: true },
    materialSlots: { steel: steelMat, dark: darkMat, face: faceMat, amber: amberMat, bolt: boltMat },
    approximations: [
      'the rear face is fully hidden; a plain chamfered back with a shallow recess is assumed (confidence 0.50)',
      'bolt count is read as six from the visible border; the rear-most positions are inferred by symmetry',
      'the diamond knurl is approximated with two crossed instanced tooth rows rather than a true cross-hatch cut',
    ],
  };
  return root;
}

// ---------------------------------------------------------------------------
// hoverboard refill crate
// ---------------------------------------------------------------------------

function octPanel(w: number, h: number, cut: number) {
  const shape = new THREE.Shape();
  const pts: Array<[number, number]> = [
    [-w, -h + cut], [-w + cut, -h], [w - cut, -h], [w, -h + cut],
    [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut],
  ];
  pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
}

/** Teal rotomoulded case: stepped lid, eight corner caps, two toggle latches, moulded relief. */
export function createRefillCrateModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'hoverboard-refill-crate';

  // The metal corner caps stand proud of every face they wrap, including the underside,
  // so the case rests on the caps rather than on the plastic. Everything is built inside
  // a chassis group lifted by the cap thickness to keep the model's ground plane at y=0.
  const capSpan = 0.17;
  const capThickness = 0.045;
  const chassis = new THREE.Group();
  chassis.name = 'case-chassis';
  chassis.position.y = capThickness;
  root.add(chassis);

  const plasticMat = Materials.solid(0x1d666d, 'crate-plastic', { metalness: 0, roughness: 0.72 });
  const plasticDarkMat = Materials.solid(0x134c54, 'crate-plastic-dark', { metalness: 0, roughness: 0.78 });
  const capMat = Materials.solid(0x4c4c4e, 'crate-cap', { metalness: 0.9, roughness: 0.44 });
  const latchMat = Materials.solid(0x606266, 'crate-latch', { metalness: 0.92, roughness: 0.38 });
  const rustMat = Materials.solid(0x8e5630, 'crate-rust', { metalness: 0.5, roughness: 0.8 });

  const tub = part(chassis, 'tub', new THREE.Mesh(rbox(0.92, 0.58, 0.92, 0.045, 'crate-tub'), plasticMat));
  tub.position.y = 0.29;

  const lid = part(chassis, 'lid', new THREE.Mesh(rbox(0.92, 0.24, 0.92, 0.045, 'crate-lid'), plasticMat));
  lid.position.y = 0.70;
  const lip = part(lid, 'lid-lip', new THREE.Mesh(rbox(0.945, 0.035, 0.945, 0.02, 'crate-lip'), plasticMat));
  lip.position.y = -0.105;

  // recessed octagon panels: lid top plus all four walls
  const wallPanelGeo = geo('equip:crate-panel', () =>
    new THREE.ExtrudeGeometry(octPanel(0.34, 0.20, 0.09), { depth: 0.022, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 }),
  );
  const lidPanelGeo = geo('equip:crate-lid-panel', () =>
    new THREE.ExtrudeGeometry(octPanel(0.36, 0.36, 0.10), { depth: 0.022, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 }),
  );

  const lidPanel = part(lid, 'recess-panel', new THREE.Mesh(lidPanelGeo, plasticDarkMat));
  lidPanel.position.y = 0.115;
  lidPanel.rotation.x = -Math.PI / 2;

  ([[0, 0.463, 0], [0, -0.463, Math.PI], [0.463, 0, Math.PI / 2], [-0.463, 0, -Math.PI / 2]] as const)
    .forEach(([x, z, ry]) => {
      const panel = part(tub, 'recess-panel', new THREE.Mesh(wallPanelGeo, plasticDarkMat));
      panel.position.set(x, -0.02, z);
      panel.rotation.y = ry;
    });

  // Eight wrapping metal corner caps, each three plates hugging the faces that meet at
  // that corner. Plates sit just proud of the case skin, so they must be offset inward
  // from the corner by half their own span or the footprint grows past the case.
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const cap = new THREE.Group();
        cap.name = 'corner-cap';
        cap.position.set(sx * 0.46, sy < 0 ? 0 : 0.82, sz * 0.46);
        chassis.add(cap);
        const half = capSpan / 2 - 0.028;
        const skin = capThickness / 2;
        const legs: Array<[number, number, number, number, number, number]> = [
          [capSpan, capThickness, capSpan, -sx * half, sy * skin, -sz * half],
          [capThickness, capSpan, capSpan, sx * skin, -sy * half, -sz * half],
          [capSpan, capSpan, capThickness, -sx * half, -sy * half, sz * skin],
        ];
        for (const [w, h, d, x, y, z] of legs) {
          const leg = part(cap, 'cap-leg', new THREE.Mesh(rbox(w, h, d, 0.014, `crate-cap:${w}:${h}:${d}`), capMat));
          leg.position.set(x, y, z);
        }
      }
    }
  }

  // two toggle latches on the front face (+Z)
  for (const side of [-1, 1] as const) {
    const body = part(chassis, 'latch-body', new THREE.Mesh(rbox(0.10, 0.16, 0.05, 0.012, 'crate-latch'), latchMat));
    body.position.set(side * 0.17, 0.62, 0.475);
    const plate = part(body, 'latch-plate', new THREE.Mesh(rbox(0.075, 0.09, 0.02, 0.008, 'crate-latch-plate'), latchMat));
    plate.position.set(0, 0.02, 0.03);
    const hasp = part(chassis, 'latch-hasp', new THREE.Mesh(
      geo('equip:crate-hasp', () => new THREE.TorusGeometry(0.045, 0.011, 8, 20, Math.PI * 1.4)), rustMat));
    hasp.position.set(side * 0.17, 0.485, 0.485);
    hasp.rotation.z = Math.PI / 2;
  }

  // side grip pocket with a standing bar
  const grip = part(tub, 'side-grip', new THREE.Mesh(rbox(0.05, 0.13, 0.32, 0.02, 'crate-grip'), plasticDarkMat));
  grip.position.set(0.455, 0.10, 0);
  const gripBar = part(tub, 'grip-bar', new THREE.Mesh(rbox(0.04, 0.05, 0.28, 0.014, 'crate-grip-bar'), plasticMat));
  gripBar.position.set(0.475, 0.10, 0);

  // moulded hoverboard emblem on the lid
  const emblem = new THREE.Group();
  emblem.name = 'lid-emblem';
  emblem.position.set(0, 0.16, 0.02);
  lid.add(emblem);
  const deck = part(emblem, 'emblem-deck', new THREE.Mesh(rbox(0.40, 0.014, 0.075, 0.03, 'crate-emblem-deck'), plasticMat));
  deck.rotation.y = 0.22;
  for (const side of [-1, 1] as const) {
    const truck = part(emblem, 'emblem-truck', new THREE.Mesh(rbox(0.055, 0.012, 0.05, 0.018, 'crate-emblem-truck'), plasticMat));
    truck.position.set(side * 0.14, 0, side * -0.032);
  }

  // skid rail around the underside
  const skid = part(tub, 'base-skid', new THREE.Mesh(rbox(0.80, 0.03, 0.80, 0.02, 'crate-skid'), plasticDarkMat));
  skid.position.y = -0.285;

  const sockets = {
    lidHinge: socket(root, 'lidHinge', 0, 0.65, -0.46),
    groundContact: socket(root, 'groundContact', 0, 0, 0),
    carryHandle: socket(root, 'carryHandle', 0.48, 0.39, 0),
  };

  root.userData.sculptRuntime = {
    assetId: 'hoverboard-refill-crate',
    nodes: { root, tub, lid, emblem },
    sockets,
    collider: { type: 'box', halfExtents: [0.46, 0.43, 0.46], center: [0, 0.43, 0], isTrigger: true },
    materialSlots: { plastic: plasticMat, plasticDark: plasticDarkMat, cap: capMat, latch: latchMat, rust: rustMat },
    approximations: [
      'the rear face and left side wall are hidden; recess panels and corner caps are mirrored from the visible faces',
      'the lid hinge is not visible in the reference; a rear hinge line is assumed from the latch position',
      'the underside skid rail is inferred from the raised base edge (confidence 0.76)',
    ],
  };
  return root;
}
