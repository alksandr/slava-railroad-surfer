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
