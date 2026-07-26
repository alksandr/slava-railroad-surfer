import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';
import { assertFrontmost, bounds, named, stubCanvas, vec } from './helpers.mjs';

stubCanvas();
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
test.after(async () => server.close());

const carModule = () => server.ssrLoadModule('/src/entities/CarModel.ts');
const obstacles = () => server.ssrLoadModule('/src/entities/Obstacles.ts');

test('the car obstacle contract is unchanged', async () => {
  // This is the regression guard that matters most: the reference work may replace the
  // car's geometry, but collision, the solvability checker and the roof-landing code all
  // read these numbers. If they move, gameplay changes.
  const { OBSTACLES } = await obstacles();
  const car = OBSTACLES.car;
  assert.deepEqual(car.half, [0.95, 0.78, 2.05]);
  assert.equal(car.centerY, 0.82);
  assert.equal(car.roof, 1.78);
  assert.equal(car.action, 'jumpOrLane');
  assert.equal(car.breakable, false);
});

test('car builds the reference-matched hierarchy', async () => {
  const { createCarModel } = await carModule();
  const car = createCarModel();
  const runtime = car.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'city-car');
  // critical target: car-silhouette
  assert.equal(named(car, 'body-shell').length, 1);
  assert.equal(named(car, 'greenhouse').length, 1);
  // critical target: front-face
  assert.equal(named(car, 'grille').length, 1);
  assert.equal(named(car, 'headlamp').length, 2);
  assert.equal(named(car, 'front-bumper').length, 1);
  // the rear is what the player actually sees, and it is entirely inferred
  assert.equal(named(car, 'tail-lamp').length, 2);
  assert.equal(named(car, 'rear-bumper').length, 1);
  // important target: wheel-detail
  assert.equal(named(car, 'wheel').length, 4);
  assert.ok(named(car, 'alloy-face').length >= 4, 'each wheel needs a spoked alloy face');

  assert.ok(runtime.approximations.some((note) => /rear/i.test(note)),
    'the inferred rear must be declared as an approximation');
});

test('car matches the collision box it has to live inside', async () => {
  const [{ createCarModel }, { OBSTACLES }] = await Promise.all([carModule(), obstacles()]);
  const car = createCarModel();
  const { size, min, max } = await bounds(car);
  const [hx, , hz] = OBSTACLES.car.half;

  assert.ok(Math.abs(min.y) < 0.03, `car should sit on the track at y=0, got ${min.y}`);
  assert.ok(size.x <= hx * 2 + 0.12, `car width ${size.x} exceeds the collision box ${hx * 2}`);
  assert.ok(size.z <= hz * 2 + 0.15, `car length ${size.z} exceeds the collision box ${hz * 2}`);
  // The player lands on OBSTACLES.car.roof, so the visual roof has to be there or the
  // landing reads as floating / sunk.
  assert.ok(Math.abs(max.y - OBSTACLES.car.roof) < 0.10,
    `visual roof ${max.y.toFixed(3)} should sit at the landing height ${OBSTACLES.car.roof}`);

  const runtime = car.userData.sculptRuntime;
  assert.deepEqual(runtime.collider.halfExtents, OBSTACLES.car.half);
  assert.equal(runtime.collider.roofY, OBSTACLES.car.roof);
});

test('car front and rear features are visible from the directions that matter', async () => {
  const { createCarModel } = await carModule();
  const car = createCarModel();

  // Front face: the reference view.
  await assertFrontmost(car, 'grille', await vec(0, 0.1, 1), 'radiator grille');
  await assertFrontmost(car, 'headlamp', await vec(0, 0.1, 1), 'headlamp');
  // Rear face: what the player sees while running toward it.
  await assertFrontmost(car, 'tail-lamp', await vec(0, 0.1, -1), 'tail lamp');
  // Roof: what the player sees when they jump on it — the body surface, not glass.
  await assertFrontmost(car, 'body-shell', await vec(0.2, 1, 0.15), 'roof surface from above');
  // Windscreen has to read as glazing from the front three-quarter.
  await assertFrontmost(car, 'windscreen', await vec(0.25, 0.55, 1), 'windscreen');
});

