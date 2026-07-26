import * as THREE from 'three';
import { Materials, geo } from '../render/Materials';

/**
 * Reference-matched city car, rebuilt from `assets/img2threejs/city-car.png` through the
 * img2threejs pipeline. Spec, detail inventory and per-material reference PBR evidence live
 * in `artifacts/img2threejs-batch3/city-car/`.
 *
 * This is a GAMEPLAY obstacle (`OBSTACLES.car`), so the collision contract owns the
 * dimensions, not the reference: half-extents [0.95, 0.78, 2.05], centre 0.82, and a
 * landable roof at 1.78 that `computeSupport` puts the player on. The model is built with
 * its wheels on y=0 and its roof crown at 1.78 so a landing reads correctly.
 *
 * Orientation note worth knowing: the run heads toward +Z, so the player approaches this
 * car from behind and spends the whole encounter looking at its REAR — the one face the
 * single reference image never shows. The rear is therefore inferred, and deliberately
 * given as much attention as the photographed front.
 */

const ROOF_Y = 1.78;
const HALF_W = 0.95;
const HALF_L = 2.05;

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

/**
 * Builds the body from its SIDE PROFILE, extruded across the car and bevelled.
 *
 * A lofted section was the first attempt and it fought back: parametrising each station as
 * a superellipse pinches the section in near its top, so the cabin ends up far narrower
 * than the beltline and any glass placed at window height floats outside the body as a fin.
 * The silhouette — nose, bonnet, screen rake, roof, rear screen, tail — is exactly what the
 * profile curve expresses directly, and the bevel rounds the flanks into shoulders.
 *
 * Profile is authored in (z, y): +Z is the nose, y=0 is the track.
 */
function bodyProfile(key: string, points: Array<[number, number]>, depth: number, bevel: number) {
  return geo(`car:${key}`, () => {
    const shape = new THREE.Shape();
    points.forEach(([z, y], index) => (index ? shape.lineTo(z, y) : shape.moveTo(z, y)));
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 6,
    });
    // Author in (z, y), then stand it up. rotateY(-90) sends the profile's +x (the nose)
    // to world +Z and the extrude depth to world X. Using +90 instead mirrors the car
    // front-to-back, which puts the bonnet at the tail and hides the whole front face.
    geometry.rotateY(-Math.PI / 2);
    geometry.center();
    return geometry;
  });
}

/** One road wheel: tyre torus, machined alloy face, five spokes and a brake caliper. */
function buildWheel(
  parent: THREE.Object3D,
  side: number,
  z: number,
  mats: { tyre: THREE.Material; alloy: THREE.Material; caliper: THREE.Material },
) {
  const wheel = new THREE.Group();
  wheel.name = 'wheel';
  // The wheel is rolled onto its axle by rotating +90 about Z, which maps the group's local
  // +Y onto world -X. Every outboard offset below is therefore NEGATED by `side`: writing
  // `side * offset` pushed both alloy faces toward the car's centreline, where the tyre hid
  // them from every camera outside the car.
  wheel.position.set(side * 0.86, 0.31, z);
  wheel.rotation.z = Math.PI / 2;
  const outboard = -side;
  parent.add(wheel);

  const tyre = part(wheel, 'tyre', new THREE.Mesh(
    geo('car:tyre', () => new THREE.TorusGeometry(0.235, 0.085, 10, 24)), mats.tyre));
  tyre.rotation.x = Math.PI / 2;
  part(wheel, 'tyre-tread', new THREE.Mesh(
    geo('car:tread', () => new THREE.CylinderGeometry(0.31, 0.31, 0.17, 24, 1, true)), mats.tyre));

  const face = part(wheel, 'alloy-face', new THREE.Mesh(
    geo('car:alloy', () => new THREE.CylinderGeometry(0.185, 0.185, 0.06, 20)), mats.alloy));
  face.position.y = outboard * 0.055;

  const spokeGeo = geo('car:spoke', () => new THREE.BoxGeometry(0.055, 0.05, 0.15));
  const spokes = new THREE.InstancedMesh(spokeGeo, mats.alloy, 5);
  spokes.name = 'alloy-spoke';
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    matrix.compose(
      new THREE.Vector3(Math.cos(a) * 0.105, outboard * 0.06, Math.sin(a) * 0.105),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    spokes.setMatrixAt(i, matrix);
  }
  spokes.instanceMatrix.needsUpdate = true;
  spokes.castShadow = true;
  wheel.add(spokes);

  const caliper = part(wheel, 'brake-caliper', new THREE.Mesh(
    geo('car:caliper', () => new THREE.BoxGeometry(0.05, 0.09, 0.11)), mats.caliper));
  caliper.position.set(-0.13, outboard * 0.02, 0.02);
  return wheel;
}

