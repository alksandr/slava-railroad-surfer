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

test('hoverboard exposes gameplay sockets and three emitter anchors', async () => {
  const { createHoverboardModel } = await server.ssrLoadModule('/src/entities/Hoverboard.ts');
  const board = createHoverboardModel();
  const runtime = board.userData.sculptRuntime;
  assert.equal(runtime.assetId, 'hoverboard');
  assert.deepEqual(Object.keys(runtime.sockets).sort(), [
    'emitterCenter', 'emitterFront', 'emitterRear', 'footFront', 'footRear',
  ]);
  assert.equal(board.getObjectsByProperty('name', 'hover-emitter').length, 3);
});

test('silver train keeps gameplay dimensions and repeated detail systems', async () => {
  const { createTrainCarModel } = await server.ssrLoadModule('/src/entities/TrainModel.ts');
  const train = createTrainCarModel(0xd7d8d5, 'silver', 18, false);
  const runtime = train.userData.sculptRuntime;
  assert.deepEqual(runtime.collider.halfExtents, [1.06, 1.72, 9]);
  assert.equal(runtime.collider.roofY, 3.42);
  assert.ok(train.getObjectsByProperty('name', 'side-window').length >= 12);
  assert.equal(train.getObjectsByProperty('name', 'roof-hvac').length, 2);
});

test('Jake retains every pose joint and adds reference-specific details', async () => {
  const [{ HumanRig }, { JOINTS }, { getSkin }] = await Promise.all([
    server.ssrLoadModule('/src/entities/HumanRig.ts'),
    server.ssrLoadModule('/src/entities/Poses.ts'),
    server.ssrLoadModule('/src/shop/Skins.ts'),
  ]);
  const rig = new HumanRig(getSkin('runner'), { shadows: false });
  assert.deepEqual(Object.keys(rig.joints).sort(), [...JOINTS].sort());
  for (const name of ['cargo-pocket', 'shirt-collar', 'shoe-laces', 'eyebrow', 'ear']) {
    assert.ok(rig.root.getObjectsByProperty('name', name).length > 0, `missing ${name}`);
  }
  assert.equal(rig.root.userData.sculptRuntime.assetId, 'jake-standard-runner');
});

test('every generated reference has a callable procedural asset entry', async () => {
  const [{ readdir }, { ASSET_IDS, createCatalogAsset }] = await Promise.all([
    import('node:fs/promises'),
    server.ssrLoadModule('/src/assets/AssetCatalog.ts'),
  ]);
  const references = (await readdir(new URL('../assets/img2threejs/', import.meta.url)))
    .filter((name) => name.endsWith('.png'))
    .map((name) => name.slice(0, -4))
    .sort();
  assert.deepEqual([...ASSET_IDS].sort(), references);
  for (const id of ASSET_IDS) {
    const model = createCatalogAsset(id);
    assert.ok(model.isObject3D, `${id} did not return Object3D`);
    assert.equal(model.userData.sculptRuntime.assetId, id);
  }
});