test('car wheels read as wheels from the side, not as slivers under a skirt', async () => {
  const { createCarModel } = await carModule();
  const car = createCarModel();

  // The stance is the car's strongest identity cue: the reference is dominated by four
  // big wheels with machined alloy faces. Counting nodes proved they were built, and they
  // still rendered as black slivers because the body was wider than the track and the
  // alloy faces were offset toward the car's centreline.
  const onSide = (name, side) => (model) =>
    named(model, name).find((node) => {
      node.updateMatrixWorld(true);
      return Math.sign(node.getWorldPosition(new node.position.constructor()).x) === side;
    });

  for (const side of [1, -1]) {
    const hand = side > 0 ? 'right' : 'left';
    await assertFrontmost(car, onSide('wheel', side), await vec(side, 0.05, 0), `${hand} wheel`);
    await assertFrontmost(car, onSide('alloy-face', side), await vec(side, 0.05, 0), `${hand} alloy face`);
  }
});

test('car flank trim sits on the body surface, not floating beside it', async () => {
  const [THREE, { createCarModel }] = await Promise.all([import('three'), carModule()]);
  const car = createCarModel();
  car.updateMatrixWorld(true);

  const shell = named(car, 'body-shell')[0];
  const shellBox = new THREE.Box3().setFromObject(shell);

  // Every applied detail is a separate box floating in space until something anchors it to
  // the shell. A part whose inboard face clears the shell surface renders as a detached
  // slab — which is exactly what the door mirror was doing above the cowl.
  for (const name of ['door-mirror', 'mirror-arm', 'door-handle', 'window-bead', 'b-pillar', 'rocker-skirt']) {
    for (const node of named(car, name)) {
      const box = new THREE.Box3().setFromObject(node);
      const inboard = Math.min(Math.abs(box.min.x), Math.abs(box.max.x));
      assert.ok(inboard <= shellBox.max.x,
        `${name} inboard face at |x|=${inboard.toFixed(3)} clears the shell half-width ` +
        `${shellBox.max.x.toFixed(3)} — it floats beside the body`);
      assert.ok(box.max.y <= shellBox.max.y + 0.02,
        `${name} top ${box.max.y.toFixed(3)} rises above the shell ${shellBox.max.y.toFixed(3)}`);
    }
  }
});

test('car glazing stays under the roofline instead of poking through it', async () => {
  const [THREE, { createCarModel }] = await Promise.all([import('three'), carModule()]);
  const car = createCarModel();
  car.updateMatrixWorld(true);
  const shell = named(car, 'body-shell')[0];

  // Side glass is a flat panel laid on the flank. Where the cabin rake falls away toward the
  // A-pillar the shell drops below a panel sized for the tallest part of the cabin, and the
  // glass surfaces above the paint as a fin. The trim test can't catch this: it compares
  // against the shell's OVERALL top, and this panel is under that while still standing proud
  // of the shell at its own z.
  for (const window of named(car, 'side-window')) {
    const box = new THREE.Box3().setFromObject(window);
    for (const z of [box.min.z, (box.min.z + box.max.z) / 2, box.max.z]) {
      const x = Math.sign(box.max.x) * (Math.abs(box.max.x) - 0.05);
      const down = new THREE.Raycaster(new THREE.Vector3(x, 12, z), new THREE.Vector3(0, -1, 0));
      const hit = down.intersectObject(shell, true)[0];
      if (!hit) continue;   // past the tail, where there is no shell above to hide behind
      assert.ok(box.max.y <= hit.point.y + 0.005,
        `side glass top ${box.max.y.toFixed(3)} rises above the shell surface ` +
        `${hit.point.y.toFixed(3)} at z=${z.toFixed(2)} — it reads as a fin above the paint`);
    }
  }
});