export function createCarModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'city-car';

  const paintMat = Materials.solid(0xb22622, 'car-paint', { metalness: 0.55, roughness: 0.22 });
  const glassMat = Materials.solid(0x1e2226, 'car-glass', { metalness: 0.1, roughness: 0.06 });
  const chromeMat = Materials.solid(0xc4c8ce, 'car-chrome', { metalness: 1.0, roughness: 0.08 });
  const meshMat = Materials.solid(0x1a1a1c, 'car-mesh', { metalness: 0.35, roughness: 0.62 });
  const lampMat = Materials.emissive(0xfff4d6, 'car-lamp', 1.4);
  const tailMat = Materials.emissive(0xd8362c, 'car-taillamp', 1.1);
  const tyreMat = Materials.solid(0x18181a, 'car-tyre', { metalness: 0, roughness: 0.92 });
  const alloyMat = Materials.solid(0xa8acb2, 'car-alloy', { metalness: 0.92, roughness: 0.26 });
  const caliperMat = Materials.solid(0x8c2018, 'car-caliper', { metalness: 0.4, roughness: 0.5 });
  const darkTrimMat = Materials.solid(0x1b1c1e, 'car-darktrim', { metalness: 0.3, roughness: 0.7 });

  // -- body: ONE lofted volume whose profile already contains the cabin. Building the
  // greenhouse as a separate volume stacked on a slab reads as a canopy on a pickup; a car
  // silhouette is a single continuous surface that rises into the roof and falls at both
  // ends. Glass is then inset into that surface as panels, not modelled as its own box.
  // Narrower than the collision box on purpose: the wheels have to stand PROUD of the
  // flanks or the car reads as a slab. At depth 1.72 the bevelled half-width was 0.94 and
  // the tread's outer face 0.925, so every wheel sat inside the body and rendered as a
  // black sliver under the sill. 1.62 puts the flank at 0.89 against a 0.945 tread.
  const BODY_DEPTH = 1.62;
  const BODY_BEVEL = 0.08;
  const shell = part(root, 'body-shell', new THREE.Mesh(bodyProfile('shell', [
    [1.88, 0.34],            // nose, low
    [1.88, 0.80],            // nose top
    [1.80, 1.00],            // over the headlamps
    [1.24, 1.09],            // bonnet
    [0.94, 1.14],            // cowl, base of the screen
    [0.40, 1.64],            // screen top — a steep rake
    [-0.90, 1.70],           // roof; the bevel lifts this to ROOF_Y
    [-1.44, 1.46],           // rear screen base
    [-1.82, 1.16],           // tail shoulder
    [-1.88, 0.96],
    [-1.88, 0.42],           // tail, low
    // Underside, running nose-ward. The two notches are the wheel arches: without them the
    // sill line crosses y=0.30 straight over wheels whose crowns reach 0.62, burying them.
    // The bevel eats 0.08 off every edge, so each crown is authored 0.08 higher than the
    // clearance it needs to end up with.
    [-1.78, 0.30],
    [-1.74, 0.66],           // rear arch, trailing edge
    [-1.32, 0.80],           // crown over the rear wheel
    [-0.90, 0.66],
    [-0.86, 0.30],           // back down to the rocker
    [0.82, 0.30],            // sill between the axles
    [0.86, 0.66],            // front arch, trailing edge
    [1.28, 0.80],            // crown over the front wheel
    [1.70, 0.66],
    [1.74, 0.30],
  ], BODY_DEPTH, BODY_BEVEL), paintMat));
  shell.position.y = 1.00;   // profile is centred by the builder; lift it back onto y=0

  // -- glazing: thin panels inset into the cabin surface. Grouped so the spec's
  // `greenhouse` component stays addressable as one thing.
  const greenhouse = new THREE.Group();
  greenhouse.name = 'greenhouse';
  root.add(greenhouse);

  // The screen spans exactly the profile's rake segment, cowl [0.94, 1.14] to roof start
  // [0.40, 1.64] — length 0.735 along the rake, midpoint (0.67, 1.39). Sized at 0.86 it ran
  // to z=1.04 and overhung the bonnet, reading as a plate laid on the nose.
  const windscreen = part(greenhouse, 'windscreen', new THREE.Mesh(
    geo('car:windscreen', () => new THREE.BoxGeometry(1.42, 0.735, 0.04)), glassMat));
  // Seated along the screen's own rake normal (0, sin 0.824, cos 0.824). BODY_BEVEL pushes
  // the shell surface 0.08 proud of the nominal profile line, so glass placed on that line
  // ends up under the paint; 0.092 clears the bevel without floating off the body.
  windscreen.position.set(0, 1.39 + 0.733 * 0.092, 0.67 + 0.680 * 0.092);
  windscreen.rotation.x = -0.824;

  const rearScreen = part(greenhouse, 'rear-screen', new THREE.Mesh(
    geo('car:rearScreen', () => new THREE.BoxGeometry(1.48, 0.68, 0.05)), glassMat));
  rearScreen.position.set(0, 1.635, -1.194);
  rearScreen.rotation.x = -2.00;

  for (const side of [-1, 1] as const) {
    // Kept clear of the A-pillar: at 0.42 tall and 0.86 long this panel reached y=1.61 and
    // z=0.59, where the cabin rake has already fallen to 1.587, so its front corner stood
    // proud of the paint as a glass fin.
    const front = part(greenhouse, 'side-window', new THREE.Mesh(
      geo('car:sideWindowF', () => new THREE.BoxGeometry(0.05, 0.36, 0.78)), glassMat));
    front.position.set(side * 0.878, 1.35, 0.10);
    const rear = part(greenhouse, 'side-window', new THREE.Mesh(
      geo('car:sideWindowR', () => new THREE.BoxGeometry(0.05, 0.38, 0.66)), glassMat));
    rear.position.set(side * 0.878, 1.42, -0.74);
  }

  // -- front end (photographed): bumper, grille, twin round lamps, fog lamps
  const frontBumper = part(root, 'front-bumper', new THREE.Mesh(
    geo('car:frontBumper', () => new THREE.BoxGeometry(1.72, 0.50, 0.30)), paintMat));
  frontBumper.position.set(0, 0.52, HALF_L - 0.17);

  const grille = part(root, 'grille', new THREE.Mesh(
    geo('car:grille', () => new THREE.BoxGeometry(0.86, 0.20, 0.08)), meshMat));
  grille.position.set(0, 0.74, HALF_L - 0.06);
  const grilleSurround = new THREE.Group();
  grilleSurround.name = 'grille-surround';
  grilleSurround.position.set(0, 0.74, HALF_L - 0.05);
  root.add(grilleSurround);
  for (const [w, h, x, y] of [[0.94, 0.035, 0, 0.115], [0.94, 0.035, 0, -0.115],
                              [0.035, 0.27, -0.47, 0], [0.035, 0.27, 0.47, 0]] as const) {
    const bar = part(grilleSurround, 'grille-bar', new THREE.Mesh(
      geo(`car:grilleBar:${w}:${h}`, () => new THREE.BoxGeometry(w, h, 0.05)), chromeMat));
    bar.position.set(x, y, 0);
  }

  const cellGeo = geo('car:grilleCell', () => new THREE.BoxGeometry(0.035, 0.035, 0.03));
  const cells = new THREE.InstancedMesh(cellGeo, meshMat, 4 * 18);
  cells.name = 'grille-cell';
  const cellMatrix = new THREE.Matrix4();
  let cellIndex = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 18; col++) {
      cellMatrix.makeTranslation(-0.4 + col * 0.047, 0.68 + row * 0.045, HALF_L - 0.04);
      cellMatrix.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4));
      cells.setMatrixAt(cellIndex++, cellMatrix);
    }
  }
  cells.instanceMatrix.needsUpdate = true;
  root.add(cells);

  const lowerIntake = part(root, 'lower-intake', new THREE.Mesh(
    geo('car:lowerIntake', () => new THREE.BoxGeometry(0.96, 0.17, 0.06)), meshMat));
  lowerIntake.position.set(0, 0.44, HALF_L - 0.06);

  for (const side of [-1, 1] as const) {
    const lamp = part(root, 'headlamp', new THREE.Mesh(
      geo('car:headlamp', () => new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)), lampMat));
    lamp.position.set(side * 0.62, 0.86, HALF_L - 0.13);
    lamp.rotation.x = Math.PI / 2;
    lamp.scale.set(1, 1, 0.72);

    const bezel = part(root, 'lamp-bezel', new THREE.Mesh(
      geo('car:lampBezel', () => new THREE.TorusGeometry(0.155, 0.02, 8, 20)), chromeMat));
    bezel.position.set(side * 0.62, 0.86, HALF_L - 0.12);
    bezel.scale.set(1, 0.9, 1);

    const fog = part(root, 'fog-lamp', new THREE.Mesh(
      geo('car:fogLamp', () => new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12)), lampMat));
    fog.position.set(side * 0.58, 0.44, HALF_L - 0.06);
    fog.rotation.x = Math.PI / 2;
  }

  // -- rear end (INFERRED — this is the face the player actually looks at)
  const rearBumper = part(root, 'rear-bumper', new THREE.Mesh(
    geo('car:rearBumper', () => new THREE.BoxGeometry(1.68, 0.46, 0.26)), paintMat));
  rearBumper.position.set(0, 0.54, -HALF_L + 0.15);

  for (const side of [-1, 1] as const) {
    const tail = part(root, 'tail-lamp', new THREE.Mesh(
      geo('car:tailLamp', () => new THREE.BoxGeometry(0.34, 0.20, 0.07)), tailMat));
    tail.position.set(side * 0.60, 0.98, -HALF_L + 0.05);

    const reflector = part(root, 'rear-reflector', new THREE.Mesh(
      geo('car:reflector', () => new THREE.BoxGeometry(0.14, 0.05, 0.03)), tailMat));
    reflector.position.set(side * 0.62, 0.46, -HALF_L + 0.03);
  }

  const plateRecess = part(root, 'plate-recess', new THREE.Mesh(
    geo('car:plate', () => new THREE.BoxGeometry(0.44, 0.14, 0.03)), darkTrimMat));
  plateRecess.position.set(0, 0.66, -HALF_L + 0.03);

  // -- flank detail: rocker skirt, shoulder crease, door shut lines, handles, mirrors
  // Applied detail rides the flank at 0.89 (BODY_DEPTH/2 + BODY_BEVEL). Each part is seated
  // so its inboard face is INSIDE that plane and only its proud face shows; anything placed
  // at or beyond 0.89 becomes a slab hanging in space next to the car.
  const FLANK = 0.89;
  for (const side of [-1, 1] as const) {
    const skirt = part(root, 'rocker-skirt', new THREE.Mesh(
      geo('car:skirt', () => new THREE.BoxGeometry(0.06, 0.13, 2.30)), paintMat));
    skirt.position.set(side * (FLANK - 0.015), 0.34, -0.05);

    const crease = part(root, 'shoulder-crease', new THREE.Mesh(
      geo('car:crease', () => new THREE.BoxGeometry(0.03, 0.035, 3.10)), paintMat));
    crease.position.set(side * (FLANK - 0.005), 0.94, -0.10);

    for (const z of [0.62, -0.52]) {
      const shut = part(root, 'door-shut-line', new THREE.Mesh(
        geo('car:shutLine', () => new THREE.BoxGeometry(0.012, 0.66, 0.012)), darkTrimMat));
      shut.position.set(side * FLANK, 0.80, z);

      const handle = part(root, 'door-handle', new THREE.Mesh(
        geo('car:handle', () => new THREE.BoxGeometry(0.04, 0.045, 0.16)), chromeMat));
      handle.position.set(side * (FLANK + 0.008), 1.02, z - 0.28);
    }

    const windowBead = part(root, 'window-bead', new THREE.Mesh(
      geo('car:bead', () => new THREE.BoxGeometry(0.02, 0.022, 1.90)), chromeMat));
    windowBead.position.set(side * FLANK, 1.18, -0.28);

    const pillar = part(root, 'b-pillar', new THREE.Mesh(
      geo('car:pillar', () => new THREE.BoxGeometry(0.03, 0.52, 0.10)), darkTrimMat));
    pillar.position.set(side * (FLANK - 0.004), 1.42, -0.32);

    // The mirror hangs off the A-pillar at window-base height. At y=1.22/z=0.86 it sat
    // ABOVE the cowl (the profile tops out near 1.21 there) and floated over the bonnet.
    const mirrorArm = part(root, 'mirror-arm', new THREE.Mesh(
      geo('car:mirrorArm', () => new THREE.BoxGeometry(0.06, 0.05, 0.06)), darkTrimMat));
    mirrorArm.position.set(side * (FLANK - 0.02), 1.06, 0.70);
    const mirror = part(root, 'door-mirror', new THREE.Mesh(
      geo('car:mirror', () => new THREE.BoxGeometry(0.08, 0.10, 0.16)), paintMat));
    mirror.position.set(side * (FLANK + 0.015), 1.06, 0.70);
  }

  // -- wheels
  const wheelMats = { tyre: tyreMat, alloy: alloyMat, caliper: caliperMat };
  buildWheel(root, -1, 1.28, wheelMats);
  buildWheel(root, 1, 1.28, wheelMats);
  buildWheel(root, -1, -1.32, wheelMats);
  buildWheel(root, 1, -1.32, wheelMats);

  const sockets = {
    roofLanding: socket(root, 'roofLanding', 0, ROOF_Y, 0),
    headlampLeft: socket(root, 'headlampLeft', -0.62, 0.86, HALF_L),
    headlampRight: socket(root, 'headlampRight', 0.62, 0.86, HALF_L),
  };

  root.userData.sculptRuntime = {
    assetId: 'city-car',
    nodes: { root, shell, greenhouse, grille, frontBumper, rearBumper },
    sockets,
    collider: {
      type: 'box',
      halfExtents: [HALF_W, 0.78, HALF_L],
      center: [0, 0.82, 0],
      roofY: ROOF_Y,
    },
    materialSlots: {
      paint: paintMat, glass: glassMat, chrome: chromeMat, mesh: meshMat,
      lamp: lampMat, tail: tailMat, tyre: tyreMat, alloy: alloyMat,
    },
    approximations: [
      'the entire rear — tailgate, tail lamps, rear bumper, plate recess — is hidden in the single reference and is inferred; it is also the face the player sees for the whole encounter',
      'the cabin interior is not modelled; the glazed volume is opaque from outside',
      'the underbody, exhaust and suspension are not visible in the reference and are not modelled',
      'dimensions follow OBSTACLES.car (half [0.95, 0.78, 2.05], roof 1.78) rather than the reference proportions, so the car is shorter and taller than the photographed hatchback',
    ],
  };
  return root;
}
