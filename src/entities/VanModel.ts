import * as THREE from 'three';
import { Materials, geo } from '../render/Materials';

/**
 * Reference-matched high-roof delivery van, rebuilt from `assets/img2threejs/delivery-van.png`
 * through the img2threejs pipeline. Spec, detail inventory and per-material reference PBR
 * evidence live in `artifacts/img2threejs-batch3/delivery-van/`.
 *
 * GAMEPLAY obstacle (`OBSTACLES.van`), so the collision contract owns the dimensions, not the
 * reference: half-extents [1.0, 1.2, 2.35], centre 1.2, roof 2.46. The van's action is `lane`
 * — the player cannot jump it — so unlike the car there is no landing surface to hit exactly;
 * the roof still terminates at 2.46 so the silhouette agrees with the collision volume.
 *
 * Built the same way as CarModel and for the same reasons, including the failures that shaped
 * it: the body is ONE extruded side profile (a stacked cab + box reads as two objects), the
 * profile carries real wheel-arch notches (a flat sill swallows the wheels), applied trim is
 * seated INSIDE the flank plane (anything at or beyond it floats), and the wheels stand proud
 * of the flanks (otherwise the van is a slab on black slivers).
 *
 * The run heads toward +Z, so the player approaches from behind and looks at the REAR — the
 * face the single reference never shows. The rear is inferred and marked approximate.
 */

const ROOF_Y = 2.46;
const HALF_W = 1.0;
const HALF_L = 2.35;

/** Half-width of the painted flank: BODY_DEPTH / 2 + BODY_BEVEL. Trim seats inside this. */
const BODY_DEPTH = 1.70;
const BODY_BEVEL = 0.08;
const FLANK = BODY_DEPTH / 2 + BODY_BEVEL;

function part(parent: THREE.Object3D, name: string, mesh: THREE.Mesh) {
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function socket(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const node = new THREE.Object3D();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

/** Side profile in (z, y), extruded across the van and bevelled. +Z is the nose, y=0 the road. */
function bodyProfile(key: string, points: Array<[number, number]>, depth: number, bevel: number) {
  return geo(`van:${key}`, () => {
    const shape = new THREE.Shape();
    points.forEach(([z, y], index) => (index ? shape.lineTo(z, y) : shape.moveTo(z, y)));
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
      bevelSegments: 3, curveSegments: 6,
    });
    // rotateY(-90) sends the profile's +x (the nose) to world +Z. +90 mirrors the van
    // front-to-back and puts the bonnet at the tail.
    geometry.rotateY(-Math.PI / 2);
    geometry.center();
    return geometry;
  });
}

/** One van wheel: tyre, black steel rim, and the ring of hubcap vents the reference shows. */
function buildWheel(
  parent: THREE.Object3D,
  side: number,
  z: number,
  mats: { tyre: THREE.Material; steel: THREE.Material; hub: THREE.Material },
) {
  const wheel = new THREE.Group();
  wheel.name = 'wheel';
  wheel.position.set(side * 0.88, 0.38, z);
  wheel.rotation.z = Math.PI / 2;
  parent.add(wheel);
  // Rolling the wheel onto its axle maps local +Y onto world -X, so every outboard offset
  // is negated by `side`. Writing `side * offset` buries the rim inside the tyre.
  const outboard = -side;

  const tyre = part(wheel, 'tyre', new THREE.Mesh(
    geo('van:tyre', () => new THREE.TorusGeometry(0.285, 0.095, 10, 24)), mats.tyre));
  tyre.rotation.x = Math.PI / 2;
  part(wheel, 'tyre-tread', new THREE.Mesh(
    geo('van:tread', () => new THREE.CylinderGeometry(0.375, 0.375, 0.20, 24, 1, true)), mats.tyre));

  // The reference runs black STEEL wheels, not alloys: a flat dished face, a raised centre
  // cap and a ring of round vents. Reading them as alloys loses the commercial character.
  const dish = part(wheel, 'steel-dish', new THREE.Mesh(
    geo('van:dish', () => new THREE.CylinderGeometry(0.215, 0.215, 0.06, 20)), mats.steel));
  dish.position.y = outboard * 0.070;

  const cap = part(wheel, 'hub-cap', new THREE.Mesh(
    geo('van:hubCap', () => new THREE.CylinderGeometry(0.072, 0.072, 0.05, 14)), mats.hub));
  cap.position.y = outboard * 0.098;

  const ventGeo = geo('van:hubVent', () => new THREE.CylinderGeometry(0.028, 0.028, 0.07, 8));
  const vents = new THREE.InstancedMesh(ventGeo, mats.hub, 6);
  vents.name = 'hub-vent';
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    matrix.makeTranslation(Math.cos(a) * 0.135, outboard * 0.088, Math.sin(a) * 0.135);
    vents.setMatrixAt(i, matrix);
  }
  vents.instanceMatrix.needsUpdate = true;
  vents.castShadow = true;
  wheel.add(vents);

  return wheel;
}