test('car materials separate paint, glass, chrome and rubber', async () => {
  const { createCarModel } = await carModule();
  const slots = createCarModel().userData.sculptRuntime.materialSlots;
  for (const key of ['paint', 'glass', 'chrome', 'tyre', 'lamp']) {
    assert.ok(slots[key], `missing material slot ${key}`);
  }
  // critical target: paint-response — metallic clearcoat, not flat plastic
  assert.ok(slots.paint.metalness > 0.3, 'body paint should read as metallic basecoat');
  assert.ok(slots.paint.roughness < 0.4, 'body paint should hold a sharp highlight');
  // chrome is the material that forced the environment map into Stage.ts
  assert.ok(slots.chrome.metalness >= 0.9 && slots.chrome.roughness < 0.2, 'bright trim should be true chrome');
  assert.equal(slots.tyre.metalness, 0, 'tyre rubber must not be metallic');
});

test('the obstacle registry routes the car to the reference-matched model', async () => {
  const { OBSTACLES } = await obstacles();
  const built = OBSTACLES.car.build();
  assert.equal(built.userData.sculptRuntime?.assetId, 'city-car');
  assert.equal(named(built, 'grille').length, 1);
});

// --------------------------------------------------------------------- delivery van
const vanModule = () => server.ssrLoadModule('/src/entities/VanModel.ts');

test('the van obstacle contract is unchanged', async () => {
  const { OBSTACLES } = await obstacles();
  const van = OBSTACLES.van;
  assert.deepEqual(van.half, [1.0, 1.2, 2.35]);
  assert.equal(van.centerY, 1.2);
  assert.equal(van.roof, 2.46);
  assert.equal(van.action, 'lane');
  assert.equal(van.breakable, false);
});

test('van builds the reference-matched hierarchy', async () => {
  const { createVanModel } = await vanModule();
  const van = createVanModel();
  const runtime = van.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'delivery-van');
  // critical target: van-massing — one continuous shell, not a cab towing a box
  assert.equal(named(van, 'body-shell').length, 1);
  // critical target: two-tone-cladding
  assert.equal(named(van, 'front-valance').length, 1);
  assert.equal(named(van, 'side-cladding').length, 2);
  assert.equal(named(van, 'arch-cladding').length, 4);
  // critical target: commercial-front
  assert.equal(named(van, 'grille').length, 1);
  assert.equal(named(van, 'headlamp').length, 2);
  assert.equal(named(van, 'door-mirror').length, 2);
  // critical target: steel-wheels — steel dish + centre cap + vent ring, never alloys
  assert.equal(named(van, 'wheel').length, 4);
  assert.equal(named(van, 'steel-dish').length, 4);
  assert.equal(named(van, 'hub-vent')[0].count, 6);
  // important target: flank-relief
  assert.equal(named(van, 'slider-track').length, 2);
  assert.equal(named(van, 'panel-seam').length, 4);
  // the rear is what the player runs toward, and none of it is observed
  assert.equal(named(van, 'tail-lamp').length, 2);
  assert.ok(runtime.approximations.some((note) => /rear/i.test(note)),
    'the inferred rear must be declared as an approximation');
});

test('van matches the collision box it has to live inside', async () => {
  const [{ createVanModel }, { OBSTACLES }] = await Promise.all([vanModule(), obstacles()]);
  const van = createVanModel();
  const { size, min, max } = await bounds(van);
  const [hx, , hz] = OBSTACLES.van.half;

  assert.ok(Math.abs(min.y) < 0.03, `van should sit on the road at y=0, got ${min.y}`);
  assert.ok(size.x <= hx * 2 + 0.12, `van width ${size.x} exceeds the collision box ${hx * 2}`);
  assert.ok(size.z <= hz * 2 + 0.15, `van length ${size.z} exceeds the collision box ${hz * 2}`);
  assert.ok(Math.abs(max.y - OBSTACLES.van.roof) < 0.10,
    `visual roof ${max.y.toFixed(3)} should agree with the collision roof ${OBSTACLES.van.roof}`);

  const runtime = van.userData.sculptRuntime;
  assert.deepEqual(runtime.collider.halfExtents, OBSTACLES.van.half);
  assert.equal(runtime.collider.roofY, OBSTACLES.van.roof);
});

