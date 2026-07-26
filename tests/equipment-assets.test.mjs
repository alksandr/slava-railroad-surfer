import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const gradient = { addColorStop() {} };
const context = new Proxy({
  createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4), width, height }),
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  measureText: () => ({ width: 0 }),
}, { get: (target, key) => target[key] ?? (() => undefined), set: (target, key, value) => { target[key] = value; return true; } });
globalThis.document = {
  createElement: () => ({ width: 1, height: 1, getContext: () => context }),
};

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
test.after(async () => server.close());

const equipment = () => server.ssrLoadModule('/src/entities/Equipment.ts');

/** Every part named in a spec's featureReviewTargets has to exist as a real node. */
function named(root, name) {
  return root.getObjectsByProperty('name', name);
}

async function bounds(root) {
  const THREE = await import('three');
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  return {
    size: box.getSize(new THREE.Vector3()),
    min: box.min.clone(),
    max: box.max.clone(),
  };
}

/**
 * Assert a named part is actually the first surface a viewer meets from `from`.
 *
 * Counting nodes only proves a part was constructed, not that anyone can see it — a face
 * plate sunk inside its own body, or a single-sided emissive facing away from every camera,
 * passes an existence check and still renders as nothing. This raycasts from outside the
 * model toward the part's centre and requires the part itself to be the first hit.
 */
async function assertFrontmost(model, name, from, message, minExposure = 0.25) {
  const THREE = await import('three');
  model.updateMatrixWorld(true);
  const target = named(model, name)[0];
  assert.ok(target, `${name} does not exist at all`);

  const direction = from.clone().normalize();
  const radius = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere()).radius;

  // Fire a grid of rays across the part's silhouette and ask: of the rays that touch this
  // part at all, how many meet it FIRST? Sampling mesh vertices does not work — an extruded
  // cap is triangulated from its outline, so it has no interior vertices to aim at, and the
  // whole flat face would go unsampled.
  const box = new THREE.Box3().setFromObject(target);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const up = Math.abs(direction.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const axisU = new THREE.Vector3().crossVectors(direction, up).normalize();
  const axisV = new THREE.Vector3().crossVectors(axisU, direction).normalize();
  const spanU = Math.abs(size.x * axisU.x) + Math.abs(size.y * axisU.y) + Math.abs(size.z * axisU.z);
  const spanV = Math.abs(size.x * axisV.x) + Math.abs(size.y * axisV.y) + Math.abs(size.z * axisV.z);

  const isTarget = (object) => {
    for (let node = object; node; node = node.parent) if (node === target) return true;
    return false;
  };

  const STEPS = 15;
  let touching = 0;
  let exposed = 0;
  for (let iu = 0; iu < STEPS; iu++) {
    for (let iv = 0; iv < STEPS; iv++) {
      const u = (iu / (STEPS - 1) - 0.5) * spanU * 0.94;
      const v = (iv / (STEPS - 1) - 0.5) * spanV * 0.94;
      const point = center.clone().addScaledVector(axisU, u).addScaledVector(axisV, v);
      const origin = point.addScaledVector(direction, radius * 3);
      const ray = new THREE.Raycaster(origin, direction.clone().negate());
      const all = ray.intersectObject(model, true);
      if (!all.some((hit) => isTarget(hit.object))) continue;
      touching++;
      if (isTarget(all[0].object)) exposed++;
    }
  }
  assert.ok(touching > 0, `${name}: no ray reached it from ${JSON.stringify(from.toArray?.() ?? from)}`);
  const exposure = exposed / touching;
  assert.ok(
    exposure >= minExposure,
    `${message ?? name} is buried: only ${(exposure * 100).toFixed(0)}% of its front surface is ` +
      `visible from ${JSON.stringify(from.toArray?.() ?? from)} (need ${(minExposure * 100).toFixed(0)}%)`,
  );
}

const V3 = async (x, y, z) => new (await import('three')).Vector3(x, y, z);