export function createVanModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'delivery-van';

  const paintMat = Materials.solid(0xe9ebee, 'van-paint', { metalness: 0.42, roughness: 0.30 });
  const claddingMat = Materials.solid(0x4a4f55, 'van-cladding', { metalness: 0.25, roughness: 0.72 });
  const glassMat = Materials.solid(0x1c2024, 'van-glass', { metalness: 0.1, roughness: 0.07 });
  const trimMat = Materials.solid(0x24262a, 'van-darktrim', { metalness: 0.3, roughness: 0.68 });
  const chromeMat = Materials.solid(0xb9bec6, 'van-chrome', { metalness: 1.0, roughness: 0.14 });
  const lampMat = Materials.emissive(0xfff2d4, 'van-lamp', 1.4);
  const tailMat = Materials.emissive(0xd63a2c, 'van-taillamp', 1.1);
  const tyreMat = Materials.solid(0x17181a, 'van-tyre', { metalness: 0, roughness: 0.93 });
  const steelMat = Materials.solid(0x2a2c30, 'van-steel-wheel', { metalness: 0.62, roughness: 0.44 });

  // -- body: ONE profile. The cab and the cargo box are a single continuous surface in the
  // reference — the roof runs unbroken from the screen header to the tail, and the flank is
  // one plane. Building them as two boxes reads as a cab towing a container.
  const shell = part(root, 'body-shell', new THREE.Mesh(bodyProfile('shell', [
    [2.20, 0.44],            // nose, above the valance. Held back from HALF_L so the grille,
    [2.20, 0.74],            // lamps and valance can sit PROUD of the shell face and still
    [2.16, 0.96],            // keep the whole van inside the 4.7 m collision length.
    [1.92, 1.07],            // short bonnet — the cab is forward-control
    [1.74, 1.15],            // cowl, base of the screen
    [1.08, 2.12],            // screen top — a very steep rake
    [0.86, 2.32],            // roof leading edge
    [-2.18, 2.38],           // long flat roof; the bevel lifts this to ROOF_Y
    [-2.30, 2.18],           // rear roof corner
    [-2.30, 0.42],           // vertical tail — the tall door face
    // Underside, running nose-ward, with the two wheel arches cut in.
    [-2.22, 0.30],
    [-1.98, 0.30],
    [-1.92, 0.74],           // rear arch, trailing edge
    [-1.52, 0.90],           // crown over the rear wheel
    [-1.12, 0.74],
    [-1.06, 0.30],
    [1.12, 0.30],            // sill between the axles
    [1.18, 0.74],            // front arch, trailing edge
    [1.58, 0.90],            // crown over the front wheel
    [1.98, 0.74],
    [2.00, 0.30],
    [2.20, 0.30],
  ], BODY_DEPTH, BODY_BEVEL), paintMat));
  shell.position.y = ROOF_Y - (2.38 + BODY_BEVEL) + 1.34;   // profile is centred by the builder

  // -- glazing. Seated along each panel's own normal by more than BODY_BEVEL, or the bevelled
  // paint surface closes over it and the glass renders as nothing.
  const greenhouse = new THREE.Group();
  greenhouse.name = 'greenhouse';
  root.add(greenhouse);

  // Screen spans the profile's rake segment, cowl [1.74, 1.15] to header [1.08, 2.12]:
  // length 1.17 along the rake, midpoint (1.41, 1.635), rake angle atan(0.66/0.97).
  const screenRake = Math.atan2(0.66, 0.97);
  const windscreen = part(greenhouse, 'windscreen', new THREE.Mesh(
    geo('van:windscreen', () => new THREE.BoxGeometry(1.60, 1.17, 0.05)), glassMat));
  windscreen.position.set(
    0,
    1.635 + Math.cos(screenRake) * 0.095,
    1.41 + Math.sin(screenRake) * 0.095,
  );
  windscreen.rotation.x = -(Math.PI / 2 - screenRake);

  for (const side of [-1, 1] as const) {
    const door = part(greenhouse, 'cab-window', new THREE.Mesh(
      geo('van:cabWindow', () => new THREE.BoxGeometry(0.05, 0.62, 0.86)), glassMat));
    door.position.set(side * (FLANK - 0.012), 1.62, 0.72);
  }

  // -- two-tone cladding: the reference's whole lower body is dark grey moulded plastic, and
  // it is the van's strongest colour cue after the white box.
  const valance = part(root, 'front-valance', new THREE.Mesh(
    geo('van:valance', () => new THREE.BoxGeometry(1.76, 0.62, 0.46)), claddingMat));
  valance.position.set(0, 0.42, HALF_L - 0.23);

  const rearValance = part(root, 'rear-valance', new THREE.Mesh(
    geo('van:rearValance', () => new THREE.BoxGeometry(1.72, 0.50, 0.32)), claddingMat));
  rearValance.position.set(0, 0.40, -HALF_L + 0.14);

  for (const side of [-1, 1] as const) {
    const rocker = part(root, 'side-cladding', new THREE.Mesh(
      geo('van:rocker', () => new THREE.BoxGeometry(0.05, 0.20, 3.30)), claddingMat));
    rocker.position.set(side * (FLANK - 0.012), 0.56, -0.10);

    // The arches are clad too — a dark lip following each wheel opening.
    for (const z of [1.58, -1.52]) {
      const arch = part(root, 'arch-cladding', new THREE.Mesh(
        geo('van:archClad', () => new THREE.BoxGeometry(0.05, 0.16, 0.94)), claddingMat));
      arch.position.set(side * (FLANK - 0.010), 0.86, z);
    }
  }

  // -- commercial front: slatted grille, swept lamps, fog pods
  const grille = part(root, 'grille', new THREE.Mesh(
    geo('van:grille', () => new THREE.BoxGeometry(1.18, 0.30, 0.07)), trimMat));
  grille.position.set(0, 0.94, HALF_L - 0.01);

  const slatGeo = geo('van:grilleSlat', () => new THREE.BoxGeometry(1.10, 0.035, 0.05));
  const slats = new THREE.InstancedMesh(slatGeo, chromeMat, 4);
  slats.name = 'grille-slat';
  const slatMatrix = new THREE.Matrix4();
  for (let i = 0; i < 4; i++) {
    slatMatrix.makeTranslation(0, 0.83 + i * 0.072, HALF_L + 0.02);
    slats.setMatrixAt(i, slatMatrix);
  }
  slats.instanceMatrix.needsUpdate = true;
  root.add(slats);

  for (const side of [-1, 1] as const) {
    // Swept back into the wing, not a round lamp — this is what makes the front read as a
    // commercial vehicle rather than a scaled-up car.
    const lamp = part(root, 'headlamp', new THREE.Mesh(
      geo('van:headlamp', () => new THREE.BoxGeometry(0.46, 0.20, 0.24)), lampMat));
    lamp.position.set(side * 0.60, 1.10, HALF_L - 0.07);

    const fog = part(root, 'fog-lamp', new THREE.Mesh(
      geo('van:fogLamp', () => new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12)), lampMat));
    fog.position.set(side * 0.62, 0.44, HALF_L + 0.01);
    fog.rotation.x = Math.PI / 2;

    // Mirrors on arms, standing off the A-pillar — a signature of the reference's front.
    const arm = part(root, 'mirror-arm', new THREE.Mesh(
      geo('van:mirrorArm', () => new THREE.BoxGeometry(0.14, 0.05, 0.05)), trimMat));
    arm.position.set(side * (FLANK + 0.02), 1.86, 1.30);
    const mirror = part(root, 'door-mirror', new THREE.Mesh(
      geo('van:mirror', () => new THREE.BoxGeometry(0.07, 0.30, 0.15)), trimMat));
    mirror.position.set(side * (FLANK + 0.055), 1.74, 1.30);
  }

  // -- rear (INFERRED — the face the player actually runs toward)
  for (const side of [-1, 1] as const) {
    const tail = part(root, 'tail-lamp', new THREE.Mesh(
      geo('van:tailLamp', () => new THREE.BoxGeometry(0.16, 0.62, 0.06)), tailMat));
    tail.position.set(side * 0.80, 1.28, -HALF_L + 0.02);
  }

  const doorSplit = part(root, 'rear-door-split', new THREE.Mesh(
    geo('van:doorSplit', () => new THREE.BoxGeometry(0.02, 1.66, 0.02)), trimMat));
  doorSplit.position.set(0, 1.30, -HALF_L + 0.02);

  for (const side of [-1, 1] as const) {
    const handle = part(root, 'rear-handle', new THREE.Mesh(
      geo('van:rearHandle', () => new THREE.BoxGeometry(0.14, 0.05, 0.05)), trimMat));
    handle.position.set(side * 0.22, 1.12, -HALF_L + 0.03);
  }

  // -- flank relief: the sliding-door track and the panel seams that break up the big box
  for (const side of [-1, 1] as const) {
    const track = part(root, 'slider-track', new THREE.Mesh(
      geo('van:sliderTrack', () => new THREE.BoxGeometry(0.03, 0.05, 1.30)), chromeMat));
    track.position.set(side * FLANK, 1.06, -0.28);

    for (const z of [0.30, -0.98]) {
      const seam = part(root, 'panel-seam', new THREE.Mesh(
        geo('van:seam', () => new THREE.BoxGeometry(0.012, 1.30, 0.012)), trimMat));
      seam.position.set(side * FLANK, 1.44, z);
    }

    const handle = part(root, 'door-handle', new THREE.Mesh(
      geo('van:handle', () => new THREE.BoxGeometry(0.04, 0.06, 0.16)), trimMat));
    handle.position.set(side * (FLANK + 0.008), 1.20, 0.44);
  }

  // -- wheels
  const wheelMats = { tyre: tyreMat, steel: steelMat, hub: steelMat };
  buildWheel(root, -1, 1.58, wheelMats);
  buildWheel(root, 1, 1.58, wheelMats);
  buildWheel(root, -1, -1.52, wheelMats);
  buildWheel(root, 1, -1.52, wheelMats);

  const sockets = {
    roofCentre: socket(root, 'roofCentre', 0, ROOF_Y, 0),
    headlampLeft: socket(root, 'headlampLeft', -0.60, 1.10, HALF_L),
    headlampRight: socket(root, 'headlampRight', 0.60, 1.10, HALF_L),
  };

  root.userData.sculptRuntime = {
    assetId: 'delivery-van',
    nodes: { root, shell, greenhouse, grille, valance, rearValance },
    sockets,
    collider: { type: 'box', halfExtents: [HALF_W, 1.2, HALF_L], centerY: 1.2, roofY: ROOF_Y },
    materialSlots: {
      paint: { metalness: 0.42, roughness: 0.30 },
      cladding: { metalness: 0.25, roughness: 0.72 },
      glass: { metalness: 0.1, roughness: 0.07 },
      chrome: { metalness: 1.0, roughness: 0.14 },
      tyre: { metalness: 0, roughness: 0.93 },
      steel: { metalness: 0.62, roughness: 0.44 },
      lamp: { emissiveIntensity: 1.4 },
    },
    approximations: [
      'the rear face is entirely INFERRED: the reference is a front three-quarter view and ' +
        'never shows the tail. Door split, handles and lamp shape are plausible for this ' +
        'vehicle class, not observed.',
      'the far (driver) flank is mirrored from the near flank; the reference shows only the ' +
        'passenger side.',
      'the underbody and wheel-arch interiors are not modelled — the arches are notches in an ' +
        'extruded profile, so they have no inner surface.',
      'body proportions follow the OBSTACLES.van collision contract (2.0 x 2.4 x 4.7), not ' +
        'the reference vehicle, which is proportionally longer.',
    ],
  };

  return root;
}