test('van wheels and front features are visible from the directions that matter', async () => {
  const { createVanModel } = await vanModule();
  const van = createVanModel();

  const onSide = (name, side) => (model) =>
    named(model, name).find((node) => {
      node.updateMatrixWorld(true);
      return Math.sign(node.getWorldPosition(new node.position.constructor()).x) === side;
    });

  await assertFrontmost(van, 'grille', await vec(0, 0.1, 1), 'van grille');
  await assertFrontmost(van, 'headlamp', await vec(0, 0.1, 1), 'van headlamp');
  await assertFrontmost(van, 'tail-lamp', await vec(0, 0.1, -1), 'van tail lamp');
  for (const side of [1, -1]) {
    const hand = side > 0 ? 'right' : 'left';
    await assertFrontmost(van, onSide('wheel', side), await vec(side, 0.05, 0), `${hand} van wheel`);
    await assertFrontmost(van, onSide('steel-dish', side), await vec(side, 0.05, 0), `${hand} steel wheel face`);
    await assertFrontmost(van, onSide('side-cladding', side), await vec(side, 0, 0), `${hand} rocker cladding`);
  }
});

test('van glazing and trim sit on the body, not floating beside it', async () => {
  const [THREE, { createVanModel }] = await Promise.all([import('three'), vanModule()]);
  const van = createVanModel();
  van.updateMatrixWorld(true);
  const shell = named(van, 'body-shell')[0];
  const shellBox = new THREE.Box3().setFromObject(shell);

  for (const name of ['slider-track', 'panel-seam', 'door-handle', 'side-cladding', 'arch-cladding']) {
    for (const node of named(van, name)) {
      const box = new THREE.Box3().setFromObject(node);
      const inboard = Math.min(Math.abs(box.min.x), Math.abs(box.max.x));
      assert.ok(inboard <= shellBox.max.x,
        `${name} inboard face at |x|=${inboard.toFixed(3)} clears the shell half-width ` +
        `${shellBox.max.x.toFixed(3)} — it floats beside the body`);
    }
  }

  for (const window of named(van, 'cab-window')) {
    const box = new THREE.Box3().setFromObject(window);
    for (const z of [box.min.z, (box.min.z + box.max.z) / 2, box.max.z]) {
      const x = Math.sign(box.max.x) * (Math.abs(box.max.x) - 0.05);
      const hit = new THREE.Raycaster(new THREE.Vector3(x, 12, z), new THREE.Vector3(0, -1, 0))
        .intersectObject(shell, true)[0];
      if (!hit) continue;
      assert.ok(box.max.y <= hit.point.y + 0.005,
        `cab glass top ${box.max.y.toFixed(3)} rises above the shell ${hit.point.y.toFixed(3)} at z=${z.toFixed(2)}`);
    }
  }
});

test('van materials keep paint, dark cladding, steel wheels and glass apart', async () => {
  const { createVanModel } = await vanModule();
  const slots = createVanModel().userData.sculptRuntime.materialSlots;
  for (const key of ['paint', 'cladding', 'glass', 'chrome', 'tyre', 'steel']) {
    assert.ok(slots[key], `missing material slot ${key}`);
  }
  // two-tone-cladding is a critical feature: moulded plastic must not read as painted metal
  assert.ok(slots.cladding.roughness > slots.paint.roughness + 0.2,
    'lower cladding should be visibly rougher than the body paint');
  assert.equal(slots.tyre.metalness, 0, 'tyre rubber must not be metallic');
  assert.ok(slots.steel.roughness > 0.3, 'steel wheels are not polished alloys');
});

test('the obstacle registry routes the van to the reference-matched model', async () => {
  const { OBSTACLES } = await obstacles();
  const built = OBSTACLES.van.build();
  assert.equal(built.userData.sculptRuntime?.assetId, 'delivery-van');
  assert.equal(named(built, 'steel-dish').length, 4);
});