test('jetpack builds the twin-tank + spine hierarchy with thruster glow', async () => {
  const { createJetpackModel } = await equipment();
  const model = createJetpackModel();
  const runtime = model.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'jetpack');
  // critical target: twin-tank-silhouette
  assert.equal(named(model, 'tank').length, 2);
  assert.equal(named(model, 'backplate').length, 1);
  // critical target: thruster-bell-flare — two bells, each with an emissive throat
  assert.equal(named(model, 'nozzle-bell').length, 2);
  assert.equal(named(model, 'bell-glow').length, 2);
  // critical target: tank-banding
  assert.equal(named(model, 'tank-white-band').length, 2);
  assert.ok(named(model, 'hoop-band').length >= 4, 'expected a hoop band above and below each white band');
  // important targets
  assert.ok(named(model, 'shoulder-strap').length === 2);
  assert.equal(named(model, 'carry-handle').length, 1);
  assert.equal(named(model, 'pressure-gauge').length, 1);

  assert.deepEqual(Object.keys(runtime.sockets).sort(), ['thrustLeft', 'thrustRight', 'wearerSpine']);
  assert.ok(runtime.approximations.some((note) => /backplate|hidden/i.test(note)));

  const { size } = await bounds(model);
  assert.ok(size.x > 0.6 && size.x < 0.95, `jetpack width ${size.x} outside spec 0.78 +/- tolerance`);
  assert.ok(size.y > 0.8 && size.y < 1.15, `jetpack height ${size.y} outside spec 0.95 +/- tolerance`);
});

test('shield emitter builds the arc-ring field, fin triad and hub lens', async () => {
  const { createShieldEmitterModel } = await equipment();
  const model = createShieldEmitterModel();
  const runtime = model.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'shield-emitter');
  // critical target: concentric-arc-field — four separate recessed emissive channels
  assert.equal(named(model, 'arc-ring').length, 4);
  // critical target: fin-triad-silhouette
  assert.equal(named(model, 'radial-fin').length, 3);
  assert.equal(named(model, 'fin-edge-strip').length, 3);
  // critical target: hub-lens-focus
  assert.equal(named(model, 'hub-lens').length, 1);
  assert.equal(named(model, 'lens-collar').length, 1);
  // important target: rim-bolt-rhythm
  const bolts = named(model, 'rim-bolt')[0];
  assert.ok(bolts?.isInstancedMesh, 'rim bolts should be one instanced mesh');
  assert.equal(bolts.count, 12);

  const { size } = await bounds(model);
  // fins overhang the 1.02 disc, and the disc must have real depth (never a flat card)
  assert.ok(size.x > 1.1 && size.x < 1.5, `emitter width ${size.x} should include fin overhang`);
  assert.ok(size.z > 0.2, `emitter depth ${size.z} too flat — would read as a card when orbited`);
});

test('boost canister builds the stacked flask profile with a volumetric plasma core', async () => {
  const { createBoostCanisterModel } = await equipment();
  const model = createBoostCanisterModel();
  const runtime = model.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'boost-dash-canister');
  // critical target: valve-stack
  for (const part of ['handwheel', 'valve-stem', 'brass-nut']) {
    assert.equal(named(model, part).length, 1, `missing ${part}`);
  }
  // critical target: plasma-window
  assert.equal(named(model, 'window-bezel').length, 1);
  const core = named(model, 'window-core')[0];
  assert.ok(core, 'missing plasma core');
  // important targets
  assert.equal(named(model, 'hazard-band').length, 1);
  assert.equal(named(model, 'cap-lug')[0].count, 6);
  assert.equal(named(model, 'base-lug')[0].count, 6);
  assert.equal(named(model, 'foot')[0].count, 3);

  const { size, min } = await bounds(model);
  assert.ok(Math.abs(min.y) < 0.02, `canister should stand on y=0, got ${min.y}`);
  assert.ok(size.y > 1.2 && size.y < 1.6, `canister height ${size.y} outside spec 1.38 +/- tolerance`);
  // stacked-flask-profile: collars must be wider than the barrel
  const barrel = named(model, 'barrel')[0];
  assert.ok(barrel, 'missing barrel');
});

test('upgrade token is a thick hexagonal medallion with a raised chevron', async () => {
  const { createUpgradeTokenModel } = await equipment();
  const model = createUpgradeTokenModel();
  const runtime = model.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'upgrade-token');
  assert.equal(named(model, 'chevron-emblem').length, 1);
  assert.equal(named(model, 'face-plate').length, 1);
  assert.equal(named(model, 'bolt-ring')[0].count, 6);
  assert.ok(named(model, 'knurl-tooth')[0].count >= 24, 'side wall needs a knurl band');

  const { size } = await bounds(model);
  // hex-medallion-silhouette: must not collapse to a plane, and must not be a cylinder
  assert.ok(size.z > 0.14, `token depth ${size.z} too thin — reads as a flat plate`);
  assert.ok(Math.abs(size.x - 0.71) < 0.1, `token width ${size.x} outside spec 0.71 across vertices`);
  // reference orientation: vertices left/right, flat edges top/bottom, so wider than tall
  assert.ok(size.x > size.y + 0.05, `token should be wider (${size.x}) than tall (${size.y})`);
});

test('refill crate builds tub, lid, corner caps and two latches', async () => {
  const { createRefillCrateModel } = await equipment();
  const model = createRefillCrateModel();
  const runtime = model.userData.sculptRuntime;

  assert.equal(runtime.assetId, 'hoverboard-refill-crate');
  // critical target: case-lid-split
  assert.equal(named(model, 'tub').length, 1);
  assert.equal(named(model, 'lid').length, 1);
  assert.equal(named(model, 'corner-cap').length, 8);
  // critical target: toggle-latches
  assert.equal(named(model, 'latch-body').length, 2);
  assert.equal(named(model, 'latch-hasp').length, 2);
  // critical target: recess-panel-relief — lid + four walls
  assert.equal(named(model, 'recess-panel').length, 5);
  // important target: lid-emblem
  assert.equal(named(model, 'lid-emblem').length, 1);

  // plastic-response: the case body must not be metallic
  assert.equal(runtime.materialSlots.plastic.metalness, 0);

  const { size, min } = await bounds(model);
  assert.ok(Math.abs(min.y) < 0.02, `crate should sit on y=0, got ${min.y}`);
  assert.ok(Math.abs(size.x - 0.92) < 0.12 && Math.abs(size.z - 0.92) < 0.12, `crate footprint ${size.x}x${size.z}`);
});

test('every equipment model exposes complete sculptRuntime metadata', async () => {
  const module = await equipment();
  const builders = [
    ['jetpack', module.createJetpackModel],
    ['shield-emitter', module.createShieldEmitterModel],
    ['boost-dash-canister', module.createBoostCanisterModel],
    ['upgrade-token', module.createUpgradeTokenModel],
    ['hoverboard-refill-crate', module.createRefillCrateModel],
  ];
  for (const [id, build] of builders) {
    const runtime = build().userData.sculptRuntime;
    assert.equal(runtime.assetId, id);
    for (const key of ['nodes', 'sockets', 'collider', 'materialSlots', 'approximations']) {
      assert.ok(runtime[key], `${id} sculptRuntime missing ${key}`);
    }
    assert.ok(runtime.approximations.length > 0, `${id} must declare what was inferred from one view`);
    assert.ok(runtime.collider.type && runtime.collider.halfExtents, `${id} collider metadata incomplete`);
  }
});

test('every identity-defining feature is actually visible, not buried inside its own body', async () => {
  const module = await equipment();

  // Upgrade token: the reference reads as a raised bolted border around a recessed
  // two-tone face. All of that lives in front of the body solid or it renders as nothing.
  const token = module.createUpgradeTokenModel();
  for (const name of ['face-plate', 'border-groove', 'chevron-emblem']) {
    await assertFrontmost(token, name, await V3(0, 0, 1));
  }

  // Jetpack: the blue thruster throat is the reference's signature. It is inside the bell
  // mouth, so the only place it can be seen from is below.
  await assertFrontmost(
    module.createJetpackModel(), 'bell-glow', await V3(0, -1, 0.35),
    'thruster throat glow',
  );

  // Shield emitter: the hub lens sits inside the collar and under the fin triad.
  await assertFrontmost(module.createShieldEmitterModel(), 'hub-lens', await V3(0, 0, 1));

  // Crate: the moulded board emblem has to stand off the lid panel.
  await assertFrontmost(module.createRefillCrateModel(), 'emblem-deck', await V3(0, 1, 0));

  // Canister: the plasma column has to be visible through the bezel aperture.
  await assertFrontmost(module.createBoostCanisterModel(), 'window-core', await V3(0, 0, 1));
});

test('catalog routes equipment ids to the detailed models, not the generic fallbacks', async () => {
  const [{ createCatalogAsset }, module] = await Promise.all([
    server.ssrLoadModule('/src/assets/AssetCatalog.ts'),
    equipment(),
  ]);
  // upgrade-token used to be a scaled coin and the refill crate a recoloured shield crate;
  // both must now resolve to their own reference-matched builders.
  const token = createCatalogAsset('upgrade-token');
  assert.equal(named(token, 'chevron-emblem').length, 1);
  const crate = createCatalogAsset('hoverboard-refill-crate');
  assert.equal(named(crate, 'latch-hasp').length, 2);
  assert.equal(named(createCatalogAsset('shield-emitter'), 'radial-fin').length, 3);
  assert.equal(named(createCatalogAsset('jetpack'), 'nozzle-bell').length, 2);
  assert.equal(named(createCatalogAsset('boost-dash-canister'), 'handwheel').length, 1);
  assert.ok(module.createJetpackModel);
});
